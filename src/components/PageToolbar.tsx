import { ReactNode } from 'react';

interface PageToolbarProps {
  left?: ReactNode;
  right?: ReactNode;
}

export function PageToolbar({ left, right }: PageToolbarProps) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-[16px]">
      <div className="flex items-center gap-[10px]">{left}</div>
      <div className="flex items-center gap-[10px]">{right}</div>
    </div>
  );
}
