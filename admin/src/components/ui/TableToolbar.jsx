import { Filter, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import AdvancedDateRangePicker from "./AdvancedDateRangePicker";
import MultiSelectDropdown from "./MultiSelectDropdown";

export default function TableToolbar({
  search,
  setSearch,

  filters = [],
  onFilterChange,

  dateRange,
  setDateRange,

  columns = [],
  visibleColumns,
  setVisibleColumns,

  onClear,
  showDateRange = true,
  showColumnSelector = true,
}) {
  const [showColumns, setShowColumns] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const columnRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (columnRef.current && !columnRef.current.contains(event.target)) {
        setShowColumns(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleColumnToggle = (key) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const labelClass =
    "block mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-200 whitespace-nowrap";

  const inputClass =
    "w-full h-10 border border-gray-200 dark:border-gray-700 rounded-xl px-3 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500";

  return (
    <div className="mb-5">
      <button
        type="button"
        onClick={() => setShowFilters((visible) => !visible)}
        aria-expanded={showFilters}
        className="mb-4 inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 lg:hidden"
      >
        <Filter size={16} />
        Filters
      </button>

      <div
        className={`${showFilters ? "grid" : "hidden lg:grid"} grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-10 gap-x-3 gap-y-4 items-end`}
      >
      {/* Search */}
      <div className="min-w-0 sm:col-span-2">
        <label className={labelClass}>Search</label>

        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />

          <input
            type="text"
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputClass} pl-9 pr-3`}
          />
        </div>
      </div>

      {/* Date Range */}
      {showDateRange && (
        <div className="min-w-0 sm:col-span-2">
          <label className={labelClass}>Date Range</label>

          <div className="w-full h-10 [&>div]:w-full [&_button]:w-full">
            <AdvancedDateRangePicker
              defaultFrom={dateRange?.from}
              defaultTo={dateRange?.to}
              onApply={({ from, to }) => setDateRange({ from, to })}
            />
          </div>
        </div>
      )}

      {/* Dynamic Filters */}
      {filters.map((filter) => {
        /* Date Filter */
        if (filter.type === "date") {
          return (
            <div key={filter.key} className="min-w-0">
              <label className={labelClass}>
                {filter.label || filter.placeholder}
              </label>

              <input
                type="date"
                value={filter.value || ""}
                onChange={(e) => onFilterChange(filter.key, e.target.value)}
                className={inputClass}
              />
            </div>
          );
        }

if (filter.type === "multiselect") {
  return (
    <div key={filter.key} className="min-w-0 sm:col-span-2">
      <MultiSelectDropdown
        label={filter.label}
        placeholder={filter.placeholder}
        apiUrl={filter.apiUrl}
        options={filter.options}
        value={filter.value}
        onChange={(val, objects) => {
          if (filter.onChange) filter.onChange(val, objects);
          else if (onFilterChange) onFilterChange(filter.key, val);
        }}
      />
    </div>
  );
}

        /* Select Filter */
        return (
          <div key={filter.key} className="min-w-0">
            <label className={labelClass}>
              {filter.label || filter.placeholder}
            </label>

            <select
              value={filter.value ?? ""}
              onChange={(e) => onFilterChange(filter.key, e.target.value)}
              className={`${inputClass} cursor-pointer text-sm`}
            >
              <option value="">{filter.placeholder}</option>

              {(filter.options ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        );
      })}
      

      <div className="col-span-full flex w-full items-end gap-2 lg:justify-end">
        {/* Column Selector */}
        {showColumnSelector && (
          <div ref={columnRef} className="relative min-w-0 flex-1 lg:flex-none">
            <label className={labelClass}>Columns</label>

            <button
              type="button"
              onClick={() => setShowColumns((prev) => !prev)}
              className={`${inputClass} text-center whitespace-nowrap hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors lg:w-auto`}
            >
              Columns
            </button>

            {showColumns && (
              <div className="absolute right-0 top-full mt-2 w-56 max-h-80 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 rounded-xl shadow-lg p-3 z-50">
                {columns.map((column) => (
                  <label
                    key={column.key}
                    className="flex items-center gap-2 py-1.5 cursor-pointer text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={!!visibleColumns?.[column.key]}
                      onChange={() => handleColumnToggle(column.key)}
                      className="rounded"
                    />

                    <span>{column.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Clear Filters */}
        <div className="min-w-0 flex-1 lg:flex-none">
          <label className={`${labelClass} invisible`}>Clear</label>

          <button
            type="button"
            onClick={onClear}
            className="h-10 w-full border border-gray-200 dark:border-gray-700 rounded-xl px-4 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors whitespace-nowrap lg:w-auto"
          >
            Clear
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}
