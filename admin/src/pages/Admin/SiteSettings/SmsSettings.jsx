import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

export default function SmsSettings({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    smsSenderId: "",
    smsSenderUserName: "",
    smsSenderPassword: "",
    dltEntityId: "",
    dltTemplateId: "",
    apiUrl: "",
    apiKey: ""
  });

  const [initialData, setInitialData] = useState({
    smsSenderId: "",
    smsSenderUserName: "",
    smsSenderPassword: "",
    dltEntityId: "",
    dltTemplateId: "",
    apiUrl: "",
    apiKey: ""
  });

  // ----------------------------------------
  // Load existing settings
  // ----------------------------------------
  useEffect(() => {
    if (!settings) return;

    const data = {
      smsSenderId: settings.smsSenderId || "",
      smsSenderUserName: settings.smsSenderUserName || "",
      smsSenderPassword: settings.smsSenderPassword || "",
      dltEntityId: settings.dltEntityId || "",
      dltTemplateId: settings.dltTemplateId || "",
      apiUrl: settings.apiUrl || "",
      apiKey: settings.apiKey || ""
    };

    setFormData(data);
    setInitialData(data);
  }, [settings]);

  // ----------------------------------------
  // Handle input change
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
    JSON.stringify(formData) !== JSON.stringify(initialData);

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

    if (!formData.smsSenderId) {
      toast("SMS Sender ID is required")
      return
    }

    if (!formData.smsSenderUserName) {
      toast("SMS Sender Username is required")
      return
    }

    if (!formData.smsSenderPassword) {
      toast("SMS Sender Password is required")
      return
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/sms-settings"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            smsSenderId: formData.smsSenderId.trim(),
            smsSenderUserName: formData.smsSenderUserName.trim(),
            smsSenderPassword: formData.smsSenderPassword.trim(),
            dltEntityId: formData.dltEntityId.trim(),
            dltTemplateId: formData.dltTemplateId.trim(),
            apiUrl: formData.apiUrl.trim(),
            apiKey: formData.apiKey.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update SMS settings."
        );
      }

      toast.success(
        result.message ||
        "SMS settings updated successfully."
      );

      refreshSettings();
    } catch (error) {
      console.error(
        "Failed to update SMS settings:",
        error
      );

      toast.error(
        error.message ||
        "Failed to update SMS settings."
      );
    } finally {
      setLoading(false);
    }
  };

  console.log("FormData: ", formData);

  return (
    <form onSubmit={handleSubmit}>
      <div>
        <h2 className="text-xl font-semibold text-slate-800">
          SMS Settings
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Configure your website's SMS settings.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            SMS Sender ID
          </label>

          <input
            type="text"
            name="smsSenderId"
            value={formData.smsSenderId}
            onChange={handleChange}
            placeholder="Enter the SMS Sender ID"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            SMS Sender Username
          </label>

          <input
            type="text"
            name="smsSenderUserName"
            value={formData.smsSenderUserName}
            onChange={handleChange}
            placeholder="Enter SMS Sender Username"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            SMS Sender Password
          </label>

          <input
            type="password"
            name="smsSenderPassword"
            value={formData.smsSenderPassword}
            onChange={handleChange}
            placeholder="Enter SMS Sender password"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            DLT Entity ID
          </label>

          <input
            type="text"
            name="dltEntityId"
            value={formData.dltEntityId}
            onChange={handleChange}
            placeholder="Enter DLT Entity ID"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            DLT Template ID
          </label>

          <input
            type="text"
            name="dltTemplateId"
            value={formData.dltTemplateId}
            onChange={handleChange}
            placeholder="Enter DLT Template ID"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            API URL
          </label>

          <input
            type="url"
            name="apiUrl"
            value={formData.apiUrl}
            onChange={handleChange}
            placeholder="Enter API URL"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            API Key
          </label>

          <input
            type="text"
            name="apiKey"
            value={formData.apiKey}
            onChange={handleChange}
            placeholder="Enter API Key"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>
      </div>

      {/* Divider */}
      <div className="my-8 border-t border-slate-200" />

      {/* Update Button */}
      <div className="flex justify-end pt-2">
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