import { formatPhoneNumber } from "@/utils/commonfunctions";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import { ChevronDown, ChevronUp, X, Search, Loader2 } from "lucide-react";
import { GetbaseUrl_Url } from "../../api/Urls";

export default function MultiSelectDropdown({
  label = "",
  placeholder = "Select...",
  apiUrl = null, // Optional: if provided, fetches from API
  options: staticOptions = [], // Optional: static options [{ label, value }]
  value = [], // Array of selected values: ["gold", "silver"] or [1, 2]
  onChange, // Callback: (selectedValues, selectedObjects) => {}
  extraParams = {},
  className = "",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [apiOptions, setApiOptions] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [count, setCount] = useState(20);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);

  const dropdownRef = useRef(null);
  const listRef = useRef(null);

  const isStatic = !apiUrl;
  const extraParamsString = JSON.stringify(extraParams);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // API fetch logic (Only if apiUrl is provided)
  const fetchOptions = useCallback(
    async (currentCount, searchVal) => {
      if (!apiUrl) return;
      setLoading(true);

      try {
        const token = localStorage.getItem("token");
        const parsedExtra = JSON.parse(extraParamsString);

        const res = await fetch(GetbaseUrl_Url(apiUrl), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            count: currentCount,
            search: searchVal,
            ...parsedExtra,
          }),
        });

        const resData = await res.json();
        if (resData.success) {
          setApiOptions(resData.data || []);
          setHasMore(resData.hasMore ?? false);
        }
      } catch (err) {
        console.error("MultiSelectDropdown fetch error:", err);
      } finally {
        setLoading(false);
      }
    },
    [apiUrl, extraParamsString],
  );

  // Initial fetch for API mode
  useEffect(() => {
    if (!isStatic && isOpen && apiOptions.length === 0) {
      fetchOptions(20, "");
    }
  }, [isOpen, isStatic, fetchOptions, apiOptions.length]);

  // Debounced search for API mode
  useEffect(() => {
    if (isStatic || !isOpen) return;

    const timer = setTimeout(() => {
      setCount(20);
      fetchOptions(20, searchTerm);
    }, 350);

    return () => clearTimeout(timer);
  }, [searchTerm, isOpen, isStatic, fetchOptions]);

  // Scroll pagination for API mode
  const handleScroll = (e) => {
    if (isStatic) return;
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    if (scrollHeight - scrollTop <= clientHeight + 40 && !loading && hasMore) {
      const nextCount = count + 20;
      setCount(nextCount);
      fetchOptions(nextCount, searchTerm);
    }
  };

  // Filter options: static (local filter) vs dynamic
  const displayedOptions = useMemo(() => {
    if (isStatic) {
      if (!searchTerm.trim()) return staticOptions;
      return staticOptions.filter((opt) =>
        (opt.label || opt.fullName || "")
          .toLowerCase()
          .includes(searchTerm.toLowerCase()),
      );
    }
    return apiOptions;
  }, [isStatic, staticOptions, apiOptions, searchTerm]);

  // Toggle selection
  const toggleOption = (opt) => {
    let nextValue;
    if (value.includes(opt.value)) {
      nextValue = value.filter((id) => id !== opt.value);
    } else {
      nextValue = [...value, opt.value];
    }

    const allOpts = isStatic ? staticOptions : apiOptions;
    const nextSelectedObjects = allOpts.filter((o) =>
      nextValue.includes(o.value),
    );

    if (onChange) {
      onChange(nextValue, nextSelectedObjects);
    }
  };

  // Check if all currently visible options are selected
  const isAllSelected = useMemo(() => {
    return (
      displayedOptions.length > 0 &&
      displayedOptions.every((opt) => value.includes(opt.value))
    );
  }, [displayedOptions, value]);

  // Toggle Select All / Deselect All
  const toggleSelectAll = () => {
    const allOpts = isStatic ? staticOptions : apiOptions;

    if (isAllSelected) {
      // Uncheck only visible options
      const displayedVals = new Set(displayedOptions.map((o) => o.value));
      const nextValue = value.filter((id) => !displayedVals.has(id));
      const nextSelectedObjects = allOpts.filter((o) =>
        nextValue.includes(o.value),
      );
      if (onChange) onChange(nextValue, nextSelectedObjects);
    } else {
      // Select all visible options
      const combined = Array.from(
        new Set([...value, ...displayedOptions.map((o) => o.value)]),
      );
      const nextSelectedObjects = allOpts.filter((o) =>
        combined.includes(o.value),
      );
      if (onChange) onChange(combined, nextSelectedObjects);
    }
  };

  // Clear all selections
  const clearSelection = (e) => {
    e.stopPropagation();
    if (onChange) onChange([], []);
  };

  // Smart Display Label
  const displayText = useMemo(() => {
    if (!value || value.length === 0) return placeholder;
    if (value.length === 1) {
      const allOpts = isStatic ? staticOptions : apiOptions;
      const found = allOpts.find((o) => o.value === value[0]);
      return found ? found.label || found.fullName : "1 selected";
    }
    return `${value.length} selected`;
  }, [value, placeholder, isStatic, staticOptions, apiOptions]);

  return (
    <div className={`relative w-full font-sans ${className}`} ref={dropdownRef}>
      {/* Label */}
      {label && (
        <label className="block mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-200 whitespace-nowrap">
          {label}
        </label>
      )}

      {/* Select Field */}
      <div
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex items-center justify-between h-10 px-3 bg-white dark:bg-gray-800 border rounded-xl cursor-pointer transition text-sm ${
          isOpen
            ? "border-green-600 ring-2 ring-green-500/20"
            : "border-gray-200 dark:border-gray-700 hover:border-gray-300"
        }`}
      >
        <span
          className={`truncate select-none ${
            value.length > 0
              ? "text-gray-900 dark:text-gray-100 font-medium"
              : "text-gray-400 dark:text-gray-500"
          }`}
        >
          {displayText}
        </span>

        {/* Action icons */}
        <div className="flex items-center gap-1 ml-2 shrink-0">
          {value.length > 0 && (
            <button
              type="button"
              onClick={clearSelection}
              className="p-0.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              <X size={14} />
            </button>
          )}
          {isOpen ? (
            <ChevronUp size={16} className="text-gray-500" />
          ) : (
            <ChevronDown size={16} className="text-gray-500" />
          )}
        </div>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 mt-1.5 min-w-[200px] w-full bg-white dark:bg-[#1c1f2b] border border-gray-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden">
          {/* Search Box */}
          <div className="p-2 border-b border-gray-100 dark:border-slate-700">
            <div className="flex items-center gap-2 px-2.5 py-1.5 bg-gray-50 dark:bg-[#151722] rounded-lg border border-gray-200 dark:border-slate-700">
              <Search size={14} className="text-gray-400 shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-transparent text-xs focus:outline-none text-gray-800 dark:text-slate-100 placeholder:text-gray-400"
              />
            </div>
          </div>

          {/* Subheader */}
          {/* Subheader & Select All */}
          <div className="flex items-center justify-between px-3 pt-2 pb-1">
            <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
              {value.length > 0 ? `${value.length} Selected` : "Options"}
            </span>

            {displayedOptions.length > 0 && (
              <label
                onClick={toggleSelectAll}
                className="flex items-center gap-1.5 cursor-pointer text-xs font-medium text-green-700 dark:text-green-500 hover:underline select-none"
              >
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  readOnly
                  className="h-3.5 w-3.5 rounded border-gray-300 dark:border-slate-600 text-green-700 accent-green-700 cursor-pointer"
                />
                <span>Select All</span>
              </label>
            )}
          </div>

          {/* List Options */}
          <div
            ref={listRef}
            onScroll={handleScroll}
            className="max-h-56 overflow-y-auto px-1.5 py-1 space-y-0.5"
          >
            {displayedOptions.length === 0 && !loading ? (
              <div className="text-center py-5 text-xs text-gray-400">
                No options found
              </div>
            ) : (
              displayedOptions.map((opt) => {
                const isSelected = value.includes(opt.value);

                return (
                  <div
                    key={opt.value}
                    onClick={() => toggleOption(opt)}
                    className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg cursor-pointer transition select-none hover:bg-gray-50 dark:hover:bg-[#252836]"
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      readOnly
                      className="h-4 w-4 rounded border-gray-300 dark:border-slate-600 text-green-700 accent-green-700 cursor-pointer"
                    />
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-xs font-medium text-gray-800 dark:text-slate-200 truncate">
                        {opt.label || opt.fullName}
                      </span>
                      {opt.customerId && (
                        <span className="text-[10px] text-gray-400 truncate">
                          {opt.customerId}{" "}
                          {formatPhoneNumber(opt) ? `• ${formatPhoneNumber(opt)}` : ""}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {loading && (
              <div className="flex items-center justify-center gap-2 py-3 text-xs text-green-700">
                <Loader2 size={15} className="animate-spin" />
                <span>Loading...</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
