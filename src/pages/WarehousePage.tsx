import { useMemo, useState } from 'react';
import { Clock, History, Plus } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { CommonModal } from '../components/CommonModal';
import { DataTable, TableColumn } from '../components/DataTable';
import { FilterBar, FilterField } from '../components/FilterBar';
import { PageContainer, PageTab } from '../components/PageContainer';
import { Pagination } from '../components/Pagination';
import {
  getCoilStatusTone,
  getPlanStatusTone,
  StatusText,
} from '../components/StatusText';
import { useErp } from '../context/ErpContext';
import {
  formatCoilSpec,
  formatDecimal,
  formatNumber,
  formatSheetSpec,
  getCoilAvailableKg,
  getMaterialDensity,
} from '../data/initialState';
import {
  BlankIssueRecord,
  BlankIssueStatus,
  COIL_CONFIRM_STATUSES,
  CoilConfirmStatus,
  CoilInventoryItem,
  CoilStatus,
  ErpState,
  SpecGroupItem,
  WarehouseSubKey,
} from '../types/erp';
import {
  calculateRequiredCoilKgByFormula,
  computeAutoCoilAllocations,
  estimateTaskDurationHours,
  isMachineCompatible,
  parseViDateMs,
} from '../utils/planningEngine';

const WAREHOUSE_TABS: PageTab[] = [
  { key: 'xac-nhan-cuon', label: 'Xác nhận cuộn' },
  { key: 'quan-ly-cuon', label: 'Quản lý cuộn' },
];

const PAGE_SIZE = 10;

interface GroupScheduleInfo {
  isAllocatedConfirmed: boolean;
  allocationDatesText: string;
  linesText: string;
  confirmedTaskCount: number;
}

function getGroupScheduleInfo(
  group: SpecGroupItem,
  state: ErpState
): GroupScheduleInfo {
  const confirmedTasks = state.ganttTasks.filter(
    (t) =>
      t.isConfirmed &&
      (t.maNhom === group.maNhom || group.planIds.includes(t.planId))
  );
  const groupPlans = state.plans.filter((p) => group.planIds.includes(p.id));
  const hasConfirmedPlan = groupPlans.some(
    (p) =>
      p.trangThaiPhanBo === 'Đã xác nhận' ||
      p.trangThaiPhanBo === 'Đã giao việc'
  );
  const isAllocatedConfirmed = confirmedTasks.length > 0 || hasConfirmedPlan;

  const dates = Array.from(new Set(confirmedTasks.map((t) => t.date))).sort(
    (a, b) => parseViDateMs(a) - parseViDateMs(b)
  );
  const lineNames = Array.from(
    new Set(
      confirmedTasks.map(
        (t) =>
          state.machines.find((m) => m.maMay === t.machineId)?.tenMay ??
          t.machineId
      )
    )
  );

  return {
    isAllocatedConfirmed,
    allocationDatesText: dates.length > 0 ? dates.join(', ') : '—',
    linesText: lineNames.length > 0 ? lineNames.join(', ') : '—',
    confirmedTaskCount: confirmedTasks.length,
  };
}

export function WarehousePage() {
  const { warehouseSub, setWarehouseSub } = useErp();

  return (
    <AppLayout pageTitle="Quản lý kho">
      <PageContainer
        tabs={WAREHOUSE_TABS}
        activeTab={warehouseSub}
        onTabChange={(k) => setWarehouseSub(k as WarehouseSubKey)}
      >
        {warehouseSub === 'xac-nhan-cuon' ? (
          <CoilConfirmationGroupView />
        ) : (
          <CoilManagementView />
        )}
      </PageContainer>
    </AppLayout>
  );
}

export function BlankIssuePage() {
  return (
    <AppLayout pageTitle="Quản lý cấp phôi">
      <PageContainer>
        <BlankIssueView />
      </PageContainer>
    </AppLayout>
  );
}

/* ==================== TAB 1: XÁC NHẬN CUỘN THEO NHÓM QUY CÁCH ==================== */
function CoilConfirmationGroupView() {
  const { state } = useErp();

  const [search, setSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | CoilConfirmStatus>(
    'all'
  );
  const [page, setPage] = useState(1);

  const [detailGroupCode, setDetailGroupCode] = useState<string | null>(null);
  const [confirmGroupCode, setConfirmGroupCode] = useState<string | null>(null);
  const [waitingGroupCode, setWaitingGroupCode] = useState<string | null>(null);

  const detailGroup = detailGroupCode
    ? state.specGroups.find((g) => g.maNhom === detailGroupCode) ?? null
    : null;
  const confirmGroup = confirmGroupCode
    ? state.specGroups.find((g) => g.maNhom === confirmGroupCode) ?? null
    : null;
  const waitingGroup = waitingGroupCode
    ? state.specGroups.find((g) => g.maNhom === waitingGroupCode) ?? null
    : null;

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.specGroups.filter((g) => {
      // Chỉ hiển thị các nhóm kế hoạch đã được xác nhận phân bổ
      const sched = getGroupScheduleInfo(g, state);
      if (!sched.isAllocatedConfirmed) return false;
      if (materialFilter !== 'all' && g.vatLieu !== materialFilter) return false;
      if (statusFilter !== 'all' && g.trangThaiXacNhanCuon !== statusFilter)
        return false;
      if (q) {
        const spec = formatSheetSpec(g.day, g.rong, g.dai).toLowerCase();
        const planCodes = state.plans
          .filter((p) => g.planIds.includes(p.id))
          .map((p) => p.maLsx.toLowerCase())
          .join(' ');
        if (
          !g.maNhom.toLowerCase().includes(q) &&
          !spec.includes(q) &&
          !planCodes.includes(q) &&
          !sched.linesText.toLowerCase().includes(q) &&
          !sched.allocationDatesText.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [state, search, materialFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [rows, safePage]
  );

  const isGroupLocked = (g: SpecGroupItem) => {
    const groupPlans = state.plans.filter((p) => g.planIds.includes(p.id));
    return (
      groupPlans.length > 0 &&
      groupPlans.every(
        (p) =>
          p.trangThai === 'Đã giao việc' ||
          p.trangThai === 'Đang gia công' ||
          p.trangThai === 'Hoàn thành'
      )
    );
  };

  const columns: TableColumn<SpecGroupItem>[] = [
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
      key: 'maNhom',
      header: 'Mã nhóm',
      width: '74px',
      render: (r) => (
        <button
          type="button"
          className="erp-link-btn font-bold"
          onClick={() => setDetailGroupCode(r.maNhom)}
          title="Xem danh sách LSX thuộc nhóm"
        >
          {r.maNhom}
        </button>
      ),
    },
    {
      key: 'vatLieu',
      header: 'Vật liệu',
      width: '68px',
      render: (r) => r.vatLieu,
    },
    {
      key: 'quyCach',
      header: 'Quy cách phôi tấm',
      width: '126px',
      render: (r) => (
        <span className="erp-tabular">
          {formatSheetSpec(r.day, r.rong, r.dai)}
        </span>
      ),
    },
    {
      key: 'ngayPhanBo',
      header: 'Ngày phân bổ',
      align: 'center',
      width: '96px',
      render: (r) => (
        <span className="erp-tabular text-[12.5px]">
          {getGroupScheduleInfo(r, state).allocationDatesText}
        </span>
      ),
    },
    {
      key: 'chuyen',
      header: 'Chuyền gia công',
      width: '122px',
      render: (r) => (
        <span className="text-[12.5px] text-[#334155]">
          {getGroupScheduleInfo(r, state).linesText}
        </span>
      ),
    },
    {
      key: 'soLsx',
      header: 'Số LSX',
      align: 'center',
      width: '52px',
      render: (r) => (
        <span className="erp-tabular font-semibold text-[#193F63]">
          {r.planIds.length}
        </span>
      ),
    },
    {
      key: 'tongTamYc',
      header: 'Tổng số tấm yêu cầu',
      align: 'right',
      width: '104px',
      render: (r) => (
        <span className="erp-tabular text-[#334155]">
          {formatNumber(r.tongSoTamYeuCau)}
        </span>
      ),
    },
    {
      key: 'soPhoiTon',
      header: 'Số phôi tồn',
      align: 'right',
      width: '84px',
      render: (r) => (
        <span
          className="erp-tabular font-semibold"
          style={{ color: r.soPhoiTon > 0 ? '#B07820' : '#64748B' }}
        >
          {formatNumber(r.soPhoiTon)}
        </span>
      ),
    },
    {
      key: 'tongTam',
      header: 'Số tấm cần xả',
      align: 'right',
      width: '94px',
      render: (r) => (
        <span className="erp-tabular font-semibold text-[#193F63]">
          {formatNumber(r.soTamCanXa)}
        </span>
      ),
    },
    {
      key: 'klYeuCau',
      header: 'KL cuộn YC (kg)',
      align: 'right',
      width: '102px',
      render: (r) => (
        <span className="erp-tabular">
          {formatNumber(r.khoiLuongCuonYeuCau)}
        </span>
      ),
    },
    {
      key: 'klXacNhan',
      header: 'KL cuộn XN (kg)',
      align: 'right',
      width: '102px',
      render: (r) => (
        <span
          className="erp-tabular font-semibold"
          style={{
            color:
              r.soTamCanXa === 0 ||
              (r.khoiLuongCuonXacNhan >= r.khoiLuongCuonYeuCau &&
                r.khoiLuongCuonYeuCau > 0)
                ? '#19805D'
                : '#334155',
          }}
        >
          {formatNumber(r.khoiLuongCuonXacNhan)}
        </span>
      ),
    },
    {
      key: 'ngayDuKien',
      header: 'Ngày dự kiến cuộn về',
      align: 'center',
      width: '112px',
      render: (r) => (
        <span className="erp-tabular">{r.ngayDuKienCuonVe || '—'}</span>
      ),
    },
    {
      key: 'trangThai',
      header: 'Trạng thái',
      align: 'center',
      width: '122px',
      render: (r) => {
        const isWaitingConfirmed =
          r.trangThaiXacNhanCuon === 'Chờ cuộn' &&
          getGroupScheduleInfo(r, state).confirmedTaskCount > 0;
        return (
          <div className="flex flex-col items-center gap-[2px]">
            <StatusText tone={getPlanStatusTone(r.trangThaiXacNhanCuon)} compact>
              {r.trangThaiXacNhanCuon}
            </StatusText>
            {isWaitingConfirmed && (
              <span className="text-[10.5px] font-medium text-[#B07820]">
                Ảnh hưởng lịch đã xác nhận
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'thaoTac',
      header: 'Thao tác',
      align: 'center',
      width: '154px',
      render: (r) => {
        const locked = isGroupLocked(r);
        const confirmedDone =
          r.trangThaiXacNhanCuon === 'Đủ cuộn' ||
          r.trangThaiXacNhanCuon === 'Không cần xả';
        if (locked || confirmedDone) {
          return (
            <button
              type="button"
              className="erp-link-btn text-[13px]"
              onClick={() => setConfirmGroupCode(r.maNhom)}
            >
              Xem chi tiết
            </button>
          );
        }
        const canWait = r.soTamCanXa > 0;
        return (
          <div className="flex items-center justify-center gap-[6px]">
            <button
              type="button"
              className="erp-btn-sm-primary h-[28px] px-[10px] text-[12px]"
              onClick={() => setConfirmGroupCode(r.maNhom)}
            >
              Xác nhận
            </button>
            <div className="group relative inline-flex">
              <button
                type="button"
                disabled={!canWait}
                aria-label="Chờ cuộn"
                title="Chờ cuộn"
                className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[5px] border"
                style={{
                  backgroundColor: canWait ? '#FFFFFF' : '#F8FAFC',
                  color: canWait ? '#D97706' : '#94A3B8',
                  borderColor: canWait ? '#D97706' : '#CBD5E1',
                  cursor: canWait ? 'pointer' : 'not-allowed',
                }}
                onClick={() => setWaitingGroupCode(r.maNhom)}
              >
                <Clock className="h-[14px] w-[14px]" strokeWidth={2.1} />
              </button>
              <span
                className="pointer-events-none invisible absolute bottom-[calc(100%+6px)] right-0 z-20 whitespace-nowrap rounded-[4px] px-[8px] py-[4px] text-[11.5px] font-medium text-white group-hover:visible"
                style={{ backgroundColor: '#1E293B' }}
              >
                Chờ cuộn
              </span>
            </div>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <FilterBar>
        <FilterField label="Mã nhóm / Quy cách / LSX" width="240px">
          <input
            type="text"
            className="erp-input w-full"
            placeholder="Ví dụ: N001, LSX001, 1,5 × 1250..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </FilterField>

        <FilterField label="Vật liệu" width="150px">
          <select
            className="erp-select w-full"
            value={materialFilter}
            onChange={(e) => {
              setMaterialFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            {state.materials.map((m) => (
              <option key={m.maVatLieu} value={m.maVatLieu}>
                {m.maVatLieu}
              </option>
            ))}
          </select>
        </FilterField>

        <FilterField label="Trạng thái" width="165px">
          <select
            className="erp-select w-full"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | CoilConfirmStatus);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            {COIL_CONFIRM_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterBar>

      <DataTable
        columns={columns}
        rows={pagedRows}
        rowKey={(r) => r.maNhom}
        headerPadding="11px 9px"
        cellPadding="11px 9px"
        emptyText="Chưa có nhóm quy cách nào đã xác nhận phân bổ chuyển sang kho."
      />

      <Pagination
        leftInfo={
          <span className="erp-tabular">
            Hiển thị {pagedRows.length} / {rows.length} nhóm quy cách
          </span>
        }
        currentPage={safePage}
        totalPages={totalPages}
        onPageChange={setPage}
        pageSizeText={`${PAGE_SIZE} dòng/trang`}
      />

      {detailGroup && (
        <GroupPlansDetailModal
          group={detailGroup}
          onClose={() => setDetailGroupCode(null)}
        />
      )}

      {confirmGroup && (
        <GroupCoilConfirmModal
          group={confirmGroup}
          isReadOnly={
            isGroupLocked(confirmGroup) ||
            confirmGroup.trangThaiXacNhanCuon === 'Đủ cuộn' ||
            confirmGroup.trangThaiXacNhanCuon === 'Không cần xả'
          }
          onClose={() => setConfirmGroupCode(null)}
        />
      )}

      {waitingGroup && (
        <GroupWaitingCoilModal
          group={waitingGroup}
          onClose={() => setWaitingGroupCode(null)}
        />
      )}
    </>
  );
}

/* ==================== MODAL DANH SÁCH LSX THUỘC NHÓM ==================== */
function GroupPlansDetailModal({
  group,
  onClose,
}: {
  group: SpecGroupItem;
  onClose: () => void;
}) {
  const { state } = useErp();
  const groupPlans = state.plans.filter((p) => group.planIds.includes(p.id));

  return (
    <CommonModal
      title={`Danh sách LSX thuộc nhóm ${group.maNhom}`}
      width={780}
      onClose={onClose}
      footer={
        <button type="button" className="erp-btn-primary" onClick={onClose}>
          Đóng
        </button>
      }
    >
      <div className="flex flex-col gap-[14px]">
        <div
          className="grid grid-cols-2 gap-[12px] border px-[14px] py-[10px] text-[13px] sm:grid-cols-3"
          style={{
            borderColor: '#DCE4ED',
            backgroundColor: '#F8FAFC',
            borderRadius: '6px',
          }}
        >
          <MetaItem label="Mã nhóm" value={group.maNhom} highlight />
          <MetaItem label="Vật liệu" value={group.vatLieu} />
          <MetaItem
            label="Quy cách phôi"
            value={`${formatSheetSpec(group.day, group.rong, group.dai)} mm`}
            tabular
          />
          <MetaItem
            label="Tổng số tấm yêu cầu"
            value={`${formatNumber(group.tongSoTamYeuCau)} tấm`}
            tabular
          />
          <MetaItem
            label="Số phôi tồn"
            value={`${formatNumber(group.soPhoiTon)} tấm`}
            tabular
          />
          <MetaItem
            label="Số tấm cần xả"
            value={`${formatNumber(group.soTamCanXa)} tấm`}
            tabular
          />
        </div>

        <div className="border" style={{ borderColor: '#DCE4ED' }}>
          <DataTable
            columns={[
              {
                key: 'maLsx',
                header: 'Mã LSX',
                width: '84px',
                render: (p) => (
                  <span className="font-bold text-[#17629C]">{p.maLsx}</span>
                ),
              },
              {
                key: 'tenChiTiet',
                header: 'Tên chi tiết',
                render: (p) => p.tenChiTiet,
              },
              {
                key: 'qty',
                header: 'SL yêu cầu',
                align: 'right',
                width: '84px',
                render: (p) => (
                  <span className="erp-tabular">
                    {formatNumber(p.soLuongYeuCau)}
                  </span>
                ),
              },
              {
                key: 'stock',
                header: 'Phôi tồn',
                align: 'right',
                width: '74px',
                render: (p) => (
                  <span
                    className="erp-tabular font-semibold"
                    style={{ color: p.soPhoiTon > 0 ? '#B07820' : '#64748B' }}
                  >
                    {formatNumber(p.soPhoiTon)}
                  </span>
                ),
              },
              {
                key: 'cut',
                header: 'Tấm cần xả',
                align: 'right',
                width: '86px',
                render: (p) => (
                  <span className="erp-tabular font-semibold text-[#193F63]">
                    {formatNumber(p.soTamCanXa)}
                  </span>
                ),
              },
              {
                key: 'kg',
                header: 'KL cuộn YC (kg)',
                align: 'right',
                width: '112px',
                render: (p) => (
                  <span className="erp-tabular">
                    {formatNumber(p.khoiLuongCuonYeuCau)}
                  </span>
                ),
              },
              {
                key: 'ngay',
                header: 'Ngày yêu cầu',
                align: 'center',
                width: '100px',
                render: (p) => (
                  <span className="erp-tabular">{p.ngayYeuCau}</span>
                ),
              },
              {
                key: 'st',
                header: 'Trạng thái',
                align: 'center',
                width: '112px',
                render: (p) => (
                  <StatusText tone={getPlanStatusTone(p.trangThai)} compact>
                    {p.trangThai}
                  </StatusText>
                ),
              },
            ]}
            rows={groupPlans}
            rowKey={(p) => p.id}
            headerPadding="9px 8px"
            cellPadding="9px 8px"
          />
        </div>
      </div>
    </CommonModal>
  );
}

/* ==================== MODAL XÁC NHẬN CUỘN (3 VÙNG CHUẨN — TỰ ĐỘNG XÁC ĐỊNH CUỘN) ==================== */
function GroupCoilConfirmModal({
  group,
  isReadOnly,
  onClose,
}: {
  group: SpecGroupItem;
  isReadOnly: boolean;
  onClose: () => void;
}) {
  const { state, confirmCoilGroup } = useErp();
  const groupPlans = state.plans.filter((p) => group.planIds.includes(p.id));
  const densityKgM3 = getMaterialDensity(state.materials, group.vatLieu);
  const lossPct = state.machiningParams.tyLeHaoHut;
  const schedInfo = useMemo(
    () => getGroupScheduleInfo(group, state),
    [group, state]
  );

  const [coilSearch, setCoilSearch] = useState('');
  const [coilFilter, setCoilFilter] = useState<'all' | 'ready' | 'pending'>(
    'all'
  );
  const [soPhoiTonRaw, setSoPhoiTonRaw] = useState(
    String(group.soPhoiTon ?? 0)
  );
  const [ngayDuKienCuonVe, setNgayDuKienCuonVe] = useState(
    group.ngayDuKienCuonVe ?? ''
  );
  const [ghiChuKho, setGhiChuKho] = useState(group.ghiChuKho ?? '');

  const maxStock = group.tongSoTamYeuCau;
  const trimmedStock = soPhoiTonRaw.trim();
  const parsedStock = trimmedStock === '' ? 0 : Number(trimmedStock);
  const isStockInvalid =
    !Number.isFinite(parsedStock) ||
    !Number.isInteger(parsedStock) ||
    parsedStock < 0 ||
    parsedStock > maxStock;
  const soPhoiTon = isStockInvalid
    ? Math.max(
        0,
        Math.min(
          maxStock,
          Math.floor(Number.isFinite(parsedStock) ? parsedStock : 0)
        )
      )
    : parsedStock;
  const soTamCanXa = Math.max(0, maxStock - soPhoiTon);
  const isNoCutNeeded = soTamCanXa === 0;
  const requiredKg = calculateRequiredCoilKgByFormula(
    soTamCanXa,
    group.day,
    group.rong,
    group.dai,
    densityKgM3,
    lossPct
  );

  const compatMachine = useMemo(
    () =>
      state.machines.find((m) => isMachineCompatible(group, m, true)) ??
      state.machines.find((m) => m.trangThai === 'Hoạt động') ??
      state.machines[0],
    [state.machines, group]
  );

  const estimatedHours = useMemo(() => {
    if (soTamCanXa === 0) return 0;
    if (!compatMachine) return 1;
    return Number(
      estimateTaskDurationHours(
        soTamCanXa,
        compatMachine,
        state.machiningParams,
        true,
        requiredKg > 12000
      ).toFixed(1)
    );
  }, [soTamCanXa, compatMachine, state.machiningParams, requiredKg]);

  const autoResult = useMemo(
    () =>
      computeAutoCoilAllocations(
        group,
        state.coils,
        isNoCutNeeded ? 0 : requiredKg
      ),
    [group, state.coils, isNoCutNeeded, requiredKg]
  );

  // Khi ở chế độ xem chi tiết đã xác nhận đủ cuộn, ưu tiên hiển thị đúng phân bổ đã giữ chỗ
  const displayRows = useMemo(() => {
    const q = coilSearch.trim().toLowerCase();
    const savedMap = new Map<string, number>();
    if (isReadOnly && group.coilAllocations.length > 0) {
      group.coilAllocations.forEach((a) =>
        savedMap.set(a.maCuon, a.khoiLuongXacNhan)
      );
    }
    return autoResult.rows
      .map((r) => ({
        ...r,
        plannedUseKg:
          isReadOnly && group.coilAllocations.length > 0
            ? savedMap.get(r.coil.maCuon) ?? 0
            : r.plannedUseKg,
      }))
      .filter((r) => {
        if (coilFilter === 'ready' && r.coil.trangThai === 'Chưa về')
          return false;
        if (coilFilter === 'pending' && r.coil.trangThai !== 'Chưa về')
          return false;
        if (
          q &&
          !r.coil.maCuon.toLowerCase().includes(q) &&
          !r.coil.viTriCuon.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
  }, [autoResult.rows, coilSearch, coilFilter, isReadOnly, group.coilAllocations]);

  const totalAvailableKg = autoResult.totalAvailableKg;
  const totalPlannedUseKg = isNoCutNeeded
    ? 0
    : isReadOnly && group.coilAllocations.length > 0
    ? group.khoiLuongCuonXacNhan
    : autoResult.totalPlannedUseKg;
  const selectedCoilCount = isNoCutNeeded
    ? 0
    : isReadOnly && group.coilAllocations.length > 0
    ? group.coilAllocations.filter((a) => a.khoiLuongXacNhan > 0).length
    : autoResult.selectedCoilCount;
  const shortageKg = isNoCutNeeded
    ? 0
    : Math.max(0, requiredKg - totalPlannedUseKg);
  const isEnough = isNoCutNeeded || shortageKg === 0;
  const isShortage = !isNoCutNeeded && shortageKg > 0;

  const handleConfirm = () => {
    if (isStockInvalid) return;
    const ok = confirmCoilGroup({
      maNhom: group.maNhom,
      soPhoiTon,
      ngayDuKienCuonVe,
      ghiChuKho,
    });
    if (ok) onClose();
  };

  return (
    <CommonModal
      title={`Xác nhận cuộn — Nhóm ${group.maNhom}`}
      width={1060}
      bodyPadding="16px 20px"
      onClose={onClose}
      footer={
        isReadOnly ? (
          <button type="button" className="erp-btn-secondary" onClick={onClose}>
            Đóng
          </button>
        ) : (
          <>
            <button
              type="button"
              className="erp-btn-secondary"
              onClick={onClose}
            >
              Hủy
            </button>
            <button
              type="button"
              className="erp-btn-primary"
              disabled={isStockInvalid}
              title={
                isStockInvalid
                  ? 'Số phôi tồn phải là số nguyên từ 0 đến tổng số tấm yêu cầu'
                  : isNoCutNeeded
                  ? 'Phôi tồn đáp ứng đủ nhu cầu'
                  : isEnough
                  ? 'Tự động giữ chỗ cuộn và chuyển sang Quản lý cấp phôi'
                  : 'Chuyển trạng thái Chờ cuộn và cảnh báo ảnh hưởng lịch đã xác nhận'
              }
              onClick={handleConfirm}
            >
              Xác nhận
            </button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-[16px]">
        {/* Khu vực 01: Thông tin nhóm kế hoạch (chỉ đọc) */}
        <section className="flex flex-col gap-[8px]">
          <SectionHeader number="01" title="Thông tin nhóm kế hoạch" />
          <div
            className="grid grid-cols-2 gap-x-[16px] gap-y-[10px] border px-[16px] py-[12px] sm:grid-cols-4"
            style={{
              borderColor: '#E2E8F0',
              backgroundColor: '#F8FAFC',
              borderRadius: '7px',
            }}
          >
            <MetaItem label="Mã nhóm" value={group.maNhom} highlight />
            <MetaItem label="Vật liệu" value={group.vatLieu} />
            <MetaItem
              label="Quy cách phôi tấm (mm)"
              value={formatSheetSpec(group.day, group.rong, group.dai)}
              tabular
            />
            <MetaItem
              label="Ngày yêu cầu hoàn thành"
              value={group.ngayYeuCauHoanThanh}
              tabular
            />
            <MetaItem
              label="Ngày phân bổ"
              value={schedInfo.allocationDatesText}
              tabular
            />
            <MetaItem
              label="Chuyền gia công"
              value={schedInfo.linesText}
            />
            <MetaItem
              label="Tổng số tấm yêu cầu"
              value={`${formatNumber(group.tongSoTamYeuCau)} tấm`}
              tabular
            />
            <MetaItem
              label="Thời gian gia công dự kiến"
              value={`${formatDecimal(estimatedHours)} giờ`}
              tabular
            />
            <div className="col-span-2 sm:col-span-4">
              <MetaItem
                label="Danh sách LSX thuộc nhóm"
                value={groupPlans
                  .map(
                    (p) => `${p.maLsx} (${formatNumber(p.soLuongYeuCau)} tấm)`
                  )
                  .join(', ')}
              />
            </div>
          </div>
        </section>

        {/* Khu vực 02: Xác định nhu cầu cuộn (6 ô, chỉ cho phép nhập số phôi tồn) */}
        <section className="flex flex-col gap-[8px]">
          <SectionHeader
            number="02"
            title="Xác định nhu cầu cuộn"
            right={
              <span className="erp-tabular text-[12px] text-[#64748B]">
                Công thức: M = N × Dày × Rộng × Dài × {formatNumber(densityKgM3)}{' '}
                kg/m³ / 10⁹ (+{formatDecimal(lossPct)}% hao hụt)
              </span>
            }
          />
          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-3">
            {/* Hàng 1 */}
            <SummaryMetric
              label="Tổng số tấm yêu cầu"
              value={`${formatNumber(group.tongSoTamYeuCau)} tấm`}
              bg="#F8FAFC"
              border="#DCE4ED"
              color="#193F63"
            />
            <div
              className="px-[14px] py-[10px]"
              style={{
                backgroundColor: '#FFFBEB',
                border: `1px solid ${isStockInvalid ? '#DC2626' : '#F59E0B'}`,
                borderRadius: '7px',
              }}
            >
              <label
                htmlFor="so-phoi-ton-input"
                className="block text-[12px] font-semibold text-[#92400E]"
              >
                Số phôi tồn
              </label>
              <div className="mt-[2px] flex items-baseline gap-[6px]">
                <input
                  id="so-phoi-ton-input"
                  type="number"
                  min={0}
                  max={maxStock}
                  step={1}
                  readOnly={isReadOnly}
                  className="erp-tabular w-full border-0 bg-transparent p-0 text-[20px] font-bold leading-tight text-[#92400E] outline-none"
                  value={soPhoiTonRaw}
                  onChange={(e) => setSoPhoiTonRaw(e.target.value)}
                />
                <span className="shrink-0 text-[15px] font-bold text-[#92400E]">
                  tấm
                </span>
              </div>
            </div>
            <SummaryMetric
              label="Số tấm cần xả"
              value={`${formatNumber(soTamCanXa)} tấm`}
              bg="#EEF5FC"
              border="#BFD6EE"
              color="#12588F"
            />

            {/* Hàng 2 */}
            <SummaryMetric
              label="Khối lượng cuộn yêu cầu"
              value={`${formatNumber(requiredKg)} kg`}
              bg="#EEF5FC"
              border="#BFD6EE"
              color="#12588F"
            />
            <SummaryMetric
              label="Khối lượng cuộn khả dụng"
              value={`${formatNumber(totalAvailableKg)} kg`}
              bg={
                !isNoCutNeeded && totalAvailableKg >= requiredKg
                  ? '#E8F6F0'
                  : '#F8FAFC'
              }
              border={
                !isNoCutNeeded && totalAvailableKg >= requiredKg
                  ? '#B5DEC9'
                  : '#DCE4ED'
              }
              color={
                !isNoCutNeeded && totalAvailableKg >= requiredKg
                  ? '#19805D'
                  : '#193F63'
              }
            />
            <SummaryMetric
              label="Khối lượng còn thiếu"
              value={`${formatNumber(shortageKg)} kg`}
              bg={shortageKg > 0 ? '#FFF4E5' : '#E8F6F0'}
              border={shortageKg > 0 ? '#F3D2A2' : '#B5DEC9'}
              color={shortageKg > 0 ? '#B07820' : '#19805D'}
            />
          </div>
          {isStockInvalid && (
            <div className="text-[12px] font-medium text-[#DC2626]">
              Số phôi tồn phải là số nguyên từ 0 đến {formatNumber(maxStock)}{' '}
              tấm.
            </div>
          )}
        </section>

        {/* Khu vực 03: Danh sách cuộn phù hợp (tự động xác định, chỉ đọc) */}
        <section className="flex flex-col gap-[8px]">
          <SectionHeader
            number="03"
            title="Danh sách cuộn phù hợp"
            right={
              <span className="text-[12px] text-[#64748B]">
                Hệ thống tự động xác định cuộn theo vật liệu {group.vatLieu}, độ
                dày {formatDecimal(group.day)} mm, khổ rộng ≥ {group.rong} mm
              </span>
            }
          />

          {isNoCutNeeded && (
            <div
              className="border px-[14px] py-[10px] text-[13px] font-medium"
              style={{
                borderColor: '#B5DEC9',
                backgroundColor: '#E8F6F0',
                color: '#19805D',
                borderRadius: '6px',
              }}
            >
              Số phôi tồn đã đáp ứng đủ toàn bộ nhu cầu ({formatNumber(maxStock)}{' '}
              tấm). Không cần sử dụng cuộn.
              {schedInfo.confirmedTaskCount > 0 &&
                ' Lịch phân bổ đã xác nhận sẽ được giữ nguyên để bộ phận kế hoạch kiểm tra.'}
            </div>
          )}

          {isShortage && (
            <div
              className="border px-[14px] py-[10px] text-[13px]"
              style={{
                borderColor: '#F3D2A2',
                backgroundColor: '#FFF4E5',
                color: '#92400E',
                borderRadius: '6px',
              }}
            >
              <strong className="block">
                Cảnh báo: Thiếu {formatNumber(shortageKg)} kg cuộn khả dụng
                {schedInfo.confirmedTaskCount > 0
                  ? ` — ảnh hưởng lịch phân bổ đã xác nhận (${schedInfo.allocationDatesText} · ${schedInfo.linesText})`
                  : ''}
              </strong>
              <span>
                Khi bấm Xác nhận, nhóm sẽ chuyển trạng thái{' '}
                <strong>Chờ cuộn</strong>. Hệ thống không tự động thay đổi lịch
                đã xác nhận.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-[10px]">
            <input
              type="text"
              className="erp-input w-[220px]"
              placeholder="Tìm mã cuộn hoặc vị trí..."
              value={coilSearch}
              onChange={(e) => setCoilSearch(e.target.value)}
            />
            <select
              className="erp-select w-[170px]"
              value={coilFilter}
              onChange={(e) =>
                setCoilFilter(e.target.value as 'all' | 'ready' | 'pending')
              }
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="ready">Sẵn sàng trong kho</option>
              <option value="pending">Chưa về kho</option>
            </select>
          </div>

          <div
            className="border"
            style={{
              borderColor: '#DCE4ED',
              opacity: isNoCutNeeded ? 0.65 : 1,
            }}
          >
            <DataTable
              columns={[
                {
                  key: 'maCuon',
                  header: 'Mã cuộn',
                  width: '88px',
                  render: (r) => (
                    <span className="font-bold text-[#17629C]">
                      {r.coil.maCuon}
                    </span>
                  ),
                },
                {
                  key: 'vatLieu',
                  header: 'Vật liệu',
                  width: '82px',
                  render: (r) => r.coil.vatLieu,
                },
                {
                  key: 'day',
                  header: 'Độ dày',
                  align: 'right',
                  width: '80px',
                  render: (r) => (
                    <span className="erp-tabular">
                      {formatDecimal(r.coil.day)} mm
                    </span>
                  ),
                },
                {
                  key: 'rong',
                  header: 'Khổ rộng',
                  align: 'right',
                  width: '90px',
                  render: (r) => (
                    <span className="erp-tabular">{r.coil.rong} mm</span>
                  ),
                },
                {
                  key: 'conLai',
                  header: 'KL còn lại (kg)',
                  align: 'right',
                  width: '118px',
                  render: (r) => (
                    <span className="erp-tabular">
                      {formatNumber(r.coil.khoiLuongConLai)}
                    </span>
                  ),
                },
                {
                  key: 'khaDung',
                  header: 'KL khả dụng (kg)',
                  align: 'right',
                  width: '124px',
                  render: (r) => (
                    <span className="erp-tabular font-semibold text-[#193F63]">
                      {formatNumber(r.effAvail)}
                    </span>
                  ),
                },
                {
                  key: 'duKien',
                  header: 'KL dự kiến sử dụng (kg)',
                  align: 'right',
                  width: '158px',
                  render: (r) =>
                    !isNoCutNeeded && r.plannedUseKg > 0 ? (
                      <span className="erp-tabular font-bold text-[#17629C]">
                        {formatNumber(r.plannedUseKg)}
                      </span>
                    ) : (
                      <span className="erp-tabular text-[#94A3B8]">—</span>
                    ),
                },
                {
                  key: 'viTri',
                  header: 'Vị trí cuộn',
                  width: '132px',
                  render: (r) => (
                    <span className="text-[12.5px] text-[#475569]">
                      {r.coil.viTriCuon}
                    </span>
                  ),
                },
                {
                  key: 'st',
                  header: 'Trạng thái',
                  align: 'center',
                  width: '106px',
                  render: (r) => (
                    <StatusText
                      tone={getCoilStatusTone(r.coil.trangThai)}
                      compact
                    >
                      {r.coil.trangThai}
                    </StatusText>
                  ),
                },
              ]}
              rows={displayRows}
              rowKey={(r) => r.coil.maCuon}
              headerPadding="9px 8px"
              cellPadding="9px 8px"
              emptyText="Không tìm thấy cuộn phù hợp với quy cách nhóm."
            />
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-[12px] border px-[14px] py-[9px] text-[13px]"
            style={{
              borderColor: '#DCE4ED',
              backgroundColor: '#F8FAFC',
              borderRadius: '6px',
            }}
          >
            <div>
              Tổng số cuộn dự kiến sử dụng:{' '}
              <strong className="erp-tabular text-[#193F63]">
                {selectedCoilCount}
              </strong>{' '}
              cuộn · Tổng khối lượng dự kiến sử dụng:{' '}
              <strong className="erp-tabular text-[#17629C]">
                {formatNumber(totalPlannedUseKg)} kg
              </strong>
            </div>
            <div
              className="erp-tabular font-semibold"
              style={{ color: isEnough ? '#19805D' : '#B07820' }}
            >
              {isNoCutNeeded
                ? 'Không cần xả tấm'
                : isEnough
                ? 'Đủ cuộn — tự động giữ chỗ và chuyển sang Quản lý cấp phôi'
                : `Khối lượng còn thiếu: ${formatNumber(shortageKg)} kg`}
            </div>
          </div>

          {!isReadOnly && (
            <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-3">
              {isShortage && (
                <FilterField label="Ngày dự kiến cuộn về (dd/mm/yyyy)">
                  <input
                    type="text"
                    className="erp-input erp-tabular w-full"
                    placeholder="Ví dụ: 25/12/2026"
                    value={ngayDuKienCuonVe}
                    onChange={(e) => setNgayDuKienCuonVe(e.target.value)}
                  />
                </FilterField>
              )}
              <div className={isShortage ? 'sm:col-span-2' : 'sm:col-span-3'}>
                <FilterField label="Ghi chú kho">
                  <textarea
                    rows={2}
                    className="w-full resize-none border px-[12px] py-[8px] text-[13.5px] outline-none focus:border-[#17629C]"
                    style={{
                      borderColor: '#DCE4ED',
                      borderRadius: '5px',
                      color: '#334155',
                    }}
                    placeholder={
                      isShortage
                        ? 'Ghi chú tiến độ cuộn về hoặc ảnh hưởng lịch sản xuất...'
                        : 'Ghi chú xuất cuộn hoặc kiểm tra bề mặt...'
                    }
                    value={ghiChuKho}
                    onChange={(e) => setGhiChuKho(e.target.value)}
                  />
                </FilterField>
              </div>
            </div>
          )}
        </section>
      </div>
    </CommonModal>
  );
}

/* ==================== MÀN HÌNH QUẢN LÝ CẤP PHÔI (MENU RIÊNG — NGHIỆP VỤ CẤP CUỘN) ==================== */
interface BlankIssueRowSummary {
  group: SpecGroupItem;
  requiredCoils: number;
  issuedCoils: number;
  remainingCoils: number;
  status: BlankIssueStatus;
  issueCount: number;
}

function getBlankIssueStatusTone(status: BlankIssueStatus) {
  if (status === 'Đã cấp') return 'success' as const;
  if (status === 'Cấp một phần') return 'info' as const;
  return 'warning' as const;
}

function BlankIssueView() {
  const { state } = useErp();

  const [search, setSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BlankIssueStatus>(
    'all'
  );
  const [page, setPage] = useState(1);
  const [detailGroupCode, setDetailGroupCode] = useState<string | null>(null);
  const [issueGroupCode, setIssueGroupCode] = useState<string | null>(null);
  const [historyGroupCode, setHistoryGroupCode] = useState<string | null>(null);

  const detailGroup = detailGroupCode
    ? state.specGroups.find((g) => g.maNhom === detailGroupCode) ?? null
    : null;
  const issueGroup = issueGroupCode
    ? state.specGroups.find((g) => g.maNhom === issueGroupCode) ?? null
    : null;
  const historyGroup = historyGroupCode
    ? state.specGroups.find((g) => g.maNhom === historyGroupCode) ?? null
    : null;

  const summaries: BlankIssueRowSummary[] = useMemo(() => {
    return state.specGroups
      .filter((g) => {
        const sched = getGroupScheduleInfo(g, state);
        if (!sched.isAllocatedConfirmed) return false;
        return (
          g.trangThaiXacNhanCuon === 'Đủ cuộn' && g.coilAllocations.length > 0
        );
      })
      .map((group) => {
        const records = state.blankIssues.filter(
          (b) => b.maNhom === group.maNhom
        );
        const issuedSet = new Set(records.map((b) => b.maCuon));
        const requiredCoils = group.coilAllocations.length;
        const issuedCoils = group.coilAllocations.filter((a) =>
          issuedSet.has(a.maCuon)
        ).length;
        const remainingCoils = Math.max(0, requiredCoils - issuedCoils);
        const status: BlankIssueStatus =
          requiredCoils > 0 && issuedCoils >= requiredCoils
            ? 'Đã cấp'
            : issuedCoils > 0
            ? 'Cấp một phần'
            : 'Chờ cấp';
        const voucherCount = new Set(records.map((r) => r.maPhieuCap)).size;

        return {
          group,
          requiredCoils,
          issuedCoils,
          remainingCoils,
          status,
          issueCount: voucherCount,
        };
      });
  }, [state]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((row) => {
      const g = row.group;
      if (materialFilter !== 'all' && g.vatLieu !== materialFilter) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (q) {
        const spec = formatSheetSpec(g.day, g.rong, g.dai).toLowerCase();
        const planCodes = state.plans
          .filter((p) => g.planIds.includes(p.id))
          .map((p) => p.maLsx.toLowerCase())
          .join(' ');
        const coilsText = g.coilAllocations
          .map((a) => a.maCuon.toLowerCase())
          .join(' ');
        if (
          !g.maNhom.toLowerCase().includes(q) &&
          !spec.includes(q) &&
          !planCodes.includes(q) &&
          !coilsText.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [summaries, search, materialFilter, statusFilter, state.plans]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [rows, safePage]
  );

  const columns: TableColumn<BlankIssueRowSummary>[] = [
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
      key: 'maNhom',
      header: 'Mã nhóm',
      width: '72px',
      render: (r) => (
        <button
          type="button"
          className="erp-link-btn font-bold"
          onClick={() => setDetailGroupCode(r.group.maNhom)}
          title="Xem chi tiết xác nhận cuộn của nhóm"
        >
          {r.group.maNhom}
        </button>
      ),
    },
    {
      key: 'dsLsx',
      header: 'Mã LSX',
      width: '104px',
      render: (r) =>
        state.plans
          .filter((p) => r.group.planIds.includes(p.id))
          .map((p) => p.maLsx)
          .join(', '),
    },
    {
      key: 'vatLieu',
      header: 'Vật liệu',
      width: '68px',
      render: (r) => r.group.vatLieu,
    },
    {
      key: 'quyCach',
      header: 'Quy cách phôi',
      width: '124px',
      render: (r) => (
        <span className="erp-tabular">
          {formatSheetSpec(r.group.day, r.group.rong, r.group.dai)}
        </span>
      ),
    },
    {
      key: 'ngayPhanBo',
      header: 'Ngày phân bổ',
      align: 'center',
      width: '94px',
      render: (r) => (
        <span className="erp-tabular text-[12.5px]">
          {getGroupScheduleInfo(r.group, state).allocationDatesText}
        </span>
      ),
    },
    {
      key: 'chuyen',
      header: 'Chuyền gia công',
      width: '120px',
      render: (r) => getGroupScheduleInfo(r.group, state).linesText,
    },
    {
      key: 'dsMaCuon',
      header: 'Danh sách mã cuộn',
      width: '126px',
      render: (r) => (
        <span className="erp-tabular text-[12.5px] font-semibold text-[#17629C]">
          {r.group.coilAllocations.map((a) => a.maCuon).join(', ')}
        </span>
      ),
    },
    {
      key: 'soCuonYeuCau',
      header: 'Số cuộn yêu cầu',
      align: 'right',
      width: '92px',
      render: (r) => (
        <span className="erp-tabular font-semibold text-[#193F63]">
          {r.requiredCoils} cuộn
        </span>
      ),
    },
    {
      key: 'soCuonDaCap',
      header: 'Số cuộn đã cấp',
      align: 'right',
      width: '88px',
      render: (r) => (
        <span className="erp-tabular font-semibold text-[#19805D]">
          {r.issuedCoils} cuộn
        </span>
      ),
    },
    {
      key: 'soCuonConPhaiCap',
      header: 'Số cuộn còn phải cấp',
      align: 'right',
      width: '104px',
      render: (r) => (
        <span
          className="erp-tabular font-semibold"
          style={{ color: r.remainingCoils > 0 ? '#17629C' : '#64748B' }}
        >
          {r.remainingCoils} cuộn
        </span>
      ),
    },
    {
      key: 'trangThai',
      header: 'Trạng thái cấp phôi',
      align: 'center',
      width: '116px',
      render: (r) => (
        <StatusText tone={getBlankIssueStatusTone(r.status)} compact>
          {r.status}
        </StatusText>
      ),
    },
    {
      key: 'thaoTac',
      header: 'Thao tác',
      align: 'center',
      width: '132px',
      render: (r) => (
        <div className="flex items-center justify-center gap-[6px]">
          <button
            type="button"
            disabled={r.remainingCoils <= 0}
            className="erp-btn-sm-primary h-[28px] whitespace-nowrap px-[10px] text-[12px]"
            style={
              r.remainingCoils <= 0
                ? {
                    backgroundColor: '#CBD5E1',
                    borderColor: '#CBD5E1',
                    color: '#FFFFFF',
                    cursor: 'not-allowed',
                  }
                : undefined
            }
            onClick={() => setIssueGroupCode(r.group.maNhom)}
          >
            Cấp phôi
          </button>
          <div className="group relative inline-flex">
            <button
              type="button"
              aria-label="Lịch sử cấp phôi"
              title="Lịch sử cấp phôi"
              className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[5px] border bg-white hover:bg-[#F1F5F9]"
              style={{
                color: '#17629C',
                borderColor: '#17629C',
                cursor: 'pointer',
              }}
              onClick={() => setHistoryGroupCode(r.group.maNhom)}
            >
              <History className="h-[14px] w-[14px]" strokeWidth={2.1} />
            </button>
            <span
              className="pointer-events-none invisible absolute bottom-[calc(100%+6px)] right-0 z-20 whitespace-nowrap rounded-[4px] px-[8px] py-[4px] text-[11.5px] font-medium text-white group-hover:visible"
              style={{ backgroundColor: '#1E293B' }}
            >
              Lịch sử cấp phôi
            </span>
          </div>
        </div>
      ),
    },
  ];

  return (
    <>
      <FilterBar>
        <FilterField label="Mã nhóm / LSX / Mã cuộn" width="240px">
          <input
            type="text"
            className="erp-input w-full"
            placeholder="Ví dụ: N003, LSX004, C003..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </FilterField>

        <FilterField label="Vật liệu" width="145px">
          <select
            className="erp-select w-full"
            value={materialFilter}
            onChange={(e) => {
              setMaterialFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            {state.materials.map((m) => (
              <option key={m.maVatLieu} value={m.maVatLieu}>
                {m.maVatLieu}
              </option>
            ))}
          </select>
        </FilterField>

        <FilterField label="Trạng thái cấp phôi" width="170px">
          <select
            className="erp-select w-full"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | BlankIssueStatus);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            <option value="Chờ cấp">Chờ cấp</option>
            <option value="Cấp một phần">Cấp một phần</option>
            <option value="Đã cấp">Đã cấp</option>
          </select>
        </FilterField>
      </FilterBar>

      <DataTable
        columns={columns}
        rows={pagedRows}
        rowKey={(r) => r.group.maNhom}
        headerPadding="11px 8px"
        cellPadding="11px 8px"
        emptyText="Chưa có kế hoạch đã xác nhận cuộn và có danh sách cuộn phù hợp."
      />

      <Pagination
        leftInfo={
          <span className="erp-tabular">
            Hiển thị {pagedRows.length} / {rows.length} nhóm cấp cuộn
          </span>
        }
        currentPage={safePage}
        totalPages={totalPages}
        onPageChange={setPage}
        pageSizeText={`${PAGE_SIZE} dòng/trang`}
      />

      {detailGroup && (
        <GroupCoilConfirmModal
          group={detailGroup}
          isReadOnly={true}
          onClose={() => setDetailGroupCode(null)}
        />
      )}

      {issueGroup && (
        <BlankIssueModal
          group={issueGroup}
          onClose={() => setIssueGroupCode(null)}
        />
      )}

      {historyGroup && (
        <BlankIssueHistoryModal
          group={historyGroup}
          onClose={() => setHistoryGroupCode(null)}
        />
      )}
    </>
  );
}

/* ==================== MODAL XÁC NHẬN CẤP CUỘN (3 KHU VỰC — KHÔNG BOX-SHADOW) ==================== */
function BlankIssueModal({
  group,
  onClose,
}: {
  group: SpecGroupItem;
  onClose: () => void;
}) {
  const { state, issueBlanks } = useErp();
  const schedInfo = useMemo(
    () => getGroupScheduleInfo(group, state),
    [group, state]
  );
  const maLsxText = useMemo(
    () =>
      state.plans
        .filter((p) => group.planIds.includes(p.id))
        .map((p) => p.maLsx)
        .join(', '),
    [state.plans, group.planIds]
  );

  const existingIssues = useMemo(
    () => state.blankIssues.filter((b) => b.maNhom === group.maNhom),
    [state.blankIssues, group.maNhom]
  );
  const issuedCoilSet = useMemo(
    () => new Set(existingIssues.map((b) => b.maCuon)),
    [existingIssues]
  );

  // Mỗi mã cuộn tương ứng 1 cuộn vật lý: mặc định 1 cho cuộn chưa cấp, 0 cho cuộn đã cấp
  const [coilCountMap, setCoilCountMap] = useState<Record<string, string>>(
    () => {
      const initial: Record<string, string> = {};
      group.coilAllocations.forEach((a) => {
        initial[a.maCuon] = issuedCoilSet.has(a.maCuon) ? '0' : '1';
      });
      return initial;
    }
  );

  const coilRows = useMemo(() => {
    return group.coilAllocations.map((alloc) => {
      const coil = state.coils.find((c) => c.maCuon === alloc.maCuon);
      const alreadyIssued = issuedCoilSet.has(alloc.maCuon);
      const busyOnOtherLine = state.machiningTasks.find(
        (mt) =>
          mt.trangThai === 'Đang gia công' &&
          mt.maNhom !== group.maNhom &&
          mt.coilIds.includes(alloc.maCuon)
      );
      const rawVal = alreadyIssued ? '0' : coilCountMap[alloc.maCuon] ?? '1';
      const parsed = rawVal.trim() === '' ? NaN : Number(rawVal);
      const isInvalidCount =
        !alreadyIssued && parsed !== 0 && parsed !== 1;
      const countNum = alreadyIssued ? 0 : parsed === 1 ? 1 : 0;
      const coilRemainingKg = coil?.khoiLuongConLai ?? 0;
      const isUnavailable =
        !coil ||
        coil.trangThai === 'Chưa về' ||
        coil.trangThai === 'Hết cuộn' ||
        coilRemainingKg <= 0;
      const isWeightExceeded = alloc.khoiLuongXacNhan > coilRemainingKg + 3;

      return {
        maCuon: alloc.maCuon,
        viTriCuon: coil?.viTriCuon ?? '—',
        coilRemainingKg,
        khoiLuongGiuCho: alloc.khoiLuongXacNhan,
        alreadyIssued,
        busyOnOtherLine,
        isUnavailable,
        isWeightExceeded,
        rawVal,
        countNum,
        isInvalidCount,
        handoverKg: countNum === 1 ? coilRemainingKg : 0,
        plannedUseKg: countNum === 1 ? alloc.khoiLuongXacNhan : 0,
      };
    });
  }, [
    group.coilAllocations,
    group.maNhom,
    state.coils,
    state.machiningTasks,
    issuedCoilSet,
    coilCountMap,
  ]);

  const requiredCoilsCount = group.coilAllocations.length;
  const issuedCoilsCount = group.coilAllocations.filter((a) =>
    issuedCoilSet.has(a.maCuon)
  ).length;
  const remainingCoilsCount = Math.max(0, requiredCoilsCount - issuedCoilsCount);

  const totalCoilsNow = coilRows.reduce((s, r) => s + r.countNum, 0);
  const totalHandoverKgNow = coilRows.reduce((s, r) => s + r.handoverKg, 0);
  const totalPlannedKgNow = coilRows.reduce((s, r) => s + r.plannedUseKg, 0);

  const hasInvalidInput = coilRows.some((r) => r.isInvalidCount);
  const busyWarningRow = coilRows.find(
    (r) => r.countNum === 1 && r.busyOnOtherLine
  );
  const unavailableWarningRow = coilRows.find(
    (r) => r.countNum === 1 && (r.isUnavailable || r.isWeightExceeded)
  );

  const canSubmit =
    !hasInvalidInput &&
    !busyWarningRow &&
    !unavailableWarningRow &&
    totalCoilsNow > 0;

  const handleConfirm = () => {
    const ok = issueBlanks({
      maNhom: group.maNhom,
      coilLines: coilRows.map((r) => ({
        maCuon: r.maCuon,
        soCuonCap: r.countNum,
      })),
    });
    if (ok) onClose();
  };

  return (
    <CommonModal
      title={`Xác nhận cấp cuộn — Nhóm ${group.maNhom}`}
      width={1020}
      bodyPadding="16px 20px"
      noShadow={true}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="erp-btn-secondary" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="erp-btn-primary"
            disabled={!canSubmit}
            onClick={handleConfirm}
          >
            Xác nhận cấp cuộn
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-[16px]">
        {/* Khu vực 01 – Thông tin kế hoạch */}
        <section className="flex flex-col gap-[8px]">
          <SectionHeader number="01" title="Thông tin kế hoạch" />
          <div
            className="grid grid-cols-2 gap-x-[16px] gap-y-[10px] border px-[16px] py-[12px] sm:grid-cols-3"
            style={{
              borderColor: '#E2E8F0',
              backgroundColor: '#F8FAFC',
              borderRadius: '7px',
            }}
          >
            <MetaItem label="Mã nhóm" value={group.maNhom} highlight />
            <MetaItem label="Mã LSX" value={maLsxText || '—'} />
            <MetaItem label="Vật liệu" value={group.vatLieu} />
            <MetaItem
              label="Quy cách phôi"
              value={`${formatSheetSpec(group.day, group.rong, group.dai)} mm`}
              tabular
            />
            <MetaItem
              label="Ngày phân bổ"
              value={schedInfo.allocationDatesText}
              tabular
            />
            <MetaItem label="Chuyền gia công" value={schedInfo.linesText} />
          </div>
        </section>

        {/* Khu vực 02 – Thông tin nhu cầu cấp cuộn (6 ô, 2 hàng × 3 cột) */}
        <section className="flex flex-col gap-[8px]">
          <SectionHeader
            number="02"
            title="Thông tin nhu cầu cấp cuộn"
            right={
              <span className="text-[12px] text-[#64748B]">
                Tự động hiển thị từ dữ liệu kế hoạch và kết quả xác nhận kho
              </span>
            }
          />
          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-3">
            {/* Hàng 1 */}
            <SummaryMetric
              label="Số tấm cần xả"
              value={`${formatNumber(group.soTamCanXa)} tấm`}
              bg="#F8FAFC"
              border="#DCE4ED"
              color="#193F63"
            />
            <SummaryMetric
              label="Khối lượng cuộn yêu cầu"
              value={`${formatNumber(group.khoiLuongCuonYeuCau)} kg`}
              bg="#EEF5FC"
              border="#BFD6EE"
              color="#12588F"
            />
            <SummaryMetric
              label="Số cuộn yêu cầu"
              value={`${requiredCoilsCount} cuộn`}
              bg="#F8FAFC"
              border="#DCE4ED"
              color="#193F63"
            />

            {/* Hàng 2 */}
            <SummaryMetric
              label="Số cuộn đã cấp"
              value={`${issuedCoilsCount} cuộn`}
              bg="#E8F6F0"
              border="#B5DEC9"
              color="#19805D"
            />
            <SummaryMetric
              label="Số cuộn còn phải cấp"
              value={`${remainingCoilsCount} cuộn`}
              bg={remainingCoilsCount > 0 ? '#FFF4E5' : '#F8FAFC'}
              border={remainingCoilsCount > 0 ? '#F3D2A2' : '#DCE4ED'}
              color={remainingCoilsCount > 0 ? '#B07820' : '#64748B'}
            />
            <SummaryMetric
              label="Số cuộn cấp lần này"
              value={`${totalCoilsNow} cuộn`}
              bg="#EEF5FC"
              border="#BFD6EE"
              color="#12588F"
            />
          </div>
        </section>

        {/* Khu vực 03 – Danh sách cuộn cần cấp */}
        <section className="flex flex-col gap-[8px]">
          <SectionHeader
            number="03"
            title="Danh sách cuộn cần cấp"
            right={
              <span className="text-[12px] text-[#64748B]">
                Mỗi mã cuộn là 1 cuộn vật lý (nhập 0 hoặc 1) — không chọn lại mã cuộn
              </span>
            }
          />

          <div className="border" style={{ borderColor: '#DCE4ED' }}>
            <DataTable
              columns={[
                {
                  key: 'stt',
                  header: 'STT',
                  align: 'center',
                  width: '48px',
                  render: (_, idx) => (
                    <span className="erp-tabular text-[#64748B]">{idx + 1}</span>
                  ),
                },
                {
                  key: 'maCuon',
                  header: 'Mã cuộn',
                  width: '100px',
                  render: (r) => (
                    <div className="flex flex-col">
                      <span className="font-bold text-[#17629C]">
                        {r.maCuon}
                      </span>
                      {r.busyOnOtherLine && !r.alreadyIssued && (
                        <span className="text-[11px] text-[#DC2626]">
                          Đang chạy: {r.busyOnOtherLine.tenMay}
                        </span>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'viTri',
                  header: 'Vị trí cuộn',
                  width: '150px',
                  render: (r) => r.viTriCuon,
                },
                {
                  key: 'klConLai',
                  header: 'Khối lượng còn lại của cuộn (kg)',
                  align: 'right',
                  width: '190px',
                  render: (r) => (
                    <span className="erp-tabular font-semibold text-[#193F63]">
                      {formatNumber(r.coilRemainingKg)}
                    </span>
                  ),
                },
                {
                  key: 'giuCho',
                  header: 'Khối lượng giữ chỗ cho kế hoạch (kg)',
                  align: 'right',
                  width: '210px',
                  render: (r) => (
                    <span className="erp-tabular font-semibold text-[#17629C]">
                      {formatNumber(r.khoiLuongGiuCho)}
                    </span>
                  ),
                },
                {
                  key: 'soCuonCap',
                  header: 'Số lượng cấp lần này (cuộn)',
                  align: 'center',
                  width: '188px',
                  render: (r) =>
                    r.alreadyIssued ? (
                      <span className="text-[12.5px] font-semibold text-[#19805D]">
                        Đã cấp
                      </span>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={1}
                        step={1}
                        className="erp-input erp-tabular h-[32px] w-[86px] text-center font-semibold"
                        style={{
                          borderColor: r.isInvalidCount
                            ? '#DC2626'
                            : '#DCE4ED',
                        }}
                        value={r.rawVal}
                        onChange={(e) =>
                          setCoilCountMap((prev) => ({
                            ...prev,
                            [r.maCuon]: e.target.value,
                          }))
                        }
                      />
                    ),
                },
              ]}
              rows={coilRows}
              rowKey={(r) => r.maCuon}
              headerPadding="9px 10px"
              cellPadding="9px 10px"
              emptyText="Nhóm này chưa có cuộn phù hợp từ kết quả xác nhận kho."
            />
          </div>

          <div
            className="grid grid-cols-1 gap-[10px] border px-[14px] py-[10px] text-[13px] sm:grid-cols-3"
            style={{
              borderColor: '#DCE4ED',
              backgroundColor: '#F8FAFC',
              borderRadius: '6px',
            }}
          >
            <div>
              Tổng số cuộn cấp lần này:{' '}
              <strong className="erp-tabular text-[#193F63]">
                {totalCoilsNow} cuộn
              </strong>
            </div>
            <div>
              Tổng khối lượng cuộn bàn giao:{' '}
              <strong className="erp-tabular text-[#193F63]">
                {formatNumber(totalHandoverKgNow)} kg
              </strong>
            </div>
            <div>
              Tổng khối lượng dự kiến sử dụng:{' '}
              <strong className="erp-tabular text-[#17629C]">
                {formatNumber(totalPlannedKgNow)} kg
              </strong>
            </div>
          </div>

          {(hasInvalidInput || busyWarningRow || unavailableWarningRow) && (
            <div
              className="border px-[12px] py-[8px] text-[12.5px] font-medium text-[#DC2626]"
              style={{
                borderColor: '#FECACA',
                backgroundColor: '#FEF2F2',
                borderRadius: '5px',
              }}
            >
              {hasInvalidInput
                ? 'Mỗi mã cuộn tương ứng 1 cuộn vật lý riêng biệt, chỉ cho phép nhập 0 hoặc 1.'
                : busyWarningRow
                ? `Cuộn ${busyWarningRow.maCuon} đang được sử dụng trên ${busyWarningRow.busyOnOtherLine?.tenMay} (lệnh ${busyWarningRow.busyOnOtherLine?.maNhiemVu}), chưa thể bàn giao sang chuyền khác.`
                : `Cuộn ${unavailableWarningRow?.maCuon} chưa sẵn sàng hoặc khối lượng giữ chỗ vượt quá khối lượng còn lại của cuộn trong kho.`}
            </div>
          )}

          <div className="text-[12px] text-[#64748B]">
            Khi bấm Xác nhận cấp cuộn, hệ thống tự động ghi nhận người cấp, thời
            gian cấp, lưu lịch sử cấp cuộn và đồng bộ sang Quản lý gia công.
            Khối lượng tiêu hao thực tế chỉ được trừ khi xác nhận hoàn thành gia
            công.
          </div>
        </section>
      </div>
    </CommonModal>
  );
}

/* ==================== MODAL LỊCH SỬ CẤP PHÔI (CHỈ ĐỌC — KHÔNG BOX-SHADOW) ==================== */
function BlankIssueHistoryModal({
  group,
  onClose,
}: {
  group: SpecGroupItem;
  onClose: () => void;
}) {
  const { state } = useErp();
  const records: BlankIssueRecord[] = useMemo(
    () => state.blankIssues.filter((b) => b.maNhom === group.maNhom),
    [state.blankIssues, group.maNhom]
  );

  const totalCoils = records.reduce((s, r) => s + r.soCuonCap, 0);
  const totalHandoverKg = records.reduce((s, r) => s + r.khoiLuongBanGiao, 0);
  const totalPlannedKg = records.reduce((s, r) => s + r.khoiLuongDuKien, 0);

  return (
    <CommonModal
      title={`Lịch sử cấp phôi — Nhóm ${group.maNhom}`}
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
      <div className="flex flex-col gap-[14px]">
        <div
          className="grid grid-cols-2 gap-[12px] border px-[14px] py-[10px] text-[13px] sm:grid-cols-4"
          style={{
            borderColor: '#DCE4ED',
            backgroundColor: '#F8FAFC',
            borderRadius: '6px',
          }}
        >
          <MetaItem label="Mã nhóm kế hoạch" value={group.maNhom} highlight />
          <MetaItem
            label="Số cuộn đã cấp"
            value={`${totalCoils} / ${group.coilAllocations.length} cuộn`}
            tabular
          />
          <MetaItem
            label="Tổng KL cuộn bàn giao"
            value={`${formatNumber(totalHandoverKg)} kg`}
            tabular
          />
          <MetaItem
            label="Tổng KL dự kiến sử dụng"
            value={`${formatNumber(totalPlannedKg)} kg`}
            tabular
          />
        </div>

        <div className="border" style={{ borderColor: '#DCE4ED' }}>
          <DataTable
            columns={[
              {
                key: 'maPhieu',
                header: 'Mã phiếu cấp',
                width: '104px',
                render: (r) => (
                  <span className="erp-tabular font-bold text-[#17629C]">
                    {r.maPhieuCap}
                  </span>
                ),
              },
              {
                key: 'maNhom',
                header: 'Mã nhóm kế hoạch',
                width: '122px',
                render: (r) => (
                  <span className="font-semibold text-[#193F63]">
                    {r.maNhom}
                  </span>
                ),
              },
              {
                key: 'maCuon',
                header: 'Mã cuộn',
                width: '88px',
                render: (r) => (
                  <span className="font-bold text-[#17629C]">{r.maCuon}</span>
                ),
              },
              {
                key: 'soCuon',
                header: 'Số lượng cuộn cấp',
                align: 'center',
                width: '122px',
                render: (r) => (
                  <span className="erp-tabular font-semibold text-[#19805D]">
                    {r.soCuonCap} cuộn
                  </span>
                ),
              },
              {
                key: 'klBanGiao',
                header: 'Khối lượng cuộn bàn giao',
                align: 'right',
                width: '148px',
                render: (r) => (
                  <span className="erp-tabular font-semibold text-[#193F63]">
                    {formatNumber(r.khoiLuongBanGiao)} kg
                  </span>
                ),
              },
              {
                key: 'klDuKien',
                header: 'Khối lượng dự kiến sử dụng',
                align: 'right',
                width: '154px',
                render: (r) => (
                  <span className="erp-tabular font-semibold text-[#17629C]">
                    {formatNumber(r.khoiLuongDuKien)} kg
                  </span>
                ),
              },
              {
                key: 'nguoiCap',
                header: 'Người cấp',
                width: '132px',
                render: (r) => r.nguoiCap,
              },
              {
                key: 'thoiGianCap',
                header: 'Thời gian cấp',
                align: 'center',
                width: '124px',
                render: (r) => (
                  <span className="erp-tabular">{r.thoiGianCap}</span>
                ),
              },
            ]}
            rows={records}
            rowKey={(r) => r.id}
            headerPadding="9px 8px"
            cellPadding="9px 8px"
            emptyText="Nhóm này chưa có lịch sử cấp cuộn nào."
          />
        </div>
      </div>
    </CommonModal>
  );
}

/* ==================== MODAL CẬP NHẬT CHỜ CUỘN (RIÊNG BIỆT) ==================== */
function GroupWaitingCoilModal({
  group,
  onClose,
}: {
  group: SpecGroupItem;
  onClose: () => void;
}) {
  const { state, updateGroupWaiting } = useErp();
  const [ngayDuKien, setNgayDuKien] = useState(group.ngayDuKienCuonVe ?? '');
  const [ghiChu, setGhiChu] = useState(group.ghiChuKho ?? '');
  const schedInfo = getGroupScheduleInfo(group, state);
  const shortage = Math.max(
    0,
    group.khoiLuongCuonYeuCau - group.khoiLuongCuonXacNhan
  );

  return (
    <CommonModal
      title={`Cập nhật chờ cuộn — Nhóm ${group.maNhom}`}
      width={560}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="erp-btn-secondary" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="erp-btn-primary"
            style={{ backgroundColor: '#D97706', borderColor: '#D97706' }}
            onClick={() => {
              const ok = updateGroupWaiting({
                maNhom: group.maNhom,
                soPhoiTon: group.soPhoiTon,
                ngayDuKienCuonVe: ngayDuKien,
                ghiChuKho: ghiChu,
              });
              if (ok) onClose();
            }}
          >
            Xác nhận chờ cuộn
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-[14px]">
        <div
          className="grid grid-cols-2 gap-[12px] border p-[14px] text-[13px]"
          style={{
            borderColor: '#F3D2A2',
            backgroundColor: '#FFF8ED',
            borderRadius: '6px',
          }}
        >
          <MetaItem label="Mã nhóm" value={group.maNhom} highlight />
          <MetaItem
            label="Quy cách phôi"
            value={`${group.vatLieu} · ${formatSheetSpec(
              group.day,
              group.rong,
              group.dai
            )} mm`}
            tabular
          />
          <MetaItem
            label="Tổng số tấm yêu cầu"
            value={`${formatNumber(group.tongSoTamYeuCau)} tấm`}
            tabular
          />
          <MetaItem
            label="Số tấm cần xả (đã trừ phôi tồn)"
            value={`${formatNumber(group.soTamCanXa)} tấm (tồn ${formatNumber(
              group.soPhoiTon
            )})`}
            tabular
          />
          <MetaItem
            label="Khối lượng cuộn yêu cầu"
            value={`${formatNumber(group.khoiLuongCuonYeuCau)} kg`}
            tabular
          />
          <MetaItem
            label="Khối lượng còn thiếu"
            value={`${formatNumber(shortage)} kg`}
            tabular
          />
        </div>

        {schedInfo.confirmedTaskCount > 0 && (
          <div
            className="border px-[12px] py-[8px] text-[12.5px]"
            style={{
              borderColor: '#F3D2A2',
              backgroundColor: '#FFF4E5',
              color: '#92400E',
              borderRadius: '6px',
            }}
          >
            <strong>Cảnh báo ảnh hưởng lịch phân bổ đã xác nhận:</strong>{' '}
            {schedInfo.allocationDatesText} · {schedInfo.linesText}. Hệ thống
            không tự động thay đổi lịch đã xác nhận.
          </div>
        )}

        <FilterField label="Ngày dự kiến cuộn về (để trống nếu chưa có lịch)">
          <input
            type="text"
            className="erp-input erp-tabular w-full"
            placeholder="dd/mm/yyyy (ví dụ: 25/12/2026)"
            value={ngayDuKien}
            onChange={(e) => setNgayDuKien(e.target.value)}
          />
        </FilterField>

        <FilterField label="Ghi chú">
          <textarea
            rows={3}
            className="w-full resize-none border px-[12px] py-[8px] text-[13.5px] outline-none focus:border-[#17629C]"
            style={{
              borderColor: '#DCE4ED',
              borderRadius: '5px',
              color: '#334155',
            }}
            placeholder="Ghi chú tiến độ nhập cuộn từ nhà cung cấp..."
            value={ghiChu}
            onChange={(e) => setGhiChu(e.target.value)}
          />
        </FilterField>
      </div>
    </CommonModal>
  );
}

/* ==================== TAB 3: QUẢN LÝ CUỘN ==================== */
function CoilManagementView() {
  const { state, saveCoil, markCoilArrived } = useErp();

  const [search, setSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | CoilStatus>('all');
  const [page, setPage] = useState(1);

  const [detailCoil, setDetailCoil] = useState<CoilInventoryItem | null>(null);
  const [formState, setFormState] = useState<{
    coil: CoilInventoryItem | null;
    isEdit: boolean;
  } | null>(null);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.coils.filter((c) => {
      if (materialFilter !== 'all' && c.vatLieu !== materialFilter) return false;
      if (statusFilter !== 'all' && c.trangThai !== statusFilter) return false;
      if (
        q &&
        !c.maCuon.toLowerCase().includes(q) &&
        !c.viTriCuon.toLowerCase().includes(q) &&
        !formatCoilSpec(c.day, c.rong).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.coils, search, materialFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [rows, safePage]
  );

  const columns: TableColumn<CoilInventoryItem>[] = [
    {
      key: 'maCuon',
      header: 'Mã cuộn',
      width: '82px',
      render: (c) => (
        <span className="font-bold text-[#17629C]">{c.maCuon}</span>
      ),
    },
    { key: 'vatLieu', header: 'Vật liệu', width: '76px', render: (c) => c.vatLieu },
    {
      key: 'day',
      header: 'Độ dày',
      align: 'right',
      width: '74px',
      render: (c) => (
        <span className="erp-tabular">{formatDecimal(c.day)} mm</span>
      ),
    },
    {
      key: 'rong',
      header: 'Khổ rộng cuộn',
      align: 'right',
      width: '96px',
      render: (c) => <span className="erp-tabular">{c.rong} mm</span>,
    },
    {
      key: 'banDau',
      header: 'KL ban đầu',
      align: 'right',
      width: '96px',
      render: (c) => (
        <span className="erp-tabular">{formatNumber(c.khoiLuongBanDau)}</span>
      ),
    },
    {
      key: 'conLai',
      header: 'KL còn lại',
      align: 'right',
      width: '96px',
      render: (c) => (
        <span className="erp-tabular font-semibold text-[#193F63]">
          {formatNumber(c.khoiLuongConLai)}
        </span>
      ),
    },
    {
      key: 'daGiu',
      header: 'KL đã giữ chỗ',
      align: 'right',
      width: '104px',
      render: (c) => (
        <span className="erp-tabular text-[#B07820]">
          {formatNumber(c.khoiLuongDaGiu)}
        </span>
      ),
    },
    {
      key: 'khaDung',
      header: 'KL khả dụng',
      align: 'right',
      width: '100px',
      render: (c) => (
        <span className="erp-tabular font-semibold text-[#19805D]">
          {formatNumber(getCoilAvailableKg(c))}
        </span>
      ),
    },
    {
      key: 'viTri',
      header: 'Vị trí cuộn',
      width: '122px',
      render: (c) => c.viTriCuon || '—',
    },
    {
      key: 'duKien',
      header: 'Ngày dự kiến về',
      align: 'center',
      width: '108px',
      render: (c) => (
        <span className="erp-tabular">{c.ngayDuKienCuonVe || '—'}</span>
      ),
    },
    {
      key: 'trangThai',
      header: 'Trạng thái',
      align: 'center',
      width: '108px',
      render: (c) => (
        <StatusText tone={getCoilStatusTone(c.trangThai)} compact>
          {c.trangThai}
        </StatusText>
      ),
    },
    {
      key: 'thaoTac',
      header: 'Thao tác',
      align: 'center',
      width: '152px',
      render: (c) => (
        <div className="flex items-center justify-center gap-[8px]">
          <button
            type="button"
            className="erp-link-btn text-[12.5px]"
            onClick={() => setDetailCoil(c)}
          >
            Chi tiết
          </button>
          <button
            type="button"
            className="erp-link-btn text-[12.5px]"
            onClick={() => setFormState({ coil: c, isEdit: true })}
          >
            Sửa
          </button>
          {c.trangThai === 'Chưa về' && (
            <button
              type="button"
              className="erp-btn-sm-primary h-[26px] px-[8px] text-[11.5px]"
              onClick={() => markCoilArrived(c.maCuon)}
            >
              Đã về
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <FilterBar
        right={
          <button
            type="button"
            className="erp-btn-primary"
            onClick={() => setFormState({ coil: null, isEdit: false })}
          >
            <Plus className="h-[15px] w-[15px]" strokeWidth={2.2} />
            <span>Thêm cuộn</span>
          </button>
        }
      >
        <FilterField label="Tìm kiếm" width="220px">
          <input
            type="text"
            className="erp-input w-full"
            placeholder="Mã cuộn, vị trí, quy cách..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </FilterField>

        <FilterField label="Vật liệu" width="145px">
          <select
            className="erp-select w-full"
            value={materialFilter}
            onChange={(e) => {
              setMaterialFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            {state.materials.map((m) => (
              <option key={m.maVatLieu} value={m.maVatLieu}>
                {m.maVatLieu}
              </option>
            ))}
          </select>
        </FilterField>

        <FilterField label="Trạng thái" width="160px">
          <select
            className="erp-select w-full"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | CoilStatus);
              setPage(1);
            }}
          >
            <option value="all">Tất cả</option>
            <option value="Khả dụng">Khả dụng</option>
            <option value="Đang sử dụng">Đang sử dụng</option>
            <option value="Chưa về">Chưa về</option>
            <option value="Hết cuộn">Hết cuộn</option>
          </select>
        </FilterField>
      </FilterBar>

      <DataTable
        columns={columns}
        rows={pagedRows}
        rowKey={(c) => c.maCuon}
        headerPadding="11px 8px"
        cellPadding="11px 8px"
        emptyText="Không có cuộn phù hợp với bộ lọc."
      />

      <Pagination
        leftInfo={
          <span className="erp-tabular">
            Hiển thị {pagedRows.length} / {rows.length} cuộn
          </span>
        }
        currentPage={safePage}
        totalPages={totalPages}
        onPageChange={setPage}
        pageSizeText={`${PAGE_SIZE} dòng/trang`}
      />

      {detailCoil && (
        <CoilDetailModal
          coil={detailCoil}
          onClose={() => setDetailCoil(null)}
        />
      )}

      {formState && (
        <CoilFormModal
          initial={formState.coil}
          isEdit={formState.isEdit}
          nextCode={`C${String(state.coils.length + 1).padStart(3, '0')}`}
          materials={state.materials.map((m) => m.maVatLieu)}
          onClose={() => setFormState(null)}
          onSave={(payload) => {
            const ok = saveCoil(payload, formState.isEdit);
            if (ok) setFormState(null);
          }}
        />
      )}
    </>
  );
}

function CoilDetailModal({
  coil,
  onClose,
}: {
  coil: CoilInventoryItem;
  onClose: () => void;
}) {
  return (
    <CommonModal
      title={`Chi tiết cuộn — ${coil.maCuon}`}
      width={720}
      onClose={onClose}
      footer={
        <button type="button" className="erp-btn-primary" onClick={onClose}>
          Đóng
        </button>
      }
    >
      <div className="flex flex-col gap-[16px]">
        <div
          className="grid grid-cols-2 gap-[12px] border p-[14px] text-[13.5px] sm:grid-cols-4"
          style={{
            borderColor: '#DCE4ED',
            backgroundColor: '#F8FAFC',
            borderRadius: '6px',
          }}
        >
          <MetaItem label="Mã cuộn" value={coil.maCuon} highlight />
          <MetaItem label="Vật liệu" value={coil.vatLieu} />
          <MetaItem
            label="Quy cách cuộn"
            value={`${formatCoilSpec(coil.day, coil.rong)} mm`}
            tabular
          />
          <MetaItem label="Vị trí cuộn" value={coil.viTriCuon || '—'} />
          <MetaItem
            label="KL ban đầu"
            value={`${formatNumber(coil.khoiLuongBanDau)} kg`}
            tabular
          />
          <MetaItem
            label="KL còn lại"
            value={`${formatNumber(coil.khoiLuongConLai)} kg`}
            tabular
          />
          <MetaItem
            label="KL đã giữ chỗ"
            value={`${formatNumber(coil.khoiLuongDaGiu)} kg`}
            tabular
          />
          <MetaItem
            label="KL khả dụng"
            value={`${formatNumber(getCoilAvailableKg(coil))} kg`}
            tabular
          />
        </div>

        <section className="flex flex-col gap-[8px]">
          <h3 className="m-0 text-[14px] font-semibold text-[#193F63]">
            Lịch sử sử dụng cuộn
          </h3>
          <div className="border" style={{ borderColor: '#DCE4ED' }}>
            <DataTable
              columns={[
                { key: 'ngay', header: 'Ngày', width: '100px', render: (h) => h.ngay },
                { key: 'maLsx', header: 'Mã LSX', width: '90px', render: (h) => h.maLsx },
                { key: 'maNv', header: 'Mã GV', width: '90px', render: (h) => h.maNhiemVu },
                {
                  key: 'sd',
                  header: 'KL sử dụng (kg)',
                  align: 'right',
                  render: (h) => (
                    <span className="erp-tabular">
                      {formatNumber(h.khoiLuongSuDung)}
                    </span>
                  ),
                },
                {
                  key: 'hh',
                  header: 'KL hao hụt (kg)',
                  align: 'right',
                  render: (h) => (
                    <span className="erp-tabular">
                      {formatNumber(h.khoiLuongHaoHut)}
                    </span>
                  ),
                },
                { key: 'note', header: 'Ghi chú', render: (h) => h.ghiChu || '—' },
              ]}
              rows={coil.usageHistory}
              rowKey={(h) => h.id}
              headerPadding="8px 10px"
              cellPadding="8px 10px"
              emptyText="Cuộn này chưa có lịch sử gia công."
            />
          </div>
        </section>
      </div>
    </CommonModal>
  );
}

function CoilFormModal({
  initial,
  isEdit,
  nextCode,
  materials,
  onClose,
  onSave,
}: {
  initial: CoilInventoryItem | null;
  isEdit: boolean;
  nextCode: string;
  materials: string[];
  onClose: () => void;
  onSave: (input: {
    maCuon: string;
    vatLieu: string;
    day: number;
    rong: number;
    khoiLuongBanDau: number;
    khoiLuongConLai: number;
    viTriCuon: string;
    ngayCuonVe: string;
    ngayDuKienCuonVe: string;
  }) => void;
}) {
  const [maCuon, setMaCuon] = useState(initial?.maCuon ?? nextCode);
  const [vatLieu, setVatLieu] = useState(
    initial?.vatLieu ?? materials[0] ?? 'SPCC'
  );
  const [day, setDay] = useState(String(initial?.day ?? 1.5));
  const [rong, setRong] = useState(String(initial?.rong ?? 1250));
  const [banDau, setBanDau] = useState(
    String(initial?.khoiLuongBanDau ?? 15000)
  );
  const [conLai, setConLai] = useState(
    String(initial?.khoiLuongConLai ?? 15000)
  );
  const [viTriCuon, setViTriCuon] = useState(
    initial?.viTriCuon ?? 'Khu A - Kệ 01'
  );
  const [ngayCuonVe, setNgayCuonVe] = useState(initial?.ngayCuonVe ?? '');
  const [ngayDuKien, setNgayDuKien] = useState(
    initial?.ngayDuKienCuonVe ?? '25/12/2026'
  );

  return (
    <CommonModal
      title={isEdit ? `Chỉnh sửa cuộn — ${initial?.maCuon}` : 'Thêm cuộn mới'}
      width={620}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="erp-btn-secondary" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="erp-btn-primary"
            onClick={() =>
              onSave({
                maCuon,
                vatLieu,
                day: Number(day) || 0,
                rong: Number(rong) || 0,
                khoiLuongBanDau: Number(banDau) || 0,
                khoiLuongConLai: Number(conLai) || 0,
                viTriCuon,
                ngayCuonVe: ngayCuonVe.trim(),
                ngayDuKienCuonVe: ngayDuKien.trim(),
              })
            }
          >
            {isEdit ? 'Lưu thay đổi' : 'Thêm cuộn'}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-[14px]">
        <FilterField label="Mã cuộn">
          <input
            className="erp-input w-full"
            readOnly={isEdit}
            value={maCuon}
            onChange={(e) => setMaCuon(e.target.value)}
          />
        </FilterField>
        <FilterField label="Vật liệu">
          <select
            className="erp-select w-full"
            value={vatLieu}
            onChange={(e) => setVatLieu(e.target.value)}
          >
            {materials.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Độ dày (mm)">
          <input
            type="number"
            step="0.1"
            className="erp-input erp-tabular w-full"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </FilterField>
        <FilterField label="Khổ rộng cuộn (mm)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={rong}
            onChange={(e) => setRong(e.target.value)}
          />
        </FilterField>
        <FilterField label="KL ban đầu (kg)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={banDau}
            onChange={(e) => setBanDau(e.target.value)}
          />
        </FilterField>
        <FilterField label="KL còn lại (kg)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            readOnly={!isEdit}
            value={isEdit ? conLai : banDau}
            onChange={(e) => setConLai(e.target.value)}
          />
        </FilterField>
        <div className="col-span-2">
          <FilterField label="Vị trí cuộn">
            <input
              className="erp-input w-full"
              placeholder="Ví dụ: Khu A - Kệ 01"
              value={viTriCuon}
              onChange={(e) => setViTriCuon(e.target.value)}
            />
          </FilterField>
        </div>
        <FilterField label="Ngày cuộn về (để trống nếu chưa về)">
          <input
            className="erp-input erp-tabular w-full"
            placeholder="dd/mm/yyyy"
            value={ngayCuonVe}
            onChange={(e) => setNgayCuonVe(e.target.value)}
          />
        </FilterField>
        <FilterField label="Ngày dự kiến về">
          <input
            className="erp-input erp-tabular w-full"
            placeholder="dd/mm/yyyy"
            value={ngayDuKien}
            onChange={(e) => setNgayDuKien(e.target.value)}
          />
        </FilterField>
      </div>
    </CommonModal>
  );
}

/* ==================== SHARED SMALL COMPONENTS ==================== */
function SectionHeader({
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

function MetaItem({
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
      <div className="text-[11.5px] text-[#64748B]">{label}</div>
      <div
        className={`mt-[2px] text-[13.5px] font-semibold ${tabular ? 'erp-tabular' : ''}`}
        style={{ color: highlight ? '#17629C' : '#193F63' }}
      >
        {value}
      </div>
    </div>
  );
}

function SummaryMetric({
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
      className="px-[14px] py-[10px]"
      style={{
        backgroundColor: bg,
        border: `1px solid ${border}`,
        borderRadius: '7px',
      }}
    >
      <div className="text-[12px] font-semibold text-[#64748B]">{label}</div>
      <div
        className="erp-tabular mt-[3px] whitespace-nowrap text-[20px] font-bold leading-tight"
        style={{ color }}
      >
        {value}
      </div>
    </div>
  );
}
