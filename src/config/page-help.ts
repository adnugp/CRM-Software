// Short "How this page works" guides, one per sidebar tab. Shown by
// src/components/help/PageHelp.tsx (opened by the button next to each page
// title, and once automatically on someone's first visit to a page).
// No imports, so the unit tests can load this file directly.

export interface HelpTopic {
  /** Used to remember who has seen it; keep it stable. */
  id: string;
  title: string;
  intro: string;
  steps: string[];
}

interface HelpEntry {
  /** A path, or a path ending in "/:id" for a record's own page. */
  path: string;
  staff: HelpTopic;
  /** What a client sees instead, when the page is open to clients. */
  client?: HelpTopic;
}

const ENTRIES: HelpEntry[] = [
  {
    path: '/',
    staff: {
      id: 'dashboard',
      title: 'Dashboard',
      intro: 'Your starting point: a quick view of what needs attention today.',
      steps: [
        'The cards at the top count running projects, running tenders, pending payments and all projects and tenders.',
        'Follow-ups due lists the deals you promised to get back to. Red means the date has passed.',
        'Pipeline shows the value of open deals. Click "Open the deals board" to work on them.',
        'The bell at the top shows alerts: overdue payments, expiring registrations and close deadlines.',
      ],
    },
    client: {
      id: 'dashboard-client',
      title: 'Your dashboard',
      intro: 'An overview of the projects your supplier is running for you.',
      steps: [
        'The cards at the top show your projects, the milestones reached and the people working on them.',
        'Recent Projects lists your latest projects with their status, and the milestones list shows what was finished recently.',
        'Open Projects in the menu to see each project in detail.',
      ],
    },
  },
  {
    path: '/deals',
    staff: {
      id: 'deals',
      title: 'Deals',
      intro: 'Your sales pipeline, from first lead to won work.',
      steps: [
        'Click "New deal" to add a sales opportunity with its company, value and expected close date.',
        'On the Board, drag a deal card to the next stage: Lead, Qualified, Proposal, Negotiation, then Won or Lost.',
        'Switch to List to sort by value, follow-up date or expected close.',
        'Open a deal to log calls and meetings and set the next follow-up date, so it appears on the Dashboard.',
      ],
    },
  },
  {
    path: '/companies',
    staff: {
      id: 'companies',
      title: 'Companies',
      intro: 'The companies you sell to, with their people and deals in one place.',
      steps: [
        'Click "New company" to add a customer or prospect.',
        'Use the search box to find a company quickly.',
        'Open a company to see its contacts, its deals and the activity with it.',
      ],
    },
  },
  {
    path: '/contacts',
    staff: {
      id: 'contacts',
      title: 'Contacts',
      intro: 'The people you deal with at each company.',
      steps: [
        'Click "New contact" and pick the company the person works for.',
        'Add their job title, email and phone so the whole team can reach them.',
        'Open a contact to see their company and the deals they are part of.',
      ],
    },
  },
  {
    path: '/projects',
    staff: {
      id: 'projects',
      title: 'Projects',
      intro: 'Every project your company is running, with its progress and deadline.',
      steps: [
        'Click "New Project" to add one. Give it a client, a division, a lead person and a deadline.',
        'Use the search box and the filters to narrow the list by company, division, status or assignee.',
        'Click a project name to open it and manage tasks, costs, documents and the team.',
        'Use the document button in a row to attach drawings, contracts or reports.',
      ],
    },
    client: {
      id: 'projects-client',
      title: 'Your projects',
      intro: 'The projects your supplier is running for your company.',
      steps: [
        'Each row shows the project status, how far along it is and its deadline.',
        'Click a project name to see its milestones and shared documents.',
        'If something looks wrong, contact your project lead. You can view but not change projects.',
      ],
    },
  },
  {
    path: '/projects/:id',
    staff: {
      id: 'project-page',
      title: 'Project page',
      intro: 'Everything about one project, organised in tabs.',
      steps: [
        'Overview shows the budget, costs, completion and key dates at a glance.',
        'Tasks & Productivity: click "Add Task", assign it and tick it off. The completion updates by itself.',
        'Financial Linkage records costs against the budget, and Executive Report gives a summary you can download as a PDF (admins and managers only).',
        'Team & HR lists who works on the project. Click "Add Team Member" to add someone from Employees.',
        'Project documents are attached from the Projects list, with the document button in the project row.',
      ],
    },
    client: {
      id: 'project-page-client',
      title: 'Project page',
      intro: 'The details of one of your projects.',
      steps: [
        'Overview shows progress and key dates.',
        'Project Milestones shows what has been done and what is next.',
        'Document Vault holds files your supplier has shared with you.',
      ],
    },
  },
  {
    path: '/tenders',
    staff: {
      id: 'tenders',
      title: 'Tenders',
      intro: 'Track every tender you are preparing or have submitted.',
      steps: [
        'Click "New Tender" and fill in the entity, the Rfq/Rfp code, the platform and the closing date.',
        'To add many at once, click "Bulk upload": download the template, fill it in Excel, then upload it. You can also upload your existing tender register.',
        'Click a tender to see all its details, including days to opening and closing.',
        'Keep the status up to date: running, submitted, to be evaluated, then winner, awarded or cancelled.',
        'Tenders with a close closing date show up in the alerts bell.',
      ],
    },
  },
  {
    path: '/registrations',
    staff: {
      id: 'registrations',
      title: 'Registrations',
      intro: 'Company registrations, licences and certificates, with their expiry dates.',
      steps: [
        'Click "New Registration" and enter its type, registration date and expiry date.',
        'To add many at once, click "Bulk upload", download the template, fill it in and upload it. You see what will be saved before anything is.',
        'The cards at the top show how many are active, pending or expired.',
        'You get an alert in the bell 30 days before something expires, so you can renew it in time.',
      ],
    },
  },
  {
    path: '/files',
    staff: {
      id: 'files',
      title: 'Files',
      intro: 'A shared place for company documents that are not tied to one project.',
      steps: [
        'Click "Upload File", give it a name and division, then choose one or more files.',
        'Search and filter to find a document quickly.',
        'Use the actions in each row to download, view or remove a file.',
      ],
    },
  },
  {
    path: '/payments',
    staff: {
      id: 'payments',
      title: 'Payments & Subscriptions',
      intro: 'Money you are waiting for and the services you pay for every month or year.',
      steps: [
        'On Pending Payments, click "Add Payment" to record an amount, who owes it and the due date.',
        'Mark a payment as paid when the money arrives. Unpaid payments past their due date show as overdue in the bell.',
        'On Subscriptions, click "Add Subscription" to track software and services with their next billing date.',
      ],
    },
  },
  {
    path: '/partners',
    staff: {
      id: 'partners',
      title: 'Partners',
      intro: 'The companies you work with: suppliers, subcontractors and partners.',
      steps: [
        'Click "Add Partner" and fill in the company and contact details, services and licenses.',
        'Use "Bulk upload" to add many partners at once from the Excel template.',
        'Click a partner\'s name to see all their services and licenses, or to edit them.',
        'Search by name, company, service or license.',
      ],
    },
  },
  {
    path: '/team',
    staff: {
      id: 'team',
      title: 'Team',
      intro: 'How many tenders each person is working on, has submitted and has had close.',
      steps: [
        'Each row is one person. A tender with two assignees counts for both of them.',
        '"Working on" counts Running tenders. "Closed" counts tenders whose closing date passed while they were still Running.',
        'Click a number to open the Tenders page showing just those tenders.',
        'Only managers and admins can see this page.',
      ],
    },
  },
  {
    path: '/employees',
    staff: {
      id: 'employees',
      title: 'Employees',
      intro: 'Your staff directory: departments, positions and contact details.',
      steps: [
        'Everyone who signs in to the app appears here automatically, marked "Login".',
        'Click "Add Employee" for staff who do not use the app, such as site workers.',
        'Adding someone here does not give them a login. To let them sign in, an admin clicks the invite button on their row and sends them the link. When they join, their two records become one.',
        'Open an employee to fill in their department, position and phone.',
      ],
    },
  },
  {
    path: '/settings',
    staff: {
      id: 'settings',
      title: 'Settings',
      intro: 'Your profile, your company and who can use the app.',
      steps: [
        'Profile Information: update your name and photo. Security & Access: change your password.',
        'Admins: under Administrative Controls → Team, invite staff or clients. Copy the link and send it to them. It works for 7 days.',
        'Company settings: change the company name, logo and divisions.',
        'App Theme: choose light or dark mode, or follow your device.',
      ],
    },
    client: {
      id: 'settings-client',
      title: 'Settings',
      intro: 'Your name, photo and password.',
      steps: [
        'Profile Information: change your name or add a photo, then save.',
        'Security & Access: change your password. You need your current one; if you forgot it, use "Forgot password?" on the sign-in page.',
        'App Theme: choose light or dark mode, or follow your device.',
      ],
    },
  },
  {
    path: '/platform',
    staff: {
      id: 'platform',
      title: 'Platform',
      intro: 'Every company using ProjectDesk (only you see this).',
      steps: [
        'Each row shows a company, its plan, how many staff places it uses and when its trial ends.',
        'Use the actions to extend a trial or change a plan.',
      ],
    },
  },
];

const matches = (entryPath: string, pathname: string): boolean => {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (entryPath.endsWith('/:id')) {
    const base = entryPath.slice(0, -'/:id'.length);
    return clean.startsWith(`${base}/`) && !clean.slice(base.length + 1).includes('/');
  }
  return clean === entryPath || (entryPath === '/' && clean === '/dashboard');
};

/** The guide for a page, or null when the page has none. Clients get their own version. */
export function helpTopicFor(pathname: string, role: string | undefined): HelpTopic | null {
  const entry = ENTRIES.find((e) => matches(e.path, pathname));
  if (!entry) return null;
  return role === 'client' ? entry.client ?? null : entry.staff;
}
