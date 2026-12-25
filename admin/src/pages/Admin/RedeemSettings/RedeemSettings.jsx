import { useEffect, useState } from "react";
import { Save, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

/* =========================================================
   DEFAULT FORM DATA
========================================================= */

const defaultFormData = {
  redeemByWeight: "no",
  redeemByCash: "no",
  redeemByProducts: "no",
  redeemByShop: "no",

  minimumSellGoldAmount: "0",
  maximumSellGoldAmount: "0",

  minimumSellSilverAmount: "0",
  maximumSellSilverAmount: "0",

  minimumSellGoldWeight: "0.0",
  maximumSellGoldWeight: "0",

  minimumSellSilverWeight: "0",
  maximumSellSilverWeight: "0",
};

/* =========================================================
   TOGGLE FIELD
========================================================= */

const ToggleField = ({ label, description, value, onChange }) => {
  const enabled = value === "yes";

  return (
    <div className="flex xl:grid xl:grid-cols-2   items-center justify-between xl:justify-start gap-6">
      {/* LEFT */}
      <div className="min-w-0">
        <label className="block text-sm font-semibold text-gray-800">
          {label}
        </label>

        {description && (
          <p className="mt-1 text-xs text-gray-500">{description}</p>
        )}
      </div>

      {/* RIGHT */}
      <button
        type="button"
        onClick={() => onChange(enabled ? "no" : "yes")}
        className="flex shrink-0 items-center gap-2"
        aria-label={`Toggle ${label}`}
      >
        {/* No */}
        <span
          className={`text-sm font-medium transition-colors ${!enabled ? "text-gray-800" : "text-gray-400"
            }`}
        >
          No
        </span>

        {/* Switch */}
        <span
          className={`relative h-6 w-11 rounded-full transition-colors duration-200 ${enabled ? "bg-[#086656]" : "bg-gray-300"
            }`}
        >
          <span
            className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-all duration-200 ${enabled ? "left-6" : "left-1"
              }`}
          />
        </span>

        {/* Yes */}
        <span
          className={`text-sm font-medium transition-colors ${enabled ? "text-[#086656]" : "text-gray-400"
            }`}
        >
          Yes
        </span>
      </button>
    </div>
  );
};

/* =========================================================
   INPUT FIELD
========================================================= */

const InputField = ({
  label,
  value,
  onChange,
  placeholder = "",
  type = "text",
  step,
}) => {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-center">
      {/* LABEL */}
      <div>
        <label className="text-sm font-semibold text-gray-800">{label}</label>
      </div>

      {/* INPUT */}
      <div className="md:col-span-2">
        <input
          type={type}
          value={value}
          step={step}
          placeholder={placeholder}
          onChange={onChange}
          className="
            h-11
            w-full
            rounded-lg
            border
            border-gray-200
            bg-white
            px-3
            text-sm
            text-gray-700
            outline-none
            transition-all
            placeholder:text-gray-400
            focus:border-[#086656]
            focus:ring-2
            focus:ring-[#086656]/10
          "
        />
      </div>
    </div>
  );
};

/* =========================================================
   SECTION TITLE
========================================================= */

const SectionTitle = ({ title, description }) => {
  return (
    <div className="border-b border-gray-100 bg-gray-50/70 px-6 py-4">
      <h3 className="text-sm font-semibold text-gray-800">{title}</h3>

      {description && (
        <p className="mt-1 text-xs text-gray-500">{description}</p>
      )}
    </div>
  );
};

const RangeField = ({
  label,
  minLabel,
  maxLabel,
  minValue,
  maxValue,
  onMinChange,
  onMaxChange,
  step = "0.01",
}) => {
  const min = minValue === "" ? null : Number(minValue);
  const max = maxValue === "" ? null : Number(maxValue);

  const maxError =
    min !== null &&
    max !== null &&
    !Number.isNaN(min) &&
    !Number.isNaN(max) &&
    max < min;

  const minError =
    min !== null &&
    max !== null &&
    !Number.isNaN(min) &&
    !Number.isNaN(max) &&
    min > max;

  return (
    <div className="grid grid-cols-1 gap-4 px-6 py-5 md:grid-cols-3 md:items-center">
      {/* Label */}
      <div>
        <label className="text-sm font-semibold text-gray-800">
          {label}
        </label>
      </div>

      {/* Min + Max */}
      <div className="md:col-span-2">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

          {/* Minimum */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-500">
              {minLabel || "Minimum"}
            </label>

            <input
              type="number"
              step={step}
              min="0"
              value={minValue}
              onChange={onMinChange}
              onWheel={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.blur();
              }}
              className={`
                h-11
                w-full
                rounded-lg
                border
                ${minError ? "border-red-400" : "border-gray-200"}
                bg-white
                px-3
                text-sm
                text-gray-700
                outline-none
                transition-all
                focus:border-[#086656]
                focus:ring-2
                focus:ring-[#086656]/10
              `}
            />

            {minError && (
              <p className="mt-1 text-xs text-red-500">
                Minimum cannot be greater than maximum.
              </p>
            )}
          </div>

          {/* Maximum */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-500">
              {maxLabel || "Maximum"}
            </label>

            <input
              type="number"
              step={step}
              min="0"
              value={maxValue}
              onChange={onMaxChange}
              onWheel={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.blur();
              }}
              className={`
                h-11
                w-full
                rounded-lg
                border
                ${maxError ? "border-red-400" : "border-gray-200"}
                bg-white
                px-3
                text-sm
                text-gray-700
                outline-none
                transition-all
                focus:border-[#086656]
                focus:ring-2
                focus:ring-[#086656]/10
              `}
            />

            {maxError && (
              <p className="mt-1 text-xs text-red-500">
                Maximum must be greater than or equal to minimum.
              </p>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};
/* =========================================================
   PAGE
========================================================= */

export default function RedeemSettings() {
  const [formData, setFormData] = useState(defaultFormData);

  const [initialData, setInitialData] = useState(defaultFormData);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  /* =======================================================
     GET SETTINGS
  ======================================================= */

  const getSettings = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("get-redeem-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to fetch redeem settings");
      }

      if (result.data) {
        const settings = result.data;

        const loadedData = {
          redeemByWeight: settings.redeemByWeight ?? "yes",

          redeemByCash: settings.redeemByCash ?? "yes",

          redeemByProducts: settings.redeemByProducts ?? "yes",

          redeemByShop: settings.redeemByShop ?? "yes",

          minimumSellGoldAmount: settings.minimumSellGoldAmount ?? "",

          maximumSellGoldAmount: settings.maximumSellGoldAmount ?? "",

          minimumSellSilverAmount: settings.minimumSellSilverAmount ?? "",

          maximumSellSilverAmount: settings.maximumSellSilverAmount ?? "",

          minimumSellGoldWeight: settings.minimumSellGoldWeight ?? "",

          maximumSellGoldWeight: settings.maximumSellGoldWeight ?? "",

          minimumSellSilverWeight: settings.minimumSellSilverWeight ?? "",

          maximumSellSilverWeight: settings.maximumSellSilverWeight ?? "",
        };

        setFormData(loadedData);
        setInitialData(JSON.parse(JSON.stringify(loadedData)));
      } else {
        setFormData(defaultFormData);
        setInitialData(defaultFormData);
      }
    } catch (error) {
      console.error("Get redeem settings error:", error);

      toast.error(error.message || "Failed to load redeem settings");
    } finally {
      setLoading(false);
    }
  };

  /* =======================================================
     INITIAL LOAD
  ======================================================= */

  useEffect(() => {
    getSettings();
  }, []);

  /* =======================================================
     UPDATE FIELD
  ======================================================= */

  const updateField = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  /* =======================================================
     DIRTY PAYLOAD
  ======================================================= */

  const getDirtyPayload = () => {
    const dirty = {};

    Object.keys(defaultFormData).forEach((key) => {
      if (formData[key] !== initialData[key]) {
        dirty[key] = formData[key];
      }
    });

    return dirty;
  };

  /* =======================================================
     DIRTY CHECK
  ======================================================= */

  const dirtyPayload = getDirtyPayload();

  const isDirty = Object.keys(dirtyPayload).length > 0;

  /* =======================================================
     SAVE
  ======================================================= */

  const handleSave = async (e) => {
    e.preventDefault();

    if (!isDirty) {
      toast.info("No changes to save");
      return;
    }

    const hasRedeemOptionEnabled =
      formData.redeemByWeight === "yes" ||
      formData.redeemByCash === "yes" ||
      formData.redeemByProducts === "yes" ||
      formData.redeemByShop === "yes";

    if (!hasRedeemOptionEnabled) {
      toast.error("At least one redeem option should be enabled.");
      return;
    }

    const rangeFields = [
      {
        min: formData.minimumSellGoldAmount,
        max: formData.maximumSellGoldAmount,
        label: "Sell Gold Amount",
      },
      {
        min: formData.minimumSellSilverAmount,
        max: formData.maximumSellSilverAmount,
        label: "Sell Silver Amount",
      },
      {
        min: formData.minimumSellGoldWeight,
        max: formData.maximumSellGoldWeight,
        label: "Sell Gold Weight",
      },
      {
        min: formData.minimumSellSilverWeight,
        max: formData.maximumSellSilverWeight,
        label: "Sell Silver Weight",
      },
    ];

    for (const range of rangeFields) {
      const min = Number(range.min);
      const max = Number(range.max);

      if (
        range.min !== "" &&
        range.max !== "" &&
        !Number.isNaN(min) &&
        !Number.isNaN(max) &&
        max < min
      ) {
        toast.error(
          `${range.label}: Maximum must be greater than or equal to minimum.`
        );
        return;
      }
    }

    try {
      setSaving(true);

      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("save-redeem-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(dirtyPayload),
      });

      const result = await response.json();

      console.log("Save redeem settings response:", result);

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to save redeem settings");
      }

      toast.success(result.message || "Redeem settings saved successfully");

      /* -----------------------------------------------
         Use backend response as the new baseline
      ------------------------------------------------ */

      if (result.data) {
        const savedData = {
          redeemByWeight: result.data.redeemByWeight ?? "yes",

          redeemByCash: result.data.redeemByCash ?? "yes",

          redeemByProducts: result.data.redeemByProducts ?? "yes",

          redeemByShop: result.data.redeemByShop ?? "yes",

          minimumSellGoldAmount: result.data.minimumSellGoldAmount ?? "",

          maximumSellGoldAmount: result.data.maximumSellGoldAmount ?? "",

          minimumSellSilverAmount: result.data.minimumSellSilverAmount ?? "",

          maximumSellSilverAmount: result.data.maximumSellSilverAmount ?? "",

          minimumSellGoldWeight: result.data.minimumSellGoldWeight ?? "",

          maximumSellGoldWeight: result.data.maximumSellGoldWeight ?? "",

          minimumSellSilverWeight: result.data.minimumSellSilverWeight ?? "",

          maximumSellSilverWeight: result.data.maximumSellSilverWeight ?? "",
        };

        setFormData(savedData);

        setInitialData(JSON.parse(JSON.stringify(savedData)));
      } else {
        setInitialData(JSON.parse(JSON.stringify(formData)));
      }
    } catch (error) {
      console.error("Save redeem settings error:", error);

      toast.error(error.message || "Failed to save redeem settings");
    } finally {
      setSaving(false);
    }
  };

  /* =======================================================
     LOADING UI
  ======================================================= */

  if (loading) {
    return (
      <div className="w-full">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Redeem Settings</h1>

          <p className="mt-1 text-sm text-gray-500">
            Configure how customers can redeem their gold and silver.
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-10 shadow-sm">
          <div className="flex items-center justify-center">
            <div className="flex items-center gap-3 text-sm text-gray-500">
              <div
                className="
                  h-5
                  w-5
                  animate-spin
                  rounded-full
                  border-2
                  border-gray-200
                  border-t-[#086656]
                "
              />
              Loading redeem settings...
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">

      <div className="mb-5">
        <h1 className="text-[26px] font-bold text-green-700">
          Redeem Settings
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Configure customer redemption options and limits.
        </p>
      </div>


      <form onSubmit={handleSave}>
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <SectionTitle
            title="Redeem Options"
            description="Choose which redemption methods are available to customers."
          />
          <div className="divide-y divide-gray-100">
            {/* WEIGHT */}
            <div className="px-6 py-5">
              <ToggleField
                label="Redeem By Weight"
                description="Allow customers to redeem gold or silver by weight."
                value={formData.redeemByWeight}
                onChange={(value) => updateField("redeemByWeight", value)}
              />
            </div>

            {/* CASH */}
            <div className="px-6 py-5">
              <ToggleField
                label="Redeem By Cash"
                description="Allow customers to redeem their holdings for cash."
                value={formData.redeemByCash}
                onChange={(value) => updateField("redeemByCash", value)}
              />
            </div>

            {/* PRODUCTS */}
            <div className="px-6 py-5">
              <ToggleField
                label="Redeem By Products"
                description="Allow customers to redeem their holdings for products."
                value={formData.redeemByProducts}
                onChange={(value) => updateField("redeemByProducts", value)}
              />
            </div>

            {/* SHOP */}
            <div className="px-6 py-5">
              <ToggleField
                label="Redeem By Shop"
                description="Allow customers to redeem their holdings through the shop."
                value={formData.redeemByShop}
                onChange={(value) => updateField("redeemByShop", value)}
              />
            </div>
          </div>

          <SectionTitle
            title="Sell Amount Limits"
            description="Set the minimum and maximum monetary amount customers can sell."
          />

          <div className="divide-y divide-gray-100">
            <RangeField
              label="Sell Gold Amount"
              minLabel="Minimum"
              maxLabel="Maximum"
              minValue={formData.minimumSellGoldAmount}
              maxValue={formData.maximumSellGoldAmount}
              onMinChange={(e) =>
                updateField("minimumSellGoldAmount", e.target.value)
              }
              onMaxChange={(e) =>
                updateField("maximumSellGoldAmount", e.target.value)
              }
              step="0.01"
            />

            <RangeField
              label="Sell Silver Amount"
              minLabel="Minimum"
              maxLabel="Maximum"
              minValue={formData.minimumSellSilverAmount}
              maxValue={formData.maximumSellSilverAmount}
              onMinChange={(e) =>
                updateField("minimumSellSilverAmount", e.target.value)
              }
              onMaxChange={(e) =>
                updateField("maximumSellSilverAmount", e.target.value)
              }
              step="0.01"
            />
          </div>

          <SectionTitle
            title="Sell Weight Limits"
            description="Set the minimum and maximum weight customers can sell."
          />

          <div className="divide-y divide-gray-100">
            <RangeField
              label="Sell Gold Weight"
              minLabel="Minimum"
              maxLabel="Maximum"
              minValue={formData.minimumSellGoldWeight}
              maxValue={formData.maximumSellGoldWeight}
              onMinChange={(e) =>
                updateField("minimumSellGoldWeight", e.target.value)
              }
              onMaxChange={(e) =>
                updateField("maximumSellGoldWeight", e.target.value)
              }
              step="0.001"
            />

            <RangeField
              label="Sell Silver Weight"
              minLabel="Minimum"
              maxLabel="Maximum"
              minValue={formData.minimumSellSilverWeight}
              maxValue={formData.maximumSellSilverWeight}
              onMinChange={(e) =>
                updateField("minimumSellSilverWeight", e.target.value)
              }
              onMaxChange={(e) =>
                updateField("maximumSellSilverWeight", e.target.value)
              }
              step="0.001"
            />
          </div>

          <div className="flex flex-col gap-3 border-t border-gray-100 bg-gray-50/50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-gray-500">
              {isDirty
                ? `${Object.keys(dirtyPayload).length} field${Object.keys(dirtyPayload).length !== 1 ? "s" : ""
                } changed`
                : "Everything is up to date"}
            </div>

            <button
              type="submit"
              disabled={saving || loading || !isDirty}
              className="
                inline-flex
                h-10
                items-center
                justify-center
                gap-2
                rounded-lg
                bg-[#086656]
                px-6
                text-sm
                font-semibold
                text-white
                shadow-sm
                transition-all
                hover:bg-[#075747]
                focus:outline-none
                focus:ring-2
                focus:ring-[#086656]/20
                disabled:cursor-not-allowed
                disabled:bg-gray-300
                disabled:text-gray-500
                disabled:shadow-none
              "
            >
              <Save size={17} />

              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
