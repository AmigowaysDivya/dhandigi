import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

// ============================================================
// INDIAN STATES
// ============================================================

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

// ============================================================
// TYPE LABELS
// ============================================================

const TYPE_LABELS = {
  SAVE_GOLD: "Save Gold",
  SELL_GOLD: "Sell Gold",
  BUY_GOLD: "Buy Gold",
  PAWN_BOOKING: "Pawn Booking",
  OLD_GOLD_SELL: "Old Gold Sell",
  USER_KYC: "User KYC",
};

// ============================================================
// EMPTY FORM
// ============================================================

const EMPTY_FORM = {
  kycMandatory: 0,
  minimumAmount: "",
  aadhaarMandatory: false,
  panMandatory: false,
  bankMandatory: false,
  allowedStates: [],
};

// ============================================================
// TOGGLE
// ============================================================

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

// ============================================================
// STATE MULTI SELECT
// ============================================================

function StateMultiSelect({ values, onChange }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const containerRef = useRef(null);

  // ==========================================================
  // OUTSIDE CLICK
  // ==========================================================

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

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // ==========================================================
  // FILTER
  // ==========================================================

  const filteredStates = INDIAN_STATES.filter(
    (state) =>
      state.toLowerCase().includes(search.toLowerCase()) &&
      !values.includes(state),
  );

  // ==========================================================
  // ADD
  // ==========================================================

  const addState = (state) => {
    if (values.includes(state)) {
      return;
    }

    onChange([...values, state]);

    setSearch("");
    setOpen(true);
  };

  // ==========================================================
  // REMOVE
  // ==========================================================

  const removeState = (state) => {
    onChange(values.filter((item) => item !== state));
  };

  // ==========================================================
  // KEYBOARD
  // ==========================================================

  const handleKeyDown = (e) => {
    if (e.key === "Backspace" && search === "" && values.length > 0) {
      onChange(values.slice(0, -1));
    }

    if (e.key === "Escape") {
      setOpen(false);
    }
  };

  // ==========================================================
  // RETURN
  // ==========================================================

  return (
    <div ref={containerRef} className="relative w-full">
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
        {/* ===================================================
            SELECTED STATES
        ==================================================== */}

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
            >
              ×
            </button>
          </span>
        ))}

        {/* ===================================================
            SEARCH
        ==================================================== */}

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
            values.length === 0 ? "Search and select states" : "Search state..."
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

      {/* =====================================================
          DROPDOWN
      ====================================================== */}

      {open && (
        <div
          className="
            absolute
            left-0
            right-0
            z-[120]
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
            <p className="px-3 py-3 text-sm text-slate-400">No states found.</p>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================
// MAIN MODAL
// ============================================================

export default function InvestmentRestrictionSettingsModal({
  open,
  onClose,
  data,
  onSuccess,
}) {
  const [formData, setFormData] = useState(EMPTY_FORM);

  const [initialData, setInitialData] = useState(EMPTY_FORM);

  const [saving, setSaving] = useState(false);

  // ==========================================================
  // LOAD DATA WHEN MODAL OPENS
  // ==========================================================

  useEffect(() => {
    if (!open || !data) {
      return;
    }

    const loadedData = {
      // IMPORTANT:
      // DB value is 0 or 1
      kycMandatory: Number(data.kycMandatory) === 1 ? 1 : 0,

      minimumAmount:
        data.minimumAmount !== null && data.minimumAmount !== undefined
          ? String(data.minimumAmount)
          : "",

      aadhaarMandatory: data.aadhaarMandatory ?? false,

      panMandatory: data.panMandatory ?? false,

      bankMandatory: data.bankMandatory ?? false,

      allowedStates: Array.isArray(data.allowedStates)
        ? [...data.allowedStates]
        : [],
    };

    setFormData(loadedData);

    setInitialData(loadedData);
  }, [open, data]);

  // ==========================================================
  // CLOSE
  // ==========================================================

  const handleClose = () => {
    if (saving) {
      return;
    }

    setFormData(EMPTY_FORM);
    setInitialData(EMPTY_FORM);

    onClose();
  };

  // ==========================================================
  // INPUT
  // ==========================================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ==========================================================
  // BOOLEAN TOGGLE
  // ==========================================================

  const handleToggle = (name, value) => {
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ==========================================================
  // KYC TOGGLE
  //
  // UI: true / false
  // DB: 1 / 0
  // ==========================================================

  const handleKycToggle = (value) => {
    setFormData((prev) => ({
      ...prev,

      kycMandatory: value ? 1 : 0,
    }));
  };

  // ==========================================================
  // CHECK CHANGES
  // ==========================================================

  const hasChanges = JSON.stringify(formData) !== JSON.stringify(initialData);

  // ==========================================================
  // UPDATE
  // ==========================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!data?.id) {
      toast.error("Investment restriction setting ID is missing.");

      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();

      window.location.href = "/login";

      return;
    }

    // ========================================================
    // NO CHANGES
    // ========================================================

    if (!hasChanges) {
      toast.info("No changes to update.");
      return;
    }

    // ========================================================
    // CURRENT KYC STATUS
    // ========================================================

    const kycActive = Number(formData.kycMandatory) === 1;

    // ========================================================
    // MINIMUM AMOUNT
    // Save Gold + KYC active only
    // ========================================================

    if (kycActive && data.type === "SAVE_GOLD") {
      if (
        formData.minimumAmount === "" ||
        Number.isNaN(Number(formData.minimumAmount)) ||
        Number(formData.minimumAmount) < 0
      ) {
        toast.error("Please enter a valid minimum amount.");

        return;
      }
    }

    // ========================================================
    // STATES
    // ========================================================

    if (!Array.isArray(formData.allowedStates)) {
      toast.error("Allowed states must be an array.");

      return;
    }

    try {
      setSaving(true);

      // ======================================================
      // PAYLOAD
      // ======================================================

      const payload = {
        // Always send 0 or 1
        kycMandatory: Number(formData.kycMandatory) === 1 ? 1 : 0,

        // Save Gold + KYC active
        // uses entered value
        //
        // Otherwise preserve existing value.
        minimumAmount:
          kycActive && data.type === "SAVE_GOLD"
            ? Number(formData.minimumAmount)
            : Number(data.minimumAmount ?? 0),

        // These values remain as they were
        // even when KYC is inactive.
        aadhaarMandatory: formData.aadhaarMandatory,

        panMandatory: formData.panMandatory,

        bankMandatory: formData.bankMandatory,

        allowedStates: formData.allowedStates,
      };

      // ======================================================
      // API
      // ======================================================

      const response = await fetch(
        GetbaseUrl_Url(`investment-restriction-settings/${data.id}`),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify(payload),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to update investment restriction settings.",
        );
      }

      if (!result.success) {
        throw new Error(
          result.message || "Failed to update investment restriction settings.",
        );
      }

      toast.success(
        result.message ||
          "Investment restriction settings updated successfully.",
      );

      onSuccess();
    } catch (error) {
      console.error("Failed to update investment restriction settings:", error);

      toast.error(
        error.message || "Failed to update investment restriction settings.",
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // DON'T RENDER WHEN CLOSED
  // ==========================================================

  if (!open || !data) {
    return null;
  }

  // ==========================================================
  // KYC ACTIVE
  // ==========================================================

  const kycActive = Number(formData.kycMandatory) === 1;

  // ==========================================================
  // RETURN
  // ==========================================================

  return (
    <div
      className="
        fixed
        inset-0
        z-[100]
        flex
        items-center
        justify-center
        bg-black/40
        p-4
      "
    >
      <div
        className="
          w-full
          max-w-2xl
          overflow-hidden
          rounded-xl
          bg-white
          shadow-xl
        "
      >
        {/* ==================================================
            HEADER
        =================================================== */}

        <div className="flex items-center justify-between border-b px-6 py-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-800">
              Edit {TYPE_LABELS[data.type] || data.type}
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Update the investment restriction settings.
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="
              rounded-lg
              p-2
              text-gray-500
              transition
              hover:bg-gray-100
              hover:text-gray-700
              disabled:opacity-50
            "
          >
            <X size={20} />
          </button>
        </div>

        {/* ==================================================
            FORM
        =================================================== */}

        <form onSubmit={handleSubmit}>
          <div className="max-h-[70vh] overflow-y-auto px-6 py-5">
            {/* ==================================================
                KYC MANDATORY
            =================================================== */}

            <div className="mb-5 rounded-lg border border-green-100 bg-green-50/40 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-gray-800">
                    KYC Mandatory
                  </p>

                  <p className="mt-1 text-xs text-gray-500">
                    Enable KYC-based restriction settings for this service.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <ToggleSwitch
                    checked={kycActive}
                    onChange={handleKycToggle}
                  />

                  <span
                    className={`w-16 text-sm font-semibold ${
                      kycActive ? "text-green-700" : "text-gray-500"
                    }`}
                  >
                    {kycActive ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>
            </div>

            {/* ==================================================
                REMAINING FIELDS
                ONLY WHEN KYC = 1
            =================================================== */}

            {kycActive && (
              <>
                {/* ==============================================
                    MINIMUM AMOUNT
                    SAVE GOLD ONLY
                =============================================== */}

                {data.type === "SAVE_GOLD" && (
                  <div className="mb-5">
                    <label className="mb-2 block text-sm font-medium text-gray-700">
                      Minimum Amount
                      <span className="ml-1 text-red-500">*</span>
                    </label>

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
                        rounded-lg
                        border
                        border-gray-300
                        px-3
                        py-2.5
                        text-sm
                        outline-none
                        transition
                        focus:border-green-600
                        focus:ring-2
                        focus:ring-green-600/10
                      "
                    />
                  </div>
                )}

                {/* ==============================================
                    AADHAAR
                =============================================== */}

                <div className="mb-5 rounded-lg border border-gray-200 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-800">
                        Aadhaar
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        Require Aadhaar verification for this service.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <ToggleSwitch
                        checked={formData.aadhaarMandatory}
                        onChange={(value) =>
                          handleToggle("aadhaarMandatory", value)
                        }
                      />

                      <span
                        className={`w-8 text-sm font-medium ${
                          formData.aadhaarMandatory
                            ? "text-green-700"
                            : "text-gray-600"
                        }`}
                      >
                        {formData.aadhaarMandatory ? "Yes" : "No"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* ==============================================
                    PAN
                =============================================== */}

                <div className="mb-5 rounded-lg border border-gray-200 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-800">PAN</p>

                      <p className="mt-1 text-xs text-gray-500">
                        Require PAN verification for this service.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <ToggleSwitch
                        checked={formData.panMandatory}
                        onChange={(value) =>
                          handleToggle("panMandatory", value)
                        }
                      />

                      <span
                        className={`w-8 text-sm font-medium ${
                          formData.panMandatory
                            ? "text-green-700"
                            : "text-gray-600"
                        }`}
                      >
                        {formData.panMandatory ? "Yes" : "No"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* ==============================================
                    BANK
                =============================================== */}

                <div className="mb-5 rounded-lg border border-gray-200 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-800">Bank</p>

                      <p className="mt-1 text-xs text-gray-500">
                        Require bank details for this service.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <ToggleSwitch
                        checked={formData.bankMandatory}
                        onChange={(value) =>
                          handleToggle("bankMandatory", value)
                        }
                      />

                      <span
                        className={`w-8 text-sm font-medium ${
                          formData.bankMandatory
                            ? "text-green-700"
                            : "text-gray-600"
                        }`}
                      >
                        {formData.bankMandatory ? "Yes" : "No"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* ==============================================
                    ALLOWED STATES
                =============================================== */}

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Allowed States
                  </label>

                  <p className="mb-2 text-xs text-gray-500">
                    Select the states where this service is allowed.
                  </p>

                  <StateMultiSelect
                    values={formData.allowedStates}
                    onChange={(next) =>
                      setFormData((prev) => ({
                        ...prev,
                        allowedStates: next,
                      }))
                    }
                  />

                  <p className="mt-2 text-xs text-gray-400">
                    {formData.allowedStates.length}{" "}
                    {formData.allowedStates.length === 1 ? "state" : "states"}{" "}
                    selected
                  </p>
                </div>
              </>
            )}
          </div>

          {/* ==================================================
              FOOTER
          =================================================== */}

          <div className="flex justify-end gap-3 border-t px-6 py-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="
                rounded-lg
                border
                border-gray-300
                px-5
                py-2.5
                text-sm
                font-medium
                text-gray-700
                transition
                hover:bg-gray-50
                disabled:opacity-50
              "
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || !hasChanges}
              className="
                rounded-lg
                bg-green-800
                px-6
                py-2.5
                text-sm
                font-medium
                text-white
                transition
                hover:bg-green-900
                disabled:cursor-not-allowed
                disabled:bg-gray-300
              "
            >
              {saving ? "Updating..." : "Update"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
