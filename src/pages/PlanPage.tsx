import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, History, Plus } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { CommonModal } from '../components/CommonModal';
import { DataTable, TableColumn } from '../components/DataTable';
import {
  AdjustmentHistoryModal,
  EmergentPlanDecisionModal,
  MergeConfirmModal,
  MergeIneligibleModal,
} from '../components/EmergentPlanModals';
import { FilterBar, FilterField } from '../components/FilterBar';
import { PageContainer } from '../components/PageContainer';
import { Pagination } from '../components/Pagination';
import { getPlanStatusTone, StatusText } from '../components/StatusText';
import {
  EmergentMergeCandidate,
  EmergentMergeFailure,
  useErp,
} from '../context/ErpContext';
import {
  formatDecimal,
  formatNumber,
  formatSheetSpec,
} from '../data/initialState';
import {
  ALL_PLAN_STATUSES,
  PLAN_SOURCES,
  PlanSource,
  PlanStatus,
  ProductionPlanItem,
} from '../types/erp';
import { formatHourFloat } from '../utils/planningEngine';

const PAGE_SIZE = 10;

export function PlanPage() {
  const {
    state,
    savePlan,
    receiveLaserPlan,
    importExcelPlans,
    evaluateEmergentMerge,
    deferEmergentPlans,
    confirmMergeEmergentPlans,
  } = useErp();

  const [search, setSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | PlanSource>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PlanStatus>('all');
  const [page, setPage] = useState(1);

  const [editingPlan, setEditingPlan] = useState<ProductionPlanItem | null>(
    null
  );
  const [formOpen, setFormOpen] = useState(false);
  const [detailPlanId, setDetailPlanId] = useState<string | null>(null);

  // Emergent plan modal states
  const [emergentModal, setEmergentModal] = useState<{
    date: string;
    plans: ProductionPlanItem[];
  } | null>(null);
  const [isCheckingMerge, setIsCheckingMerge] = useState(false);
  const [mergeCandidate, setMergeCandidate] =
    useState<EmergentMergeCandidate | null>(null);
  const [mergeFailure, setMergeFailure] =
    useState<EmergentMergeFailure | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const checkTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (checkTimerRef.current) window.clearTimeout(checkTimerRef.current);
    };
  }, []);

  const triggerEmergentFlow = (
    confirmedDate: string | null,
    createdPlans: ProductionPlanItem[]
  ) => {
    if (confirmedDate && createdPlans.length > 0) {
      setEmergentModal({ date: confirmedDate, plans: createdPlans });
    }
  };

  const handleSlitNow = () => {
    if (!emergentModal) return;
    const planIds = emergentModal.plans.map((p) => p.id);
    setIsCheckingMerge(true);
    if (checkTimerRef.current) window.clearTimeout(checkTimerRef.current);
    checkTimerRef.current = window.setTimeout(() => {
      const result = evaluateEmergentMerge(planIds);
      setIsCheckingMerge(false);
      setEmergentModal(null);
      if (result.eligible) {
        setMergeCandidate(result.candidate);
      } else {
        setMergeFailure(result.failure);
      }
    }, 550);
  };

  const detailPlan = useMemo(
    () =>
      detailPlanId
        ? state.plans.find((p) => p.id === detailPlanId) ?? null
        : null,
    [state.plans, detailPlanId]
  );

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.plans
      .filter((p) => {
        if (materialFilter !== 'all' && p.vatLieu !== materialFilter)
          return false;
        if (sourceFilter !== 'all' && p.nguonKeHoach !== sourceFilter)
          return false;
        if (statusFilter !== 'all' && p.trangThai !== statusFilter) return false;
        if (q) {
          const spec = formatSheetSpec(p.day, p.rong, p.dai).toLowerCase();
          return (
            p.maLsx.toLowerCase().includes(q) ||
            p.tenChiTiet.toLowerCase().includes(q) ||
            p.vatLieu.toLowerCase().includes(q) ||
            p.maNhom.toLowerCase().includes(q) ||
            spec.includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aPending =
          a.isPhatSinh && a.trangThaiPhatSinh === 'Chờ xử lý' ? 0 : 1;
        const bPending =
          b.isPhatSinh && b.trangThaiPhatSinh === 'Chờ xử lý' ? 0 : 1;
        return aPending - bPending;
      });
  }, [state.plans, search, materialFilter, sourceFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPlans.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedPlans = useMemo(
    () => filteredPlans.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredPlans, safePage]
  );

  const openCreate = () => {
    setEditingPlan(null);
    setFormOpen(true);
  };

  const openEdit = (plan: ProductionPlanItem) => {
    setEditingPlan(plan);
    setFormOpen(true);
  };

  const columns: TableColumn<ProductionPlanItem>[] = [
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
      key: 'maLsx',
      header: 'Mã LSX',
      width: '124px',
      render: (r) => (
        <div className="flex flex-col gap-[2px]">
          <div className="flex flex-wrap items-center gap-[4px]">
            <span style={{ color: '#17629C', fontWeight: 700 }}>{r.maLsx}</span>
            {r.isPhatSinh && (
              <span
                className="rounded-[3px] border px-[4px] py-[1px] text-[10px] font-semibold leading-tight whitespace-nowrap"
                style={{
                  backgroundColor: '#FFF4E5',
                  borderColor: '#F3D2A2',
                  color: '#B05A12',
                }}
              >
                Phát sinh
              </span>
            )}
          </div>
          {r.isPhatSinh && r.trangThaiPhatSinh === 'Đã gộp' && (
            <div className="flex items-center gap-[4px] text-[10.5px] font-semibold">
              <span
                className="rounded-[3px] border px-[4px] py-[0px] leading-tight"
                style={{
                  backgroundColor: '#E8F6F0',
                  borderColor: '#B5DEC9',
                  color: '#19805D',
                }}
              >
                Đã gộp
              </span>
              {r.linkedTaskCode && (
                <span style={{ color: '#17629C' }}>→ {r.linkedTaskCode}</span>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'tenChiTiet',
      header: 'Tên chi tiết',
      width: '188px',
      render: (r) => (
        <span className="font-medium text-[#1E293B]">{r.tenChiTiet}</span>
      ),
    },
    {
      key: 'vatLieu',
      header: 'Vật liệu',
      width: '74px',
      render: (r) => r.vatLieu,
    },
    {
      key: 'day',
      header: 'Độ dày (mm)',
      align: 'right',
      width: '84px',
      render: (r) => <span className="erp-tabular">{formatDecimal(r.day)}</span>,
    },
    {
      key: 'rong',
      header: 'Chiều rộng (mm)',
      align: 'right',
      width: '104px',
      render: (r) => <span className="erp-tabular">{r.rong}</span>,
    },
    {
      key: 'dai',
      header: 'Chiều dài (mm)',
      align: 'right',
      width: '96px',
      render: (r) => <span className="erp-tabular">{r.dai}</span>,
    },
    {
      key: 'soLuongYeuCau',
      header: 'Số lượng yêu cầu',
      align: 'right',
      width: '106px',
      render: (r) => (
        <span className="erp-tabular font-semibold" style={{ color: '#193F63' }}>
          {formatNumber(r.soLuongYeuCau)}
        </span>
      ),
    },
    {
      key: 'ngayYeuCau',
      header: 'Ngày yêu cầu',
      align: 'center',
      width: '102px',
      render: (r) => <span className="erp-tabular">{r.ngayYeuCau}</span>,
    },
    {
      key: 'nguonKeHoach',
      header: 'Nguồn kế hoạch',
      width: '106px',
      render: (r) => r.nguonKeHoach,
    },
    {
      key: 'trangThai',
      header: 'Trạng thái',
      align: 'center',
      width: '116px',
      render: (r) => (
        <StatusText tone={getPlanStatusTone(r.trangThai)} compact>
          {r.trangThai}
        </StatusText>
      ),
    },
    {
      key: 'thaoTac',
      header: 'Thao tác',
      align: 'center',
      width: '138px',
      render: (r) => {
        const editDisabled =
          r.trangThai === 'Đã giao việc' ||
          r.trangThai === 'Đang gia công' ||
          r.trangThai === 'Hoàn thành';
        const canProcessEmergent =
          Boolean(r.isPhatSinh) && r.trangThaiPhatSinh === 'Chờ xử lý';
        return (
          <div className="flex flex-wrap items-center justify-center gap-x-[8px] gap-y-[3px]">
            <button
              type="button"
              className="erp-link-btn text-[12.5px]"
              onClick={() => setDetailPlanId(r.id)}
            >
              Chi tiết
            </button>
            <button
              type="button"
              className="erp-link-btn text-[12.5px]"
              onClick={() => openEdit(r)}
              disabled={editDisabled}
              style={{
                color: editDisabled ? '#94A3B8' : '#17629C',
                cursor: editDisabled ? 'not-allowed' : 'pointer',
              }}
            >
              Sửa
            </button>
            {canProcessEmergent && (
              <button
                type="button"
                className="erp-link-btn text-[11.5px] font-semibold whitespace-nowrap"
                style={{ color: '#B05A12' }}
                onClick={() =>
                  setEmergentModal({ date: r.ngayYeuCau, plans: [r] })
                }
              >
                Xử lý phát sinh
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <AppLayout pageTitle="Quản lý kế hoạch">
      <div className="flex flex-wrap items-center gap-[10px]">
        <button
          type="button"
          className="erp-btn-secondary"
          onClick={() => {
            const res = receiveLaserPlan();
            triggerEmergentFlow(res.confirmedDate, res.createdPlans);
          }}
        >
          <Download className="h-[15px] w-[15px]" strokeWidth={2} />
          <span>Tiếp nhận từ Laser</span>
        </button>
        <button
          type="button"
          className="erp-btn-secondary"
          onClick={() => {
            const res = importExcelPlans();
            triggerEmergentFlow(res.confirmedDate, res.createdPlans);
          }}
        >
          <FileSpreadsheet className="h-[15px] w-[15px]" strokeWidth={2} />
          <span>Import Excel</span>
        </button>
        <button
          type="button"
          className="erp-btn-primary"
          onClick={openCreate}
        >
          <Plus className="h-[15px] w-[15px]" strokeWidth={2.2} />
          <span>Nhập kế hoạch</span>
        </button>
      </div>

      <PageContainer>
        <div
          className="flex flex-wrap items-center justify-between gap-[10px] px-[18px] py-[12px]"
          style={{ borderBottom: '1px solid #E4EAF0' }}
        >
          <h2 className="m-0 text-[15px] font-semibold text-[#193F63]">
            Danh sách kế hoạch
          </h2>
          <div className="flex items-center gap-[12px]">
            <span className="erp-tabular text-[12.5px] text-[#64748B]">
              Tổng: {state.plans.length} lệnh sản xuất · {state.specGroups.length}{' '}
              nhóm quy cách
            </span>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              title="Xem lịch sử điều chỉnh kế hoạch phát sinh"
              className="flex h-[30px] items-center gap-[5px] rounded-[5px] border px-[10px] text-[12px] font-medium hover:bg-[#F8FAFC]"
              style={{
                backgroundColor: '#FFFFFF',
                borderColor: '#C4D0DE',
                color: '#17629C',
                cursor: 'pointer',
              }}
            >
              <History className="h-[14px] w-[14px]" />
              <span>Lịch sử điều chỉnh</span>
            </button>
          </div>
        </div>

        <FilterBar>
          <FilterField label="Tìm kiếm" width="240px">
            <input
              type="text"
              className="erp-input w-full"
              placeholder="Mã LSX, tên chi tiết, quy cách..."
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

          <FilterField label="Nguồn kế hoạch" width="165px">
            <select
              className="erp-select w-full"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value as 'all' | PlanSource);
                setPage(1);
              }}
            >
              <option value="all">Tất cả</option>
              {PLAN_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </FilterField>

          <FilterField label="Trạng thái" width="170px">
            <select
              className="erp-select w-full"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | PlanStatus);
                setPage(1);
              }}
            >
              <option value="all">Tất cả</option>
              {ALL_PLAN_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </FilterField>
        </FilterBar>

        <DataTable
          columns={columns}
          rows={pagedPlans}
          rowKey={(r) => r.id}
          headerPadding="11px 9px"
          cellPadding="11px 9px"
          emptyText="Không có lệnh sản xuất phù hợp với bộ lọc."
        />

        <Pagination
          leftInfo={
            <span className="erp-tabular">
              Hiển thị {pagedPlans.length} / {filteredPlans.length} lệnh sản xuất
            </span>
          }
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={setPage}
          pageSizeText={`${PAGE_SIZE} dòng/trang`}
        />
      </PageContainer>

      {formOpen && (
        <PlanFormModal
          initial={editingPlan}
          nextCode={`LSX${String(state.plans.length + 1).padStart(3, '0')}`}
          materials={state.materials.map((m) => m.maVatLieu)}
          onClose={() => setFormOpen(false)}
          onSave={(data) => {
            const res = savePlan(data);
            if (res.ok) {
              setFormOpen(false);
              triggerEmergentFlow(res.confirmedDate, res.createdPlans);
            }
          }}
        />
      )}

      {detailPlan && (
        <PlanDetailModal
          plan={detailPlan}
          onClose={() => setDetailPlanId(null)}
        />
      )}

      {emergentModal && (
        <EmergentPlanDecisionModal
          date={emergentModal.date}
          plans={emergentModal.plans}
          isChecking={isCheckingMerge}
          onDefer={() => {
            deferEmergentPlans(emergentModal.plans.map((p) => p.id));
            setEmergentModal(null);
          }}
          onSlitNow={handleSlitNow}
          onClose={() => setEmergentModal(null)}
        />
      )}

      {mergeCandidate && (
        <MergeConfirmModal
          candidate={mergeCandidate}
          onDefer={() => {
            deferEmergentPlans(mergeCandidate.plans.map((p) => p.id));
            setMergeCandidate(null);
          }}
          onConfirm={() => {
            const ok = confirmMergeEmergentPlans(
              mergeCandidate.plans.map((p) => p.id),
              mergeCandidate.targetTaskCode
            );
            if (ok) setMergeCandidate(null);
          }}
          onClose={() => setMergeCandidate(null)}
        />
      )}

      {mergeFailure && (
        <MergeIneligibleModal
          failure={mergeFailure}
          onDefer={() => {
            deferEmergentPlans(
              mergeFailure.plans.map((p) => p.id),
              mergeFailure.message,
              true
            );
            setMergeFailure(null);
          }}
          onClose={() => setMergeFailure(null)}
        />
      )}

      {historyOpen && (
        <AdjustmentHistoryModal
          items={state.adjustmentHistory}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </AppLayout>
  );
}

function PlanFormModal({
  initial,
  nextCode,
  materials,
  onClose,
  onSave,
}: {
  initial: ProductionPlanItem | null;
  nextCode: string;
  materials: string[];
  onClose: () => void;
  onSave: (input: {
    id?: string;
    maLsx: string;
    tenChiTiet: string;
    vatLieu: string;
    day: number;
    rong: number;
    dai: number;
    soLuongYeuCau: number;
    ngayYeuCau: string;
    nguonKeHoach: PlanSource;
  }) => void;
}) {
  const [maLsx, setMaLsx] = useState(initial?.maLsx ?? nextCode);
  const [tenChiTiet, setTenChiTiet] = useState(initial?.tenChiTiet ?? '');
  const [vatLieu, setVatLieu] = useState(
    initial?.vatLieu ?? materials[0] ?? 'SPCC'
  );
  const [day, setDay] = useState(String(initial?.day ?? 1.5));
  const [rong, setRong] = useState(String(initial?.rong ?? 1250));
  const [dai, setDai] = useState(String(initial?.dai ?? 2500));
  const [soLuong, setSoLuong] = useState(String(initial?.soLuongYeuCau ?? 200));
  const [ngayYeuCau, setNgayYeuCau] = useState(
    initial?.ngayYeuCau ?? '25/12/2026'
  );
  const [nguonKeHoach, setNguonKeHoach] = useState<PlanSource>(
    initial?.nguonKeHoach ?? 'Nhập trực tiếp'
  );

  return (
    <CommonModal
      title={
        initial
          ? `Chỉnh sửa lệnh sản xuất — ${initial.maLsx}`
          : 'Nhập kế hoạch xả tấm mới'
      }
      width={660}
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
                id: initial?.id,
                maLsx,
                tenChiTiet,
                vatLieu,
                day: Number(day) || 0,
                rong: Number(rong) || 0,
                dai: Number(dai) || 0,
                soLuongYeuCau: Number(soLuong) || 0,
                ngayYeuCau,
                nguonKeHoach,
              })
            }
          >
            {initial ? 'Lưu thay đổi' : 'Lưu kế hoạch'}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-[14px]">
        <FilterField label="Mã lệnh sản xuất">
          <input
            className="erp-input w-full"
            value={maLsx}
            onChange={(e) => setMaLsx(e.target.value)}
            readOnly={Boolean(initial)}
          />
        </FilterField>
        <FilterField label="Nguồn kế hoạch">
          <select
            className="erp-select w-full"
            value={nguonKeHoach}
            onChange={(e) => setNguonKeHoach(e.target.value as PlanSource)}
          >
            {PLAN_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </FilterField>
        <div className="col-span-2">
          <FilterField label="Tên chi tiết">
            <input
              className="erp-input w-full"
              placeholder="Ví dụ: Tấm ốp sườn trái cabin"
              value={tenChiTiet}
              onChange={(e) => setTenChiTiet(e.target.value)}
            />
          </FilterField>
        </div>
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
        <FilterField label="Ngày yêu cầu">
          <input
            className="erp-input erp-tabular w-full"
            value={ngayYeuCau}
            onChange={(e) => setNgayYeuCau(e.target.value)}
            placeholder="dd/mm/yyyy"
          />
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
        <FilterField label="Chiều rộng (mm)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={rong}
            onChange={(e) => setRong(e.target.value)}
          />
        </FilterField>
        <FilterField label="Chiều dài (mm)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={dai}
            onChange={(e) => setDai(e.target.value)}
          />
        </FilterField>
        <FilterField label="Số lượng yêu cầu (tấm)">
          <input
            type="number"
            className="erp-input erp-tabular w-full font-semibold"
            value={soLuong}
            onChange={(e) => setSoLuong(e.target.value)}
          />
        </FilterField>
      </div>
    </CommonModal>
  );
}

function PlanDetailModal({
  plan,
  onClose,
}: {
  plan: ProductionPlanItem;
  onClose: () => void;
}) {
  const { state } = useErp();

  const group = state.specGroups.find((g) => g.maNhom === plan.maNhom);
  const siblingPlans = group
    ? state.plans.filter(
        (p) => group.planIds.includes(p.id) && p.id !== plan.id
      )
    : [];
  const ganttTask = state.ganttTasks.find((t) => t.planId === plan.id);
  const machine = ganttTask
    ? state.machines.find((m) => m.maMay === ganttTask.machineId)
    : undefined;

  return (
    <CommonModal
      title={`Chi tiết lệnh sản xuất — ${plan.maLsx}`}
      width={720}
      onClose={onClose}
      footer={
        <button type="button" className="erp-btn-primary" onClick={onClose}>
          Đóng
        </button>
      }
    >
      <div className="flex flex-col gap-[16px]">
        <section className="flex flex-col gap-[8px]">
          <div className="text-[13px] font-bold uppercase tracking-wide text-[#193F63]">
            01. Thông tin lệnh sản xuất
          </div>
          <div
            className="grid grid-cols-2 gap-x-[16px] gap-y-[10px] border p-[14px] text-[13.5px] sm:grid-cols-3"
            style={{
              borderColor: '#DCE4ED',
              backgroundColor: '#F8FAFC',
              borderRadius: '6px',
            }}
          >
            <InfoRow label="Mã lệnh sản xuất" value={plan.maLsx} highlight />
            <div>
              <div className="text-[12px] text-[#64748B]">Trạng thái</div>
              <div className="mt-[3px]">
                <StatusText tone={getPlanStatusTone(plan.trangThai)} compact>
                  {plan.trangThai}
                </StatusText>
              </div>
            </div>
            <InfoRow label="Nguồn kế hoạch" value={plan.nguonKeHoach} />
            <div className="col-span-2 sm:col-span-3">
              <InfoRow label="Tên chi tiết" value={plan.tenChiTiet} />
            </div>
            <InfoRow label="Vật liệu" value={plan.vatLieu} />
            <InfoRow
              label="Quy cách phôi tấm (mm)"
              value={formatSheetSpec(plan.day, plan.rong, plan.dai)}
              tabular
            />
            <InfoRow
              label="Số lượng yêu cầu"
              value={`${formatNumber(plan.soLuongYeuCau)} tấm`}
              tabular
            />
            <InfoRow
              label="Số phôi tồn (phân bổ từ nhóm)"
              value={`${formatNumber(plan.soPhoiTon)} tấm`}
              tabular
            />
            <InfoRow
              label="Số tấm cần xả"
              value={`${formatNumber(plan.soTamCanXa)} tấm`}
              tabular
            />
            <InfoRow label="Ngày yêu cầu" value={plan.ngayYeuCau} tabular />
            <InfoRow
              label="Khối lượng cuộn yêu cầu"
              value={`${formatNumber(plan.khoiLuongCuonYeuCau)} kg`}
              tabular
            />
          </div>
        </section>

        <section className="flex flex-col gap-[8px]">
          <div className="text-[13px] font-bold uppercase tracking-wide text-[#193F63]">
            02. Nhóm quy cách và lịch phân bổ tự động
          </div>
          <div
            className="grid grid-cols-2 gap-x-[16px] gap-y-[10px] border p-[14px] text-[13.5px]"
            style={{
              borderColor: '#CFE0F2',
              backgroundColor: '#F3F8FD',
              borderRadius: '6px',
            }}
          >
            <InfoRow
              label="Nhóm quy cách được gom"
              value={
                group
                  ? `${group.maNhom} (${group.planIds.length} LSX · ${formatNumber(
                      group.soTamCanXa
                    )} tấm)`
                  : plan.maNhom || '—'
              }
              highlight
            />
            <InfoRow
              label="Các LSX cùng nhóm"
              value={
                siblingPlans.length > 0
                  ? siblingPlans.map((p) => p.maLsx).join(', ')
                  : 'Không có LSX khác cùng nhóm'
              }
            />
            <InfoRow
              label="Chuyền được phân bổ"
              value={machine ? machine.tenMay : 'Chưa xếp lịch'}
            />
            <InfoRow
              label="Ngày và thời gian dự kiến"
              value={
                ganttTask
                  ? `${ganttTask.date} · ${formatHourFloat(
                      ganttTask.startHour
                    )}–${formatHourFloat(ganttTask.endHour)}`
                  : '—'
              }
              tabular
            />
            <div>
              <div className="text-[12px] text-[#64748B]">
                Trạng thái xác nhận cuộn
              </div>
              <div className="mt-[3px]">
                <StatusText
                  tone={getPlanStatusTone(plan.trangThaiXacNhanCuon)}
                  compact
                >
                  {plan.trangThaiXacNhanCuon}
                </StatusText>
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[#64748B]">
                Trạng thái xác nhận phân bổ
              </div>
              <div className="mt-[3px]">
                <StatusText
                  tone={getPlanStatusTone(plan.trangThaiPhanBo)}
                  compact
                >
                  {plan.trangThaiPhanBo}
                </StatusText>
              </div>
            </div>
            {group && group.coilAllocations.length > 0 && (
              <div className="col-span-2">
                <InfoRow
                  label="Cuộn đã xác nhận (theo nhóm)"
                  value={group.coilAllocations
                    .map(
                      (a) =>
                        `${a.maCuon} (${formatNumber(a.khoiLuongXacNhan)} kg)`
                    )
                    .join(', ')}
                />
              </div>
            )}
            {plan.ngayDuKienCuonVe && (
              <div className="col-span-2">
                <InfoRow
                  label="Ngày dự kiến cuộn về"
                  value={plan.ngayDuKienCuonVe}
                  tabular
                />
              </div>
            )}
            {plan.ghiChuKho && (
              <div className="col-span-2">
                <InfoRow label="Ghi chú từ kho" value={plan.ghiChuKho} />
              </div>
            )}
          </div>
        </section>
      </div>
    </CommonModal>
  );
}

function InfoRow({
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
