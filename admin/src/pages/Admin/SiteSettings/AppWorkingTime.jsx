import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import TimePicker from "../../../components/ui/TimePicker";
import ToggleSwitch from "../../../components/ui/ToggleSwitch";

export default function AppWorkingTime({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    mode: "LIVE",
    maintenanceFromTime: "",
    maintenanceToTime: "",
    alertContent: "",
  });

  // Store original values
  const [initialData, setInitialData] = useState({
    mode: "LIVE",
    maintenanceFromTime: "",
    maintenanceToTime: "",
    alertContent: "",
  });

  const isCustomMode = formData.mode === "CUSTOM";

  // ----------------------------------------
  // Convert DB DateTime -> 12 hour format
  // Example:
  // 1970-01-01T09:30:00.000Z
  // -> 09:30 AM
  // ----------------------------------------
  const parseDatabaseTime = (dateValue) => {
    if (!dateValue) return "";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    let hours = date.getUTCHours();

    const minutes = String(
      date.getUTCMinutes()
    ).padStart(2, "0");

    const period = hours >= 12 ? "PM" : "AM";

    hours = hours % 12;

    if (hours === 0) {
      hours = 12;
    }

    return `${String(hours).padStart(
      2,
      "0"
    )}:${minutes} ${period}`;
  };

  // ----------------------------------------
  // Load existing settings
  // ----------------------------------------
  useEffect(() => {
    if (!settings) return;

    const data = {
      mode: settings.mode || "LIVE",

      maintenanceFromTime:
        parseDatabaseTime(
          settings.maintenanceFromTime
        ),

      maintenanceToTime:
        parseDatabaseTime(
          settings.maintenanceToTime
        ),

      alertContent:
        settings.alertContent || "",
    };

    setFormData(data);
    setInitialData(data);
  }, [settings]);

  // ----------------------------------------
  // Handle input changes
  // ----------------------------------------
  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ----------------------------------------
  // Check whether anything changed
  // ----------------------------------------
  const hasChanges =
    JSON.stringify(formData) !==
    JSON.stringify(initialData);

  // ----------------------------------------
  // Update mode directly
  // ----------------------------------------
  const updateMode = async (mode) => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/app-working-mode"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            mode,

            maintenanceFromTime:
              mode === "CUSTOM"
                ? formData.maintenanceFromTime
                : null,

            maintenanceToTime:
              mode === "CUSTOM"
                ? formData.maintenanceToTime
                : null,

            alertContent:
              mode === "CUSTOM"
                ? formData.alertContent
                : null,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update app working mode."
        );
      }

      toast.success(
        "Switched to Live mode successfully."
      );

      refreshSettings();
    } catch (error) {
      console.error(error);

      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  // ----------------------------------------
  // Handle Mode Toggle
  // ----------------------------------------
  const handleModeToggle = () => {
    // CUSTOM -> LIVE
    if (formData.mode === "CUSTOM") {
      toast.warning("Switch to Live mode?", {
        description:
          "The custom maintenance schedule will no longer be active.",

        action: {
          label: "Switch to Live",
          onClick: () => {
            updateMode("LIVE");
          },
        },

        cancel: {
          label: "Cancel",
        },

        duration: 10000,
      });

      return;
    }

    // LIVE -> CUSTOM
    setFormData((prev) => ({
      ...prev,
      mode: "CUSTOM",
    }));
  };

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

    // ----------------------------------------
    // Validate CUSTOM mode fields
    // ----------------------------------------
    if (formData.mode === "CUSTOM") {
      if (!formData.maintenanceFromTime) {
        toast.error(
          "Maintenance From Time is required."
        );
        return;
      }

      if (!formData.maintenanceToTime) {
        toast.error(
          "Maintenance To Time is required."
        );
        return;
      }
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/app-working-mode"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            mode: formData.mode,

            maintenanceFromTime:
              formData.mode === "CUSTOM"
                ? formData.maintenanceFromTime
                : null,

            maintenanceToTime:
              formData.mode === "CUSTOM"
                ? formData.maintenanceToTime
                : null,

            alertContent:
              formData.mode === "CUSTOM"
                ? formData.alertContent
                : null,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update app working time."
        );
      }

      toast.success(result.message);

      refreshSettings();
    } catch (error) {
      console.error(error);

      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
        {/* Header */}
        <div className="mb-6">
          <h3 className="text-2xl font-semibold text-slate-800">
            App Working Time
          </h3>
        </div>

        {/* Mode */}
        {/* <div className="mb-6">
          <ToggleSwitch
            label="Mode"
            leftLabel="Live"
            rightLabel="Custom"
            checked={formData.mode === "CUSTOM"}
            onChange={(checked) => {
              setFormData((prev) => ({
                ...prev,
                mode: checked ? "CUSTOM" : "LIVE",
              }));
            }}
          />
        </div> */}

        {/* Mode */}
        <div className="mb-8">
          <div className="flex items-center justify-between">

            {/* Current Status */}
            <div className="mt-3">
              <span
                className={`inline-flex rounded-full px-3 py-1 text-base font-semibold ${formData.mode === "CUSTOM"
                  ? "bg-orange-100 text-orange-700"
                  : "bg-green-100 text-green-700"
                  }`}
              >
                {formData.mode === "CUSTOM"
                  ? "Custom"
                  : "Live"}
              </span>
            </div>
            {/* Toggle */}
            <button
              type="button"
              onClick={handleModeToggle}
              className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${formData.mode === "CUSTOM"
                ? "bg-orange-500"
                : "bg-green-500"
                }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${formData.mode === "CUSTOM"
                  ? "translate-x-8"
                  : "translate-x-1"
                  }`}
              />
            </button>
          </div>
        </div>

        {/* Custom Mode Fields */}
        {isCustomMode && (
          <>
            {/* Time Fields */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">

              {/* From Time */}
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">
                  Maintenance From Time{" "}
                  <span className="text-red-500">*</span>
                </label>

                <TimePicker
                  value={
                    formData.maintenanceFromTime
                  }
                  onChange={(value) =>
                    setFormData((prev) => ({
                      ...prev,
                      maintenanceFromTime:
                        value,
                    }))
                  }
                  placeholder="Select from time"
                />
              </div>

              {/* To Time */}
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">
                  Maintenance To Time{" "}
                  <span className="text-red-500">*</span>
                </label>

                <TimePicker
                  value={
                    formData.maintenanceToTime
                  }
                  onChange={(value) =>
                    setFormData((prev) => ({
                      ...prev,
                      maintenanceToTime:
                        value,
                    }))
                  }
                  placeholder="Select to time"
                />
              </div>

            </div>

            {/* Alert Content */}
            <div className="mt-6">
              <label className="mb-2 block text-sm font-medium">
                Alert Content
              </label>

              <textarea
                rows={5}
                name="alertContent"
                placeholder="Enter app working time alert message"
                value={formData.alertContent}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {/* Update Button */}
            <div className="mt-8 flex justify-end border-t border-slate-200 pt-6">
              <button
                type="submit"
                disabled={!hasChanges || loading}
                className="rounded-lg bg-green-600 px-8 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Updating..." : "Update"}
              </button>
            </div>
          </>
        )}
    </form>
  );
}