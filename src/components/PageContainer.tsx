import { ReactNode } from 'react';

export interface PageTab {
  key: string;
  label: string;
}

interface PageContainerProps {
  tabs?: PageTab[];
  activeTab?: string;
  onTabChange?: (key: string) => void;
  children: ReactNode;
  className?: string;
}

export function PageContainer({
  tabs,
  activeTab,
  onTabChange,
  children,
  className = '',
}: PageContainerProps) {
  return (
    <section
      className={`flex flex-col border ${className}`}
      style={{
        backgroundColor: '#FFFFFF',
        borderColor: '#DCE4ED',
        borderRadius: '7px',
      }}
    >
      {tabs && tabs.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-[28px] border-b px-[18px]"
          style={{ borderColor: '#DCE4ED' }}
        >
          {tabs.map((tab) => {
            const isActive = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onTabChange?.(tab.key)}
                className="relative border-0 bg-transparent px-0 py-[14px] text-[14px] whitespace-nowrap"
                style={{
                  cursor: onTabChange ? 'pointer' : 'default',
                  fontWeight: isActive ? 700 : 400,
                  color: isActive ? '#12588F' : '#64748B',
                  borderBottom: isActive
                    ? '3px solid #17629C'
                    : '3px solid transparent',
                  marginBottom: '-1px',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}
      {children}
    </section>
  );
}
