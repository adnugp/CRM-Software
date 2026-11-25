import React from 'react';
import PageHelp from '@/components/help/PageHelp';

interface PageHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

const PageHeader: React.FC<PageHeaderProps> = ({ title, description, action }) => {
  return (
    <div className="flex items-center justify-between mb-6 animate-slide-up">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
        {/* "How this page works" guide, when this page has one. */}
        <PageHelp />
      </div>
      {action && <div>{action}</div>}
    </div>
  );
};

export default PageHeader;
