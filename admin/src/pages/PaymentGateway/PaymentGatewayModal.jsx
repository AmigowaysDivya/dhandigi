import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2, Plus, X, Edit3, CheckCircle, Circle } from "lucide-react";
import withReactContent from "sweetalert2-react-content";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import ToggleSwitch from "../../components/ui/ToggleSwitch";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import RichTextEditor from "../../components/ui/RichTextEditor";

const defaultForm = {
  gatewayName: "",
  paymode: "Live",
  logo: "",
  notes: "",
  gatewayValues: [
    {
      keyName: "",
      keyValue: "",
    },
  ],
  standardStatus: 0,
  sipStatus: 0,
  status: 0,
};

export default function PaymentGatewayModal({
  open,
  onClose,
  isEdit,
  data,
  onSuccess,
}) {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(defaultForm);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [removeLogo, setRemoveLogo] = useState(false);

  useEffect(() => {
    if (!open) {
      setFormData(defaultForm);
      return;
    }

    if (isEdit && data) {
      setFormData({
        gatewayName: data.gatewayName || "",
        paymode: data.paymode || "Live",
        logo: data.logo || "",
        notes: data.notes || "",
        gatewayValues:
          data.keyName && data.keyValue
            ? data.keyName.map((name, index) => ({
              keyName: name,
              keyValue: data.keyValue[index] || "",
            }))
            : [
              {
                keyName: "",
                keyValue: "",
              },
            ],
        standardStatus: data.standardStatus ?? 0,
        sipStatus: data.sipStatus ?? 0,
        status: data.status ?? 0,
      });
    } else {
      setFormData(defaultForm);
    }
  }, [open, isEdit, data]);

  const handleClose = () => {
    onClose()
    setFormData(defaultForm)
  }

  // ── Submit create / update ──────────────────────────────────────
  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();

      const token = localStorage.getItem("token");

      if (!token) {
        toast.error("Your session has expired. Please log in again.");
        localStorage.clear();
        navigate("/login");
        return;
      }

      if (!formData.gatewayName.trim()) {
        toast.error("Gateway Name is required");
        return;
      }

      if (!formData.paymode) {
        toast.error("Pay Mode is required");
        return;
      }

      if (!formData.logo) {
        toast.error("Logo is required");
        return;
      }

      if (
        formData.gatewayValues.some(
          (item) => !item.keyName.trim() || !item.keyValue.trim()
        )
      ) {
        toast.error("Please fill all Payment Gateway Values.");
        return;
      }

      if (!formData.notes.trim()) {
        toast.error("Notes are required");
        return;
      }

      setSubmitLoading(true);
      try {
        const endpoint = isEdit
          ? GetbaseUrl_Url(`payment-gateway/update/${data.id}`)
          : GetbaseUrl_Url("payment-gateway/create");

        const form = new FormData();

        form.append("gatewayName", formData.gatewayName);
        form.append("paymode", formData.paymode);
        if (formData.logo instanceof File) {
          form.append("logo", formData.logo);
        }
        if (removeLogo) {
          form.append("remove_logo", "true");
        }
        form.append("notes", formData.notes);
        form.append(
          "keyName",
          JSON.stringify(
            formData.gatewayValues.map((item) => item.keyName)
          )
        );

        form.append(
          "keyValue",
          JSON.stringify(
            formData.gatewayValues.map((item) => item.keyValue)
          )
        );
        form.append("status", formData.status);
        form.append("standardStatus", 0);
        form.append("sipStatus", 0);

        const res = await fetch(endpoint, {
          method: "POST",
          Authorization: `Bearer ${token}`,
          body: form
        });

        const result = await res.json();

        if (result.success) {
          toast.success(
            isEdit
              ? "Payment Gateway updated successfully."
              : "Payment Gateway created successfully."
          );

          onSuccess();
          handleClose();
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("Network error");
      } finally {
        setSubmitLoading(false);
      }
    },
    [formData, isEdit, data, onClose, onSuccess]
  );

  const addGatewayValue = () => {
    setFormData((prev) => ({
      ...prev,
      gatewayValues: [
        ...prev.gatewayValues,
        {
          keyName: "",
          keyValue: "",
        },
      ],
    }));
  };

  const removeGatewayValue = (index) => {
    setFormData((prev) => ({
      ...prev,
      gatewayValues: prev.gatewayValues.filter((_, i) => i !== index),
    }));
  };

  const handleGatewayValueChange = (index, field, value) => {
    const values = [...formData.gatewayValues];

    values[index][field] = value;

    setFormData((prev) => ({
      ...prev,
      gatewayValues: values,
    }));
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-6xl w-full max-h-[95vh] overflow-y-auto text-slate-800 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          {/* Modal header */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-6">
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
              {isEdit ? "Edit Payment Gateway" : "Add Payment Gateway"}
            </h3>
            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X
                size={24}
                className="text-slate-500 dark:text-slate-400"
              />
            </button>
          </div>

          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-200">
                Gateway Name <span className="text-red-500">*</span>
              </label>

              <input
                type="text"
                name="gatewayName"
                value={formData.gatewayName}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    gatewayName: e.target.value,
                  })
                }
                placeholder="Gateway Name"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
              />
            </div>

            <ToggleSwitch
              label="Pay Mode"
              leftLabel="Sandbox"
              rightLabel="Live"
              checked={formData.paymode === "Live"}
              onChange={async (checked) => {
                const newValue = checked ? "Live" : "Sandbox";

                const confirmed = await confirmToggle({
                  title: "Change Pay Mode?",
                  text: `Are you sure you want to change the payment mode to "${newValue}"?`,
                });

                if (!confirmed) return;

                setFormData((prev) => ({
                  ...prev,
                  paymode: newValue,
                }));
              }}
            />

            <div>
              <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-200">
                Gateway Logo
              </label>

              <label className="relative flex items-center justify-center w-full h-32 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer bg-slate-50 dark:bg-slate-800 hover:border-indigo-500 dark:hover:border-indigo-400 transition">

                {formData.logo ? (
                  <>
                    <img
                      src={
                        formData.logo instanceof File
                          ? URL.createObjectURL(formData.logo)
                          : formData.logo
                      }
                      alt="Gateway Logo"
                      className="h-24 object-contain"
                    />

                    {/* Remove Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();

                        setFormData((prev) => ({
                          ...prev,
                          logo: "",
                        }));
                      }}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 shadow"
                    >
                      ✕
                    </button>
                  </>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    Click to upload logo
                  </span>
                )}

                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files[0];

                    if (file) {
                      setFormData((prev) => ({
                        ...prev,
                        logo: file,
                      }));
                      setRemoveLogo(false);
                    }
                  }}
                />
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-medium">
                  Payment Gateway Values
                </label>
              </div>

              <div className="space-y-3">
                {formData.gatewayValues.map((item, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-[1fr_1fr_auto_auto] gap-3"
                  >
                    <input
                      type="text"
                      placeholder="Key Name"
                      value={item.keyName}
                      onChange={(e) =>
                        handleGatewayValueChange(
                          index,
                          "keyName",
                          e.target.value
                        )
                      }
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                    />

                    <input
                      type="text"
                      placeholder="Key Value"
                      value={item.keyValue}
                      onChange={(e) =>
                        handleGatewayValueChange(
                          index,
                          "keyValue",
                          e.target.value
                        )
                      }
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                    />

                    <button
                      type="button"
                      onClick={addGatewayValue}
                      className="p-2 w-10 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                    >
                      +
                    </button>

                    <button
                      type="button"
                      onClick={() => removeGatewayValue(index)}
                      disabled={formData.gatewayValues.length === 1}
                      className="p-2 w-10 rounded-lg border border-slate-300 dark:border-slate-600 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <ToggleSwitch
              label="Status"
              leftLabel="Unpublish"
              rightLabel="Publish"
              checked={formData.status === 0}
              onChange={async (checked) => {
                const newStatus = checked ? 0 : 1;

                const confirmed = await confirmToggle({
                  title: "Change Gateway Status?",
                  text: `Are you sure you want to ${newStatus === 0 ? "Publish" : "Unpublish"
                    } this payment gateway?`,
                });

                if (!confirmed) return;

                setFormData((prev) => ({
                  ...prev,
                  status: newStatus,
                }));
              }}
            />

            <div>
              <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-200">
                Gateway Notes
              </label>
              <RichTextEditor
                value={formData.notes}
                onChange={(value) =>
                  setFormData((prev) => ({
                    ...prev,
                    notes: value,
                  }))
                }
                placeholder="Enter gateway notes..."
              />
            </div>
          </div>

          {/* Footer buttons */}
          <div className="flex justify-end gap-3 pt-6 border-t border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitLoading}
              className="px-8 py-3 font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitLoading}
              className="px-8 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-medium rounded-xl shadow-sm flex items-center gap-2"
            >
              {submitLoading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saving...
                </>
              ) : (
                isEdit ? "Update" : "Save"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}