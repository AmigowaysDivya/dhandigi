"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { DayPicker } from "react-day-picker";
import {
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  subDays,
  subMonths,
  subYears,
} from "date-fns";
import { formatSystemDate } from "@/utils/commonfunctions";
import "react-day-picker/dist/style.css";

// Custom dropdown used for the month/year selectors. A native <select>'s
// open list is painted by the OS/browser as a top-level overlay, so it can
// never be constrained to the popover's bounds no matter what CSS the panel
// has. This renders the list as a normal positioned <div>, so it stays
// inside the component, scrolls, and themes with the rest of the panel.
function ScrollDropdown({
  value,
  options,
  onChange,
}) {
  const [open, setOpen] = React.useState(false);
  const wrapRef = React.useRef(null);

  React.useEffect(() => {
    function handleClickOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="appearance-none cursor-pointer border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none rounded-md pl-2.5 pr-6 py-1 text-[13px] font-medium text-slate-700 dark:text-slate-200 transition flex items-center"
      >
        {selected?.label}
        <svg
          className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 dark:text-slate-500"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.06l3.71-3.83a.75.75 0 111.08 1.04l-4.25 4.39a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1 z-50 min-w-[88px] max-h-40 overflow-y-auto rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1">
          {options.map((o) => (
            <button
              type="button"
              key={o.value}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
              className={`block w-full text-left px-2.5 py-1 text-[13px] transition ${o.value === value
                ? "bg-indigo-50 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-400 font-medium"
                : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdvancedDateRangePicker({
  onApply,
  defaultFrom,
  defaultTo,
}) {
  const [range, setRange] = React.useState({
    from: defaultFrom,
    to: defaultTo,
  });
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    setRange({
      from: defaultFrom ?? undefined,
      to: defaultTo ?? undefined,
    });

    if (defaultFrom) {
      setMonth(defaultFrom);
    }

    if (!defaultFrom && !defaultTo) {
      setActivePreset(null);
    }
  }, [defaultFrom, defaultTo]);

  const ref = React.useRef(null);
  const triggerRef = React.useRef(null);
  const [month, setMonth] = React.useState(new Date());
  const [activePreset, setActivePreset] = React.useState(
    "Today",
  );
  const [popoverStyle, setPopoverStyle] = React.useState(
    {},
  );
  const [isMobile, setIsMobile] = React.useState(false);

  // Detect mobile
  React.useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Calculate popover position from trigger button
  const openPopover = () => {
    if (!open && triggerRef.current && !isMobile) {
      const rect = triggerRef.current.getBoundingClientRect();
      const popoverWidth = 560;
      const spaceOnRight = window.innerWidth - rect.left;

      setPopoverStyle({
        position: "fixed",
        top: rect.bottom + 6,
        left:
          spaceOnRight < popoverWidth ? rect.right - popoverWidth : rect.left,
        zIndex: 9999,
        maxHeight: "85vh",
        overflowY: "auto",
      });
    }
    setOpen((prev) => !prev);
  };

  // Close on outside click
  React.useEffect(() => {
    function handleClickOutside(e) {
      if (
        ref.current &&
        !ref.current.contains(e.target) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // ESC support
  React.useEffect(() => {
    const handler = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Financial year (April – March, India style)
  const finYear = (yearStart) => ({
    from: new Date(yearStart, 3, 1),
    to: new Date(yearStart + 1, 2, 31),
  });

  const today = new Date();
  const currentFinStartYear =
    today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;

  const presets = [
    { label: "Today", action: () => ({ from: today, to: today }) },
    {
      label: "Yesterday",
      action: () => {
        const y = subDays(today, 1);
        return { from: y, to: y };
      },
    },
    {
      label: "Last 7 Days",
      action: () => ({ from: subDays(today, 6), to: today }),
    },
    {
      label: "Last 30 Days",
      action: () => ({ from: subDays(today, 29), to: today }),
    },
    {
      label: "Last 60 Days",
      action: () => ({ from: subDays(today, 59), to: today }),
    },
    {
      label: "This Month",
      action: () => ({ from: startOfMonth(today), to: endOfMonth(today) }),
    },
    {
      label: "Last Month",
      action: () => {
        const lm = subMonths(today, 1);
        return { from: startOfMonth(lm), to: endOfMonth(lm) };
      },
    },
    {
      label: "Last 3 Months",
      action: () => ({
        from: startOfMonth(subMonths(today, 2)),
        to: endOfMonth(today),
      }),
    },
    {
      label: "Last 6 Months",
      action: () => ({
        from: startOfMonth(subMonths(today, 5)),
        to: endOfMonth(today),
      }),
    },
    {
      label: "This Year",
      action: () => ({ from: startOfYear(today), to: endOfYear(today) }),
    },
    { label: "This Fin Year", action: () => finYear(currentFinStartYear) },
    { label: "Last Fin Year", action: () => finYear(currentFinStartYear - 1) },
    {
      label: "Last Year",
      action: () => {
        const ly = subYears(today, 1);
        return { from: startOfYear(ly), to: endOfYear(ly) };
      },
    },
    {
      label: `Fin Year ${currentFinStartYear}-${String(currentFinStartYear + 1).slice(-2)}`,
      action: () => finYear(currentFinStartYear),
    },
  ];

  const applyPreset = (label, getRange) => {
    const r = getRange();
    setRange(r);
    setActivePreset(label);
    if (r.from) setMonth(r.from);
  };

  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 21 }, (_, i) => currentYear - 10 + i);

  const applyHandler = () => {
    if (!range) return;
    onApply?.({ from: range.from ?? undefined, to: range.to ?? undefined });
    setOpen(false);
  };

  const label =
    range?.from
      ? `${formatSystemDate(range.from)} - ${formatSystemDate(
          range.to ?? range.from,
        )}`
      : "Select date range";

  const popoverContent = (
    <>
      {/* Backdrop — mobile only */}
      {isMobile && (
        <div
          className="fixed inset-0 bg-black/50 z-[9998]"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Panel */}
      <div
        ref={ref}
        style={
          isMobile
            ? ({
              "--rdp-cell-size": "34px",
              "--rdp-outline": "none",
              "--rdp-outline-selected": "none",
            })
            : ({
              ...popoverStyle,
              "--rdp-cell-size": "30px",
              "--rdp-outline": "none",
              "--rdp-outline-selected": "none",
            })
        }
        className={
          isMobile
            ? "fixed bottom-0 left-0 right-0 z-[9999] bg-white dark:bg-slate-950 rounded-t-xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[75vh] overflow-auto"
            : "bg-white dark:bg-slate-950 rounded-lg shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-row"
        }
      >
        {/* Presets sidebar */}
        <div className="sm:w-[136px] shrink-0 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 p-1.5 overflow-x-auto sm:overflow-x-visible sm:overflow-y-auto sm:max-h-[360px]">
          <div className="flex sm:flex-col gap-0.5 min-w-max sm:min-w-0">
            {presets.map((p) => (
              <button
                type="button"
                key={p.label}
                onClick={() => applyPreset(p.label, p.action)}
                className={`text-left text-[13px] leading-tight px-2.5 py-1.5 rounded-md whitespace-nowrap sm:whitespace-normal transition ${activePreset === p.label
                  ? "bg-indigo-600 text-white"
                  : "hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-600 dark:text-slate-300"
                  }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Calendar panel */}
        <div className="p-2.5 sm:p-3 flex-1 min-w-0">
          <DayPicker
            mode="range"
            selected={range}
            onSelect={(r) => {
              if (!r) {
                setRange(undefined);
                setActivePreset(null);
                return;
              }

              // If only one date is selected, treat it as a one-day range
              if (r.from && !r.to) {
                setRange({
                  from: r.from,
                  to: r.from,
                });
              } else {
                setRange(r);
              }

              setActivePreset(null);
            }}
            month={month}
            onMonthChange={setMonth}
            numberOfMonths={isMobile ? 1 : 2}
            className="pointer-events-auto text-slate-700 dark:text-slate-200"
            classNames={{
              months: "flex flex-col md:flex-row gap-3",
              month: "space-y-1",
              month_grid: "border-collapse",
              weekdays: "text-slate-400 dark:text-slate-500",
              weekday: "text-[11px] font-medium w-8 h-6",
              day: "text-[13px] w-8 h-8 p-0",
              day_button:
                "w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition text-slate-700 dark:text-slate-200",
              today: "font-semibold text-indigo-500 dark:text-indigo-400",
              selected: "bg-indigo-600 text-white rounded-full",
              range_start: "bg-indigo-600 text-white rounded-full",
              range_end: "bg-indigo-600 text-white rounded-full",
              range_middle:
                "!bg-indigo-50 dark:!bg-slate-800/80 !text-slate-700 dark:!text-slate-100 !rounded-none",
              outside: "text-slate-400 dark:text-slate-600",
              disabled: "text-slate-300 dark:text-slate-700",
            }}
            components={{
              MonthCaption: ({ calendarMonth }) => {
                const d = calendarMonth.date;
                return (
                  <div className="flex justify-start gap-1.5 mb-1.5">
                    <ScrollDropdown
                      value={d.getMonth()}
                      options={months.map((m, i) => ({ label: m, value: i }))}
                      onChange={(v) =>
                        setMonth(new Date(d.getFullYear(), v, 1))
                      }
                    />
                    <ScrollDropdown
                      value={d.getFullYear()}
                      options={years.map((y) => ({
                        label: String(y),
                        value: y,
                      }))}
                      onChange={(v) => setMonth(new Date(v, d.getMonth(), 1))}
                    />
                  </div>
                );
              },
            }}
          />

          {/* Actions */}
          <div className="flex justify-between items-center mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setRange({
                  from: undefined,
                  to: undefined,
                });

                setActivePreset(null);

                onApply?.({
                  from: undefined,
                  to: undefined,
                });
              }}
              className="text-red-500 dark:text-red-400 text-[13px] hover:underline"
            >
              Clear
            </button>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3 py-1 rounded-md text-[13px] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyHandler}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1 rounded-md text-[13px]"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="relative inline-block w-full sm:w-auto">
      {/* Trigger */}
      <button
        ref={triggerRef}
        type="button"
        onClick={openPopover}
        className="
          h-10 w-full rounded-xl
          border border-gray-200 dark:border-gray-700
          bg-white dark:bg-gray-800
          px-4
          text-sm
          text-gray-700 dark:text-gray-200
          text-left
          focus:border-indigo-500
          focus:ring-2 focus:ring-indigo-500/20
          outline-none
          transition
        "
      >
        {label}
      </button>

      {/* Portal — renders outside any overflow:hidden parent */}
      {open && typeof document !== "undefined"
        ? createPortal(popoverContent, document.body)
        : null}
    </div>
  );
}
