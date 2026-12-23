import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  createInitialState,
  formatNumber,
  formatSheetSpec,
} from '../data/initialState';
import {
  AdjustmentHistoryItem,
  BlankIssueRecord,
  BlankIssueStatus,
  CoilAllocation,
  CoilInventoryItem,
  ConfigSubKey,
  ErpState,
  MachineCatalogItem,
  MachiningCoilActual,
  MachiningParamsConfig,
  MachiningTaskItem,
  MaterialCatalogItem,
  PlanSource,
  ProductionPlanItem,
  SchedulingSubKey,
  ShiftConfigItem,
  SidebarKey,
  WarehouseSubKey,
} from '../types/erp';
import {
  autoSchedulePlans,
  buildSpecGroups,
  calculateRequiredCoilKgByFormula,
  computeAutoCoilAllocations,
  DEFAULT_SCHEDULE_BASE_DATE,
  formatHourFloat,
  getDensityKgM3,
  isMachineCompatible,
  parseShiftWindow,
  parseViDateMs,
} from '../utils/planningEngine';

const STORAGE_KEY = 'thaco-erp-autogroup-v9';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'info' | 'warning';
}

export interface PlanFormInput {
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
}

export interface ConfirmCoilGroupInput {
  maNhom: string;
  soPhoiTon: number;
  allocations?: CoilAllocation[];
  ngayDuKienCuonVe?: string;
  ghiChuKho?: string;
}

export interface UpdateGroupWaitingInput {
  maNhom: string;
  soPhoiTon?: number;
  ngayDuKienCuonVe: string; // có thể rỗng nếu chưa có ngày dự kiến
  ghiChuKho?: string;
}

export interface SaveCoilInput {
  maCuon: string;
  vatLieu: string;
  day: number;
  rong: number;
  khoiLuongBanDau: number;
  khoiLuongConLai: number;
  viTriCuon: string;
  ngayCuonVe: string;
  ngayDuKienCuonVe: string;
}

export interface CompleteTaskInput {
  maNhiemVu: string;
  soLuongThucTe: number;
  coilActuals: MachiningCoilActual[];
  ketThucThucTe: string;
  ghiChu: string;
}

export interface IssueBlanksCoilLine {
  maCuon: string;
  soCuonCap: number; // mỗi mã cuộn là 1 cuộn vật lý riêng biệt: chỉ 0 hoặc 1
}

export interface IssueBlanksInput {
  maNhom: string;
  coilLines: IssueBlanksCoilLine[];
}

export interface PlanSaveResult {
  ok: boolean;
  createdPlans: ProductionPlanItem[];
  confirmedDate: string | null;
}

export interface EmergentMergeCandidate {
  targetTaskCode: string;
  targetPlanId: string;
  targetMaLsx: string;
  machineId: string;
  tenMay: string;
  coilCode: string;
  vatLieu: string;
  quyCach: string;
  date: string;
  startHour: number;
  oldEndHour: number;
  newEndHour: number;
  addedHours: number;
  // Quantities
  oldTotalSheets: number;
  doneSheets: number;
  oldRemainingSheets: number;
  emergentSheets: number;
  newTotalSheets: number;
  newRemainingSheets: number;
  // Weights (kg)
  coilInitialKg: number;
  usedWeightKg: number; // đã gia công
  coilRemainingKg: number; // KL cuộn còn lại thực tế tại thời điểm kiểm tra
  unSlitPlannedKg: number; // chưa gia công của đợt hiện tại
  reservedByOtherKg: number; // phần giữ chỗ của nhiệm vụ khác (nếu có)
  availableExtraKg: number; // KL khả dụng bổ sung = coilRemainingKg - unSlitPlannedKg - reservedByOtherKg
  emergentWeightKg: number; // KL yêu cầu phát sinh (+ hao hụt)
  newPlannedUseKg: number; // KL dự kiến sử dụng sau gộp (tính trên phần còn lại của cuộn)
  oldExpectedLeftoverKg: number;
  newExpectedLeftoverKg: number;
  // Times (hours)
  oldRemainingHours: number;
  newRemainingHours: number;
  plans: ProductionPlanItem[];
}

export interface EmergentMergeFailure {
  reasonCode:
    | 'insufficient_weight'
    | 'spec_mismatch'
    | 'no_running_task'
    | 'coil_unavailable'
    | 'insufficient_time'
    | 'progress_missing'
    | 'invalid_plan';
  title: string;
  message: string;
  coilCode?: string;
  tenMay?: string;
  requiredKg: number;
  availableKg: number;
  shortageKg: number;
  plans: ProductionPlanItem[];
}

export type EmergentMergeEvaluation =
  | { eligible: true; candidate: EmergentMergeCandidate }
  | { eligible: false; failure: EmergentMergeFailure };

export interface UpdateProgressInput {
  maNhiemVu: string;
  soTamDaXaLuyKe: number;
  khoiLuongDaSuDungThucTe?: number; // tùy chọn
  ghiChu: string;
}

interface ErpContextValue {
  state: ErpState;
  activeMenu: SidebarKey;
  setActiveMenu: (menu: SidebarKey) => void;
  warehouseSub: WarehouseSubKey;
  setWarehouseSub: (sub: WarehouseSubKey) => void;
  schedulingSub: SchedulingSubKey;
  setSchedulingSub: (sub: SchedulingSubKey) => void;
  configSub: ConfigSubKey;
  setConfigSub: (sub: ConfigSubKey) => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  // Planning (auto-group + auto-schedule on save/import/laser)
  savePlan: (input: PlanFormInput) => PlanSaveResult;
  receiveLaserPlan: () => PlanSaveResult;
  importExcelPlans: () => PlanSaveResult;
  // Emergent plan handling
  isDateAllocationConfirmed: (date: string) => boolean;
  evaluateEmergentMerge: (planIds: string[]) => EmergentMergeEvaluation;
  deferEmergentPlans: (
    planIds: string[],
    reason?: string,
    isIneligible?: boolean
  ) => void;
  confirmMergeEmergentPlans: (
    planIds: string[],
    targetTaskCode: string
  ) => boolean;
  // Warehouse - Spec Group Coils
  confirmCoilGroup: (input: ConfirmCoilGroupInput) => boolean;
  updateGroupWaiting: (input: UpdateGroupWaitingInput) => boolean;
  saveCoil: (input: SaveCoilInput, isEdit: boolean) => boolean;
  markCoilArrived: (maCuon: string) => void;
  // Blank Issue
  issueBlanks: (input: IssueBlanksInput) => boolean;
  // Scheduling
  recalculateSchedule: (baseDate?: string) => void;
  moveGanttTask: (
    taskId: string,
    newMachineId: string,
    newStartHour: number
  ) => void;
  confirmDailyAllocation: (date: string) => number;
  // Machining
  startMachiningTask: (maNhiemVu: string) => boolean;
  updateMachiningProgress: (
    maNhiemVuOrInput: string | UpdateProgressInput,
    soTamPhatSinh?: number,
    ghiChu?: string
  ) => boolean;
  completeMachiningTask: (input: CompleteTaskInput) => boolean;
  // Master data
  saveMachine: (item: MachineCatalogItem, isEdit: boolean) => void;
  saveMaterial: (item: MaterialCatalogItem, isEdit: boolean) => void;
  saveShift: (item: ShiftConfigItem, isEdit: boolean) => void;
  updateMachiningParams: (params: MachiningParamsConfig) => void;
  resetDemoData: () => void;
}

const ErpContext = createContext<ErpContextValue | null>(null);

function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
}

function getTodayViDate(): string {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, '0')}/${String(
    now.getMonth() + 1
  ).padStart(2, '0')}/${now.getFullYear()}`;
}

function getCurrentDateTimeVi(): string {
  return `${getTodayViDate()} ${getCurrentTimeHHMM()}`;
}

/**
 * Pipeline tự động sau mọi thay đổi kế hoạch / cuộn / cấu hình:
 * Gom nhóm theo quy cách -> Tính tổng tấm & KL cuộn -> Tự động lập lịch dự kiến (bảo toàn lịch đã khóa)
 */
function runAutoPipeline(
  prev: ErpState,
  nextPlans: ProductionPlanItem[],
  nextGroups = prev.specGroups,
  nextMachines = prev.machines,
  nextMaterials = prev.materials,
  nextShifts = prev.shifts,
  nextParams = prev.machiningParams,
  baseDate = DEFAULT_SCHEDULE_BASE_DATE
): Pick<ErpState, 'plans' | 'specGroups' | 'ganttTasks'> {
  const grouped = buildSpecGroups(
    nextPlans,
    nextGroups,
    nextMaterials,
    nextMachines,
    nextParams
  );
  const scheduled = autoSchedulePlans(
    grouped.plans,
    grouped.specGroups,
    prev.ganttTasks,
    nextMachines,
    nextShifts,
    nextParams,
    baseDate
  );
  return {
    plans: scheduled.plans,
    specGroups: grouped.specGroups,
    ganttTasks: scheduled.ganttTasks,
  };
}

function loadPersistedState(): ErpState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as ErpState;
    if (
      !parsed ||
      !Array.isArray(parsed.plans) ||
      !Array.isArray(parsed.specGroups) ||
      !Array.isArray(parsed.coils) ||
      !Array.isArray(parsed.machines) ||
      !parsed.machiningParams
    ) {
      return createInitialState();
    }
    return {
      ...parsed,
      plans: parsed.plans.map((p) => ({
        ...p,
        soPhoiTon: typeof p.soPhoiTon === 'number' ? p.soPhoiTon : 0,
      })),
      specGroups: parsed.specGroups.map((g) => ({
        ...g,
        tongSoTamYeuCau:
          typeof g.tongSoTamYeuCau === 'number'
            ? g.tongSoTamYeuCau
            : g.soTamCanXa,
        soPhoiTon: typeof g.soPhoiTon === 'number' ? g.soPhoiTon : 0,
      })),
      blankIssues: Array.isArray(parsed.blankIssues) ? parsed.blankIssues : [],
      adjustmentHistory: Array.isArray(parsed.adjustmentHistory)
        ? parsed.adjustmentHistory
        : [],
    };
  } catch {
    return createInitialState();
  }
}

export function ErpProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ErpState>(() => loadPersistedState());
  const [activeMenu, setActiveMenu] = useState<SidebarKey>('ke-hoach');
  const [warehouseSub, setWarehouseSub] =
    useState<WarehouseSubKey>('xac-nhan-cuon');
  const [schedulingSub, setSchedulingSub] =
    useState<SchedulingSubKey>('phan-bo-ke-hoach');
  const [configSub, setConfigSub] = useState<ConfigSubKey>('danh-muc-may');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota error
    }
  }, [state]);

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      const id = Date.now();
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4200);
    },
    []
  );

  // ==================== PLANNING (AUTO-GROUP + AUTO-SCHEDULE) ====================
  const isDateAllocationConfirmed = useCallback(
    (date: string): boolean => {
      const normalized = date.trim();
      return state.ganttTasks.some(
        (t) =>
          t.date === normalized && (t.isConfirmed || t.isDispatched)
      );
    },
    [state.ganttTasks]
  );

  const savePlan = useCallback(
    (input: PlanFormInput): PlanSaveResult => {
      const fail: PlanSaveResult = {
        ok: false,
        createdPlans: [],
        confirmedDate: null,
      };
      const code = input.maLsx.trim().toUpperCase();
      if (!code || !input.tenChiTiet.trim()) {
        showToast(
          'Vui lòng nhập đầy đủ mã lệnh sản xuất và tên chi tiết.',
          'warning'
        );
        return fail;
      }
      if (
        input.day <= 0 ||
        input.rong <= 0 ||
        input.dai <= 0 ||
        input.soLuongYeuCau <= 0
      ) {
        showToast('Kích thước và số lượng yêu cầu phải lớn hơn 0.', 'warning');
        return fail;
      }
      if (!parseViDateMs(input.ngayYeuCau)) {
        showToast('Ngày yêu cầu chưa đúng định dạng dd/mm/yyyy.', 'warning');
        return fail;
      }
      const duplicate = state.plans.find(
        (p) => p.maLsx === code && p.id !== input.id
      );
      if (duplicate) {
        showToast(`Mã lệnh sản xuất ${code} đã tồn tại.`, 'warning');
        return fail;
      }

      const normVl = input.vatLieu.trim().toUpperCase();
      const normDate = input.ngayYeuCau.trim();
      const density = getDensityKgM3(state.materials, normVl);
      const reqKg = calculateRequiredCoilKgByFormula(
        input.soLuongYeuCau,
        input.day,
        input.rong,
        input.dai,
        density,
        state.machiningParams.tyLeHaoHut
      );

      const isEdit = Boolean(input.id);
      const dateConfirmed =
        !isEdit &&
        state.ganttTasks.some(
          (t) => t.date === normDate && (t.isConfirmed || t.isDispatched)
        );

      const newPlan: ProductionPlanItem | null = isEdit
        ? null
        : {
            id: `p-${Date.now()}`,
            maLsx: code,
            tenChiTiet: input.tenChiTiet.trim(),
            vatLieu: normVl,
            day: input.day,
            rong: input.rong,
            dai: input.dai,
            soLuongYeuCau: input.soLuongYeuCau,
            soPhoiTon: 0,
            soTamCanXa: input.soLuongYeuCau,
            khoiLuongCuonYeuCau: reqKg,
            khoiLuongCuonXacNhan: 0,
            coilAllocations: [],
            ngayYeuCau: normDate,
            nguonKeHoach: input.nguonKeHoach,
            maNhom: '',
            ngayDuKienCuonVe: '',
            trangThaiXacNhanCuon: 'Chờ xác nhận',
            trangThaiPhanBo: 'Chưa xác nhận',
            trangThai: 'Chờ xác nhận',
            isPhatSinh: dateConfirmed ? true : undefined,
            trangThaiPhatSinh: dateConfirmed ? 'Chờ xử lý' : undefined,
          };

      setState((prev) => {
        let nextPlans: ProductionPlanItem[];
        if (input.id) {
          nextPlans = prev.plans.map((p) =>
            p.id === input.id
              ? {
                  ...p,
                  maLsx: code,
                  tenChiTiet: input.tenChiTiet.trim(),
                  vatLieu: normVl,
                  day: input.day,
                  rong: input.rong,
                  dai: input.dai,
                  soLuongYeuCau: input.soLuongYeuCau,
                  soTamCanXa: input.soLuongYeuCau,
                  khoiLuongCuonYeuCau: reqKg,
                  ngayYeuCau: normDate,
                  nguonKeHoach: input.nguonKeHoach,
                }
              : p
          );
        } else {
          nextPlans = [...prev.plans, newPlan!];
        }

        if (dateConfirmed) {
          // Không thay đổi lịch đã xác nhận hay giữ chỗ cuộn trước khi người dùng quyết định xử lý phát sinh
          return { ...prev, plans: nextPlans };
        }
        const synced = runAutoPipeline(prev, nextPlans);
        return { ...prev, ...synced };
      });

      if (dateConfirmed) {
        showToast(
          `Ngày ${normDate} đã xác nhận phân bổ — mở hộp thoại xử lý kế hoạch phát sinh ${code}.`,
          'info'
        );
      } else {
        showToast(
          isEdit
            ? `Đã cập nhật ${code} — tự động gom quy cách, đồng bộ kho và cập nhật lịch chuyền.`
            : `Đã lưu ${code} — tự động gom quy cách, phân bổ chuyền và đồng bộ nhu cầu cuộn sang kho.`
        );
      }
      return {
        ok: true,
        createdPlans: newPlan ? [newPlan] : [],
        confirmedDate: dateConfirmed ? normDate : null,
      };
    },
    [
      state.plans,
      state.ganttTasks,
      state.materials,
      state.machiningParams.tyLeHaoHut,
      showToast,
    ]
  );

  const receiveLaserPlan = useCallback((): PlanSaveResult => {
    const nextIdx = state.plans.length + 1;
    const maLsx = `LSX${String(nextIdx).padStart(3, '0')}`;
    const targetDate = '23/12/2026';
    const density = getDensityKgM3(state.materials, 'SPCC');
    const dateConfirmed = state.ganttTasks.some(
      (t) => t.date === targetDate && (t.isConfirmed || t.isDispatched)
    );
    const newPlan: ProductionPlanItem = {
      id: `p-las-${Date.now()}`,
      maLsx,
      tenChiTiet: 'Tấm ốp bảo vệ cụm laser',
      vatLieu: 'SPCC',
      day: 1.5,
      rong: 1250,
      dai: 2500,
      soLuongYeuCau: 50,
      soPhoiTon: 0,
      soTamCanXa: 50,
      khoiLuongCuonYeuCau: calculateRequiredCoilKgByFormula(
        50,
        1.5,
        1250,
        2500,
        density,
        state.machiningParams.tyLeHaoHut
      ),
      khoiLuongCuonXacNhan: 0,
      coilAllocations: [],
      ngayYeuCau: targetDate,
      nguonKeHoach: 'Laser',
      maNhom: '',
      ngayDuKienCuonVe: '',
      trangThaiXacNhanCuon: 'Chờ xác nhận',
      trangThaiPhanBo: 'Chưa xác nhận',
      trangThai: 'Chờ xác nhận',
      isPhatSinh: dateConfirmed ? true : undefined,
      trangThaiPhatSinh: dateConfirmed ? 'Chờ xử lý' : undefined,
    };
    setState((prev) => {
      const nextPlans = [...prev.plans, newPlan];
      if (dateConfirmed) return { ...prev, plans: nextPlans };
      const synced = runAutoPipeline(prev, nextPlans);
      return { ...prev, ...synced };
    });
    showToast(
      dateConfirmed
        ? `Đã tiếp nhận ${maLsx} từ Laser thuộc ngày ${targetDate} đã xác nhận phân bổ.`
        : 'Đã tiếp nhận 1 lệnh từ Laser — tự động gom nhóm quy cách, cập nhật lịch dự kiến và đồng bộ kho.',
      dateConfirmed ? 'info' : 'success'
    );
    return {
      ok: true,
      createdPlans: [newPlan],
      confirmedDate: dateConfirmed ? targetDate : null,
    };
  }, [
    state.plans.length,
    state.materials,
    state.ganttTasks,
    state.machiningParams.tyLeHaoHut,
    showToast,
  ]);

  const importExcelPlans = useCallback((): PlanSaveResult => {
    const base = state.plans.length + 1;
    const loss = state.machiningParams.tyLeHaoHut;
    const samples = [
      {
        ten: 'Tấm gia cố vách hông cabin',
        vl: 'SPCC',
        d: 1.5,
        r: 1250,
        l: 2500,
        qty: 30,
        date: '23/12/2026',
      },
      {
        ten: 'Tấm nẹp đỡ sườn cabin',
        vl: 'SPCC',
        d: 1.5,
        r: 1250,
        l: 2500,
        qty: 20,
        date: '23/12/2026',
      },
    ];
    const confirmedDateFound =
      samples.find((s) =>
        state.ganttTasks.some(
          (t) => t.date === s.date && (t.isConfirmed || t.isDispatched)
        )
      )?.date ?? null;

    const imported: ProductionPlanItem[] = samples.map((s, idx) => {
      const isConf = state.ganttTasks.some(
        (t) => t.date === s.date && (t.isConfirmed || t.isDispatched)
      );
      return {
        id: `p-imp-${Date.now()}-${idx}`,
        maLsx: `LSX${String(base + idx).padStart(3, '0')}`,
        tenChiTiet: s.ten,
        vatLieu: s.vl,
        day: s.d,
        rong: s.r,
        dai: s.l,
        soLuongYeuCau: s.qty,
        soPhoiTon: 0,
        soTamCanXa: s.qty,
        khoiLuongCuonYeuCau: calculateRequiredCoilKgByFormula(
          s.qty,
          s.d,
          s.r,
          s.l,
          getDensityKgM3(state.materials, s.vl),
          loss
        ),
        khoiLuongCuonXacNhan: 0,
        coilAllocations: [],
        ngayYeuCau: s.date,
        nguonKeHoach: 'Import Excel',
        maNhom: '',
        ngayDuKienCuonVe: '',
        trangThaiXacNhanCuon: 'Chờ xác nhận',
        trangThaiPhanBo: 'Chưa xác nhận',
        trangThai: 'Chờ xác nhận',
        isPhatSinh: isConf ? true : undefined,
        trangThaiPhatSinh: isConf ? 'Chờ xử lý' : undefined,
      };
    });

    setState((prev) => {
      const nextPlans = [...prev.plans, ...imported];
      if (confirmedDateFound) {
        return { ...prev, plans: nextPlans };
      }
      const synced = runAutoPipeline(prev, nextPlans);
      return { ...prev, ...synced };
    });

    showToast(
      confirmedDateFound
        ? `Đã Import ${imported.length} LSX thuộc ngày ${confirmedDateFound} đã xác nhận phân bổ.`
        : `Đã Import Excel ${imported.length} LSX — tự động gom nhóm quy cách, phân bổ dự kiến lên chuyền và đồng bộ kho.`,
      confirmedDateFound ? 'info' : 'success'
    );
    return {
      ok: true,
      createdPlans: imported,
      confirmedDate: confirmedDateFound,
    };
  }, [
    state.plans.length,
    state.materials,
    state.ganttTasks,
    state.machiningParams.tyLeHaoHut,
    showToast,
  ]);

  // ==================== EMERGENT PLAN EVALUATION & MERGE ====================
  const evaluateEmergentMerge = useCallback(
    (planIds: string[]): EmergentMergeEvaluation => {
      const targetPlans = state.plans.filter((p) => planIds.includes(p.id));
      if (targetPlans.length === 0) {
        return {
          eligible: false,
          failure: {
            reasonCode: 'invalid_plan',
            title: 'Không tìm thấy kế hoạch phát sinh',
            message: 'Danh sách kế hoạch phát sinh không hợp lệ hoặc đã bị xóa.',
            requiredKg: 0,
            availableKg: 0,
            shortageKg: 0,
            plans: [],
          },
        };
      }

      const first = targetPlans[0];
      const sameSpec = targetPlans.every(
        (p) =>
          p.vatLieu.toUpperCase() === first.vatLieu.toUpperCase() &&
          Math.abs(p.day - first.day) < 0.01 &&
          p.rong === first.rong &&
          p.dai === first.dai
      );
      const totalEmergentSheets = targetPlans.reduce(
        (s, p) => s + p.soLuongYeuCau,
        0
      );
      const totalEmergentKg = targetPlans.reduce((s, p) => {
        const d = getDensityKgM3(state.materials, p.vatLieu);
        return (
          s +
          calculateRequiredCoilKgByFormula(
            p.soLuongYeuCau,
            p.day,
            p.rong,
            p.dai,
            d,
            state.machiningParams.tyLeHaoHut
          )
        );
      }, 0);

      if (!sameSpec) {
        return {
          eligible: false,
          failure: {
            reasonCode: 'spec_mismatch',
            title: 'Các kế hoạch phát sinh không cùng quy cách',
            message:
              'Các kế hoạch phát sinh khác vật liệu hoặc kích thước phôi nên không thể gộp chung vào một đợt xả đang chạy.',
            requiredKg: totalEmergentKg,
            availableKg: 0,
            shortageKg: totalEmergentKg,
            plans: targetPlans,
          },
        };
      }

      const runningTasks = state.machiningTasks.filter(
        (t) => t.trangThai === 'Đang gia công'
      );
      if (runningTasks.length === 0) {
        return {
          eligible: false,
          failure: {
            reasonCode: 'no_running_task',
            title: 'Không có nhiệm vụ đang gia công',
            message:
              'Hiện không có chuyền nào đang chạy lệnh phù hợp để gộp kế hoạch phát sinh.',
            requiredKg: totalEmergentKg,
            availableKg: 0,
            shortageKg: totalEmergentKg,
            plans: targetPlans,
          },
        };
      }

      const parseTaskSpec = (task: MachiningTaskItem) => {
        const plan = state.plans.find((p) => p.id === task.planId);
        if (plan) {
          return {
            vl: plan.vatLieu.toUpperCase(),
            day: plan.day,
            rong: plan.rong,
            dai: plan.dai,
          };
        }
        return null;
      };

      const matchingSpecTasks = runningTasks.filter((t) => {
        const sp = parseTaskSpec(t);
        if (!sp) return false;
        return (
          sp.vl === first.vatLieu.toUpperCase() &&
          Math.abs(sp.day - first.day) < 0.01 &&
          sp.rong === first.rong &&
          sp.dai === first.dai
        );
      });

      if (matchingSpecTasks.length === 0) {
        return {
          eligible: false,
          failure: {
            reasonCode: 'spec_mismatch',
            title: 'Không có cuộn đang chạy đúng quy cách',
            message: `Không có cuộn đang gia công phù hợp với quy cách ${first.vatLieu} ${formatSheetSpec(
              first.day,
              first.rong,
              first.dai
            )} mm.`,
            requiredKg: totalEmergentKg,
            availableKg: 0,
            shortageKg: totalEmergentKg,
            plans: targetPlans,
          },
        };
      }

      const shiftWindow = parseShiftWindow(state.shifts);
      let bestFailure: EmergentMergeFailure | null = null;
      const eligibleCandidates: EmergentMergeCandidate[] = [];

      for (const task of matchingSpecTasks) {
        const gantt = state.ganttTasks.find(
          (g) => g.taskCode === task.maNhiemVu
        );
        const machine = state.machines.find((m) => m.maMay === task.machineId);
        const issuedSet = new Set(
          state.blankIssues
            .filter((b) => b.maNhom === task.maNhom)
            .map((b) => b.maCuon)
        );
        const issuedCoil = task.coilIds
          .filter((cid) => issuedSet.has(cid))
          .map((cid) => state.coils.find((c) => c.maCuon === cid))
          .find((c) => c && c.trangThai !== 'Hết cuộn' && c.khoiLuongConLai > 0);

        if (!issuedCoil) {
          bestFailure = bestFailure ?? {
            reasonCode: 'coil_unavailable',
            title: 'Cuộn không khả dụng',
            message: `Nhiệm vụ ${task.maNhiemVu} tại ${task.tenMay} không có cuộn đã cấp còn khả dụng để gộp thêm.`,
            tenMay: task.tenMay,
            requiredKg: totalEmergentKg,
            availableKg: 0,
            shortageKg: totalEmergentKg,
            plans: targetPlans,
          };
          continue;
        }

        // Kiểm tra dữ liệu tiến độ đã được cập nhật hay chưa
        const hasReliableProgress =
          task.soLuongDaXa > 0 ||
          task.progressHistory.length > 0 ||
          (task.khoiLuongDaSuDungThucTe ?? 0) > 0;
        if (!hasReliableProgress) {
          bestFailure = bestFailure ?? {
            reasonCode: 'progress_missing',
            title: 'Cần cập nhật tiến độ hiện tại',
            message: `Cuộn ${issuedCoil.maCuon} tại ${task.tenMay} (${task.maNhiemVu}) chưa có dữ liệu tiến độ. Vui lòng cập nhật tiến độ gia công trước khi kiểm tra gộp.`,
            coilCode: issuedCoil.maCuon,
            tenMay: task.tenMay,
            requiredKg: totalEmergentKg,
            availableKg: 0,
            shortageKg: totalEmergentKg,
            plans: targetPlans,
          };
          continue;
        }

        const density = getDensityKgM3(state.materials, first.vatLieu);
        const remainingOldSheets = Math.max(
          0,
          task.soLuongCanXa - task.soLuongDaXa
        );
        const unSlitPlannedKg =
          typeof task.khoiLuongDuKienChuaXa === 'number'
            ? task.khoiLuongDuKienChuaXa
            : calculateRequiredCoilKgByFormula(
                remainingOldSheets,
                first.day,
                first.rong,
                first.dai,
                density,
                state.machiningParams.tyLeHaoHut
              );

        // Không tính trùng khối lượng đang giữ chỗ cho nhiệm vụ khác
        const currentGroup = state.specGroups.find(
          (g) => g.maNhom === task.maNhom
        );
        const currentGroupReserveOnCoil =
          currentGroup?.coilAllocations.find(
            (a) => a.maCuon === issuedCoil.maCuon
          )?.khoiLuongXacNhan ?? 0;
        const reservedByOtherKg = Math.max(
          0,
          issuedCoil.khoiLuongDaGiu - currentGroupReserveOnCoil
        );

        const availableExtraKg = Math.max(
          0,
          issuedCoil.khoiLuongConLai - unSlitPlannedKg - reservedByOtherKg
        );
        const usedWeightKg =
          typeof task.khoiLuongDaSuDungThucTe === 'number'
            ? task.khoiLuongDaSuDungThucTe
            : Math.max(0, issuedCoil.khoiLuongBanDau - issuedCoil.khoiLuongConLai);

        if (availableExtraKg < totalEmergentKg) {
          const shortageKg = Math.max(0, totalEmergentKg - availableExtraKg);
          if (!bestFailure || bestFailure.reasonCode !== 'insufficient_weight') {
            bestFailure = {
              reasonCode: 'insufficient_weight',
              title: 'Không đủ khối lượng cuộn khả dụng',
              message: `Cuộn ${issuedCoil.maCuon} đang gia công tại ${task.tenMay} không đủ khối lượng khả dụng để đáp ứng kế hoạch phát sinh.`,
              coilCode: issuedCoil.maCuon,
              tenMay: task.tenMay,
              requiredKg: totalEmergentKg,
              availableKg: availableExtraKg,
              shortageKg,
              plans: targetPlans,
            };
          }
          continue;
        }

        // Kiểm tra năng lực máy & khung giờ còn trống sau task đang chạy
        const rate = Math.max(20, machine?.nangLucMay ?? 200);
        const addedHours = Number(
          Math.max(0.25, Math.ceil((totalEmergentSheets / rate) * 4) / 4).toFixed(2)
        );
        const oldEndHour = gantt?.endHour ?? 8.5;
        const startHour = gantt?.startHour ?? 7;
        const newEndHour = Number((oldEndHour + addedHours).toFixed(2));
        const taskDate = gantt?.date ?? first.ngayYeuCau;

        const hitsBreak =
          state.machiningParams.chanChenGioNghi &&
          oldEndHour < shiftWindow.breakEnd &&
          newEndHour > shiftWindow.breakStart;
        const exceedsShift = newEndHour > shiftWindow.endHour;
        const nextTaskConflict = state.ganttTasks.find(
          (gt) =>
            gt.taskCode !== task.maNhiemVu &&
            gt.machineId === task.machineId &&
            gt.date === taskDate &&
            gt.startHour >= oldEndHour - 0.01 &&
            gt.startHour < newEndHour - 0.01
        );

        if (hitsBreak || exceedsShift || nextTaskConflict) {
          const reasonMsg = nextTaskConflict
            ? `Chuyền ${task.tenMay} không đủ thời gian trống trước lệnh đã xác nhận ${nextTaskConflict.maLsx} (${formatHourFloat(
                nextTaskConflict.startHour
              )}).`
            : hitsBreak
            ? `Thời gian gia công tăng thêm chạm khung giờ nghỉ trưa (${formatHourFloat(
                shiftWindow.breakStart
              )}–${formatHourFloat(shiftWindow.breakEnd)}).`
            : `Thời gian gia công tăng thêm vượt quá giờ kết thúc ca (${formatHourFloat(
                shiftWindow.endHour
              )}).`;
          bestFailure = {
            reasonCode: 'insufficient_time',
            title: 'Không đủ thời gian trên chuyền',
            message: reasonMsg,
            coilCode: issuedCoil.maCuon,
            tenMay: task.tenMay,
            requiredKg: totalEmergentKg,
            availableKg: availableExtraKg,
            shortageKg: 0,
            plans: targetPlans,
          };
          continue;
        }

        const oldRemainingHours = Number(
          Math.max(0.25, Math.ceil((remainingOldSheets / rate) * 4) / 4).toFixed(2)
        );
        const newRemainingHours = Number(
          (oldRemainingHours + addedHours).toFixed(2)
        );
        const oldExpectedLeftoverKg = Math.max(
          0,
          issuedCoil.khoiLuongConLai - unSlitPlannedKg
        );
        const newPlannedUseKg = unSlitPlannedKg + totalEmergentKg;
        const newExpectedLeftoverKg = Math.max(
          0,
          issuedCoil.khoiLuongConLai - newPlannedUseKg
        );

        eligibleCandidates.push({
          targetTaskCode: task.maNhiemVu,
          targetPlanId: task.planId,
          targetMaLsx: task.maLsx,
          machineId: task.machineId,
          tenMay: task.tenMay,
          coilCode: issuedCoil.maCuon,
          vatLieu: first.vatLieu,
          quyCach: formatSheetSpec(first.day, first.rong, first.dai),
          date: taskDate,
          startHour,
          oldEndHour,
          newEndHour,
          addedHours,
          oldTotalSheets: task.soLuongCanXa,
          doneSheets: task.soLuongDaXa,
          oldRemainingSheets: remainingOldSheets,
          emergentSheets: totalEmergentSheets,
          newTotalSheets: task.soLuongCanXa + totalEmergentSheets,
          newRemainingSheets: remainingOldSheets + totalEmergentSheets,
          coilInitialKg: issuedCoil.khoiLuongBanDau,
          usedWeightKg,
          coilRemainingKg: issuedCoil.khoiLuongConLai,
          unSlitPlannedKg,
          reservedByOtherKg,
          availableExtraKg,
          emergentWeightKg: totalEmergentKg,
          newPlannedUseKg,
          oldExpectedLeftoverKg,
          newExpectedLeftoverKg,
          oldRemainingHours,
          newRemainingHours,
          plans: targetPlans,
        });
      }

      if (eligibleCandidates.length > 0) {
        // Ưu tiên cuộn còn dư khả dụng hợp lý nhất (chọn tự động, không bắt người dùng chọn)
        eligibleCandidates.sort(
          (a, b) => a.availableExtraKg - b.availableExtraKg
        );
        return { eligible: true, candidate: eligibleCandidates[0] };
      }

      return {
        eligible: false,
        failure: bestFailure ?? {
          reasonCode: 'no_running_task',
          title: 'Không đủ điều kiện gộp kế hoạch',
          message: 'Không tìm thấy chuyền và cuộn đang chạy đủ điều kiện để gộp.',
          requiredKg: totalEmergentKg,
          availableKg: 0,
          shortageKg: totalEmergentKg,
          plans: targetPlans,
        },
      };
    },
    [
      state.plans,
      state.materials,
      state.machiningParams,
      state.machiningTasks,
      state.ganttTasks,
      state.machines,
      state.blankIssues,
      state.coils,
      state.shifts,
      state.specGroups,
    ]
  );

  const deferEmergentPlans = useCallback(
    (planIds: string[], reason?: string, isIneligible = false) => {
      const targetPlans = state.plans.filter((p) => planIds.includes(p.id));
      if (targetPlans.length === 0) return;

      const totalSheets = targetPlans.reduce((s, p) => s + p.soLuongYeuCau, 0);
      const totalKg = targetPlans.reduce((s, p) => s + p.khoiLuongCuonYeuCau, 0);
      const entry: AdjustmentHistoryItem = {
        id: `adj-${Date.now()}`,
        thoiGianDieuChinh: getCurrentDateTimeVi(),
        nguoiThucHien: 'Quản lý sản xuất',
        maGiaoViec: '—',
        maLsxBoSung: targetPlans.map((p) => p.maLsx),
        soLuongBoSung: totalSheets,
        khoiLuongBoSung: totalKg,
        thoiGianGiaCongTangThem: 0,
        ketQuaXuLy: isIneligible ? 'Không đủ điều kiện' : 'Đưa vào đợt xả sau',
        lyDoKhongGop:
          reason ||
          (isIneligible
            ? 'Không đủ điều kiện gộp vào đợt xả hiện tại.'
            : 'Người dùng chọn đưa vào đợt xả sau.'),
      };

      setState((prev) => ({
        ...prev,
        plans: prev.plans.map((p) =>
          planIds.includes(p.id)
            ? {
                ...p,
                isPhatSinh: true,
                trangThaiPhatSinh: 'Chờ xử lý' as const,
                trangThai: 'Chờ xác nhận' as const,
              }
            : p
        ),
        adjustmentHistory: [entry, ...prev.adjustmentHistory],
      }));

      showToast(
        `Đã chuyển ${targetPlans
          .map((p) => p.maLsx)
          .join(', ')} vào trạng thái Chờ xử lý cho đợt xả tiếp theo.`,
        'info'
      );
    },
    [state.plans, showToast]
  );

  const confirmMergeEmergentPlans = useCallback(
    (planIds: string[], targetTaskCode: string): boolean => {
      // Kiểm tra chống gộp trùng hoặc kế hoạch đã bị thay đổi trước khi ghi nhận
      const pendingPlans = state.plans.filter(
        (p) => planIds.includes(p.id) && p.trangThaiPhatSinh !== 'Đã gộp'
      );
      if (pendingPlans.length === 0) {
        showToast(
          'Kế hoạch phát sinh đã được gộp trước đó, không thể gộp trùng.',
          'warning'
        );
        return false;
      }

      const evalResult = evaluateEmergentMerge(pendingPlans.map((p) => p.id));
      if (
        !evalResult.eligible ||
        evalResult.candidate.targetTaskCode !== targetTaskCode
      ) {
        showToast(
          evalResult.eligible
            ? 'Điều kiện chuyền đang chạy đã thay đổi, vui lòng kiểm tra lại trước khi gộp.'
            : evalResult.failure.message,
          'warning'
        );
        return false;
      }

      const c = evalResult.candidate;
      const mergedCodes = c.plans.map((p) => p.maLsx);
      const mergedIds = c.plans.map((p) => p.id);
      const timeNow = getCurrentDateTimeVi();

      const historyEntry: AdjustmentHistoryItem = {
        id: `adj-${Date.now()}`,
        thoiGianDieuChinh: timeNow,
        nguoiThucHien: 'Quản lý sản xuất',
        maGiaoViec: c.targetTaskCode,
        maLsxBoSung: mergedCodes,
        soLuongBoSung: c.emergentSheets,
        khoiLuongBoSung: c.emergentWeightKg,
        thoiGianGiaCongTangThem: c.addedHours,
        ketQuaXuLy: 'Đã gộp',
      };

      setState((prev) => {
        const task = prev.machiningTasks.find(
          (mt) => mt.maNhiemVu === c.targetTaskCode
        );
        if (!task || task.trangThai !== 'Đang gia công') return prev;

        // 1. Chỉ tăng khoiLuongDaGiu trên cuộn (KHÔNG cấp lại cuộn, KHÔNG trừ tiêu hao thực tế)
        const updatedCoils = prev.coils.map((coil) =>
          coil.maCuon === c.coilCode
            ? {
                ...coil,
                khoiLuongDaGiu: coil.khoiLuongDaGiu + c.emergentWeightKg,
              }
            : coil
        );

        // 2. Cập nhật specGroup của nhiệm vụ đang chạy (giữ nguyên nhóm cô lập)
        const updatedGroups = prev.specGroups.map((g) => {
          if (g.maNhom !== task.maNhom) return g;
          const nextAllocs = g.coilAllocations.map((a) =>
            a.maCuon === c.coilCode
              ? {
                  ...a,
                  khoiLuongXacNhan: a.khoiLuongXacNhan + c.emergentWeightKg,
                }
              : a
          );
          return {
            ...g,
            planIds: Array.from(new Set([...g.planIds, ...mergedIds])),
            tongSoTamYeuCau: g.tongSoTamYeuCau + c.emergentSheets,
            soTamCanXa: g.soTamCanXa + c.emergentSheets,
            khoiLuongCuonYeuCau: g.khoiLuongCuonYeuCau + c.emergentWeightKg,
            khoiLuongCuonXacNhan: g.khoiLuongCuonXacNhan + c.emergentWeightKg,
            coilAllocations: nextAllocs,
          };
        });

        // 3. Cập nhật nhiệm vụ gia công (giữ nguyên mã giao việc, tiến độ đã xả, giờ bắt đầu thực tế)
        const updatedMachining = prev.machiningTasks.map((mt) => {
          if (mt.maNhiemVu !== c.targetTaskCode) return mt;
          const prevBaseList =
            mt.mergedLsxList && mt.mergedLsxList.length > 0
              ? mt.mergedLsxList
              : [
                  {
                    planId: mt.planId,
                    maLsx: mt.maLsx,
                    vatLieu: mt.vatLieu,
                    quyCach: mt.quyCach,
                    soLuong: mt.soLuongBanDau ?? mt.soLuongCanXa,
                    khoiLuongKg:
                      (mt.khoiLuongDaSuDungThucTe ?? 0) +
                      (mt.khoiLuongDuKienChuaXa ?? 0),
                    nguon: 'Ban đầu' as const,
                  },
                ];
          const extraEntries = c.plans.map((p) => {
            const d = getDensityKgM3(prev.materials, p.vatLieu);
            return {
              planId: p.id,
              maLsx: p.maLsx,
              vatLieu: p.vatLieu,
              quyCach: formatSheetSpec(p.day, p.rong, p.dai),
              soLuong: p.soLuongYeuCau,
              khoiLuongKg: calculateRequiredCoilKgByFormula(
                p.soLuongYeuCau,
                p.day,
                p.rong,
                p.dai,
                d,
                prev.machiningParams.tyLeHaoHut
              ),
              nguon: 'Bổ sung' as const,
            };
          });
          const nextBoSung = (mt.soLuongBoSung ?? 0) + c.emergentSheets;
          return {
            ...mt,
            soLuongBanDau: mt.soLuongBanDau ?? mt.soLuongCanXa,
            soLuongBoSung: nextBoSung,
            soLuongCanXa: mt.soLuongCanXa + c.emergentSheets,
            khoiLuongDuKienChuaXa:
              (mt.khoiLuongDuKienChuaXa ?? c.unSlitPlannedKg) +
              c.emergentWeightKg,
            thoiGianGiaoViec: `${c.date} · ${formatHourFloat(
              c.startHour
            )}–${formatHourFloat(c.newEndHour)}`,
            mergedPlanIds: Array.from(
              new Set([...(mt.mergedPlanIds ?? []), ...mergedIds])
            ),
            mergedLsxList: [...prevBaseList, ...extraEntries],
            coCanhBaoBoSung: true,
            boSungThongBaoText: `Kế hoạch gia công vừa được bổ sung ${formatNumber(
              nextBoSung
            )} tấm. Vui lòng kiểm tra lại chi tiết xả tấm.`,
          };
        });

        // 4. Kéo dài Gantt task (giữ nguyên startHour, đánh dấu phần tăng thêm màu cam nhạt)
        const updatedGantt = prev.ganttTasks.map((gt) => {
          if (gt.taskCode !== c.targetTaskCode) return gt;
          return {
            ...gt,
            originalEndHour: gt.originalEndHour ?? gt.endHour,
            endHour: c.newEndHour,
            addedHours: Number(((gt.addedHours ?? 0) + c.addedHours).toFixed(2)),
            originalQty: gt.originalQty ?? gt.qty,
            addedQty: (gt.addedQty ?? 0) + c.emergentSheets,
            qty: gt.qty + c.emergentSheets,
            mergedLsxCodes: Array.from(
              new Set([...(gt.mergedLsxCodes ?? []), ...mergedCodes])
            ),
          };
        });

        // 5. Cập nhật trạng thái kế hoạch phát sinh
        const updatedPlans = prev.plans.map((p) =>
          mergedIds.includes(p.id)
            ? {
                ...p,
                maNhom: task.maNhom,
                isPhatSinh: true,
                trangThaiPhatSinh: 'Đã gộp' as const,
                linkedTaskCode: c.targetTaskCode,
                trangThaiXacNhanCuon: 'Đủ cuộn' as const,
                trangThaiPhanBo: 'Đã giao việc' as const,
                trangThai: 'Đang gia công' as const,
                khoiLuongCuonXacNhan: p.khoiLuongCuonYeuCau,
                coilAllocations: [
                  { maCuon: c.coilCode, khoiLuongXacNhan: p.khoiLuongCuonYeuCau },
                ],
                keepSeparateGroup: true,
              }
            : p
        );

        return {
          ...prev,
          coils: updatedCoils,
          specGroups: updatedGroups,
          machiningTasks: updatedMachining,
          ganttTasks: updatedGantt,
          plans: updatedPlans,
          adjustmentHistory: [historyEntry, ...prev.adjustmentHistory],
        };
      });

      showToast(
        'Gộp kế hoạch thành công. Sơ đồ xả tấm và nhiệm vụ gia công đã được cập nhật.'
      );
      return true;
    },
    [state.plans, evaluateEmergentMerge, showToast]
  );

  // ==================== WAREHOUSE - GROUP COIL CONFIRMATION ====================
  const confirmCoilGroup = useCallback(
    (input: ConfirmCoilGroupInput): boolean => {
      const group = state.specGroups.find((g) => g.maNhom === input.maNhom);
      if (!group) return false;

      if (
        !Number.isInteger(input.soPhoiTon) ||
        input.soPhoiTon < 0 ||
        input.soPhoiTon > group.tongSoTamYeuCau
      ) {
        showToast(
          `Số phôi tồn phải là số nguyên từ 0 đến ${formatNumber(
            group.tongSoTamYeuCau
          )} tấm.`,
          'warning'
        );
        return false;
      }

      const soTamCanXa = Math.max(0, group.tongSoTamYeuCau - input.soPhoiTon);
      const density = getDensityKgM3(state.materials, group.vatLieu);
      const requiredKg = calculateRequiredCoilKgByFormula(
        soTamCanXa,
        group.day,
        group.rong,
        group.dai,
        density,
        state.machiningParams.tyLeHaoHut
      );

      const oldMap = new Map<string, number>();
      group.coilAllocations.forEach((a) =>
        oldMap.set(a.maCuon, a.khoiLuongXacNhan)
      );
      const hasConfirmedSchedule = state.ganttTasks.some(
        (t) => t.maNhom === group.maNhom && t.isConfirmed
      );

      // Trường hợp phôi tồn đáp ứng 100% -> Không cần xả tấm, giải phóng giữ chỗ cũ nếu có
      if (soTamCanXa === 0) {
        setState((prev) => {
          const updatedCoils = prev.coils.map((c) => {
            const oldRes = oldMap.get(c.maCuon) ?? 0;
            if (oldRes <= 0) return c;
            return {
              ...c,
              khoiLuongDaGiu: Math.max(0, c.khoiLuongDaGiu - oldRes),
            };
          });
          const updatedGroups = prev.specGroups.map((g) =>
            g.maNhom === input.maNhom
              ? {
                  ...g,
                  soPhoiTon: input.soPhoiTon,
                  soTamCanXa: 0,
                  khoiLuongCuonYeuCau: 0,
                  khoiLuongCuonXacNhan: 0,
                  coilAllocations: [],
                  trangThaiXacNhanCuon: 'Không cần xả' as const,
                  ngayDuKienCuonVe: '',
                  ghiChuKho:
                    input.ghiChuKho?.trim() ||
                    'Phôi tồn đáp ứng đủ 100% nhu cầu — Không cần xả tấm.',
                }
              : g
          );
          const updatedGantt = prev.ganttTasks.map((t) =>
            t.maNhom === input.maNhom && t.isConfirmed
              ? {
                  ...t,
                  waitReason:
                    'Phôi tồn đáp ứng đủ 100% — Không cần xả tấm (giữ nguyên lịch đã xác nhận, chờ kế hoạch kiểm tra).',
                }
              : t
          );
          const synced = runAutoPipeline(
            { ...prev, ganttTasks: updatedGantt },
            prev.plans,
            updatedGroups
          );
          return { ...prev, coils: updatedCoils, ...synced };
        });

        showToast(
          hasConfirmedSchedule
            ? `Nhóm ${group.maNhom}: Không cần xả tấm — giữ nguyên lịch đã xác nhận để kế hoạch kiểm tra.`
            : `Nhóm ${group.maNhom}: Phôi tồn đáp ứng đủ ${formatNumber(
                group.tongSoTamYeuCau
              )} tấm — đã chuyển Không cần xả.`,
          hasConfirmedSchedule ? 'warning' : 'success'
        );
        return true;
      }

      // Hệ thống tự động xác định cuộn phù hợp & khối lượng dự kiến sử dụng
      const auto = computeAutoCoilAllocations(group, state.coils, requiredKg);

      // Trường hợp THIẾU CUỘN -> Chuyển Chờ cuộn, không tự động thay đổi lịch đã xác nhận
      if (!auto.isEnough) {
        const eta = (input.ngayDuKienCuonVe ?? group.ngayDuKienCuonVe ?? '').trim();
        if (eta && !parseViDateMs(eta)) {
          showToast(
            'Ngày dự kiến cuộn về chưa đúng định dạng dd/mm/yyyy.',
            'warning'
          );
          return false;
        }
        const warnText = eta
          ? `Thiếu ${formatNumber(auto.shortageKg)} kg — Chờ cuộn về dự kiến ${eta} (ảnh hưởng lịch đã xác nhận).`
          : `Thiếu ${formatNumber(auto.shortageKg)} kg — Chờ cuộn (chưa có ngày dự kiến về, ảnh hưởng lịch đã xác nhận).`;

        setState((prev) => {
          const updatedCoils = prev.coils.map((c) => {
            const oldRes = oldMap.get(c.maCuon) ?? 0;
            if (oldRes <= 0) return c;
            return {
              ...c,
              khoiLuongDaGiu: Math.max(0, c.khoiLuongDaGiu - oldRes),
            };
          });
          const updatedGroups = prev.specGroups.map((g) =>
            g.maNhom === input.maNhom
              ? {
                  ...g,
                  soPhoiTon: input.soPhoiTon,
                  soTamCanXa,
                  khoiLuongCuonYeuCau: requiredKg,
                  coilAllocations: [],
                  khoiLuongCuonXacNhan: 0,
                  trangThaiXacNhanCuon: 'Chờ cuộn' as const,
                  ngayDuKienCuonVe: eta,
                  ghiChuKho:
                    input.ghiChuKho?.trim() ||
                    `Thiếu ${formatNumber(auto.shortageKg)} kg cuộn khả dụng.`,
                }
              : g
          );
          const updatedGantt = prev.ganttTasks.map((t) =>
            t.maNhom === input.maNhom && t.isConfirmed
              ? {
                  ...t,
                  status:
                    t.status === 'running' || t.status === 'done'
                      ? t.status
                      : ('waiting' as const),
                  waitReason: warnText,
                }
              : t
          );
          const synced = runAutoPipeline(
            { ...prev, ganttTasks: updatedGantt },
            prev.plans,
            updatedGroups
          );
          return { ...prev, coils: updatedCoils, ...synced };
        });

        showToast(
          hasConfirmedSchedule
            ? `Nhóm ${group.maNhom}: Thiếu ${formatNumber(
                auto.shortageKg
              )} kg — đã chuyển Chờ cuộn. Cảnh báo kế hoạch kiểm tra lịch phân bổ đã xác nhận!`
            : `Nhóm ${group.maNhom}: Thiếu ${formatNumber(
                auto.shortageKg
              )} kg — đã chuyển Chờ cuộn.`,
          'warning'
        );
        return true;
      }

      // Trường hợp ĐỦ CUỘN -> Tự động giữ chỗ khối lượng cuộn và chuyển sang Quản lý cấp phôi (đồng bộ Quản lý gia công)
      const cleanAllocations = auto.allocations;
      const totalConfirmed = auto.totalPlannedUseKg;
      const newMap = new Map<string, number>();
      cleanAllocations.forEach((a) =>
        newMap.set(a.maCuon, a.khoiLuongXacNhan)
      );

      setState((prev) => {
        const updatedCoils = prev.coils.map((c) => {
          const oldRes = oldMap.get(c.maCuon) ?? 0;
          const newRes = newMap.get(c.maCuon) ?? 0;
          if (oldRes === newRes) return c;
          return {
            ...c,
            khoiLuongDaGiu: Math.max(0, c.khoiLuongDaGiu - oldRes + newRes),
          };
        });

        const updatedGroups = prev.specGroups.map((g) =>
          g.maNhom === input.maNhom
            ? {
                ...g,
                soPhoiTon: input.soPhoiTon,
                soTamCanXa,
                khoiLuongCuonYeuCau: requiredKg,
                coilAllocations: cleanAllocations,
                khoiLuongCuonXacNhan: totalConfirmed,
                trangThaiXacNhanCuon: 'Đủ cuộn' as const,
                ngayDuKienCuonVe: '',
                ghiChuKho: input.ghiChuKho?.trim() || undefined,
              }
            : g
        );

        // Gỡ cảnh báo chờ cuộn trên các task đã xác nhận của nhóm
        const updatedGantt = prev.ganttTasks.map((t) =>
          t.maNhom === input.maNhom && t.isConfirmed
            ? {
                ...t,
                status:
                  t.status === 'waiting' ? ('confirmed' as const) : t.status,
                waitReason: undefined,
              }
            : t
        );

        const synced = runAutoPipeline(
          { ...prev, ganttTasks: updatedGantt },
          prev.plans,
          updatedGroups
        );

        // Đồng bộ các LSX đã xác nhận phân bổ & đủ cuộn sang Quản lý gia công
        const confirmedGroupTasks = synced.ganttTasks.filter(
          (gt) =>
            gt.maNhom === input.maNhom &&
            gt.isConfirmed &&
            gt.status !== 'done'
        );
        const newMachining = confirmedGroupTasks
          .filter(
            (gt) =>
              !prev.machiningTasks.some((mt) => mt.maNhiemVu === gt.taskCode)
          )
          .map((gt) => {
            const plan = synced.plans.find((p) => p.id === gt.planId);
            const machine = prev.machines.find((m) => m.maMay === gt.machineId);
            const assignedCoilIds =
              plan && plan.coilAllocations.length > 0
                ? plan.coilAllocations.map((a) => a.maCuon)
                : cleanAllocations.map((a) => a.maCuon);
            return {
              maNhiemVu: gt.taskCode,
              planId: gt.planId,
              maLsx: gt.maLsx,
              maNhom: gt.maNhom,
              machineId: gt.machineId,
              tenMay: machine?.tenMay ?? gt.machineId,
              vatLieu: plan?.vatLieu ?? group.vatLieu,
              quyCach: plan
                ? formatSheetSpec(plan.day, plan.rong, plan.dai)
                : formatSheetSpec(group.day, group.rong, group.dai),
              soLuongCanXa: gt.qty,
              soLuongDaXa: 0,
              coilIds: assignedCoilIds,
              thoiGianGiaoViec: `${gt.date} · ${formatHourFloat(
                gt.startHour
              )}–${formatHourFloat(gt.endHour)}`,
              trangThai: 'Chờ thực hiện' as const,
              issuedCoilIds: [],
              soCuonYeuCau: assignedCoilIds.length,
              soCuonDaCap: 0,
              trangThaiCapPhoi: 'Chờ cấp' as const,
              progressHistory: [],
            };
          });

        const updatedGanttFinal = synced.ganttTasks.map((gt) =>
          gt.maNhom === input.maNhom && gt.isConfirmed
            ? { ...gt, isDispatched: true }
            : gt
        );

        return {
          ...prev,
          coils: updatedCoils,
          plans: synced.plans,
          specGroups: synced.specGroups,
          ganttTasks: updatedGanttFinal,
          machiningTasks:
            newMachining.length > 0
              ? [...newMachining, ...prev.machiningTasks]
              : prev.machiningTasks,
        };
      });

      showToast(
        `Nhóm ${group.maNhom}: Đã tự động giữ chỗ ${formatNumber(
          totalConfirmed
        )} kg (${cleanAllocations.length} cuộn) và chuyển sang Quản lý cấp phôi.`
      );
      return true;
    },
    [
      state.specGroups,
      state.coils,
      state.ganttTasks,
      state.materials,
      state.machiningParams.tyLeHaoHut,
      showToast,
    ]
  );

  const updateGroupWaiting = useCallback(
    (input: UpdateGroupWaitingInput): boolean => {
      const group = state.specGroups.find((g) => g.maNhom === input.maNhom);
      if (!group) return false;
      const eta = input.ngayDuKienCuonVe.trim();
      if (eta && !parseViDateMs(eta)) {
        showToast(
          'Ngày dự kiến cuộn về chưa đúng định dạng dd/mm/yyyy.',
          'warning'
        );
        return false;
      }

      const nextStock =
        typeof input.soPhoiTon === 'number'
          ? Math.max(0, Math.min(group.tongSoTamYeuCau, Math.floor(input.soPhoiTon)))
          : group.soPhoiTon;
      const hasConfirmedSchedule = state.ganttTasks.some(
        (t) => t.maNhom === group.maNhom && t.isConfirmed
      );
      const warnText = eta
        ? `Chờ cuộn về dự kiến ${eta} (cảnh báo ảnh hưởng lịch đã xác nhận).`
        : 'Chờ cuộn (chưa có ngày dự kiến về — cảnh báo ảnh hưởng lịch đã xác nhận).';

      setState((prev) => {
        const oldMap = new Map<string, number>();
        group.coilAllocations.forEach((a) =>
          oldMap.set(a.maCuon, a.khoiLuongXacNhan)
        );
        const updatedCoils = prev.coils.map((c) => {
          const oldRes = oldMap.get(c.maCuon) ?? 0;
          if (oldRes <= 0) return c;
          return { ...c, khoiLuongDaGiu: Math.max(0, c.khoiLuongDaGiu - oldRes) };
        });

        const updatedGroups = prev.specGroups.map((g) =>
          g.maNhom === input.maNhom
            ? {
                ...g,
                soPhoiTon: nextStock,
                coilAllocations: [],
                khoiLuongCuonXacNhan: 0,
                trangThaiXacNhanCuon: 'Chờ cuộn' as const,
                ngayDuKienCuonVe: eta,
                ghiChuKho: input.ghiChuKho?.trim() || undefined,
              }
            : g
        );

        const updatedGantt = prev.ganttTasks.map((t) =>
          t.maNhom === input.maNhom && t.isConfirmed
            ? {
                ...t,
                status:
                  t.status === 'running' || t.status === 'done'
                    ? t.status
                    : ('waiting' as const),
                waitReason: warnText,
              }
            : t
        );

        const synced = runAutoPipeline(
          { ...prev, ganttTasks: updatedGantt },
          prev.plans,
          updatedGroups
        );
        return { ...prev, coils: updatedCoils, ...synced };
      });

      showToast(
        hasConfirmedSchedule
          ? eta
            ? `Nhóm ${group.maNhom}: Chờ cuộn (dự kiến về ${eta}) — cảnh báo kế hoạch ảnh hưởng lịch đã xác nhận (không tự động đổi lịch).`
            : `Nhóm ${group.maNhom}: Chờ cuộn — cảnh báo kế hoạch ảnh hưởng lịch đã xác nhận (không tự động đổi lịch).`
          : eta
          ? `Nhóm ${group.maNhom}: Chờ cuộn (dự kiến về ${eta}).`
          : `Nhóm ${group.maNhom}: Chờ cuộn (chưa có ngày dự kiến về).`,
        'warning'
      );
      return true;
    },
    [state.specGroups, state.ganttTasks, showToast]
  );

  // ==================== WAREHOUSE - COIL INVENTORY ====================
  const saveCoil = useCallback(
    (input: SaveCoilInput, isEdit: boolean): boolean => {
      const code = input.maCuon.trim().toUpperCase();
      if (
        !code ||
        input.day <= 0 ||
        input.rong <= 0 ||
        input.khoiLuongBanDau <= 0
      ) {
        showToast(
          'Vui lòng nhập đầy đủ mã cuộn, quy cách và khối lượng hợp lệ.',
          'warning'
        );
        return false;
      }
      if (!isEdit && state.coils.some((c) => c.maCuon === code)) {
        showToast(`Mã cuộn ${code} đã tồn tại.`, 'warning');
        return false;
      }

      setState((prev) => {
        if (isEdit) {
          return {
            ...prev,
            coils: prev.coils.map((c) => {
              if (c.maCuon !== code) return c;
              const remaining = Math.max(0, input.khoiLuongConLai);
              const status: CoilInventoryItem['trangThai'] =
                remaining <= 0
                  ? 'Hết cuộn'
                  : !input.ngayCuonVe
                  ? 'Chưa về'
                  : c.trangThai === 'Đang sử dụng'
                  ? 'Đang sử dụng'
                  : 'Khả dụng';
              return {
                ...c,
                vatLieu: input.vatLieu,
                day: input.day,
                rong: input.rong,
                khoiLuongBanDau: input.khoiLuongBanDau,
                khoiLuongConLai: remaining,
                viTriCuon: input.viTriCuon.trim() || c.viTriCuon || 'Khu A - Kệ 01',
                ngayCuonVe: input.ngayCuonVe,
                ngayDuKienCuonVe: input.ngayDuKienCuonVe,
                trangThai: status,
              };
            }),
          };
        }

        const newCoil: CoilInventoryItem = {
          maCuon: code,
          vatLieu: input.vatLieu,
          day: input.day,
          rong: input.rong,
          khoiLuongBanDau: input.khoiLuongBanDau,
          khoiLuongConLai: input.khoiLuongBanDau,
          khoiLuongDaGiu: 0,
          viTriCuon: input.viTriCuon.trim() || 'Khu A - Kệ 01',
          ngayCuonVe: input.ngayCuonVe,
          ngayDuKienCuonVe: input.ngayDuKienCuonVe,
          trangThai: input.ngayCuonVe ? 'Khả dụng' : 'Chưa về',
          usageHistory: [],
        };
        return { ...prev, coils: [newCoil, ...prev.coils] };
      });

      showToast(isEdit ? `Đã cập nhật cuộn ${code}.` : `Đã thêm cuộn ${code}.`);
      return true;
    },
    [state.coils, showToast]
  );

  const markCoilArrived = useCallback(
    (maCuon: string) => {
      const today = getTodayViDate();
      setState((prev) => ({
        ...prev,
        coils: prev.coils.map((c) =>
          c.maCuon === maCuon && c.trangThai === 'Chưa về'
            ? { ...c, ngayCuonVe: today, trangThai: 'Khả dụng' as const }
            : c
        ),
      }));
      showToast(
        `Cuộn ${maCuon} đã về kho (${today}) và sẵn sàng xác nhận cho nhóm quy cách.`
      );
    },
    [showToast]
  );

  // ==================== SCHEDULING & DAILY CONFIRMATION ====================
  const recalculateSchedule = useCallback(
    (baseDate = DEFAULT_SCHEDULE_BASE_DATE) => {
      setState((prev) => {
        const synced = runAutoPipeline(
          prev,
          prev.plans,
          prev.specGroups,
          prev.machines,
          prev.materials,
          prev.shifts,
          prev.machiningParams,
          baseDate
        );
        return { ...prev, ...synced };
      });
      showToast(
        'Đã tính lại lịch phân bổ dự kiến (giữ nguyên các lệnh đã xác nhận/giao việc).',
        'info'
      );
    },
    [showToast]
  );

  const moveGanttTask = useCallback(
    (taskId: string, newMachineId: string, newStartHour: number) => {
      const task = state.ganttTasks.find((t) => t.id === taskId);
      const plan = state.plans.find((p) => p.id === task?.planId);
      const machine = state.machines.find((m) => m.maMay === newMachineId);
      if (!task || !plan || !machine) return;

      if (
        task.isConfirmed ||
        task.isDispatched ||
        task.status === 'confirmed' ||
        task.status === 'running' ||
        task.status === 'done'
      ) {
        showToast(
          'Không thể kéo thả nhiệm vụ đã xác nhận phân bổ hoặc đang thực hiện.',
          'warning'
        );
        return;
      }

      const params = state.machiningParams;
      if (
        !isMachineCompatible(plan, machine, params.batBuocKhopQuyCach)
      ) {
        showToast(
          `${machine.tenMay} không đáp ứng quy cách ${formatSheetSpec(
            plan.day,
            plan.rong,
            plan.dai
          )} mm hoặc đang bảo trì.`,
          'warning'
        );
        return;
      }

      const window = parseShiftWindow(state.shifts);
      const duration = task.endHour - task.startHour;
      const newEndHour = newStartHour + duration;

      if (newStartHour < window.startHour || newEndHour > window.endHour) {
        showToast(
          `Khung giờ phải nằm trong ca làm việc ${formatHourFloat(
            window.startHour
          )}–${formatHourFloat(window.endHour)}.`,
          'warning'
        );
        return;
      }
      if (
        params.chanChenGioNghi &&
        newStartHour < window.breakEnd &&
        newEndHour > window.breakStart
      ) {
        showToast(
          `Không được chèn nhiệm vụ vào giờ nghỉ (${formatHourFloat(
            window.breakStart
          )}–${formatHourFloat(window.breakEnd)}).`,
          'warning'
        );
        return;
      }

      const overlap = state.ganttTasks.find(
        (t) =>
          t.id !== taskId &&
          t.machineId === newMachineId &&
          t.date === task.date &&
          newStartHour < t.endHour - 0.01 &&
          newEndHour > t.startHour + 0.01
      );
      if (overlap) {
        showToast(
          `${machine.tenMay} đã trùng lịch với ${overlap.maLsx} (${formatHourFloat(
            overlap.startHour
          )}–${formatHourFloat(overlap.endHour)}).`,
          'warning'
        );
        return;
      }

      const existingHours = state.ganttTasks
        .filter(
          (t) =>
            t.id !== taskId &&
            t.machineId === newMachineId &&
            t.date === task.date
        )
        .reduce((s, t) => s + (t.endHour - t.startHour), 0);
      const maxAllowed = (window.availableHours * params.heSoTaiToiDa) / 100;
      if (existingHours + duration > maxAllowed + 0.05) {
        showToast(
          `${machine.tenMay} vượt ngưỡng tải tối đa (${params.heSoTaiToiDa}%).`,
          'warning'
        );
        return;
      }

      setState((prev) => ({
        ...prev,
        ganttTasks: prev.ganttTasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                machineId: newMachineId,
                startHour: newStartHour,
                endHour: newEndHour,
              }
            : t
        ),
      }));
      showToast(
        `Đã điều chỉnh ${task.maLsx} sang ${machine.tenMay} (${formatHourFloat(
          newStartHour
        )}–${formatHourFloat(newEndHour)}).`,
        'info'
      );
    },
    [state.ganttTasks, state.plans, state.machines, state.shifts, state.machiningParams, showToast]
  );

  const confirmDailyAllocation = useCallback(
    (date: string): number => {
      const eligibleTasks = state.ganttTasks.filter((t) => {
        if (t.date !== date || t.isConfirmed || t.isDispatched) return false;
        const plan = state.plans.find((p) => p.id === t.planId);
        return (
          Boolean(plan) &&
          (plan?.soTamCanXa ?? 0) > 0 &&
          plan?.trangThaiXacNhanCuon !== 'Không cần xả'
        );
      });

      if (eligibleTasks.length === 0) {
        showToast(
          `Không có LSX chờ xác nhận phân bổ trong ngày ${date}.`,
          'info'
        );
        return 0;
      }

      setState((prev) => {
        const eligibleIds = new Set(eligibleTasks.map((t) => t.id));
        const eligiblePlanIds = new Set(eligibleTasks.map((t) => t.planId));

        // Chỉ những LSX đã đủ cuộn mới đẩy ngay sang Quản lý gia công;
        // LSX chưa xác nhận cuộn sẽ tự động chuyển sang Quản lý kho chờ kho xác nhận.
        const readyTasks = eligibleTasks.filter((gt) => {
          const plan = prev.plans.find((p) => p.id === gt.planId);
          return plan?.trangThaiXacNhanCuon === 'Đủ cuộn';
        });
        const readyIds = new Set(readyTasks.map((t) => t.id));

        const newMachining = readyTasks
          .filter(
            (gt) =>
              !prev.machiningTasks.some((mt) => mt.maNhiemVu === gt.taskCode)
          )
          .map((gt) => {
            const plan = prev.plans.find((p) => p.id === gt.planId);
            const machine = prev.machines.find((m) => m.maMay === gt.machineId);
            const assignedCoilIds =
              plan?.coilAllocations.map((a) => a.maCuon) ?? [];
            return {
              maNhiemVu: gt.taskCode,
              planId: gt.planId,
              maLsx: gt.maLsx,
              maNhom: gt.maNhom,
              machineId: gt.machineId,
              tenMay: machine?.tenMay ?? gt.machineId,
              vatLieu: plan?.vatLieu ?? 'SPCC',
              quyCach: plan
                ? formatSheetSpec(plan.day, plan.rong, plan.dai)
                : '—',
              soLuongCanXa: gt.qty,
              soLuongDaXa: 0,
              coilIds: assignedCoilIds,
              thoiGianGiaoViec: `${gt.date} · ${formatHourFloat(
                gt.startHour
              )}–${formatHourFloat(gt.endHour)}`,
              trangThai: 'Chờ thực hiện' as const,
              issuedCoilIds: [],
              soCuonYeuCau: assignedCoilIds.length,
              soCuonDaCap: 0,
              trangThaiCapPhoi: 'Chờ cấp' as const,
              progressHistory: [],
            };
          });

        return {
          ...prev,
          ganttTasks: prev.ganttTasks.map((t) => {
            if (!eligibleIds.has(t.id)) return t;
            const plan = prev.plans.find((p) => p.id === t.planId);
            const isCoilReady = readyIds.has(t.id);
            return {
              ...t,
              status:
                plan?.trangThaiXacNhanCuon === 'Chờ cuộn'
                  ? ('waiting' as const)
                  : ('confirmed' as const),
              isConfirmed: true,
              isDispatched: isCoilReady,
            };
          }),
          plans: prev.plans.map((p) => {
            if (!eligiblePlanIds.has(p.id)) return p;
            const isCoilReady = p.trangThaiXacNhanCuon === 'Đủ cuộn';
            const nextStatus =
              isCoilReady
                ? ('Đã giao việc' as const)
                : p.trangThaiXacNhanCuon === 'Chờ cuộn'
                ? ('Chờ cuộn' as const)
                : ('Đã phân bổ' as const);
            return {
              ...p,
              trangThaiPhanBo: isCoilReady
                ? ('Đã giao việc' as const)
                : ('Đã xác nhận' as const),
              trangThai: nextStatus,
            };
          }),
          machiningTasks:
            newMachining.length > 0
              ? [...newMachining, ...prev.machiningTasks]
              : prev.machiningTasks,
        };
      });

      showToast(
        `Đã xác nhận phân bổ ngày ${date} cho ${eligibleTasks.length} LSX — đã tự động chuyển sang Quản lý kho.`
      );
      return eligibleTasks.length;
    },
    [state.ganttTasks, state.plans, showToast]
  );

  // ==================== MACHINING ====================
  const startMachiningTask = useCallback(
    (maNhiemVu: string): boolean => {
      const task = state.machiningTasks.find((t) => t.maNhiemVu === maNhiemVu);
      if (!task) return false;
      if (task.trangThai !== 'Chờ thực hiện') {
        showToast('Nhiệm vụ không ở trạng thái Chờ thực hiện.', 'warning');
        return false;
      }
      const plan = state.plans.find((p) => p.id === task.planId);
      if (!plan || plan.trangThaiXacNhanCuon !== 'Đủ cuộn') {
        showToast(
          `Không thể bắt đầu ${maNhiemVu}: kế hoạch ${task.maLsx} chưa đủ cuộn.`,
          'warning'
        );
        return false;
      }
      const busyTask = state.machiningTasks.find(
        (t) =>
          t.maNhiemVu !== maNhiemVu &&
          t.machineId === task.machineId &&
          t.trangThai === 'Đang gia công'
      );
      if (busyTask) {
        showToast(
          `${task.tenMay} đang thực hiện nhiệm vụ ${busyTask.maNhiemVu}.`,
          'warning'
        );
        return false;
      }
      const issuedSet = new Set(
        state.blankIssues
          .filter((b) => b.maNhom === task.maNhom)
          .map((b) => b.maCuon)
      );
      const unissuedCoils = task.coilIds.filter((id) => !issuedSet.has(id));
      if (task.coilIds.length === 0 || unissuedCoils.length > 0) {
        showToast(
          `Không thể bắt đầu ${maNhiemVu}: chưa cấp cuộn ${unissuedCoils.join(
            ', '
          )} tại Quản lý cấp phôi.`,
          'warning'
        );
        return false;
      }
      const badCoil = task.coilIds.find((id) => {
        const c = state.coils.find((x) => x.maCuon === id);
        return !c || c.trangThai === 'Chưa về' || c.trangThai === 'Hết cuộn';
      });
      if (badCoil) {
        showToast(`Cuộn ${badCoil} chưa sẵn sàng hoặc đã hết cuộn.`, 'warning');
        return false;
      }

      const startTime = getCurrentTimeHHMM();
      setState((prev) => ({
        ...prev,
        machiningTasks: prev.machiningTasks.map((t) =>
          t.maNhiemVu === maNhiemVu
            ? {
                ...t,
                trangThai: 'Đang gia công' as const,
                batDauThucTe: t.batDauThucTe || startTime,
              }
            : t
        ),
        plans: prev.plans.map((p) =>
          p.id === task.planId ? { ...p, trangThai: 'Đang gia công' as const } : p
        ),
        ganttTasks: prev.ganttTasks.map((gt) =>
          gt.taskCode === maNhiemVu ? { ...gt, status: 'running' as const } : gt
        ),
        coils: prev.coils.map((c) =>
          task.coilIds.includes(c.maCuon)
            ? { ...c, trangThai: 'Đang sử dụng' as const }
            : c
        ),
      }));

      showToast(`Đã bắt đầu gia công ${maNhiemVu} lúc ${startTime}.`);
      return true;
    },
    [state.machiningTasks, state.plans, state.coils, state.blankIssues, showToast]
  );

  const updateMachiningProgress = useCallback(
    (
      maNhiemVuOrInput: string | UpdateProgressInput,
      soTamPhatSinh?: number,
      ghiChu?: string
    ): boolean => {
      const isObj = typeof maNhiemVuOrInput === 'object';
      const maNhiemVu = isObj ? maNhiemVuOrInput.maNhiemVu : maNhiemVuOrInput;
      const note = isObj ? maNhiemVuOrInput.ghiChu : ghiChu ?? '';
      const task = state.machiningTasks.find((t) => t.maNhiemVu === maNhiemVu);
      if (!task || task.trangThai !== 'Đang gia công') {
        showToast('Chỉ cập nhật tiến độ cho nhiệm vụ đang gia công.', 'warning');
        return false;
      }

      const nextCumulative = isObj
        ? Math.round(maNhiemVuOrInput.soTamDaXaLuyKe)
        : task.soLuongDaXa + Math.round(soTamPhatSinh ?? 0);
      const delta = nextCumulative - task.soLuongDaXa;

      if (nextCumulative < task.soLuongDaXa) {
        showToast(
          `Số tấm đã xả lũy kế không được nhỏ hơn mức đã ghi nhận (${formatNumber(
            task.soLuongDaXa
          )} tấm).`,
          'warning'
        );
        return false;
      }
      if (!isObj && delta <= 0) {
        showToast('Số lượng tấm phát sinh phải lớn hơn 0.', 'warning');
        return false;
      }

      const actualUsedKg =
        isObj &&
        typeof maNhiemVuOrInput.khoiLuongDaSuDungThucTe === 'number' &&
        maNhiemVuOrInput.khoiLuongDaSuDungThucTe >= 0
          ? Math.round(maNhiemVuOrInput.khoiLuongDaSuDungThucTe)
          : undefined;

      const time = getCurrentTimeHHMM();
      setState((prev) => {
        const primaryCoilId = task.coilIds[0];
        const prevActualUsed = task.khoiLuongDaSuDungThucTe ?? 0;

        // Nếu người dùng nhập khối lượng thực tế đã sử dụng của cuộn đang chạy, cập nhật khoiLuongConLai của cuộn mà KHÔNG trừ trùng khi hoàn thành
        const updatedCoils =
          typeof actualUsedKg === 'number' && primaryCoilId
            ? prev.coils.map((c) => {
                if (c.maCuon !== primaryCoilId) return c;
                const nextRemaining = Math.max(0, c.khoiLuongBanDau - actualUsedKg);
                return { ...c, khoiLuongConLai: nextRemaining };
              })
            : prev.coils;

        return {
          ...prev,
          coils: updatedCoils,
          machiningTasks: prev.machiningTasks.map((t) => {
            if (t.maNhiemVu !== maNhiemVu) return t;
            const deltaLabel =
              delta > 0 ? `+${formatNumber(delta)} tấm` : 'Cập nhật khối lượng';
            const weightNote =
              typeof actualUsedKg === 'number' && actualUsedKg !== prevActualUsed
                ? ` · Đã dùng thực tế ${formatNumber(actualUsedKg)} kg`
                : '';
            return {
              ...t,
              soLuongDaXa: nextCumulative,
              khoiLuongDaSuDungThucTe:
                typeof actualUsedKg === 'number'
                  ? actualUsedKg
                  : t.khoiLuongDaSuDungThucTe,
              ghiChu: note.trim() ? note.trim() : t.ghiChu,
              progressHistory: [
                {
                  id: `ph-${Date.now()}`,
                  thoiGian: time,
                  soTamPhatSinh: Math.max(0, delta),
                  ghiChu:
                    `${note.trim() || deltaLabel}${weightNote}`.trim() ||
                    undefined,
                },
                ...t.progressHistory,
              ],
            };
          }),
        };
      });
      showToast(
        `Đã cập nhật tiến độ ${maNhiemVu} (${formatNumber(
          nextCumulative
        )}/${formatNumber(task.soLuongCanXa)} tấm).`
      );
      return true;
    },
    [state.machiningTasks, showToast]
  );

  const completeMachiningTask = useCallback(
    (input: CompleteTaskInput): boolean => {
      const task = state.machiningTasks.find(
        (t) => t.maNhiemVu === input.maNhiemVu
      );
      if (!task || task.trangThai !== 'Đang gia công') {
        showToast('Nhiệm vụ không hợp lệ để xác nhận hoàn thành.', 'warning');
        return false;
      }
      if (input.soLuongThucTe < 0) {
        showToast('Số lượng tấm thực tế không được âm.', 'warning');
        return false;
      }
      if (input.soLuongThucTe < task.soLuongCanXa && !input.ghiChu.trim()) {
        showToast(
          'Sản lượng chưa đạt kế hoạch, vui lòng nhập lý do trong phần Ghi chú.',
          'warning'
        );
        return false;
      }

      const totalLoss = input.coilActuals.reduce(
        (s, c) => s + Math.max(0, c.khoiLuongHaoHut),
        0
      );
      const today = getTodayViDate();

      setState((prev) => {
        const updatedCoils = prev.coils.map((c) => {
          const actual = input.coilActuals.find((a) => a.maCuon === c.maCuon);
          if (!actual) return c;
          const used = Math.max(0, actual.khoiLuongSuDung);
          const loss = Math.max(0, actual.khoiLuongHaoHut);
          const consumed = used + loss;
          const newRemaining = Math.max(0, c.khoiLuongConLai - consumed);
          const newReserved = Math.max(
            0,
            Math.min(newRemaining, c.khoiLuongDaGiu - actual.khoiLuongGiu)
          );
          const stillUsedByOther = prev.machiningTasks.some(
            (mt) =>
              mt.maNhiemVu !== task.maNhiemVu &&
              mt.trangThai === 'Đang gia công' &&
              mt.coilIds.includes(c.maCuon)
          );
          const newStatus: CoilInventoryItem['trangThai'] =
            newRemaining <= 0
              ? 'Hết cuộn'
              : stillUsedByOther
              ? 'Đang sử dụng'
              : 'Khả dụng';

          return {
            ...c,
            khoiLuongConLai: newRemaining,
            khoiLuongDaGiu: newReserved,
            trangThai: newStatus,
            usageHistory: [
              {
                id: `uh-${Date.now()}-${c.maCuon}`,
                ngay: today,
                maLsx: task.maLsx,
                maNhiemVu: task.maNhiemVu,
                khoiLuongSuDung: used,
                khoiLuongHaoHut: loss,
                ghiChu: input.ghiChu.trim() || undefined,
              },
              ...c.usageHistory,
            ],
          };
        });

        return {
          ...prev,
          coils: updatedCoils,
          machiningTasks: prev.machiningTasks.map((t) =>
            t.maNhiemVu === input.maNhiemVu
              ? {
                  ...t,
                  soLuongDaXa: input.soLuongThucTe,
                  trangThai: 'Đã hoàn thành' as const,
                  ketThucThucTe: input.ketThucThucTe || getCurrentTimeHHMM(),
                  coilActuals: input.coilActuals,
                  haoHutTong: totalLoss,
                  ghiChu: input.ghiChu.trim() || t.ghiChu,
                }
              : t
          ),
          plans: prev.plans.map((p) =>
            p.id === task.planId
              ? { ...p, trangThai: 'Hoàn thành' as const }
              : p
          ),
          ganttTasks: prev.ganttTasks.map((gt) =>
            gt.taskCode === input.maNhiemVu
              ? { ...gt, status: 'done' as const }
              : gt
          ),
        };
      });

      showToast(
        `Đã hoàn thành ${input.maNhiemVu} — đã cập nhật khối lượng cuộn còn lại về Quản lý kho.`
      );
      return true;
    },
    [state.machiningTasks, showToast]
  );

  const issueBlanks = useCallback(
    (input: IssueBlanksInput): boolean => {
      const group = state.specGroups.find((g) => g.maNhom === input.maNhom);
      if (!group) {
        showToast('Không tìm thấy nhóm kế hoạch cần cấp cuộn.', 'warning');
        return false;
      }

      const existingIssues = state.blankIssues.filter(
        (b) => b.maNhom === group.maNhom
      );
      const issuedCoilSet = new Set(existingIssues.map((b) => b.maCuon));

      // Kiểm tra giá trị nhập 0 hoặc 1 cho từng mã cuộn vật lý
      for (const l of input.coilLines) {
        if (l.soCuonCap !== 0 && l.soCuonCap !== 1) {
          showToast(
            `Mỗi mã cuộn (${l.maCuon}) chỉ được phép nhập 0 hoặc 1 cuộn.`,
            'warning'
          );
          return false;
        }
      }

      const selectedLines = input.coilLines.filter((l) => l.soCuonCap === 1);
      if (selectedLines.length === 0) {
        showToast(
          'Vui lòng chọn ít nhất 1 cuộn (nhập 1) để xác nhận cấp cuộn.',
          'warning'
        );
        return false;
      }

      const computedRecords: Array<{
        maCuon: string;
        khoiLuongBanGiao: number;
        khoiLuongDuKien: number;
      }> = [];

      for (const line of selectedLines) {
        const alloc = group.coilAllocations.find(
          (a) => a.maCuon === line.maCuon
        );
        if (!alloc) {
          showToast(
            `Cuộn ${line.maCuon} không nằm trong danh sách xác nhận của kho.`,
            'warning'
          );
          return false;
        }
        if (issuedCoilSet.has(line.maCuon)) {
          showToast(
            `Cuộn ${line.maCuon} đã được cấp cho nhóm ${group.maNhom} trước đó.`,
            'warning'
          );
          return false;
        }
        const coil = state.coils.find((c) => c.maCuon === line.maCuon);
        if (
          !coil ||
          coil.trangThai === 'Chưa về' ||
          coil.trangThai === 'Hết cuộn' ||
          coil.khoiLuongConLai <= 0
        ) {
          showToast(
            `Cuộn ${line.maCuon} chưa sẵn sàng hoặc đã hết trong kho.`,
            'warning'
          );
          return false;
        }
        const busyOnOtherLine = state.machiningTasks.find(
          (mt) =>
            mt.trangThai === 'Đang gia công' &&
            mt.maNhom !== group.maNhom &&
            mt.coilIds.includes(line.maCuon)
        );
        if (busyOnOtherLine) {
          showToast(
            `Cuộn ${line.maCuon} đang được sử dụng trên ${busyOnOtherLine.tenMay} (lệnh ${busyOnOtherLine.maNhiemVu}).`,
            'warning'
          );
          return false;
        }
        if (alloc.khoiLuongXacNhan > coil.khoiLuongConLai + 3) {
          showToast(
            `Khối lượng giữ chỗ của cuộn ${line.maCuon} (${formatNumber(
              alloc.khoiLuongXacNhan
            )} kg) vượt khối lượng còn lại của cuộn (${formatNumber(
              coil.khoiLuongConLai
            )} kg).`,
            'warning'
          );
          return false;
        }

        computedRecords.push({
          maCuon: line.maCuon,
          khoiLuongBanGiao: coil.khoiLuongConLai,
          khoiLuongDuKien: alloc.khoiLuongXacNhan,
        });
      }

      const maxVoucherNum = state.blankIssues.reduce((max, b) => {
        const m = /^CP-(\d+)$/.exec(b.maPhieuCap);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 0);
      const maPhieuCap = `CP-${String(maxVoucherNum + 1).padStart(3, '0')}`;
      const maLsxList = state.plans
        .filter((p) => group.planIds.includes(p.id))
        .map((p) => p.maLsx);
      const thoiGianCap = getCurrentDateTimeVi();

      const newRecords: BlankIssueRecord[] = computedRecords.map((rec, i) => ({
        id: `bi-${Date.now()}-${i}-${rec.maCuon}`,
        maPhieuCap,
        maNhom: group.maNhom,
        maLsxList,
        maCuon: rec.maCuon,
        soCuonCap: 1,
        khoiLuongBanGiao: rec.khoiLuongBanGiao,
        khoiLuongDuKien: rec.khoiLuongDuKien,
        nguoiCap: 'Quản lý sản xuất',
        thoiGianCap,
      }));

      const nextIssuedCoilIds = [
        ...Array.from(issuedCoilSet),
        ...computedRecords.map((r) => r.maCuon),
      ];
      const requiredCount = group.coilAllocations.length;
      const nextIssuedCount = nextIssuedCoilIds.length;
      const nextStatus: BlankIssueStatus =
        requiredCount > 0 && nextIssuedCount >= requiredCount
          ? 'Đã cấp'
          : nextIssuedCount > 0
          ? 'Cấp một phần'
          : 'Chờ cấp';

      setState((prev) => ({
        ...prev,
        // LƯU Ý: Không trừ khoiLuongConLai ở bước cấp cuộn (chỉ trừ tiêu hao thực tế khi hoàn thành gia công).
        blankIssues: [...newRecords, ...prev.blankIssues],
        machiningTasks: prev.machiningTasks.map((mt) =>
          mt.maNhom === group.maNhom
            ? {
                ...mt,
                issuedCoilIds: nextIssuedCoilIds,
                soCuonYeuCau: requiredCount,
                soCuonDaCap: nextIssuedCount,
                trangThaiCapPhoi: nextStatus,
              }
            : mt
        ),
      }));

      const totalBanGiaoKg = computedRecords.reduce(
        (s, r) => s + r.khoiLuongBanGiao,
        0
      );
      showToast(
        `Đã lập phiếu ${maPhieuCap} — cấp ${computedRecords.length} cuộn (${formatNumber(
          totalBanGiaoKg
        )} kg bàn giao) cho nhóm ${group.maNhom}. Trạng thái: ${nextStatus}.`
      );
      return true;
    },
    [
      state.blankIssues,
      state.coils,
      state.machiningTasks,
      state.plans,
      state.specGroups,
      showToast,
    ]
  );

  // ==================== MASTER DATA ====================
  const saveMachine = useCallback(
    (item: MachineCatalogItem, isEdit: boolean) => {
      setState((prev) => {
        const nextMachines = isEdit
          ? prev.machines.map((m) => (m.maMay === item.maMay ? item : m))
          : [...prev.machines, item];
        const synced = runAutoPipeline(
          prev,
          prev.plans,
          prev.specGroups,
          nextMachines
        );
        return { ...prev, machines: nextMachines, ...synced };
      });
      showToast(
        isEdit
          ? `Đã cập nhật chuyền ${item.maMay} và tính lại lịch dự kiến.`
          : `Đã thêm chuyền ${item.maMay} và tính lại lịch dự kiến.`
      );
    },
    [showToast]
  );

  const saveMaterial = useCallback(
    (item: MaterialCatalogItem, isEdit: boolean) => {
      setState((prev) => {
        const nextMaterials = isEdit
          ? prev.materials.map((m) =>
              m.maVatLieu === item.maVatLieu ? item : m
            )
          : [...prev.materials, item];
        const synced = runAutoPipeline(
          prev,
          prev.plans,
          prev.specGroups,
          prev.machines,
          nextMaterials
        );
        return { ...prev, materials: nextMaterials, ...synced };
      });
      showToast(
        isEdit
          ? `Đã cập nhật vật liệu ${item.maVatLieu}.`
          : `Đã thêm vật liệu ${item.maVatLieu}.`
      );
    },
    [showToast]
  );

  const saveShift = useCallback(
    (item: ShiftConfigItem, isEdit: boolean) => {
      setState((prev) => {
        const nextShifts = isEdit
          ? prev.shifts.map((s) => (s.maCa === item.maCa ? item : s))
          : [...prev.shifts, item];
        const synced = runAutoPipeline(
          prev,
          prev.plans,
          prev.specGroups,
          prev.machines,
          prev.materials,
          nextShifts
        );
        return { ...prev, shifts: nextShifts, ...synced };
      });
      showToast(
        isEdit
          ? `Đã cập nhật ca ${item.tenCa} và cập nhật lịch dự kiến.`
          : `Đã thêm ca ${item.tenCa}.`
      );
    },
    [showToast]
  );

  const updateMachiningParams = useCallback(
    (params: MachiningParamsConfig) => {
      setState((prev) => {
        const synced = runAutoPipeline(
          prev,
          prev.plans,
          prev.specGroups,
          prev.machines,
          prev.materials,
          prev.shifts,
          params
        );
        return { ...prev, machiningParams: params, ...synced };
      });
      showToast(
        'Đã lưu thông số gia công — tự động cập nhật lại nhu cầu cuộn và lịch dự kiến.'
      );
    },
    [showToast]
  );

  const resetDemoData = useCallback(() => {
    setState(createInitialState());
    setActiveMenu('ke-hoach');
    setWarehouseSub('xac-nhan-cuon');
    setSchedulingSub('phan-bo-ke-hoach');
    setConfigSub('danh-muc-may');
    showToast('Đã đặt lại dữ liệu mô phỏng ban đầu.', 'info');
  }, [showToast]);

  return (
    <ErpContext.Provider
      value={{
        state,
        activeMenu,
        setActiveMenu,
        warehouseSub,
        setWarehouseSub,
        schedulingSub,
        setSchedulingSub,
        configSub,
        setConfigSub,
        toast,
        showToast,
        savePlan,
        receiveLaserPlan,
        importExcelPlans,
        isDateAllocationConfirmed,
        evaluateEmergentMerge,
        deferEmergentPlans,
        confirmMergeEmergentPlans,
        confirmCoilGroup,
        updateGroupWaiting,
        saveCoil,
        markCoilArrived,
        issueBlanks,
        recalculateSchedule,
        moveGanttTask,
        confirmDailyAllocation,
        startMachiningTask,
        updateMachiningProgress,
        completeMachiningTask,
        saveMachine,
        saveMaterial,
        saveShift,
        updateMachiningParams,
        resetDemoData,
      }}
    >
      {children}
    </ErpContext.Provider>
  );
}

export function useErp(): ErpContextValue {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error('useErp must be used inside ErpProvider');
  return ctx;
}
