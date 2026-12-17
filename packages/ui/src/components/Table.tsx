import type { ReactNode } from 'react';
import { cx } from '../cx';

export type SortDir = 'asc' | 'desc';
export type Column<T> = {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
  sortable?: boolean;
};

export type TableProps<T> = {
  caption: ReactNode;
  /** Visually hide the caption (still announced). */
  hideCaption?: boolean;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  sort?: { key: string; dir: SortDir };
  onSortChange?: (sort: { key: string; dir: SortDir }) => void;
  /** Rendered in a full-width cell when rows is empty. */
  empty?: ReactNode;
};

/** Admin data table: real <table>, sortable headers expose aria-sort, sticky header. */
export function Table<T>({ caption, hideCaption, columns, rows, rowKey, sort, onSortChange, empty }: TableProps<T>) {
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <caption className={cx(hideCaption && 'sr-only')}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              const ariaSort = active ? (sort?.dir === 'asc' ? 'ascending' : 'descending') : c.sortable ? 'none' : undefined;
              return (
                <th key={c.key} scope="col" className={cx(c.align === 'right' && 'r')} aria-sort={ariaSort}>
                  {c.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSortChange({ key: c.key, dir: active && sort?.dir === 'asc' ? 'desc' : 'asc' })
                      }
                    >
                      {c.header}
                      <span aria-hidden="true">{active ? (sort?.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && empty ? (
            <tr>
              <td colSpan={columns.length}>{empty}</td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((c) => (
                  <td key={c.key} className={cx(c.align === 'right' && 'r')}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
