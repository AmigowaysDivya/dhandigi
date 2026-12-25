import { useEffect, useState } from "react";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { toast } from "sonner";

const paymentMethods = [
  { key: "card", label: "Card" },
  { key: "creditCard", label: "Credit Card" },
  { key: "debitCard", label: "Debit Card" },

  { key: "netBanking", label: "Net Banking" },
  { key: "upiCollect", label: "Upi Collect" },
  { key: "upiPay", label: "Upi Pay" },

  { key: "upiIntent", label: "Upi Intent" },
  { key: "upi", label: "Upi" },
  { key: "adminOrder", label: "Admin-Order" },

  { key: "bonus", label: "Bonus" },
];

const defaultFormData = {
  enabled: "NO",

  paymentMethods: {
    card: false,
    creditCard: false,
    debitCard: false,

    netBanking: false,
    upiCollect: false,
    upiPay: false,

    upiIntent: false,
    upi: false,
    adminOrder: false,

    bonus: false,
  },
};

export default function PostPaymentAdjustment() {
  const [formData, setFormData] = useState(defaultFormData);
  const [initialData, setInitialData] = useState(defaultFormData);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const getSettings = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url("getpost-payment-adjustment"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const data = await response.json();

      if (data.success && data.data) {
        const settings = data.data;

        let selectedMethods = {};

        if (settings.allowedPaymentMethods) {
          if (Array.isArray(settings.allowedPaymentMethods)) {
            settings.allowedPaymentMethods.forEach((method) => {
              selectedMethods[method] = true;
            });
          } else {
            try {
              const parsed = JSON.parse(settings.allowedPaymentMethods);

              if (Array.isArray(parsed)) {
                parsed.forEach((method) => {
                  selectedMethods[method] = true;
                });
              } else {
                String(settings.allowedPaymentMethods)
                  .split(",")
                  .map((item) => item.trim())
                  .filter(Boolean)
                  .forEach((method) => {
                    selectedMethods[method] = true;
                  });
              }
            } catch {
              String(settings.allowedPaymentMethods)
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean)
                .forEach((method) => {
                  selectedMethods[method] = true;
                });
            }
          }
        }

        const loadedData = {
          enabled: settings.enabled === "YES" ? "YES" : "NO",

          paymentMethods: {
            ...defaultFormData.paymentMethods,
            ...selectedMethods,
          },
        };

        setFormData(loadedData);
        setInitialData(loadedData);
      }
    } catch (error) {
      console.error("Failed to fetch post payment adjustment settings:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getSettings();
  }, []);

  const handleEnabledToggle = () => {
    setFormData((prev) => ({
      ...prev,
      enabled: prev.enabled === "YES" ? "NO" : "YES",
    }));
  };

  const handlePaymentMethodChange = (key) => {
    setFormData((prev) => ({
      ...prev,
      paymentMethods: {
        ...prev.paymentMethods,
        [key]: !prev.paymentMethods[key],
      },
    }));
  };

  const getDirtyPayload = () => {
    const dirty = {};

    // enabled
    if (formData.enabled !== initialData.enabled) {
      dirty.enabled = formData.enabled;
    }

    // paymentMethods — compare selected key sets
    const currentSelected = paymentMethods
      .filter((m) => formData.paymentMethods[m.key])
      .map((m) => m.key)
      .sort();

    const initialSelected = paymentMethods
      .filter((m) => initialData.paymentMethods[m.key])
      .map((m) => m.key)
      .sort();

    const methodsChanged =
      currentSelected.length !== initialSelected.length ||
      currentSelected.some((key, i) => key !== initialSelected[i]);

    if (methodsChanged) {
      dirty.allowedPaymentMethods = currentSelected;
    }

    return dirty;
  };

  const isDirty = Object.keys(getDirtyPayload()).length > 0;

  const handleSave = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);

      const token = localStorage.getItem("token");
      const dirtyPayload = getDirtyPayload();

      if (Object.keys(dirtyPayload).length === 0) {
        setSaving(false);
        return;
      }

      const payload = dirtyPayload;
      const url = GetbaseUrl_Url("savepost-payment-adjustment");
      console.log("Saving to:", url);

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.success) {
        toast.success("Settings saved successfully");
        setInitialData(formData);
      } else {
        toast.error(data.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Failed to save post payment adjustment:", error);
      toast.info("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-full">
      {/* Page title */}
      <h1 className="text-[26px] font-bold text-teal-700 mb-5">
        Post Payment Adjustment
      </h1>

      <form onSubmit={handleSave}>
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm">


          <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
            <label className="text-[13px] font-bold text-gray-800">
              Enabled
            </label>

            <div className="flex items-center gap-2">
              <span className="text-[13px] text-gray-500">
                {formData.enabled === "YES" ? "Yes" : "No"}
              </span>

              <button
                type="button"
                role="switch"
                aria-checked={formData.enabled === "YES"}
                onClick={handleEnabledToggle}
                className={`
                  relative inline-flex h-5 w-9 items-center rounded-full
                  transition-colors duration-150
                  ${formData.enabled === "YES" ? "bg-teal-600" : "bg-gray-300"}
                `}
              >
                <span
                  className={`
                    inline-block h-4 w-4 transform rounded-full bg-white shadow
                    transition-transform duration-150
                    ${formData.enabled === "YES" ? "translate-x-4" : "translate-x-0.5"}
                  `}
                />
              </button>
            </div>
          </div>

          <div className="px-6 py-5">
            <label className="text-[13px] font-bold text-gray-800 block mb-1">
              Payment Methods
            </label>

            <p className="text-[12px] text-gray-500 mb-4">
              Payment charges will be applied to the selected payment method.
            </p>

            <div className="grid  sm:grid-cols-2  gap-y-3 gap-x-4 max-w-2xl">
              {paymentMethods.map((method) => (
                <label
                  key={method.key}
                  className="flex items-center gap-2 cursor-pointer text-[13px] text-gray-700"
                >
                  <input
                    type="checkbox"
                    checked={!!formData.paymentMethods[method.key]}
                    onChange={() => handlePaymentMethodChange(method.key)}
                    className="w-4 h-4 cursor-pointer accent-teal-600 rounded"
                  />
                  <span>{method.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end mt-5">
          <button
            type="submit"
            disabled={saving || loading || !isDirty}
            className="
              px-5 py-2.5
              rounded-lg
              bg-teal-700
              hover:bg-teal-800
              disabled:bg-gray-300
              disabled:cursor-not-allowed
              text-white
              text-[13px]
              font-semibold
              shadow-sm
              transition-colors
            "
          >
            {saving ? "Saving..." : "Update Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
