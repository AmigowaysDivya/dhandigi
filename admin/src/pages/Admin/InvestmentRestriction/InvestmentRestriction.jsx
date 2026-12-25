import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

// ========================================
// INDIAN STATES
// ========================================

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

// ========================================
// TOGGLE SWITCH
// ========================================

function ToggleSwitch({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none ${
        checked ? "bg-green-600" : "bg-gray-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

// ========================================
// SEARCHABLE STATE MULTI SELECT
// ========================================

function StateMultiSelect({ values, onChange }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const containerRef = useRef(null);

  // ----------------------------------------
  // Close dropdown when clicking outside
  // ----------------------------------------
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

  // ----------------------------------------
  // Filter states
  // ----------------------------------------
  const filteredStates = INDIAN_STATES.filter(
    (state) =>
      state
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      !values.includes(state)
  );

  // ----------------------------------------
  // Add state
  // ----------------------------------------
  const addState = (state) => {
    if (values.includes(state)) {
      return;
    }

    onChange([...values, state]);

    setSearch("");
    setOpen(true);
  };

  // ----------------------------------------
  // Remove state
  // ----------------------------------------
  const removeState = (state) => {
    onChange(
      values.filter((item) => item !== state)
    );
  };

  // ----------------------------------------
  // Handle keyboard
  // ----------------------------------------
  const handleKeyDown = (e) => {
    if (
      e.key === "Backspace" &&
      search === "" &&
      values.length > 0
    ) {
      onChange(values.slice(0, -1));
    }

    if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full"
    >
      {/* ----------------------------------------
          Selected states + search
      ----------------------------------------- */}

      <div
        className="
          flex
          min-h-11
          w-full
          flex-wrap
          items-center
          gap-2
          rounded-lg
          border
          border-slate-300
          bg-white
          px-3
          py-2
          transition
          focus-within:border-green-600
          focus-within:ring-2
          focus-within:ring-green-600/10
        "
      >
        {/* Selected states */}
        {values.map((state) => (
          <span
            key={state}
            className="
              inline-flex
              items-center
              gap-1
              rounded-full
              border
              border-green-200
              bg-green-50
              px-2.5
              py-1
              text-xs
              font-medium
              text-green-700
            "
          >
            {state}

            <button
              type="button"
              onClick={() => removeState(state)}
              className="
                leading-none
                text-green-500
                transition
                hover:text-red-600
              "
              aria-label={`Remove ${state}`}
            >
              ×
            </button>
          </span>
        ))}

        {/* Search input */}
        <input
          type="text"
          value={search}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            values.length === 0
              ? "Search and select states"
              : "Search state..."
          }
          className="
            min-w-[180px]
            flex-1
            bg-transparent
            py-1
            text-sm
            text-slate-700
            outline-none
            placeholder:text-slate-400
          "
        />
      </div>

      {/* ----------------------------------------
          Dropdown
      ----------------------------------------- */}

      {open && (
        <div
          className="
            absolute
            left-0
            right-0
            z-50
            mt-1
            max-h-60
            overflow-y-auto
            rounded-lg
            border
            border-slate-200
            bg-white
            py-1
            shadow-lg
          "
        >
          {filteredStates.length > 0 ? (
            filteredStates.map((state) => (
              <button
                key={state}
                type="button"
                onClick={() => addState(state)}
                className="
                  block
                  w-full
                  px-3
                  py-2
                  text-left
                  text-sm
                  text-slate-700
                  transition
                  hover:bg-green-50
                  hover:text-green-700
                "
              >
                {state}
              </button>
            ))
          ) : (
            <p className="px-3 py-3 text-sm text-slate-400">
              No states found.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ========================================
// MAIN COMPONENT
// ========================================

export default function InvestmentRestrictionSettings() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    minimumAmount: "",
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  });

  const [initialData, setInitialData] = useState({
    minimumAmount: "",
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  });

  // ========================================
  // GET SETTINGS
  // ========================================

  const getSettings = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      if (!token) {
        toast.error(
          "Your session has expired. Please log in again."
        );

        localStorage.clear();
        navigate("/login");

        return;
      }

      const response = await fetch(
        GetbaseUrl_Url(
          "investment-restriction-settings/list"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({}),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to load investment restriction settings."
        );
      }

      if (result.success && result.data) {
        const settings = result.data;

        const loadedData = {
          minimumAmount:
            settings.minimumAmount !== null &&
            settings.minimumAmount !== undefined
              ? String(settings.minimumAmount)
              : "",

          aadhaarMandatory:
            settings.aadhaarMandatory ?? false,

          panMandatory:
            settings.panMandatory ?? false,

          bankMandatory:
            settings.bankMandatory ?? false,

          allowedStates:
            Array.isArray(settings.allowedStates)
              ? settings.allowedStates
              : [],
        };

        setFormData(loadedData);
        setInitialData(loadedData);
      }
    } catch (error) {
      console.error(
        "Failed to load investment restriction settings:",
        error
      );

      toast.error(
        error.message ||
          "Failed to load investment restriction settings."
      );
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // LOAD SETTINGS
  // ========================================

  useEffect(() => {
    getSettings();
  }, []);

  // ========================================
  // HANDLE INPUT
  // ========================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ========================================
  // HANDLE TOGGLE
  // ========================================

  const handleToggle = (name, value) => {
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ========================================
  // CHECK CHANGES
  // ========================================

  const hasChanges =
    JSON.stringify(formData) !==
    JSON.stringify(initialData);

  // ========================================
  // SUBMIT
  // ========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    if (!hasChanges) {
      toast.info("No changes to update.");
      return;
    }

    // ----------------------------------------
    // Validate minimum amount
    // ----------------------------------------

    if (
      formData.minimumAmount === "" ||
      Number.isNaN(Number(formData.minimumAmount)) ||
      Number(formData.minimumAmount) < 0
    ) {
      toast.error(
        "Please enter a valid minimum amount."
      );

      return;
    }

    try {
      setSaving(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "investment-restriction-settings"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            minimumAmount: Number(
              formData.minimumAmount
            ),

            aadhaarMandatory:
              formData.aadhaarMandatory,

            panMandatory:
              formData.panMandatory,

            bankMandatory:
              formData.bankMandatory,

            allowedStates:
              formData.allowedStates,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to update investment restriction settings."
        );
      }

      toast.success(
        result.message ||
          "Investment restriction settings updated successfully."
      );

      // Update initial data after successful save
      setInitialData({
        ...formData,
        allowedStates: [
          ...formData.allowedStates,
        ],
      });
    } catch (error) {
      console.error(
        "Failed to update investment restriction settings:",
        error
      );

      toast.error(
        error.message ||
          "Failed to update investment restriction settings."
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // UI
  // ========================================

  return (
    <div className="w-full">
      {/* =====================================
          HEADER
      ====================================== */}

      <div className="mb-5">
        <h1 className="text-[26px] font-bold text-green-700">
          Investment Restriction Settings
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Configure investment eligibility and
          restriction settings.
        </p>
      </div>

      {/* =====================================
          SETTINGS CARD
      ====================================== */}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <form onSubmit={handleSubmit}>

          {/* =====================================
              MINIMUM AMOUNT
          ====================================== */}

          <div className="border-b border-slate-100 px-6 py-5">
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

              {/* Label */}
              <div>
                <label className="text-sm font-semibold text-slate-800">
                  Minimum Amount
                  <span className="ml-1 text-red-500">
                    *
                  </span>
                </label>

                <p className="mt-1 text-xs text-slate-500">
                  Minimum amount required for investment.
                </p>
              </div>

              {/* Input */}
              <div className="md:col-span-2">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  name="minimumAmount"
                  value={formData.minimumAmount}
                  onChange={handleChange}
                  placeholder="Enter minimum amount"
                  className="
                    w-full
                    max-w-lg
                    rounded-lg
                    border
                    border-slate-300
                    px-3
                    py-2.5
                    text-sm
                    text-slate-700
                    outline-none
                    transition
                    focus:border-green-600
                    focus:ring-2
                    focus:ring-green-600/10
                  "
                />
              </div>
            </div>
          </div>

          {/* =====================================
              AADHAAR MANDATORY
          ====================================== */}

          <div className="border-b border-slate-100 px-6 py-5">
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

              {/* Label */}
              <div>
                <label className="text-sm font-semibold text-slate-800">
                  Aadhaar Mandatory
                </label>

                <p className="mt-1 text-xs text-slate-500">
                  Require Aadhaar verification for investment.
                </p>
              </div>

              {/* Toggle */}
              <div className="flex items-center gap-3 md:col-span-2">
                <ToggleSwitch
                  checked={formData.aadhaarMandatory}
                  onChange={(value) =>
                    handleToggle(
                      "aadhaarMandatory",
                      value
                    )
                  }
                />

                <span
                  className={`text-sm font-medium ${
                    formData.aadhaarMandatory
                      ? "text-green-700"
                      : "text-gray-500"
                  }`}
                >
                  {formData.aadhaarMandatory
                    ? "Yes"
                    : "No"}
                </span>
              </div>
            </div>
          </div>

          {/* =====================================
              PAN MANDATORY
          ====================================== */}

          <div className="border-b border-slate-100 px-6 py-5">
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

              {/* Label */}
              <div>
                <label className="text-sm font-semibold text-slate-800">
                  PAN Mandatory
                </label>

                <p className="mt-1 text-xs text-slate-500">
                  Require PAN verification for investment.
                </p>
              </div>

              {/* Toggle */}
              <div className="flex items-center gap-3 md:col-span-2">
                <ToggleSwitch
                  checked={formData.panMandatory}
                  onChange={(value) =>
                    handleToggle(
                      "panMandatory",
                      value
                    )
                  }
                />

                <span
                  className={`text-sm font-medium ${
                    formData.panMandatory
                      ? "text-green-700"
                      : "text-gray-500"
                  }`}
                >
                  {formData.panMandatory
                    ? "Yes"
                    : "No"}
                </span>
              </div>
            </div>
          </div>

          {/* =====================================
              BANK MANDATORY
          ====================================== */}

          <div className="border-b border-slate-100 px-6 py-5">
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

              {/* Label */}
              <div>
                <label className="text-sm font-semibold text-slate-800">
                  Bank Mandatory
                </label>

                <p className="mt-1 text-xs text-slate-500">
                  Require bank details for investment.
                </p>
              </div>

              {/* Toggle */}
              <div className="flex items-center gap-3 md:col-span-2">
                <ToggleSwitch
                  checked={formData.bankMandatory}
                  onChange={(value) =>
                    handleToggle(
                      "bankMandatory",
                      value
                    )
                  }
                />

                <span
                  className={`text-sm font-medium ${
                    formData.bankMandatory
                      ? "text-green-700"
                      : "text-gray-500"
                  }`}
                >
                  {formData.bankMandatory
                    ? "Yes"
                    : "No"}
                </span>
              </div>
            </div>
          </div>

          {/* =====================================
              ALLOWED STATES
          ====================================== */}

          <div className="px-6 py-5">
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-3">

              {/* Label */}
              <div>
                <label className="text-sm font-semibold text-slate-800">
                  Allowed States
                </label>

                <p className="mt-1 text-xs text-slate-500">
                  Select the states where investment is allowed.
                </p>
              </div>

              {/* Searchable Select */}
              <div className="md:col-span-2">
                <StateMultiSelect
                  values={formData.allowedStates}
                  onChange={(next) =>
                    setFormData((prev) => ({
                      ...prev,
                      allowedStates: next,
                    }))
                  }
                />

                <p className="mt-2 text-xs text-slate-400">
                  {formData.allowedStates.length}{" "}
                  {formData.allowedStates.length === 1
                    ? "state"
                    : "states"}{" "}
                  selected
                </p>
              </div>
            </div>
          </div>

          {/* =====================================
              UPDATE BUTTON
          ====================================== */}

          <div className="flex justify-end border-t border-slate-200 px-6 py-4">
            <button
              type="submit"
              disabled={
                saving ||
                loading ||
                !hasChanges
              }
              className="
                rounded-lg
                bg-green-700
                px-8
                py-2.5
                text-sm
                font-semibold
                text-white
                shadow-sm
                transition-colors
                hover:bg-green-800
                disabled:cursor-not-allowed
                disabled:bg-slate-300
              "
            >
              {saving
                ? "Updating..."
                : "Update"}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}