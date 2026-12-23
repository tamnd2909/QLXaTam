import { ReactNode } from 'react';
import { useErp } from '../context/ErpContext';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';

interface AppLayoutProps {
  pageTitle: string;
  children: ReactNode;
}

export function AppLayout({ pageTitle, children }: AppLayoutProps) {
  const { activeMenu, setActiveMenu, toast } = useErp();

  return (
    <div
      className="flex min-h-screen w-full flex-col"
      style={{ backgroundColor: '#F3F6FA' }}
    >
      <AppHeader />

      <div className="flex flex-1 items-stretch">
        <AppSidebar activeMenu={activeMenu} onSelect={setActiveMenu} />

        <main
          className="flex min-w-0 flex-1 flex-col p-[22px]"
          style={{ backgroundColor: '#F3F6FA' }}
        >
          <h1
            className="m-0 mb-[14px] shrink-0 leading-[1.2]"
            style={{
              fontSize: '24px',
              fontWeight: 700,
              color: '#193F63',
            }}
          >
            {pageTitle}
          </h1>

          <div className="flex flex-1 flex-col gap-[14px]">{children}</div>
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className="fixed right-[24px] bottom-[24px] z-50 border px-[16px] py-[12px] text-[14px] font-semibold"
          style={{
            borderRadius: '6px',
            backgroundColor: '#FFFFFF',
            borderColor:
              toast.tone === 'success'
                ? '#19805D'
                : toast.tone === 'warning'
                ? '#B07820'
                : '#17629C',
            color:
              toast.tone === 'success'
                ? '#19805D'
                : toast.tone === 'warning'
                ? '#B07820'
                : '#12588F',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
          }}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
