import React from "react";

export default function ToggleSwitch({
  label,
  leftLabel,
  rightLabel,
  checked,
  onChange,
}) {
  return (
    <>
      <div>
        {label && (
          <label className="block text-sm font-medium text-gray-700 mb-2">
            {label}
          </label>
        )}

        <div className="flex items-center gap-3">
          <span
            className={`text-sm transition ${!checked
              ? "text-indigo-600 font-semibold"
              : "text-gray-500"
              }`}
          >
            {leftLabel}
          </span>

          <button
            type="button"
            onClick={() => onChange(!checked)}
            className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors duration-300 ${checked ? "bg-green-500" : "bg-gray-300"
              }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-300 ${checked ? "translate-x-8" : "translate-x-1"
                }`}
            />
          </button>

          <span
            className={`text-sm transition ${checked
              ? "text-green-600 font-semibold"
              : "text-gray-500"
              }`}
          >
            {rightLabel}
          </span>
        </div>
      </div>
    </>
  );
}