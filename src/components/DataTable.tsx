import { ReactNode } from 'react';

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
  width?: string;
  render: (row: T, index: number) => ReactNode;
}

interface DataTableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  headerPadding?: string;
  cellPadding?: string;
  borderTop?: boolean;
  emptyText?: string;
  isRowSelected?: (row: T, index: number) => boolean;
  selectedRowBorderColor?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  headerPadding = '15px 10px',
  cellPadding = '17px 10px',
  borderTop = false,
  emptyText = 'Không có dữ liệu phù hợp.',
  isRowSelected,
  selectedRowBorderColor,
}: DataTableProps<T>) {
  return (
    <div className="w-full overflow-x-auto">
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          tableLayout: 'auto',
          borderTop: borderTop ? '1px solid #DCE4ED' : undefined,
        }}
      >
        <thead>
          <tr style={{ backgroundColor: '#195786' }}>
            {columns.map((col) => (
              <th
                key={col.key}
                style={{
                  padding: headerPadding,
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 600,
                  textAlign: col.align ?? 'left',
                  width: col.width,
                  whiteSpace: 'nowrap',
                  border: 'none',
                  borderRadius: 0,
                }}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr style={{ borderBottom: '1px solid #E4EAF0' }}>
              <td
                colSpan={columns.length}
                style={{
                  padding: '32px 16px',
                  textAlign: 'center',
                  fontSize: '14px',
                  color: '#64748B',
                }}
              >
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => {
              const selected = isRowSelected ? isRowSelected(row, idx) : false;
              return (
                <tr
                  key={rowKey(row, idx)}
                  style={{
                    backgroundColor: selected
                      ? '#EEF5FC'
                      : idx % 2 === 1
                      ? '#F8FAFC'
                      : '#FFFFFF',
                    borderBottom: '1px solid #E4EAF0',
                    boxShadow:
                      selected && selectedRowBorderColor
                        ? `inset 4px 0 0 0 ${selectedRowBorderColor}`
                        : undefined,
                  }}
                >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    style={{
                      padding: cellPadding,
                      fontSize: '14px',
                      color: '#334155',
                      textAlign: col.align ?? 'left',
                      verticalAlign: 'middle',
                    }}
                  >
                    {col.render(row, idx)}
                  </td>
                ))}
              </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

interface CheckboxMarkProps {
  checked: boolean;
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

export function CheckboxMark({
  checked,
  disabled = false,
  onClick,
  ariaLabel,
}: CheckboxMarkProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel ?? (checked ? 'Đã chọn' : 'Chưa chọn')}
      className="inline-flex h-[17px] w-[17px] items-center justify-center border align-middle"
      style={{
        borderRadius: '3px',
        backgroundColor: disabled
          ? '#E2E8F0'
          : checked
          ? '#17629C'
          : '#FFFFFF',
        borderColor: disabled ? '#CBD5E1' : checked ? '#17629C' : '#94A3B8',
        cursor: disabled ? 'not-allowed' : onClick ? 'pointer' : 'default',
        padding: 0,
      }}
    >
      {checked && !disabled && (
        <svg
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2.2 6.2L4.9 8.9L9.8 3.3"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  );
}
