import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import RichTextEditor from "../../../components/ui/RichTextEditor";

export default function SiteMode({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    webMode: 0,
    webMessage: "",
    appMode: 0,
    appMessage: "",
  });

  const [initialData, setInitialData] = useState({
    webMode: 0,
    webMessage: "",
    appMode: 0,
    appMessage: "",
  });

  useEffect(() => {
    if (!settings) return;

    const data = {
      webMode: Number(settings.webMode ?? 0),
      webMessage: settings.webMessage || "",
      appMode: Number(settings.appMode ?? 0),
      appMessage: settings.appMessage || "",
    };

    setFormData(data);
    setInitialData(data);
  }, [settings]);

  const hasChanges =
    JSON.stringify(formData) !==
    JSON.stringify(initialData);

  const handleToggle = (name) => {
    const currentValue = Number(formData[name]);

    // Maintenance -> Live
    if (currentValue === 1) {
      const modeName =
        name === "webMode"
          ? "Website"
          : "App";

      toast.warning(`Switch ${modeName} to Live mode?`, {
        description:
          `The ${modeName.toLowerCase()} will no longer be under maintenance.`,

        action: {
          label: "Switch to Live",
          onClick: () => {
            updateMode(name, 0);
          },
        },

        cancel: {
          label: "Cancel",
        },

        duration: 10000,
      });
      return;
    }

    // Live -> Maintenance
    setFormData((prev) => ({
      ...prev,
      [name]: 1,
    }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const updateMode = async (name, value) => {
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

      // Prepare updated values
      const updatedData = {
        ...formData,
        [name]: value,
      };

      const response = await fetch(
        GetbaseUrl_Url("site-settings/site-mode"),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            webMode: Number(updatedData.webMode),
            webMessage: updatedData.webMessage,

            appMode: Number(updatedData.appMode),
            appMessage: updatedData.appMessage,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update site mode."
        );
      }

      toast.success(
        `${name === "webMode" ? "Website" : "App"} switched to Live successfully.`
      );

      refreshSettings();
    } catch (error) {
      console.error(error);

      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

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
        GetbaseUrl_Url("site-settings/site-mode"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            webMode: Number(formData.webMode),
            webMessage: formData.webMessage,
            appMode: Number(formData.appMode),
            appMessage: formData.appMessage,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to update site mode."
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
      {/* Web Mode */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-2xl font-semibold text-slate-800">
              Website Mode
            </h3>
          </div>

          {/* Toggle */}
          <button
            type="button"
            onClick={() => handleToggle("webMode")}
            className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${Number(formData.webMode) === 1
              ? "bg-orange-500"
              : "bg-green-500"
              }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${Number(formData.webMode) === 1
                ? "translate-x-8"
                : "translate-x-1"
                }`}
            />
          </button>
        </div>

        {/* Current Status */}
        <div className="mt-3">
          <span
            className={`inline-flex rounded-full px-3 py-1 text-base font-semibold ${Number(formData.webMode) === 1
              ? "bg-orange-100 text-orange-700"
              : "bg-green-100 text-green-700"
              }`}
          >
            {Number(formData.webMode) === 1
              ? "Maintenance"
              : "Live"}
          </span>
        </div>

        {/* Web Message */}
        <div className="mt-5">
          <label className="mb-2 block text-sm font-medium">
            Website Maintenance Message
          </label>

          <RichTextEditor
            value={formData.webMessage}
            onChange={(value) =>
              setFormData((prev) => ({
                ...prev,
                webMessage: value,
              }))
            }
            placeholder="Enter website maintenance message..."
          />
        </div>
      </div>

      {/* Divider */}
      <div className="my-8 border-t border-slate-200" />

      {/* App Mode */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-2xl font-semibold text-slate-800">
              App Mode
            </h3>
          </div>

          {/* Toggle */}
          <button
            type="button"
            onClick={() => handleToggle("appMode")}
            className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${Number(formData.appMode) === 1
              ? "bg-orange-500"
              : "bg-green-500"
              }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${Number(formData.appMode) === 1
                ? "translate-x-8"
                : "translate-x-1"
                }`}
            />
          </button>
        </div>

        {/* Current Status */}
        <div className="mt-3">
          <span
            className={`inline-flex rounded-full px-3 py-1 text-base font-semibold ${Number(formData.appMode) === 1
              ? "bg-orange-100 text-orange-700"
              : "bg-green-100 text-green-700"
              }`}
          >
            {Number(formData.appMode) === 1
              ? "Maintenance"
              : "Live"}
          </span>
        </div>

        {/* App Message */}
        <div className="mt-5">
          <label className="mb-2 block text-sm font-medium">
            App Maintenance Message
          </label>

          <RichTextEditor
            value={formData.appMessage}
            onChange={(value) =>
              setFormData((prev) => ({
                ...prev,
                appMessage: value,
              }))
            }
            placeholder="Enter app maintenance message..."
          />
        </div>
      </div>

      {/* Save */}
      <div className="mt-8 flex justify-end border-t border-slate-200 pt-6">
        <button
          type="submit"
          disabled={!hasChanges || loading}
          className="rounded-lg bg-green-600 px-8 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Updating..." : "Update"}
        </button>
      </div>
    </form>
  );
}