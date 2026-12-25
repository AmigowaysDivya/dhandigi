import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

const intervalOptions = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
];

const emptyCompoundEntry = () => ({ fromDate: "", toDate: "", percentage: "", interval: "DAILY",valueType: "PERCENTAGE",
  value: "" });

const defaultFormData = {
  enabled: "NO",
  bonusType: "SIMPLE",
  interval: "DAILY",
  bonus: "",
  compound: [],
};

const calculateTotalDays = (fromDate, toDate) => {
  if (!fromDate || !toDate) return null;

  const from = new Date(fromDate);
  const to = new Date(toDate);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
    return null;
  }

  const diffMs = to.getTime() - from.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  return diffDays + 1; // inclusive of both start and end date
};

const handleCompoundEntryChange = (index, field, value) => {
  setFormData((prev) => {
    const updated = [...prev.compound];
    updated[index] = { ...updated[index], [field]: value };
    return { ...prev, compound: updated };
  });
};

export default function BonusSettings() {
  const [formData, setFormData] = useState(defaultFormData);
  const [initialData, setInitialData] = useState(defaultFormData);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const getSettings = async () => {
    try {
      setLoading(true);

    const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("get-bonus-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (data.success && data.data) {
        const settings = data.data;

        const loadedData = {
          enabled: settings.enabled === "YES" ? "YES" : "NO",
          bonusType: settings.bonusType === "COMPOUND" ? "COMPOUND" : "SIMPLE",
          interval: settings.interval || "DAILY",
          bonus:
            settings.bonus !== undefined && settings.bonus !== null
              ? String(settings.bonus)
              : "",
          compound:
            Array.isArray(settings.compound) && settings.compound.length > 0
              ? settings.compound.map((entry) => ({
                  fromDate: entry.fromDate || "",
                  toDate: entry.toDate || "",
                  interval: entry.interval || "DAILY",
                  valueType: "PERCENTAGE",
                  value:
                    entry.value !== undefined && entry.value !== null
                      ? String(
                          entry.valueType === "PERCENTAGE"
                            ? Number(entry.value) * 100
                            : entry.value
                        )
                      : "",
                }))
              : [],
        };

        setFormData(loadedData);
        setInitialData(loadedData);
      }
    } catch (error) {
      console.error("Failed to fetch bonus settings:", error);
      // toast.error("Failed to load bonus settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getSettings();
  }, []);

  const handleIntervalChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      interval: e.target.value,
    }));
  };

  const handleBonusChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      bonus: e.target.value,
    }));
  };

  const handleBonusTypeChange = (type) => {
    setFormData((prev) => ({
      ...prev,
      bonusType: type,
      compound:
        type === "COMPOUND" && prev.compound.length === 0
          ? [emptyCompoundEntry()]
          : prev.compound,
    }));
  };

  const handleCompoundEntryChange = (index, field, value) => {
    setFormData((prev) => {
      const updated = [...prev.compound];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, compound: updated };
    });
  };

  const handleAddCompoundEntry = () => {
    setFormData((prev) => ({
      ...prev,
      compound: [...prev.compound, emptyCompoundEntry()],
    }));
  };

  const handleRemoveCompoundEntry = (index) => {
    setFormData((prev) => ({
      ...prev,
      compound: prev.compound.filter((_, i) => i !== index),
    }));
  };

  const getCompoundPayload = () => {
  return formData.compound.map((entry) => {
    const enteredValue = parseFloat(entry.value || 0);

    return {
      fromDate: entry.fromDate,
      toDate: entry.toDate,
      interval: entry.interval,
      percentage:
        entry.valueType === "PERCENTAGE"
          ? enteredValue / 100
          : enteredValue,
    };
  });
};

  const getDirtyPayload = () => {
    const dirty = {};

    if (formData.enabled !== initialData.enabled) {
      dirty.enabled = formData.enabled;
    }

    if (formData.bonusType !== initialData.bonusType) {
      dirty.bonusType = formData.bonusType;
    }

    if (formData.interval !== initialData.interval) {
      dirty.interval = formData.interval;
    }

    if (formData.bonus !== initialData.bonus) {
      dirty.bonus = formData.bonus;
    }

    if (
      JSON.stringify(formData.compound) !== JSON.stringify(initialData.compound)
    ) {
      dirty.compound = getCompoundPayload();
    }

    return dirty;
  };

  const isDirty = Object.keys(getDirtyPayload()).length > 0;

  const handleSave = async (e) => {
    e.preventDefault();

    if (formData.bonusType === "COMPOUND" && formData.compound.length === 0) {
      toast.error("Add at least one compound entry");
      return;
    }

    try {
      setSaving(true);

      const dirtyPayload = getDirtyPayload();

      if (Object.keys(dirtyPayload).length === 0) {
        toast.info("No changes to save");
        setSaving(false);
        return;
      }

    const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("save-bonus-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(dirtyPayload),
      });

      const data = await response.json();
      if (data.success) {
        toast.success("Settings saved successfully");
        setInitialData(formData);
      } else {
        toast.error(data.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Failed to save bonus settings:", error);
      toast.error("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full">
      <div className="mb-4">
        <h1 className="text-[26px] font-bold text-teal-700 mb-5">
          Interest Settings
          <p className="mt-1 text-sm text-gray-500">
            Configure interest interval and interest percentage.
          </p>
        </h1>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <form onSubmit={handleSave}>
          {/* Enable Bonus */}
          <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
            <div>
              <label className="text-sm font-semibold text-gray-800">
                Enable Interest
              </label>

              <p className="text-xs text-gray-500 mt-1">
                Enable or disable interest functionality.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`text-sm font-medium ${
                  formData.enabled === "YES"
                    ? "text-[#086656]"
                    : "text-gray-500"
                }`}
              >
                {formData.enabled === "YES" ? "Yes" : "No"}
              </span>

              <button
                type="button"
                role="switch"
                aria-checked={formData.enabled === "YES"}
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    enabled: prev.enabled === "YES" ? "NO" : "YES",
                  }))
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none ${
                  formData.enabled === "YES" ? "bg-[#086656]" : "bg-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    formData.enabled === "YES"
                      ? "translate-x-5"
                      : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Bonus Type toggle */}
          <div className="px-6 py-5 border-b border-gray-100">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div>
                <label className="text-sm font-semibold text-gray-800">
                  Interest Type
                  <span className="text-red-500 ml-1">*</span>
                </label>
                <p className="text-xs text-gray-500 mt-1">
                  Choose Fixed or Customized interest calculation.
                </p>
              </div>

              <div className="md:col-span-2">
                <div className="inline-flex rounded-lg border border-gray-300 p-1 bg-gray-50">
                  <button
                    type="button"
                    onClick={() => handleBonusTypeChange("SIMPLE")}
                    className={`px-4 h-8 rounded-md text-sm font-medium transition-colors ${
                      formData.bonusType === "SIMPLE"
                        ? "bg-[#086656] text-white shadow-sm"
                        : "text-gray-600 hover:text-gray-800"
                    }`}
                  >
                    Fixed
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBonusTypeChange("COMPOUND")}
                    className={`px-4 h-8 rounded-md text-sm font-medium transition-colors ${
                      formData.bonusType === "COMPOUND"
                        ? "bg-[#086656] text-white shadow-sm"
                        : "text-gray-600 hover:text-gray-800"
                    }`}
                  >
                    Customize
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Simple interest fields */}
          {formData.bonusType === "SIMPLE" && (
            <>
              <div className="px-6 py-5 border-b border-gray-100">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                  <div>
                    <label className="text-sm font-semibold text-gray-800">
                      Interval
                      <span className="text-red-500 ml-1">*</span>
                    </label>

                    <p className="text-xs text-gray-500 mt-1">
                      Select how often the interest is applied.
                    </p>
                  </div>

                  <div className="md:col-span-2">
                    <select
                      value={formData.interval}
                      onChange={handleIntervalChange}
                      required
                      className="w-full max-w-sm h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
                    >
                      {intervalOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="px-6 py-5 border-b border-gray-100">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                  <div>
                    <label className="text-sm font-semibold text-gray-800">
                      Interest (%)
                      <span className="text-red-500 ml-1">*</span>
                    </label>

                    <p className="text-xs text-gray-500 mt-1">
                      Enter the interest percentage.
                    </p>
                  </div>

                  <div className="md:col-span-2">
                    <div className="relative w-full max-w-sm">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={formData.bonus}
                        onChange={handleBonusChange}
                        required
                        placeholder="Enter bonus percentage"
                        className="w-full h-10 rounded-lg border border-gray-300 bg-white px-3 pr-10 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
                      />

                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-500">
                        %
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Compound interest entries */}
          {formData.bonusType === "COMPOUND" && (
            <div className="px-6 py-5 border-b border-gray-100">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <label className="text-sm font-semibold text-gray-800">
                    Compound Entries
                    <span className="text-red-500 ml-1">*</span>
                  </label>
                  <p className="text-xs text-gray-500 mt-1">
                    Add date ranges with their bonus percentage.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddCompoundEntry}
                  className="px-3 h-9 rounded-lg border border-[#086656] text-[#086656] text-sm font-semibold hover:bg-[#086656]/5 transition-colors"
                >
                  + Add Entry
                </button>
              </div>

              <div className="space-y-3">
                {formData.compound.length === 0 && (
                  <p className="text-sm text-gray-400 italic">
                    No entries added yet.
                  </p>
                )}

                {formData.compound.map((entry, index) => {
                  const totalDays = calculateTotalDays(
                    entry.fromDate,
                    entry.toDate
                  );

                  return (
                    <div
                      key={index}
                      className="grid grid-cols-1 md:grid-cols-[1fr_1fr_0.8fr_1fr_1fr_auto] gap-3 items-end bg-gray-50 rounded-lg p-3 border border-gray-100"
                    >
                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">
                          From Date
                        </label>
                        <input
                          type="date"
                          value={entry.fromDate}
                          onChange={(e) =>
                            handleCompoundEntryChange(
                              index,
                              "fromDate",
                              e.target.value
                            )
                          }
                          required
                          className="w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">
                          To Date
                        </label>
                        <input
                          type="date"
                          value={entry.toDate}
                          onChange={(e) =>
                            handleCompoundEntryChange(
                              index,
                              "toDate",
                              e.target.value
                            )
                          }
                          required
                          min={entry.fromDate || undefined}
                          className="w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">
                          Duration
                        </label>
                        <div className="w-full h-10 rounded-lg border border-gray-200 bg-gray-100 px-3 flex items-center text-sm text-gray-600">
                          {totalDays ?? "—"}
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">
                          Interval
                        </label>

                        <select
                          value={entry.interval}
                          onChange={(e) =>
                            handleCompoundEntryChange(
                              index,
                              "interval",
                              e.target.value
                            )
                          }
                          required
                          className="w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
                        >
                          {intervalOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600 mb-1 block">
                          Value
                        </label>

                        <div className="flex items-center gap-2">
                          <div className="inline-flex rounded-lg border border-gray-300 p-1 bg-gray-50 h-10">
                            <button
                              type="button"
                              onClick={() => {
                                handleCompoundEntryChange(index, "valueType", "FLAT");
                                handleCompoundEntryChange(index, "value", "");
                              }}
                              className={`px-3 h-8 rounded-md text-xs font-medium transition-colors ${
                                entry.valueType === "FLAT"
                                  ? "bg-[#086656] text-white shadow-sm"
                                  : "text-gray-600 hover:text-gray-800"
                              }`}
                            >
                              Fixed
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                handleCompoundEntryChange(index, "valueType", "PERCENTAGE");
                                handleCompoundEntryChange(index, "value", "");
                              }}
                              className={`px-3 h-8 rounded-md text-xs font-medium transition-colors ${
                                entry.valueType === "PERCENTAGE"
                                  ? "bg-[#086656] text-white shadow-sm"
                                  : "text-gray-600 hover:text-gray-800"
                              }`}
                            >
                              Percentage
                            </button>
                          </div>

                          {/* Value Input */}
                          <div className="relative flex-1">
                            <input
                              type="number"
                              min="0"
                              step={entry.valueType === "PERCENTAGE" ? "0.01" : "1"}
                              value={entry.value}
                              onChange={(e) =>
                                handleCompoundEntryChange(
                                  index,
                                  "value",
                                  e.target.value
                                )
                              }
                              required
                              placeholder={
                                entry.valueType === "PERCENTAGE"
                                  ? "0.00"
                                  : "0"
                              }
                              className="w-full h-10 rounded-lg border border-gray-300 bg-white px-3 pr-10 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
                            />

                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-500">
                              {entry.valueType === "PERCENTAGE" ? "%" : "₹"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveCompoundEntry(index)}
                        disabled={formData.compound.length === 1}
                        title={
                          formData.compound.length === 1
                            ? "At least one entry is required"
                            : "Remove entry"
                        }
                        className="h-10 w-10 flex items-center justify-center rounded-lg border border-red-200 text-red-500 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="px-6 py-4 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={saving || loading || !isDirty}
              className="px-6 h-10 rounded-lg bg-[#086656] hover:bg-[#075548] disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors"
            >
              {saving ? "Saving..." : "Update Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}