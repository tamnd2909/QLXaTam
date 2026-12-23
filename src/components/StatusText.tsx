import {
  AllocationConfirmStatus,
  CoilConfirmStatus,
  CoilStatus,
  PlanStatus,
  StatusTone,
} from '../types/erp';

const TONE_STYLES: Record<
  StatusTone,
  { color: string; bg: string; border: string }
> = {
  success: { color: '#19805D', bg: '#E8F6F0', border: '#B5DEC9' },
  warning: { color: '#B07820', bg: '#FFF4E5', border: '#F3D2A2' },
  danger: { color: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
  info: { color: '#17629C', bg: '#E7F0FA', border: '#BFD6EE' },
  neutral: { color: '#475569', bg: '#F1F5F9', border: '#CBD5E1' },
  ready: { color: '#12588F', bg: '#E7F0FA', border: '#9EC0E2' },
};

export function getPlanStatusTone(
  status: PlanStatus | CoilConfirmStatus | AllocationConfirmStatus
): StatusTone {
  switch (status) {
    case 'Chờ xác nhận':
    case 'Chưa xác nhận':
      return 'warning';
    case 'Đủ cuộn':
      return 'ready';
    case 'Chờ cuộn':
      return 'danger';
    case 'Không cần xả':
      return 'neutral';
    case 'Đã phân bổ':
      return 'info';
    case 'Đã xác nhận':
    case 'Đã giao việc':
    case 'Hoàn thành':
      return 'success';
    case 'Đang gia công':
      return 'info';
    default:
      return 'neutral';
  }
}

export function getCoilStatusTone(status: CoilStatus): StatusTone {
  switch (status) {
    case 'Khả dụng':
      return 'success';
    case 'Chưa về':
      return 'warning';
    case 'Đang sử dụng':
      return 'info';
    case 'Hết cuộn':
      return 'neutral';
    default:
      return 'neutral';
  }
}

interface StatusTextProps {
  tone: StatusTone;
  children: string;
  compact?: boolean;
}

export function StatusText({
  tone,
  children,
  compact = false,
}: StatusTextProps) {
  const style = TONE_STYLES[tone];
  return (
    <span
      className="inline-block whitespace-nowrap font-semibold"
      style={{
        backgroundColor: style.bg,
        color: style.color,
        border: `1px solid ${style.border}`,
        borderRadius: '4px',
        padding: compact ? '2px 7px' : '3px 9px',
        fontSize: compact ? '12px' : '12.5px',
        lineHeight: 1.25,
      }}
    >
      {children}
    </span>
  );
}
