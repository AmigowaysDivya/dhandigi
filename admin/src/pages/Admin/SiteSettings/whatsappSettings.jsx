import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

export default function WhatsappSettings({
  settings,
  refreshSettings,
}) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    fbAccessToken: "",
    whatsappPhonenumberId: "",
    whatsappBusinessAccountId: "",
    whatsappAppId: "",
    appSecret: "",
    businessPortfolioId: "",
       whatsappLink: "",
  });

  const [initialData, setInitialData] = useState({
    fbAccessToken: "",
    whatsappPhonenumberId: "",
    whatsappBusinessAccountId: "",
    whatsappAppId: "",
    appSecret: "",
    businessPortfolioId: "",
    whatsappLink: "",
  });

  // ========================================
  // LOAD SETTINGS
  // ========================================

  useEffect(() => {
    if (!settings) return;

    const data = {
      fbAccessToken:
        settings.fbAccessToken || "",

      whatsappPhonenumberId:
        settings.whatsappPhonenumberId || "",

      whatsappBusinessAccountId:
        settings.whatsappBusinessAccountId || "",

      whatsappAppId:
        settings.whatsappAppId || "",

      appSecret:
        settings.appSecret || "",

      businessPortfolioId:
        settings.businessPortfolioId || "",
            whatsappLink: settings.whatsappLink || "", 
    };

    setFormData(data);
    setInitialData(data);
  }, [settings]);

  // ========================================
  // HANDLE INPUT
  // ========================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ========================================
  // CHECK CHANGES
  // ========================================

  const hasChanges =
    JSON.stringify(formData) !==
    JSON.stringify(initialData);

  // ========================================
  // SUBMIT
  // ========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    const token =
      localStorage.getItem("token");

    // ----------------------------------------
    // Authentication
    // ----------------------------------------

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    // ----------------------------------------
    // Validation
    // ----------------------------------------

    if (!formData.fbAccessToken.trim()) {
      toast.error(
        "Facebook Access Token is required."
      );

      return;
    }

    if (
      !formData.whatsappPhonenumberId.trim()
    ) {
      toast.error(
        "WhatsApp Phone Number ID is required."
      );

      return;
    }

    if (
      !formData.whatsappBusinessAccountId.trim()
    ) {
      toast.error(
        "WhatsApp Business Account ID is required."
      );

      return;
    }

    if (!formData.whatsappAppId.trim()) {
      toast.error(
        "WhatsApp App ID is required."
      );

      return;
    }

    if (!formData.appSecret.trim()) {
      toast.error(
        "App Secret is required."
      );

      return;
    }

    if (!formData.businessPortfolioId.trim()) {
      toast.error(
        "Business Portfolio Id is required."
      );

      return;
    }

    // ----------------------------------------
    // No changes
    // ----------------------------------------

    if (!hasChanges) {
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        GetbaseUrl_Url(
          "whatsapp-settings"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            fbAccessToken:
              formData.fbAccessToken.trim(),

            whatsappPhonenumberId:
              formData.whatsappPhonenumberId.trim(),

            whatsappBusinessAccountId:
              formData.whatsappBusinessAccountId.trim(),

            whatsappAppId:
              formData.whatsappAppId.trim(),

            appSecret:
              formData.appSecret.trim(),

            businessPortfolioId:
              formData.businessPortfolioId.trim(),
            
             whatsappLink: formData.whatsappLink.trim(),
          }),
        }
      );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to update WhatsApp settings."
        );
      }

      toast.success(
        result.message ||
        "WhatsApp settings updated successfully."
      );

      // Refresh parent settings
      refreshSettings();
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
        "Failed to update WhatsApp settings."
      );
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // UI
  // ========================================

  return (
    <form onSubmit={handleSubmit}>

      {/* =====================================
          HEADER
      ====================================== */}

      <div className="mb-6">
        <h2 className="text-xl font-semibold text-slate-800">
          WhatsApp Settings
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Configure your WhatsApp Business API
          settings.
        </p>
      </div>

      {/* =====================================
          SETTINGS CARD
      ====================================== */}

      <div className="rounded-xl border border-slate-200 bg-white">

        {/* =================================
            FACEBOOK ACCESS TOKEN
        ================================== */}

        <div className="border-b border-slate-100 px-6 py-5">

          <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

            {/* Label */}

            <div>
              <label className="text-sm font-medium text-slate-700">
                Access Token
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>

              <p className="mt-1 text-xs text-slate-400">
                Enter your access token.
              </p>
            </div>

            {/* Input */}

            <div className="md:col-span-2">
              <input
                type="text"
                name="fbAccessToken"
                value={
                  formData.fbAccessToken
                }
                onChange={handleChange}
                placeholder="Enter access token"
                autoComplete="off"
                className="
                  w-full
                  rounded-lg
                  border
                  border-slate-300
                  px-3
                  py-2.5
                  font-mono
                  text-sm
                  outline-none
                  transition
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              />
            </div>

          </div>

        </div>

        {/* =================================
            PHONE NUMBER ID
        ================================== */}

        <div className="border-b border-slate-100 px-6 py-5">

          <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

            {/* Label */}

            <div>
              <label className="text-sm font-medium text-slate-700">
                WhatsApp Phone Number ID
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>

              <p className="mt-1 text-xs text-slate-400">
                Enter your WhatsApp phone number ID.
              </p>
            </div>

            {/* Input */}

            <div className="md:col-span-2">
              <input
                type="text"
                name="whatsappPhonenumberId"
                value={
                  formData.whatsappPhonenumberId
                }
                onChange={handleChange}
                placeholder="Enter WhatsApp Phone Number ID"
                className="
                  w-full
                  rounded-lg
                  border
                  border-slate-300
                  px-3
                  py-2.5
                  text-sm
                  outline-none
                  transition
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              />
            </div>

          </div>

        </div>

        {/* =================================
            BUSINESS ACCOUNT ID
        ================================== */}

        <div className="border-b border-slate-100 px-6 py-5">

          <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

            {/* Label */}

            <div>
              <label className="text-sm font-medium text-slate-700">
                WhatsApp Business Account ID
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>

              <p className="mt-1 text-xs text-slate-400">
                Enter your WhatsApp Business Account ID.
              </p>
            </div>

            {/* Input */}

            <div className="md:col-span-2">
              <input
                type="text"
                name="whatsappBusinessAccountId"
                value={
                  formData.whatsappBusinessAccountId
                }
                onChange={handleChange}
                placeholder="Enter WhatsApp Business Account ID"
                className="
                  w-full
                  rounded-lg
                  border
                  border-slate-300
                  px-3
                  py-2.5
                  text-sm
                  outline-none
                  transition
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              />
            </div>

          </div>

        </div>

        {/* =================================
            APP ID
        ================================== */}

        <div className="border-b border-slate-100 px-6 py-5">

          <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

            {/* Label */}

            <div>
              <label className="text-sm font-medium text-slate-700">
                WhatsApp App ID
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>

              <p className="mt-1 text-xs text-slate-400">
                Enter your Meta application ID.
              </p>
            </div>

            {/* Input */}

            <div className="md:col-span-2">
              <input
                type="text"
                name="whatsappAppId"
                value={
                  formData.whatsappAppId
                }
                onChange={handleChange}
                placeholder="Enter WhatsApp App ID"
                className="
                  w-full
                  rounded-lg
                  border
                  border-slate-300
                  px-3
                  py-2.5
                  text-sm
                  outline-none
                  transition
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              />
            </div>
          </div>
        </div>

        <div className="border-b border-slate-100 px-6 py-5">

          <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

            {/* Label */}

            <div>
              <label className="text-sm font-medium text-slate-700">
                App Secret
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>

              <p className="mt-1 text-xs text-slate-400">
                Enter your App Secret.
              </p>
            </div>

            {/* Input */}

            <div className="md:col-span-2">
              <input
                type="text"
                name="appSecret"
                value={
                  formData.appSecret
                }
                onChange={handleChange}
                placeholder="Enter App Secret"
                className="
                  w-full
                  rounded-lg
                  border
                  border-slate-300
                  px-3
                  py-2.5
                  text-sm
                  outline-none
                  transition
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              />
            </div>
          </div>
        </div>

        <div className="px-6 py-5">

          <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">

            {/* Label */}

            <div>
              <label className="text-sm font-medium text-slate-700">
                Business Portfolio ID
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>

              <p className="mt-1 text-xs text-slate-400">
                Enter your Business Portfolio ID.
              </p>
            </div>

            {/* Input */}

            <div className="md:col-span-2">
              <input
                type="text"
                name="businessPortfolioId"
                value={
                  formData.businessPortfolioId
                }
                onChange={handleChange}
                placeholder="Enter Business Portfolio ID"
                className="
                  w-full
                  rounded-lg
                  border
                  border-slate-300
                  px-3
                  py-2.5
                  text-sm
                  outline-none
                  transition
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 px-6 py-5">
          <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">
            <div>
              <label className="text-sm font-medium text-slate-700">
                WhatsApp Link / Chat URL
              </label>
              <p className="mt-1 text-xs text-slate-400">
                e.g. https://wa.me/919876543210
              </p>
            </div>
            <div className="md:col-span-2">
              <input
                type="text"
                name="whatsappLink"
                value={formData.whatsappLink}
                onChange={handleChange}
                placeholder="https://wa.me/..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>
        </div>
      </div>

      {/* =====================================
          UPDATE BUTTON
      ====================================== */}

      <div className="mt-8 flex justify-end border-t border-slate-200 pt-6">

        <button
          type="submit"
          disabled={
            !hasChanges || loading
          }
          className="
            rounded-lg
            bg-green-600
            px-8
            py-2.5
            text-sm
            font-medium
            text-white
            transition
            hover:bg-green-700
            disabled:cursor-not-allowed
            disabled:opacity-50
          "
        >
          {loading
            ? "Updating..."
            : "Update"}
        </button>

      </div>

    </form>
  );
}