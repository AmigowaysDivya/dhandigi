import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { GetbaseUrl_Url } from "@/api/Urls";
import { toast } from "sonner";

const PAYMENT_METHODS = [
  { value: "card", label: "Card" },
  { value: "credit_card", label: "Credit Card" },
  { value: "debit_card", label: "Debit Card" },
  { value: "net_banking", label: "Net Banking" },
  { value: "upi_collect", label: "Upi Collect" },
  { value: "upi_pay", label: "Upi Pay" },
  { value: "upi_intent", label: "Upi Intent" },
  { value: "upi", label: "Upi" },
  { value: "admin_order", label: "Admin-Order" },
  { value: "bonus", label: "Bonus" },
];

// GST applicable per feature (true / false)
const GST_FEATURES = [
  { key: "spinGstEnabled", label: "Spin" },
  { key: "giftGstEnabled", label: "Gift" },
  { key: "scratchGstEnabled", label: "Scratch Card" },
  { key: "cashForGoldGstEnabled", label: "Cash for Gold" },
  { key: "pawnBookingGstEnabled", label: "Pawn Booking" },
];

const BONUS_RATE_OPTIONS = [
  {
    value: "LIVE",
    label: "Live gold rate",
    hint: "Bonus is converted at the current gold rate when it is used or viewed.",
  },
  {
    value: "DATE",
    label: "Rate on that date",
    hint: "Bonus is converted at the gold rate of the day it was credited and stays fixed.",
  },
];

const createDefaultCharge = () => ({
  name: "",
  value: "",
});

const createDefaultForm = () => ({
  // DigiGold
  metalTax: "0",
  taxDeduction: "before",
  saveCharges: [createDefaultCharge()],
  saveAdjEnabled: false,
  saveAdjMethods: [],

  // Ecommerce
  buyMetalTax: "0",
  deliveryCharge: "0",
  freeDelivery: false,
  deliveryPeriod: "0",
  buyCharges: [createDefaultCharge()],
  buyAdjEnabled: false,
  buyAdjMethods: [],

  // Sell
  sellGST: "0",
  sellCharges: [createDefaultCharge()],
  sellAdjEnabled: false,
  sellAdjMethods: [],

  // GST per feature
  spinGstEnabled: false,
  giftGstEnabled: false,
  scratchGstEnabled: false,
  cashForGoldGstEnabled: false,
  pawnBookingGstEnabled: false,

  // Bonus wallet rate
  bonusRateMode: "DATE",
});

const cloneData = (data) => JSON.parse(JSON.stringify(data));

const normalizeMethods = (methods) =>
  Array.isArray(methods)
    ? PAYMENT_METHODS.map((m) => m.value).filter((v) => methods.includes(v))
    : [];

const normalizeCharges = (charges) =>
  Array.isArray(charges) && charges.length > 0
    ? charges
    : [createDefaultCharge()];

// A charge row counts when both name and value are filled
const hasValidCharge = (charges) =>
  Array.isArray(charges) &&
  charges.some(
    (c) =>
      c &&
      String(c.name || "").trim() !== "" &&
      c.value !== "" &&
      c.value !== null &&
      c.value !== undefined,
  );

// ==========================================
// SMALL REUSABLE PIECES
// ==========================================

function Toggle({ checked, onChange, disabled = false }) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      disabled={disabled}
      onCheckedChange={onChange}
      className="inline-flex h-6 w-11 items-center rounded-full bg-gray-300 transition-colors data-[state=checked]:bg-[#086656] disabled:cursor-not-allowed"
    >
      <SwitchPrimitive.Thumb className="block h-5 w-5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-5" />
    </SwitchPrimitive.Root>
  );
}

function PercentInput({
  label,
  value,
  onChange,
  onKeyDown,
  placeholder = "Enter percentage",
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
      <label className="text-sm font-medium text-gray-700">{label}</label>

      <div className="md:col-span-2 flex items-center gap-3">
        <input
          type="text"
          inputMode="decimal"
          value={value}
          onChange={onChange}
          onKeyDown={onKeyDown}
          onWheel={(e) => e.currentTarget.blur()}
          placeholder={placeholder}
          className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/20 outline-none"
        />
        <span className="font-semibold text-gray-600">%</span>
      </div>
    </div>
  );
}

function ToggleRow({ label, checked, onChange }) {
  return (
    <div className="grid md:grid-cols-3 gap-5 items-center">
      <label className="text-sm font-medium text-gray-700">{label}</label>

      <div className="md:col-span-2 flex items-center gap-3">
        <span className="text-sm font-medium w-10">
          {checked ? "Yes" : "No"}
        </span>
        <Toggle checked={checked} onChange={onChange} />
      </div>
    </div>
  );
}

// ==========================================
// OTHER CHARGES ROWS (name + value)
// ==========================================

function ChargeRows({
  charges,
  onAdd,
  onRemove,
  onNameChange,
  onValueChange,
  onKeyDown,
}) {
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h4 className="font-semibold">Other Charges</h4>

        <button
          type="button"
          onClick={onAdd}
          className="flex items-center gap-2 bg-[#086656] text-white px-4 py-2 rounded-lg hover:bg-[#0b7f6b]"
        >
          <Plus size={18} />
          Add Charge
        </button>
      </div>

      {charges.map((item, index) => (
        <div key={index} className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6">
            <label className="text-sm font-medium">Charge Name</label>
            <input
              type="text"
              value={item.name}
              onChange={(e) => onNameChange(index, e.target.value)}
              placeholder="Enter charge name"
              className="mt-2 w-full rounded-lg border p-3"
            />
          </div>

          <div className="lg:col-span-5">
            <label className="text-sm font-medium">Value (%)</label>
            <input
              type="text"
              inputMode="decimal"
              value={item.value}
              onChange={(e) => onValueChange(index, e.target.value)}
              onKeyDown={onKeyDown}
              onWheel={(e) => e.currentTarget.blur()}
              placeholder="Enter value"
              className="mt-2 w-full rounded-lg border p-3"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => onRemove(index)}
              className="p-3 rounded-lg bg-red-100 hover:bg-red-200"
            >
              <Trash2 size={18} className="text-red-600" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ==========================================
// POST PAYMENT ADJUSTMENT
// Charges + payment methods appear only after it is enabled
// ==========================================

function PostPaymentAdjustment({
  enabled,
  methods,
  charges,
  onEnabledChange,
  onMethodToggle,
  onAddCharge,
  onRemoveCharge,
  onChargeNameChange,
  onChargeValueChange,
  onNumberKeyDown,
}) {
  return (
    <div className="border-t pt-6 space-y-6">
      <h3 className="font-semibold text-lg">Post Payment Adjustment</h3>

      <div className="grid md:grid-cols-3 gap-5 items-center">
        <label className="font-medium">Enabled</label>

        <div className="md:col-span-2 flex items-center gap-3">
          <span className="text-sm font-medium w-10">
            {enabled ? "Yes" : "No"}
          </span>
          <Toggle checked={enabled} onChange={onEnabledChange} />
        </div>
      </div>

      {enabled && (
        <>
          <ChargeRows
            charges={charges}
            onAdd={onAddCharge}
            onRemove={onRemoveCharge}
            onNameChange={onChargeNameChange}
            onValueChange={onChargeValueChange}
            onKeyDown={onNumberKeyDown}
          />

          <div>
            <h4 className="font-semibold">Payment Methods</h4>

            <p className="text-sm text-gray-500 mb-4">
              Payment charges will be applied to the selected payment method.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-4">
              {PAYMENT_METHODS.map((method) => (
                <label
                  key={method.value}
                  className="flex items-center gap-3 text-sm cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={methods.includes(method.value)}
                    onChange={() => onMethodToggle(method.value)}
                    className="h-4 w-4 rounded border-gray-300 accent-[#086656]"
                  />
                  {method.label}
                </label>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function MetalOtherCharges() {
  const [formData, setFormData] = useState(createDefaultForm());
  const [initialData, setInitialData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // ==========================================
  // GET SETTINGS
  // ==========================================

  const getMetalSettings = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      if (!token) {
        toast.error("Token has expired");
        return;
      }

      const response = await fetch(
        GetbaseUrl_Url("get-extra-metal-settings"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      const data = await response.json();

      if (data.success && data.data) {
        const d = data.data;

        const normalized = {
          ...createDefaultForm(),
          ...d,

          saveCharges: normalizeCharges(d.saveCharges),
          buyCharges: normalizeCharges(d.buyCharges),
          sellCharges: normalizeCharges(d.sellCharges),

          saveAdjEnabled: Boolean(d.saveAdjEnabled),
          saveAdjMethods: normalizeMethods(d.saveAdjMethods),
          buyAdjEnabled: Boolean(d.buyAdjEnabled),
          buyAdjMethods: normalizeMethods(d.buyAdjMethods),
          sellAdjEnabled: Boolean(d.sellAdjEnabled),
          sellAdjMethods: normalizeMethods(d.sellAdjMethods),

          spinGstEnabled: Boolean(d.spinGstEnabled),
          giftGstEnabled: Boolean(d.giftGstEnabled),
          scratchGstEnabled: Boolean(d.scratchGstEnabled),
          cashForGoldGstEnabled: Boolean(d.cashForGoldGstEnabled),
          pawnBookingGstEnabled: Boolean(d.pawnBookingGstEnabled),

          bonusRateMode: d.bonusRateMode === "LIVE" ? "LIVE" : "DATE",
        };

        setFormData(normalized);
        setInitialData(cloneData(normalized));
      } else {
        if (!data.success) {
          toast.error(data.message || "Failed to load settings");
        }

        const defaultData = createDefaultForm();

        setFormData(defaultData);
        setInitialData(cloneData(defaultData));
      }
    } catch (error) {
      console.error("Failed to load metal settings:", error);
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getMetalSettings();
  }, []);

  // ==========================================
  // DIRTY CHECK
  // ==========================================

  const isDirty =
    initialData !== null &&
    JSON.stringify(formData) !== JSON.stringify(initialData);

  // ==========================================
  // COMMON FIELD CHANGE
  // ==========================================

  const setField = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setField(name, value);
  };

  // ==========================================
  // NUMBER INPUT VALIDATION
  // ==========================================

  const handleNumberChange = (e, field, options = {}) => {
    const value = e.target.value;
    const { allowDecimal = true, max = null } = options;

    // Allow empty value while typing
    if (value === "") {
      setField(field, "");
      return;
    }

    const regex = allowDecimal ? /^\d*\.?\d*$/ : /^\d*$/;

    if (!regex.test(value)) {
      return;
    }

    if (max !== null && Number(value) > max) {
      toast.error(`Value cannot be greater than ${max}`);
      return;
    }

    setField(field, value);
  };

  const handleNumberKeyDown = (e, allowDecimal = true) => {
    const allowedKeys = [
      "Backspace",
      "Delete",
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "Tab",
      "Home",
      "End",
    ];

    if (allowedKeys.includes(e.key)) return;
    if (e.ctrlKey || e.metaKey) return;
    if (allowDecimal && e.key === ".") return;

    if (!/^\d$/.test(e.key)) {
      e.preventDefault();
    }
  };

  // ==========================================
  // POST PAYMENT ADJUSTMENT HANDLERS
  // ==========================================

  const toggleAdjMethod = (methodsKey, method) => {
    setFormData((prev) => {
      const current = prev[methodsKey];

      const next = current.includes(method)
        ? current.filter((m) => m !== method)
        : [...current, method];

      return {
        ...prev,
        // keep a fixed order so the dirty check stays accurate
        [methodsKey]: PAYMENT_METHODS.map((m) => m.value).filter((v) =>
          next.includes(v),
        ),
      };
    });
  };

  // ==========================================
  // CHARGE HANDLERS
  // ==========================================

  const updateCharge = (section, index, field, value) => {
    setFormData((prev) => {
      const updated = [...prev[section]];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, [section]: updated };
    });
  };

  const addCharge = (section) => {
    setFormData((prev) => ({
      ...prev,
      [section]: [...prev[section], createDefaultCharge()],
    }));
  };

  const removeCharge = (section, index) => {
    setFormData((prev) => {
      const updated = prev[section].filter((_, i) => i !== index);

      return {
        ...prev,
        [section]: updated.length > 0 ? updated : [createDefaultCharge()],
      };
    });
  };

  const handleChargeValueChange = (section, index, value) => {
    if (value === "") {
      updateCharge(section, index, "value", "");
      return;
    }

    if (!/^\d*\.?\d*$/.test(value)) {
      return;
    }

    if (Number(value) > 100) {
      toast.error("Value cannot be greater than 100%");
      return;
    }

    updateCharge(section, index, "value", value);
  };

  // Props bundle so each section stays short
  const adjProps = (chargesKey, enabledKey, methodsKey) => ({
    enabled: formData[enabledKey],
    methods: formData[methodsKey],
    charges: formData[chargesKey],
    onEnabledChange: (checked) => setField(enabledKey, checked),
    onMethodToggle: (method) => toggleAdjMethod(methodsKey, method),
    onAddCharge: () => addCharge(chargesKey),
    onRemoveCharge: (index) => removeCharge(chargesKey, index),
    onChargeNameChange: (index, value) =>
      updateCharge(chargesKey, index, "name", value),
    onChargeValueChange: (index, value) =>
      handleChargeValueChange(chargesKey, index, value),
    onNumberKeyDown: (e) => handleNumberKeyDown(e, true),
  });

  // ==========================================
  // VALIDATION
  // ==========================================

  const validatePercentage = (value, fieldName) => {
    if (value === "" || value === null || value === undefined) {
      toast.error(`${fieldName} is required`);
      return false;
    }

    const number = Number(value);

    if (Number.isNaN(number)) {
      toast.error(`${fieldName} must be a valid number`);
      return false;
    }

    if (number < 0) {
      toast.error(`${fieldName} cannot be negative`);
      return false;
    }

    if (number > 100) {
      toast.error(`${fieldName} cannot be greater than 100%`);
      return false;
    }

    return true;
  };

  const validateCharges = (charges, sectionName) => {
    if (!Array.isArray(charges)) return true;

    for (let i = 0; i < charges.length; i++) {
      const charge = charges[i];

      const name = String(charge?.name || "").trim();
      const rawValue = charge?.value;
      const hasValue =
        rawValue !== "" && rawValue !== null && rawValue !== undefined;

      // Completely empty row is fine
      if (!name && !hasValue) continue;

      if (!name) {
        toast.error(`Please enter Charge Name for ${sectionName} row ${i + 1}`);
        return false;
      }

      if (!hasValue) {
        toast.error(`Please enter Value for ${sectionName} row ${i + 1}`);
        return false;
      }

      const value = Number(rawValue);

      if (Number.isNaN(value)) {
        toast.error(
          `Value must be a valid number for ${sectionName} row ${i + 1}`,
        );
        return false;
      }

      if (value < 0) {
        toast.error(
          `Value cannot be negative for ${sectionName} row ${i + 1}`,
        );
        return false;
      }

      if (value > 100) {
        toast.error(
          `Value cannot be greater than 100% for ${sectionName} row ${i + 1}`,
        );
        return false;
      }
    }

    return true;
  };

  // When enabled: needs at least one full charge and one payment method
  const validateAdjustment = (enabled, charges, methods, sectionName) => {
    if (!enabled) return true;

    if (!validateCharges(charges, sectionName)) return false;

    if (!hasValidCharge(charges)) {
      toast.error(`Add at least one charge for ${sectionName}`);
      return false;
    }

    if (methods.length === 0) {
      toast.error(`Select at least one payment method for ${sectionName}`);
      return false;
    }

    return true;
  };

  const validateForm = () => {
    if (!validatePercentage(formData.metalTax, "Metal Tax")) return false;
    if (!validatePercentage(formData.buyMetalTax, "Buy Metal Tax")) return false;
    if (!validatePercentage(formData.sellGST, "Sell GST")) return false;

    if (!formData.freeDelivery) {
      if (
        formData.deliveryCharge === "" ||
        formData.deliveryCharge === null ||
        formData.deliveryCharge === undefined
      ) {
        toast.error("Delivery Charge is required");
        return false;
      }

      if (Number(formData.deliveryCharge) < 0) {
        toast.error("Delivery Charge cannot be negative");
        return false;
      }
    }

    if (
      formData.deliveryPeriod === "" ||
      formData.deliveryPeriod === null ||
      formData.deliveryPeriod === undefined
    ) {
      toast.error("Delivery Period is required");
      return false;
    }

    if (Number(formData.deliveryPeriod) < 0) {
      toast.error("Delivery Period cannot be negative");
      return false;
    }

    if (
      !validateAdjustment(
        formData.saveAdjEnabled,
        formData.saveCharges,
        formData.saveAdjMethods,
        "DigiGold / Silver",
      )
    )
      return false;

    if (
      !validateAdjustment(
        formData.buyAdjEnabled,
        formData.buyCharges,
        formData.buyAdjMethods,
        "Ecommerce",
      )
    )
      return false;

    if (
      !validateAdjustment(
        formData.sellAdjEnabled,
        formData.sellCharges,
        formData.sellAdjMethods,
        "Sell Gold / Silver",
      )
    )
      return false;

    return true;
  };

  // ==========================================
  // SUBMIT
  // ==========================================

  // Charges live under Post Payment Adjustment, so when it is off
  // the section's charges and methods are sent empty.
  const buildPayload = () => {
    const payload = { ...formData };

    [
      ["saveCharges", "saveAdjEnabled", "saveAdjMethods"],
      ["buyCharges", "buyAdjEnabled", "buyAdjMethods"],
      ["sellCharges", "sellAdjEnabled", "sellAdjMethods"],
    ].forEach(([chargesKey, enabledKey, methodsKey]) => {
      if (!payload[enabledKey]) {
        payload[chargesKey] = [];
        payload[methodsKey] = [];
      }
    });

    return payload;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    if (!isDirty) {
      toast.info("No changes to save");
      return;
    }

    try {
      setSaving(true);

      const token = localStorage.getItem("token");

      if (!token) {
        toast.error("Token has expired");
        return;
      }

      const response = await fetch(
        GetbaseUrl_Url("save-extra-metal-settings"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(buildPayload()),
        },
      );

      if (!response.ok) {
        const text = await response.text();
        console.error("Server error response:", text);
        throw new Error(`Request failed with status ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        toast.success(data.message || "Settings saved successfully");
        setInitialData(cloneData(formData));
      } else {
        toast.error(data.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Failed to save metal settings:", error);
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // UI
  // ==========================================

  const cardClass =
    "bg-white rounded-2xl shadow-sm border border-gray-200";

  return (
    <div>
      {/* Hides scrollbars only while this page is open; scrolling still works */}
      <style>{`
        * { scrollbar-width: none; -ms-overflow-style: none; }
        *::-webkit-scrollbar { display: none; }
      `}</style>
 <div className="mx-auto">
      <h2 className="text-3xl font-bold text-[#086656] pb-6">
        Metal's Other Charges
      </h2>

     <form onSubmit={handleSubmit} className="space-y-8 pb-6">
        {/* =====================================
            DIGIGOLD / SILVER
        ====================================== */}

        <div className={cardClass}>
          <div className="border-b px-6 py-4">
            <h2 className="text-xl font-semibold">DigiGold / Silver</h2>
          </div>

          <div className="p-6 space-y-6">
            <PercentInput
              label="Metal Tax (GST)"
              value={formData.metalTax}
              onChange={(e) =>
                handleNumberChange(e, "metalTax", {
                  allowDecimal: true,
                  max: 100,
                })
              }
              onKeyDown={(e) => handleNumberKeyDown(e, true)}
            />

            {/* Tax Deduction */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
              <label className="text-sm font-medium text-gray-700">
                Tax Deduction on Savings
              </label>

              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-700 w-20">
                  {formData.taxDeduction === "after" ? "After" : "Before"}
                </span>

                <Toggle
                  checked={formData.taxDeduction === "after"}
                  onChange={(checked) =>
                    handleChange({
                      target: {
                        name: "taxDeduction",
                        value: checked ? "after" : "before",
                      },
                    })
                  }
                />
              </div>
            </div>

            <PostPaymentAdjustment
              {...adjProps("saveCharges", "saveAdjEnabled", "saveAdjMethods")}
            />
          </div>
        </div>

        {/* =====================================
            ECOMMERCE (BUY GOLD / SILVER)
        ====================================== */}

        <div className={cardClass}>
          <div className="border-b px-6 py-4">
            <h2 className="text-xl font-semibold">
              Ecommerce (Buy Gold / Silver)
            </h2>
          </div>

          <div className="p-6 space-y-6">
            <PercentInput
              label="Buy Metal (Ecommerce) Tax"
              value={formData.buyMetalTax}
              onChange={(e) =>
                handleNumberChange(e, "buyMetalTax", {
                  allowDecimal: true,
                  max: 100,
                })
              }
              onKeyDown={(e) => handleNumberKeyDown(e, true)}
            />

            {/* Free Delivery */}
            <div className="grid md:grid-cols-3 gap-5 items-center">
              <label className="font-medium">Free Delivery</label>

              <div className="space-y-2 col-span-2">
                <div className="grid md:grid-cols-3 items-center gap-3 justify-around">
                  <div className="flex items-center gap-3 col-span-1">
                    <span className="text-sm font-medium py-4">
                      {formData.freeDelivery ? "Yes" : "No"}
                    </span>

                    <Toggle
                      checked={formData.freeDelivery}
                      onChange={(checked) =>
                        setFormData((prev) => ({
                          ...prev,
                          freeDelivery: checked,
                          deliveryCharge: checked ? "0" : prev.deliveryCharge,
                        }))
                      }
                    />
                  </div>

                  {!formData.freeDelivery && (
                    <div className="col-span-2 grid md:grid-cols-3 gap-5 items-center justify-end">
                      <label className="font-medium">Delivery Charges</label>

                      <div className="md:col-span-2 flex gap-3">
                        <input
                          type="text"
                          inputMode="decimal"
                          name="deliveryCharge"
                          value={formData.deliveryCharge}
                          onChange={(e) =>
                            handleNumberChange(e, "deliveryCharge", {
                              allowDecimal: true,
                            })
                          }
                          onKeyDown={(e) => handleNumberKeyDown(e, true)}
                          onWheel={(e) => e.currentTarget.blur()}
                          placeholder="Enter delivery charge"
                          className="w-full rounded-lg border p-3 mt-2"
                        />

                        <span className="font-semibold self-center">INR</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Delivery Period */}
            <div className="grid md:grid-cols-3 gap-5 items-center">
              <label className="font-medium">Delivery Period</label>

              <div className="md:col-span-2 flex gap-3">
                <input
                  type="text"
                  inputMode="numeric"
                  name="deliveryPeriod"
                  value={formData.deliveryPeriod}
                  onChange={(e) =>
                    handleNumberChange(e, "deliveryPeriod", {
                      allowDecimal: false,
                    })
                  }
                  onKeyDown={(e) => handleNumberKeyDown(e, false)}
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="Enter delivery period"
                  className="w-full rounded-lg border p-3"
                />

                <span className="font-semibold self-center">Days</span>
              </div>
            </div>

            <PostPaymentAdjustment
              {...adjProps("buyCharges", "buyAdjEnabled", "buyAdjMethods")}
            />
          </div>
        </div>

        {/* =====================================
            SELL GOLD / SILVER
        ====================================== */}

        <div className={cardClass}>
          <div className="border-b px-6 py-4">
            <h2 className="text-xl font-semibold">Sell Gold / Silver</h2>
          </div>

          <div className="p-6 space-y-6">
            <PercentInput
              label="Sell Gold GST"
              value={formData.sellGST}
              onChange={(e) =>
                handleNumberChange(e, "sellGST", {
                  allowDecimal: true,
                  max: 100,
                })
              }
              onKeyDown={(e) => handleNumberKeyDown(e, true)}
              placeholder="Enter GST"
            />

            <PostPaymentAdjustment
              {...adjProps("sellCharges", "sellAdjEnabled", "sellAdjMethods")}
            />
          </div>
        </div>

        {/* =====================================
            GST ON OTHER FEATURES
        ====================================== */}

        <div className={cardClass}>
          <div className="border-b px-6 py-4">
            <h2 className="text-xl font-semibold">GST Applicable</h2>
            <p className="text-sm text-gray-500 mt-1">
              Choose where GST is charged.
            </p>
          </div>

          <div className="p-6 space-y-6">
            {GST_FEATURES.map((feature) => (
              <ToggleRow
                key={feature.key}
                label={feature.label}
                checked={formData[feature.key]}
                onChange={(checked) => setField(feature.key, checked)}
              />
            ))}
          </div>
        </div>

        {/* =====================================
            BONUS WALLET RATE
        ====================================== */}

        <div className={cardClass}>
          <div className="border-b px-6 py-4">
            <h2 className="text-xl font-semibold">Bonus Amount</h2>
            <p className="text-sm text-gray-500 mt-1">
              How a bonus added to the user's wallet is converted to gold.
            </p>
          </div>

          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {BONUS_RATE_OPTIONS.map((option) => {
              const selected = formData.bonusRateMode === option.value;

              return (
                <label
                  key={option.value}
                  className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${selected
                      ? "border-[#086656] bg-[#086656]/5"
                      : "border-gray-300 hover:border-gray-400"
                    }`}
                >
                  <input
                    type="radio"
                    name="bonusRateMode"
                    value={option.value}
                    checked={selected}
                    onChange={() => setField("bonusRateMode", option.value)}
                    className="mt-1 h-4 w-4 accent-[#086656]"
                  />

                  <span>
                    <span className="block font-medium">{option.label}</span>
                    <span className="block text-sm text-gray-500 mt-1">
                      {option.hint}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* =====================================
            SAVE BUTTON
        ====================================== */}

        <div className="bg-white border-t p-5 flex justify-end gap-3 rounded-b-2xl">
          <button
            type="submit"
            className={`px-8 py-3 rounded-lg ${isDirty && !saving
                ? "bg-[#086656] hover:bg-[#0a7a67]"
                : "bg-gray-300"
              } text-white`}
            disabled={!isDirty || saving || loading}
          >
            {saving ? "Updating..." : "Update Settings"}
          </button>
        </div>
      </form>
      </div>
    </div>
  );
}