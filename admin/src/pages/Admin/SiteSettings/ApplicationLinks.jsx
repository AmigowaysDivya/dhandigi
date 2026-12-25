import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

export default function ApplicationLinks({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    androidAppUrl: "",
    iosAppUrl: "",
  });

  const [initialData, setInitialData] = useState({
    androidAppUrl: "",
    iosAppUrl: "",
  });

  // ----------------------------------------
  // Load existing settings
  // ----------------------------------------
  useEffect(() => {
    if (!settings) return;

    const data = {
      androidAppUrl: settings.androidAppUrl || "",
      iosAppUrl: settings.iosAppUrl || "",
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
          "site-settings/application-link"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            androidAppUrl:
              formData.androidAppUrl,

            iosAppUrl:
              formData.iosAppUrl,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update application links."
        );
      }

      toast.success(result.message);

      refreshSettings();
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to update application links."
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
            Application Links
          </h3>
        </div>

        {/* Application Links */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">

          {/* Android */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Android App URL
            </label>

            <input
              type="url"
              name="androidAppUrl"
              value={formData.androidAppUrl}
              onChange={handleChange}
              placeholder="Enter Android app URL"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            <p className="mt-1.5 text-xs text-slate-400">
              Example: https://play.google.com/store/apps/...
            </p>
          </div>

          {/* iOS */}
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              iOS App URL
            </label>

            <input
              type="url"
              name="iosAppUrl"
              value={formData.iosAppUrl}
              onChange={handleChange}
              placeholder="Enter iOS app URL"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            <p className="mt-1.5 text-xs text-slate-400">
              Example: https://apps.apple.com/...
            </p>
          </div>

        </div>

        {/* Update Button */}
        <div className="mt-8 flex justify-end border-t border-slate-200 pt-6">
          <button
            type="submit"
            disabled={!hasChanges || loading}
            className="rounded-lg bg-green-600 px-8 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? "Updating..."
              : "Update"}
          </button>
        </div>
    </form>
  );
}