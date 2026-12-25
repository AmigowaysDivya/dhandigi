import { useState, useEffect } from "react";
import {
  Gift,
  UserPlus,
  Coins,
  ShoppingCart,
  PiggyBank,
  Wallet,
  Save,
  ChevronDown,
} from "lucide-react";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { toast } from "sonner";

const initialFormData = {
  // Welcome Bonus
  welcome_bonus_enabled: "no",
  welcome_bonus_amount: "",

  // Registration
  reg_bonus_enabled: "no",
  reg_bonus_type: "flat",
  reg_bonus_value: "",
  reg_levels: [
    {
      label: "",
      value: "",
    },
  ],

  // Save Gold
  save_bonus_enabled: "no",
  claim_save_bonus: "onetime",
  save_bonus_type: "percent",
  save_bonus_value: "",
  min_save_amount: "",
  save_levels: [
    {
      label: "",
      value: "",
    },
  ],

  // Buy Gold
  buy_bonus_enabled: "no",
  buy_bonus_type: "flat",
  buy_bonus_value: "",
  min_buy_amount: "",
  buy_levels: [
    {
      label: "",
      value: "",
    },
  ],

  // Chit Gold
  chit_bonus_enabled: "no",
  chit_bonus_type: "flat",
  chit_bonus_value: "",
  min_chit_amount: "",
  chit_levels: [
    {
      label: "",
      value: "",
    },
  ],

  // Withdrawal
  redeem_by_weight: "no",
  redeem_by_cash: "no",
  redeem_by_products: "no",
  redeem_by_shop: "no",
  redeem_by_wallet: "no",

  minimum_withdraw_amount: "",
  minimum_withdraw_gold: "",
  minimum_withdraw_silver: "",
  date_range_enabled: "no",
  referral_base_url: "",
  start_date: "",
  end_date: "",
};

const SectionHeader = ({
  icon: Icon,
  title,
  description,
  enabled,
  onToggle,
}) => {
  return (
    <div className="grid grid-cols-2 items-center justify-b border-b border-gray-100 pb-4">
      {/* Left side */}
      <div className="flex items-center gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">{title}</h2>

          {description && (
            <p className="mt-0.5 text-sm text-gray-500">{description}</p>
          )}
        </div>
      </div>

      {/* Right side Toggle */}
      <div className="flex items-center justify-start gap-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label={`Toggle ${title}`}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
            enabled ? "bg-emerald-600" : "bg-gray-300"
          }`}
        >
          <span
            className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-all duration-200 ${
              enabled ? "left-6" : "left-1"
            }`}
          />
        </button>
        <span className="">{enabled ? "Enabled" : "Disabled"}</span>
      </div>
    </div>
  );
};

const InputField = ({
  label,
  value,
  onChange,
  type = "text",
  min,
  max,
  step,
  placeholder,
}) => {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">
        {label}
      </label>

      <input
        type={type}
        value={value}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        onChange={onChange}
        onWheel={(e) => {
          if (type === "number") {
            e.currentTarget.blur();
          }
        }}
        className="h-11 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-800 outline-none transition "
      />
    </div>
  );
};

const SelectField = ({ label, value, onChange, children }) => {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">
        {label}
      </label>

      <div className="relative">
        <select
          value={value}
          onChange={onChange}
          className="h-11 w-full appearance-none rounded-lg border border-gray-200 bg-white px-3 pr-10 text-sm text-gray-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
        >
          {children}
        </select>

        <ChevronDown
          size={17}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
        />
      </div>
    </div>
  );
};

const LevelCard = ({ index, level, onChange, onRemove, showRemove = true }) => {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-700">
          Level {index + 1}
        </span>

        {showRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="text-xs font-medium text-red-500 hover:text-red-600"
          >
            Remove
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <InputField
          label="Level"
          value={level.label}
          onChange={(e) => onChange(index, "label", e.target.value)}
          placeholder="Enter level"
        />

        <InputField
          label="Value"
          type="number"
          min="0"
          value={level.value}
          onChange={(e) => onChange(index, "value", e.target.value)}
          placeholder="Enter value"
        />
      </div>
    </div>
  );
};

const SettingCard = ({ children, className = "" }) => {
  return (
    <div
      className={`rounded-2xl border border-gray-100 bg-white p-6 shadow-sm ${className}`}
    >
      {children}
    </div>
  );
};

const ToggleField = ({ label, value, onChange }) => {
  const enabled = value === "yes";

  return (
    <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-4 py-3">
      <div>
        <p className="text-sm font-medium text-gray-700">{label}</p>

        <p className="mt-0.5 text-xs text-gray-400">
          {enabled ? "Enabled" : "Disabled"}
        </p>
      </div>

      <button
        type="button"
        onClick={() => onChange(enabled ? "no" : "yes")}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
          enabled ? "bg-emerald-600" : "bg-gray-300"
        }`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-all duration-200 ${
            enabled ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  );
};

const BonusExplanation = ({ type }) => {
  if (type === "flat") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs text-gray-700 md:col-span-2">
        <h4 className="font-semibold text-sm text-gray-900 mb-1">Flat Bonus</h4>
        <p>
          If the amount level is <span className="font-semibold">10,000</span>{" "}
          and the bonus value is <span className="font-semibold">100</span>:
        </p>
        <p>
          If the customer saves <span className="font-semibold">1,000</span>:
        </p>
        <p className="font-semibold text-emerald-700 mt-1">
          Bonus = 1,000 × 100 / 10,000 = 10
        </p>
        <p>
          The referrer gets <span className="font-semibold">10</span>.
        </p>
      </div>
    );
  }

  if (type === "percent") {
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-xs text-gray-700 md:col-span-2">
        <h4 className="font-semibold text-sm text-gray-900 mb-1">
          Percentage Bonus
        </h4>
        <p>
          If the bonus value is <span className="font-semibold">10</span>:
        </p>
        <p>
          If the customer saves <span className="font-semibold">1,000</span>:
        </p>
        <p className="font-semibold text-emerald-700 mt-1">
          Bonus = 1,000 × 10 / 100 = 100
        </p>
        <p>
          The referrer gets <span className="font-semibold">100</span>.
        </p>
      </div>
    );
  }

  return null;
};

export default function ReferralSettings() {
  const [formData, setFormData] = useState(initialFormData);
  const [originalData, setOriginalData] = useState(null);

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetchReferralSettings();
  }, []);

  const normalizeSettings = (data) => {
    const normalized = { ...initialFormData, ...data };
    return {
      ...normalized,
      reg_levels: normalized.reg_levels || [],
      save_levels: normalized.save_levels || [],
      buy_levels: normalized.buy_levels || [],
      chit_levels: normalized.chit_levels || [],
    };
  };

  const cloneData = (data) => JSON.parse(JSON.stringify(data));

  const isSameData = (a, b) => {
    const sortedKeys = Object.keys(initialFormData).sort();
    const normalize = (obj) =>
      JSON.stringify(normalizeSettings(obj), sortedKeys);
    return normalize(a) === normalize(b);
  };

  const fetchReferralSettings = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("get-referral-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to fetch referral settings");
      }

      const stringifyValues = (data) => {
        const out = {};

        for (const key in data) {
          const val = data[key];

          if (Array.isArray(val)) {
            out[key] = val.map((item) =>
              typeof item === "object" && item !== null
                ? Object.fromEntries(
                    Object.entries(item).map(([k, v]) => [
                      k,
                      v == null ? "" : String(v),
                    ]),
                  )
                : String(item ?? ""),
            );
          } else {
            out[key] = val == null ? "" : String(val);
          }
        }

        return out;
      };

      const fetchedData = result.data
        ? normalizeSettings(stringifyValues(result.data))
        : cloneData(initialFormData); // ← use defaults if no DB row yet

      setFormData(cloneData(fetchedData));
      setOriginalData(cloneData(fetchedData)); // ← always set originalData
    } catch (error) {
      console.error("Fetch referral settings error:", error);
      toast.error(error.message || "Failed to load referral settings.");
    } finally {
      setLoading(false);
    }
  };

  const isDirty = true;

  const updateField = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const updateLevel = (field, index, key, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: prev[field].map((item, i) =>
        i === index
          ? {
              ...item,
              [key]: value,
            }
          : item,
      ),
    }));
  };

  const addLevel = (field) => {
    setFormData((prev) => ({
      ...prev,
      [field]: [
        ...prev[field],
        {
          label: String(prev[field].length + 1),
          value: "",
        },
      ],
    }));
  };

  const removeLevel = (field, index) => {
    setFormData((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== index),
    }));
  };

  // const handleSubmit = async (e) => {
  //   e.preventDefault();

  //   setSaving(true);

  //   try {
  //     // Replace this with your API call
  //     console.log("Referral Settings:", formData);

  //     await new Promise((resolve) => setTimeout(resolve, 700));

  //     alert("Referral settings saved successfully.");
  //   } catch (error) {
  //     console.error(error);
  //     alert("Failed to save settings.");
  //   } finally {
  //     setSaving(false);
  //   }
  // };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isDirty) {
      return;
    }
    try {
      setSaving(true);
      const token = localStorage.getItem("token");

      // console.log("Saving referral settings:", formData);

      const response = await fetch(GetbaseUrl_Url("save-referral-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });

      const result = await response.json();

      console.log("Save referral settings response:", result);

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to save referral settings");
      }

      toast.success("Referral settings saved successfully.");

      // Fetch again so the UI contains exactly what is stored
      await fetchReferralSettings();
    } catch (error) {
      console.error("Save referral settings error:", error);

      toast.error(error.message || "Failed to save referral settings.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="min-h-screen ">
      <div className="mx-auto ">
        <div className="mb-5">
          <h1 className="text-[26px] font-bold text-green-700">
            Referral Settings
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Configure referral bonuses, rewards and withdrawal options.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* ================= WELCOME BONUS ================= */}
          <SettingCard>
            <SectionHeader
              icon={Gift}
              title="Welcome Bonus"
              description="Reward new users when they join the platform."
              enabled={formData.welcome_bonus_enabled === "yes"}
              onToggle={() =>
                updateField(
                  "welcome_bonus_enabled",
                  formData.welcome_bonus_enabled === "yes" ? "no" : "yes",
                )
              }
            />

            {formData.welcome_bonus_enabled === "yes" && (
              <div className="mt-5 rounded-xl ">
                <InputField
                  label="Welcome Bonus Amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.welcome_bonus_amount}
                  onChange={(e) =>
                    updateField("welcome_bonus_amount", e.target.value)
                  }
                />
              </div>
            )}
          </SettingCard>

          {/* ================= REGISTRATION ================= */}
          <SettingCard>
            <SectionHeader
              icon={UserPlus}
              title="Registration"
              description="Configure the bonus users receive after registration."
              enabled={formData.reg_bonus_enabled === "yes"}
              onToggle={() =>
                updateField(
                  "reg_bonus_enabled",
                  formData.reg_bonus_enabled === "yes" ? "no" : "yes",
                )
              }
            />

            {formData.reg_bonus_enabled === "yes" && (
              <div className="mt-5 space-y-5">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <InputField
                    label="Bonus Value"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.reg_bonus_value}
                    onChange={(e) =>
                      updateField("reg_bonus_value", e.target.value)
                    }
                  />
                </div>

                {/* MLM Levels */}
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-800">
                        Referral Levels
                      </h3>
                      <p className="text-xs text-gray-500">
                        Configure values for each referral level.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => addLevel("reg_levels")}
                      className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                    >
                      + Add Level
                    </button>
                  </div>

                  <div className="space-y-3">
                    {formData.reg_levels.map((level, index) => (
                      <LevelCard
                        key={index}
                        index={index}
                        level={level}
                        onChange={(i, key, value) =>
                          updateLevel("reg_levels", i, key, value)
                        }
                        onRemove={() => removeLevel("reg_levels", index)}
                        showRemove={formData.reg_levels.length > 1}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </SettingCard>

          <SettingCard>
            <SectionHeader
              icon={""}
              title="Validity Period"
              description="Enable date restriction for referral rewards."
              enabled={formData.date_range_enabled === "yes"}
              onToggle={() =>
                updateField(
                  "date_range_enabled",
                  formData.date_range_enabled === "yes" ? "no" : "yes",
                )
              }
            />

            {/* Shows only when toggle/checkbox is active */}
            {formData.date_range_enabled === "yes" && (
              <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
                <InputField
                  label="Start Date"
                  type="date"
                  value={
                    formData.start_date ? formData.start_date.split("T")[0] : ""
                  }
                  onChange={(e) => updateField("start_date", e.target.value)}
                />

                <InputField
                  label="End Date"
                  type="date"
                  value={
                    formData.end_date ? formData.end_date.split("T")[0] : ""
                  }
                  min={
                    formData.start_date ? formData.start_date.split("T")[0] : ""
                  }
                  onChange={(e) => updateField("end_date", e.target.value)}
                />
              </div>
            )}
          </SettingCard>

          {/* ================= SAVE GOLD ================= */}
          <SettingCard>
            <SectionHeader
              icon={Coins}
              title="Save Gold"
              description="Configure bonuses for users who save gold."
              enabled={formData.save_bonus_enabled === "yes"}
              onToggle={() =>
                updateField(
                  "save_bonus_enabled",
                  formData.save_bonus_enabled === "yes" ? "no" : "yes",
                )
              }
            />

            {formData.save_bonus_enabled === "yes" && (
              <div className="mt-5 space-y-5">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <SelectField
                    label="Claim Bonus"
                    value={formData.claim_save_bonus}
                    onChange={(e) =>
                      updateField("claim_save_bonus", e.target.value)
                    }
                  >
                    <option value="onetime">Onetime</option>
                    <option value="everytime">Everytime</option>
                  </SelectField>

                  <SelectField
                    label="Bonus Type"
                    value={formData.save_bonus_type}
                    onChange={(e) =>
                      updateField("save_bonus_type", e.target.value)
                    }
                  >
                    <option value="flat">Flat</option>
                    <option value="percent">Percent</option>
                  </SelectField>

                  <BonusExplanation type={formData.save_bonus_type} />

                  <InputField
                    label="Bonus Value"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.save_bonus_value}
                    onChange={(e) =>
                      updateField("save_bonus_value", e.target.value)
                    }
                  />

                  <InputField
                    label="Amount Level"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.min_save_amount}
                    onChange={(e) =>
                      updateField("min_save_amount", e.target.value)
                    }
                  />
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-800">
                        Save Gold Referral Levels
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => addLevel("save_levels")}
                      className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      + Add Level
                    </button>
                  </div>

                  <div className="space-y-3">
                    {formData.save_levels.map((level, index) => (
                      <LevelCard
                        key={index}
                        index={index}
                        level={level}
                        onChange={(i, key, value) =>
                          updateLevel("save_levels", i, key, value)
                        }
                        onRemove={() => removeLevel("save_levels", index)}
                        showRemove={formData.save_levels.length > 1}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </SettingCard>

          {/* ================= BUY GOLD ================= */}
          <SettingCard>
            <SectionHeader
              icon={ShoppingCart}
              title="Buy Gold"
              description="Configure bonuses for gold purchase transactions."
              enabled={formData.buy_bonus_enabled === "yes"}
              onToggle={() =>
                updateField(
                  "buy_bonus_enabled",
                  formData.buy_bonus_enabled === "yes" ? "no" : "yes",
                )
              }
            />

            {formData.buy_bonus_enabled === "yes" && (
              <div className="mt-5 space-y-5">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <SelectField
                    label="Bonus Type"
                    value={formData.buy_bonus_type}
                    onChange={(e) =>
                      updateField("buy_bonus_type", e.target.value)
                    }
                  >
                    <option value="flat">Flat</option>
                    <option value="percent">Percent</option>
                  </SelectField>

                  <InputField
                    label="Bonus Value"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.buy_bonus_value}
                    onChange={(e) =>
                      updateField("buy_bonus_value", e.target.value)
                    }
                  />

                  <InputField
                    label="Amount Level"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.min_buy_amount}
                    onChange={(e) =>
                      updateField("min_buy_amount", e.target.value)
                    }
                  />
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-800">
                        Buy Gold Referral Levels
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => addLevel("buy_levels")}
                      className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      + Add Level
                    </button>
                  </div>

                  <div className="space-y-3">
                    {formData.buy_levels.map((level, index) => (
                      <LevelCard
                        key={index}
                        index={index}
                        level={level}
                        onChange={(i, key, value) =>
                          updateLevel("buy_levels", i, key, value)
                        }
                        onRemove={() => removeLevel("buy_levels", index)}
                        showRemove={formData.buy_levels.length > 1}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </SettingCard>

          {/* ================= CHIT GOLD ================= */}
          <SettingCard>
            <SectionHeader
              icon={PiggyBank}
              title="Chit Gold"
              description="Configure bonuses for users who participate in chit gold."
              enabled={formData.chit_bonus_enabled === "yes"}
              onToggle={() =>
                updateField(
                  "chit_bonus_enabled",
                  formData.chit_bonus_enabled === "yes" ? "no" : "yes",
                )
              }
            />

            {formData.chit_bonus_enabled === "yes" && (
              <div className="mt-5 space-y-5">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <SelectField
                    label="Bonus Type"
                    value={formData.chit_bonus_type}
                    onChange={(e) =>
                      updateField("chit_bonus_type", e.target.value)
                    }
                  >
                    <option value="flat">Flat</option>
                    <option value="percent">Percent</option>
                  </SelectField>

                  <InputField
                    label="Bonus Value"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.chit_bonus_value}
                    onChange={(e) =>
                      updateField("chit_bonus_value", e.target.value)
                    }
                  />

                  <InputField
                    label="Amount Level"
                    type="number"
                    min="0"
                    step="0.01"
                    value={formData.min_chit_amount}
                    onChange={(e) =>
                      updateField("min_chit_amount", e.target.value)
                    }
                  />
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-800">
                        Chit Gold Referral Levels
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => addLevel("chit_levels")}
                      className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      + Add Level
                    </button>
                  </div>

                  <div className="space-y-3">
                    {formData.chit_levels.map((level, index) => (
                      <LevelCard
                        key={index}
                        index={index}
                        level={level}
                        onChange={(i, key, value) =>
                          updateLevel("chit_levels", i, key, value)
                        }
                        onRemove={() => removeLevel("chit_levels", index)}
                        showRemove={formData.chit_levels.length > 1}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </SettingCard>

          {/* ================= WITHDRAWAL ================= */}
          <SettingCard>
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              {/* Left side */}
              <div className="flex items-center gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">
                    Referral Withdrawal Settings
                  </h2>
                  <p className="mt-0.5 text-sm text-gray-500">
                    Choose how referral rewards can be redeemed.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-6">
              {/* Redeem Options */}
              <div>
                <h3 className="mb-4 text-sm font-semibold text-gray-800">
                  Redemption Options
                </h3>

                {/* <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <SelectField
                    label="Redeem By Weight"
                    value={formData.redeem_by_weight}
                    onChange={(e) =>
                      updateField("redeem_by_weight", e.target.value)
                    }
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </SelectField>

                  <SelectField
                    label="Redeem By Cash"
                    value={formData.redeem_by_cash}
                    onChange={(e) =>
                      updateField("redeem_by_cash", e.target.value)
                    }
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </SelectField>

                  <SelectField
                    label="Redeem By Products"
                    value={formData.redeem_by_products}
                    onChange={(e) =>
                      updateField("redeem_by_products", e.target.value)
                    }
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </SelectField>

                  <SelectField
                    label="Redeem By Shop"
                    value={formData.redeem_by_shop}
                    onChange={(e) =>
                      updateField("redeem_by_shop", e.target.value)
                    }
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </SelectField>

                  <SelectField
                    label="Add to Wallet"
                    value={formData.redeem_by_wallet}
                    onChange={(e) =>
                      updateField("redeem_by_wallet", e.target.value)
                    }
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </SelectField>
                </div> */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <ToggleField
                    label="Redeem By Weight"
                    value={formData.redeem_by_weight}
                    onChange={(value) => updateField("redeem_by_weight", value)}
                  />

                  <ToggleField
                    label="Redeem By Cash"
                    value={formData.redeem_by_cash}
                    onChange={(value) => updateField("redeem_by_cash", value)}
                  />

                  <ToggleField
                    label="Redeem By Products"
                    value={formData.redeem_by_products}
                    onChange={(value) =>
                      updateField("redeem_by_products", value)
                    }
                  />

                  <ToggleField
                    label="Redeem By Shop"
                    value={formData.redeem_by_shop}
                    onChange={(value) => updateField("redeem_by_shop", value)}
                  />

                  <ToggleField
                    label="Add to Wallet"
                    value={formData.redeem_by_wallet}
                    onChange={(value) => updateField("redeem_by_wallet", value)}
                  />
                </div>
              </div>

              {/* Minimum Withdrawal */}
              <div className="border-t border-gray-100 pt-6">
                <div className="mb-5">
                  <h3 className="text-sm font-semibold text-gray-800">
                    Minimum Withdrawal
                  </h3>

                  <p className="mt-1 text-xs text-gray-500">
                    Define the minimum amount of each asset required for
                    withdrawal.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  <InputField
                    label="Minimum Withdraw Amount (INR)"
                    type="number"
                    min="0"
                    value={formData.minimum_withdraw_amount}
                    onChange={(e) =>
                      updateField("minimum_withdraw_amount", e.target.value)
                    }
                  />

                  <InputField
                    label="Minimum Withdraw Gold (Gm)"
                    type="number"
                    min="0"
                    step="0.001"
                    value={formData.minimum_withdraw_gold}
                    onChange={(e) =>
                      updateField("minimum_withdraw_gold", e.target.value)
                    }
                  />

                  <InputField
                    label="Minimum Withdraw Silver (Gm)"
                    type="number"
                    min="0"
                    step="0.001"
                    value={formData.minimum_withdraw_silver}
                    onChange={(e) =>
                      updateField("minimum_withdraw_silver", e.target.value)
                    }
                  />
                </div>
              </div>

              <div className="border-t border-gray-100 pt-6">
                <div className="mb-5">
                  <h3 className="text-sm font-semibold text-gray-800">
                    Set Referral Base Url
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2">
     
                  <InputField
                    label="Referral Base URL"
                    type="url"
                    placeholder="https://example.com/register?ref="
                    value={formData.referral_base_url}
                    onChange={(e) =>
                      updateField("referral_base_url", e.target.value)
                    }
                  />
                </div>
              </div>
            </div>
          </SettingCard>

          {/* ================= SAVE ================= */}
          <div className="sticky bottom-4 flex justify-end">
            <button
              type="submit"
              disabled={!isDirty || saving || loading}
              className={`flex h-11 items-center gap-2 rounded-lg px-6 text-sm font-semibold transition ${
                isDirty && !saving && !loading
                  ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700"
                  : "cursor-not-allowed bg-gray-200 text-gray-400"
              }`}
            >
              <Save size={18} />

              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
