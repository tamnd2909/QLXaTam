import { AlertTriangle, CheckCircle2, Info, Loader2 } from 'lucide-react';
import {
  EmergentMergeCandidate,
  EmergentMergeFailure,
} from '../context/ErpContext';
import { formatDecimal, formatNumber } from '../data/initialState';
import { AdjustmentHistoryItem, ProductionPlanItem } from '../types/erp';
import { formatHourFloat } from '../utils/planningEngine';
import { CommonModal } from './CommonModal';
import { StatusText } from './StatusText';

function formatHoursVi(hours: number): string {
  const totalMin = Math.round(hours * 60);
  if (totalMin < 60) return `${totalMin} phút`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
}

export interface EmergentPlanDecisionModalProps {
  date: string;
  plans: ProductionPlanItem[];
  isChecking: boolean;
  onDefer: () => void;
  onSlitNow: () => void;
  onClose: () => void;
}

export function EmergentPlanDecisionModal({
  date,
  plans,
  isChecking,
  onDefer,
  onSlitNow,
  onClose,
}: EmergentPlanDecisionModalProps) {
  const totalSheets = plans.reduce((s, p) => s + p.soLuongYeuCau, 0);
  const totalKg = plans.reduce((s, p) => s + p.khoiLuongCuonYeuCau, 0);

  return (
    <CommonModal
      title="XỬ LÝ KẾ HOẠCH PHÁT SINH"
      width={920}
      noShadow
      onClose={isChecking ? () => {} : onClose}
      footer={
        <>
          <button
            type="button"
            disabled={isChecking}
            onClick={onDefer}
            className="h-[36px] rounded-[5px] border px-[16px] text-[13px] font-medium hover:bg-[#F8FAFC] disabled:opacity-50"
            style={{
              backgroundColor: '#FFFFFF',
              borderColor: '#C4D0DE',
              color: '#334155',
              cursor: isChecking ? 'not-allowed' : 'pointer',
            }}
          >
            Đưa vào đợt xả sau
          </button>
          <button
            type="button"
            disabled={isChecking}
            onClick={onSlitNow}
            className="flex h-[36px] items-center gap-[8px] rounded-[5px] border-0 px-[18px] text-[13px] font-semibold text-white hover:opacity-95 disabled:opacity-75"
            style={{
              backgroundColor: '#17629C',
              cursor: isChecking ? 'wait' : 'pointer',
            }}
          >
            {isChecking && <Loader2 className="h-[15px] w-[15px] animate-spin" />}
            {isChecking ? 'Đang kiểm tra cuộn & chuyền...' : 'Xả ngay'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-[16px]">
        <div
          className="flex items-start gap-[10px] rounded-[6px] border px-[14px] py-[11px]"
          style={{
            backgroundColor: '#E7F0FA',
            borderColor: '#BFD6EE',
            color: '#193F63',
          }}
        >
          <Info className="mt-[1px] h-[18px] w-[18px] shrink-0" style={{ color: '#17629C' }} />
          <div className="text-[13.5px] leading-[1.45]">
            <span className="font-semibold">
              Ngày sản xuất {date} đã được xác nhận phân bổ.
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-[6px] border" style={{ borderColor: '#DCE4ED' }}>
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr style={{ backgroundColor: '#1F4B73', color: '#FFFFFF' }}>
                <th className="px-[12px] py-[10px] font-semibold">Mã LSX</th>
                <th className="px-[12px] py-[10px] font-semibold">Vật liệu</th>
                <th className="px-[12px] py-[10px] text-right font-semibold">Độ dày (mm)</th>
                <th className="px-[12px] py-[10px] text-right font-semibold">Chiều rộng (mm)</th>
                <th className="px-[12px] py-[10px] text-right font-semibold">Chiều dài (mm)</th>
                <th className="px-[12px] py-[10px] text-right font-semibold">Số lượng yêu cầu (tấm)</th>
                <th className="px-[12px] py-[10px] text-right font-semibold">Khối lượng yêu cầu (kg)</th>
                <th className="px-[12px] py-[10px] text-center font-semibold">Ngày sản xuất</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p, idx) => (
                <tr
                  key={p.id}
                  style={{
                    backgroundColor: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
                    borderTop: '1px solid #E4EAF0',
                  }}
                >
                  <td className="px-[12px] py-[9px] font-semibold" style={{ color: '#17629C' }}>
                    {p.maLsx}
                  </td>
                  <td className="px-[12px] py-[9px] font-medium" style={{ color: '#1E293B' }}>
                    {p.vatLieu}
                  </td>
                  <td className="px-[12px] py-[9px] text-right" style={{ color: '#334155' }}>
                    {formatDecimal(p.day)}
                  </td>
                  <td className="px-[12px] py-[9px] text-right" style={{ color: '#334155' }}>
                    {formatNumber(p.rong)}
                  </td>
                  <td className="px-[12px] py-[9px] text-right" style={{ color: '#334155' }}>
                    {formatNumber(p.dai)}
                  </td>
                  <td className="px-[12px] py-[9px] text-right font-semibold" style={{ color: '#1E293B' }}>
                    {formatNumber(p.soLuongYeuCau)}
                  </td>
                  <td className="px-[12px] py-[9px] text-right font-semibold" style={{ color: '#1E293B' }}>
                    {formatNumber(p.khoiLuongCuonYeuCau)}
                  </td>
                  <td className="px-[12px] py-[9px] text-center" style={{ color: '#334155' }}>
                    {p.ngayYeuCau}
                  </td>
                </tr>
              ))}
            </tbody>
            {plans.length > 1 && (
              <tfoot>
                <tr style={{ backgroundColor: '#F1F5F9', borderTop: '1px solid #CBD5E1' }}>
                  <td colSpan={5} className="px-[12px] py-[8px] font-semibold" style={{ color: '#193F63' }}>
                    Tổng cộng ({plans.length} kế hoạch phát sinh)
                  </td>
                  <td className="px-[12px] py-[8px] text-right font-bold" style={{ color: '#193F63' }}>
                    {formatNumber(totalSheets)}
                  </td>
                  <td className="px-[12px] py-[8px] text-right font-bold" style={{ color: '#193F63' }}>
                    {formatNumber(totalKg)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <div
          className="rounded-[6px] border px-[16px] py-[14px] text-center"
          style={{
            backgroundColor: '#FFFBEB',
            borderColor: '#F3D2A2',
          }}
        >
          <p className="m-0 text-[15px] font-bold" style={{ color: '#8C5E14' }}>
            Bạn có muốn xả ngay trong đợt xả hiện tại không?
          </p>
        </div>

        {isChecking && (
          <div
            className="flex items-center justify-center gap-[8px] rounded-[6px] border px-[14px] py-[10px] text-[13px]"
            style={{
              backgroundColor: '#F8FAFC',
              borderColor: '#DCE4ED',
              color: '#17629C',
            }}
          >
            <Loader2 className="h-[16px] w-[16px] animate-spin" />
            Hệ thống đang tự động kiểm tra các chuyền, cuộn đang gia công và khung giờ trống...
          </div>
        )}
      </div>
    </CommonModal>
  );
}

export interface CoilUsageDiagramProps {
  title?: string;
  coilInitialKg: number;
  usedKg: number;
  unSlitKg: number;
  emergentKg?: number;
  leftoverKg: number;
  label: string;
}

export function CoilStackedBarRow({
  coilInitialKg,
  usedKg,
  unSlitKg,
  emergentKg = 0,
  leftoverKg,
  label,
}: CoilUsageDiagramProps) {
  const denom = Math.max(
    1,
    coilInitialKg > 0 ? coilInitialKg : usedKg + unSlitKg + emergentKg + leftoverKg
  );
  const segs = [
    {
      key: 'used',
      name: 'Đã gia công',
      kg: Math.max(0, usedKg),
      color: '#17629C',
      textColor: '#FFFFFF',
    },
    {
      key: 'unslit',
      name: 'Chưa gia công',
      kg: Math.max(0, unSlitKg),
      color: '#19805D',
      textColor: '#FFFFFF',
    },
    {
      key: 'emergent',
      name: 'Kế hoạch phát sinh',
      kg: Math.max(0, emergentKg),
      color: '#E0862B',
      textColor: '#FFFFFF',
    },
    {
      key: 'leftover',
      name: 'Cuộn còn thừa',
      kg: Math.max(0, leftoverKg),
      color: '#CBD5E1',
      textColor: '#1E293B',
    },
  ];

  return (
    <div className="flex flex-col gap-[5px]">
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="font-semibold" style={{ color: '#193F63' }}>
          {label}
        </span>
        <span style={{ color: '#64748B' }}>
          Tổng cuộn: <strong style={{ color: '#1E293B' }}>{formatNumber(denom)} kg</strong>
        </span>
      </div>
      <div
        className="flex h-[32px] w-full overflow-hidden rounded-[5px] border"
        style={{ borderColor: '#C4D0DE', backgroundColor: '#F1F5F9' }}
      >
        {segs
          .filter((s) => s.kg > 0)
          .map((s) => {
            const pct = (s.kg / denom) * 100;
            return (
              <div
                key={s.key}
                title={`${s.name}: ${formatNumber(s.kg)} kg (${pct.toFixed(1)}%)`}
                className="flex h-full items-center justify-center overflow-hidden whitespace-nowrap px-[4px] text-[11px] font-semibold"
                style={{
                  width: `${pct}%`,
                  backgroundColor: s.color,
                  color: s.textColor,
                  borderRight: '1px solid rgba(255,255,255,0.45)',
                }}
              >
                {pct >= 12 ? `${pct.toFixed(1)}%` : ''}
              </div>
            );
          })}
      </div>
      <div className="flex flex-wrap gap-x-[16px] gap-y-[4px] text-[11.5px]" style={{ color: '#475569' }}>
        {segs
          .filter((s) => s.kg > 0 || s.key !== 'emergent')
          .map((s) => {
            const pct = (s.kg / denom) * 100;
            return (
              <span key={s.key} className="inline-flex items-center gap-[5px]">
                <span
                  className="inline-block h-[10px] w-[10px] rounded-[2px]"
                  style={{ backgroundColor: s.color }}
                />
                <span>
                  {s.name}: <strong>{formatNumber(s.kg)} kg</strong> ({pct.toFixed(1)}%)
                </span>
              </span>
            );
          })}
      </div>
    </div>
  );
}

export interface MergeConfirmModalProps {
  candidate: EmergentMergeCandidate;
  onDefer: () => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function MergeConfirmModal({
  candidate: c,
  onDefer,
  onConfirm,
  onClose,
}: MergeConfirmModalProps) {
  const rows: Array<{
    label: string;
    before: string;
    after: string;
    changed: boolean;
    tone?: 'blue' | 'orange';
  }> = [
    {
      label: 'Tổng số tấm kế hoạch',
      before: `${formatNumber(c.oldTotalSheets)} tấm`,
      after: `${formatNumber(c.newTotalSheets)} tấm`,
      changed: true,
      tone: 'blue',
    },
    {
      label: 'Số tấm đã xả',
      before: `${formatNumber(c.doneSheets)} tấm`,
      after: `${formatNumber(c.doneSheets)} tấm`,
      changed: false,
    },
    {
      label: 'Số tấm còn phải xả',
      before: `${formatNumber(c.oldRemainingSheets)} tấm`,
      after: `${formatNumber(c.newRemainingSheets)} tấm`,
      changed: true,
      tone: 'blue',
    },
    {
      label: 'Số tấm phát sinh',
      before: '0 tấm',
      after: `+${formatNumber(c.emergentSheets)} tấm`,
      changed: true,
      tone: 'orange',
    },
    {
      label: 'Khối lượng cuộn còn lại',
      before: `${formatNumber(c.coilRemainingKg)} kg`,
      after: `${formatNumber(c.coilRemainingKg)} kg`,
      changed: false,
    },
    {
      label: 'Khối lượng dự kiến sử dụng',
      before: `${formatNumber(c.unSlitPlannedKg)} kg`,
      after: `${formatNumber(c.newPlannedUseKg)} kg`,
      changed: true,
      tone: 'orange',
    },
    {
      label: 'Khối lượng còn thừa dự kiến',
      before: `${formatNumber(c.oldExpectedLeftoverKg)} kg`,
      after: `${formatNumber(c.newExpectedLeftoverKg)} kg`,
      changed: true,
      tone: 'blue',
    },
    {
      label: 'Thời gian gia công còn lại',
      before: formatHoursVi(c.oldRemainingHours),
      after: formatHoursVi(c.newRemainingHours),
      changed: true,
      tone: 'orange',
    },
    {
      label: 'Thời gian hoàn thành dự kiến',
      before: `${c.date} · ${formatHourFloat(c.oldEndHour)}`,
      after: `${c.date} · ${formatHourFloat(c.newEndHour)} (+${formatHoursVi(c.addedHours)})`,
      changed: true,
      tone: 'orange',
    },
  ];

  return (
    <CommonModal
      title="XÁC NHẬN GỘP KẾ HOẠCH"
      width={980}
      noShadow
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onDefer}
            className="h-[36px] rounded-[5px] border px-[16px] text-[13px] font-medium hover:bg-[#F8FAFC]"
            style={{
              backgroundColor: '#FFFFFF',
              borderColor: '#C4D0DE',
              color: '#334155',
              cursor: 'pointer',
            }}
          >
            Đưa vào đợt xả sau
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-[36px] rounded-[5px] border-0 px-[18px] text-[13px] font-semibold text-white hover:opacity-95"
            style={{ backgroundColor: '#17629C', cursor: 'pointer' }}
          >
            Xác nhận gộp
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-[16px]">
        <div
          className="flex items-center gap-[10px] rounded-[6px] border px-[14px] py-[11px]"
          style={{
            backgroundColor: '#E8F6F0',
            borderColor: '#B5DEC9',
            color: '#145A41',
          }}
        >
          <CheckCircle2 className="h-[18px] w-[18px] shrink-0" style={{ color: '#19805D' }} />
          <span className="text-[13.5px] font-semibold">
            Cuộn đang chạy đáp ứng kế hoạch phát sinh.
          </span>
        </div>

        {/* 1. Thông tin đợt xả hiện tại */}
        <section className="rounded-[6px] border" style={{ borderColor: '#DCE4ED' }}>
          <div
            className="flex items-center gap-[8px] border-b px-[14px] py-[9px]"
            style={{ backgroundColor: '#F8FAFC', borderColor: '#E4EAF0' }}
          >
            <span
              className="inline-flex h-[20px] w-[22px] items-center justify-center rounded-[3px] text-[11px] font-bold text-white"
              style={{ backgroundColor: '#1F4B73' }}
            >
              01
            </span>
            <h3 className="m-0 text-[13.5px] font-bold" style={{ color: '#193F63' }}>
              Thông tin đợt xả hiện tại
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-[12px] p-[14px] md:grid-cols-3">
            {[
              { label: 'Mã giao việc', value: c.targetTaskCode, color: '#17629C' },
              { label: 'Chuyền gia công', value: c.tenMay },
              { label: 'Mã cuộn', value: c.coilCode, color: '#17629C' },
              { label: 'Vật liệu', value: c.vatLieu },
              { label: 'Quy cách', value: `${c.quyCach} mm` },
              { label: 'Trạng thái đang gia công', value: 'Đang gia công', isStatus: true },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-[5px] border px-[12px] py-[8px]"
                style={{ backgroundColor: '#FAFCFE', borderColor: '#E4EAF0' }}
              >
                <div className="text-[11.5px]" style={{ color: '#64748B' }}>
                  {item.label}
                </div>
                <div className="mt-[2px] text-[13.5px] font-bold" style={{ color: item.color ?? '#1E293B' }}>
                  {item.isStatus ? (
                    <StatusText tone="info" compact>
                      Đang gia công
                    </StatusText>
                  ) : (
                    item.value
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2. Danh sách kế hoạch phát sinh */}
        <section className="rounded-[6px] border" style={{ borderColor: '#DCE4ED' }}>
          <div
            className="flex items-center gap-[8px] border-b px-[14px] py-[9px]"
            style={{ backgroundColor: '#F8FAFC', borderColor: '#E4EAF0' }}
          >
            <span
              className="inline-flex h-[20px] w-[22px] items-center justify-center rounded-[3px] text-[11px] font-bold text-white"
              style={{ backgroundColor: '#1F4B73' }}
            >
              02
            </span>
            <h3 className="m-0 text-[13.5px] font-bold" style={{ color: '#193F63' }}>
              Danh sách kế hoạch phát sinh
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr style={{ backgroundColor: '#F1F5F9', color: '#334155', borderBottom: '1px solid #DCE4ED' }}>
                  <th className="px-[12px] py-[8px] text-center font-semibold">STT</th>
                  <th className="px-[12px] py-[8px] font-semibold">Mã LSX</th>
                  <th className="px-[12px] py-[8px] font-semibold">Vật liệu</th>
                  <th className="px-[12px] py-[8px] font-semibold">Quy cách phôi (Dày × Rộng × Dài)</th>
                  <th className="px-[12px] py-[8px] text-right font-semibold">Số lượng tấm</th>
                  <th className="px-[12px] py-[8px] text-right font-semibold">Khối lượng yêu cầu (kg)</th>
                </tr>
              </thead>
              <tbody>
                {c.plans.map((p, idx) => (
                  <tr key={p.id} style={{ borderTop: idx > 0 ? '1px solid #E4EAF0' : undefined }}>
                    <td className="px-[12px] py-[8px] text-center" style={{ color: '#64748B' }}>
                      {idx + 1}
                    </td>
                    <td className="px-[12px] py-[8px] font-semibold" style={{ color: '#17629C' }}>
                      {p.maLsx}
                    </td>
                    <td className="px-[12px] py-[8px]">{p.vatLieu}</td>
                    <td className="px-[12px] py-[8px]">
                      {`${formatDecimal(p.day)} × ${formatNumber(p.rong)} × ${formatNumber(p.dai)} mm`}
                    </td>
                    <td className="px-[12px] py-[8px] text-right font-semibold">
                      {formatNumber(p.soLuongYeuCau)}
                    </td>
                    <td className="px-[12px] py-[8px] text-right font-semibold">
                      {formatNumber(p.khoiLuongCuonYeuCau)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. So sánh trước và sau khi gộp */}
        <section className="rounded-[6px] border" style={{ borderColor: '#DCE4ED' }}>
          <div
            className="flex items-center gap-[8px] border-b px-[14px] py-[9px]"
            style={{ backgroundColor: '#F8FAFC', borderColor: '#E4EAF0' }}
          >
            <span
              className="inline-flex h-[20px] w-[22px] items-center justify-center rounded-[3px] text-[11px] font-bold text-white"
              style={{ backgroundColor: '#1F4B73' }}
            >
              03
            </span>
            <h3 className="m-0 text-[13.5px] font-bold" style={{ color: '#193F63' }}>
              So sánh trước và sau khi gộp
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr style={{ backgroundColor: '#F1F5F9', color: '#334155', borderBottom: '1px solid #DCE4ED' }}>
                  <th className="px-[14px] py-[8px] font-semibold">Thông số</th>
                  <th className="px-[14px] py-[8px] text-right font-semibold">Trước khi gộp</th>
                  <th className="px-[14px] py-[8px] text-right font-semibold">Sau khi gộp</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label} style={{ borderTop: '1px solid #E4EAF0' }}>
                    <td className="px-[14px] py-[8px]" style={{ color: '#334155' }}>
                      {r.label}
                    </td>
                    <td className="px-[14px] py-[8px] text-right font-medium" style={{ color: '#475569' }}>
                      {r.before}
                    </td>
                    <td
                      className="px-[14px] py-[8px] text-right font-bold"
                      style={{
                        backgroundColor: !r.changed
                          ? undefined
                          : r.tone === 'orange'
                          ? '#FFF4E5'
                          : '#E7F0FA',
                        color: !r.changed
                          ? '#1E293B'
                          : r.tone === 'orange'
                          ? '#B05A12'
                          : '#17629C',
                      }}
                    >
                      {r.after}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. Sơ đồ xả tấm dự kiến */}
        <section className="rounded-[6px] border" style={{ borderColor: '#DCE4ED' }}>
          <div
            className="flex items-center gap-[8px] border-b px-[14px] py-[9px]"
            style={{ backgroundColor: '#F8FAFC', borderColor: '#E4EAF0' }}
          >
            <span
              className="inline-flex h-[20px] w-[22px] items-center justify-center rounded-[3px] text-[11px] font-bold text-white"
              style={{ backgroundColor: '#1F4B73' }}
            >
              04
            </span>
            <h3 className="m-0 text-[13.5px] font-bold" style={{ color: '#193F63' }}>
              Sơ đồ xả tấm dự kiến
            </h3>
          </div>
          <div className="flex flex-col gap-[16px] p-[14px]">
            <CoilStackedBarRow
              label="Trước khi gộp"
              coilInitialKg={c.coilInitialKg}
              usedKg={c.usedWeightKg}
              unSlitKg={c.unSlitPlannedKg}
              emergentKg={0}
              leftoverKg={c.oldExpectedLeftoverKg}
            />
            <CoilStackedBarRow
              label="Sau khi gộp"
              coilInitialKg={c.coilInitialKg}
              usedKg={c.usedWeightKg}
              unSlitKg={c.unSlitPlannedKg}
              emergentKg={c.emergentWeightKg}
              leftoverKg={c.newExpectedLeftoverKg}
            />
          </div>
        </section>
      </div>
    </CommonModal>
  );
}

export interface MergeIneligibleModalProps {
  failure: EmergentMergeFailure;
  onDefer: () => void;
  onClose: () => void;
}

export function MergeIneligibleModal({
  failure,
  onDefer,
  onClose,
}: MergeIneligibleModalProps) {
  return (
    <CommonModal
      title="KHÔNG ĐỦ ĐIỀU KIỆN GỘP KẾ HOẠCH"
      width={620}
      noShadow
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={onDefer}
          className="h-[36px] rounded-[5px] border-0 px-[18px] text-[13px] font-semibold text-white hover:opacity-95"
          style={{ backgroundColor: '#17629C', cursor: 'pointer' }}
        >
          Đưa vào đợt xả sau
        </button>
      }
    >
      <div className="flex flex-col gap-[14px]">
        <div
          className="flex items-start gap-[12px] rounded-[6px] border px-[14px] py-[13px]"
          style={{
            backgroundColor: '#FFFBEB',
            borderColor: '#F3D2A2',
            color: '#8C5E14',
          }}
        >
          <AlertTriangle
            className="mt-[1px] h-[22px] w-[22px] shrink-0"
            style={{ color: '#D97706' }}
          />
          <div className="flex flex-col gap-[4px]">
            <div className="text-[14px] font-bold">{failure.title}</div>
            <div className="text-[13px] leading-[1.45]">{failure.message}</div>
          </div>
        </div>

        <div
          className="grid grid-cols-2 gap-[10px] rounded-[6px] border p-[14px]"
          style={{ borderColor: '#DCE4ED', backgroundColor: '#FAFCFE' }}
        >
          <div>
            <div className="text-[11.5px]" style={{ color: '#64748B' }}>
              Mã cuộn
            </div>
            <div className="text-[13.5px] font-bold" style={{ color: '#193F63' }}>
              {failure.coilCode ?? '—'}
            </div>
          </div>
          <div>
            <div className="text-[11.5px]" style={{ color: '#64748B' }}>
              Chuyền gia công
            </div>
            <div className="text-[13.5px] font-bold" style={{ color: '#1E293B' }}>
              {failure.tenMay ?? '—'}
            </div>
          </div>
          <div>
            <div className="text-[11.5px]" style={{ color: '#64748B' }}>
              Khối lượng yêu cầu (kg)
            </div>
            <div className="text-[14px] font-bold" style={{ color: '#1E293B' }}>
              {formatNumber(failure.requiredKg)} kg
            </div>
          </div>
          <div>
            <div className="text-[11.5px]" style={{ color: '#64748B' }}>
              Khối lượng khả dụng (kg)
            </div>
            <div className="text-[14px] font-bold" style={{ color: '#17629C' }}>
              {formatNumber(failure.availableKg)} kg
            </div>
          </div>
          <div className="col-span-2 border-t pt-[10px]" style={{ borderColor: '#E4EAF0' }}>
            <div className="text-[11.5px]" style={{ color: '#64748B' }}>
              Khối lượng còn thiếu (kg)
            </div>
            <div className="text-[16px] font-bold" style={{ color: '#DC2626' }}>
              {formatNumber(failure.shortageKg)} kg
            </div>
          </div>
        </div>

        <div
          className="rounded-[5px] border px-[14px] py-[10px] text-[13px] font-medium"
          style={{
            backgroundColor: '#F8FAFC',
            borderColor: '#DCE4ED',
            color: '#334155',
          }}
        >
          Kế hoạch phát sinh sẽ được chuyển sang đợt xả tiếp theo.
        </div>
      </div>
    </CommonModal>
  );
}

export interface AdjustmentHistoryModalProps {
  items: AdjustmentHistoryItem[];
  titleSuffix?: string;
  onClose: () => void;
}

export function AdjustmentHistoryModal({
  items,
  titleSuffix,
  onClose,
}: AdjustmentHistoryModalProps) {
  return (
    <CommonModal
      title={
        titleSuffix
          ? `LỊCH SỬ ĐIỀU CHỈNH — ${titleSuffix}`
          : 'LỊCH SỬ ĐIỀU CHỈNH KẾ HOẠCH'
      }
      width={1020}
      noShadow
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="h-[36px] rounded-[5px] border px-[18px] text-[13px] font-medium hover:bg-[#F8FAFC]"
          style={{
            backgroundColor: '#FFFFFF',
            borderColor: '#C4D0DE',
            color: '#334155',
            cursor: 'pointer',
          }}
        >
          Đóng
        </button>
      }
    >
      <div className="overflow-x-auto rounded-[6px] border" style={{ borderColor: '#DCE4ED' }}>
        <table className="w-full border-collapse text-left text-[12.5px]">
          <thead>
            <tr style={{ backgroundColor: '#1F4B73', color: '#FFFFFF' }}>
              <th className="px-[10px] py-[9px] font-semibold">Thời gian điều chỉnh</th>
              <th className="px-[10px] py-[9px] font-semibold">Người thực hiện</th>
              <th className="px-[10px] py-[9px] font-semibold">Mã giao việc</th>
              <th className="px-[10px] py-[9px] font-semibold">Mã LSX bổ sung</th>
              <th className="px-[10px] py-[9px] text-right font-semibold">Số lượng bổ sung</th>
              <th className="px-[10px] py-[9px] text-right font-semibold">Khối lượng bổ sung</th>
              <th className="px-[10px] py-[9px] text-right font-semibold">Thời gian tăng thêm</th>
              <th className="px-[10px] py-[9px] text-center font-semibold">Kết quả xử lý</th>
              <th className="px-[10px] py-[9px] font-semibold">Lý do không gộp</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="px-[14px] py-[28px] text-center text-[13px]"
                  style={{ color: '#64748B' }}
                >
                  Chưa có lịch sử điều chỉnh kế hoạch phát sinh.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => (
                <tr
                  key={item.id}
                  style={{
                    backgroundColor: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
                    borderTop: '1px solid #E4EAF0',
                  }}
                >
                  <td className="whitespace-nowrap px-[10px] py-[9px]" style={{ color: '#334155' }}>
                    {item.thoiGianDieuChinh}
                  </td>
                  <td className="px-[10px] py-[9px]" style={{ color: '#334155' }}>
                    {item.nguoiThucHien}
                  </td>
                  <td className="px-[10px] py-[9px] font-semibold" style={{ color: '#17629C' }}>
                    {item.maGiaoViec}
                  </td>
                  <td className="px-[10px] py-[9px] font-semibold" style={{ color: '#1E293B' }}>
                    {item.maLsxBoSung.join(', ')}
                  </td>
                  <td className="px-[10px] py-[9px] text-right">
                    {formatNumber(item.soLuongBoSung)} tấm
                  </td>
                  <td className="px-[10px] py-[9px] text-right">
                    {formatNumber(item.khoiLuongBoSung)} kg
                  </td>
                  <td className="px-[10px] py-[9px] text-right">
                    {item.thoiGianGiaCongTangThem > 0
                      ? `+${formatHoursVi(item.thoiGianGiaCongTangThem)}`
                      : '—'}
                  </td>
                  <td className="px-[10px] py-[9px] text-center">
                    <StatusText
                      tone={
                        item.ketQuaXuLy === 'Đã gộp'
                          ? 'success'
                          : item.ketQuaXuLy === 'Không đủ điều kiện'
                          ? 'danger'
                          : 'warning'
                      }
                      compact
                    >
                      {item.ketQuaXuLy}
                    </StatusText>
                  </td>
                  <td className="px-[10px] py-[9px]" style={{ color: '#475569' }}>
                    {item.lyDoKhongGop || '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </CommonModal>
  );
}
