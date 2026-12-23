import { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { CommonModal } from '../components/CommonModal';
import { DataTable } from '../components/DataTable';
import { AdjustmentHistoryModal } from '../components/EmergentPlanModals';
import { GanttChart } from '../components/GanttChart';
import { PageContainer, PageTab } from '../components/PageContainer';
import { getPlanStatusTone, StatusText } from '../components/StatusText';
import { useErp } from '../context/ErpContext';
import { formatNumber, formatSheetSpec } from '../data/initialState';
import { GanttTask, SchedulingSubKey } from '../types/erp';
import {
  DEFAULT_SCHEDULE_BASE_DATE,
  formatHourFloat,
  parseViDateMs,
} from '../utils/planningEngine';

const SCHEDULING_TABS: PageTab[] = [
  { key: 'phan-bo-ke-hoach', label: 'Lịch phân bổ dự kiến' },
  { key: 'lich-giao-viec', label: 'Lịch giao việc' },
];

const BASE_DATES = [
  '21/12/2026',
  '22/12/2026',
  '23/12/2026',
  '24/12/2026',
  '25/12/2026',
  '26/12/2026',
];

export function SchedulingPage() {
  const {
    state,
    schedulingSub,
    setSchedulingSub,
    moveGanttTask,
    confirmDailyAllocation,
  } = useErp();

  const [selectedDate, setSelectedDate] = useState(DEFAULT_SCHEDULE_BASE_DATE);
  const [viewMode, setViewMode] = useState<'hour' | 'day'>('hour');
  const [activeTask, setActiveTask] = useState<GanttTask | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  const scheduleDates = useMemo(() => {
    const set = new Set<string>(BASE_DATES);
    state.ganttTasks.forEach((t) => set.add(t.date));
    return Array.from(set).sort((a, b) => parseViDateMs(a) - parseViDateMs(b));
  }, [state.ganttTasks]);

  const activeMachines = useMemo(
    () => state.machines.filter((m) => m.trangThai === 'Hoạt động'),
    [state.machines]
  );

  const dayTasks = useMemo(
    () =>
      state.ganttTasks
        .filter((t) => t.date === selectedDate)
        .sort((a, b) => a.machineId.localeCompare(b.machineId) || a.startHour - b.startHour),
    [state.ganttTasks, selectedDate]
  );

  const eligibleTodayCount = useMemo(
    () =>
      dayTasks.filter((t) => {
        if (t.isConfirmed || t.isDispatched) return false;
        const plan = state.plans.find((p) => p.id === t.planId);
        return (
          Boolean(plan) &&
          (plan?.soTamCanXa ?? 0) > 0 &&
          plan?.trangThaiXacNhanCuon !== 'Không cần xả'
        );
      }).length,
    [dayTasks, state.plans]
  );

  const getScheduleStatusLabel = (t: GanttTask) => {
    if (t.status === 'done') return { label: 'Hoàn thành', tone: 'success' as const };
    if (t.status === 'running') return { label: 'Đang gia công', tone: 'info' as const };
    if (t.isConfirmed || t.status === 'confirmed')
      return { label: 'Đã xác nhận', tone: 'success' as const };
    if (t.status === 'waiting')
      return { label: 'Chờ cuộn', tone: 'warning' as const };
    return { label: 'Phân bổ dự kiến', tone: 'info' as const };
  };

  return (
    <AppLayout pageTitle="Phân bổ và giao việc">
      {/* Thanh điều khiển */}
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div className="flex flex-wrap items-center gap-[10px]">
          <div className="flex items-center gap-[8px]">
            <span className="text-[13px] font-semibold text-[#64748B]">
              Ngày:
            </span>
            <select
              className="erp-select erp-tabular w-[138px]"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            >
              {scheduleDates.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="erp-btn-secondary h-[36px] px-[12px]"
            onClick={() => setSelectedDate(DEFAULT_SCHEDULE_BASE_DATE)}
          >
            Hôm nay
          </button>

          <div
            className="flex items-center border p-[2px]"
            style={{
              borderColor: '#DCE4ED',
              borderRadius: '5px',
              backgroundColor: '#FFFFFF',
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('hour')}
              className="border-0 px-[12px] py-[6px] text-[13px] whitespace-nowrap"
              style={{
                cursor: 'pointer',
                borderRadius: '4px',
                fontWeight: viewMode === 'hour' ? 700 : 400,
                backgroundColor: viewMode === 'hour' ? '#E7F0FA' : 'transparent',
                color: viewMode === 'hour' ? '#12588F' : '#64748B',
              }}
            >
              Theo giờ
            </button>
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className="border-0 px-[12px] py-[6px] text-[13px] whitespace-nowrap"
              style={{
                cursor: 'pointer',
                borderRadius: '4px',
                fontWeight: viewMode === 'day' ? 700 : 400,
                backgroundColor: viewMode === 'day' ? '#E7F0FA' : 'transparent',
                color: viewMode === 'day' ? '#12588F' : '#64748B',
              }}
            >
              Theo ngày
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="button"
            className="erp-btn-primary"
            onClick={() => setConfirmModalOpen(true)}
          >
            Xác nhận phân bổ
          </button>
        </div>
      </div>

      {/* Khung lịch giao việc Gantt */}
      <PageContainer
        tabs={SCHEDULING_TABS}
        activeTab={schedulingSub}
        onTabChange={(k) => setSchedulingSub(k as SchedulingSubKey)}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-[10px] px-[18px] py-[11px]"
          style={{ borderBottom: '1px solid #E4EAF0' }}
        >
          <h3 className="m-0 text-[15px] font-semibold text-[#193F63]">
            Lịch Gantt chuyền xả tấm — {selectedDate}
          </h3>
          <span className="text-[12.5px] text-[#64748B]">
            <strong className="erp-tabular text-[#193F63]">
              {dayTasks.length}
            </strong>{' '}
            LSX trong ngày ·{' '}
            <strong className="erp-tabular text-[#19805D]">
              {eligibleTodayCount}
            </strong>{' '}
            LSX chờ xác nhận phân bổ
          </span>
        </div>

        <div className="p-[16px]">
          {viewMode === 'hour' ? (
            <GanttChart
              machines={activeMachines}
              shifts={state.shifts}
              tasks={dayTasks}
              onTaskClick={(t) => setActiveTask(t)}
              onTaskMove={moveGanttTask}
            />
          ) : (
            <DataTable
              columns={[
                {
                  key: 'machine',
                  header: 'Chuyền xả tấm',
                  render: (t) =>
                    state.machines.find((m) => m.maMay === t.machineId)?.tenMay ??
                    t.machineId,
                },
                {
                  key: 'lsx',
                  header: 'Mã LSX',
                  render: (t) => (
                    <button
                      type="button"
                      className="erp-link-btn font-bold"
                      onClick={() => setActiveTask(t)}
                    >
                      {t.maLsx}
                    </button>
                  ),
                },
                {
                  key: 'nhom',
                  header: 'Nhóm quy cách',
                  align: 'center',
                  render: (t) => (
                    <span className="font-semibold text-[#193F63]">
                      {t.maNhom}
                    </span>
                  ),
                },
                {
                  key: 'spec',
                  header: 'Quy cách phôi',
                  render: (t) => {
                    const p = state.plans.find((x) => x.id === t.planId);
                    return p
                      ? `${p.vatLieu} · ${formatSheetSpec(p.day, p.rong, p.dai)}`
                      : '—';
                  },
                },
                {
                  key: 'qty',
                  header: 'Số lượng (tấm)',
                  align: 'right',
                  render: (t) => (
                    <span className="erp-tabular font-semibold">
                      {formatNumber(t.qty)}
                    </span>
                  ),
                },
                {
                  key: 'time',
                  header: 'Khung giờ',
                  align: 'center',
                  render: (t) => (
                    <span className="erp-tabular">
                      {formatHourFloat(t.startHour)}–{formatHourFloat(t.endHour)}
                    </span>
                  ),
                },
                {
                  key: 'st',
                  header: 'Trạng thái',
                  align: 'center',
                  render: (t) => {
                    const info = getScheduleStatusLabel(t);
                    return (
                      <StatusText tone={info.tone} compact>
                        {info.label}
                      </StatusText>
                    );
                  },
                },
              ]}
              rows={dayTasks}
              rowKey={(t) => t.id}
              emptyText={`Chưa có lệnh sản xuất nào được phân bổ trong ngày ${selectedDate}.`}
            />
          )}
        </div>
      </PageContainer>

      {activeTask && (
        <GanttTaskDetailModal
          task={activeTask}
          onClose={() => setActiveTask(null)}
        />
      )}

      {confirmModalOpen && (
        <DailyAllocationConfirmModal
          date={selectedDate}
          dayTasks={dayTasks}
          onClose={() => setConfirmModalOpen(false)}
          onConfirm={() => {
            confirmDailyAllocation(selectedDate);
            setConfirmModalOpen(false);
          }}
        />
      )}
    </AppLayout>
  );
}

function GanttTaskDetailModal({
  task,
  onClose,
}: {
  task: GanttTask;
  onClose: () => void;
}) {
  const { state } = useErp();
  const [showHistory, setShowHistory] = useState(false);
  const machine = state.machines.find((m) => m.maMay === task.machineId);
  const plan = state.plans.find((p) => p.id === task.planId);
  const group = state.specGroups.find((g) => g.maNhom === task.maNhom);
  const hasMerged = (task.addedQty ?? 0) > 0;
  const taskHistory = state.adjustmentHistory.filter(
    (h) => h.maGiaoViec === task.taskCode
  );

  return (
    <>
      <CommonModal
        title={`Chi tiết lịch phân bổ — ${task.maLsx}`}
        width={640}
        noShadow
        onClose={onClose}
        footer={
          <>
            {taskHistory.length > 0 && (
              <button
                type="button"
                className="erp-btn-secondary flex items-center gap-[6px]"
                onClick={() => setShowHistory(true)}
              >
                <History className="h-[14px] w-[14px]" />
                <span>Lịch sử điều chỉnh ({taskHistory.length})</span>
              </button>
            )}
            <button type="button" className="erp-btn-primary" onClick={onClose}>
              Đóng
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-[14px] text-[13.5px]">
        <DetailItem label="Mã LSX" value={task.maLsx} highlight />
        <DetailItem label="Nhóm quy cách" value={task.maNhom} />
        <DetailItem
          label="Chuyền thực hiện"
          value={machine?.tenMay ?? task.machineId}
        />
        <DetailItem
          label="Ngày / Thời gian dự kiến"
          value={`${task.date} · ${formatHourFloat(
            task.startHour
          )}–${formatHourFloat(task.endHour)}`}
          tabular
        />
        <DetailItem
          label="Vật liệu / Quy cách phôi"
          value={
            plan
              ? `${plan.vatLieu} · ${formatSheetSpec(
                  plan.day,
                  plan.rong,
                  plan.dai
                )} mm`
              : '—'
          }
          tabular
        />
        <DetailItem
          label="Số tấm cần xả"
          value={`${formatNumber(task.qty)} tấm`}
          tabular
        />
        <div>
          <div className="text-[12px] text-[#64748B]">
            Trạng thái xác nhận cuộn
          </div>
          <div className="mt-[3px]">
            <StatusText
              tone={getPlanStatusTone(
                plan?.trangThaiXacNhanCuon ?? 'Chờ xác nhận'
              )}
              compact
            >
              {plan?.trangThaiXacNhanCuon ?? 'Chờ xác nhận'}
            </StatusText>
          </div>
        </div>
        <div>
          <div className="text-[12px] text-[#64748B]">
            Trạng thái xác nhận phân bổ
          </div>
          <div className="mt-[3px]">
            <StatusText
              tone={task.isConfirmed ? 'success' : 'warning'}
              compact
            >
              {task.isConfirmed ? 'Đã xác nhận' : 'Chưa xác nhận'}
            </StatusText>
          </div>
        </div>
        <div className="col-span-2">
          <DetailItem
            label="Cuộn xác nhận (theo nhóm)"
            value={
              group && group.coilAllocations.length > 0
                ? group.coilAllocations
                    .map(
                      (a) =>
                        `${a.maCuon} (${formatNumber(a.khoiLuongXacNhan)} kg)`
                    )
                    .join(', ')
                : 'Chưa xác nhận cuộn'
            }
          />
        </div>
        {hasMerged && (
          <div
            className="col-span-2 flex flex-col gap-[8px] rounded-[6px] border p-[12px]"
            style={{
              borderColor: '#F3D2A2',
              backgroundColor: '#FFFBEB',
            }}
          >
            <div className="text-[12.5px] font-bold" style={{ color: '#8C5E14' }}>
              Thông tin gộp kế hoạch phát sinh
            </div>
            <div className="grid grid-cols-2 gap-[10px] text-[12.5px]">
              <DetailItem label="Mã LSX ban đầu" value={task.maLsx} />
              <DetailItem
                label="Mã LSX phát sinh"
                value={(task.mergedLsxCodes ?? []).join(', ') || '—'}
              />
              <DetailItem
                label="Số lượng ban đầu"
                value={`${formatNumber(
                  task.originalQty ?? task.qty - (task.addedQty ?? 0)
                )} tấm`}
                tabular
              />
              <DetailItem
                label="Số lượng bổ sung"
                value={`+${formatNumber(task.addedQty ?? 0)} tấm`}
                tabular
              />
              <DetailItem
                label="Tổng số lượng sau khi gộp"
                value={`${formatNumber(task.qty)} tấm`}
                tabular
                highlight
              />
              <DetailItem
                label="Thời gian gia công tăng thêm"
                value={`+${Math.round((task.addedHours ?? 0) * 60)} phút`}
                tabular
              />
              <div className="col-span-2">
                <DetailItem
                  label="Thời gian hoàn thành cập nhật"
                  value={`${task.date} · ${formatHourFloat(task.endHour)}${
                    typeof task.originalEndHour === 'number'
                      ? ` (ban đầu ${formatHourFloat(task.originalEndHour)})`
                      : ''
                  }`}
                  tabular
                  highlight
                />
              </div>
            </div>
          </div>
        )}
        {task.waitReason && (
          <div
            className="col-span-2 border px-[12px] py-[9px] text-[13px]"
            style={{
              borderColor: '#F3D2A2',
              backgroundColor: '#FFF4E5',
              color: '#92400E',
              borderRadius: '6px',
            }}
          >
            <strong className="block text-[12px]">
              {task.isConfirmed
                ? 'Cảnh báo ảnh hưởng lịch đã xác nhận'
                : 'Ghi chú chờ cuộn'}
            </strong>
            <span>{task.waitReason}</span>
          </div>
        )}
      </div>
      </CommonModal>
      {showHistory && (
        <AdjustmentHistoryModal
          items={taskHistory}
          titleSuffix={task.taskCode}
          onClose={() => setShowHistory(false)}
        />
      )}
    </>
  );
}

function DailyAllocationConfirmModal({
  date,
  dayTasks,
  onClose,
  onConfirm,
}: {
  date: string;
  dayTasks: GanttTask[];
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { state } = useErp();

  const rows = useMemo(
    () =>
      dayTasks.map((t) => {
        const plan = state.plans.find((p) => p.id === t.planId);
        const machine = state.machines.find((m) => m.maMay === t.machineId);
        const alreadyConfirmed = t.isConfirmed || t.isDispatched;
        const needCut =
          Boolean(plan) &&
          (plan?.soTamCanXa ?? 0) > 0 &&
          plan?.trangThaiXacNhanCuon !== 'Không cần xả';
        const eligible = !alreadyConfirmed && needCut;
        return {
          task: t,
          plan,
          machineName: machine?.tenMay ?? t.machineId,
          alreadyConfirmed,
          coilReady: plan?.trangThaiXacNhanCuon === 'Đủ cuộn',
          eligible,
        };
      }),
    [dayTasks, state.plans, state.machines]
  );

  const eligibleCount = rows.filter((r) => r.eligible).length;
  const lockedCount = rows.filter((r) => r.alreadyConfirmed).length;
  const needWarehouseCount = rows.filter((r) => r.eligible && !r.coilReady).length;

  return (
    <CommonModal
      title={`Xác nhận phân bổ theo ngày — ${date}`}
      width={980}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="erp-btn-secondary" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="erp-btn-primary"
            disabled={eligibleCount === 0}
            onClick={onConfirm}
          >
            Xác nhận phân bổ ({eligibleCount} LSX)
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-[14px]">
        <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-4">
          <SummaryBox label="Ngày phân bổ" value={date} color="#193F63" bg="#F8FAFC" border="#DCE4ED" />
          <SummaryBox
            label="Tổng LSX trong ngày"
            value={`${rows.length} LSX`}
            color="#17629C"
            bg="#EEF5FC"
            border="#BFD6EE"
          />
          <SummaryBox
            label="Chờ xác nhận phân bổ"
            value={`${eligibleCount} LSX`}
            color="#19805D"
            bg="#E8F6F0"
            border="#B5DEC9"
          />
          <SummaryBox
            label="Cần kho xác nhận cuộn"
            value={`${needWarehouseCount} LSX`}
            color={needWarehouseCount > 0 ? '#B07820' : '#475569'}
            bg={needWarehouseCount > 0 ? '#FFF4E5' : '#F8FAFC'}
            border={needWarehouseCount > 0 ? '#F3D2A2' : '#DCE4ED'}
          />
        </div>

        <div className="border" style={{ borderColor: '#DCE4ED' }}>
          <DataTable
            columns={[
              {
                key: 'machine',
                header: 'Chuyền',
                width: '136px',
                render: (r) => r.machineName,
              },
              {
                key: 'lsx',
                header: 'Mã LSX',
                width: '86px',
                render: (r) => (
                  <span className="font-bold text-[#17629C]">
                    {r.task.maLsx}
                  </span>
                ),
              },
              {
                key: 'spec',
                header: 'Quy cách phôi',
                width: '165px',
                render: (r) =>
                  r.plan
                    ? `${r.plan.vatLieu} · ${formatSheetSpec(
                        r.plan.day,
                        r.plan.rong,
                        r.plan.dai
                      )}`
                    : '—',
              },
              {
                key: 'qty',
                header: 'Số lượng',
                align: 'right',
                width: '88px',
                render: (r) => (
                  <span className="erp-tabular font-semibold">
                    {formatNumber(r.task.qty)}
                  </span>
                ),
              },
              {
                key: 'start',
                header: 'Bắt đầu',
                align: 'center',
                width: '78px',
                render: (r) => (
                  <span className="erp-tabular">
                    {formatHourFloat(r.task.startHour)}
                  </span>
                ),
              },
              {
                key: 'end',
                header: 'Kết thúc',
                align: 'center',
                width: '78px',
                render: (r) => (
                  <span className="erp-tabular">
                    {formatHourFloat(r.task.endHour)}
                  </span>
                ),
              },
              {
                key: 'coilSt',
                header: 'Xác nhận cuộn',
                align: 'center',
                width: '122px',
                render: (r) => (
                  <StatusText
                    tone={getPlanStatusTone(
                      r.plan?.trangThaiXacNhanCuon ?? 'Chờ xác nhận'
                    )}
                    compact
                  >
                    {r.plan?.trangThaiXacNhanCuon ?? 'Chờ xác nhận'}
                  </StatusText>
                ),
              },
              {
                key: 'cond',
                header: 'Luồng xử lý',
                align: 'center',
                width: '150px',
                render: (r) => {
                  if (r.alreadyConfirmed) {
                    return (
                      <StatusText tone="neutral" compact>
                        Đã xác nhận trước đó
                      </StatusText>
                    );
                  }
                  if (r.coilReady) {
                    return (
                      <StatusText tone="success" compact>
                        Đủ cuộn · Chuyển gia công
                      </StatusText>
                    );
                  }
                  return (
                    <StatusText tone="info" compact>
                      Chuyển sang Quản lý kho
                    </StatusText>
                  );
                },
              },
            ]}
            rows={rows}
            rowKey={(r) => r.task.id}
            headerPadding="9px 8px"
            cellPadding="9px 8px"
            emptyText={`Không có LSX nào được phân bổ trong ngày ${date}.`}
          />
        </div>

        <div className="text-[12.5px] text-[#64748B]">
          Khi xác nhận, hệ thống khóa lịch phân bổ các LSX trong ngày và tự động
          chuyển sang phân hệ <strong>Quản lý kho</strong> để kho nhập số phôi
          tồn và xác nhận cuộn.{' '}
          {lockedCount > 0 && `(${lockedCount} LSX đã xác nhận trước đó sẽ giữ nguyên.) `}
          Các LSX đã đủ cuộn được chuyển thẳng sang cấp phôi và gia công.
        </div>
      </div>
    </CommonModal>
  );
}

function DetailItem({
  label,
  value,
  tabular = false,
  highlight = false,
}: {
  label: string;
  value: string;
  tabular?: boolean;
  highlight?: boolean;
}) {
  return (
    <div>
      <div className="text-[12px] text-[#64748B]">{label}</div>
      <div
        className={`mt-[2px] font-semibold ${tabular ? 'erp-tabular' : ''}`}
        style={{ color: highlight ? '#17629C' : '#193F63' }}
      >
        {value}
      </div>
    </div>
  );
}

function SummaryBox({
  label,
  value,
  bg,
  border,
  color,
}: {
  label: string;
  value: string;
  bg: string;
  border: string;
  color: string;
}) {
  return (
    <div
      className="px-[12px] py-[9px]"
      style={{
        backgroundColor: bg,
        border: `1px solid ${border}`,
        borderRadius: '6px',
      }}
    >
      <div className="text-[11.5px] font-semibold text-[#64748B]">{label}</div>
      <div
        className="erp-tabular mt-[2px] text-[17px] font-bold"
        style={{ color }}
      >
        {value}
      </div>
    </div>
  );
}
