import { Edit, Trash2 } from "lucide-react";

import TablePagination from "../../../components/ui/TablePagination";

export default function NavigationTable({
  rows,
  loading,
  sort,
  onSort,
  onEdit,
  onDelete,
  deletingId,
  page,
  entriesPerPage,
  total,
  totalPages,
  onPageChange,
  onLimitChange,
}) {
  const columns = [
    { key: "name", label: "Name" },
    { key: "slug", label: "Slug" },
  ];

  const sortIndicator = (field) => {
    if (sort.field !== field) return "⇅";
    return sort.order === "asc" ? "↑" : "↓";
  };

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-700 dark:bg-gray-800 dark:text-gray-200">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className="px-6 py-4 font-semibold">
                  <button
                    type="button"
                    onClick={() => onSort(column.key)}
                    className="flex items-center gap-1.5 transition-colors hover:text-green-700 dark:hover:text-green-300"
                  >
                    {column.label}
                    <span className="text-xs text-gray-400 dark:text-gray-500">
                      {sortIndicator(column.key)}
                    </span>
                  </button>
                </th>
              ))}
              <th className="px-6 py-4 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={3} className="px-6 py-10 text-center text-gray-400">
                  Loading...
                </td>
              </tr>
            )}

            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-6 py-10 text-center text-gray-400">
                  No data available in table
                </td>
              </tr>
            )}

            {!loading && rows.map((row) => (
              <tr
                key={row.id}
                className="border-t border-gray-100 hover:bg-gray-50/60 dark:border-gray-700 dark:hover:bg-gray-800/60"
              >
                <td className="px-6 py-4 font-medium text-gray-800 dark:text-gray-100">
                  {row.name}
                </td>
                <td className="px-6 py-4 text-gray-500 dark:text-gray-400">
                  {row.slug}
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEdit(row)}
                      className="rounded-lg border border-gray-200 p-2 text-green-700 transition-colors hover:bg-green-50 dark:border-gray-600 dark:text-green-300 dark:hover:bg-green-950/50"
                      title="Edit"
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(row)}
                      disabled={deletingId === row.id}
                      className="rounded-lg border border-gray-200 p-2 text-red-500 transition-colors hover:bg-red-50 disabled:opacity-40 dark:border-gray-600 dark:hover:bg-red-950/50"
                      title="Delete"
                    >
                      {deletingId === row.id ? "..." : <Trash2 className="h-4 w-4" />}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <TablePagination
        page={page}
        totalPages={totalPages || 1}
        totalCount={total}
        limit={entriesPerPage}
        onPageChange={onPageChange}
        onLimitChange={onLimitChange}
      />
    </div>
  );
}
