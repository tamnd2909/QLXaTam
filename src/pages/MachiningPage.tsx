import { useMemo, useState } from 'react';
import { Bell, CheckCircle2, Clock, PlayCircle, X } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { CommonModal } from '../components/CommonModal';
import { DataTable, TableColumn } from '../components/DataTable';
import { CoilStackedBarRow } from '../components/EmergentPlanModals';
import { FilterBar, FilterField } from '../components/FilterBar';
import { PageContainer } from '../components/PageContainer';
import { Pagination } from '../components/Pagination';
import { useErp } from '../context/ErpContext';
import {
  calculateRequiredCoilKg,
  formatDecimal,
  formatNumber,
  formatSheetSpec,
  getMaterialDensity,
} from '../data/initialState';
import {
  CoilInventoryItem,
  MachiningCoilActual,
  MachiningStatus,
  MachiningTaskItem,
} from '../types/erp';

const PAGE_SIZE = 10;

function StatusTag({ status }: { status: MachiningStatus }) {
  const styles: Record<
    MachiningStatus,
    { bg: string; color: string; border: string }
  > = {
    'Chờ thực hiện': { bg: '#FFF4E5', color: '#B07820', border: '#F3D2A2' },
    'Đang gia công': { bg: '#E7F0FA', color: '#12588F', border: '#BFD6EE' },
    'Đã hoàn thành': { bg: '#E8F6F0', color: '#19805D', border: '#B5DEC9' },
  };
  const s = styles[status];
  return (
    <span
      className="inline-block whitespace-nowrap px-[9px] py-[3px] text-[12px] font-semibold"
      style={{
        backgroundColor: s.bg,
        color: s.color,
        border: `1px solid ${s.border}`,
        borderRadius: '4px',
        lineHeight: 1.25,
      }}
    >
      {status}
    </span>
  );
}

function getCurrentTimeHHMM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
}

export function MachiningPage() {
  const { state, startMachiningTask } = useErp();

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [machineFilter, setMachineFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MachiningStatus>(
    'all'
  );
  const [page, setPage] = useState(1);

  const [updatingTask, setUpdatingTask] = useState<MachiningTaskItem | null>(
    null
  );
  const [completingTask, setCompletingTask] =
    useState<MachiningTaskItem | null>(null);
  const [sheetListTaskId, setSheetListTaskId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      waiting: state.machiningTasks.filter(
        (t) => t.trangThai === 'Chờ thực hiện'
      ).length,
      running: state.machiningTasks.filter(
        (t) => t.trangThai === 'Đang gia công'
      ).length,
      done: state.machiningTasks.filter((t) => t.trangThai === 'Đã hoàn thành')
        .length,
    }),
    [state.machiningTasks]
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.machiningTasks.filter((t) => {
      if (statusFilter !== 'all' && t.trangThai !== statusFilter) return false;
      if (machineFilter !== 'all' && t.machineId !== machineFilter) return false;
      if (
        q &&
        !t.maNhiemVu.toLowerCase().includes(q) &&
        !t.maLsx.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.machiningTasks, search, machineFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedTasks = useMemo(
    () => filteredTasks.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredTasks, safePage]
  );

  const selectedTask = useMemo(
    () =>
      selectedTaskId
        ? state.machiningTasks.find((t) => t.maNhiemVu === selectedTaskId) ??
          null
        : null,
    [state.machiningTasks, selectedTaskId]
  );

  const sheetListTask = useMemo(
    () =>
      sheetListTaskId
        ? state.machiningTasks.find((t) => t.maNhiemVu === sheetListTaskId) ??
          null
        : null,
    [state.machiningTasks, sheetListTaskId]
  );

  const columns: TableColumn<MachiningTaskItem>[] = [
    {
      key: 'stt',
      header: 'STT',
      align: 'center',
      width: '44px',
      render: (_, idx) => (
        <span className="erp-tabular text-[#64748B]">
          {(safePage - 1) * PAGE_SIZE + idx + 1}
        </span>
      ),
    },
    {
      key: 'maNhiemVu',
      header: 'Mã giao việc',
      width: '98px',
      render: (r) => (
        <span style={{ color: '#17629C', fontWeight: 700 }}>{r.maNhiemVu}</span>
      ),
    },
    {
      key: 'maLsx',
      header: 'Mã LSX',
      width: '86px',
      render: (r) => <span className="font-semibold">{r.maLsx}</span>,
    },
    {
      key: 'tenMay',
      header: 'Chuyền thực hiện',
      width: '132px',
      render: (r) => r.tenMay,
    },
    { key: 'vatLieu', header: 'Vật liệu', width: '74px', render: (r) => r.vatLieu },
    {
      key: 'quyCach',
      header: 'Quy cách phôi',
      width: '136px',
      render: (r) => <span className="erp-tabular">{r.quyCach}</span>,
    },
    {
      key: 'soLuongCanXa',
      header: 'SL kế hoạch',
      align: 'right',
      width: '94px',
      render: (r) => (
        <span className="erp-tabular font-semibold text-[#193F63]">
          {formatNumber(r.soLuongCanXa)}
        </span>
      ),
    },
    {
      key: 'coilIds',
      header: 'Mã cuộn',
      width: '92px',
      render: (r) => (r.coilIds.length > 0 ? r.coilIds.join(', ') : '—'),
    },
    {
      key: 'thoiGian',
      header: 'Thời gian gia công',
      align: 'center',
      width: '148px',
      render: (r) => (
        <span className="erp-tabular text-[12.5px]">{r.thoiGianGiaoViec}</span>
      ),
    },
    {
      key: 'soLuongDaXa',
      header: 'SL đã xả',
      align: 'right',
      width: '82px',
      render: (r) => (
        <span className="erp-tabular font-semibold text-[#19805D]">
          {formatNumber(r.soLuongDaXa)}
        </span>
      ),
    },
    {
      key: 'trangThai',
      header: 'Trạng thái',
      align: 'center',
      width: '122px',
      render: (r) => <StatusTag status={r.trangThai} />,
    },
    {
      key: 'thaoTac',
      header: 'Thao tác',
      align: 'center',
      width: '172px',
      render: (r) => (
        <div className="flex items-center justify-center gap-[8px]">
          <button
            type="button"
            className="erp-link-btn whitespace-nowrap text-[12.5px]"
            onClick={() => setSheetListTaskId(r.maNhiemVu)}
          >
            Tấm xả
          </button>
          <button
            type="button"
            className={
              r.trangThai === 'Chờ thực hiện'
                ? 'erp-btn-sm-primary h-[30px] px-[10px]'
                : r.trangThai === 'Đang gia công'
                ? 'h-[30px] whitespace-nowrap px-[10px] text-[12.5px] font-semibold'
                : 'erp-link-btn whitespace-nowrap text-[12.5px]'
            }
            style={
              r.trangThai === 'Đang gia công'
                ? {
                    backgroundColor: '#E7F0FA',
                    color: '#12588F',
                    border: '1px solid #9EC0E2',
                    borderRadius: '5px',
                    cursor: 'pointer',
                  }
                : undefined
            }
            onClick={() => setSelectedTaskId(r.maNhiemVu)}
          >
            {r.trangThai === 'Chờ thực hiện'
              ? 'Gia công'
              : r.trangThai === 'Đang gia công'
              ? 'Tiếp tục'
              : 'Chi tiết'}
          </button>
        </div>
      ),
    },
  ];

  const toggleStatusCard = (target: MachiningStatus) => {
    setPage(1);
    setStatusFilter((prev) => (prev === target ? 'all' : target));
  };

  return (
    <AppLayout pageTitle="Quản lý gia công">
      {/* Vùng thống kê */}
      <div className="grid grid-cols-1 gap-[14px] md:grid-cols-3">
        <StatCard
          label="Chờ thực hiện"
          count={counts.waiting}
          accent="#D69A37"
          iconBg="#FFF4E5"
          active={statusFilter === 'Chờ thực hiện'}
          icon={<Clock className="h-[18px] w-[18px] text-[#B07820]" strokeWidth={2} />}
          onClick={() => toggleStatusCard('Chờ thực hiện')}
        />
        <StatCard
          label="Đang gia công"
          count={counts.running}
          accent="#17629C"
          iconBg="#E7F0FA"
          active={statusFilter === 'Đang gia công'}
          icon={<PlayCircle className="h-[18px] w-[18px] text-[#17629C]" strokeWidth={2} />}
          onClick={() => toggleStatusCard('Đang gia công')}
        />
        <StatCard
          label="Đã hoàn thành"
          count={counts.done}
          accent="#19805D"
          iconBg="#E8F6F0"
          active={statusFilter === 'Đã hoàn thành'}
          icon={<CheckCircle2 className="h-[18px] w-[18px] text-[#19805D]" strokeWidth={2} />}
          onClick={() => toggleStatusCard('Đã hoàn thành')}
        />
      </div>

      {/* Vùng chi tiết nhiệm vụ đang chọn */}
      {selectedTask && (
        <TaskDetailPanel
          task={selectedTask}
          onClose={() => setSelectedTaskId(null)}
          onOpenSheetList={() => setSheetListTaskId(selectedTask.maNhiemVu)}
          onStart={() => startMachiningTask(selectedTask.maNhiemVu)}
          onUpdate={() => setUpdatingTask(selectedTask)}
          onComplete={() => setCompletingTask(selectedTask)}
        />
      )}

      {/* Vùng danh sách nhiệm vụ */}
      <PageContainer>
        <div
          className="flex items-center justify-between px-[18px] py-[11px]"
          style={{ borderBottom: '1px solid #E4EAF0' }}
        >
          <h2 className="m-0 text-[15px] font-semibold text-[#193F63]">
            Danh sách nhiệm vụ gia công
          </h2>
          {statusFilter !== 'all' && (
            <button
              type="button"
              className="erp-link-btn text-[13px]"
              onClick={() => {
                setStatusFilter('all');
                setPage(1);
              }}
            >
              Hiển thị tất cả
            </button>
          )}
        </div>

        <FilterBar>
          <FilterField label="Tìm kiếm" width="240px">
            <input
              type="text"
              className="erp-input w-full"
              placeholder="Mã nhiệm vụ hoặc LSX..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </FilterField>

          <FilterField label="Chuyền xả tấm" width="180px">
            <select
              className="erp-select w-full"
              value={machineFilter}
              onChange={(e) => {
                setMachineFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">Tất cả</option>
              {state.machines.map((m) => (
                <option key={m.maMay} value={m.maMay}>
                  {m.tenMay}
                </option>
              ))}
            </select>
          </FilterField>

          <FilterField label="Trạng thái" width="175px">
            <select
              className="erp-select w-full"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | MachiningStatus);
                setPage(1);
              }}
            >
              <option value="all">Tất cả</option>
              <option value="Chờ thực hiện">Chờ thực hiện</option>
              <option value="Đang gia công">Đang gia công</option>
              <option value="Đã hoàn thành">Đã hoàn thành</option>
            </select>
          </FilterField>
        </FilterBar>

        <DataTable
          columns={columns}
          rows={pagedTasks}
          rowKey={(r) => r.maNhiemVu}
          isRowSelected={(r) => r.maNhiemVu === selectedTaskId}
          selectedRowBorderColor="#17629C"
          headerPadding="11px 9px"
          cellPadding="11px 9px"
          emptyText="Không có nhiệm vụ gia công phù hợp."
        />

        <Pagination
          leftInfo={
            <span className="erp-tabular">
              Hiển thị {pagedTasks.length} / {filteredTasks.length} nhiệm vụ
            </span>
          }
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={setPage}
          pageSizeText={`${PAGE_SIZE} dòng/trang`}
        />
      </PageContainer>

      {updatingTask && (
        <UpdateProgressModal
          task={updatingTask}
          onClose={() => setUpdatingTask(null)}
        />
      )}

      {completingTask && (
        <CompleteMachiningModal
          task={completingTask}
          onClose={() => setCompletingTask(null)}
        />
      )}

      {sheetListTask && (
        <SheetCutListModal
          task={sheetListTask}
          onClose={() => setSheetListTaskId(null)}
        />
      )}
    </AppLayout>
  );
}

function StatCard({
  label,
  count,
  accent,
  iconBg,
  icon,
  active,
  onClick,
}: {
  label: string;
  count: number;
  accent: string;
  iconBg: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[66px] w-full items-center gap-[12px] px-[16px] text-left"
      style={{
        backgroundColor: active ? '#F5F9FE' : '#FFFFFF',
        borderTop: `1px solid ${active ? accent : '#DCE4ED'}`,
        borderRight: `1px solid ${active ? accent : '#DCE4ED'}`,
        borderBottom: `1px solid ${active ? accent : '#DCE4ED'}`,
        borderLeft: `4px solid ${accent}`,
        borderRadius: '6px',
        cursor: 'pointer',
      }}
    >
      <div
        className="flex h-[36px] w-[36px] shrink-0 items-center justify-center"
        style={{ backgroundColor: iconBg, borderRadius: '6px' }}
      >
        {icon}
      </div>
      <div>
        <div className="text-[12px] font-semibold text-[#64748B]">{label}</div>
        <div className="erp-tabular text-[19px] font-bold leading-tight text-[#193F63]">
          {count} lệnh
        </div>
      </div>
    </button>
  );
}

function TaskDetailPanel({
  task,
  onClose,
  onOpenSheetList,
  onStart,
  onUpdate,
  onComplete,
}: {
  task: MachiningTaskItem;
  onClose: () => void;
  onOpenSheetList: () => void;
  onStart: () => void;
  onUpdate: () => void;
  onComplete: () => void;
}) {
  const { state } = useErp();
  const remaining = Math.max(0, task.soLuongCanXa - task.soLuongDaXa);
  const pct =
    task.soLuongCanXa > 0
      ? Math.min(100, Math.round((task.soLuongDaXa / task.soLuongCanXa) * 100))
      : 0;
  const issuedCoilSet = new Set(
    state.blankIssues
      .filter((b) => b.maNhom === task.maNhom)
      .map((b) => b.maCuon)
  );
  const reqCoilCount = task.coilIds.length;
  const issuedCoilCount = task.coilIds.filter((id) =>
    issuedCoilSet.has(id)
  ).length;
  const allCoilsIssued =
    reqCoilCount > 0 && issuedCoilCount >= reqCoilCount;
  const issueStatusText =
    allCoilsIssued
      ? 'Đã cấp'
      : issuedCoilCount > 0
      ? 'Cấp một phần'
      : 'Chờ cấp';
  const coilsAvailable =
    reqCoilCount > 0 &&
    task.coilIds.every((id) => {
      const c = state.coils.find((x) => x.maCuon === id);
      return c && (c.trangThai === 'Khả dụng' || c.trangThai === 'Đang sử dụng');
    });
  const coilsReady = allCoilsIssued && coilsAvailable;
  const startDisabledReason = !allCoilsIssued
    ? `Chưa cấp đủ cuộn tại Quản lý cấp phôi (${issuedCoilCount}/${reqCoilCount} cuộn)`
    : 'Cuộn chưa sẵn sàng trong kho, không thể bắt đầu gia công';

  return (
    <section
      className="border bg-white"
      style={{ borderColor: '#DCE4ED', borderRadius: '6px' }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-[10px] px-[16px] py-[10px]"
        style={{ borderBottom: '1px solid #E4EAF0', backgroundColor: '#F8FAFC' }}
      >
        <div className="flex flex-wrap items-center gap-[10px]">
          <span className="text-[15px] font-bold text-[#193F63]">
            {task.maNhiemVu} — {task.maLsx}
          </span>
          <span className="text-[#CBD5E1]">|</span>
          <StatusTag status={task.trangThai} />
        </div>

        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="button"
            onClick={onOpenSheetList}
            className="h-[34px] whitespace-nowrap px-[13px] text-[13px] font-semibold"
            style={{
              backgroundColor: '#FFFFFF',
              color: '#17629C',
              border: '1px solid #17629C',
              borderRadius: '5px',
              cursor: 'pointer',
            }}
          >
            Phương án xả tấm
          </button>
          {task.trangThai === 'Chờ thực hiện' && (
            <button
              type="button"
              disabled={!coilsReady}
              title={
                coilsReady
                  ? 'Bắt đầu thực hiện gia công'
                  : startDisabledReason
              }
              onClick={onStart}
              className="h-[34px] px-[14px] text-[13px] font-semibold text-white"
              style={{
                backgroundColor: coilsReady ? '#19805D' : '#94A3B8',
                border: `1px solid ${coilsReady ? '#19805D' : '#94A3B8'}`,
                borderRadius: '5px',
                cursor: coilsReady ? 'pointer' : 'not-allowed',
              }}
            >
              Bắt đầu
            </button>
          )}
          {task.trangThai === 'Đang gia công' && (
            <>
              <button
                type="button"
                onClick={onUpdate}
                className="h-[34px] px-[14px] text-[13px] font-semibold text-white"
                style={{
                  backgroundColor: '#17629C',
                  border: '1px solid #17629C',
                  borderRadius: '5px',
                  cursor: 'pointer',
                }}
              >
                Cập nhật tiến độ
              </button>
              <button
                type="button"
                onClick={onComplete}
                className="h-[34px] px-[14px] text-[13px] font-semibold text-white"
                style={{
                  backgroundColor: '#19805D',
                  border: '1px solid #19805D',
                  borderRadius: '5px',
                  cursor: 'pointer',
                }}
              >
                Xác nhận hoàn thành
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết"
            className="flex h-[32px] w-[32px] items-center justify-center border bg-white text-[#64748B] hover:bg-[#F1F5F9]"
            style={{
              borderColor: '#DCE4ED',
              borderRadius: '5px',
              cursor: 'pointer',
            }}
          >
            <X className="h-[16px] w-[16px]" strokeWidth={2} />
          </button>
        </div>
      </div>

      {(task.soLuongBoSung ?? 0) > 0 && (
        <div
          className="mx-[16px] mt-[12px] flex flex-wrap items-center justify-between gap-[10px] rounded-[6px] border px-[14px] py-[10px]"
          style={{
            backgroundColor: '#FFF4E5',
            borderColor: '#F3D2A2',
            color: '#8C5E14',
          }}
        >
          <div className="flex items-center gap-[8px] text-[13px] font-medium">
            <Bell className="h-[16px] w-[16px] shrink-0" style={{ color: '#D97706' }} />
            <span>
              {task.boSungThongBaoText ||
                `Kế hoạch gia công vừa được bổ sung ${formatNumber(
                  task.soLuongBoSung ?? 0
                )} tấm. Vui lòng kiểm tra lại chi tiết xả tấm.`}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenSheetList}
            className="h-[30px] rounded-[4px] border px-[12px] text-[12px] font-semibold hover:opacity-90"
            style={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E0862B',
              color: '#B05A12',
              cursor: 'pointer',
            }}
          >
            Xem chi tiết
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-[18px] px-[16px] py-[13px] lg:grid-cols-[13fr_11fr]">
        <div
          className="grid grid-cols-2 gap-x-[16px] gap-y-[10px] sm:grid-cols-3 lg:pr-[16px]"
          style={{ borderRight: '1px solid #E4EAF0' }}
        >
          <FieldItem label="Chuyền gia công" value={task.tenMay} />
          <FieldItem label="Vật liệu" value={task.vatLieu} />
          <FieldItem
            label="Quy cách phôi tấm"
            value={`${task.quyCach} mm`}
            tabular
          />
          <FieldItem
            label="Cuộn sử dụng"
            value={task.coilIds.length > 0 ? task.coilIds.join(', ') : '—'}
          />
          <FieldItem
            label="Thời gian giao việc"
            value={task.thoiGianGiaoViec}
            tabular
          />
          <FieldItem
            label="Bắt đầu / Kết thúc thực tế"
            value={`${task.batDauThucTe || '—'} / ${task.ketThucThucTe || '—'}`}
            tabular
          />
          <FieldItem
            label="Tình trạng cấp phôi"
            value={`${issueStatusText} (${issuedCoilCount}/${reqCoilCount} cuộn)`}
            tabular
          />
          <FieldItem
            label="Số lượng ban đầu"
            value={`${formatNumber(
              task.soLuongBanDau ??
                Math.max(0, task.soLuongCanXa - (task.soLuongBoSung ?? 0))
            )} tấm`}
            tabular
          />
          <FieldItem
            label="Số lượng bổ sung"
            value={
              (task.soLuongBoSung ?? 0) > 0
                ? `+${formatNumber(task.soLuongBoSung ?? 0)} tấm`
                : '0 tấm'
            }
            tabular
          />
        </div>

        <div className="flex flex-col justify-between gap-[10px]">
          <div className="grid grid-cols-3 gap-[10px]">
            <MiniQty
              label="Tổng cần xả"
              value={`${formatNumber(task.soLuongCanXa)} tấm`}
              color="#17629C"
              bg="#F2F7FC"
              border="#CBE0F4"
            />
            <MiniQty
              label="Đã xả"
              value={`${formatNumber(task.soLuongDaXa)} tấm`}
              color="#19805D"
              bg="#F0F9F5"
              border="#BEE2D1"
            />
            <MiniQty
              label="Còn phải xả"
              value={`${formatNumber(remaining)} tấm`}
              color="#334155"
              bg="#F8FAFC"
              border="#DCE4ED"
            />
          </div>

          <div className="flex flex-col gap-[5px]">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-semibold text-[#475569]">
                Tiến độ gia công
              </span>
              <span
                className="erp-tabular font-bold"
                style={{ color: pct >= 100 ? '#19805D' : '#17629C' }}
              >
                {pct}%
              </span>
            </div>
            <div
              className="h-[10px] w-full overflow-hidden"
              style={{ backgroundColor: '#E4EAF0', borderRadius: '999px' }}
            >
              <div
                className="h-full"
                style={{
                  width: `${pct}%`,
                  backgroundColor: pct >= 100 ? '#19805D' : '#17629C',
                  borderRadius: '999px',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FieldItem({
  label,
  value,
  tabular = false,
}: {
  label: string;
  value: string;
  tabular?: boolean;
}) {
  return (
    <div>
      <div className="text-[12px] text-[#64748B]">{label}</div>
      <div
        className={`mt-[2px] text-[13px] font-semibold text-[#193F63] ${tabular ? 'erp-tabular' : ''}`}
      >
        {value}
      </div>
    </div>
  );
}

function MiniQty({
  label,
  value,
  color,
  bg,
  border,
}: {
  label: string;
  value: string;
  color: string;
  bg: string;
  border: string;
}) {
  return (
    <div
      className="px-[10px] py-[8px]"
      style={{
        backgroundColor: bg,
        border: `1px solid ${border}`,
        borderRadius: '5px',
      }}
    >
      <div className="text-[12px] font-semibold text-[#64748B]">{label}</div>
      <div
        className="erp-tabular mt-[2px] whitespace-nowrap text-[20px] font-bold leading-tight"
        style={{ color }}
      >
        {value}
      </div>
    </div>
  );
}

function UpdateProgressModal({
  task,
  onClose,
}: {
  task: MachiningTaskItem;
  onClose: () => void;
}) {
  const { state, updateMachiningProgress } = useErp();
  const [cumulativeStr, setCumulativeStr] = useState(String(task.soLuongDaXa));
  const [actualKgStr, setActualKgStr] = useState(
    typeof task.khoiLuongDaSuDungThucTe === 'number'
      ? String(task.khoiLuongDaSuDungThucTe)
      : ''
  );
  const [ghiChu, setGhiChu] = useState('');

  const coil = task.coilIds
    .map((id) => state.coils.find((c) => c.maCuon === id))
    .find(Boolean);
  const plan = state.plans.find((p) => p.id === task.planId);
  const parsedSpec = parseSheetSpecString(task.quyCach);
  const day = plan?.day ?? parsedSpec.day;
  const rong = plan?.rong ?? parsedSpec.rong;
  const dai = plan?.dai ?? parsedSpec.dai;
  const density = getMaterialDensity(state.materials, task.vatLieu);
  const lossPct = state.machiningParams.tyLeHaoHut;

  const cumVal = Math.max(0, Math.round(Number(cumulativeStr) || 0));
  const remainingSheets = Math.max(0, task.soLuongCanXa - cumVal);
  const estUsedKg = calculateRequiredCoilKg(
    cumVal,
    day,
    rong,
    dai,
    density,
    lossPct
  );
  const estUnSlitKg = calculateRequiredCoilKg(
    remainingSheets,
    day,
    rong,
    dai,
    density,
    lossPct
  );
  const hasActualInput = actualKgStr.trim() !== '' && Number(actualKgStr) >= 0;
  const effectiveUsedKg = hasActualInput
    ? Math.round(Number(actualKgStr) || 0)
    : estUsedKg;
  const coilInitialKg = coil?.khoiLuongBanDau ?? 0;
  const coilRemainingKg = Math.max(0, coilInitialKg - effectiveUsedKg);
  const availableExtraKg = Math.max(0, coilRemainingKg - estUnSlitKg);

  return (
    <CommonModal
      title={`Cập nhật tiến độ — ${task.maNhiemVu}`}
      width={680}
      noShadow
      onClose={onClose}
      footer={
        <>
          <button type="button" className="erp-btn-secondary" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="erp-btn-primary"
            onClick={() => {
              const ok = updateMachiningProgress({
                maNhiemVu: task.maNhiemVu,
                soTamDaXaLuyKe: cumVal,
                khoiLuongDaSuDungThucTe: hasActualInput
                  ? Math.round(Number(actualKgStr) || 0)
                  : undefined,
                ghiChu,
              });
              if (ok) onClose();
            }}
          >
            Cập nhật tiến độ
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-[14px]">
        <div
          className="grid grid-cols-2 gap-[12px] border px-[14px] py-[10px] sm:grid-cols-3"
          style={{
            borderColor: '#DCE4ED',
            backgroundColor: '#F8FAFC',
            borderRadius: '6px',
          }}
        >
          <FieldItem label="Mã giao việc" value={task.maNhiemVu} />
          <FieldItem label="Chuyền gia công" value={task.tenMay} />
          <FieldItem
            label="Mã cuộn"
            value={task.coilIds.length > 0 ? task.coilIds.join(', ') : '—'}
          />
          <FieldItem
            label="Tổng số tấm cần xả"
            value={`${formatNumber(task.soLuongCanXa)} tấm`}
            tabular
          />
          <FieldItem
            label="Số tấm đã ghi nhận trước đó"
            value={`${formatNumber(task.soLuongDaXa)} tấm`}
            tabular
          />
          <FieldItem
            label="KL cuộn ban đầu"
            value={`${formatNumber(coilInitialKg)} kg`}
            tabular
          />
        </div>

        <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
          <FilterField label="Số tấm đã xả lũy kế">
            <input
              type="number"
              min={task.soLuongDaXa}
              className="erp-input erp-tabular w-full font-semibold"
              value={cumulativeStr}
              onChange={(e) => setCumulativeStr(e.target.value)}
            />
          </FilterField>
          <FilterField label="KL cuộn đã sử dụng thực tế (kg) — tùy chọn">
            <input
              type="number"
              min={0}
              className="erp-input erp-tabular w-full font-semibold"
              placeholder={`Dự kiến: ${formatNumber(estUsedKg)} kg`}
              value={actualKgStr}
              onChange={(e) => setActualKgStr(e.target.value)}
            />
          </FilterField>
        </div>

        <div
          className="grid grid-cols-2 gap-[10px] border p-[12px] sm:grid-cols-4"
          style={{
            borderColor: '#CFE0F2',
            backgroundColor: '#F3F8FD',
            borderRadius: '6px',
          }}
        >
          <div>
            <div className="text-[11px] font-semibold text-[#64748B]">
              Số tấm còn phải xả
            </div>
            <div className="erp-tabular mt-[2px] text-[15px] font-bold text-[#193F63]">
              {formatNumber(remainingSheets)} tấm
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-[#64748B]">
              {hasActualInput ? 'KL đã dùng (thực tế)' : 'KL đã dùng (dự kiến)'}
            </div>
            <div className="erp-tabular mt-[2px] text-[15px] font-bold text-[#17629C]">
              {formatNumber(effectiveUsedKg)} kg
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-[#64748B]">
              KL cuộn còn lại ({hasActualInput ? 'tính thực tế' : 'ước tính'})
            </div>
            <div className="erp-tabular mt-[2px] text-[15px] font-bold text-[#193F63]">
              {formatNumber(coilRemainingKg)} kg
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-[#64748B]">
              KL khả dụng bổ sung (dự kiến)
            </div>
            <div className="erp-tabular mt-[2px] text-[15px] font-bold text-[#19805D]">
              {formatNumber(availableExtraKg)} kg
            </div>
          </div>
        </div>

        <FilterField label="Ghi chú">
          <textarea
            rows={2}
            className="w-full resize-none border px-[12px] py-[8px] text-[14px] outline-none focus:border-[#17629C]"
            style={{
              borderColor: '#DCE4ED',
              borderRadius: '5px',
              color: '#334155',
            }}
            placeholder="Ghi chú tiến độ hoặc khối lượng thực tế cân lại tại chuyền..."
            value={ghiChu}
            onChange={(e) => setGhiChu(e.target.value)}
          />
        </FilterField>
        <div className="text-[12px] text-[#64748B]">
          Sau khi cập nhật, nhiệm vụ vẫn giữ trạng thái <strong>Đang gia công</strong>. Khối lượng dự kiến chỉ mang tính tham khảo cho đến khi nhập số liệu thực tế hoặc xác nhận hoàn thành.
        </div>
      </div>
    </CommonModal>
  );
}

function CompleteMachiningModal({
  task,
  onClose,
}: {
  task: MachiningTaskItem;
  onClose: () => void;
}) {
  const { state, completeMachiningTask } = useErp();
  const plan = state.plans.find((p) => p.id === task.planId);

  const [soLuongThucTe, setSoLuongThucTe] = useState(
    String(task.soLuongDaXa > 0 ? task.soLuongDaXa : task.soLuongCanXa)
  );
  const [ketThuc, setKetThuc] = useState(getCurrentTimeHHMM());
  const [ghiChu, setGhiChu] = useState(task.ghiChu ?? '');

  const [coilActuals, setCoilActuals] = useState<MachiningCoilActual[]>(() =>
    task.coilIds.map((maCuon) => {
      const coil = state.coils.find((c) => c.maCuon === maCuon);
      const alloc = plan?.coilAllocations.find((a) => a.maCuon === maCuon);
      const heldKg = alloc?.khoiLuongXacNhan ?? 0;
      const beforeKg = coil?.khoiLuongConLai ?? heldKg;
      const lossEst = Math.round(
        (heldKg * state.machiningParams.tyLeHaoHut) / 100
      );
      return {
        maCuon,
        khoiLuongTruocGiaCong: beforeKg,
        khoiLuongGiu: heldKg,
        khoiLuongSuDung: Math.max(0, heldKg - lossEst),
        khoiLuongHaoHut: lossEst,
      };
    })
  );

  const updateCoilActual = (
    maCuon: string,
    field: 'khoiLuongSuDung' | 'khoiLuongHaoHut',
    raw: string
  ) => {
    const val = Math.max(0, Math.round(Number(raw) || 0));
    setCoilActuals((prev) =>
      prev.map((row) =>
        row.maCuon === maCuon ? { ...row, [field]: val } : row
      )
    );
  };

  const qtyNum = Math.max(0, Number(soLuongThucTe) || 0);
  const shortage = Math.max(0, task.soLuongCanXa - qtyNum);

  return (
    <CommonModal
      title={`Xác nhận hoàn thành gia công — ${task.maNhiemVu} (${task.maLsx})`}
      width={940}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="erp-btn-secondary" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="h-[40px] px-[18px] text-[14px] font-semibold text-white"
            style={{
              backgroundColor: '#19805D',
              border: '1px solid #19805D',
              borderRadius: '5px',
              cursor: 'pointer',
            }}
            onClick={() => {
              const ok = completeMachiningTask({
                maNhiemVu: task.maNhiemVu,
                soLuongThucTe: qtyNum,
                coilActuals,
                ketThucThucTe: ketThuc,
                ghiChu,
              });
              if (ok) onClose();
            }}
          >
            Xác nhận hoàn thành
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-[16px]">
        <div
          className="grid grid-cols-2 gap-[12px] border px-[14px] py-[10px] text-[13px] sm:grid-cols-4"
          style={{
            borderColor: '#DCE4ED',
            backgroundColor: '#F8FAFC',
            borderRadius: '6px',
          }}
        >
          <FieldItem label="Mã LSX" value={task.maLsx} />
          <FieldItem label="Chuyền thực hiện" value={task.tenMay} />
          <FieldItem
            label="Số lượng kế hoạch"
            value={`${formatNumber(task.soLuongCanXa)} tấm`}
            tabular
          />
          <FieldItem
            label="Bắt đầu thực tế"
            value={task.batDauThucTe || '—'}
            tabular
          />
        </div>

        <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-3">
          <FilterField label="Số lượng thực tế (tấm)">
            <input
              type="number"
              min={0}
              className="erp-input erp-tabular w-full font-semibold"
              value={soLuongThucTe}
              onChange={(e) => setSoLuongThucTe(e.target.value)}
            />
          </FilterField>
          <FilterField label="Thời gian kết thúc thực tế">
            <input
              className="erp-input erp-tabular w-full font-semibold"
              value={ketThuc}
              onChange={(e) => setKetThuc(e.target.value)}
            />
          </FilterField>
          <FilterField label="Chênh lệch so với kế hoạch">
            <input
              readOnly
              className="erp-input erp-tabular w-full font-semibold"
              value={
                shortage > 0
                  ? `Thiếu ${formatNumber(shortage)} tấm`
                  : 'Đạt kế hoạch'
              }
              style={{
                color: shortage > 0 ? '#B07820' : '#19805D',
                backgroundColor: shortage > 0 ? '#FFF7E8' : '#F0F9F5',
              }}
            />
          </FilterField>
        </div>

        <section className="flex flex-col gap-[8px]">
          <h3 className="m-0 text-[14px] font-semibold text-[#193F63]">
            Chi tiết khối lượng cuộn sử dụng và còn lại
          </h3>
          <div className="border" style={{ borderColor: '#DCE4ED' }}>
            <DataTable
              columns={[
                {
                  key: 'maCuon',
                  header: 'Mã cuộn',
                  width: '92px',
                  render: (r) => (
                    <span className="font-bold text-[#17629C]">{r.maCuon}</span>
                  ),
                },
                {
                  key: 'before',
                  header: 'KL trước gia công (kg)',
                  align: 'right',
                  width: '146px',
                  render: (r) => (
                    <span className="erp-tabular">
                      {formatNumber(r.khoiLuongTruocGiaCong)}
                    </span>
                  ),
                },
                {
                  key: 'held',
                  header: 'KL được xác nhận (kg)',
                  align: 'right',
                  width: '146px',
                  render: (r) => (
                    <span className="erp-tabular font-semibold text-[#193F63]">
                      {formatNumber(r.khoiLuongGiu)}
                    </span>
                  ),
                },
                {
                  key: 'used',
                  header: 'KL thực tế sử dụng (kg)',
                  align: 'right',
                  width: '165px',
                  render: (r) => (
                    <input
                      type="number"
                      min={0}
                      className="erp-input erp-tabular h-[32px] w-[124px] text-right font-semibold"
                      value={r.khoiLuongSuDung}
                      onChange={(e) =>
                        updateCoilActual(
                          r.maCuon,
                          'khoiLuongSuDung',
                          e.target.value
                        )
                      }
                    />
                  ),
                },
                {
                  key: 'loss',
                  header: 'Hao hụt (kg)',
                  align: 'right',
                  width: '130px',
                  render: (r) => (
                    <input
                      type="number"
                      min={0}
                      className="erp-input erp-tabular h-[32px] w-[96px] text-right font-semibold"
                      value={r.khoiLuongHaoHut}
                      onChange={(e) =>
                        updateCoilActual(
                          r.maCuon,
                          'khoiLuongHaoHut',
                          e.target.value
                        )
                      }
                    />
                  ),
                },
                {
                  key: 'remain',
                  header: 'KL còn lại (kg)',
                  align: 'right',
                  width: '130px',
                  render: (r) => {
                    const remainKg = Math.max(
                      0,
                      r.khoiLuongTruocGiaCong -
                        r.khoiLuongSuDung -
                        r.khoiLuongHaoHut
                    );
                    return (
                      <span className="erp-tabular font-bold text-[#19805D]">
                        {formatNumber(remainKg)}
                      </span>
                    );
                  },
                },
              ]}
              rows={coilActuals}
              rowKey={(r) => r.maCuon}
              headerPadding="9px 10px"
              cellPadding="9px 10px"
            />
          </div>
          <div className="text-[12px] text-[#64748B]">
            Sau khi xác nhận hoàn thành, hệ thống tự động trừ khối lượng cuộn
            còn lại, giải phóng phần giữ chỗ dư và đồng bộ trực tiếp về phân hệ
            Quản lý kho.
          </div>
        </section>

        <FilterField
          label={
            shortage > 0
              ? `Ghi chú / lý do thiếu sản lượng (bắt buộc)`
              : 'Ghi chú'
          }
        >
          <textarea
            rows={2}
            className="w-full resize-none border px-[12px] py-[8px] text-[14px] outline-none focus:border-[#17629C]"
            style={{
              borderColor:
                shortage > 0 && !ghiChu.trim() ? '#D69A37' : '#DCE4ED',
              borderRadius: '5px',
              color: '#334155',
            }}
            placeholder="Ghi chú chất lượng hoặc nguyên nhân chênh lệch..."
            value={ghiChu}
            onChange={(e) => setGhiChu(e.target.value)}
          />
        </FilterField>
      </div>
    </CommonModal>
  );
}

/* ==================== MODAL PHƯƠNG ÁN XẢ TẤM (CHỈ ĐỌC — TRA CỨU CÔNG NHÂN) ==================== */
function parseSheetSpecString(spec: string): {
  day: number;
  rong: number;
  dai: number;
} {
  const parts = spec
    .split('×')
    .map((s) => Number(s.trim().replace(',', '.')) || 0);
  return {
    day: parts[0] ?? 0,
    rong: parts[1] ?? 0,
    dai: parts[2] ?? 0,
  };
}

interface SheetCutLsxRow {
  key: string;
  maLsx: string;
  vatLieu: string;
  quyCach: string;
  soLuongYeuCau: number;
  soLuongDaXa: number;
  soLuongConLai: number;
  nguonKeHoach: 'Ban đầu' | 'Bổ sung';
  khoiLuongKg: number;
}

function SheetCutListModal({
  task,
  onClose,
}: {
  task: MachiningTaskItem;
  onClose: () => void;
}) {
  const { state } = useErp();
  const isActual =
    task.trangThai === 'Đã hoàn thành' &&
    Boolean(task.coilActuals && task.coilActuals.length > 0);

  const summary = useMemo(() => {
    const densityKgM3 = getMaterialDensity(state.materials, task.vatLieu);
    const lossPct = state.machiningParams.tyLeHaoHut;
    const usedCoils: CoilInventoryItem[] = task.coilIds
      .map((id) => state.coils.find((c) => c.maCuon === id))
      .filter((c): c is CoilInventoryItem => Boolean(c));
    const primaryCoil = usedCoils[0];

    const rawList =
      task.mergedLsxList && task.mergedLsxList.length > 0
        ? task.mergedLsxList
        : [
            {
              planId: task.planId,
              maLsx: task.maLsx,
              vatLieu: task.vatLieu,
              quyCach: task.quyCach,
              soLuong: task.soLuongBanDau ?? task.soLuongCanXa,
              khoiLuongKg: 0,
              nguon: 'Ban đầu' as const,
            },
          ];

    let donePool = task.soLuongDaXa;
    const lsxRows: SheetCutLsxRow[] = rawList.map((entry, idx) => {
      const doneHere = Math.min(entry.soLuong, Math.max(0, donePool));
      donePool -= doneHere;
      const parsed = parseSheetSpecString(entry.quyCach);
      const kg =
        entry.khoiLuongKg > 0
          ? entry.khoiLuongKg
          : calculateRequiredCoilKg(
              entry.soLuong,
              parsed.day,
              parsed.rong,
              parsed.dai,
              densityKgM3,
              lossPct
            );
      return {
        key: `${entry.planId}-${idx}`,
        maLsx: entry.maLsx,
        vatLieu: entry.vatLieu,
        quyCach: `${entry.quyCach} mm`,
        soLuongYeuCau: entry.soLuong,
        soLuongDaXa: doneHere,
        soLuongConLai: Math.max(0, entry.soLuong - doneHere),
        nguonKeHoach: entry.nguon,
        khoiLuongKg: kg,
      };
    });

    const totalSheets = lsxRows.reduce((s, r) => s + r.soLuongYeuCau, 0);
    const totalEmergentKg = lsxRows
      .filter((r) => r.nguonKeHoach === 'Bổ sung')
      .reduce((s, r) => s + r.khoiLuongKg, 0);
    const totalBaseKg = lsxRows
      .filter((r) => r.nguonKeHoach === 'Ban đầu')
      .reduce((s, r) => s + r.khoiLuongKg, 0);

    const coilInitialKg = isActual
      ? (task.coilActuals ?? []).reduce(
          (s, a) => s + Math.max(0, a.khoiLuongTruocGiaCong),
          0
        )
      : usedCoils.reduce((s, c) => s + Math.max(0, c.khoiLuongBanDau), 0);

    const usedDoneKg =
      typeof task.khoiLuongDaSuDungThucTe === 'number'
        ? task.khoiLuongDaSuDungThucTe
        : primaryCoil
        ? Math.max(0, primaryCoil.khoiLuongBanDau - primaryCoil.khoiLuongConLai)
        : 0;

    const totalPlannedUseKg = isActual
      ? (task.coilActuals ?? []).reduce(
          (s, a) => s + Math.max(0, a.khoiLuongSuDung),
          0
        )
      : totalBaseKg + totalEmergentKg;

    const lossKg = isActual
      ? (task.coilActuals ?? []).reduce(
          (s, a) => s + Math.max(0, a.khoiLuongHaoHut),
          0
        )
      : Math.round((totalPlannedUseKg * Math.max(0, lossPct)) / (100 + Math.max(0, lossPct)));

    const finishedWeightKg = isActual
      ? totalPlannedUseKg
      : Math.max(0, totalPlannedUseKg - lossKg);

    const baseUnSlitKg =
      typeof task.khoiLuongDuKienChuaXa === 'number'
        ? Math.max(0, task.khoiLuongDuKienChuaXa - totalEmergentKg)
        : Math.max(0, totalBaseKg - usedDoneKg);

    const leftoverKg = isActual
      ? Math.max(0, coilInitialKg - finishedWeightKg - lossKg)
      : Math.max(
          0,
          (primaryCoil?.khoiLuongConLai ?? coilInitialKg) -
            (baseUnSlitKg + totalEmergentKg)
        );

    const parsedRef = parseSheetSpecString(task.quyCach);
    const refDay = primaryCoil?.day ?? parsedRef.day;
    const refWidth = primaryCoil?.rong ?? parsedRef.rong;
    const kgPerMeter =
      refDay > 0 && refWidth > 0
        ? (refDay * refWidth * densityKgM3) / 1e6
        : 0;
    const leftoverLengthM =
      kgPerMeter > 0 && leftoverKg > 0 ? leftoverKg / kgPerMeter : 0;

    const denomKg = Math.max(1, coilInitialKg);
    const utilizationPct = Math.min(
      100,
      ((denomKg - leftoverKg) / denomKg) * 100
    );

    return {
      densityKgM3,
      lossPct,
      primaryCoil,
      refDay,
      refWidth,
      lsxRows,
      totalSheets,
      coilInitialKg,
      usedDoneKg,
      baseUnSlitKg,
      totalEmergentKg,
      finishedWeightKg,
      lossKg,
      leftoverKg,
      leftoverLengthM,
      utilizationPct,
    };
  }, [state, task, isActual]);

  const coilCodesText =
    task.coilIds.length > 0 ? task.coilIds.join(', ') : 'Chưa gán cuộn';

  return (
    <CommonModal
      title={`Phương án xả tấm — ${task.maNhiemVu} (${task.maLsx})`}
      width={1020}
      bodyPadding="16px 20px"
      noShadow={true}
      onClose={onClose}
      footer={
        <button type="button" className="erp-btn-primary" onClick={onClose}>
          Đóng
        </button>
      }
    >
      <div className="flex flex-col gap-[16px]">
        <div
          className="flex flex-wrap items-center justify-between gap-[12px] border px-[14px] py-[10px]"
          style={{
            borderColor: '#DCE4ED',
            backgroundColor: '#F8FAFC',
            borderRadius: '6px',
          }}
        >
          <div className="flex flex-wrap items-center gap-x-[20px] gap-y-[6px] text-[13px]">
            <div>
              <span className="text-[#64748B]">Chuyền: </span>
              <strong className="text-[#193F63]">{task.tenMay}</strong>
            </div>
            <div>
              <span className="text-[#64748B]">Vật liệu: </span>
              <strong className="text-[#193F63]">{task.vatLieu}</strong>
            </div>
            <div>
              <span className="text-[#64748B]">Cuộn: </span>
              <strong className="erp-tabular text-[#17629C]">
                {coilCodesText}
              </strong>
              {summary.refWidth > 0 && (
                <span className="erp-tabular text-[#64748B]">
                  {' '}
                  ({formatDecimal(summary.refDay)} × {summary.refWidth} mm)
                </span>
              )}
            </div>
            <div>
              <span className="text-[#64748B]">Trạng thái: </span>
              <strong className="text-[#193F63]">{task.trangThai}</strong>
            </div>
          </div>

          <span
            className="whitespace-nowrap px-[10px] py-[3px] text-[12px] font-semibold"
            style={{
              backgroundColor: isActual ? '#E8F6F0' : '#E7F0FA',
              color: isActual ? '#19805D' : '#12588F',
              border: `1px solid ${isActual ? '#B5DEC9' : '#BFD6EE'}`,
              borderRadius: '4px',
            }}
          >
            {isActual
              ? 'Số liệu thực tế (đã hoàn thành)'
              : 'Số liệu dự kiến (cập nhật theo kế hoạch)'}
          </span>
        </div>

        {/* 01. Danh sách tấm được xả theo LSX & nguồn kế hoạch */}
        <section className="flex flex-col gap-[8px]">
          <SheetSectionHeader
            number="01"
            title="Danh sách tấm được xả"
            right={
              <span className="text-[12px] text-[#64748B]">
                Chỉ đọc phục vụ tra cứu · Hiển thị tách biệt nguồn Ban đầu và Bổ sung
              </span>
            }
          />
          <div className="border" style={{ borderColor: '#DCE4ED' }}>
            <DataTable
              columns={[
                {
                  key: 'maLsx',
                  header: 'Mã LSX',
                  width: '100px',
                  render: (r) => (
                    <span className="font-bold text-[#17629C]">{r.maLsx}</span>
                  ),
                },
                {
                  key: 'vatLieu',
                  header: 'Vật liệu',
                  width: '88px',
                  render: (r) => r.vatLieu,
                },
                {
                  key: 'quyCach',
                  header: 'Quy cách phôi',
                  width: '180px',
                  render: (r) => (
                    <span className="erp-tabular font-semibold text-[#193F63]">
                      {r.quyCach}
                    </span>
                  ),
                },
                {
                  key: 'req',
                  header: 'Số lượng yêu cầu',
                  align: 'right',
                  width: '130px',
                  render: (r) => (
                    <span className="erp-tabular font-semibold text-[#193F63]">
                      {formatNumber(r.soLuongYeuCau)}
                    </span>
                  ),
                },
                {
                  key: 'done',
                  header: 'Số lượng đã xả',
                  align: 'right',
                  width: '126px',
                  render: (r) => (
                    <span className="erp-tabular font-semibold text-[#19805D]">
                      {formatNumber(r.soLuongDaXa)}
                    </span>
                  ),
                },
                {
                  key: 'remain',
                  header: 'Số lượng còn lại',
                  align: 'right',
                  width: '126px',
                  render: (r) => (
                    <span className="erp-tabular font-semibold text-[#334155]">
                      {formatNumber(r.soLuongConLai)}
                    </span>
                  ),
                },
                {
                  key: 'nguon',
                  header: 'Nguồn kế hoạch',
                  align: 'center',
                  width: '132px',
                  render: (r) =>
                    r.nguonKeHoach === 'Bổ sung' ? (
                      <span
                        className="inline-block rounded-[4px] border px-[8px] py-[2px] text-[11.5px] font-semibold"
                        style={{
                          backgroundColor: '#FFF4E5',
                          borderColor: '#F3D2A2',
                          color: '#B05A12',
                        }}
                      >
                        Bổ sung
                      </span>
                    ) : (
                      <span
                        className="inline-block rounded-[4px] border px-[8px] py-[2px] text-[11.5px] font-semibold"
                        style={{
                          backgroundColor: '#E7F0FA',
                          borderColor: '#BFD6EE',
                          color: '#17629C',
                        }}
                      >
                        Ban đầu
                      </span>
                    ),
                },
              ]}
              rows={summary.lsxRows}
              rowKey={(r) => r.key}
              headerPadding="9px 10px"
              cellPadding="9px 10px"
              emptyText="Không có dữ liệu quy cách tấm xả."
            />
          </div>
        </section>

        {/* 02. Tổng hợp khối lượng và tỷ lệ sử dụng cuộn */}
        <section className="flex flex-col gap-[10px]">
          <SheetSectionHeader
            number="02"
            title="Tổng hợp khối lượng và sơ đồ sử dụng cuộn"
            right={
              <span className="erp-tabular text-[12px] text-[#64748B]">
                Khối lượng riêng: {formatNumber(summary.densityKgM3)} kg/m³
                {!isActual
                  ? ` · Hao hụt dự kiến: ${formatDecimal(summary.lossPct)}%`
                  : ''}
              </span>
            }
          />

          <div className="grid grid-cols-2 gap-[10px] sm:grid-cols-3 lg:grid-cols-6">
            <MassMetricCard
              label="Tổng số tấm"
              value={`${formatNumber(summary.totalSheets)} tấm`}
              bg="#F8FAFC"
              border="#DCE4ED"
              color="#193F63"
            />
            <MassMetricCard
              label="KL thành phẩm"
              value={`${formatNumber(summary.finishedWeightKg)} kg`}
              bg="#E7F0FA"
              border="#BFD6EE"
              color="#12588F"
            />
            <MassMetricCard
              label="KL hao hụt"
              value={`${formatNumber(summary.lossKg)} kg`}
              bg="#FFF4E5"
              border="#F3D2A2"
              color="#B07820"
            />
            <MassMetricCard
              label="KL cuộn còn thừa"
              value={`${formatNumber(summary.leftoverKg)} kg`}
              bg="#E8F6F0"
              border="#B5DEC9"
              color="#19805D"
            />
            <MassMetricCard
              label="Chiều dài còn thừa"
              value={`${formatDecimal(Number(summary.leftoverLengthM.toFixed(1)))} m`}
              bg="#E8F6F0"
              border="#B5DEC9"
              color="#19805D"
            />
            <MassMetricCard
              label="Tỷ lệ sử dụng cuộn"
              value={`${formatDecimal(Number(summary.utilizationPct.toFixed(1)))}%`}
              bg="#F2F7FC"
              border="#CBE0F4"
              color="#17629C"
            />
          </div>

          <div
            className="border px-[14px] py-[12px]"
            style={{
              borderColor: '#DCE4ED',
              backgroundColor: '#FFFFFF',
              borderRadius: '6px',
            }}
          >
            <CoilStackedBarRow
              label={`Sơ đồ phân bổ khối lượng cuộn ${coilCodesText}`}
              coilInitialKg={summary.coilInitialKg}
              usedKg={summary.usedDoneKg}
              unSlitKg={summary.baseUnSlitKg}
              emergentKg={summary.totalEmergentKg}
              leftoverKg={summary.leftoverKg}
            />
          </div>

          <div className="text-[12px] text-[#64748B]">
            {isActual
              ? `Phần cuộn còn thừa (${formatNumber(
                  summary.leftoverKg
                )} kg) đã được cập nhật về Quản lý cuộn.`
              : 'Sơ đồ tự động cập nhật theo tiến độ đã xả và kế hoạch phát sinh đã gộp (nếu có). Sau khi xác nhận hoàn thành, số liệu thực tế và cuộn còn thừa sẽ đồng bộ về Quản lý cuộn.'}
          </div>
        </section>
      </div>
    </CommonModal>
  );
}

function SheetSectionHeader({
  number,
  title,
  right,
}: {
  number: string;
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-[8px]">
      <div className="flex items-center gap-[8px]">
        <span
          className="erp-tabular inline-flex h-[22px] min-w-[26px] items-center justify-center rounded-[4px] px-[5px] text-[12px] font-bold text-white"
          style={{ backgroundColor: '#17629C' }}
        >
          {number}
        </span>
        <h3 className="m-0 text-[14px] font-bold text-[#193F63]">{title}</h3>
      </div>
      {right}
    </div>
  );
}

function MassMetricCard({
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
        className="erp-tabular mt-[3px] whitespace-nowrap text-[17px] font-bold leading-tight"
        style={{ color }}
      >
        {value}
      </div>
    </div>
  );
}
