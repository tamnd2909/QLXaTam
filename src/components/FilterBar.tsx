import { ReactNode } from 'react';

interface FilterBarProps {
  children: ReactNode;
  right?: ReactNode;
  padding?: string;
}

export function FilterBar({
  children,
  right,
  padding = '18px',
}: FilterBarProps) {
  return (
    <div
      className="flex items-end justify-between gap-[16px] border-b"
      style={{ padding, borderColor: '#E4EAF0' }}
    >
      <div className="flex flex-wrap items-end gap-[14px]">{children}</div>
      {right && <div className="flex items-center gap-[10px]">{right}</div>}
    </div>
  );
}

interface FilterFieldProps {
  label: string;
  children: ReactNode;
  width?: string;
}

export function FilterField({ label, children, width }: FilterFieldProps) {
  return (
    <div className="flex flex-col gap-[6px]" style={{ width }}>
      <label
        className="leading-none whitespace-nowrap"
        style={{ fontSize: '12px', fontWeight: 600, color: '#64748B' }}
      >
        {label}
      </label>
      {children}
    </div>
  );
}
