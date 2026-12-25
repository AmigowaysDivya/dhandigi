import React from "react";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import ImageUpload from "../../../components/ui/ImageUpload";
import RichTextEditor from "../../../components/ui/RichTextEditor";
import PhoneInput from "react-phone-input-2";
import "react-phone-input-2/lib/style.css";
import { X } from "lucide-react";
export default function adminSettings({ settings, refreshSettings }) {
  console.log(settings);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    adminName: "",
    companyName: "",
    companyUrl: "",
    emailAddress: "",
    companyContactEmail: "",
    companyContactPhoneCode: "91",
    companyContactMobileNumber: "",
    companyWhatsappPhoneCode: "91",
    companyWhatsappNumber: "",
    companyLandlinePhoneCode: "91",
    companyLandlineNumber: "",
    companyGSTNumber: "",
    companyRegisterNumber: "",
    companyMailUsAddress: "",
    companyRegisteredOfficeAddress: "",
    mapLocation: "",
    websiteLogo: "",
    websiteMobileLogo: "",
    favicon: "",
    mobileSplashLogo: "",
    mobileAppLogo: "",
    mobileSplashType: "image",
    mobileAppSplashVideo: "",
    splashVideoDuration: "",
    appLoader: "", // ✅ ADD
    adminLogo: "",
  });
  const [preview, setPreview] = useState({
    websiteLogo: "",
    websiteMobileLogo: "",
    favicon: "",
    mobileSplashLogo: "",
    mobileAppLogo: "",
    mobileAppSplashVideo: "",
    appLoader: "", // ✅ ADD
    adminLogo: "",
  });
  const [removedImages, setRemovedImages] = useState({
    websiteLogo: false,
    websiteMobileLogo: false,
    favicon: false,
    mobileSplashLogo: false,
    mobileAppLogo: false,
    mobileAppSplashVideo: false,
    appLoader: false, // ✅ ADD
    adminLogo: false,
  });
  useEffect(() => {
    if (!settings) return;

    setFormData({
      adminName: settings.adminName || "",
      companyName: settings.companyName || "",
      companyUrl: settings.companyUrl || "",
      emailAddress: settings.emailAddress || "",
      companyContactEmail: settings.companyContactEmail || "",
      companyContactPhoneCode: settings.companyContactPhoneCode || "91",
      companyContactMobileNumber: settings.companyContactMobileNumber || "",
      companyWhatsappPhoneCode: settings.companyWhatsappPhoneCode || "91",
      companyWhatsappNumber: settings.companyWhatsappNumber || "",
      companyLandlinePhoneCode: settings.companyLandlinePhoneCode || "91",
      companyLandlineNumber: settings.companyLandlineNumber || "",
      companyGSTNumber: settings.companyGSTNumber || "",
      companyRegisterNumber: settings.companyRegisterNumber || "",
      companyMailUsAddress: settings.companyMailUsAddress || "",
      companyRegisteredOfficeAddress:
        settings.companyRegisteredOfficeAddress || "",
      mapLocation: settings.mapLocation || "",
       splashVideoDuration: settings.splashVideoDuration || "",
      websiteLogo: settings.websiteLogo || "",
      websiteMobileLogo: settings.websiteMobileLogo || "",
      favicon: settings.favicon || "",
      mobileSplashLogo: settings.mobileSplashLogo || "",
      mobileAppLogo: settings.mobileAppLogo || "",
      mobileSplashType: settings.mobileSplashType || "image",
      mobileAppSplashVideo: settings.mobileAppSplashVideo || "",
      appLoader: settings.appLoader || "", // ✅ ADD
      adminLogo: settings.adminLogo || "",
    });

    setPreview({
      websiteLogo: settings.websiteLogo || "",
      websiteMobileLogo: settings.websiteMobileLogo || "",
      favicon: settings.favicon || "",
      mobileSplashLogo: settings.mobileSplashLogo || "",
      mobileAppLogo: settings.mobileAppLogo || "",
      mobileAppSplashVideo: settings.mobileAppSplashVideo || "",
      appLoader: settings.appLoader || "", // ✅ ADD
      adminLogo: settings.adminLogo || "",
    });
  }, [settings]);

  const allowedTypes = {
  websiteLogo: ["image/jpeg", "image/png", "image/webp"],
  websiteMobileLogo: ["image/jpeg", "image/png", "image/webp"],
  favicon: ["image/jpeg", "image/png", "image/webp", "image/x-icon", "image/vnd.microsoft.icon"],
  mobileSplashLogo: ["image/jpeg", "image/png", "image/webp"],
  mobileAppLogo: ["image/jpeg", "image/png", "image/webp"],
  adminLogo: ["image/jpeg", "image/png", "image/webp"],
  // add appLoader / mobileAppSplashVideo to match your multer config
};

 const handleFileChange = (e) => {
  const { name, files } = e.target;
  if (!files || !files[0]) return;
  const file = files[0];

  const allowed = allowedTypes[name];
  if (allowed && !allowed.includes(file.type)) {
    toast.error(`${name}: only jpg, jpeg, png, webp allowed`);
    e.target.value = "";
    return;
  }


    setFormData((prev) => ({
      ...prev,
      [name]: file,
    }));

    setPreview((prev) => ({
      ...prev,
      [name]: URL.createObjectURL(file),
    }));

    // IMPORTANT:
    setRemovedImages((prev) => ({
      ...prev,
      [name]: false,
    }));
  };

  const handleRemove = (name) => {
    setFormData((prev) => ({
      ...prev,
      [name]: "",
    }));

    setPreview((prev) => ({
      ...prev,
      [name]: "",
    }));

    setRemovedImages((prev) => ({
      ...prev,
      [name]: true,
    }));

    const input = document.getElementById(name);

    if (input) {
      input.value = "";
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handlePhoneChange = (phoneCodeField, phoneNumberField) => (
    value,
    country,
  ) => {
    const dialCode = country?.dialCode || "91";
    const digits = String(value).replace(/\D/g, "");

    setFormData((prev) => ({
      ...prev,
      [phoneCodeField]: dialCode,
      [phoneNumberField]: digits.startsWith(dialCode)
        ? digits.slice(dialCode.length)
        : "",
    }));
  };

  const isValidUrl = (value) => {
    try {
      const url = new URL(value);

      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  };

  const isValidEmail = (value) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  };

  const isValidGST = (value) => {
    return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9][Z][0-9A-Z]$/.test(value);
  };

  const isValidMapLink = (value) => {
    try {
      const url = new URL(value);

      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return false;
      }

      const host = url.hostname.toLowerCase();

      return (
        host === "google.com" ||
        host === "www.google.com" ||
        host === "maps.google.com" ||
        host === "www.google.co.in" ||
        host === "maps.app.goo.gl" ||
        host.endsWith(".google.com")
      );
    } catch {
      return false;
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

    // Validation
    if (!formData.adminName.trim()) {
      toast.error("Admin Name is required");
      return;
    }

    if (!formData.companyName.trim()) {
      toast.error("Company Name is required");
      return;
    }

    if (formData.companyUrl.trim()) {
      if (!isValidUrl(formData.companyUrl.trim())) {
        toast.error("Please enter a valid Company URL");
        return;
      }
    }

    if (!formData.emailAddress.trim()) {
      toast.error("Email Address is required");
      return;
    }

    if (!isValidEmail(formData.emailAddress.trim())) {
      toast.error("Please enter a valid Email Address");
      return;
    }

    if (formData.companyGSTNumber.trim()) {
      const gstNumber = formData.companyGSTNumber.trim().toUpperCase();

      if (!isValidGST(gstNumber)) {
        toast.error(
          "GST Number must be in valid format (Example: 27ABCDE1234F1Z5)",
        );
        return;
      }
    }

    if (formData.mapLocation.trim()) {
      if (!isValidMapLink(formData.mapLocation.trim())) {
        toast.error("Please enter a valid Google Maps link");
        return;
      }
    }

    if (formData.companyContactEmail.trim()) {
      if (!isValidEmail(formData.companyContactEmail.trim())) {
        toast.error("Please enter a valid Company Contact Email");
        return;
      }
    }

    try {
      setLoading(true);
      const payload = new FormData();

      const imageFields = [
        "websiteLogo",
        "websiteMobileLogo",
        "favicon",
        "mobileSplashLogo",
        "mobileAppLogo",
        "adminLogo",
        "mobileAppSplashVideo", // ✅ ADD
        "appLoader", // ✅ ADD
      ];

    Object.entries(formData).forEach(([key, value]) => {
  if (imageFields.includes(key)) {
  if (key === "mobileSplashLogo" && formData.mobileSplashType !== "image") return;
  if (key === "mobileAppSplashVideo" && formData.mobileSplashType !== "video") return;
  if (value instanceof File) payload.append(key, value);
  return;
}
  payload.append(key, value ?? "");
});
      
      // Tell backend which existing images were removed
      Object.entries(removedImages).forEach(([key, removed]) => {
        if (removed) {
          payload.append(`remove_${key}`, "true");
        }
      });

      const response = await fetch(
        GetbaseUrl_Url("site-settings/admin-settings"),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: payload,
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to save.");
      }

      toast.success(result.message);

      refreshSettings();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <>
      <form onSubmit={handleSubmit}>
        <div className="mb-6">
          <h3 className="text-2xl font-semibold text-slate-800">
            Admin Settings
          </h3>
        </div>

        {/* Form Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-9">
          {/* Admin Name */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">
              Admin Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="adminName"
              placeholder="Enter Admin Name"
              value={formData.adminName}
              onChange={handleChange}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Company Name */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">
              Company Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="companyName"
              placeholder="Enter Company Name"
              value={formData.companyName}
              onChange={handleChange}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Company URL */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">Company URL</label>
            <input
              type="url"
              name="companyUrl"
              placeholder="https://example.com"
              value={formData.companyUrl}
              onChange={handleChange}
              pattern="https?://.+"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Email */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">
              Email Address <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              name="emailAddress"
              placeholder="Enter Email Address"
              value={formData.emailAddress}
              onChange={handleChange}
              className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Contact Email */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">Company Contact Email</label>
            <input
              type="email"
              name="companyContactEmail"
              placeholder="Enter Company Contact Email"
              value={formData.companyContactEmail}
              onChange={handleChange}
              className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Mobile */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">
              Company Contact Mobile Number
            </label>
            <PhoneInput
              country="in"
              value={`${formData.companyContactPhoneCode}${formData.companyContactMobileNumber}`}
              onChange={handlePhoneChange(
                "companyContactPhoneCode",
                "companyContactMobileNumber",
              )}
              enableSearch
              disableSearchIcon
              countryCodeEditable={false}
              autoFormat={false}
              enableLongNumbers={15}
              placeholder="Enter Contact Mobile Number"
              inputProps={{ name: "companyContactMobileNumber", autoComplete: "tel" }}
              containerClass="w-full"
              inputStyle={{
                width: "100%",
                height: "40px",
                borderRadius: "8px",
                borderColor: "#d1d5db",
                fontSize: "14px",
              }}
              buttonStyle={{
                height: "40px",
                borderColor: "#d1d5db",
                borderRadius: "8px 0 0 8px",
              }}
            />
          </div>

          {/* Whatsapp */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">
              Company WhatsApp Number
            </label>
            <PhoneInput
              country="in"
              value={`${formData.companyWhatsappPhoneCode}${formData.companyWhatsappNumber}`}
              onChange={handlePhoneChange(
                "companyWhatsappPhoneCode",
                "companyWhatsappNumber",
              )}
              enableSearch
              disableSearchIcon
              countryCodeEditable={false}
              autoFormat={false}
              enableLongNumbers={15}
              placeholder="Enter Company Whatsapp Number"
              inputProps={{ name: "companyWhatsappNumber", autoComplete: "tel" }}
              containerClass="w-full"
              inputStyle={{
                width: "100%",
                height: "40px",
                borderRadius: "8px",
                borderColor: "#d1d5db",
                fontSize: "14px",
              }}
              buttonStyle={{
                height: "40px",
                borderColor: "#d1d5db",
                borderRadius: "8px 0 0 8px",
              }}
            />
          </div>

          {/* Landline */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">
              Company Landline Number
            </label>
            <PhoneInput
              country="in"
              value={`${formData.companyLandlinePhoneCode}${formData.companyLandlineNumber}`}
              onChange={handlePhoneChange(
                "companyLandlinePhoneCode",
                "companyLandlineNumber",
              )}
              enableSearch
              disableSearchIcon
              countryCodeEditable={false}
              autoFormat={false}
              enableLongNumbers={15}
              placeholder="Enter Company Landline Number"
              inputProps={{ name: "companyLandlineNumber", autoComplete: "tel" }}
              containerClass="w-full"
              inputStyle={{
                width: "100%",
                height: "40px",
                borderRadius: "8px",
                borderColor: "#d1d5db",
                fontSize: "14px",
              }}
              buttonStyle={{
                height: "40px",
                borderColor: "#d1d5db",
                borderRadius: "8px 0 0 8px",
              }}
            />
          </div>

          {/* GST */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">Company GST Number</label>
            <input
              type="text"
              name="companyGSTNumber"
              placeholder="27ABCDE1234F1Z5"
              value={formData.companyGSTNumber}
              maxLength={15}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  companyGSTNumber: e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, 15),
                }))
              }
              className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Register */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">
              Company Register Number
            </label>
            <input
              type="text"
              name="companyRegisterNumber"
              placeholder="Enter Company Register Number"
              value={formData.companyRegisterNumber}
              onChange={handleChange}
              className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Map */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">Map Location</label>
            <input
              type="url"
              name="mapLocation"
              placeholder="Paste Google Maps link"
              value={formData.mapLocation}
              onChange={handleChange}
              className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Mail Address */}
        <div className="mt-6">
          <label className="mb-2 block text-sm font-medium">
            Company Mail Us Address
          </label>

          <RichTextEditor
            value={formData.companyMailUsAddress}
            onChange={(value) =>
              setFormData((prev) => ({
                ...prev,
                companyMailUsAddress: value,
              }))
            }
            placeholder="Enter Company Mail Us Address..."
          />
        </div>

        {/* Registered Office */}
        <div className="mt-5">
          <label className="mb-2 block text-sm font-medium">
            Company Registered Office Address
          </label>

          <textarea
            rows={4}
            name="companyRegisteredOfficeAddress"
            placeholder="Enter Company Register Office Address"
            value={formData.companyRegisteredOfficeAddress}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* Divider */}
        <div className="my-8 border-t border-slate-200"></div>

        {/* Uploads */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
          <ImageUpload
            label="Website Logo"
            name="websiteLogo"
            preview={preview.websiteLogo}
            onFileChange={handleFileChange}
            onRemove={handleRemove}
          />
          <ImageUpload
            label="Website Mobile Logo"
            name="websiteMobileLogo"
            preview={preview.websiteMobileLogo}
            onFileChange={handleFileChange}
            onRemove={handleRemove}
          />
          <ImageUpload
            label="Favicon"
            name="favicon"
            preview={preview.favicon}
            onFileChange={handleFileChange}
            onRemove={handleRemove}
          />
          <ImageUpload
            label="Mobile App Logo"
            name="mobileAppLogo"
            preview={preview.mobileAppLogo}
            onFileChange={handleFileChange}
            onRemove={handleRemove}
          />
          {/* ✅ ADD */}
          <ImageUpload
            label="App Loader"
            name="appLoader"
            preview={preview.appLoader}
            onFileChange={handleFileChange}
            onRemove={handleRemove}
          />

          <ImageUpload
            label="Admin Logo"
            name="adminLogo"
            preview={preview.adminLogo}
            onFileChange={handleFileChange}
            onRemove={handleRemove}
          />
        </div>

  
<div className="mt-6">
  <label className="mb-2 block text-sm font-medium">Mobile Splash Type</label>
  <div className="mb-4 flex gap-6">
    {["image", "video"].map((type) => (
      <label key={type} className="flex cursor-pointer items-center gap-2">
        <input
          type="radio"
          name="mobileSplashType"
          value={type}
          checked={formData.mobileSplashType === type}
          onChange={handleChange}
        />
        <span className="text-sm capitalize">{type}</span>
      </label>
    ))}
  </div>

  {formData.mobileSplashType === "image" ? (
    <div className="w-48">
      <ImageUpload
        label="Mobile Splash Logo"
        name="mobileSplashLogo"
        preview={preview.mobileSplashLogo}
        onFileChange={handleFileChange}
        onRemove={handleRemove}
      />
    </div>
  ) : (
    <div className="flex w-72 flex-col gap-3">
      <label className="text-sm font-medium">Mobile Splash Video</label>

      <input
        id="mobileAppSplashVideo"
        type="file"
        name="mobileAppSplashVideo"
        accept="video/mp4,video/webm,video/quicktime,image/gif"
        onChange={handleFileChange}
        className="text-sm text-slate-600"
      />

      {preview.mobileAppSplashVideo && (
        <div className="relative">
          {formData.mobileAppSplashVideo?.type === "image/gif" ||
          /\.gif($|\?)/i.test(preview.mobileAppSplashVideo) ? (
            <img
              src={preview.mobileAppSplashVideo}
              alt="Splash GIF"
              className="w-full rounded-lg border border-slate-200"
            />
          ) : (
            <video
              src={preview.mobileAppSplashVideo}
              className="w-full rounded-lg border border-slate-200"
              controls
            />
          )}
          <button
            type="button"
            onClick={() => handleRemove("mobileAppSplashVideo")}
            className="absolute right-2 top-2 rounded-full bg-red-500 p-1 text-white hover:bg-red-600"
            title="Remove splash video"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium">Splash Duration (seconds)</label>
        <input
          type="number"
          min="1"
          name="splashVideoDuration"
          value={formData.splashVideoDuration}
          onChange={handleChange}
          placeholder="e.g. 5"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>
    </div>
  )}
</div>

        {/* Save */}
        <div className="mt-8 flex justify-end border-t border-slate-200 pt-6">
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-green-600 px-8 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Updating..." : "Update"}
          </button>
        </div>
      </form>
    </>
  );
}
