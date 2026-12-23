import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';

interface CommonModalProps {
  title: string;
  width: number;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
  bodyPadding?: string;
  noShadow?: boolean;
}

export function CommonModal({
  title,
  width,
  onClose,
  children,
  footer,
  bodyPadding = '20px 24px',
  noShadow = false,
}: CommonModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-[20px]"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.42)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[calc(100vh-40px)] flex-col border"
        style={{
          width: `min(${width}px, 100%)`,
          backgroundColor: '#FFFFFF',
          borderColor: '#DCE4ED',
          borderRadius: '9px',
          boxShadow: noShadow
            ? 'none'
            : '0 14px 36px rgba(15, 23, 42, 0.22)',
        }}
      >
        <div
          className="flex shrink-0 items-center justify-between border-b px-[24px] py-[15px]"
          style={{ borderColor: '#E4EAF0' }}
        >
          <h2
            className="m-0 leading-[1.25]"
            style={{ fontSize: '20px', fontWeight: 700, color: '#193F63' }}
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="flex h-[30px] w-[30px] items-center justify-center rounded-[5px] border-0 bg-transparent hover:bg-[#F1F5F9]"
            style={{ color: '#64748B', cursor: 'pointer' }}
          >
            <X className="h-[19px] w-[19px]" strokeWidth={2} />
          </button>
        </div>

        <div
          className="flex flex-1 flex-col overflow-y-auto"
          style={{ padding: bodyPadding }}
        >
          {children}
        </div>

        <div
          className="flex shrink-0 items-center justify-end gap-[10px] border-t px-[24px] py-[13px]"
          style={{
            borderColor: '#E4EAF0',
            backgroundColor: '#F8FAFC',
            borderBottomLeftRadius: '9px',
            borderBottomRightRadius: '9px',
          }}
        >
          {footer}
        </div>
      </div>
    </div>
  );
}
