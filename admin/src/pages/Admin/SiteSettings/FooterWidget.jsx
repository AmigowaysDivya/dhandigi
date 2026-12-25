import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import RichTextEditor from "../../../components/ui/RichTextEditor";

export default function FooterWidget({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    footerWidget1: "",
    footerWidget2: "",
    footerWidget3: "",
    footerWidget4: "",
    copyRightContent: "",
  });

  // Store original values
  const [initialData, setInitialData] = useState({
    footerWidget1: "",
    footerWidget2: "",
    footerWidget3: "",
    footerWidget4: "",
    copyRightContent: "",
  });

  // ----------------------------------------
  // Load existing settings
  // ----------------------------------------
  useEffect(() => {
    if (!settings) return;

    const data = {
      footerWidget1: settings.footerWidget1 || "",
      footerWidget2: settings.footerWidget2 || "",
      footerWidget3: settings.footerWidget3 || "",
      footerWidget4: settings.footerWidget4 || "",
      copyRightContent: settings.copyRightContent || "",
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
          "site-settings/footer-widget"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            footerWidget1:
              formData.footerWidget1,

            footerWidget2:
              formData.footerWidget2,

            footerWidget3:
              formData.footerWidget3,

            footerWidget4:
              formData.footerWidget4,

            copyRightContent:
              formData.copyRightContent,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update footer widget."
        );
      }

      toast.success(result.message);

      refreshSettings();
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to update footer widget."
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
          Footer Widget
        </h3>
      </div>

      {/* Footer Widgets */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">

        {/* Footer Widget 1 */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Footer Widget 1
          </label>

          <RichTextEditor
            value={formData.footerWidget1}
            onChange={(value) =>
              setFormData((prev) => ({
                ...prev,
                footerWidget1: value,
              }))
            }
            placeholder="Enter footer widget 1 content..."
          />
        </div>

        {/* Footer Widget 2 */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Footer Widget 2
          </label>

          <RichTextEditor
            value={formData.footerWidget2}
            onChange={(value) =>
              setFormData((prev) => ({
                ...prev,
                footerWidget2: value,
              }))
            }
            placeholder="Enter footer widget 2 content..."
          />
        </div>

        {/* Footer Widget 3 */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Footer Widget 3
          </label>

          <RichTextEditor
            value={formData.footerWidget3}
            onChange={(value) =>
              setFormData((prev) => ({
                ...prev,
                footerWidget3: value,
              }))
            }
            placeholder="Enter footer widget 3 content..."
          />
        </div>

        {/* Footer Widget 4 */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Footer Widget 4
          </label>

          <RichTextEditor
            value={formData.footerWidget4}
            onChange={(value) =>
              setFormData((prev) => ({
                ...prev,
                footerWidget4: value,
              }))
            }
            placeholder="Enter footer widget 4 content..."
          />
        </div>

      </div>

      {/* Copyright */}
      <div className="mt-6">
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Copyright Content
        </label>

        <input
          type="text"
          name="copyRightContent"
          value={formData.copyRightContent}
          onChange={handleChange}
          placeholder="Enter copyright content"
          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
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