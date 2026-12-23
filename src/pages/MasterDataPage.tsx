import { useState } from 'react';
import { Plus } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { CommonModal } from '../components/CommonModal';
import { DataTable, TableColumn } from '../components/DataTable';
import { FilterBar, FilterField } from '../components/FilterBar';
import { PageContainer, PageTab } from '../components/PageContainer';
import { Pagination } from '../components/Pagination';
import { StatusText } from '../components/StatusText';
import { useErp } from '../context/ErpContext';
import { formatDecimal, formatNumber } from '../data/initialState';
import {
  ConfigSubKey,
  MachineCatalogItem,
  MachiningParamsConfig,
  MaterialCatalogItem,
  SchedulingPriorityRule,
  ShiftConfigItem,
} from '../types/erp';

const CONFIG_TABS: PageTab[] = [
  { key: 'danh-muc-may', label: 'Danh mục chuyền' },
  { key: 'danh-muc-vat-lieu', label: 'Danh mục vật liệu' },
  { key: 'ca-lam-viec', label: 'Cấu hình ca làm việc' },
  { key: 'thong-so-gia-cong', label: 'Cấu hình thông số gia công' },
];

export function MasterDataPage() {
  const { configSub, setConfigSub } = useErp();

  return (
    <AppLayout pageTitle="Danh mục và cấu hình">
      <PageContainer
        tabs={CONFIG_TABS}
        activeTab={configSub}
        onTabChange={(k) => setConfigSub(k as ConfigSubKey)}
      >
        {configSub === 'danh-muc-may' && <MachinesTab />}
        {configSub === 'danh-muc-vat-lieu' && <MaterialsTab />}
        {configSub === 'ca-lam-viec' && <ShiftsTab />}
        {configSub === 'thong-so-gia-cong' && <ParamsTab />}
      </PageContainer>
    </AppLayout>
  );
}

/* ==================== 1. DANH MỤC MÁY ==================== */
function MachinesTab() {
  const { state, saveMachine } = useErp();
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<{
    item: MachineCatalogItem;
    isEdit: boolean;
  } | null>(null);

  const rows = state.machines.filter(
    (m) =>
      !search.trim() ||
      m.maMay.toLowerCase().includes(search.toLowerCase()) ||
      m.tenMay.toLowerCase().includes(search.toLowerCase())
  );

  const columns: TableColumn<MachineCatalogItem>[] = [
    {
      key: 'maMay',
      header: 'Mã chuyền',
      width: '92px',
      render: (r) => (
        <span className="font-bold text-[#17629C]">{r.maMay}</span>
      ),
    },
    { key: 'tenMay', header: 'Tên chuyền', width: '170px', render: (r) => r.tenMay },
    {
      key: 'day',
      header: 'Độ dày (mm)',
      align: 'center',
      width: '108px',
      render: (r) => (
        <span className="erp-tabular">
          {formatDecimal(r.doDayMin)} – {formatDecimal(r.doDayMax)}
        </span>
      ),
    },
    {
      key: 'rong',
      header: 'Khổ rộng (mm)',
      align: 'center',
      width: '116px',
      render: (r) => (
        <span className="erp-tabular">
          {r.khoRongMin} – {r.khoRongMax}
        </span>
      ),
    },
    {
      key: 'dai',
      header: 'Chiều dài (mm)',
      align: 'center',
      width: '118px',
      render: (r) => (
        <span className="erp-tabular">
          {r.chieuDaiMin} – {r.chieuDaiMax}
        </span>
      ),
    },
    {
      key: 'tocDoXa',
      header: 'Tốc độ xả',
      align: 'right',
      width: '96px',
      render: (r) => (
        <span className="erp-tabular">{r.tocDoXa} m/ph</span>
      ),
    },
    {
      key: 'nangLucMay',
      header: 'Năng lực chuyền',
      align: 'right',
      width: '115px',
      render: (r) => (
        <span className="erp-tabular font-semibold">
          {formatNumber(r.nangLucMay)} tấm/h
        </span>
      ),
    },
    {
      key: 'chuanBi',
      header: 'TG chuẩn bị',
      align: 'center',
      width: '98px',
      render: (r) => (
        <span className="erp-tabular">{r.thoiGianChuanBi} ph</span>
      ),
    },
    {
      key: 'thayCuon',
      header: 'TG thay cuộn',
      align: 'center',
      width: '102px',
      render: (r) => (
        <span className="erp-tabular">{r.thoiGianThayCuon} ph</span>
      ),
    },
    {
      key: 'trangThai',
      header: 'Trạng thái',
      align: 'center',
      width: '108px',
      render: (r) => (
        <StatusText
          tone={r.trangThai === 'Hoạt động' ? 'success' : 'warning'}
          compact
        >
          {r.trangThai}
        </StatusText>
      ),
    },
    {
      key: 'thaoTac',
      header: 'Thao tác',
      align: 'center',
      width: '84px',
      render: (r) => (
        <button
          type="button"
          className="erp-link-btn text-[13px]"
          onClick={() => setModal({ item: { ...r }, isEdit: true })}
        >
          Sửa
        </button>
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
            onClick={() =>
              setModal({
                isEdit: false,
                item: {
                  maMay: `CX0${state.machines.length + 1}`,
                  tenMay: '',
                  doDayMin: 0.5,
                  doDayMax: 3,
                  khoRongMin: 600,
                  khoRongMax: 1600,
                  chieuDaiMin: 1000,
                  chieuDaiMax: 4000,
                  tocDoXa: 30,
                  nangLucMay: 180,
                  thoiGianChuanBi: 20,
                  thoiGianThayCuon: 15,
                  trangThai: 'Hoạt động',
                },
              })
            }
          >
            <Plus className="h-[15px] w-[15px]" strokeWidth={2.2} />
            <span>Thêm chuyền</span>
          </button>
        }
      >
        <FilterField label="Tìm kiếm chuyền" width="260px">
          <input
            type="text"
            className="erp-input w-full"
            placeholder="Mã chuyền hoặc tên chuyền..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FilterField>
      </FilterBar>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.maMay}
        headerPadding="11px 8px"
        cellPadding="11px 8px"
      />
      <Pagination leftInfo={`Hiển thị ${rows.length} chuyền xả tấm`} />

      {modal && (
        <MachineModal
          initial={modal.item}
          isEdit={modal.isEdit}
          onClose={() => setModal(null)}
          onSave={(item) => {
            saveMachine(item, modal.isEdit);
            setModal(null);
          }}
        />
      )}
    </>
  );
}

function MachineModal({
  initial,
  isEdit,
  onClose,
  onSave,
}: {
  initial: MachineCatalogItem;
  isEdit: boolean;
  onClose: () => void;
  onSave: (m: MachineCatalogItem) => void;
}) {
  const [form, setForm] = useState<MachineCatalogItem>(initial);

  return (
    <CommonModal
      title={isEdit ? `Chỉnh sửa chuyền — ${initial.maMay}` : 'Thêm chuyền xả tấm'}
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
            onClick={() => {
              if (!form.maMay.trim() || !form.tenMay.trim()) return;
              onSave({ ...form, maMay: form.maMay.trim().toUpperCase() });
            }}
          >
            Lưu thông tin
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-[14px]">
        <FilterField label="Mã chuyền">
          <input
            className="erp-input w-full"
            readOnly={isEdit}
            value={form.maMay}
            onChange={(e) => setForm({ ...form, maMay: e.target.value })}
          />
        </FilterField>
        <FilterField label="Trạng thái hoạt động">
          <select
            className="erp-select w-full"
            value={form.trangThai}
            onChange={(e) =>
              setForm({
                ...form,
                trangThai: e.target.value as 'Hoạt động' | 'Bảo trì',
              })
            }
          >
            <option value="Hoạt động">Hoạt động</option>
            <option value="Bảo trì">Bảo trì</option>
          </select>
        </FilterField>
        <div className="col-span-2">
          <FilterField label="Tên chuyền">
            <input
              className="erp-input w-full"
              value={form.tenMay}
              onChange={(e) => setForm({ ...form, tenMay: e.target.value })}
            />
          </FilterField>
        </div>
        <FilterField label="Độ dày tối thiểu (mm)">
          <input
            type="number"
            step="0.1"
            className="erp-input erp-tabular w-full"
            value={form.doDayMin}
            onChange={(e) =>
              setForm({ ...form, doDayMin: Number(e.target.value) || 0 })
            }
          />
        </FilterField>
        <FilterField label="Độ dày tối đa (mm)">
          <input
            type="number"
            step="0.1"
            className="erp-input erp-tabular w-full"
            value={form.doDayMax}
            onChange={(e) =>
              setForm({ ...form, doDayMax: Number(e.target.value) || 0 })
            }
          />
        </FilterField>
        <FilterField label="Khổ rộng tối thiểu (mm)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={form.khoRongMin}
            onChange={(e) =>
              setForm({ ...form, khoRongMin: Number(e.target.value) || 0 })
            }
          />
        </FilterField>
        <FilterField label="Khổ rộng tối đa (mm)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={form.khoRongMax}
            onChange={(e) =>
              setForm({ ...form, khoRongMax: Number(e.target.value) || 0 })
            }
          />
        </FilterField>
        <FilterField label="Chiều dài tối thiểu (mm)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={form.chieuDaiMin}
            onChange={(e) =>
              setForm({ ...form, chieuDaiMin: Number(e.target.value) || 0 })
            }
          />
        </FilterField>
        <FilterField label="Chiều dài tối đa (mm)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={form.chieuDaiMax}
            onChange={(e) =>
              setForm({ ...form, chieuDaiMax: Number(e.target.value) || 0 })
            }
          />
        </FilterField>
        <FilterField label="Tốc độ xả (m/phút)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={form.tocDoXa}
            onChange={(e) =>
              setForm({ ...form, tocDoXa: Number(e.target.value) || 0 })
            }
          />
        </FilterField>
        <FilterField label="Năng lực chuyền (tấm/giờ)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={form.nangLucMay}
            onChange={(e) =>
              setForm({ ...form, nangLucMay: Number(e.target.value) || 0 })
            }
          />
        </FilterField>
        <FilterField label="Thời gian chuẩn bị (phút)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={form.thoiGianChuanBi}
            onChange={(e) =>
              setForm({
                ...form,
                thoiGianChuanBi: Number(e.target.value) || 0,
              })
            }
          />
        </FilterField>
        <FilterField label="Thời gian thay cuộn (phút)">
          <input
            type="number"
            className="erp-input erp-tabular w-full"
            value={form.thoiGianThayCuon}
            onChange={(e) =>
              setForm({
                ...form,
                thoiGianThayCuon: Number(e.target.value) || 0,
              })
            }
          />
        </FilterField>
      </div>
    </CommonModal>
  );
}

/* ==================== 2. DANH MỤC VẬT LIỆU ==================== */
function MaterialsTab() {
  const { state, saveMaterial } = useErp();
  const [modal, setModal] = useState<{
    item: MaterialCatalogItem;
    isEdit: boolean;
  } | null>(null);

  return (
    <>
      <FilterBar
        right={
          <button
            type="button"
            className="erp-btn-primary"
            onClick={() =>
              setModal({
                isEdit: false,
                item: {
                  maVatLieu: '',
                  tenVatLieu: '',
                  khoiLuongRieng: 7850,
                  donViTinh: 'kg',
                  moTa: '',
                  trangThai: 'Hoạt động',
                },
              })
            }
          >
            <Plus className="h-[15px] w-[15px]" strokeWidth={2.2} />
            <span>Thêm vật liệu</span>
          </button>
        }
      >
        <span className="text-[13px] text-[#64748B]">
          Khối lượng riêng được dùng trực tiếp để tính khối lượng cuộn yêu cầu tại phân hệ Quản lý kho.
        </span>
      </FilterBar>
      <DataTable
        columns={[
          {
            key: 'maVatLieu',
            header: 'Mã vật liệu',
            width: '120px',
            render: (r) => (
              <span className="font-bold text-[#17629C]">{r.maVatLieu}</span>
            ),
          },
          { key: 'tenVatLieu', header: 'Tên vật liệu', width: '230px', render: (r) => r.tenVatLieu },
          {
            key: 'klr',
            header: 'Khối lượng riêng',
            align: 'right',
            width: '135px',
            render: (r) => (
              <span className="erp-tabular font-semibold">
                {formatNumber(r.khoiLuongRieng)} kg/m³
              </span>
            ),
          },
          {
            key: 'dvt',
            header: 'Đơn vị tính',
            align: 'center',
            width: '100px',
            render: (r) => r.donViTinh,
          },
          { key: 'moTa', header: 'Mô tả', render: (r) => r.moTa || '—' },
          {
            key: 'trangThai',
            header: 'Trạng thái',
            align: 'center',
            width: '115px',
            render: (r) => (
              <StatusText
                tone={r.trangThai === 'Hoạt động' ? 'success' : 'neutral'}
                compact
              >
                {r.trangThai}
              </StatusText>
            ),
          },
          {
            key: 'thaoTac',
            header: 'Thao tác',
            align: 'center',
            width: '80px',
            render: (r) => (
              <button
                type="button"
                className="erp-link-btn text-[13px]"
                onClick={() => setModal({ item: { ...r }, isEdit: true })}
              >
                Sửa
              </button>
            ),
          },
        ]}
        rows={state.materials}
        rowKey={(r) => r.maVatLieu}
        headerPadding="11px 10px"
        cellPadding="11px 10px"
      />
      <Pagination leftInfo={`Hiển thị ${state.materials.length} vật liệu`} />

      {modal && (
        <MaterialModal
          initial={modal.item}
          isEdit={modal.isEdit}
          onClose={() => setModal(null)}
          onSave={(item) => {
            saveMaterial(item, modal.isEdit);
            setModal(null);
          }}
        />
      )}
    </>
  );
}

function MaterialModal({
  initial,
  isEdit,
  onClose,
  onSave,
}: {
  initial: MaterialCatalogItem;
  isEdit: boolean;
  onClose: () => void;
  onSave: (m: MaterialCatalogItem) => void;
}) {
  const [form, setForm] = useState<MaterialCatalogItem>(initial);

  return (
    <CommonModal
      title={isEdit ? `Chỉnh sửa vật liệu — ${initial.maVatLieu}` : 'Thêm vật liệu mới'}
      width={540}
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
              if (!form.maVatLieu.trim() || !form.tenVatLieu.trim()) return;
              onSave({
                ...form,
                maVatLieu: form.maVatLieu.trim().toUpperCase(),
              });
            }}
          >
            Lưu thông tin
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-[14px]">
        <FilterField label="Mã vật liệu">
          <input
            className="erp-input w-full"
            readOnly={isEdit}
            value={form.maVatLieu}
            onChange={(e) => setForm({ ...form, maVatLieu: e.target.value })}
          />
        </FilterField>
        <FilterField label="Trạng thái">
          <select
            className="erp-select w-full"
            value={form.trangThai}
            onChange={(e) =>
              setForm({
                ...form,
                trangThai: e.target.value as 'Hoạt động' | 'Tạm ngưng',
              })
            }
          >
            <option value="Hoạt động">Hoạt động</option>
            <option value="Tạm ngưng">Tạm ngưng</option>
          </select>
        </FilterField>
        <div className="col-span-2">
          <FilterField label="Tên vật liệu">
            <input
              className="erp-input w-full"
              value={form.tenVatLieu}
              onChange={(e) => setForm({ ...form, tenVatLieu: e.target.value })}
            />
          </FilterField>
        </div>
        <FilterField label="Khối lượng riêng (kg/m³)">
          <input
            type="number"
            step="10"
            className="erp-input erp-tabular w-full"
            value={form.khoiLuongRieng}
            onChange={(e) =>
              setForm({
                ...form,
                khoiLuongRieng: Number(e.target.value) || 7850,
              })
            }
          />
        </FilterField>
        <FilterField label="Đơn vị tính">
          <input
            className="erp-input w-full"
            value={form.donViTinh}
            onChange={(e) => setForm({ ...form, donViTinh: e.target.value })}
          />
        </FilterField>
        <div className="col-span-2">
          <FilterField label="Mô tả">
            <textarea
              rows={2}
              className="w-full resize-none border px-[12px] py-[8px] text-[14px] outline-none focus:border-[#17629C]"
              style={{
                borderColor: '#DCE4ED',
                borderRadius: '5px',
                color: '#334155',
              }}
              value={form.moTa}
              onChange={(e) => setForm({ ...form, moTa: e.target.value })}
            />
          </FilterField>
        </div>
      </div>
    </CommonModal>
  );
}

/* ==================== 3. CẤU HÌNH CA LÀM VIỆC ==================== */
function ShiftsTab() {
  const { state, saveShift } = useErp();
  const [modal, setModal] = useState<{
    item: ShiftConfigItem;
    isEdit: boolean;
  } | null>(null);

  return (
    <>
      <FilterBar
        right={
          <button
            type="button"
            className="erp-btn-primary"
            onClick={() =>
              setModal({
                isEdit: false,
                item: {
                  maCa: `CA0${state.shifts.length + 1}`,
                  tenCa: '',
                  gioBatDau: '07:00',
                  gioKetThuc: '16:00',
                  khoangNghi: '12:00–13:00',
                  tongGioKhaDung: 8,
                  ngayLamViec: 'Thứ 2 – Thứ 6',
                  trangThai: 'Áp dụng',
                },
              })
            }
          >
            <Plus className="h-[15px] w-[15px]" strokeWidth={2.2} />
            <span>Thêm ca</span>
          </button>
        }
      >
        <span className="text-[13px] text-[#64748B]">
          Khung giờ nghỉ trưa được đánh dấu màu xám trên lịch Gantt và không cho phép chèn nhiệm vụ.
        </span>
      </FilterBar>
      <DataTable
        columns={[
          { key: 'tenCa', header: 'Tên ca', render: (r) => <span className="font-semibold text-[#193F63]">{r.tenCa}</span> },
          {
            key: 'batDau',
            header: 'Giờ bắt đầu',
            align: 'center',
            render: (r) => <span className="erp-tabular">{r.gioBatDau}</span>,
          },
          {
            key: 'ketThuc',
            header: 'Giờ kết thúc',
            align: 'center',
            render: (r) => <span className="erp-tabular">{r.gioKetThuc}</span>,
          },
          {
            key: 'nghi',
            header: 'Khoảng thời gian nghỉ',
            align: 'center',
            render: (r) => <span className="erp-tabular">{r.khoangNghi}</span>,
          },
          {
            key: 'tongGio',
            header: 'Tổng TG khả dụng',
            align: 'center',
            render: (r) => (
              <span className="erp-tabular font-semibold text-[#17629C]">
                {r.tongGioKhaDung} giờ
              </span>
            ),
          },
          { key: 'ngay', header: 'Ngày làm việc', render: (r) => r.ngayLamViec },
          {
            key: 'st',
            header: 'Trạng thái',
            align: 'center',
            render: (r) => (
              <StatusText
                tone={r.trangThai === 'Áp dụng' ? 'success' : 'neutral'}
                compact
              >
                {r.trangThai}
              </StatusText>
            ),
          },
          {
            key: 'thaoTac',
            header: 'Thao tác',
            align: 'center',
            render: (r) => (
              <button
                type="button"
                className="erp-link-btn text-[13px]"
                onClick={() => setModal({ item: { ...r }, isEdit: true })}
              >
                Sửa
              </button>
            ),
          },
        ]}
        rows={state.shifts}
        rowKey={(r) => r.maCa}
        headerPadding="11px 10px"
        cellPadding="11px 10px"
      />
      <Pagination leftInfo={`Hiển thị ${state.shifts.length} ca làm việc`} />

      {modal && (
        <ShiftModal
          initial={modal.item}
          isEdit={modal.isEdit}
          onClose={() => setModal(null)}
          onSave={(item) => {
            saveShift(item, modal.isEdit);
            setModal(null);
          }}
        />
      )}
    </>
  );
}

function ShiftModal({
  initial,
  isEdit,
  onClose,
  onSave,
}: {
  initial: ShiftConfigItem;
  isEdit: boolean;
  onClose: () => void;
  onSave: (s: ShiftConfigItem) => void;
}) {
  const [form, setForm] = useState<ShiftConfigItem>(initial);

  return (
    <CommonModal
      title={isEdit ? `Chỉnh sửa ca — ${initial.tenCa}` : 'Thêm ca làm việc'}
      width={540}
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
              if (!form.tenCa.trim()) return;
              onSave(form);
            }}
          >
            Lưu thông tin
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-[14px]">
        <div className="col-span-2">
          <FilterField label="Tên ca">
            <input
              className="erp-input w-full"
              value={form.tenCa}
              onChange={(e) => setForm({ ...form, tenCa: e.target.value })}
            />
          </FilterField>
        </div>
        <FilterField label="Giờ bắt đầu">
          <input
            className="erp-input erp-tabular w-full"
            value={form.gioBatDau}
            onChange={(e) => setForm({ ...form, gioBatDau: e.target.value })}
          />
        </FilterField>
        <FilterField label="Giờ kết thúc">
          <input
            className="erp-input erp-tabular w-full"
            value={form.gioKetThuc}
            onChange={(e) => setForm({ ...form, gioKetThuc: e.target.value })}
          />
        </FilterField>
        <FilterField label="Khoảng thời gian nghỉ">
          <input
            className="erp-input erp-tabular w-full"
            value={form.khoangNghi}
            onChange={(e) => setForm({ ...form, khoangNghi: e.target.value })}
          />
        </FilterField>
        <FilterField label="Tổng thời gian khả dụng (giờ)">
          <input
            type="number"
            step="0.5"
            className="erp-input erp-tabular w-full"
            value={form.tongGioKhaDung}
            onChange={(e) =>
              setForm({
                ...form,
                tongGioKhaDung: Number(e.target.value) || 0,
              })
            }
          />
        </FilterField>
        <FilterField label="Ngày làm việc">
          <input
            className="erp-input w-full"
            value={form.ngayLamViec}
            onChange={(e) => setForm({ ...form, ngayLamViec: e.target.value })}
          />
        </FilterField>
        <FilterField label="Trạng thái">
          <select
            className="erp-select w-full"
            value={form.trangThai}
            onChange={(e) =>
              setForm({
                ...form,
                trangThai: e.target.value as 'Áp dụng' | 'Tạm ngưng',
              })
            }
          >
            <option value="Áp dụng">Áp dụng</option>
            <option value="Tạm ngưng">Tạm ngưng</option>
          </select>
        </FilterField>
      </div>
    </CommonModal>
  );
}

/* ==================== 4. CẤU HÌNH THÔNG SỐ GIA CÔNG ==================== */
function ParamsTab() {
  const { state, updateMachiningParams } = useErp();
  const [form, setForm] = useState<MachiningParamsConfig>(state.machiningParams);

  return (
    <div className="flex flex-col gap-[18px] p-[20px]">
      <section className="flex flex-col gap-[12px]">
        <h3 className="m-0 text-[15px] font-semibold text-[#193F63]">
          Thông số tính khối lượng cuộn và tải chuyền
        </h3>
        <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 lg:grid-cols-3">
          <FilterField label="Tỷ lệ hao hụt (%)">
            <input
              type="number"
              step="0.1"
              min={0}
              className="erp-input erp-tabular w-full font-semibold"
              value={form.tyLeHaoHut}
              onChange={(e) =>
                setForm({ ...form, tyLeHaoHut: Number(e.target.value) || 0 })
              }
            />
          </FilterField>
          <FilterField label="Thời gian chuẩn bị chuyền (phút)">
            <input
              type="number"
              min={0}
              className="erp-input erp-tabular w-full font-semibold"
              value={form.thoiGianChuanBiMacDinh}
              onChange={(e) =>
                setForm({
                  ...form,
                  thoiGianChuanBiMacDinh: Number(e.target.value) || 0,
                })
              }
            />
          </FilterField>
          <FilterField label="Thời gian thay cuộn (phút)">
            <input
              type="number"
              min={0}
              className="erp-input erp-tabular w-full font-semibold"
              value={form.thoiGianThayCuonMacDinh}
              onChange={(e) =>
                setForm({
                  ...form,
                  thoiGianThayCuonMacDinh: Number(e.target.value) || 0,
                })
              }
            />
          </FilterField>
          <FilterField label="Thời gian điều chỉnh quy cách (phút)">
            <input
              type="number"
              min={0}
              className="erp-input erp-tabular w-full font-semibold"
              value={form.thoiGianDieuChinhQuyCach}
              onChange={(e) =>
                setForm({
                  ...form,
                  thoiGianDieuChinhQuyCach: Number(e.target.value) || 0,
                })
              }
            />
          </FilterField>
          <FilterField label="Ngưỡng tải chuyền tối đa (%)">
            <input
              type="number"
              min={50}
              max={100}
              className="erp-input erp-tabular w-full font-semibold"
              value={form.heSoTaiToiDa}
              onChange={(e) =>
                setForm({
                  ...form,
                  heSoTaiToiDa: Number(e.target.value) || 95,
                })
              }
            />
          </FilterField>
          <FilterField label="Quy tắc ưu tiên lập lịch">
            <select
              className="erp-select w-full font-semibold"
              value={form.quyTacUuTien}
              onChange={(e) =>
                setForm({
                  ...form,
                  quyTacUuTien: e.target.value as SchedulingPriorityRule,
                })
              }
            >
              <option value="Ưu tiên gom quy cách liên tục">
                Ưu tiên gom quy cách liên tục
              </option>
              <option value="Ưu tiên ngày yêu cầu gần nhất">
                Ưu tiên ngày yêu cầu gần nhất
              </option>
            </select>
          </FilterField>
        </div>
      </section>

      <section className="flex flex-col gap-[10px]">
        <h3 className="m-0 text-[15px] font-semibold text-[#193F63]">
          Điều kiện kiểm tra khi phân bổ kế hoạch
        </h3>
        <div
          className="grid grid-cols-1 gap-[12px] border p-[14px] sm:grid-cols-2"
          style={{
            borderColor: '#DCE4ED',
            backgroundColor: '#F8FAFC',
            borderRadius: '6px',
          }}
        >
          <label className="flex cursor-pointer items-center gap-[10px] text-[14px] text-[#334155]">
            <input
              type="checkbox"
              checked={form.batBuocDuCuon}
              onChange={(e) =>
                setForm({ ...form, batBuocDuCuon: e.target.checked })
              }
            />
            <span>Bắt buộc lệnh sản xuất đã xác nhận đủ cuộn</span>
          </label>
          <label className="flex cursor-pointer items-center gap-[10px] text-[14px] text-[#334155]">
            <input
              type="checkbox"
              checked={form.batBuocKhopQuyCach}
              onChange={(e) =>
                setForm({ ...form, batBuocKhopQuyCach: e.target.checked })
              }
            />
            <span>Bắt buộc chuyền đáp ứng độ dày và khổ rộng</span>
          </label>
          <label className="flex cursor-pointer items-center gap-[10px] text-[14px] text-[#334155]">
            <input
              type="checkbox"
              checked={form.chanChenGioNghi}
              onChange={(e) =>
                setForm({ ...form, chanChenGioNghi: e.target.checked })
              }
            />
            <span>Chặn chèn và kéo thả nhiệm vụ vào giờ nghỉ trưa</span>
          </label>
          <label className="flex cursor-pointer items-center gap-[10px] text-[14px] text-[#334155]">
            <input
              type="checkbox"
              checked={form.kiemTraThoiHan}
              onChange={(e) =>
                setForm({ ...form, kiemTraThoiHan: e.target.checked })
              }
            />
            <span>Kiểm tra không vượt quá ngày yêu cầu của kế hoạch</span>
          </label>
        </div>
      </section>

      <div className="flex items-center justify-end">
        <button
          type="button"
          className="erp-btn-primary"
          onClick={() => updateMachiningParams(form)}
        >
          Lưu cấu hình thông số
        </button>
      </div>
    </div>
  );
}
