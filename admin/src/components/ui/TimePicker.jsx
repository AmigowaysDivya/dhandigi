import React, { useEffect, useRef, useState } from "react";

const hours = [
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
];

const minutes = Array.from(
  { length: 60 },
  (_, i) => String(i).padStart(2, "0")
);

const periods = ["AM", "PM"];

export default function TimePicker({
  value,
  onChange,
  placeholder = "Select time",
  disabled = false,
}) {
  const [open, setOpen] = useState(false);

  const pickerRef = useRef(null);

  // ----------------------------------------
  // Parse time value
  // Example:
  // "07:30 PM"
  // ----------------------------------------
  const parseTime = (timeValue) => {
    if (!timeValue) {
      return {
        hour: "",
        minute: "",
        period: "",
      };
    }

    const match = timeValue.match(
      /^(\d{1,2}):(\d{2})\s?(AM|PM)$/i
    );

    if (!match) {
      return {
        hour: "",
        minute: "",
        period: "",
      };
    }

    return {
      hour: match[1].padStart(2, "0"),
      minute: match[2],
      period: match[3].toUpperCase(),
    };
  };

  // ----------------------------------------
  // Temporary selected values
  // ----------------------------------------
  const [selectedTime, setSelectedTime] = useState(
    parseTime(value)
  );

  // ----------------------------------------
  // Sync when parent value changes
  // ----------------------------------------
  useEffect(() => {
    setSelectedTime(parseTime(value));
  }, [value]);

  // ----------------------------------------
  // Close when clicking outside
  // ----------------------------------------
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(event.target)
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

  // ----------------------------------------
  // Update selected time
  // ----------------------------------------
  const updateTime = (type, selectedValue) => {
    const newTime = {
      ...selectedTime,
      [type]: selectedValue,
    };

    // Update internal selection first
    setSelectedTime(newTime);

    // Don't update parent until complete
    if (
      !newTime.hour ||
      !newTime.minute ||
      !newTime.period
    ) {
      return;
    }

    const formattedTime =
      `${newTime.hour}:${newTime.minute} ${newTime.period}`;

    // Send complete value to parent
    onChange(formattedTime);

    // Close picker after complete selection
    setOpen(false);
  };

  return (
    <div
      ref={pickerRef}
      className="relative w-full"
    >
      {/* Input */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setOpen((prev) => !prev);
          }
        }}
        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm outline-none transition ${disabled
            ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
            : "border-slate-300 bg-white text-slate-800 hover:border-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          }`}
      >
        <span
          className={
            value
              ? "text-slate-800"
              : "text-slate-400"
          }
        >
          {value || placeholder}
        </span>

        <span className="text-slate-400">
          🕐
        </span>
      </button>

      {/* Picker */}
      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-full min-w-[280px] rounded-lg border border-slate-200 bg-white p-3 shadow-lg">

          {/* Selected Time */}
          <div className="mb-3 rounded-md bg-slate-100 px-3 py-2 text-center text-sm font-semibold text-slate-700">
            {selectedTime.hour &&
              selectedTime.minute &&
              selectedTime.period
              ? `${selectedTime.hour}:${selectedTime.minute} ${selectedTime.period}`
              : "Select Time"}
          </div>

          {/* Columns */}
          <div className="grid grid-cols-3 gap-2">

            {/* Hours */}
            <div>
              <div className="mb-1 text-center text-xs font-medium text-slate-400">
                Hour
              </div>

              <div className="max-h-48 overflow-y-auto rounded-md border border-slate-200 p-1">
                {hours.map((hour) => (
                  <button
                    key={hour}
                    type="button"
                    onClick={() =>
                      updateTime(
                        "hour",
                        hour
                      )
                    }
                    className={`w-full rounded px-2 py-1.5 text-sm transition ${selectedTime.hour ===
                        hour
                        ? "bg-blue-600 text-white"
                        : "text-slate-700 hover:bg-slate-100"
                      }`}
                  >
                    {hour}
                  </button>
                ))}
              </div>
            </div>

            {/* Minutes */}
            <div>
              <div className="mb-1 text-center text-xs font-medium text-slate-400">
                Minute
              </div>

              <div className="max-h-48 overflow-y-auto rounded-md border border-slate-200 p-1">
                {minutes.map((minute) => (
                  <button
                    key={minute}
                    type="button"
                    onClick={() =>
                      updateTime(
                        "minute",
                        minute
                      )
                    }
                    className={`w-full rounded px-2 py-1.5 text-sm transition ${selectedTime.minute ===
                        minute
                        ? "bg-blue-600 text-white"
                        : "text-slate-700 hover:bg-slate-100"
                      }`}
                  >
                    {minute}
                  </button>
                ))}
              </div>
            </div>

            {/* AM / PM */}
            <div>
              <div className="mb-1 text-center text-xs font-medium text-slate-400">
                Period
              </div>

              <div className="rounded-md border border-slate-200 p-1">
                {periods.map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() =>
                      updateTime(
                        "period",
                        period
                      )
                    }
                    className={`mb-1 w-full rounded px-2 py-2 text-sm transition last:mb-0 ${selectedTime.period ===
                        period
                        ? "bg-blue-600 text-white"
                        : "text-slate-700 hover:bg-slate-100"
                      }`}
                  >
                    {period}
                  </button>
                ))}
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}