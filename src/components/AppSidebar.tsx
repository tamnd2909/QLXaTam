import {
  CalendarClock,
  ClipboardList,
  Database,
  Factory,
  PackageCheck,
  Warehouse,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { SidebarKey } from '../types/erp';

interface MenuItem {
  key: SidebarKey;
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}

const MENU_ITEMS: MenuItem[] = [
  { key: 'ke-hoach', label: 'Quản lý kế hoạch', icon: ClipboardList },
  { key: 'kho', label: 'Quản lý kho', icon: Warehouse },
  { key: 'cap-phoi', label: 'Quản lý cấp phôi', icon: PackageCheck },
  { key: 'phan-bo', label: 'Phân bổ và giao việc', icon: CalendarClock },
  { key: 'gia-cong', label: 'Quản lý gia công', icon: Factory },
  { key: 'danh-muc', label: 'Danh mục và cấu hình', icon: Database },
];

interface AppSidebarProps {
  activeMenu: SidebarKey;
  onSelect: (key: SidebarKey) => void;
}

export function AppSidebar({ activeMenu, onSelect }: AppSidebarProps) {
  return (
    <aside
      className="flex w-[230px] shrink-0 flex-col border-r px-[14px] py-[20px]"
      style={{
        backgroundColor: '#FFFFFF',
        borderColor: '#DCE4ED',
        minHeight: 'calc(100vh - 64px)',
      }}
    >
      <div
        className="mb-[12px] px-[12px] text-[12px] font-bold tracking-[0.04em]"
        style={{ color: '#64748B' }}
      >
        GIAO VIỆC MÁY XẢ TẤM
      </div>

      <nav className="flex flex-col gap-[6px]">
        {MENU_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.key === activeMenu;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelect(item.key)}
              className="flex w-full items-center gap-[10px] border-0 px-[12px] py-[11px] text-left whitespace-nowrap hover:bg-[#F1F5F9]"
              style={{
                borderRadius: '5px',
                fontSize: '15px',
                fontWeight: isActive ? 700 : 400,
                backgroundColor: isActive ? '#E7F0FA' : 'transparent',
                color: isActive ? '#12588F' : '#334155',
                cursor: 'pointer',
              }}
            >
              <Icon
                className="h-[18px] w-[18px] shrink-0"
                strokeWidth={isActive ? 2.1 : 1.7}
              />
              <span className="leading-[1.2]">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
