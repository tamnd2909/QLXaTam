export type SidebarKey =
  | 'ke-hoach'
  | 'kho'
  | 'cap-phoi'
  | 'phan-bo'
  | 'gia-cong'
  | 'danh-muc';

export type WarehouseSubKey = 'xac-nhan-cuon' | 'quan-ly-cuon';
export type SchedulingSubKey = 'phan-bo-ke-hoach' | 'lich-giao-viec';
export type ConfigSubKey =
  | 'danh-muc-may'
  | 'danh-muc-vat-lieu'
  | 'ca-lam-viec'
  | 'thong-so-gia-cong';

export type PlanSource = 'Laser' | 'Import Excel' | 'Nhập trực tiếp';
export type StatusTone =
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral'
  | 'ready';

export type CoilConfirmStatus =
  | 'Chờ xác nhận'
  | 'Đủ cuộn'
  | 'Chờ cuộn'
  | 'Không cần xả';

export type AllocationConfirmStatus =
  | 'Chưa xác nhận'
  | 'Đã xác nhận'
  | 'Đã giao việc';

export type PlanStatus =
  | 'Chờ xác nhận'
  | 'Đủ cuộn'
  | 'Chờ cuộn'
  | 'Không cần xả'
  | 'Đã phân bổ'
  | 'Đã giao việc'
  | 'Đang gia công'
  | 'Hoàn thành';

export const ALL_PLAN_STATUSES: PlanStatus[] = [
  'Chờ xác nhận',
  'Đủ cuộn',
  'Chờ cuộn',
  'Không cần xả',
  'Đã phân bổ',
  'Đã giao việc',
  'Đang gia công',
  'Hoàn thành',
];

export const COIL_CONFIRM_STATUSES: CoilConfirmStatus[] = [
  'Chờ xác nhận',
  'Đủ cuộn',
  'Chờ cuộn',
  'Không cần xả',
];

export const PLAN_SOURCES: PlanSource[] = [
  'Laser',
  'Import Excel',
  'Nhập trực tiếp',
];

export interface CoilAllocation {
  maCuon: string;
  khoiLuongXacNhan: number; // kg đang giữ / xác nhận
}

export interface ProductionPlanItem {
  id: string;
  maLsx: string;
  tenChiTiet: string;
  vatLieu: string; // mã vật liệu (SPCC, SS400, SGCC...)
  day: number; // mm
  rong: number; // mm
  dai: number; // mm
  soLuongYeuCau: number; // tấm (luôn = số tấm cần xả)
  ngayYeuCau: string; // dd/mm/yyyy
  nguonKeHoach: PlanSource;
  // Thông tin tự động gom nhóm quy cách (vẫn giữ từng LSX độc lập)
  maNhom: string; // N001, N002...
  // Thông tin nhu cầu & xác nhận cuộn đồng bộ từ nhóm quy cách / kho
  soPhoiTon: number; // phôi tồn phân bổ cho riêng LSX (không trùng)
  soTamCanXa: number; // = max(0, soLuongYeuCau - soPhoiTon)
  khoiLuongCuonYeuCau: number; // kg
  khoiLuongCuonXacNhan: number; // kg phân bổ cho riêng LSX (hoặc đồng bộ từ nhóm)
  coilAllocations: CoilAllocation[];
  ngayDuKienCuonVe: string; // dd/mm/yyyy hoặc ''
  trangThaiXacNhanCuon: CoilConfirmStatus;
  ghiChuKho?: string;
  // Thông tin phân bổ chuyền
  trangThaiPhanBo: AllocationConfirmStatus;
  trangThai: PlanStatus;
  // Thông tin xử lý kế hoạch phát sinh
  isPhatSinh?: boolean;
  trangThaiPhatSinh?: EmergentPlanStatus;
  linkedTaskCode?: string;
  keepSeparateGroup?: boolean;
}

export type EmergentPlanStatus = 'Chờ xử lý' | 'Đã gộp';

export interface AdjustmentHistoryItem {
  id: string;
  thoiGianDieuChinh: string; // dd/mm/yyyy HH:mm
  nguoiThucHien: string;
  maGiaoViec: string;
  maLsxBoSung: string[];
  soLuongBoSung: number; // tấm
  khoiLuongBoSung: number; // kg
  thoiGianGiaCongTangThem: number; // giờ
  ketQuaXuLy: 'Đã gộp' | 'Đưa vào đợt xả sau' | 'Không đủ điều kiện';
  lyDoKhongGop?: string;
}

export interface SpecGroupItem {
  maNhom: string; // N001, N002...
  specKey: string; // `${vatLieu}|${day}|${rong}|${dai}`
  vatLieu: string;
  day: number;
  rong: number;
  dai: number;
  planIds: string[];
  tongSoTamYeuCau: number; // tổng số tấm yêu cầu của cả nhóm
  soPhoiTon: number; // số phôi tồn thực tế kho nhập cho cả nhóm
  soTamCanXa: number; // = max(0, tongSoTamYeuCau - soPhoiTon)
  khoiLuongCuonYeuCau: number; // kg tổng nhóm sau khi trừ phôi tồn
  khoiLuongCuonXacNhan: number; // kg tổng đã xác nhận từ cuộn
  coilAllocations: CoilAllocation[]; // giữ chỗ nguyên tử theo nhóm
  ngayDuKienCuonVe: string; // dd/mm/yyyy hoặc ''
  trangThaiXacNhanCuon: CoilConfirmStatus;
  ghiChuKho?: string;
  thoiGianGiaCongDuKien: number; // giờ dự kiến gia công cả nhóm
  ngayYeuCauHoanThanh: string; // ngày yêu cầu sớm nhất trong nhóm (dd/mm/yyyy)
}

export interface CoilUsageHistoryItem {
  id: string;
  ngay: string;
  maLsx: string;
  maNhiemVu: string;
  khoiLuongSuDung: number; // kg
  khoiLuongHaoHut: number; // kg
  ghiChu?: string;
}

export type CoilStatus = 'Khả dụng' | 'Chưa về' | 'Đang sử dụng' | 'Hết cuộn';

export interface CoilInventoryItem {
  maCuon: string;
  vatLieu: string;
  day: number; // mm
  rong: number; // mm (khổ rộng cuộn)
  khoiLuongBanDau: number; // kg
  khoiLuongConLai: number; // kg
  khoiLuongDaGiu: number; // kg
  viTriCuon: string; // Ví dụ: Khu A - Kệ 01
  ngayCuonVe: string; // dd/mm/yyyy hoặc ''
  ngayDuKienCuonVe: string; // dd/mm/yyyy hoặc ''
  trangThai: CoilStatus;
  usageHistory: CoilUsageHistoryItem[];
}

export type GanttScheduleStatus =
  | 'planned' // Phân bổ dự kiến (Xanh dương)
  | 'confirmed' // Đã xác nhận phân bổ (Xanh lá)
  | 'waiting' // Chờ cuộn (Vàng cam)
  | 'running' // Đang gia công (Xanh lá đậm)
  | 'done'; // Hoàn thành (Xanh lá)

export interface GanttTask {
  id: string;
  taskCode: string;
  planId: string;
  maLsx: string;
  maNhom: string;
  machineId: string;
  date: string; // dd/mm/yyyy
  startHour: number; // số thực (ví dụ 7, 8.5, 13...)
  endHour: number; // số thực
  qty: number; // tấm cần xả
  status: GanttScheduleStatus;
  isConfirmed: boolean; // đã xác nhận phân bổ theo ngày (khóa không tự đổi)
  isDispatched: boolean; // đã đẩy sang quản lý gia công
  waitReason?: string; // lý do chờ cuộn nếu có
  // Thông tin mở rộng khi gộp kế hoạch phát sinh
  originalEndHour?: number;
  addedHours?: number;
  originalQty?: number;
  addedQty?: number;
  mergedLsxCodes?: string[];
}

export interface MachiningProgressEntry {
  id: string;
  thoiGian: string;
  soTamPhatSinh: number;
  ghiChu?: string;
}

export interface MachiningCoilActual {
  maCuon: string;
  khoiLuongTruocGiaCong: number; // kg trước khi gia công
  khoiLuongGiu: number; // kg được xác nhận cho nhiệm vụ
  khoiLuongSuDung: number; // kg thực tế sử dụng
  khoiLuongHaoHut: number; // kg hao hụt
}

export type BlankIssueStatus =
  | 'Chờ cấp'
  | 'Cấp một phần'
  | 'Đã cấp';

export interface BlankIssueRecord {
  id: string;
  maPhieuCap: string; // CP-001, CP-002...
  maNhom: string;
  maLsxList: string[];
  maCuon: string;
  soCuonCap: number; // mỗi bản ghi là 1 cuộn vật lý (1 cuộn)
  khoiLuongBanGiao: number; // kg còn lại của cuộn tại thời điểm bàn giao
  khoiLuongDuKien: number; // kg dự kiến sử dụng / giữ chỗ cho kế hoạch
  nguoiCap: string;
  thoiGianCap: string; // dd/mm/yyyy HH:mm
}

export type MachiningStatus =
  | 'Chờ thực hiện'
  | 'Đang gia công'
  | 'Đã hoàn thành';

export interface MachiningTaskItem {
  maNhiemVu: string;
  planId: string;
  maLsx: string;
  maNhom: string;
  machineId: string;
  tenMay: string;
  vatLieu: string;
  quyCach: string;
  soLuongCanXa: number; // tấm kế hoạch
  soLuongDaXa: number; // tấm thực tế đạt
  coilIds: string[];
  thoiGianGiaoViec: string; // dd/mm/yyyy · HH:mm–HH:mm
  trangThai: MachiningStatus;
  batDauThucTe?: string;
  ketThucThucTe?: string;
  coilActuals?: MachiningCoilActual[];
  haoHutTong?: number; // kg
  ghiChu?: string;
  issuedCoilIds?: string[]; // danh sách mã cuộn đã cấp từ Quản lý cấp phôi
  soCuonYeuCau?: number;
  soCuonDaCap?: number;
  trangThaiCapPhoi?: BlankIssueStatus;
  progressHistory: MachiningProgressEntry[];
  // Thông tin theo dõi gộp kế hoạch phát sinh & khối lượng thực tế/dự kiến
  soLuongBanDau?: number;
  soLuongBoSung?: number;
  mergedPlanIds?: string[];
  mergedLsxList?: Array<{
    planId: string;
    maLsx: string;
    vatLieu: string;
    quyCach: string;
    soLuong: number;
    khoiLuongKg: number;
    nguon: 'Ban đầu' | 'Bổ sung';
  }>;
  khoiLuongDaSuDungThucTe?: number; // kg thực tế đã sử dụng của cuộn đang chạy
  khoiLuongDuKienChuaXa?: number; // kg dự kiến cho phần chưa xả của kế hoạch ban đầu
  coCanhBaoBoSung?: boolean;
  boSungThongBaoText?: string;
}

export interface MachineCatalogItem {
  maMay: string;
  tenMay: string;
  doDayMin: number; // mm
  doDayMax: number; // mm
  khoRongMin: number; // mm
  khoRongMax: number; // mm
  chieuDaiMin: number; // mm
  chieuDaiMax: number; // mm
  tocDoXa: number; // m/phút
  nangLucMay: number; // tấm/giờ
  thoiGianChuanBi: number; // phút
  thoiGianThayCuon: number; // phút
  trangThai: 'Hoạt động' | 'Bảo trì';
}

export interface MaterialCatalogItem {
  maVatLieu: string;
  tenVatLieu: string;
  khoiLuongRieng: number; // kg/m³ (ví dụ 7850, 7930)
  donViTinh: string;
  moTa: string;
  trangThai: 'Hoạt động' | 'Tạm ngưng';
}

export interface ShiftConfigItem {
  maCa: string;
  tenCa: string;
  gioBatDau: string; // HH:mm
  gioKetThuc: string; // HH:mm
  khoangNghi: string; // HH:mm–HH:mm
  tongGioKhaDung: number; // giờ
  ngayLamViec: string;
  trangThai: 'Áp dụng' | 'Tạm ngưng';
}

export type SchedulingPriorityRule =
  | 'Ưu tiên gom quy cách liên tục'
  | 'Ưu tiên ngày yêu cầu gần nhất';

export interface MachiningParamsConfig {
  tyLeHaoHut: number; // %
  thoiGianChuanBiMacDinh: number; // phút
  thoiGianThayCuonMacDinh: number; // phút
  thoiGianDieuChinhQuyCach: number; // phút
  heSoTaiToiDa: number; // %
  quyTacUuTien: SchedulingPriorityRule;
  kiemTraThoiHan: boolean;
  chanChenGioNghi: boolean;
  batBuocDuCuon: boolean;
  batBuocKhopQuyCach: boolean;
}

export interface ErpState {
  plans: ProductionPlanItem[];
  specGroups: SpecGroupItem[];
  coils: CoilInventoryItem[];
  ganttTasks: GanttTask[];
  blankIssues: BlankIssueRecord[];
  machiningTasks: MachiningTaskItem[];
  machines: MachineCatalogItem[];
  materials: MaterialCatalogItem[];
  shifts: ShiftConfigItem[];
  machiningParams: MachiningParamsConfig;
  adjustmentHistory: AdjustmentHistoryItem[];
}
