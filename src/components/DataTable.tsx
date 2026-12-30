import React, { useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';

export interface DataTableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  align?: 'left' | 'right';
  render?: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
  width?: number | string;
}

export function DataTable<T extends Record<string, unknown>>({
  columns,
  rows,
  rowKey,
  onRowClick,
  selectedKey,
  rowClassName,
  emptyMessage = 'No records to display.',
  maxHeight,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  selectedKey?: string | null;
  rowClassName?: (row: T) => string;
  emptyMessage?: string;
  maxHeight?: number | string;
}) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return rows;
    return [...rows].sort((a, b) => {
      const av = col.sortValue ? col.sortValue(a) : (a[col.key] as string | number | null | undefined);
      const bv = col.sortValue ? col.sortValue(b) : (b[col.key] as string | number | null | undefined);
      const as = av === null || av === undefined ? '' : av;
      const bs = bv === null || bv === undefined ? '' : bv;
      let cmp = 0;
      if (typeof as === 'number' && typeof bs === 'number') {
        cmp = as - bs;
      } else {
        cmp = String(as).localeCompare(String(bs), undefined, { numeric: true });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, columns, sortKey, sortDir]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  if (rows.length === 0) {
    return <div className="empty-state">{emptyMessage}</div>;
  }

  return (
    <div className="table-wrap" style={maxHeight ? { maxHeight, overflowY: 'auto' } : undefined}>
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={col.sortable ? 'sortable' : undefined}
                style={{ width: col.width, textAlign: col.align ?? 'left' }}
                onClick={col.sortable ? () => toggleSort(col.key) : undefined}
              >
                <span className="flex-row" style={{ gap: 4, justifyContent: col.align === 'right' ? 'flex-end' : 'flex-start' }}>
                  {col.label}
                  {col.sortable && <ArrowUpDown size={11} opacity={sortKey === col.key ? 1 : 0.4} />}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row, idx) => {
            const key = rowKey(row, idx);
            const classes = [
              selectedKey === key ? 'selected' : '',
              rowClassName ? rowClassName(row) : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <tr
                key={key}
                className={classes || undefined}
                style={onRowClick ? { cursor: 'pointer' } : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((col) => (
                  <td key={col.key} style={{ textAlign: col.align ?? 'left' }}>
                    {col.render ? col.render(row) : row[col.key] === null || row[col.key] === undefined ? <span className="muted">NULL</span> : String(row[col.key])}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
