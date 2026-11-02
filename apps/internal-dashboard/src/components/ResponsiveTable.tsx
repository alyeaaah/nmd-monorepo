import { isValidElement, type Key, type ReactNode } from "react";
import { ConfigProvider, Empty, Pagination, Spin, Table } from "antd";
import type {
  ColumnType,
  ColumnsType,
  TablePaginationConfig,
  TableProps,
} from "antd/es/table";

type ResponsiveTableProps<T extends object> = TableProps<T> & {
  columns: ColumnsType<T>;
};

function flattenColumns<T extends object>(
  columns: ColumnsType<T>,
): ColumnType<T>[] {
  return columns.flatMap((column) =>
    "children" in column && column.children
      ? flattenColumns(column.children)
      : [column as ColumnType<T>],
  );
}

function valueAtDataIndex<T extends object>(
  record: T,
  dataIndex: ColumnType<T>["dataIndex"],
) {
  if (dataIndex === undefined) return undefined;
  const path = Array.isArray(dataIndex) ? dataIndex : [dataIndex];
  return path.reduce<unknown>((value, key) => {
    if (value === null || value === undefined || typeof value !== "object") {
      return undefined;
    }
    return (value as Record<string, unknown>)[String(key)];
  }, record);
}

function renderedCell<T extends object>(
  column: ColumnType<T>,
  record: T,
  index: number,
) {
  const value = valueAtDataIndex(record, column.dataIndex);
  const rendered = column.render?.(value, record, index) ?? value;

  if (
    rendered &&
    typeof rendered === "object" &&
    !isValidElement(rendered) &&
    "children" in rendered
  ) {
    return rendered.children as ReactNode;
  }
  return rendered as ReactNode;
}

function rowKeyFor<T extends object>(
  record: T,
  index: number,
  rowKey: TableProps<T>["rowKey"],
) {
  if (typeof rowKey === "function") return rowKey(record, index);
  if (typeof rowKey === "string") {
    const value = (record as Record<string, unknown>)[rowKey];
    if (typeof value === "string" || typeof value === "number") return value;
  }
  const defaultKey = (record as { key?: Key }).key;
  return defaultKey ?? index;
}

// Design-system column header: Raleway Bold 13px, uppercase, navy.
const headerCellClasses = [
  "[&_.ant-table-thead>tr>th]:!font-display",
  "[&_.ant-table-thead>tr>th]:!text-[13px]",
  "[&_.ant-table-thead>tr>th]:!font-bold",
  "[&_.ant-table-thead>tr>th]:!leading-none",
  "[&_.ant-table-thead>tr>th]:!tracking-[0.5px]",
  "[&_.ant-table-thead>tr>th]:!uppercase",
  "[&_.ant-table-thead>tr>th]:!text-navy-500",
].join(" ");

// Laptop fit (QA #46): body text wraps between words, secondary lines such as
// emails may also break mid-word, and cells are tighter below 1280px.
const cellFitClasses = [
  "[&_.ant-table-tbody>tr>td]:break-words",
  "[&_.ant-table-tbody_.ant-typography-secondary]:[overflow-wrap:anywhere]",
  "max-xl:[&_.ant-table-cell]:!px-3",
].join(" ");

// Column `responsive` breakpoints follow Tailwind's xl (1280px) instead of
// antd's (1200px), so hidden columns and the tighter cell padding switch at the
// same width.
const tableBreakpoints = {
  token: { screenLGMax: 1279, screenXL: 1280, screenXLMin: 1280 },
};

function loadingState(loading: TableProps<object>["loading"]) {
  return typeof loading === "boolean" ? loading : Boolean(loading?.spinning);
}

function paginationRange(config: TablePaginationConfig) {
  const current = config.current ?? 1;
  const pageSize = config.pageSize ?? 10;
  const total = config.total ?? 0;
  const start = total === 0 ? 0 : (current - 1) * pageSize + 1;
  return [start, Math.min(current * pageSize, total)] as [number, number];
}

export function ResponsiveTable<T extends object>({
  columns,
  dataSource = [],
  pagination,
  rowKey,
  loading,
  locale,
  className,
  ...tableProps
}: ResponsiveTableProps<T>) {
  const mobileColumns = flattenColumns(columns);
  // Row actions keep their buttons on one line; other columns give way.
  const desktopColumns = columns?.map((column) =>
    column.key === "actions" ||
    column.title === "Actions" ||
    column.title === "Action"
      ? {
          ...column,
          className: [column.className, "whitespace-nowrap"]
            .filter(Boolean)
            .join(" "),
        }
      : column,
  );
  const paginationConfig =
    pagination && typeof pagination === "object" ? pagination : null;
  const emptyText =
    typeof locale?.emptyText === "function"
      ? locale.emptyText()
      : locale?.emptyText;

  return (
    <>
      {/* Columns size to their content and text wraps, so the table fits
          laptop widths without a horizontal scroll (QA #46); pages hide
          secondary columns below xl with `responsive`. The x-scroll only
          catches content that still cannot shrink, so it never stretches
          the page. */}
      <div className="hidden min-w-0 max-w-full overflow-x-auto md:block">
        <ConfigProvider theme={tableBreakpoints}>
          <Table<T>
            tableLayout="auto"
            {...tableProps}
            className={[headerCellClasses, cellFitClasses, className]
              .filter(Boolean)
              .join(" ")}
            columns={desktopColumns}
            dataSource={dataSource}
            pagination={pagination}
            rowKey={rowKey}
            loading={loading}
            locale={locale}
          />
        </ConfigProvider>
      </div>

      <div className="md:hidden">
        <Spin spinning={loadingState(loading)}>
          {dataSource.length === 0 ? (
            <div className="grid min-h-40 place-items-center px-4 py-8">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={emptyText ?? "No data"}
              />
            </div>
          ) : (
            <div className="grid gap-3">
              {dataSource.map((record, recordIndex) => (
                <article
                  key={rowKeyFor(record, recordIndex, rowKey)}
                  className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm"
                >
                  {mobileColumns.map((column, columnIndex) => {
                    const isActions =
                      column.key === "actions" || column.title === "Actions";
                    const content = renderedCell(column, record, recordIndex);
                    if (content === null || content === undefined) return null;

                    return (
                      <div
                        key={String(
                          column.key ?? column.dataIndex ?? columnIndex,
                        )}
                        className={
                          isActions
                            ? "flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-4 py-3"
                            : "grid grid-cols-[minmax(0,0.42fr)_minmax(0,0.58fr)] gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0"
                        }
                      >
                        <span className="font-display text-[11px] font-bold uppercase text-slate-500">
                          {column.title as ReactNode}
                        </span>
                        <div className="min-w-0 break-words text-right font-sans text-sm font-normal text-slate-800">
                          {content}
                        </div>
                      </div>
                    );
                  })}
                </article>
              ))}
            </div>
          )}
        </Spin>

        {paginationConfig && (paginationConfig.total ?? 0) > 0 ? (
          <div className="mt-4 grid justify-items-center gap-2">
            {paginationConfig.showTotal ? (
              <span className="font-sans text-xs text-slate-500">
                {paginationConfig.showTotal(
                  paginationConfig.total ?? 0,
                  paginationRange(paginationConfig),
                )}
              </span>
            ) : null}
            <Pagination
              current={paginationConfig.current}
              pageSize={paginationConfig.pageSize}
              total={paginationConfig.total}
              showSizeChanger={paginationConfig.showSizeChanger}
              pageSizeOptions={paginationConfig.pageSizeOptions}
              hideOnSinglePage={paginationConfig.hideOnSinglePage}
              responsive
              size="small"
              onChange={paginationConfig.onChange}
            />
          </div>
        ) : null}
      </div>
    </>
  );
}
