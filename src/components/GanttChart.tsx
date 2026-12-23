import { useState } from 'react';
import {
  GanttScheduleStatus,
  GanttTask,
  MachineCatalogItem,
  ShiftConfigItem,
} from '../types/erp';
import { formatHourFloat, parseShiftWindow } from '../utils/planningEngine';

const STATUS_COLOR: Record<GanttScheduleStatus, string> = {
  planned: '#3579BB', // Xanh dương: phân bổ dự kiến
  confirmed: '#24866B', // Xanh lá: đã xác nhận phân bổ
  waiting: '#D69A37', // Vàng cam: chờ cuộn
  running: '#19805D', // Xanh lá đậm: đang gia công
  done: '#24866B', // Xanh lá: hoàn thành
};

interface GanttChartProps {
  machines: MachineCatalogItem[];
  shifts: ShiftConfigItem[];
  tasks: GanttTask[];
  onTaskClick?: (task: GanttTask) => void;
  onTaskMove?: (taskId: string, newMachineId: string, newStartHour: number) => void;
}

export function GanttChart({
  machines,
  shifts,
  tasks,
  onTaskClick,
  onTaskMove,
}: GanttChartProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoverCell, setHoverCell] = useState<string | null>(null);

  const window = parseShiftWindow(shifts);
  const startHour = Math.floor(window.startHour);
  const endHour = Math.ceil(window.endHour);
  const totalHours = Math.max(1, endHour - startHour);
  const hourSlots = Array.from({ length: totalHours }, (_, i) => startHour + i);

  const breakLeftPct =
    ((window.breakStart - startHour) / totalHours) * 100;
  const breakWidthPct =
    ((window.breakEnd - window.breakStart) / totalHours) * 100;

  return (
    <div className="flex flex-col">
      <div
        className="w-full overflow-x-auto border"
        style={{ borderColor: '#DCE4ED' }}
      >
        <div className="min-w-[860px]">
          <div
            className="flex w-full items-stretch"
            style={{ backgroundColor: '#195786', color: '#FFFFFF' }}
          >
            <div
              className="flex w-[228px] shrink-0 items-center px-[12px] py-[11px] text-[13px] font-semibold"
              style={{ borderRight: '1px solid rgba(255,255,255,0.22)' }}
            >
              Chuyền xả tấm
            </div>
            <div
              className="grid flex-1"
              style={{ gridTemplateColumns: `repeat(${totalHours}, 1fr)` }}
            >
              {hourSlots.map((hour) => (
                <div
                  key={hour}
                  className="erp-tabular flex items-center justify-center whitespace-nowrap py-[11px] text-[13px] font-semibold"
                  style={{
                    borderRight:
                      hour < endHour - 1
                        ? '1px solid rgba(255,255,255,0.18)'
                        : 'none',
                  }}
                >
                  {formatHourFloat(hour)}
                </div>
              ))}
            </div>
          </div>

          {machines.map((machine, mIdx) => {
            const machineTasks = tasks.filter(
              (t) => t.machineId === machine.maMay
            );
            const busyHours = machineTasks.reduce(
              (sum, t) => sum + (t.endHour - t.startHour),
              0
            );
            const loadPct = Math.round(
              (busyHours / window.availableHours) * 100
            );
            const rowBg = mIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';

            return (
              <div
                key={machine.maMay}
                className="flex w-full items-stretch"
                style={{
                  minHeight: '76px',
                  backgroundColor: rowBg,
                  borderTop: '1px solid #E4EAF0',
                }}
              >
                <div
                  className="flex w-[228px] shrink-0 flex-col justify-center gap-[2px] px-[12px] py-[8px]"
                  style={{
                    color: '#193F63',
                    borderRight: '1px solid #DCE4ED',
                  }}
                >
                  <span className="whitespace-nowrap text-[13px] font-semibold">
                    {machine.tenMay}
                  </span>
                  <span className="erp-tabular text-[11.5px] text-[#64748B]">
                    Năng suất: {machine.nangLucMay} tấm/h
                  </span>
                  <span
                    className="erp-tabular text-[11.5px]"
                    style={{
                      color: loadPct >= 90 ? '#DC2626' : '#475569',
                    }}
                  >
                    Đã PB {Number(busyHours.toFixed(1))}h / {window.availableHours}h · Tải{' '}
                    <strong>{loadPct}%</strong>
                  </span>
                </div>

                <div className="relative flex-1">
                  <div
                    className="grid h-full w-full"
                    style={{ gridTemplateColumns: `repeat(${totalHours}, 1fr)` }}
                  >
                    {hourSlots.map((hour) => {
                      const isBreak =
                        hour >= window.breakStart && hour < window.breakEnd;
                      const cellKey = `${machine.maMay}-${hour}`;
                      const isOver = hoverCell === cellKey && !isBreak;
                      return (
                        <div
                          key={hour}
                          className="h-full"
                          style={{
                            borderRight:
                              hour < endHour - 1 ? '1px solid #E4EAF0' : 'none',
                            backgroundColor: isOver ? '#E7F0FA' : undefined,
                          }}
                          onDragOver={(e) => {
                            if (isBreak || !onTaskMove) return;
                            e.preventDefault();
                            setHoverCell(cellKey);
                          }}
                          onDragLeave={() => {
                            if (hoverCell === cellKey) setHoverCell(null);
                          }}
                          onDrop={(e) => {
                            if (isBreak || !onTaskMove) return;
                            e.preventDefault();
                            setHoverCell(null);
                            const id =
                              e.dataTransfer.getData('text/plain') || draggingId;
                            if (id) {
                              onTaskMove(id, machine.maMay, hour);
                            }
                            setDraggingId(null);
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* Thời gian nghỉ */}
                  {breakWidthPct > 0 && (
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 flex items-center justify-center text-[11px] font-semibold"
                      style={{
                        left: `${breakLeftPct}%`,
                        width: `${breakWidthPct}%`,
                        backgroundColor: '#DCE0E5',
                        color: '#475569',
                      }}
                    >
                      {mIdx === 0 ? 'Nghỉ trưa' : ''}
                    </div>
                  )}

                  {machineTasks.map((task) => {
                    const leftPct =
                      ((task.startHour - startHour) / totalHours) * 100;
                    const widthPct =
                      ((task.endHour - task.startHour) / totalHours) * 100;
                    const canDrag =
                      Boolean(onTaskMove) &&
                      !task.isConfirmed &&
                      !task.isDispatched &&
                      task.status !== 'done' &&
                      task.status !== 'running';
                    const timeText = `${formatHourFloat(
                      task.startHour
                    )}–${formatHourFloat(task.endHour)}`;
                    const hasAdded =
                      (task.addedHours ?? 0) > 0 &&
                      typeof task.originalEndHour === 'number' &&
                      task.originalEndHour < task.endHour;
                    const origWidthRatio = hasAdded
                      ? Math.max(
                          0.1,
                          (task.originalEndHour! - task.startHour) /
                            Math.max(0.01, task.endHour - task.startHour)
                        )
                      : 1;
                    const label = `${task.maLsx} (${task.maNhom})`;
                    const subLabel = hasAdded
                      ? `${task.originalQty ?? task.qty - (task.addedQty ?? 0)} + ${task.addedQty ?? 0} tấm`
                      : `${task.qty} tấm`;
                    return (
                      <button
                        key={task.id}
                        type="button"
                        draggable={canDrag}
                        onDragStart={(e) => {
                          if (!canDrag) return;
                          setDraggingId(task.id);
                          e.dataTransfer.setData('text/plain', task.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setHoverCell(null);
                        }}
                        onClick={() => onTaskClick?.(task)}
                        title={`${task.maLsx} · Nhóm ${task.maNhom} · ${timeText} · ${task.qty} tấm${
                          hasAdded
                            ? ` (bổ sung +${task.addedQty ?? 0} tấm: ${(
                                task.mergedLsxCodes ?? []
                              ).join(', ')})`
                            : ''
                        }${task.waitReason ? ` · ${task.waitReason}` : ''}${
                          canDrag ? ' · Kéo để đổi chuyền/giờ' : ' · Đã khóa xác nhận'
                        }`}
                        className="absolute top-[12px] bottom-[12px] flex overflow-hidden p-0 text-left text-white hover:opacity-90"
                        style={{
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                          backgroundColor: STATUS_COLOR[task.status],
                          borderRadius: '4px',
                          border:
                            task.status === 'running'
                              ? '1.5px solid #0F4F39'
                              : 'none',
                          cursor: canDrag ? 'grab' : 'pointer',
                          opacity: draggingId === task.id ? 0.55 : 1,
                        }}
                      >
                        <div
                          className="flex h-full flex-col justify-center overflow-hidden px-[8px]"
                          style={{ width: `${origWidthRatio * 100}%` }}
                        >
                          <span className="truncate text-[11.5px] font-bold leading-tight">
                            {label}
                          </span>
                          <span className="erp-tabular truncate text-[10.5px] leading-tight opacity-90">
                            {subLabel}
                          </span>
                        </div>
                        {hasAdded && (
                          <div
                            className="flex h-full items-center justify-center overflow-hidden text-[10px] font-bold"
                            style={{
                              width: `${(1 - origWidthRatio) * 100}%`,
                              backgroundColor: '#F5B971',
                              color: '#6B3608',
                              borderLeft: '1px solid rgba(255,255,255,0.65)',
                            }}
                          >
                            +{task.addedQty ?? 0}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-[10px] flex flex-wrap items-center justify-between gap-[14px] text-[12.5px]">
        <div className="flex flex-wrap items-center gap-[18px]">
          <LegendItem color="#3579BB" label="Phân bổ dự kiến" />
          <LegendItem color="#24866B" label="Đã xác nhận" />
          <LegendItem color="#D69A37" label="Chờ cuộn" />
          <LegendItem color="#F5B971" label="Thời gian bổ sung (phát sinh)" />
          <LegendItem
            color="#DCE0E5"
            label={`Thời gian nghỉ (${formatHourFloat(
              window.breakStart
            )}–${formatHourFloat(window.breakEnd)})`}
            bordered
          />
        </div>
        {onTaskMove && (
          <span className="text-[12px]" style={{ color: '#64748B' }}>
            Kéo thả lệnh dự kiến để điều chỉnh chuyền hoặc khung giờ (lệnh đã xác nhận được khóa)
          </span>
        )}
      </div>
    </div>
  );
}

function LegendItem({
  color,
  label,
  bordered = false,
}: {
  color: string;
  label: string;
  bordered?: boolean;
}) {
  return (
    <div className="flex items-center gap-[7px]" style={{ color: '#334155' }}>
      <span
        className="inline-block h-[13px] w-[16px] shrink-0"
        style={{
          backgroundColor: color,
          borderRadius: '3px',
          border: bordered ? '1px solid #CBD5E1' : 'none',
        }}
        aria-hidden="true"
      />
      <span className="whitespace-nowrap">{label}</span>
    </div>
  );
}
