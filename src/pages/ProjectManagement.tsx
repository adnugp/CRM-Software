import React, { useState, useMemo, useEffect, useRef } from 'react';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { showDate } from '@/lib/dates';
import { useParams, Navigate } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import {
    BarChart3,
    Calendar,
    CheckCircle2,
    Clock,
    DollarSign,
    Layers,
    Layout,
    Plus,
    Target,
    TrendingUp,
    User,
    Users,
    AlertCircle,
    MoreVertical,
    ArrowLeft,
    FilePieChart,
    TrendingDown,
    Activity,
    FileText,
    ShieldCheck,
    Coins,
    Paperclip,
    Pencil,
    Trash2,
    UserPlus
} from 'lucide-react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell,
    PieChart,
    Pie
} from 'recharts';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import PageHelp from '@/components/help/PageHelp';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { DivisionBadge } from '@/components/divisions/DivisionBadge';
import { canSeeProjectCosts, canViewProject } from '@/lib/project-visibility';
import { mergeCosts } from '@/lib/project-costs';
import { addItem, updateItem, removeItem, addId } from '@/lib/project-lists';
import { projectTeamIds } from '@/lib/team';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { PRODUCT_NAME } from '@/config/product';
import { Link } from 'react-router-dom';
import StatusBadge from '@/components/ui/StatusBadge';
import ProjectTaskForm, { type TaskFormData } from '@/components/forms/ProjectTaskForm';
import ProjectCostForm, { type CostFormData } from '@/components/forms/ProjectCostForm';
import type { Employee, ProjectCost, ProjectTask } from '@/types';
import { toast } from '@/hooks/use-toast';
import { storage } from '@/services/firebase';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import ProjectTimeline from '@/components/projects/ProjectTimeline';

const ProjectManagement: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const { projects, employees, loading, changeRecordList, watchProjectCosts, changeProjectCosts } = useData();
    const { user: currentUser, allUsers } = useAuth();
    const { workspace, workspaceId, divisionById } = useWorkspace();
    const [activeTab, setActiveTab] = useState('overview');
    const [taskFormOpen, setTaskFormOpen] = useState(false);
    const [editingTask, setEditingTask] = useState<ProjectTask | null>(null);
    // A task or expense waiting for the person to confirm its deletion.
    const [pendingDelete, setPendingDelete] = useState<{ kind: 'task' | 'cost'; id: string; name: string } | null>(null);
    const [costFormOpen, setCostFormOpen] = useState(false);
    const [showAssigneeCount, setShowAssigneeCount] = useState(false);
    const [editingCost, setEditingCost] = useState<ProjectCost | null>(null);
    const [memberFormOpen, setMemberFormOpen] = useState(false);
    const [uploadingTaskId, setUploadingTaskId] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [pendingTaskId, setPendingTaskId] = useState<string | null>(null);

    const isClient = currentUser?.role === 'client';
    const isManagerOrAdmin = currentUser?.role === 'manager' || currentUser?.role === 'admin';
    // Costs, profit and the financial tabs all follow this one rule, so a
    // client or employee can't reach them through a differently-worded check.
    const canSeeCosts = canSeeProjectCosts(currentUser?.role);

    const project = projects.find(p => p.id === id);

    // Costs are kept apart from the project record (clients can read that one)
    // and are loaded only for the people allowed to see them.
    const projectId = project?.id;
    const legacyCosts = project?.costs; // older records only, until they are moved
    const [loadedCosts, setLoadedCosts] = useState<{ forId: string; list: ProjectCost[] }>({ forId: '', list: [] });
    useEffect(() => {
        if (!projectId || !canSeeCosts) return;
        return watchProjectCosts(
            projectId,
            list => setLoadedCosts({ forId: projectId, list }),
            error => {
                console.error('Error loading project costs:', error);
                toast({ title: "Couldn't load this project's costs", description: 'Refresh the page to try again.', variant: 'destructive' });
            },
        );
    }, [projectId, canSeeCosts, watchProjectCosts]);
    const costs = useMemo(() => {
        if (!canSeeCosts) return [];
        return mergeCosts(loadedCosts.forId === projectId ? loadedCosts.list : [], legacyCosts);
    }, [canSeeCosts, loadedCosts, projectId, legacyCosts]);

    const projectAssignee = project?.assignedTo;
    const totalProjectsForAssignee = useMemo(() => {
        if (!projectAssignee) return 0;
        return projects.filter(p => p.assignedTo === projectAssignee).length;
    }, [projects, projectAssignee]);

    // The same rule as the Projects list, so every project a client sees
    // there also opens here. (The database rules are what actually limit
    // which projects a client receives.)
    const canAccess = useMemo(
        () => !!project && canViewProject(currentUser, project),
        [project, currentUser],
    );

    const costByCategory = useMemo(() => {
        const categories: Record<string, number> = {};
        costs.forEach(c => {
            const costType = c.type || 'debit';
            const amount = costType === 'credit' ? -c.amount : c.amount;
            categories[c.category] = (categories[c.category] || 0) + amount;
        });
        return Object.entries(categories)
            .filter(([, value]) => value > 0)
            .map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value }));
    }, [costs]);

    // Wait for data before deciding the project doesn't exist; otherwise a page
    // refresh on /projects/:id would always bounce back to the list.
    if (loading.projects) {
        return (
            <MainLayout>
                <div className="flex items-center justify-center py-24 text-muted-foreground">Loading project…</div>
            </MainLayout>
        );
    }

    if (!project || !canAccess) {
        return <Navigate to="/projects" replace />;
    }

    const handleAddTask = async (data: TaskFormData) => {
        const dueDate = new Date(data.dueDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const maxDate = new Date();
        maxDate.setFullYear(maxDate.getFullYear() + 5);

        if (dueDate < today) {
            toast({
                title: "Warning",
                description: "Task due date is in the past. Consider setting a future date.",
                variant: "destructive",
            });
        }
        if (dueDate > maxDate) {
            toast({
                title: "Warning",
                description: "Task due date is more than 5 years in the future. Please verify.",
                variant: "destructive",
            });
        }

        const assignee = employees.find(e => e.id === data.assignedTo) || allUsers.find(u => u.id === data.assignedTo);
        const newTask = {
            ...(data as Omit<ProjectTask, 'id' | 'projectId' | 'assignedToName'>),
            id: `task-${Date.now()}`,
            projectId: project.id,
            assignedToName: assignee?.name || 'Unknown'
        };

        await changeRecordList<ProjectTask>('projects', project.id, 'tasks', list => addItem(list, newTask));
        toast({
            title: "Task Added",
            description: `"${data.name}" has been added to the project.`
        });
    };

    const handleAddCost = async (data: CostFormData) => {
        if (editingCost) {
            await changeProjectCosts(project.id, list => updateItem(list, editingCost.id, data as Partial<ProjectCost>));
            setEditingCost(null);
            toast({
                title: "Expense Updated",
                description: `"${data.description}" has been updated.`
            });
            return;
        }

        const newCost = {
            ...(data as Omit<ProjectCost, 'id' | 'projectId'>),
            id: `cost-${Date.now()}`,
            projectId: project.id,
            type: data.type || 'debit'
        };

        const costDate = new Date(data.date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (costDate > today) {
            toast({
                title: "Warning",
                description: "Expense date is in the future.",
                variant: "destructive",
            });
        }

        await changeProjectCosts(project.id, list => addItem(list, newCost));
        toast({
            title: "Expense Added",
            description: `"${data.description}" has been recorded.`
        });
    };

    const handleEditCost = (cost: ProjectCost) => {
        setEditingCost(cost);
        setCostFormOpen(true);
    };

    const handleDeleteCost = async (costId: string) => {
        await changeProjectCosts(project.id, list => removeItem(list, costId));
        toast({
            title: "Expense Deleted",
            variant: "destructive",
        });
    };

    const handleEditTask = (task: ProjectTask) => {
        setEditingTask(task);
        setTaskFormOpen(true);
    };

    const handleSaveEditedTask = async (data: TaskFormData) => {
        if (!editingTask) return;
        const assignee = employees.find(e => e.id === data.assignedTo) || allUsers.find(u => u.id === data.assignedTo);
        await changeRecordList<ProjectTask>('projects', project.id, 'tasks', list => updateItem(list, editingTask.id, {
            ...(data as Partial<ProjectTask>),
            assignedToName: assignee?.name || editingTask.assignedToName || 'Unknown',
        }));
        setEditingTask(null);
        toast({ title: "Task Updated", description: `"${data.name}" has been saved.` });
    };

    const confirmPendingDelete = async () => {
        if (!pendingDelete) return;
        if (pendingDelete.kind === 'task') await handleDeleteTask(pendingDelete.id);
        else await handleDeleteCost(pendingDelete.id);
        setPendingDelete(null);
    };

    const handleUpdateTaskStatus = async (taskId: string, newStatus: string) => {
        await changeRecordList<ProjectTask>('projects', project.id, 'tasks', list => updateItem(list, taskId, { status: newStatus as ProjectTask['status'] }));
        toast({
            title: "Task Updated",
            description: `Task status changed to ${newStatus}.`
        });
    };

    const handleDeleteTask = async (taskId: string) => {
        await changeRecordList<ProjectTask>('projects', project.id, 'tasks', list => removeItem(list, taskId));
        toast({
            title: "Task Deleted",
            variant: "destructive"
        });
    };

    const handleTaskAttachmentClick = (taskId: string) => {
        setPendingTaskId(taskId);
        fileInputRef.current?.click();
    };

    const handleTaskAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !pendingTaskId) return;
        const taskId = pendingTaskId;

        const allowedExtensions = ['.pdf', '.docx', '.xlsx', '.jpg', '.jpeg', '.png', '.mp4'];
        const blockedExtensions = ['.exe', '.bat', '.sh'];
        const ext = '.' + file.name.split('.').pop()?.toLowerCase();

        if (file.size > 50 * 1024 * 1024) {
            toast({ title: 'File too large', description: 'Please select a file smaller than 50MB.', variant: 'destructive' });
            setPendingTaskId(null);
            return;
        }
        if (blockedExtensions.includes(ext)) {
            toast({ title: 'File type not allowed', description: 'Executable files are not allowed.', variant: 'destructive' });
            setPendingTaskId(null);
            return;
        }
        if (!allowedExtensions.includes(ext)) {
            toast({ title: 'File type not supported', description: 'Allowed: PDF, DOCX, XLSX, JPG, PNG, MP4.', variant: 'destructive' });
            setPendingTaskId(null);
            return;
        }

        setUploadingTaskId(pendingTaskId);
        const uniqueFileName = `${Date.now()}_${file.name}`;
        const storageRef = ref(storage, `workspaces/${workspaceId}/task-attachments/${uniqueFileName}`);

        try {
            const uploadTask = uploadBytesResumable(storageRef, file);
            await new Promise<void>((resolve, reject) => {
                uploadTask.on(
                    'state_changed',
                    () => {},
                    (error) => { reject(error); },
                    async () => {
                        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                        const fileAttachment = {
                            name: file.name,
                            size: file.size,
                            type: file.type,
                            data: downloadURL,
                        };
                        await changeRecordList<ProjectTask>('projects', project.id, 'tasks', list => updateItem(list, taskId, { fileAttachment }));
                        toast({ title: 'File attached', description: `"${file.name}" attached to task.` });
                        resolve();
                    }
                );
            });
        } catch (error) {
            toast({ title: 'Upload failed', description: 'Could not upload the file.', variant: 'destructive' });
        } finally {
            setUploadingTaskId(null);
            setPendingTaskId(null);
        }
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleTaskAttachmentRemove = async (taskId: string) => {
        await changeRecordList<ProjectTask>('projects', project.id, 'tasks', list => updateItem(list, taskId, { fileAttachment: undefined }));
        toast({ title: 'File removed', description: 'Attachment has been removed from the task.' });
    };

    const handleTaskAttachmentDownload = (task: ProjectTask) => {
        const fileData = task.fileAttachment;
        if (fileData?.data) {
            try {
                const link = document.createElement('a');
                link.href = fileData.data;
                link.download = fileData.name || 'attachment';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            } catch {
                window.open(fileData.data, '_blank');
            }
        }
    };

    const handleAddMember = async (employeeId: string) => {
        await changeRecordList<string>('projects', project.id, 'teamMembers', list => addId(list, employeeId));
    };

    const tasks = project.tasks || [];
    // Lead, task assignees and members added by hand. Ids match employee
    // records because every login's employee record shares its id.
    const teamIds = projectTeamIds(project);
    const teamEmployees = teamIds
        .map(employeeId => employees.find(e => e.id === employeeId))
        .filter((e): e is Employee => !!e);
    // People who can still be added: active and not on the team yet.
    const addableEmployees = employees.filter(e => e.status !== 'inactive' && !teamIds.includes(e.id));
    const budget = project.budget || 0;
    const totalCosts = costs.reduce((sum, c) => {
        const costType = c.type || 'debit';
        return costType === 'credit' ? sum - c.amount : sum + c.amount;
    }, 0);
    const profit = budget - totalCosts;
    const profitMargin = budget > 0 ? (profit / budget) * 100 : 0;

    // Calculate burn rate based on actual project duration
    const projectStartDate = project.createdAt ? new Date(project.createdAt) : new Date();
    const projectEndDate = project.deadline ? new Date(project.deadline) : new Date();
    const elapsedDays = Math.max(1, Math.ceil((Date.now() - projectStartDate.getTime()) / (1000 * 60 * 60 * 24)));
    const totalProjectDays = Math.max(1, Math.ceil((projectEndDate.getTime() - projectStartDate.getTime()) / (1000 * 60 * 60 * 24)));
    const burnRate = totalCosts / elapsedDays;

    const completedTasks = tasks.filter(t => t.status === 'completed').length;
    const progressPercentage = tasks.length > 0 ? (completedTasks / tasks.length) * 100 : 0;

    const getDisplayName = (userId: string | undefined, defaultName: string | undefined): string => {
        if (!isManagerOrAdmin) {
            const user = allUsers.find(u => u.id === userId);
            if (user?.role === 'admin') return 'Restricted';
        }
        // The person's current name (people can rename themselves), else the
        // name stored on the task or project. A project with nobody assigned
        // must not blank the page (the client view shows the first letter).
        const current = userId
            ? allUsers.find(u => u.id === userId)?.name || employees.find(e => e.id === userId)?.name
            : undefined;
        return current || defaultName || 'Not assigned yet';
    };

    const COLORS = ['#0891b2', '#8b5cf6', '#ec4899', '#f97316'];

    // Everything the Executive Report says comes from the project's own budget
    // and recorded costs (it used to show invented figures and commentary).
    const budgetUsedPct = budget > 0 ? (totalCosts / budget) * 100 : 0;
    const budgetLeft = budget - totalCosts;
    const budgetStatus: 'none' | 'over' | 'watch' | 'ok' =
        budget <= 0 ? 'none' : totalCosts > budget ? 'over' : budgetUsedPct >= 80 ? 'watch' : 'ok';
    const budgetCommentary = {
        none: "No budget has been set for this project yet, so its costs can't be compared with one.",
        over: `Costs are over the budget by ${formatMoney(totalCosts - budget)} (${budgetUsedPct.toFixed(0)}% of the budget used).`,
        watch: `Costs have used ${budgetUsedPct.toFixed(0)}% of the budget; ${formatMoney(budgetLeft)} is left.`,
        ok: `Costs are within budget: ${budgetUsedPct.toFixed(0)}% used, ${formatMoney(budgetLeft)} left.`,
    }[budgetStatus];
    const REPORT_SOURCE = `Calculated from the budget and costs recorded in ${PRODUCT_NAME}.`;

    const generateExecutiveReportPDF = () => {
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();

        // Header
        doc.setFontSize(20);
        doc.setTextColor(0, 122, 255);
        doc.text('CEO Executive Financial Briefing', pageWidth / 2, 20, { align: 'center' });
        doc.setFontSize(12);
        doc.setTextColor(100);
        doc.text(`Strategic Financial Audit for ${project.name}`, pageWidth / 2, 28, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, pageWidth / 2, 35, { align: 'center' });

        // Divider
        doc.setDrawColor(0, 122, 255);
        doc.setLineWidth(1);
        doc.line(14, 40, pageWidth - 14, 40);

        // Project Info
        doc.setFontSize(11);
        doc.setTextColor(60);
        doc.text(`Project: ${project.name}`, 14, 50);
        doc.text(`Project ID: ${project.projectId || project.id}`, 14, 57);
        doc.text(`Company: ${project.company}`, 14, 64);
        doc.text(`Status: ${project.status}`, 14, 71);

        // Financial Summary
        let y = 85;
        doc.setFontSize(14);
        doc.setTextColor(0, 122, 255);
        doc.text('Financial Summary', 14, y);
        y += 10;

        doc.setFontSize(11);
        doc.setTextColor(60);
        const formatCurrency = (val: number) => formatMoney(val);

        doc.text(`Budget:  ${formatCurrency(budget)}`, 14, y);
        y += 7;
        doc.text(`Operating Costs:  ${formatCurrency(totalCosts)}`, 14, y);
        y += 7;
        doc.setFontSize(12);
        // jsPDF takes three numbers; a "0,150,0" string threw and no PDF was made.
        if (profit >= 0) doc.setTextColor(0, 150, 0);
        else doc.setTextColor(200, 0, 0);
        doc.text(`Budget minus costs:  ${formatCurrency(profit)}`, 14, y);
        y += 7;
        doc.setFontSize(11);
        doc.setTextColor(60);
        doc.text(`Margin:  ${profitMargin.toFixed(1)}%`, 14, y);
        y += 10;

        // Performance Metrics
        doc.setFontSize(14);
        doc.setTextColor(0, 122, 255);
        doc.text('Performance Metrics', 14, y);
        y += 10;
        doc.setFontSize(11);
        doc.setTextColor(60);
        doc.text(`Budget used:  ${budgetUsedPct.toFixed(0)}%`, 14, y);
        y += 7;
        doc.text(`Average spend:  ${formatMoney(burnRate)}/day`, 14, y);
        y += 7;
        doc.text(`Elapsed Days:  ${elapsedDays}`, 14, y);
        y += 7;
        doc.text(`Project Duration:  ${totalProjectDays} days`, 14, y);
        y += 10;

        // Task Completion
        doc.setFontSize(14);
        doc.setTextColor(0, 122, 255);
        doc.text('Task Completion', 14, y);
        y += 10;
        doc.setFontSize(11);
        doc.setTextColor(60);
        doc.text(`Total Tasks:  ${tasks.length}`, 14, y);
        y += 7;
        doc.text(`Completed:  ${completedTasks} (${progressPercentage.toFixed(0)}%)`, 14, y);
        y += 7;
        doc.text(`In Progress:  ${tasks.filter(t => t.status === 'in-progress').length}`, 14, y);
        y += 7;
        doc.text(`Pending:  ${tasks.filter(t => t.status === 'pending').length}`, 14, y);
        y += 15;

        // Risk Commentary
        doc.setFontSize(14);
        doc.setTextColor(0, 122, 255);
        doc.text('Budget Status', 14, y);
        y += 10;
        doc.setFontSize(10);
        doc.setTextColor(80);
        const splitRisk = doc.splitTextToSize(budgetCommentary, pageWidth - 28);
        doc.text(splitRisk, 14, y);
        y += splitRisk.length * 5 + 10;

        // Footer
        doc.setFontSize(9);
        doc.setTextColor(150);
        doc.text(REPORT_SOURCE, 14, y);
        doc.text([workspace?.name, PRODUCT_NAME].filter(Boolean).join(' | '), pageWidth - 14, y, { align: 'right' });

        // Save
        doc.save(`${project.name.replace(/\s+/g, '_')}_Executive_Briefing.pdf`);
        toast({
            title: 'PDF Downloaded',
            description: 'Executive Financial Briefing has been downloaded.',
        });
    };

    return (
        <MainLayout>
            <div className="flex items-center gap-2 mb-4">
                <Button variant="ghost" size="sm" asChild className="hover:bg-transparent -ml-2">
                    <Link to="/projects" className="flex items-center gap-1 text-muted-foreground hover:text-foreground">
                        <ArrowLeft className="h-4 w-4" />
                        Back to Projects
                    </Link>
                </Button>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">{project.name}</h1>
                    <div className="text-muted-foreground flex items-center gap-2 mt-1">
                        <Layout className="h-4 w-4" />
                        <Badge variant="outline" className="font-mono text-xs">{project.projectId || project.id}</Badge>
                        <span>•</span>
                        {project.company}
                        {project.clientName && (
                            <>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                    <User className="h-3 w-3" />
                                    {project.clientName}
                                </span>
                            </>
                        )}
                    </div>
                    <PageHelp />
                </div>
                <div className="flex items-center gap-3">
                    <StatusBadge status={project.status} variant="project" />
                    {!isClient && (
                        <Button className="gradient-primary text-primary-foreground" onClick={() => setTaskFormOpen(true)}>
                            <Plus className="h-4 w-4 mr-2" />
                            Add Task
                        </Button>
                    )}
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                <Card className="glass-card border-none shadow-sm">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Total Budget</CardTitle>
                        <DollarSign className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{formatMoney(budget)}</div>
                        <p className="text-xs text-muted-foreground mt-1">Allocated project funds</p>
                    </CardContent>
                </Card>

                {canSeeCosts && (
                    <>
                        <Card className="glass-card border-none shadow-sm">
                            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                                <CardTitle className="text-sm font-medium text-muted-foreground">Current Costs</CardTitle>
                                <TrendingUp className="h-4 w-4 text-warning" />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{formatMoney(totalCosts)}</div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {budget > 0 ? `${((totalCosts / budget) * 100).toFixed(1)}% of budget used` : 'No budget set'}
                                </p>
                            </CardContent>
                        </Card>
                        <Card className="glass-card border-none shadow-sm">
                            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                                <CardTitle className="text-sm font-medium text-muted-foreground">Project Profit</CardTitle>
                                <Target className="h-4 w-4 text-success" />
                            </CardHeader>
                            <CardContent>
                                <div className={`text-2xl font-bold ${profit >= 0 ? 'text-success' : 'text-destructive'}`}>
                                    {formatMoney(profit)}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {profitMargin.toFixed(1)}% current margin
                                </p>
                            </CardContent>
                        </Card>
                    </>
                )}

                <Card className="glass-card border-none shadow-sm">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Completion</CardTitle>
                        <CheckCircle2 className="h-4 w-4 text-info" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-info">{progressPercentage.toFixed(0)}%</div>
                        <Progress value={progressPercentage} className="h-2 mt-2 bg-info/20" />
                    </CardContent>
                </Card>
            </div>

            <Tabs defaultValue="overview" className="space-y-4" onValueChange={setActiveTab}>
                <TabsList className="bg-muted/50 p-1">
                    <TabsTrigger value="overview" className="data-[state=active]:bg-background">Overview</TabsTrigger>
                    {isClient && (
                        <TabsTrigger value="milestones" className="data-[state=active]:bg-background">Project Milestones</TabsTrigger>
                    )}
                    {isClient && (
                        <TabsTrigger value="documents" className="data-[state=active]:bg-background">Document Vault</TabsTrigger>
                    )}
                    {!isClient && (
                        <TabsTrigger value="tasks" className="data-[state=active]:bg-background">Tasks & Productivity</TabsTrigger>
                    )}
                    {canSeeCosts && (
                        <TabsTrigger value="financials" className="data-[state=active]:bg-background">Financial Linkage</TabsTrigger>
                    )}
                    {canSeeCosts && (
                        <TabsTrigger value="executive" className="data-[state=active]:bg-background">Executive Report</TabsTrigger>
                    )}
                    {!isClient && (
                        <TabsTrigger value="team" className="data-[state=active]:bg-background">Team & HR</TabsTrigger>
                    )}
                </TabsList>

                <TabsContent value="overview" className="space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <Card className="lg:col-span-2 shadow-sm border-none bg-card/50">
                            <CardHeader>
                                <CardTitle>Description</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-foreground leading-relaxed">
                                    {project.description || "No description provided for this project."}
                                </p>
                                <div className="grid grid-cols-2 gap-4 mt-6">
                                    <div className="space-y-1">
                                        <p className="text-sm font-medium text-muted-foreground">Project ID</p>
                                        <Badge variant="outline" className="font-mono text-xs">{project.projectId || project.id}</Badge>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-sm font-medium text-muted-foreground">Deadline</p>
                                        <div className="flex items-center gap-2">
                                            <Calendar className="h-4 w-4 text-primary" />
                                            <span>{showDate(project.deadline)}</span>
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <div
                                            className="text-sm font-medium text-muted-foreground cursor-pointer hover:text-primary transition-colors flex items-center gap-2 group"
                                            onClick={() => setShowAssigneeCount(!showAssigneeCount)}
                                        >
                                            Assigned To
                                            {showAssigneeCount && (
                                                <Badge variant="secondary" className="px-1.5 py-0 h-4 text-[10px] bg-primary/10 text-primary border-none animate-in fade-in zoom-in duration-200">
                                                    {totalProjectsForAssignee} {totalProjectsForAssignee === 1 ? 'Project' : 'Projects'}
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <User className="h-4 w-4 text-primary" />
                                            <span className="font-medium text-foreground">{getDisplayName(project.assignedTo, project.assignedToName)}</span>
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-sm font-medium text-muted-foreground">Client</p>
                                        {project.clientName ? (
                                            <div className="flex items-center gap-2">
                                                <Users className="h-4 w-4 text-primary" />
                                                <span className="font-medium text-foreground">{project.clientName}</span>
                                            </div>
                                        ) : (
                                            <span className="text-muted-foreground text-sm">Not assigned</span>
                                        )}
                                    </div>
                                    {divisionById(project.divisionId) && (
                                        <div className="space-y-1">
                                            <p className="text-sm font-medium text-muted-foreground">Division</p>
                                            <DivisionBadge divisionId={project.divisionId} />
                                        </div>
                                    )}
                                    <div className="space-y-1">
                                        <p className="text-sm font-medium text-muted-foreground">Status</p>
                                        <StatusBadge status={project.status} variant="project" />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <div className="space-y-4">
                            {canSeeCosts && (
                                <Card className="shadow-sm border-none bg-card/50">
                                    <CardHeader>
                                        <CardTitle>Recent Costs</CardTitle>
                                        <CardDescription>Latest project expenses</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="space-y-4">
                                            {costs.slice(0, 5).map((cost) => {
                                                const isCredit = (cost.type || 'debit') === 'credit';
                                                return (
                                                    <div key={cost.id} className="flex items-center justify-between">
                                                        <div className="space-y-1">
                                                            <p className="text-sm font-medium">{cost.description}</p>
                                                            <p className="text-xs text-muted-foreground">{showDate(cost.date)}</p>
                                                        </div>
                                                        <p className={`font-semibold text-sm ${isCredit ? 'text-success' : ''}`}>
                                                            {isCredit ? '+' : '-'}{formatMoney(cost.amount)}
                                                        </p>
                                                    </div>
                                                );
                                            })}
                                            {costs.length === 0 && (
                                                <div className="text-center py-6 text-muted-foreground">
                                                    No costs recorded yet.
                                                </div>
                                            )}
                                            <Button variant="outline" className="w-full mt-2" onClick={() => setActiveTab('financials')}>
                                                View All Financials
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}

                            {isClient && (
                                <Card className="shadow-sm border-none bg-primary/5 border-primary/20">
                                    <CardHeader>
                                        <CardTitle className="text-primary text-lg">Your Project Manager</CardTitle>
                                        <CardDescription>Primary contact for this project</CardDescription>
                                    </CardHeader>
                                    <CardContent className="flex flex-col items-center text-center">
                                        <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center text-primary text-2xl font-bold mb-4 border-2 border-primary/20">
                                            {getDisplayName(project.assignedTo, project.assignedToName).charAt(0)}
                                        </div>
                                        <h3 className="font-bold text-lg">{getDisplayName(project.assignedTo, project.assignedToName)}</h3>
                                        <p className="text-sm text-muted-foreground">Senior Project Manager</p>

                                        <div className="w-full mt-6 space-y-3">
                                            <Button variant="outline" className="w-full justify-start gap-3">
                                                <Users className="h-4 w-4 text-primary" />
                                                Contact Manager
                                            </Button>
                                            <Button variant="outline" className="w-full justify-start gap-3">
                                                <Activity className="h-4 w-4 text-primary" />
                                                Request Meeting
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="milestones" className="space-y-6 pt-6">
                    <div className="max-w-4xl mx-auto">
                        <div className="text-center mb-10">
                            <h2 className="text-2xl font-bold">Project Journey & Milestones</h2>
                            <p className="text-muted-foreground">Real-time tracking of key deliverables and current progress</p>
                        </div>
                        <ProjectTimeline tasks={tasks} />
                    </div>
                </TabsContent>

                <TabsContent value="documents" className="space-y-6 pt-6">
                    <Card className="shadow-sm border-none bg-card/50">
                        <CardHeader>
                            <CardTitle>Project Document Vault</CardTitle>
                            <CardDescription>Secure access to all finalized project documentation</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {project.documentFile || project.document ? (
                                    <div className="p-4 rounded-xl border border-primary/10 bg-primary/5 flex items-center justify-between group hover:bg-primary/10 transition-colors">
                                        <div className="flex items-center gap-3">
                                            <div className="h-10 w-10 rounded-lg bg-white dark:bg-muted flex items-center justify-center shadow-sm">
                                                <FileText className="h-6 w-6 text-primary" />
                                            </div>
                                            <div>
                                                <p className="font-bold text-sm">{project.document || project.documentFile?.name}</p>
                                                <p className="text-[10px] text-muted-foreground uppercase tracking-widest">Finalized Specification</p>
                                            </div>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                                            onClick={() => {
                                                const fileData = project.documentFile;
                                                if (fileData?.data) {
                                                    try {
                                                        const link = document.createElement('a');
                                                        link.href = fileData.data;
                                                        link.download = fileData.name || 'document';
                                                        document.body.appendChild(link);
                                                        link.click();
                                                        document.body.removeChild(link);
                                                        toast({
                                                            title: 'Download started',
                                                            description: `"${fileData.name}" is being downloaded.`,
                                                        });
                                                    } catch {
                                                        toast({
                                                            title: 'Download failed',
                                                            description: 'Could not download the file. Try again.',
                                                            variant: 'destructive',
                                                        });
                                                    }
                                                } else if (project.document) {
                                                    window.open(project.document, '_blank');
                                                } else {
                                                    toast({
                                                        title: 'No file',
                                                        description: 'No document is attached to this project.',
                                                        variant: 'destructive',
                                                    });
                                                }
                                            }}
                                        >
                                            Download
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="col-span-2 text-center py-10 text-muted-foreground italic border-2 border-dashed rounded-2xl">
                                        No shared documents available for this project yet.
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="tasks" className="space-y-4">
                    <Card className="shadow-sm border-none bg-card/50">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Task Distribution</CardTitle>
                                <CardDescription>Manage and monitor team productivity</CardDescription>
                            </div>
                            <Button size="sm" className="gradient-primary text-primary-foreground" onClick={() => setTaskFormOpen(true)}>
                                <Plus className="h-4 w-4 mr-2" />
                                Add Task
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Task Name</TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead>Assigned To</TableHead>
                                        <TableHead>Due Date</TableHead>
                                        <TableHead>Priority</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {tasks.map((task) => (
                                        <TableRow key={task.id}>
                                            <TableCell className="font-medium">
                                                <div className="flex items-center gap-2">
                                                    {task.name}
                                                    {task.fileAttachment ? (
                                                        <div className="flex items-center gap-1">
                                                            <Button variant="ghost" size="icon" className="h-6 w-6" title={task.fileAttachment.name} onClick={() => handleTaskAttachmentDownload(task)}>
                                                                <FileText className="h-3 w-3 text-primary" />
                                                            </Button>
                                                            <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" title="Remove file" onClick={() => handleTaskAttachmentRemove(task.id)}>
                                                                <Trash2 className="h-3 w-3" />
                                                            </Button>
                                                        </div>
                                                    ) : (
                                                        <Button variant="ghost" size="icon" className="h-6 w-6" title="Attach file" onClick={() => handleTaskAttachmentClick(task.id)} disabled={uploadingTaskId === task.id}>
                                                            {uploadingTaskId === task.id ? (
                                                                <span className="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                                                            ) : (
                                                                <Paperclip className="h-3 w-3 text-muted-foreground" />
                                                            )}
                                                        </Button>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">
                                                {task.description || '-'}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <User className="h-3 w-3 text-muted-foreground" />
                                                    {getDisplayName(task.assignedTo, task.assignedToName)}
                                                </div>
                                            </TableCell>
                                            <TableCell>{showDate(task.dueDate)}</TableCell>
                                            <TableCell>
                                                <Badge variant={task.priority === 'high' ? 'destructive' : task.priority === 'medium' ? 'secondary' : 'outline'}>
                                                    {task.priority}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <StatusBadge status={task.status} variant="project" />
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon">
                                                            <MoreVertical className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem onClick={() => handleEditTask(task)}>
                                                            Edit Task
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => handleUpdateTaskStatus(task.id, 'pending')}>
                                                            Set as Pending
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => handleUpdateTaskStatus(task.id, 'in-progress')}>
                                                            Set as In Progress
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => handleUpdateTaskStatus(task.id, 'completed')}>
                                                            Mark as Completed
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            className="text-destructive focus:text-destructive"
                                                            onClick={() => setPendingDelete({ kind: 'task', id: task.id, name: task.name })}
                                                        >
                                                            Delete Task
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {tasks.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                                                No tasks found. Start by adding a task to this project.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {canSeeCosts && (
                    <TabsContent value="financials" className="space-y-4">
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <Card className="shadow-sm border-none bg-card/50">
                                <CardHeader>
                                    <CardTitle>Cost Breakdown</CardTitle>
                                    <CardDescription>Distribution of expenses by category</CardDescription>
                                </CardHeader>
                                <CardContent className="h-[300px]">
                                    {costs.length > 0 ? (
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie
                                                    data={costByCategory}
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius={60}
                                                    outerRadius={80}
                                                    paddingAngle={5}
                                                    dataKey="value"
                                                >
                                                    {costByCategory.map((entry, index) => (
                                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                    ))}
                                                </Pie>
                                                <Tooltip
                                                    contentStyle={{ backgroundColor: 'hsl(var(--card))', border: 'none', borderRadius: '8px' }}
                                                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                                                />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    ) : (
                                        <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                                            No cost data available to visualize.
                                        </div>
                                    )}
                                    <div className="flex justify-center gap-4 mt-2">
                                        {costByCategory.map((item, index) => (
                                            <div key={item.name} className="flex items-center gap-1">
                                                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                                                <span className="text-xs text-muted-foreground">{item.name}</span>
                                            </div>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="shadow-sm border-none bg-card/50">
                                <CardHeader>
                                    <CardTitle>Profitability Analysis</CardTitle>
                                    <CardDescription>Budget vs Actual spending</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="space-y-2">
                                        <div className="flex justify-between text-sm">
                                            <span>Budget Usage</span>
                                            <span className="font-medium">{budget > 0 ? ((totalCosts / budget) * 100).toFixed(1) : '0.0'}%</span>
                                        </div>
                                        <Progress value={budget > 0 ? (totalCosts / budget) * 100 : 0} className="h-2 bg-muted" />
                                    </div>

                                    <div className="grid grid-cols-2 gap-8">
                                        <div className="space-y-1">
                                            <p className="text-sm text-muted-foreground">Expected Profit</p>
                                            <p className="text-2xl font-bold text-success">{formatMoney(profit)}</p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-sm text-muted-foreground">Burn Rate</p>
                                            <p className="text-2xl font-bold text-warning">{formatMoney(burnRate)} /day</p>
                                            <p className="text-[10px] text-muted-foreground">{totalProjectDays} day project duration</p>
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-lg bg-primary/5 border border-primary/10 flex items-start gap-3">
                                        <AlertCircle className="h-5 w-5 text-primary mt-0.5" />
                                        <div className="text-sm">
                                            <p className="font-semibold text-primary">Profitability Alert</p>
                                            <p className="text-muted-foreground mt-0.5">
                                                The project is currently tracking at a {profitMargin.toFixed(1)}% margin. Financial leakage is minimal.
                                            </p>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        <Card className="shadow-sm border-none bg-card/50">
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle>Expense Records</CardTitle>
                                    <CardDescription>Detailed list of all project costs</CardDescription>
                                </div>
                                <Button size="sm" variant="outline" onClick={() => setCostFormOpen(true)}>
                                    <Plus className="h-4 w-4 mr-2" />
                                    Add Expense
                                </Button>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Description</TableHead>
                                            <TableHead>Category</TableHead>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead className="text-right">Amount</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {costs.map((cost) => {
                                            const costType = cost.type || 'debit';
                                            const isCredit = costType === 'credit';
                                            return (
                                                <TableRow key={cost.id}>
                                                    <TableCell className="font-medium">{cost.description}</TableCell>
                                                    <TableCell className="capitalize">{cost.category}</TableCell>
                                                    <TableCell>{showDate(cost.date)}</TableCell>
                                                    <TableCell>
                                                        <Badge variant={isCredit ? 'secondary' : 'outline'} className="text-xs">
                                                            {isCredit ? 'Credit' : 'Debit'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className={`text-right font-semibold ${isCredit ? 'text-success' : 'text-destructive'}`}>
                                                        {isCredit ? '+' : '-'}{formatMoney(cost.amount)}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEditCost(cost)}>
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </Button>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setPendingDelete({ kind: 'cost', id: cost.id, name: cost.description || 'this expense' })}>
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </Button>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                        {costs.length === 0 && (
                                            <TableRow>
                                                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                                    No expenses recorded for this project.
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </TabsContent>
                )}

                {canSeeCosts && (
                    <TabsContent value="executive" className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <Card className="shadow-lg border-none bg-primary/5">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                        <Activity className="h-3 w-3 text-primary" />
                                        Project Health
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className={cn('text-2xl font-bold', budgetStatus === 'over' ? 'text-destructive' : budgetStatus === 'watch' ? 'text-warning' : 'text-primary')}>
                                        {{ none: 'No budget', over: 'Over budget', watch: 'Watch', ok: 'On budget' }[budgetStatus]}
                                    </div>
                                    <Progress value={Math.min(100, budgetUsedPct)} className="h-1.5 mt-3 bg-primary/20" />
                                </CardContent>
                            </Card>

                            <Card className="shadow-lg border-none bg-card/50">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                        <Coins className="h-3 w-3 text-success" />
                                        Budget Used
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold">{budget > 0 ? `${budgetUsedPct.toFixed(0)}%` : '—'}</div>
                                    <p className="text-[10px] text-muted-foreground mt-1">
                                        {budget > 0 ? (budgetLeft >= 0 ? `${formatMoney(budgetLeft)} left` : `${formatMoney(-budgetLeft)} over`) : 'No budget set'}
                                    </p>
                                </CardContent>
                            </Card>

                            <Card className="shadow-lg border-none bg-card/50">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                        <TrendingUp className="h-3 w-3 text-info" />
                                        Efficiency
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold">{totalCosts > 0 ? (budget / totalCosts).toFixed(2) : '—'}</div>
                                    <p className="text-[10px] text-muted-foreground mt-1">Budget ÷ costs so far</p>
                                </CardContent>
                            </Card>

                            <Card className="shadow-lg border-none bg-card/50">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                        <ShieldCheck className="h-3 w-3 text-orange-500" />
                                        Financial Risk
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold">{{ none: '—', over: 'High', watch: 'Moderate', ok: 'Low' }[budgetStatus]}</div>
                                    <p className="text-[10px] text-muted-foreground mt-1">From costs recorded so far</p>
                                </CardContent>
                            </Card>
                        </div>

                        <Card className="shadow-2xl border-none bg-gradient-to-br from-card via-card to-primary/5 overflow-hidden relative border-t-4 border-t-primary">
                            <div className="absolute -top-24 -right-24 h-64 w-64 rounded-full bg-primary/5 blur-3xl" />
                            <CardHeader className="flex flex-row items-center justify-between relative z-10 border-b border-border/40 pb-6">
                                <div>
                                    <CardTitle className="flex items-center gap-3 text-2xl font-extrabold tracking-tight">
                                        <FilePieChart className="h-7 w-7 text-primary" />
                                        CEO Executive Financial Briefing
                                    </CardTitle>
                                    <CardDescription className="text-base">Strategic financial audit for {project.name}</CardDescription>
                                </div>
                                <div className="flex gap-2">
                                    <Button variant="outline" size="sm" className="hidden sm:flex" onClick={generateExecutiveReportPDF}>
                                        <FileText className="h-4 w-4 mr-2" />
                                        Preview PDF
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-10 py-8 relative z-10">
                                {/* Summary Grid */}
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                                    <div className="space-y-2 p-4 rounded-2xl bg-muted/30 border border-muted/20">
                                        <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Budget</p>
                                        <p className="text-3xl font-black text-foreground">{formatMoney(budget)}</p>
                                        <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                                            <div className="h-full bg-primary" style={{ width: '100%' }} />
                                        </div>
                                    </div>
                                    <div className="space-y-2 p-4 rounded-2xl bg-muted/30 border border-muted/20">
                                        <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Operating Costs</p>
                                        <p className="text-3xl font-black text-orange-500">{formatMoney(totalCosts)}</p>
                                        <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                                            <div className="h-full bg-orange-500" style={{ width: `${budget > 0 ? (totalCosts / budget) * 100 : 0}%` }} />
                                        </div>
                                    </div>
                                    <div className="space-y-2 p-4 rounded-2xl bg-muted/30 border border-muted/20">
                                        <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Budget minus costs</p>
                                        <p className={cn('text-3xl font-black', profit >= 0 ? 'text-success' : 'text-destructive')}>{formatMoney(profit)}</p>
                                        <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                                            <div className="h-full bg-success" style={{ width: `${budget > 0 ? Math.max(0, Math.min(100, (profit / budget) * 100)) : 0}%` }} />
                                        </div>
                                    </div>
                                    <div className="space-y-2 p-4 rounded-2xl bg-muted/30 border border-muted/20">
                                        <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Margin</p>
                                        <p className="text-3xl font-black text-primary">{profitMargin.toFixed(1)}%</p>
                                        <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                                            <div className="h-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, profitMargin))}%` }} />
                                        </div>
                                    </div>
                                </div>

                                {/* Strategic Insights */}
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 mt-6">
                                    <div className="space-y-6">
                                        <h3 className="text-sm font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                            <Activity className="h-4 w-4" />
                                            Financial Performance Analysis
                                        </h3>
                                        <div className="space-y-6">
                                            <div className="flex gap-4 p-5 rounded-2xl bg-card border border-border shadow-sm hover:shadow-md transition-shadow">
                                                <div className="mt-1 h-10 w-10 shrink-0 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                                                    <Coins className="h-5 w-5" />
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="font-bold text-foreground">Budget Use</p>
                                                    <p className="text-sm text-muted-foreground leading-relaxed">
                                                        {budget > 0 ? (
                                                            <>Recorded costs of <span className="text-foreground font-bold">{formatMoney(totalCosts)}</span> are{' '}
                                                            <span className="text-foreground font-bold">{budgetUsedPct.toFixed(0)}%</span> of the{' '}
                                                            <span className="text-foreground font-bold">{formatMoney(budget)}</span> budget.</>
                                                        ) : (
                                                            <>No budget is set for this project. Add one in the project details to track costs against it.</>
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex gap-4 p-5 rounded-2xl bg-card border border-border shadow-sm hover:shadow-md transition-shadow">
                                                <div className="mt-1 h-10 w-10 shrink-0 rounded-full bg-success/10 flex items-center justify-center text-success">
                                                    <TrendingUp className="h-5 w-5" />
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="font-bold text-foreground">Spending Pace</p>
                                                    <p className="text-sm text-muted-foreground leading-relaxed">
                                                        Costs average <span className="text-foreground font-bold">{formatMoney(burnRate)} a day</span> over the{' '}
                                                        {elapsedDays} day{elapsedDays === 1 ? '' : 's'} since the project started.
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-6">
                                        <h3 className="text-sm font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                            <ShieldCheck className="h-4 w-4" />
                                            Budget Status
                                        </h3>
                                        <div className="p-6 rounded-2xl bg-card border border-border shadow-inner space-y-4">
                                            <p className="text-sm text-foreground leading-relaxed">{budgetCommentary}</p>
                                            <p className="pt-4 border-t text-[11px] text-muted-foreground">{REPORT_SOURCE}</p>
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                )}

                <TabsContent value="team" className="space-y-4">
                    <Card className="shadow-sm border-none bg-card/50">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Human Resources</CardTitle>
                                <CardDescription>Team members allocated to this project</CardDescription>
                            </div>
                            {!isClient && (
                                <Button size="sm" variant="outline" onClick={() => setMemberFormOpen(true)}>
                                    <UserPlus className="h-4 w-4 mr-2" />
                                    Add Member
                                </Button>
                            )}
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {teamEmployees
                                    .map((employee: Employee) => (
                                        <div key={employee.id} className="p-4 rounded-xl border border-muted/20 bg-muted/10 flex items-center gap-4">
                                            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                                                {employee.name.charAt(0)}
                                            </div>
                                            <div className="flex-1 overflow-hidden">
                                                <p className="font-semibold truncate">{getDisplayName(employee.id, employee.name)}</p>
                                                <p className="text-xs text-muted-foreground truncate">{employee.position}</p>
                                                <div className="flex items-center gap-3 mt-2">
                                                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                                        <Layers className="h-3 w-3" />
                                                        {tasks.filter(t => t.assignedTo === employee.id).length} Tasks
                                                    </div>
                                                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                                        <Clock className="h-3 w-3" />
                                                        {tasks.filter(t => t.assignedTo === employee.id && t.status === 'in-progress').length} Active
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                {teamEmployees.length === 0 && (
                                        <div className="col-span-3 text-center py-8 text-muted-foreground">
                                            No team members found. Click "Add Member" to add people to this project.
                                        </div>
                                    )}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            <ProjectTaskForm
                open={taskFormOpen}
                onOpenChange={(open) => {
                    setTaskFormOpen(open);
                    if (!open) setEditingTask(null);
                }}
                task={editingTask}
                onSubmit={editingTask ? handleSaveEditedTask : handleAddTask}
            />

            <DeleteConfirmDialog
                open={!!pendingDelete}
                onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
                title={pendingDelete?.kind === 'task' ? 'Delete task?' : 'Delete expense?'}
                description={`"${pendingDelete?.name ?? ''}" will be removed from this project. This cannot be undone.`}
                onConfirm={confirmPendingDelete}
            />

            <ProjectCostForm
                open={costFormOpen}
                onOpenChange={(open) => {
                    setCostFormOpen(open);
                    if (!open) setEditingCost(null);
                }}
                onSubmit={handleAddCost}
                cost={editingCost}
            />

            {/* Add Member Dialog */}
            <Dialog open={memberFormOpen} onOpenChange={setMemberFormOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Add Team Member</DialogTitle>
                        <DialogDescription>
                            Select employees to add to this project team.
                        </DialogDescription>
                    </DialogHeader>
                    <ScrollArea className="max-h-[300px] pr-4">
                        <div className="space-y-2">
                            {addableEmployees
                                .map((employee) => (
                                    <div
                                        key={employee.id}
                                        className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
                                        onClick={async () => {
                                            try {
                                                await handleAddMember(employee.id);
                                                toast({
                                                    title: "Member Added",
                                                    description: `${employee.name} added to project team.`
                                                });
                                            } catch (error) {
                                                console.error('Could not add team member:', error);
                                                toast({ title: 'Not saved', description: 'Could not add them to the team. Please try again.', variant: 'destructive' });
                                            }
                                        }}
                                    >
                                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
                                            {employee.name.charAt(0)}
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-sm font-medium">{employee.name}</p>
                                            <p className="text-xs text-muted-foreground">{employee.position}</p>
                                        </div>
                                        <Button variant="ghost" size="sm" className="shrink-0">
                                            <Plus className="h-3 w-3" />
                                        </Button>
                                    </div>
                                ))}
                            {addableEmployees.length === 0 && (
                                <p className="text-center py-6 text-muted-foreground text-sm">
                                    All employees are already in the team.
                                </p>
                            )}
                        </div>
                    </ScrollArea>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setMemberFormOpen(false)}>
                            Done
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleTaskAttachmentUpload}
                accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png,.mp4"
            />
        </MainLayout>
    );
};

export default ProjectManagement;
