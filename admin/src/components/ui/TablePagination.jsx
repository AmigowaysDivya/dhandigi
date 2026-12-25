import React from "react";

export default function TablePagination({
  page,
  totalPages,
  totalCount,
  limit,
  onPageChange,
  onLimitChange,
}) {
  const start = totalCount === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, totalCount);

  const getPageNumbers = () => {
    const pages = [];

    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
      return pages;
    }

    pages.push(1);

    if (page > 3) {
      pages.push("...");
    }

    const startPage = Math.max(2, page - 1);
    const endPage = Math.min(totalPages - 1, page + 1);

    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    if (page < totalPages - 2) {
      pages.push("...");
    }

    pages.push(totalPages);

    return pages;
  };

  return (
    <div
      className="
        flex flex-col lg:flex-row items-center justify-between
        gap-4 p-4
        border-t border-gray-200 dark:border-gray-700
        bg-white dark:bg-gray-900
      "
    >
      {/* Left Section */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600 dark:text-gray-300">
            Show
          </span>

          <select
            value={limit}
            onChange={(e) => {
              onLimitChange(Number(e.target.value));
              onPageChange(1);
            }}
            className="
              border border-gray-200 dark:border-gray-700
              rounded-lg px-2 py-1 text-sm
              bg-white dark:bg-gray-800
              text-gray-700 dark:text-gray-200
              focus:outline-none
              focus:ring-2 focus:ring-green-500
            "
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>

          <span className="text-sm text-gray-600 dark:text-gray-300">
            entries
          </span>
        </div>

        <p className="text-sm text-gray-600 dark:text-gray-300">
          Showing <strong>{start}</strong> to <strong>{end}</strong> of{" "}
          <strong>{totalCount}</strong> entries
        </p>
      </div>

      {/* Right Section */}
      <div className="flex items-center gap-2">
        {/* Previous */}
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page === 1}
          className="
            px-3 py-2
            border border-gray-200 dark:border-gray-700
            rounded-lg text-sm
            bg-white dark:bg-gray-800
            text-gray-700 dark:text-gray-200
            hover:bg-gray-100 dark:hover:bg-gray-700
            disabled:opacity-50
            disabled:cursor-not-allowed
            transition
          "
        >
          Previous
        </button>

        {/* Page Numbers */}
        {getPageNumbers().map((item, index) =>
          item === "..." ? (
            <span
              key={`ellipsis-${index}`}
              className="px-2 text-gray-500 dark:text-gray-400"
            >
              ...
            </span>
          ) : (
            <button
              type="button"
              key={item}
              onClick={() => onPageChange(item)}
              className={`
                w-9 h-9
                rounded-lg
                border
                text-sm
                transition
                ${page === item
                  ? "bg-green-800 text-white border-green-800"
                  : `
                      bg-white dark:bg-gray-800
                      text-gray-700 dark:text-gray-200
                      border-gray-200 dark:border-gray-700
                      hover:bg-gray-100 dark:hover:bg-gray-700
                    `
                }
              `}
            >
              {item}
            </button>
          )
        )}

        {/* Next */}
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page === totalPages || totalPages === 0}
          className="
            px-3 py-2
            border border-gray-200 dark:border-gray-700
            rounded-lg text-sm
            bg-white dark:bg-gray-800
            text-gray-700 dark:text-gray-200
            hover:bg-gray-100 dark:hover:bg-gray-700
            disabled:opacity-50
            disabled:cursor-not-allowed
            transition
          "
        >
          Next
        </button>
      </div>
    </div>
  );
}