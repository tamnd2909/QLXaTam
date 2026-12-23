import { RotateCcw, User } from 'lucide-react';
import { useErp } from '../context/ErpContext';

export function AppHeader() {
  const { resetDemoData } = useErp();

  return (
    <header
      className="sticky top-0 z-30 flex h-[64px] w-full shrink-0 items-center justify-between px-[24px] text-white"
      style={{ backgroundColor: '#07558B' }}
    >
      <div className="flex items-center gap-[18px]">
        <span
          className="leading-none tracking-[0.04em] whitespace-nowrap"
          style={{ fontSize: '29px', fontWeight: 900 }}
        >
          THACO
        </span>
        <span className="h-[24px] w-[1px] bg-white/35" aria-hidden="true" />
        <span className="text-[15px] font-semibold tracking-[0.03em] whitespace-nowrap">
          HỆ THỐNG QUẢN LÝ GIAO VIỆC MÁY
        </span>
      </div>

      <div className="flex items-center gap-[14px]">
        <button
          type="button"
          onClick={resetDemoData}
          title="Khôi phục dữ liệu mẫu"
          className="flex items-center gap-[6px] rounded-[5px] border border-white/25 bg-transparent px-[10px] py-[6px] text-[12px] font-semibold text-white/90 hover:bg-white/10"
          style={{ cursor: 'pointer' }}
        >
          <RotateCcw className="h-[13px] w-[13px]" strokeWidth={2} />
          <span className="whitespace-nowrap">Đặt lại dữ liệu</span>
        </button>

        <div className="flex items-center gap-[10px]">
          <span className="text-[14px] font-normal whitespace-nowrap">
            Quản lý sản xuất
          </span>
          <div
            className="flex h-[32px] w-[32px] items-center justify-center rounded-full border border-white/40 bg-white/15"
            aria-hidden="true"
          >
            <User className="h-[17px] w-[17px] text-white" strokeWidth={1.8} />
          </div>
        </div>
      </div>
    </header>
  );
}
