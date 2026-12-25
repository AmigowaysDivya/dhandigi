import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

// Enter-separated keyword/tag chips
export function ChipInput({ value = [], onChange, placeholder }) {
  const [text, setText] = useState("");

  const addItems = (raw) => {
    const additions = raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (!additions.length) return;

    const existing = new Set(value.map((item) => item.toLowerCase()));
    const next = [...value];

    additions.forEach((item) => {
      if (!existing.has(item.toLowerCase())) {
        next.push(item);
        existing.add(item.toLowerCase());
      }
    });

    onChange(next);
    setText("");
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addItems(text);
    }

    if (event.key === "Backspace" && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="w-full rounded-lg border border-gray-300 px-3 py-2 focus-within:border-green-600 focus-within:ring-2 focus-within:ring-green-100">
      <div className="flex flex-wrap gap-2">
        {value.map((item, index) => (
          <span
            key={`${item}-${index}`}
            className="inline-flex items-center gap-1 rounded-md bg-green-50 px-2 py-1 text-sm text-green-800"
          >
            {item}
            <button
              type="button"
              onClick={() => onChange(value.filter((_, i) => i !== index))}
              className="rounded hover:text-red-600"
              aria-label={`Remove ${item}`}
            >
              <X size={14} />
            </button>
          </span>
        ))}

        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => text.trim() && addItems(text)}
          placeholder={value.length ? "Add another..." : placeholder}
          className="min-w-[150px] flex-1 border-0 bg-transparent py-1 text-sm outline-none"
        />
      </div>
      <p className="mt-1 text-xs text-gray-400">
        Press Enter to add each item. Commas also work.
      </p>
    </div>
  );
}

// Image upload with preview
export function ImageUpload({ file, setFile, currentImage, setRemoveImage }) {
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }

    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const displayedImage = preview || (currentImage && !file ? currentImage : "");

  return (
    <div className="space-y-3">
      {displayedImage && (
        <div className="relative inline-block">
          <img
            src={displayedImage}
            alt="Selected preview"
            className="h-24 w-24 rounded-lg border object-cover"
          />
          <button
            type="button"
            onClick={() => {
              setFile(null);
              setPreview("");
              setRemoveImage?.(true);
            }}
            className="absolute -right-2 -top-2 rounded-full bg-red-600 p-1 text-white"
            aria-label="Remove image"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 p-5 text-center hover:border-green-500 hover:bg-green-50/30">
        <span className="text-sm font-medium text-gray-700">
          {file ? file.name : "Choose an image"}
        </span>
        <span className="mt-1 text-xs text-gray-500">PNG, JPG, WEBP</span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (!selected) return;

            if (
              !["image/png", "image/jpeg", "image/webp"].includes(selected.type)
            ) {
              event.target.value = "";
              return;
            }

            if (selected.size > 5 * 1024 * 1024) {
              event.target.value = "";
              return;
            }

            setFile(selected);
            setRemoveImage?.(false);
          }}
        />
      </label>
      <p className="text-xs text-gray-500">Maximum file size: 5 MB.</p>
    </div>
  );
}

// Status toggle
export function StatusToggle({ checked, onChange, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
        checked ? "bg-green-600" : "bg-gray-300"
      } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

// Searchable employee dropdown with batch loading
export function EmployeeLazySelect({
  value,
  onChange,
  getHeaders,
  getBaseUrl,
  pageSize = 20,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const pageRef = useRef(1);
  const listRef = useRef(null);
  const requestRef = useRef(0);

  const employeeId = (item) =>
    item?.id ?? item?.employee_id ?? item?.employeeId ?? item?.user_id;

  const employeeName = (item) =>
    item?.name ??
    item?.employee_name ??
    item?.employeeName ??
    item?.full_name ??
    item?.fullName ??
    item?.staff_name ??
    `Employee ${employeeId(item)}`;

  useEffect(() => {
    const match = employees.find(
      (item) => String(employeeId(item)) === String(value),
    );
    if (match) setSelectedEmployee(match);
  }, [value, employees]);

  const loadEmployees = async ({ reset = false } = {}) => {
    if (loading) return;

    const requestId = ++requestRef.current;
    const nextPage = reset ? 1 : pageRef.current;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(getBaseUrl("blog-settings/employees"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          search: search.trim(),
          page: nextPage,
          limit: pageSize,
        }),
      });

      const result = await response.json();

      if (
        !response.ok ||
        result?.status === false ||
        result?.success === false
      ) {
        throw new Error(result?.message || "Unable to load employees");
      }

      const data = result?.data;
      const list = Array.isArray(data)
        ? data
        : (data?.employees ??
          data?.employeeList ??
          data?.employee_list ??
          data?.data ??
          []);

      if (requestId !== requestRef.current) return;

      setEmployees((previous) => {
        const combined = reset ? [] : [...previous];
        const seen = new Set(combined.map((item) => String(employeeId(item))));

        list.forEach((item) => {
          const id = employeeId(item);
          if (id != null && !seen.has(String(id))) {
            combined.push(item);
            seen.add(String(id));
          }
        });

        return [
          ...combined,
          ...list.filter(
            (item) =>
              !combined.some(
                (entry) =>
                  String(employeeId(entry)) === String(employeeId(item)),
              ),
          ),
        ];
      });

      setHasMore(list.length === pageSize);
      pageRef.current = nextPage + 1;
    } catch (err) {
      if (requestId === requestRef.current) {
        setError(err.message || "Unable to load employees");
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;

    const timeout = setTimeout(() => {
      pageRef.current = 1;
      setHasMore(true);
      loadEmployees({ reset: true });
    }, 300);

    return () => clearTimeout(timeout);
  }, [search, open]);

  const handleScroll = () => {
    const element = listRef.current;
    if (!element || loading || !hasMore) return;

    if (element.scrollTop + element.clientHeight >= element.scrollHeight - 40) {
      loadEmployees();
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between rounded-lg border border-gray-300 px-3 py-2.5 text-left text-sm focus:border-green-600 focus:outline-none"
      >
        <span className={value ? "text-gray-900" : "text-gray-400"}>
          {selectedEmployee
            ? employeeName(selectedEmployee)
            : value
              ? `Employee ID: ${value}`
              : "Search and select employee"}
        </span>
        <ChevronDown size={16} />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-lg border bg-white shadow-xl">
          <div className="border-b p-2">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-2.5 text-gray-400"
              />
              <input
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search employees..."
                className="w-full rounded-md border px-9 py-2 text-sm outline-none focus:border-green-600"
              />
            </div>
          </div>

          <div
            ref={listRef}
            onScroll={handleScroll}
            className="max-h-56 overflow-y-auto"
          >
            {employees.map((employee, index) => {
              const id = employeeId(employee);
              if (id == null) return null;

              const selected = String(value) === String(id);

              return (
                <button
                  type="button"
                  key={`${id}-${index}`}
                  onClick={() => {
                    onChange(String(id));
                    setSelectedEmployee(employee);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-green-50"
                >
                  <span>{employeeName(employee)}</span>
                  {selected && <Check size={16} className="text-green-600" />}
                </button>
              );
            })}

            {loading && (
              <p className="p-3 text-center text-xs text-gray-500">
                Loading employees...
              </p>
            )}

            {!loading && !employees.length && !error && (
              <p className="p-3 text-center text-xs text-gray-500">
                No employees found.
              </p>
            )}

            {error && (
              <div className="p-3 text-center text-xs text-red-600">
                {error}
                <button
                  type="button"
                  className="ml-2 underline"
                  onClick={() => loadEmployees({ reset: true })}
                >
                  Retry
                </button>
              </div>
            )}

            {!loading && hasMore && employees.length > 0 && (
              <button
                type="button"
                onClick={() => loadEmployees()}
                className="w-full border-t p-2 text-xs text-green-700 hover:bg-green-50"
              >
                Load more
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function MultiSelectDropdown({
  options = [],
  value = [],
  onChange,
  placeholder = "Select categories",
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selected = options.filter((option) =>
    value.map(String).includes(String(option.id)),
  );

  const filteredOptions = options.filter((option) =>
    String(option.name || "")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const toggleOption = (id) => {
    const idString = String(id);
    const selectedIds = value.map(String);

    onChange(
      selectedIds.includes(idString)
        ? value.filter((item) => String(item) !== idString)
        : [...value, id],
    );
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((previous) => !previous)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-gray-300 bg-white px-3 py-2 text-left text-sm outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-100"
      >
        {" "}
        <span className="flex flex-1 flex-wrap items-center gap-1.5">
          {selected.length ? (
            selected.map((option) => (
              <span
                key={option.id}
                className="inline-flex items-center gap-1 rounded-md bg-green-50 px-2 py-1 text-xs font-medium text-green-800"
                onClick={(event) => event.stopPropagation()}
              >
                {option.name}
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={`Remove ${option.name}`}
                  onClick={() => toggleOption(option.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggleOption(option.id);
                    }
                  }}
                  className="cursor-pointer"
                >
                  {" "}
                  <X size={13} />{" "}
                </span>{" "}
              </span>
            ))
          ) : (
            <span className="text-gray-400">{placeholder}</span>
          )}{" "}
        </span>
        <ChevronDown
          size={17}
          className={`shrink-0 text-gray-500 transition ${
            open ? "rotate-180" : ""
          }`}
        />{" "}
      </button>
      
      {open && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
          <div className="border-b border-gray-100 p-2">
            <div className="flex items-center gap-2 rounded-lg border border-gray-200 px-3">
              <Search size={15} className="text-gray-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search categories..."
                className="h-9 w-full bg-transparent text-sm outline-none"
                autoFocus
              />
            </div>
          </div>

          <div className="max-h-52 overflow-y-auto p-1">
            {filteredOptions.length ? (
              filteredOptions.map((option) => {
                const checked = value.map(String).includes(String(option.id));

                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => toggleOption(option.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition ${
                      checked
                        ? "bg-green-50 text-green-800"
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <span>{option.name}</span>
                    {checked && <Check size={16} className="text-green-600" />}
                  </button>
                );
              })
            ) : (
              <p className="px-3 py-5 text-center text-sm text-gray-400">
                No categories found
              </p>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-gray-100 px-3 py-2">
            <span className="text-xs text-gray-500">
              {selected.length} selected
            </span>
            <button
              type="button"
              onClick={() => {
                onChange([]);
                setSearch("");
              }}
              className="text-xs font-medium text-red-600 hover:text-red-700"
            >
              Clear all
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
