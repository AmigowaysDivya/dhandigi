import { useEffect, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";

export default function SearchableSelect({
  options = [],
  value,
  onChange,
  placeholder = "Select...",
  disabled = false,
  onOpen,
  loading = false,
  loadingText = "Loading options...",
  initialDisplayCount = 50,
  loadMoreStep = 50,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(initialDisplayCount);

  const containerRef = useRef(null);

  const selectedOption = options.find(
    (option) =>
      String(option.value) === String(value)
  );

  const filteredOptions = options.filter(
    (option) =>
      String(option.label)
        .toLowerCase()
        .includes(search.toLowerCase())
  );

  const visibleOptions = filteredOptions.slice(0, visibleCount);

  useEffect(() => {
    setVisibleCount(initialDisplayCount);
  }, [search, initialDisplayCount]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      handleClickOutside
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClickOutside
      );
    };
  }, []);

  const handleSelect = (option) => {
    onChange(option.value);
    setSearch("");
    setOpen(false);
  };

  const toggleDropdown = () => {
    if (disabled) return;

    const nextOpen = !open;
    setOpen(nextOpen);

    if (nextOpen) {
      onOpen?.();
    }
  };

  const handleOptionsScroll = (event) => {
    const list = event.currentTarget;
    const reachedBottom =
      list.scrollHeight - list.scrollTop - list.clientHeight < 24;

    if (reachedBottom && visibleCount < filteredOptions.length) {
      setVisibleCount((count) => count + loadMoreStep);
    }
  };

  const handleClear = (e) => {
    e.stopPropagation();

    onChange("");
    setSearch("");
  };

  return (
    <div
      ref={containerRef}
      className="relative"
    >
      {/* Selected value */}

      <button
        type="button"
        disabled={disabled}
        onClick={toggleDropdown}
        className="
          flex
          w-full
          items-center
          justify-between
          rounded-xl
          border
          bg-white
          px-3
          py-2.5
          text-left
          text-sm
          outline-none
          transition
          focus:ring-2
          disabled:cursor-not-allowed
          disabled:bg-gray-100
        "
      >
        <span
          className={
            selectedOption
              ? "text-gray-800"
              : "text-gray-400"
          }
        >
          {selectedOption
            ? selectedOption.label
            : placeholder}
        </span>

        <div className="flex items-center gap-1">
          {selectedOption && (
            <span
              onClick={handleClear}
              className="rounded p-1 hover:bg-gray-100"
            >
              <X size={14} />
            </span>
          )}

          <ChevronDown
            size={17}
            className="text-gray-500"
          />
        </div>
      </button>

      {/* Dropdown */}

      {open && (
        <div
          className="
            absolute
            left-0
            right-0
            z-50
            mt-1
            overflow-hidden
            rounded-xl
            border
            bg-white
            shadow-lg
          "
        >
          {/* Search */}

          <div className="border-b p-2">
            <div className="relative">
              <Search
                size={16}
                className="
                  absolute
                  left-3
                  top-1/2
                  -translate-y-1/2
                  text-gray-400
                "
              />

              <input
                type="text"
                autoFocus
                value={search}
                onChange={(e) =>
                  setSearch(e.target.value)
                }
                placeholder="Search..."
                className="
                  w-full
                  rounded-lg
                  border
                  px-9
                  py-2
                  text-sm
                  outline-none
                  focus:ring-2
                "
                onClick={(e) =>
                  e.stopPropagation()
                }
              />
            </div>
          </div>

          {/* Options */}

          <div
            className="max-h-52 overflow-y-auto py-1"
            onScroll={handleOptionsScroll}
          >
            {loading ? (
              <div className="px-4 py-3 text-sm text-gray-500">
                {loadingText}
              </div>
            ) : filteredOptions.length === 0 ? (
              <div className="px-4 py-3 text-sm text-gray-500">
                No results found.
              </div>
            ) : (
              visibleOptions.map(
                (option) => (
                  <button
                    type="button"
                    key={option.value}
                    onClick={() =>
                      handleSelect(
                        option
                      )
                    }
                    className={`
                      w-full
                      px-4
                      py-2.5
                      text-left
                      text-sm
                      transition
                      hover:bg-gray-50
                      ${String(
                      option.value
                    ) ===
                        String(value)
                        ? "bg-green-50 font-medium text-green-700"
                        : "text-gray-700"
                      }
                    `}
                  >
                    {option.label}
                  </button>
                )
              )
            )}

            {!loading && visibleOptions.length < filteredOptions.length && (
              <div className="px-4 py-2 text-xs text-gray-400">
                Scroll to load more ({visibleOptions.length} of {filteredOptions.length})
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
