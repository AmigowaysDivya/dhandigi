import { useEffect, useState } from "react";
import { Loader2, Save, Clock3 } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../api/Urls";

const SOURCE_SETTINGS = [
  {
    key: "digigold_silver",
    label: "Digigold / Silver",
    description: "Customers using Digigold or Silver services.",
  },
  {
    key: "chit",
    label: "Chit",
    description: "Customers participating in Chit schemes.",
  },
  {
    key: "ecommerce",
    label: "E-commerce",
    description: "Customers using E-commerce services.",
  },
  {
    key: "loan",
    label: "Loan",
    description: "Customers using Loan services.",
  },
];

const PERIOD_OPTIONS = [
  {
    value: "day",
    label: "Days",
  },
  {
    value: "week",
    label: "Weeks",
  },
  {
    value: "month",
    label: "Months",
  },
  {
    value: "year",
    label: "Years",
  },
];

// Period dropdown options for the Chit "Flexible" non-paid threshold
const FLEXIBLE_PERIOD_OPTIONS = [
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
];

const FLEXIBLE_ALLOWED_UNITS = FLEXIBLE_PERIOD_OPTIONS.map((o) => o.value);

const SIP_NON_PAID_FIELDS = [
  { field: "sipDailyNonPaidPeriodValue", label: "Daily" },
  { field: "sipWeeklyNonPaidPeriodValue", label: "Weekly" },
  { field: "sipMonthlyNonPaidPeriodValue", label: "Monthly" },
];

const CHIT_NON_PAID_FIELDS = [
  { field: "chitDailyNonPaidPeriodValue", label: "Daily" },
  { field: "chitWeeklyNonPaidPeriodValue", label: "Weekly" },
  { field: "chitMonthlyNonPaidPeriodValue", label: "Monthly" },
  {
    field: "chitFlexibleNonPaidPeriodValue",
    unitField: "chitFlexibleNonPaidPeriodUnit",
    label: "Flexible",
  },
];

const UserStatusSettings = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [settings, setSettings] = useState({
    digigold_silver: {
      id: null,

      periodValue: "",
      periodUnit: "month",

      nonPaidPeriodValue: "",
      nonPaidPeriodUnit: "month",

      sipDailyNonPaidPeriodValue: "",
      sipWeeklyNonPaidPeriodValue: "",
      sipMonthlyNonPaidPeriodValue: "",

      status: "1",
    },

    chit: {
      id: null,

      periodValue: "",
      periodUnit: "month",

      nonPaidPeriodValue: "",
      nonPaidPeriodUnit: "month",

      chitDailyNonPaidPeriodValue: "",
      chitWeeklyNonPaidPeriodValue: "",
      chitMonthlyNonPaidPeriodValue: "",
      chitFlexibleNonPaidPeriodValue: "",
      chitFlexibleNonPaidPeriodUnit: "day",

      status: "1",
    },

    ecommerce: {
      id: null,

      periodValue: "",
      periodUnit: "month",

      nonPaidPeriodValue: "",
      nonPaidPeriodUnit: "month",

      status: "1",
    },

    loan: {
      id: null,

      periodValue: "",
      periodUnit: "month",

      nonPaidPeriodValue: "",
      nonPaidPeriodUnit: "month",

      status: "1",
    },
  });

  // ============================================================
  // HEADERS
  // ============================================================

  const getHeaders = () => {
    const token = localStorage.getItem("token");

    return {
      "Content-Type": "application/json",
      ...(token
        ? {
            Authorization: `Bearer ${token}`,
          }
        : {}),
    };
  };

  // ============================================================
  // FETCH SETTINGS
  // ============================================================

  const fetchSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();
      navigate("/login");

      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url("user-status-settings/list"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({}),
        },
      );

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();

        toast.error("Your session has expired. Please log in again.");

        navigate("/login");

        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(
          result?.message || "Failed to fetch user status settings.",
        );
      }

      const data = Array.isArray(result?.data) ? result.data : [];

      setSettings((prev) => {
        const updated = { ...prev };

        data.forEach((item) => {
          const sourceType = String(item.sourceType || "")
            .trim()
            .toLowerCase();

          if (!updated[sourceType]) {
            return;
          }

          updated[sourceType] = {
            ...updated[sourceType],

            id: item.id ?? null,

            periodValue:
              item.periodValue !== null && item.periodValue !== undefined
                ? String(item.periodValue)
                : "",

            periodUnit: item.periodUnit || "month",

            nonPaidPeriodValue:
              item.nonPaidPeriodValue !== null &&
              item.nonPaidPeriodValue !== undefined
                ? String(item.nonPaidPeriodValue)
                : "",

            nonPaidPeriodUnit: item.nonPaidPeriodUnit || "month",

            sipDailyNonPaidPeriodValue:
              item.sipDailyNonPaidPeriodValue != null
                ? String(item.sipDailyNonPaidPeriodValue)
                : "",
            sipWeeklyNonPaidPeriodValue:
              item.sipWeeklyNonPaidPeriodValue != null
                ? String(item.sipWeeklyNonPaidPeriodValue)
                : "",
            sipMonthlyNonPaidPeriodValue:
              item.sipMonthlyNonPaidPeriodValue != null
                ? String(item.sipMonthlyNonPaidPeriodValue)
                : "",
            chitDailyNonPaidPeriodValue:
              item.chitDailyNonPaidPeriodValue != null
                ? String(item.chitDailyNonPaidPeriodValue)
                : "",
            chitWeeklyNonPaidPeriodValue:
              item.chitWeeklyNonPaidPeriodValue != null
                ? String(item.chitWeeklyNonPaidPeriodValue)
                : "",
            chitMonthlyNonPaidPeriodValue:
              item.chitMonthlyNonPaidPeriodValue != null
                ? String(item.chitMonthlyNonPaidPeriodValue)
                : "",
            chitFlexibleNonPaidPeriodValue:
              item.chitFlexibleNonPaidPeriodValue != null
                ? String(item.chitFlexibleNonPaidPeriodValue)
                : "",
            chitFlexibleNonPaidPeriodUnit:
              item.chitFlexibleNonPaidPeriodUnit || "day",

            status:
              item.status !== null && item.status !== undefined
                ? String(item.status)
                : "1",
          };
        });

        return updated;
      });
    } catch (error) {
      console.error("Fetch user status settings error:", error);

      toast.error(error?.message || "Failed to fetch user status settings.");
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // HANDLE VALUE CHANGE
  // ============================================================

  const handleChange = (sourceType, field, value) => {
    setSettings((prev) => ({
      ...prev,
      [sourceType]: {
        ...prev[sourceType],
        [field]: value,
      },
    }));
  };

  // ============================================================
  // SAVE SETTINGS
  // ============================================================

  const handleSave = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();
      navigate("/login");

      return;
    }

    // ----------------------------------------------------------
    // VALIDATION
    // ----------------------------------------------------------

    for (const source of SOURCE_SETTINGS) {
      const current = settings[source.key];

      // --------------------------------------------------------
      // MAIN INACTIVE PERIOD
      // --------------------------------------------------------

      if (
        current.periodValue === "" ||
        current.periodValue === null ||
        current.periodValue === undefined
      ) {
        toast.error(`Please enter the period value for ${source.label}.`);

        return;
      }

      const value = Number(current.periodValue);

      if (!Number.isInteger(value) || value <= 0) {
        toast.error(
          `Period value for ${source.label} must be a positive number.`,
        );

        return;
      }

      if (!current.periodUnit) {
        toast.error(`Please select a period for ${source.label}.`);

        return;
      }

      // --------------------------------------------------------
      // Legacy non-paid cutoff remains for E-commerce and Loan.
      if (["loan"].includes(source.key)) {
        if (
          current.nonPaidPeriodValue === "" ||
          current.nonPaidPeriodValue === null ||
          current.nonPaidPeriodValue === undefined
        ) {
          toast.error(
            `Please enter the non-paid period value for ${source.label}.`,
          );

          return;
        }

        const nonPaidValue = Number(current.nonPaidPeriodValue);

        if (!Number.isInteger(nonPaidValue) || nonPaidValue <= 0) {
          toast.error(
            `Non-paid period value for ${source.label} must be a positive number.`,
          );

          return;
        }

        if (!current.nonPaidPeriodUnit) {
          toast.error(`Please select a non-paid period for ${source.label}.`);

          return;
        }
      }

      // --------------------------------------------------------
      if (source.key === "digigold_silver") {
        for (const { field, label } of SIP_NON_PAID_FIELDS) {
          const value = Number(current[field]);
          if (!Number.isInteger(value) || value <= 0) {
            toast.error(
              `Please enter a positive non-paid status threshold for ${label}.`,
            );
            return;
          }
        }
      }

      if (source.key === "chit") {
        for (const { field, label } of CHIT_NON_PAID_FIELDS) {
          const value = Number(current[field]);
          if (!Number.isInteger(value) || value <= 0) {
            toast.error(
              `Please enter a positive non-paid period for Chit (${label}).`,
            );
            return;
          }
        }

        if (!FLEXIBLE_ALLOWED_UNITS.includes(current.chitFlexibleNonPaidPeriodUnit)) {
          toast.error("Please select a period for Chit (Flexible).");
          return;
        }
      }
    }

    try {
      setSaving(true);

      // --------------------------------------------------------
      // SAVE EACH SOURCE
      // --------------------------------------------------------

      for (const source of SOURCE_SETTINGS) {
        const current = settings[source.key];

        const payload = {
          ...(current.id ? { id: current.id } : {}),

          sourceType: source.key,

          periodValue: Number(current.periodValue),

          periodUnit: current.periodUnit,

          // ----------------------------------------------------
          // NON-PAID PERIOD
          // ----------------------------------------------------

          ...(source.key === "loan"
            ? {
                nonPaidPeriodValue: Number(current.nonPaidPeriodValue),

                nonPaidPeriodUnit: current.nonPaidPeriodUnit,
              }
            : {}),

          // ----------------------------------------------------
          ...(source.key === "digigold_silver"
            ? Object.fromEntries(
                SIP_NON_PAID_FIELDS.map(({ field }) => [
                  field,
                  Number(current[field]),
                ]),
              )
            : {}),

          ...(source.key === "chit"
            ? {
                ...Object.fromEntries(
                  CHIT_NON_PAID_FIELDS.map(({ field }) => [
                    field,
                    Number(current[field]),
                  ]),
                ),
                chitFlexibleNonPaidPeriodUnit:
                  current.chitFlexibleNonPaidPeriodUnit,
              }
            : {}),

          status: String(current.status || "1"),
        };

        const response = await fetch(GetbaseUrl_Url("user-status-settings"), {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify(payload),
        });

        const result = await response.json();

        if (response.status === 401) {
          localStorage.clear();

          toast.error("Your session has expired. Please log in again.");

          navigate("/login");

          return;
        }

        if (!response.ok || !result?.success) {
          throw new Error(
            result?.message || `Failed to save ${source.label} settings.`,
          );
        }

        // ------------------------------------------------------
        // UPDATE ID AFTER CREATE
        // ------------------------------------------------------

        if (result?.data?.id) {
          setSettings((prev) => ({
            ...prev,
            [source.key]: {
              ...prev[source.key],
              id: result.data.id,
            },
          }));
        }
      }

      toast.success("User status settings saved successfully.");
    } catch (error) {
      console.error("Save user status settings error:", error);

      toast.error(error?.message || "Failed to save user status settings.");
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // LOAD
  // ============================================================

  useEffect(() => {
    fetchSettings();
  }, []);

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 size={20} className="animate-spin" />
          Loading settings...
        </div>
      </div>
    );
  }

  // ============================================================
  // RETURN
  // ============================================================

  return (
    <>
      {/* ======================================================
          HEADER
      ======================================================= */}

      <div className="mb-6">
        <h2 className="text-2xl font-bold text-green-800">
          User Status Settings
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          Configure when customers should be considered inactive for each
          source.
        </p>
      </div>

      {/* ======================================================
          FORM CARD
      ======================================================= */}

      <div
        className="
          w-full
          overflow-hidden
          rounded-xl
          border
          border-gray-200
          bg-white
          shadow-sm
          dark:border-gray-700
          dark:bg-gray-900
        "
      >
        {/* ====================================================
            SECTIONS
        ===================================================== */}

        <div className="divide-y divide-gray-200 dark:divide-gray-700">
          {SOURCE_SETTINGS.map((source) => {
            const current = settings[source.key];

            return (
              <div key={source.key} className="p-6">
                {/* SECTION HEADER */}

                <div className="mb-5 flex items-start gap-3">
                  <div
                    className="
                      flex
                      h-10
                      w-10
                      shrink-0
                      items-center
                      justify-center
                      rounded-lg
                      bg-green-50
                      text-green-700
                      dark:bg-green-900/20
                      dark:text-green-400
                    "
                  >
                    <Clock3 size={19} />
                  </div>

                  <div>
                    <h3
                      className="
                        text-base
                        font-semibold
                        text-gray-800
                        dark:text-gray-100
                      "
                    >
                      {source.label}
                    </h3>

                    <p
                      className="
                        mt-1
                        text-xs
                        text-gray-500
                        dark:text-gray-400
                      "
                    >
                      {source.description}
                    </p>
                  </div>
                </div>

                {/* ==================================================
                    MAIN INACTIVE PERIOD
                =================================================== */}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* PERIOD VALUE */}

                  <div>
                    <label
                      className="
                        mb-2
                        block
                        text-sm
                        font-medium
                        text-gray-700
                        dark:text-gray-300
                      "
                    >
                      Consider inactive after
                    </label>

                    <input
                      minLength={1}
                      value={current.periodValue}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, "");

                        handleChange(source.key, "periodValue", value);
                      }}
                      placeholder="Enter value"
                      className="
                        h-11
                        w-full
                        rounded-lg
                        border
                        border-gray-300
                        bg-white
                        px-3
                        text-sm
                        text-gray-800
                        outline-none
                        transition
                        placeholder:text-gray-400
                        focus:border-green-600
                        focus:ring-1
                        focus:ring-green-600
                        dark:border-gray-700
                        dark:bg-gray-800
                        dark:text-gray-200
                      "
                    />
                  </div>

                  {/* PERIOD UNIT */}

                  <div>
                    <label
                      className="
                        mb-2
                        block
                        text-sm
                        font-medium
                        text-gray-700
                        dark:text-gray-300
                      "
                    >
                      Period
                    </label>

                    <select
                      value={current.periodUnit}
                      onChange={(e) =>
                        handleChange(source.key, "periodUnit", e.target.value)
                      }
                      className="
                        h-11
                        w-full
                        rounded-lg
                        border
                        border-gray-300
                        bg-white
                        px-3
                        text-sm
                        text-gray-800
                        outline-none
                        transition
                        focus:border-green-600
                        focus:ring-1
                        focus:ring-green-600
                        dark:border-gray-700
                        dark:bg-gray-800
                        dark:text-gray-200
                      "
                    >
                      <option value="">Select period</option>

                      {PERIOD_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* MAIN PREVIEW */}

                {current.periodValue && current.periodUnit && (
                  <div
                    className="
                        mt-4
                        rounded-lg
                        bg-gray-50
                        px-4
                        py-3
                        text-xs
                        text-gray-500
                        dark:bg-gray-800
                        dark:text-gray-400
                      "
                  >
                    Customers from{" "}
                    <span className="font-semibold text-gray-700 dark:text-gray-200">
                      {source.label}
                    </span>{" "}
                    will be considered inactive after{" "}
                    <span className="font-semibold text-green-700 dark:text-green-400">
                      {current.periodValue} {current.periodUnit}
                      {Number(current.periodValue) !== 1 ? "s" : ""}
                    </span>
                    .
                  </div>
                )}

                {/* ====================================================
                    NON-PAID SETTINGS
                ===================================================== */}

                {["loan"].includes(source.key) && (
                  <div className="mt-5 border-t border-gray-100 pt-5 dark:border-gray-800">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {/* NON-PAID VALUE */}

                      <div>
                        <label
                          className="
                            mb-2
                            block
                            text-sm
                            font-medium
                            text-gray-700
                            dark:text-gray-300
                          "
                        >
                          Consider non-paid after
                        </label>

                        <input
                          type="number"
                          min="1"
                          value={current.nonPaidPeriodValue}
                          onChange={(e) => {
                            const value = e.target.value.replace(/\D/g, "");

                            handleChange(
                              source.key,
                              "nonPaidPeriodValue",
                              value,
                            );
                          }}
                          onWheel={(e) => e.currentTarget.blur()}
                          placeholder="Enter value"
                          className="
                            h-11
                            w-full
                            rounded-lg
                            border
                            border-gray-300
                            bg-white
                            px-3
                            text-sm
                            text-gray-800
                            outline-none
                            transition
                            placeholder:text-gray-400
                            focus:border-green-600
                            focus:ring-1
                            focus:ring-green-600
                            dark:border-gray-700
                            dark:bg-gray-800
                            dark:text-gray-200
                          "
                        />
                      </div>

                      {/* NON-PAID UNIT */}

                      <div>
                        <label
                          className="
                            mb-2
                            block
                            text-sm
                            font-medium
                            text-gray-700
                            dark:text-gray-300
                          "
                        >
                          Period
                        </label>

                        <select
                          value={current.nonPaidPeriodUnit}
                          onChange={(e) =>
                            handleChange(
                              source.key,
                              "nonPaidPeriodUnit",
                              e.target.value,
                            )
                          }
                          className="
                            h-11
                            w-full
                            rounded-lg
                            border
                            border-gray-300
                            bg-white
                            px-3
                            text-sm
                            text-gray-800
                            outline-none
                            transition
                            focus:border-green-600
                            focus:ring-1
                            focus:ring-green-600
                            dark:border-gray-700
                            dark:bg-gray-800
                            dark:text-gray-200
                          "
                        >
                          <option value="">Select period</option>

                          {PERIOD_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* NON-PAID PREVIEW */}

                    {current.nonPaidPeriodValue &&
                      current.nonPaidPeriodUnit && (
                        <div
                          className="
                            mt-4
                            rounded-lg
                            bg-gray-50
                            px-4
                            py-3
                            text-xs
                            text-gray-500
                            dark:bg-gray-800
                            dark:text-gray-400
                          "
                        >
                          Customers from{" "}
                          <span className="font-semibold text-gray-700 dark:text-gray-200">
                            {source.label}
                          </span>{" "}
                          will be considered{" "}
                          <span className="font-semibold text-green-700 dark:text-green-400">
                            non-paid
                          </span>{" "}
                          after{" "}
                          <span className="font-semibold text-green-700 dark:text-green-400">
                            {current.nonPaidPeriodValue}{" "}
                            {current.nonPaidPeriodUnit}
                            {Number(current.nonPaidPeriodValue) !== 1
                              ? "s"
                              : ""}
                          </span>
                          .
                        </div>
                      )}
                  </div>
                )}

                {source.key === "chit" && (
                  <CadenceThresholdInputs
                    title="Non-paid for Chit"
                    sourceType={source.key}
                    fields={CHIT_NON_PAID_FIELDS}
                    current={current}
                    onChange={handleChange}
                  />
                )}

                {source.key === "digigold_silver" && (
                  <CadenceThresholdInputs
                    title="Non-paid status"
                    sourceType={source.key}
                    fields={SIP_NON_PAID_FIELDS}
                    current={current}
                    onChange={handleChange}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* ====================================================
            FOOTER
        ===================================================== */}

        <div
          className="
            flex
            items-center
            justify-end
            border-t
            border-gray-200
            bg-gray-50
            px-6
            py-4
            dark:border-gray-700
            dark:bg-gray-800/50
          "
        >
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="
              inline-flex
              items-center
              gap-2
              rounded-lg
              bg-green-800
              px-6
              py-2.5
              text-sm
              font-semibold
              text-white
              transition
              hover:bg-green-900
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
          >
            {saving ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}

            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </div>
    </>
  );
};

const CadenceThresholdInputs = ({
  title,
  sourceType,
  fields,
  current,
  onChange,
}) => (
  <div className="mt-5 border-t border-gray-100 pt-5 dark:border-gray-800">
    <h4 className="mb-3 text-sm font-medium text-gray-700 dark:text-gray-300">
      {title}
    </h4>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {fields.map(({ field, label, unitField }) => (
        <label
          key={field}
          className="block text-sm text-gray-700 dark:text-gray-300"
        >
          <span className="mb-2 block font-medium">{label}</span>

          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              value={current[field]}
              onChange={(event) =>
                onChange(
                  sourceType,
                  field,
                  event.target.value.replace(/\D/g, ""),
                )
              }
              onWheel={(event) => event.currentTarget.blur()}
              placeholder={unitField ? "Enter value" : "Missed occurrences"}
              className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            />

            {unitField && (
              <select
                value={current[unitField]}
                onChange={(event) =>
                  onChange(sourceType, unitField, event.target.value)
                }
                className="h-11 w-40 shrink-0 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none transition focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
              >
                {FLEXIBLE_PERIOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">
            {unitField
              ? `Non-paid after ${current[field] || "N"} ${current[unitField]}${
                  Number(current[field]) !== 1 ? "s" : ""
                } without payment`
              : `Consecutive missed ${label.toLowerCase()} occurrences`}
          </span>
        </label>
      ))}
    </div>
  </div>
);

export default UserStatusSettings;
