import {
  CoilAllocation,
  CoilInventoryItem,
  GanttTask,
  MachineCatalogItem,
  MachiningParamsConfig,
  MaterialCatalogItem,
  ProductionPlanItem,
  ShiftConfigItem,
  SpecGroupItem,
} from '../types/erp';

export const DEFAULT_SCHEDULE_BASE_DATE = '21/12/2026';

export function buildSpecKey(
  vatLieu: string,
  day: number,
  rong: number,
  dai: number
): string {
  const normMaterial = vatLieu.trim().toUpperCase();
  const normDay = Number(day.toFixed(2));
  const normRong = Math.round(rong);
  const normDai = Math.round(dai);
  return `${normMaterial}|${normDay}|${normRong}|${normDai}`;
}

export function parseViDateToObj(dateStr: string): Date | null {
  const parts = dateStr.split('/').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [d, m, y] = parts;
  if (d < 1 || d > 31 || m < 1 || m > 12 || y < 2000) return null;
  return new Date(y, m - 1, d);
}

export function formatObjToViDate(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}/${String(
    date.getMonth() + 1
  ).padStart(2, '0')}/${date.getFullYear()}`;
}

export function addDaysToViDate(dateStr: string, days: number): string {
  const dt = parseViDateToObj(dateStr);
  if (!dt) return dateStr;
  dt.setDate(dt.getDate() + days);
  return formatObjToViDate(dt);
}

export function parseViDateMs(dateStr: string): number {
  const dt = parseViDateToObj(dateStr);
  return dt ? dt.getTime() : 0;
}

export function parseTimeToHours(timeStr: string, fallback: number): number {
  const parts = timeStr.trim().split(':').map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) return fallback;
  return parts[0] + parts[1] / 60;
}

export function formatHourFloat(hourFloat: number): string {
  const totalMinutes = Math.round(hourFloat * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseShiftWindow(shifts: ShiftConfigItem[]): {
  startHour: number;
  endHour: number;
  breakStart: number;
  breakEnd: number;
  availableHours: number;
} {
  const primary =
    shifts.find((s) => s.trangThai === 'Áp dụng') ?? shifts[0];
  if (!primary) {
    return {
      startHour: 7,
      endHour: 16,
      breakStart: 12,
      breakEnd: 13,
      availableHours: 8,
    };
  }
  const startHour = parseTimeToHours(primary.gioBatDau, 7);
  const endHour = parseTimeToHours(primary.gioKetThuc, 16);
  let breakStart = 12;
  let breakEnd = 13;
  if (primary.khoangNghi && primary.khoangNghi.includes('–')) {
    const [bs, be] = primary.khoangNghi.split('–');
    breakStart = parseTimeToHours(bs, 12);
    breakEnd = parseTimeToHours(be, 13);
  } else if (primary.khoangNghi && primary.khoangNghi.includes('-')) {
    const [bs, be] = primary.khoangNghi.split('-');
    breakStart = parseTimeToHours(bs, 12);
    breakEnd = parseTimeToHours(be, 13);
  } else {
    breakStart = endHour;
    breakEnd = endHour;
  }
  const breakDur = Math.max(0, breakEnd - breakStart);
  const availableHours = Math.max(1, endHour - startHour - breakDur);
  return { startHour, endHour, breakStart, breakEnd, availableHours };
}

/**
 * Công thức chuẩn:
 * M = N × Dày × Rộng × Dài × Khối lượng riêng / 10^9 × (1 + Hao hụt %)
 * Đơn vị: Dày/Rộng/Dài = mm, Khối lượng riêng = kg/m³ (vd: 7850), kết quả = kg
 */
export function calculateRequiredCoilKgByFormula(
  sheets: number,
  day: number,
  rong: number,
  dai: number,
  densityKgM3 = 7850,
  lossPercent = 2
): number {
  if (sheets <= 0 || day <= 0 || rong <= 0 || dai <= 0) return 0;
  const rawKg = (sheets * day * rong * dai * densityKgM3) / 1e9;
  return Math.round(rawKg * (1 + Math.max(0, lossPercent) / 100));
}

export function getDensityKgM3(
  materials: MaterialCatalogItem[],
  maVatLieu: string
): number {
  const mat = materials.find(
    (m) => m.maVatLieu.toUpperCase() === maVatLieu.trim().toUpperCase()
  );
  if (!mat) return 7850;
  // An toàn nếu dữ liệu cũ từng là g/cm³
  return mat.khoiLuongRieng < 100
    ? mat.khoiLuongRieng * 1000
    : mat.khoiLuongRieng;
}

export interface AutoCoilAllocationRow {
  coil: CoilInventoryItem;
  effAvail: number;
  plannedUseKg: number;
}

export interface AutoCoilAllocationResult {
  rows: AutoCoilAllocationRow[];
  allocations: CoilAllocation[];
  totalAvailableKg: number;
  totalPlannedUseKg: number;
  shortageKg: number;
  selectedCoilCount: number;
  isEnough: boolean;
}

/**
 * Tự động xác định danh sách cuộn phù hợp và khối lượng dự kiến sử dụng (không chọn thủ công).
 * Ưu tiên cuộn đang giữ chỗ cho chính nhóm -> cuộn đang sử dụng -> khối lượng khả dụng nhỏ trước (tiêu thụ cuộn lẻ) -> ngày về sớm hơn -> mã cuộn.
 */
export function computeAutoCoilAllocations(
  group: Pick<
    SpecGroupItem,
    'vatLieu' | 'day' | 'rong' | 'coilAllocations'
  >,
  coils: CoilInventoryItem[],
  requiredKg: number
): AutoCoilAllocationResult {
  const oldAllocMap = new Map<string, number>();
  group.coilAllocations.forEach((a) =>
    oldAllocMap.set(a.maCuon, a.khoiLuongXacNhan)
  );

  const compatible = coils.filter(
    (c) =>
      c.vatLieu.trim().toUpperCase() === group.vatLieu.trim().toUpperCase() &&
      Math.abs(c.day - group.day) < 0.01 &&
      c.rong >= group.rong &&
      c.trangThai !== 'Hết cuộn'
  );

  const withAvail = compatible.map((coil) => {
    const prevMine = oldAllocMap.get(coil.maCuon) ?? 0;
    const effAvail = Math.max(
      0,
      coil.khoiLuongConLai - (coil.khoiLuongDaGiu - prevMine)
    );
    return { coil, effAvail, prevMine };
  });

  const readySorted = [...withAvail]
    .filter((item) => item.coil.trangThai !== 'Chưa về' && item.effAvail > 0)
    .sort((a, b) => {
      const aPrev = a.prevMine > 0 ? 0 : 1;
      const bPrev = b.prevMine > 0 ? 0 : 1;
      if (aPrev !== bPrev) return aPrev - bPrev;
      const aUsing = a.coil.trangThai === 'Đang sử dụng' ? 0 : 1;
      const bUsing = b.coil.trangThai === 'Đang sử dụng' ? 0 : 1;
      if (aUsing !== bUsing) return aUsing - bUsing;
      if (a.effAvail !== b.effAvail) return a.effAvail - b.effAvail;
      const da = parseViDateMs(a.coil.ngayCuonVe);
      const db = parseViDateMs(b.coil.ngayCuonVe);
      if (da !== db) return da - db;
      return a.coil.maCuon.localeCompare(b.coil.maCuon);
    });

  let remainingNeed = Math.max(0, Math.round(requiredKg));
  const plannedMap = new Map<string, number>();

  for (const item of readySorted) {
    if (remainingNeed <= 0) break;
    const take = Math.min(item.effAvail, remainingNeed);
    if (take > 0) {
      plannedMap.set(item.coil.maCuon, take);
      remainingNeed -= take;
    }
  }

  const totalAvailableKg = readySorted.reduce((s, x) => s + x.effAvail, 0);
  const rows: AutoCoilAllocationRow[] = [...withAvail]
    .sort((a, b) => {
      const aPlanned = (plannedMap.get(a.coil.maCuon) ?? 0) > 0 ? 0 : 1;
      const bPlanned = (plannedMap.get(b.coil.maCuon) ?? 0) > 0 ? 0 : 1;
      if (aPlanned !== bPlanned) return aPlanned - bPlanned;
      const aReady = a.coil.trangThai !== 'Chưa về' ? 0 : 1;
      const bReady = b.coil.trangThai !== 'Chưa về' ? 0 : 1;
      if (aReady !== bReady) return aReady - bReady;
      return a.coil.maCuon.localeCompare(b.coil.maCuon);
    })
    .map((x) => ({
      coil: x.coil,
      effAvail: x.effAvail,
      plannedUseKg: plannedMap.get(x.coil.maCuon) ?? 0,
    }));

  const allocations: CoilAllocation[] = rows
    .filter((r) => r.plannedUseKg > 0)
    .map((r) => ({
      maCuon: r.coil.maCuon,
      khoiLuongXacNhan: r.plannedUseKg,
    }));

  const totalPlannedUseKg = allocations.reduce(
    (s, a) => s + a.khoiLuongXacNhan,
    0
  );
  const shortageKg = Math.max(0, Math.round(requiredKg) - totalPlannedUseKg);

  return {
    rows,
    allocations,
    totalAvailableKg,
    totalPlannedUseKg,
    shortageKg,
    selectedCoilCount: allocations.length,
    isEnough: requiredKg <= 0 || shortageKg === 0,
  };
}

export function isMachineCompatible(
  plan: Pick<ProductionPlanItem, 'day' | 'rong' | 'dai'>,
  machine: MachineCatalogItem,
  checkSpec = true
): boolean {
  if (machine.trangThai !== 'Hoạt động') return false;
  if (!checkSpec) return true;
  return (
    plan.day >= machine.doDayMin &&
    plan.day <= machine.doDayMax &&
    plan.rong >= machine.khoRongMin &&
    plan.rong <= machine.khoRongMax &&
    plan.dai >= (machine.chieuDaiMin || 0) &&
    plan.dai <= (machine.chieuDaiMax || 99999)
  );
}

/**
 * Ước tính thời gian gia công (giờ) làm tròn 0.5h để dễ đọc trên Gantt
 */
export function estimateTaskDurationHours(
  qty: number,
  machine: MachineCatalogItem,
  params: MachiningParamsConfig,
  includeSpecAdjustment: boolean,
  includeCoilChange: boolean
): number {
  const rate = Math.max(20, machine.nangLucMay);
  const cuttingMin = (qty / rate) * 60;
  const setupMin = includeSpecAdjustment
    ? Math.max(machine.thoiGianChuanBi, params.thoiGianChuanBiMacDinh) +
      params.thoiGianDieuChinhQuyCach
    : Math.max(5, Math.round(params.thoiGianChuanBiMacDinh * 0.25));
  const coilMin = includeCoilChange
    ? Math.max(machine.thoiGianThayCuon, params.thoiGianThayCuonMacDinh)
    : 0;
  const totalHours = (cuttingMin + setupMin + coilMin) / 60;
  return Math.max(0.5, Math.min(4, Math.ceil(totalHours * 2) / 2));
}

function allocateGroupCoilKgToPlans(
  plans: ProductionPlanItem[],
  groupConfirmedKg: number,
  groupAllocations: CoilAllocation[]
): Map<string, { confirmedKg: number; allocations: CoilAllocation[] }> {
  const result = new Map<
    string,
    { confirmedKg: number; allocations: CoilAllocation[] }
  >();
  let remainingKg = groupConfirmedKg;
  // Clone mutable pool
  const pool = groupAllocations.map((a) => ({
    maCuon: a.maCuon,
    left: a.khoiLuongXacNhan,
  }));

  for (let i = 0; i < plans.length; i++) {
    const p = plans[i];
    const target = i === plans.length - 1 ? remainingKg : Math.min(remainingKg, p.khoiLuongCuonYeuCau);
    const assigned = Math.max(0, target);
    remainingKg = Math.max(0, remainingKg - assigned);

    let need = assigned;
    const planAllocs: CoilAllocation[] = [];
    for (const c of pool) {
      if (need <= 0) break;
      if (c.left <= 0) continue;
      const take = Math.min(c.left, need);
      planAllocs.push({ maCuon: c.maCuon, khoiLuongXacNhan: take });
      c.left -= take;
      need -= take;
    }
    result.set(p.id, { confirmedKg: assigned, allocations: planAllocs });
  }
  return result;
}

/**
 * Tự động gom nhóm các LSX có CÙNG ĐẦY ĐỦ: Vật liệu + Độ dày + Chiều rộng + Chiều dài.
 * Không gom chung khác chiều dài hoặc chiều rộng.
 * Giữ lại mã nhóm N001, N002... và dữ liệu xác nhận cuộn hiện có khi đồng bộ.
 */
export function buildSpecGroups(
  plans: ProductionPlanItem[],
  prevGroups: SpecGroupItem[],
  materials: MaterialCatalogItem[],
  machines: MachineCatalogItem[],
  params: MachiningParamsConfig
): { plans: ProductionPlanItem[]; specGroups: SpecGroupItem[] } {
  const prevBySpec = new Map<string, SpecGroupItem>();
  const prevByMaNhom = new Map<string, SpecGroupItem>();
  let maxGroupNum = 0;
  for (const g of prevGroups) {
    if (!prevBySpec.has(g.specKey)) {
      prevBySpec.set(g.specKey, g);
    }
    prevByMaNhom.set(g.maNhom, g);
    const m = /^N(\d+)$/.exec(g.maNhom);
    if (m) maxGroupNum = Math.max(maxGroupNum, Number(m[1]));
  }

  // Giữ thứ tự xuất hiện ổn định theo ngày yêu cầu sớm nhất / mã LSX
  const activeGroupsMap = new Map<string, ProductionPlanItem[]>();
  const specOrder: string[] = [];

  for (const rawPlan of plans) {
    const vl = rawPlan.vatLieu.trim().toUpperCase();
    const specKey = buildSpecKey(vl, rawPlan.day, rawPlan.rong, rawPlan.dai);
    const isIsolated =
      (rawPlan.keepSeparateGroup ||
        (rawPlan.isPhatSinh && rawPlan.trangThaiPhatSinh === 'Đã gộp')) &&
      Boolean(rawPlan.maNhom);
    const groupKey = isIsolated ? `ISOLATED:${rawPlan.maNhom}` : specKey;
    const normalizedPlan: ProductionPlanItem = {
      ...rawPlan,
      vatLieu: vl,
      soPhoiTon: rawPlan.soPhoiTon ?? 0,
    };

    if (!activeGroupsMap.has(groupKey)) {
      activeGroupsMap.set(groupKey, []);
      specOrder.push(groupKey);
    }
    activeGroupsMap.get(groupKey)!.push(normalizedPlan);
  }

  // Gán mã nhóm (giữ mã cũ nếu specKey/groupKey đã tồn tại)
  const specGroups: SpecGroupItem[] = [];
  const planUpdates = new Map<string, ProductionPlanItem>();

  const lookupPrev = (groupKey: string): SpecGroupItem | undefined => {
    if (groupKey.startsWith('ISOLATED:')) {
      return prevByMaNhom.get(groupKey.slice('ISOLATED:'.length));
    }
    return prevBySpec.get(groupKey);
  };

  // Xử lý các nhóm theo thứ tự mã nhóm cũ trước để giữ N001, N002... đẹp và ổn định
  const orderedSpecs = [...specOrder].sort((a, b) => {
    const ga = lookupPrev(a);
    const gb = lookupPrev(b);
    if (ga && gb) return ga.maNhom.localeCompare(gb.maNhom);
    if (ga) return -1;
    if (gb) return 1;
    return 0;
  });

  for (const groupKey of orderedSpecs) {
    const groupPlans = activeGroupsMap.get(groupKey)!;
    const first = groupPlans[0];
    const specKey = buildSpecKey(first.vatLieu, first.day, first.rong, first.dai);
    const prev = lookupPrev(groupKey);
    const maNhom = groupKey.startsWith('ISOLATED:')
      ? groupKey.slice('ISOLATED:'.length)
      : prev?.maNhom ?? `N${String(++maxGroupNum).padStart(3, '0')}`;

    const totalReqSheets = groupPlans.reduce((s, p) => s + p.soLuongYeuCau, 0);
    const groupSoPhoiTon = Math.max(
      0,
      Math.min(totalReqSheets, Math.floor(prev?.soPhoiTon ?? 0))
    );

    // Tự động phân bổ số phôi tồn của nhóm cho các LSX chưa khóa theo ngày yêu cầu sớm nhất,
    // đảm bảo không bao giờ phân bổ trùng số lượng phôi tồn.
    const isPlanLocked = (p: ProductionPlanItem) =>
      p.trangThai === 'Đã giao việc' ||
      p.trangThai === 'Đang gia công' ||
      p.trangThai === 'Hoàn thành';

    let remainingStock = groupSoPhoiTon;
    const allocatedStockByPlan = new Map<string, number>();

    // Giữ nguyên số phôi tồn của LSX đã khóa trước (nếu có)
    for (const p of groupPlans) {
      if (isPlanLocked(p)) {
        const keep = Math.max(0, Math.min(p.soLuongYeuCau, p.soPhoiTon ?? 0, remainingStock));
        allocatedStockByPlan.set(p.id, keep);
        remainingStock -= keep;
      }
    }

    // Phân bổ phần phôi tồn còn lại cho các LSX chưa khóa theo thứ tự ưu tiên ngày yêu cầu gần nhất -> mã LSX
    const unlockedPlansSorted = groupPlans
      .filter((p) => !isPlanLocked(p))
      .sort((a, b) => {
        const da = parseViDateMs(a.ngayYeuCau);
        const db = parseViDateMs(b.ngayYeuCau);
        if (da !== db) return da - db;
        return a.maLsx.localeCompare(b.maLsx);
      });

    for (const p of unlockedPlansSorted) {
      const take = Math.max(0, Math.min(p.soLuongYeuCau, remainingStock));
      allocatedStockByPlan.set(p.id, take);
      remainingStock -= take;
    }

    const density = getDensityKgM3(materials, first.vatLieu);
    const adjustedPlans = groupPlans.map((p) => {
      const pStock = allocatedStockByPlan.get(p.id) ?? 0;
      const pCut = Math.max(0, p.soLuongYeuCau - pStock);
      const pReqKg = calculateRequiredCoilKgByFormula(
        pCut,
        p.day,
        p.rong,
        p.dai,
        density,
        params.tyLeHaoHut
      );
      return {
        ...p,
        soPhoiTon: pStock,
        soTamCanXa: pCut,
        khoiLuongCuonYeuCau: pReqKg,
      };
    });

    const totalCutSheets = Math.max(0, totalReqSheets - groupSoPhoiTon);
    const totalReqKg = calculateRequiredCoilKgByFormula(
      totalCutSheets,
      first.day,
      first.rong,
      first.dai,
      density,
      params.tyLeHaoHut
    );

    // Xác định trạng thái xác nhận cuộn nhóm
    const coilAllocations =
      totalCutSheets === 0 ? [] : prev?.coilAllocations ?? [];
    const totalConfirmedKg =
      totalCutSheets === 0
        ? 0
        : coilAllocations.reduce((s, a) => s + a.khoiLuongXacNhan, 0);
    let trangThaiXacNhanCuon: SpecGroupItem['trangThaiXacNhanCuon'] =
      prev?.trangThaiXacNhanCuon ?? 'Chờ xác nhận';

    const allCompleted = adjustedPlans.every((p) => p.trangThai === 'Hoàn thành');
    if (allCompleted) {
      trangThaiXacNhanCuon = 'Đủ cuộn';
    } else if (totalCutSheets === 0) {
      trangThaiXacNhanCuon = 'Không cần xả';
    } else if (totalConfirmedKg >= totalReqKg && totalReqKg > 0) {
      trangThaiXacNhanCuon = 'Đủ cuộn';
    } else if (
      (prev?.trangThaiXacNhanCuon === 'Đủ cuộn' ||
        prev?.trangThaiXacNhanCuon === 'Không cần xả') &&
      totalConfirmedKg < totalReqKg
    ) {
      // Mới có thêm LSX nhập vào hoặc giảm phôi tồn khiến nhu cầu vượt quá cuộn đã xác nhận
      trangThaiXacNhanCuon = 'Chờ xác nhận';
    }

    const earliestDate = [...adjustedPlans].sort(
      (a, b) => parseViDateMs(a.ngayYeuCau) - parseViDateMs(b.ngayYeuCau)
    )[0].ngayYeuCau;

    const compatMachine =
      machines.find((m) => isMachineCompatible(first, m, true)) ??
      machines.find((m) => m.trangThai === 'Hoạt động') ??
      machines[0];
    const estHours =
      totalCutSheets === 0
        ? 0
        : compatMachine
        ? Number(
            estimateTaskDurationHours(
              totalCutSheets,
              compatMachine,
              params,
              true,
              totalReqKg > 12000
            ).toFixed(1)
          )
        : 1;

    const groupItem: SpecGroupItem = {
      maNhom,
      specKey,
      vatLieu: first.vatLieu,
      day: first.day,
      rong: first.rong,
      dai: first.dai,
      planIds: adjustedPlans.map((p) => p.id),
      tongSoTamYeuCau: totalReqSheets,
      soPhoiTon: groupSoPhoiTon,
      soTamCanXa: totalCutSheets,
      khoiLuongCuonYeuCau: totalReqKg,
      khoiLuongCuonXacNhan: allCompleted ? totalReqKg : totalConfirmedKg,
      coilAllocations,
      ngayDuKienCuonVe:
        trangThaiXacNhanCuon === 'Chờ cuộn' ? prev?.ngayDuKienCuonVe ?? '' : '',
      trangThaiXacNhanCuon,
      ghiChuKho: prev?.ghiChuKho,
      thoiGianGiaCongDuKien: estHours,
      ngayYeuCauHoanThanh: earliestDate,
    };

    specGroups.push(groupItem);

    // Đồng bộ trạng thái và phân bổ cuộn xuống từng LSX độc lập
    const splitAllocMap = allocateGroupCoilKgToPlans(
      adjustedPlans.filter(
        (p) => p.trangThai !== 'Hoàn thành' && p.soTamCanXa > 0
      ),
      totalConfirmedKg,
      coilAllocations
    );

    for (const p of adjustedPlans) {
      if (isPlanLocked(p)) {
        planUpdates.set(p.id, {
          ...p,
          maNhom,
          trangThaiXacNhanCuon:
            p.trangThai === 'Hoàn thành' ? 'Đủ cuộn' : trangThaiXacNhanCuon,
        });
      } else if (p.soTamCanXa === 0) {
        planUpdates.set(p.id, {
          ...p,
          maNhom,
          khoiLuongCuonXacNhan: 0,
          coilAllocations: [],
          ngayDuKienCuonVe: '',
          ghiChuKho: groupItem.ghiChuKho,
          trangThaiXacNhanCuon: 'Không cần xả',
          trangThaiPhanBo: 'Chưa xác nhận',
          trangThai: 'Không cần xả',
        });
      } else {
        const split = splitAllocMap.get(p.id);
        const effectiveCoilStatus: ProductionPlanItem['trangThaiXacNhanCuon'] =
          trangThaiXacNhanCuon === 'Không cần xả'
            ? 'Chờ xác nhận'
            : trangThaiXacNhanCuon;
        const nextStatus: ProductionPlanItem['trangThai'] =
          p.trangThaiPhanBo === 'Đã xác nhận' && effectiveCoilStatus === 'Đủ cuộn'
            ? 'Đã phân bổ'
            : effectiveCoilStatus;
        planUpdates.set(p.id, {
          ...p,
          maNhom,
          khoiLuongCuonXacNhan: split?.confirmedKg ?? 0,
          coilAllocations: split?.allocations ?? [],
          ngayDuKienCuonVe: groupItem.ngayDuKienCuonVe,
          ghiChuKho: groupItem.ghiChuKho,
          trangThaiXacNhanCuon: effectiveCoilStatus,
          trangThai: nextStatus,
        });
      }
    }
  }

  specGroups.sort((a, b) => a.maNhom.localeCompare(b.maNhom));

  return {
    plans: plans.map((p) => planUpdates.get(p.id) ?? p),
    specGroups,
  };
}

/**
 * Tìm slot khả dụng đầu tiên trên 1 chuyền trong ngày, không trùng nhiệm vụ và không đè giờ nghỉ trưa
 */
function findNextSlotOnMachine(
  existingTasks: GanttTask[],
  machineId: string,
  date: string,
  duration: number,
  window: ReturnType<typeof parseShiftWindow>,
  params: MachiningParamsConfig
): { startHour: number; endHour: number } | null {
  const maxAllowedHours = (window.availableHours * params.heSoTaiToiDa) / 100;
  const dayMachineTasks = existingTasks
    .filter((t) => t.machineId === machineId && t.date === date)
    .sort((a, b) => a.startHour - b.startHour);

  const usedHours = dayMachineTasks.reduce(
    (sum, t) => sum + (t.endHour - t.startHour),
    0
  );
  if (usedHours + duration > maxAllowedHours + 0.05) {
    return null;
  }

  for (
    let start = window.startHour;
    start + duration <= window.endHour + 0.001;
    start += 0.5
  ) {
    const end = start + duration;
    if (
      params.chanChenGioNghi &&
      start < window.breakEnd &&
      end > window.breakStart
    ) {
      continue;
    }
    const overlap = dayMachineTasks.some(
      (t) => start < t.endHour - 0.01 && end > t.startHour + 0.01
    );
    if (!overlap) {
      return { startHour: start, endHour: end };
    }
  }
  return null;
}

/**
 * Bộ lập lịch tự động:
 * - BẢO TOÀN tuyệt đối các nhiệm vụ đã xác nhận phân bổ / đã giao việc / đang gia công / hoàn thành.
 * - Tái tạo lịch dự kiến (`planned` / `waiting`) cho toàn bộ LSX chưa khóa.
 * - Giữ các LSX cùng nhóm quy cách liền kề nhau trên cùng 1 chuyền khi khả thi.
 * - Tôn trọng ngày dự kiến cuộn về (`Chờ cuộn` có ETA -> chỉ xếp từ ngày đó trở đi; chưa có ETA -> giữ trạng thái `waiting`).
 */
export function autoSchedulePlans(
  plans: ProductionPlanItem[],
  specGroups: SpecGroupItem[],
  existingGantt: GanttTask[],
  machines: MachineCatalogItem[],
  shifts: ShiftConfigItem[],
  params: MachiningParamsConfig,
  baseDate: string = DEFAULT_SCHEDULE_BASE_DATE
): { plans: ProductionPlanItem[]; ganttTasks: GanttTask[] } {
  const window = parseShiftWindow(shifts);
  const activeMachines = machines.filter((m) => m.trangThai === 'Hoạt động');

  // 1. Giữ nguyên tất cả task đã khóa (đã xác nhận, đã giao việc, đang chạy, hoàn thành)
  const lockedTasks = existingGantt.filter(
    (t) =>
      t.isConfirmed ||
      t.isDispatched ||
      t.status === 'confirmed' ||
      t.status === 'running' ||
      t.status === 'done'
  );
  const lockedPlanIds = new Set(lockedTasks.map((t) => t.planId));

  // Tìm số thứ tự mã nhiệm vụ tiếp theo
  let maxTaskNum = 94;
  for (const t of lockedTasks) {
    const m = /^GV-(\d+)$/.exec(t.taskCode);
    if (m) maxTaskNum = Math.max(maxTaskNum, Number(m[1]));
  }
  const existingTaskCodeByPlan = new Map<string, string>();
  for (const t of existingGantt) {
    existingTaskCodeByPlan.set(t.planId, t.taskCode);
  }

  // 2. Lấy danh sách các LSX chưa khóa và còn nhu cầu xả > 0 để tự động gom & phân bổ
  const unscheduledPlans = plans.filter(
    (p) =>
      !lockedPlanIds.has(p.id) &&
      p.soTamCanXa > 0 &&
      p.trangThaiXacNhanCuon !== 'Không cần xả' &&
      p.trangThai !== 'Không cần xả' &&
      p.trangThai !== 'Hoàn thành' &&
      p.trangThai !== 'Đang gia công' &&
      p.trangThai !== 'Đã giao việc' &&
      !(p.isPhatSinh && p.trangThaiPhatSinh === 'Chờ xử lý')
  );

  // Sắp xếp theo quy tắc ưu tiên
  const groupEarliestDate = new Map<string, number>();
  specGroups.forEach((g) => {
    groupEarliestDate.set(g.maNhom, parseViDateMs(g.ngayYeuCauHoanThanh));
  });

  const orderedPlans = [...unscheduledPlans].sort((a, b) => {
    if (params.quyTacUuTien === 'Ưu tiên gom quy cách liên tục') {
      const da = groupEarliestDate.get(a.maNhom) ?? 0;
      const db = groupEarliestDate.get(b.maNhom) ?? 0;
      if (da !== db) return da - db;
      if (a.maNhom !== b.maNhom) return a.maNhom.localeCompare(b.maNhom);
      return a.maLsx.localeCompare(b.maLsx);
    }
    const pa = parseViDateMs(a.ngayYeuCau);
    const pb = parseViDateMs(b.ngayYeuCau);
    if (pa !== pb) return pa - pb;
    if (a.maNhom !== b.maNhom) return a.maNhom.localeCompare(b.maNhom);
    return a.maLsx.localeCompare(b.maLsx);
  });

  const resultTasks: GanttTask[] = [...lockedTasks];
  const preferredMachineByGroup = new Map<string, string>();

  // Lưu chuyền cuối cùng của từng nhóm từ các task đã khóa nếu có
  for (const lt of lockedTasks) {
    if (lt.maNhom) preferredMachineByGroup.set(lt.maNhom, lt.machineId);
  }

  const prevTaskByGroupOnMachine = new Set<string>();

  for (const plan of orderedPlans) {
    const group = specGroups.find((g) => g.maNhom === plan.maNhom);
    const isWaitingCoil = plan.trangThaiXacNhanCuon === 'Chờ cuộn';
    const hasEta = Boolean(plan.ngayDuKienCuonVe || group?.ngayDuKienCuonVe);
    const etaDate = plan.ngayDuKienCuonVe || group?.ngayDuKienCuonVe || '';

    // Nếu chờ cuộn có ngày dự kiến về -> bắt đầu xếp từ ngày đó (nếu sau baseDate)
    let startSearchDate = baseDate;
    if (isWaitingCoil && hasEta && parseViDateMs(etaDate) > parseViDateMs(baseDate)) {
      startSearchDate = etaDate;
    }

    const compatible = activeMachines.filter((m) =>
      isMachineCompatible(plan, m, params.batBuocKhopQuyCach)
    );
    const candidates = compatible.length > 0 ? compatible : activeMachines;
    if (candidates.length === 0) continue;

    // Ưu tiên chuyền đã có LSX cùng nhóm quy cách
    const prefMachineId = preferredMachineByGroup.get(plan.maNhom);
    const sortedCandidates = [...candidates].sort((a, b) => {
      if (prefMachineId) {
        if (a.maMay === prefMachineId) return -1;
        if (b.maMay === prefMachineId) return 1;
      }
      // Cân bằng tải nhẹ giữa các chuyền tương thích ở ngày bắt đầu
      const loadA = resultTasks
        .filter((t) => t.machineId === a.maMay && t.date === startSearchDate)
        .reduce((s, t) => s + (t.endHour - t.startHour), 0);
      const loadB = resultTasks
        .filter((t) => t.machineId === b.maMay && t.date === startSearchDate)
        .reduce((s, t) => s + (t.endHour - t.startHour), 0);
      return loadA - loadB;
    });

    let placed = false;
    // Tìm slot tối đa trong 14 ngày liên tiếp
    for (let dayOffset = 0; dayOffset < 14 && !placed; dayOffset++) {
      const targetDate = addDaysToViDate(startSearchDate, dayOffset);
      for (const machine of sortedCandidates) {
        const sameGroupAlreadyOnMachine = prevTaskByGroupOnMachine.has(
          `${machine.maMay}|${plan.maNhom}|${targetDate}`
        );
        const duration = estimateTaskDurationHours(
          plan.soTamCanXa,
          machine,
          params,
          !sameGroupAlreadyOnMachine,
          !sameGroupAlreadyOnMachine && plan.khoiLuongCuonYeuCau > 12000
        );
        const slot = findNextSlotOnMachine(
          resultTasks,
          machine.maMay,
          targetDate,
          duration,
          window,
          params
        );
        if (slot) {
          const taskCode =
            existingTaskCodeByPlan.get(plan.id) ??
            `GV-${String(++maxTaskNum).padStart(3, '0')}`;
          const scheduleStatus: GanttTask['status'] = isWaitingCoil
            ? 'waiting'
            : 'planned';
          resultTasks.push({
            id: `gt-auto-${plan.id}`,
            taskCode,
            planId: plan.id,
            maLsx: plan.maLsx,
            maNhom: plan.maNhom,
            machineId: machine.maMay,
            date: targetDate,
            startHour: slot.startHour,
            endHour: slot.endHour,
            qty: plan.soTamCanXa,
            status: scheduleStatus,
            isConfirmed: false,
            isDispatched: false,
            waitReason: isWaitingCoil
              ? hasEta
                ? `Chờ cuộn về dự kiến ${etaDate}`
                : 'Chờ cuộn (chưa có ngày dự kiến về)'
              : undefined,
          });
          preferredMachineByGroup.set(plan.maNhom, machine.maMay);
          prevTaskByGroupOnMachine.add(
            `${machine.maMay}|${plan.maNhom}|${targetDate}`
          );
          placed = true;
          break;
        }
      }
    }
  }

  // Cập nhật trạng thái LSX: nếu đang ở 'Chờ xác nhận' / 'Đủ cuộn' nhưng đã có lịch dự kiến -> vẫn giữ trạng thái cuộn rõ ràng trên LSX, hoặc 'Đã phân bổ' khi đã xác nhận ngày
  const updatedPlans = plans.map((p) => {
    if (
      p.trangThai === 'Hoàn thành' ||
      p.trangThai === 'Đang gia công' ||
      p.trangThai === 'Đã giao việc'
    ) {
      return p;
    }
    const gTask = resultTasks.find((t) => t.planId === p.id);
    if (gTask?.isConfirmed) {
      const nextPlanStatus: ProductionPlanItem['trangThai'] =
        p.trangThaiXacNhanCuon === 'Chờ cuộn'
          ? 'Chờ cuộn'
          : p.trangThaiXacNhanCuon === 'Không cần xả'
          ? 'Không cần xả'
          : 'Đã phân bổ';
      return {
        ...p,
        trangThaiPhanBo: 'Đã xác nhận' as const,
        trangThai: nextPlanStatus,
      };
    }
    return {
      ...p,
      trangThaiPhanBo: 'Chưa xác nhận' as const,
      trangThai: p.trangThaiXacNhanCuon,
    };
  });

  return { plans: updatedPlans, ganttTasks: resultTasks };
}
