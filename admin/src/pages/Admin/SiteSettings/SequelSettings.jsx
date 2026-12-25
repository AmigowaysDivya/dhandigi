import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

export default function SequelSettings({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    sequelApiKey: "",
    sequelEmail: "",
    sequelPassword: "",
    sequelPhoneNumber: "",
    sandbox: false,
  });

  const [initialData, setInitialData] = useState({
    sequelApiKey: "",
    sequelEmail: "",
    sequelPassword: "",
    sequelPhoneNumber: "",
    sandbox: false,
  });

  // ----------------------------------------
  // Load existing settings
  // ----------------------------------------
  useEffect(() => {
    if (!settings) return;

    const data = {
      sequelApiKey: settings.sequelApiKey || "",
      sequelEmail: settings.sequelEmail || "",
      sequelPassword: settings.sequelPassword || "",
      sequelPhoneNumber: settings.sequelPhoneNumber || "",
      sandbox: settings.sandbox === true,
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

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "site-settings/sequel-settings"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            sequelApiKey: formData.sequelApiKey,
            sequelEmail: formData.sequelEmail,
            sequelPassword: formData.sequelPassword,
            sequelPhoneNumber: formData.sequelPhoneNumber,
            sandbox: formData.sandbox,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update sequel settings."
        );
      }

      toast.success(
        result.message ||
        "Sequel settings updated successfully."
      );

      refreshSettings();
    } catch (error) {
      console.error(
        "Failed to update Sequel settings:",
        error
      );

      toast.error(
        error.message ||
        "Failed to update Sequel settings."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div>
        <h2 className="text-xl font-semibold text-slate-800">
          Sequel Settings
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Configure your website's sequel settings.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Sequel API Key
          </label>

          <input
            type="password"
            name="sequelApiKey"
            value={formData.sequelApiKey}
            onChange={handleChange}
            placeholder="Enter the sequel API key"
            autoComplete="new-password"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Sequel Email
          </label>

          <input
            type="email"
            name="sequelEmail"
            value={formData.sequelEmail}
            onChange={handleChange}
            placeholder="Enter the sequel Email"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Sequel Password
          </label>

          <input
            type="password"
            name="sequelPassword"
            value={formData.sequelPassword}
            onChange={handleChange}
            placeholder="Enter sequel password"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Sandbox
          </label>

          <label className="flex h-11 items-center gap-3">
            <input
              type="checkbox"
              role="switch"
              checked={formData.sandbox}
              onChange={(event) =>
                setFormData((prev) => ({
                  ...prev,
                  sandbox: event.target.checked,
                }))
              }
              className="peer sr-only"
              aria-label="Sandbox"
            />
            <span
              aria-hidden="true"
              className="relative h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-green-600 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-green-500 peer-focus-visible:ring-offset-2 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
            />
            <span className="text-sm font-medium text-slate-700">
              {formData.sandbox ? "Yes" : "No"}
            </span>
          </label>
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