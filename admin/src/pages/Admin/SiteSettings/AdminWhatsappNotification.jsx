import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

export default function AdminWhatsappNotification({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    whatsappNotifyNumber: [],
  });

  const [initialData, setInitialData] = useState({
    whatsappNotifyNumber: [],
  });

  function TagInput({ values, onChange }) {
    const [draft, setDraft] = useState("");

    const addTag = () => {
      const trimmed = draft.trim();

      if (trimmed === "") return;

      // Allow only numbers
      if (!/^\d+$/.test(trimmed)) {
        toast.error("Only numbers are allowed");
        return;
      }

      // Validate 10 digits
      if (trimmed.length !== 10) {
        toast.error("WhatsApp number must contain exactly 10 digits.");
        return;
      }

      // Maximum 10 numbers
      if (values.length >= 10) {
        toast.error("You can add a maximum of 10 numbers.");
        return;
      }

      // Prevent duplicate numbers
      if (values.includes(trimmed)) {
        toast.error("This WhatsApp number is already added.");
        setDraft("");
        return;
      }

      onChange([...values, trimmed]);
      setDraft("");
    };

    const removeTag = (number) => {
      onChange(values.filter((value) => value !== number));
    };

    const handleKeyDown = (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        addTag();
      }

      // Remove last tag using Backspace
      else if (
        e.key === "Backspace" &&
        draft === "" &&
        values.length > 0
      ) {
        onChange(values.slice(0, -1));
      }
    };

    return (
      <div
        className="
        w-full
        min-h-11
        rounded-lg
        border
        border-slate-300
        bg-white
        px-3
        py-2
        flex
        flex-wrap
        items-center
        gap-2
        focus-within:border-blue-500
        focus-within:ring-2
        focus-within:ring-blue-100
      "
      >
        {values.map((number) => (
          <span
            key={number}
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
            {number}

            <button
              type="button"
              onClick={() => removeTag(number)}
              className="leading-none text-green-500 hover:text-red-600"
            >
              ×
            </button>
          </span>
        ))}

        <input
          type="text"
          inputMode="numeric"
          value={draft}
          maxLength={10}
          onChange={(e) => {
            const value = e.target.value.replace(/\D/g, "");
            setDraft(value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            values.length === 0
              ? "Enter WhatsApp number and press Enter"
              : "Enter another number..."
          }
          className="
          min-w-[180px]
          flex-1
          py-0.5
          text-sm
          text-slate-700
          outline-none
        "
        />
      </div>
    );
  }

  // ----------------------------------------
  // Load existing settings
  // ----------------------------------------
  useEffect(() => {
    if (!settings) return;

    const numbers = Array.isArray(
      settings.whatsappNotifyNumber
    )
      ? settings.whatsappNotifyNumber
      : [];

    setFormData({
      whatsappNotifyNumber: numbers,
    });

    setInitialData({
      whatsappNotifyNumber: numbers,
    });
  }, [settings]);


  // ----------------------------------------
  // Check whether anything changed
  // ----------------------------------------
  const hasChanges =
    JSON.stringify(formData) !==
    JSON.stringify(initialData);

  // ----------------------------------------
  // Check whether all numbers are valid
  // ----------------------------------------
  const hasInvalidNumber =
    formData.whatsappNotifyNumber.some(
      (number) => !/^\d{10}$/.test(number)
    );

  // ----------------------------------------
  // Submit
  // ----------------------------------------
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
      return;
    }

    // Validate numbers
    if (hasInvalidNumber) {
      toast.error(
        "Each WhatsApp number must contain exactly 10 digits."
      );
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/admin-whatsapp-notification"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            whatsappNotifyNumber:
              formData.whatsappNotifyNumber,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update WhatsApp notification settings."
        );
      }

      toast.success(result.message);

      refreshSettings();
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to update WhatsApp notification settings."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {/* Header */}
      <div className="mb-6">
        <h3 className="text-2xl font-semibold text-slate-800">
          Admin WhatsApp Notification
        </h3>
      </div>

      {/* Numbers */}
      {/* WhatsApp Notification Numbers */}
      <div>
        <div className="mb-3">
          <label className="text-sm font-medium text-slate-700">
            WhatsApp Notification Numbers
          </label>

          <p className="mt-1 text-xs text-slate-400">
            Add up to 10 WhatsApp numbers. Enter a 10-digit number and
            press Enter.
          </p>
        </div>

        <TagInput
          values={formData.whatsappNotifyNumber}
          onChange={(next) =>
            setFormData((prev) => ({
              ...prev,
              whatsappNotifyNumber: next,
            }))
          }
        />

        <p className="mt-2 text-xs text-slate-400">
          {formData.whatsappNotifyNumber.length}/10 numbers added
        </p>
      </div>

      {/* Update Button */}
      <div className="mt-8 flex justify-end border-t border-slate-200 pt-6">
        <button
          type="submit"
          disabled={
            !hasChanges ||
            hasInvalidNumber ||
            loading
          }
          className="rounded-lg bg-green-600 px-8 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Updating..." : "Update"}
        </button>
      </div>
    </form>
  );
}