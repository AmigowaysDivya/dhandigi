import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

const EMPTY_LINKS = {
  facebookLink: "",
  twitterLink: "",
  instagramLink: "",
  youtubeLink: "",
  pinterestLink: "",
  linkedinLink: "",
};

const EMPTY_INSTAGRAM = {
  accessToken: "",
  businessId: "",
};

const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

export default function SocialMediaSettings({ settings, refreshSettings }) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [showToken, setShowToken] = useState(false);

  // Social links
  const [formData, setFormData] = useState(EMPTY_LINKS);
  const [initialData, setInitialData] = useState(EMPTY_LINKS);

  // Instagram API settings (separate API)
  const [instagramData, setInstagramData] = useState(EMPTY_INSTAGRAM);
  const [initialInstagram, setInitialInstagram] = useState(EMPTY_INSTAGRAM);

  // ----------------------------------------
  // Load existing social links
  // ----------------------------------------
  useEffect(() => {
    if (!settings) return;

    const data = {
      facebookLink: settings.facebookLink || "",
      twitterLink: settings.twitterLink || "",
      instagramLink: settings.instagramLink || "",
      youtubeLink: settings.youtubeLink || "",
      pinterestLink: settings.pinterestLink || "",
      linkedinLink: settings.linkedinLink || "",
    };

    setFormData(data);
    setInitialData(data);
  }, [settings]);

  // ----------------------------------------
  // Load existing Instagram settings
  // ----------------------------------------
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    const loadInstagramSettings = async () => {
      try {
        const response = await fetch(
          GetbaseUrl_Url("site-settings/instagram-settings"),
          {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Failed to load Instagram settings."
          );
        }

        const data = {
          accessToken: result.data?.accessToken || "",
          businessId: result.data?.businessId || "",
        };

        setInstagramData(data);
        setInitialInstagram(data);
      } catch (error) {
        console.error("Failed to load Instagram settings:", error);
        toast.error(error.message || "Failed to load Instagram settings.");
      }
    };

    loadInstagramSettings();
  }, []);

  // ----------------------------------------
  // Handle input changes
  // ----------------------------------------
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleInstagramChange = (e) => {
    const { name, value } = e.target;
    setInstagramData((prev) => ({ ...prev, [name]: value }));
  };

  // ----------------------------------------
  // Check whether anything changed
  // ----------------------------------------
  const linksChanged =
    JSON.stringify(formData) !== JSON.stringify(initialData);

  const instagramChanged =
    JSON.stringify(instagramData) !== JSON.stringify(initialInstagram);

  const hasChanges = linksChanged || instagramChanged;

  // ----------------------------------------
  // Save social links
  // ----------------------------------------
  const saveLinks = async (token) => {
    const response = await fetch(
      GetbaseUrl_Url("site-settings/social-media-settings"),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          facebookLink: formData.facebookLink,
          twitterLink: formData.twitterLink,
          instagramLink: formData.instagramLink,
          youtubeLink: formData.youtubeLink,
          pinterestLink: formData.pinterestLink,
          linkedinLink: formData.linkedinLink,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Failed to update social media settings."
      );
    }

    setInitialData(formData);
    refreshSettings();

    return result.message || "Social media settings updated successfully.";
  };

  // ----------------------------------------
  // Save Instagram settings
  // ----------------------------------------
  const saveInstagram = async (token) => {
    const accessToken = instagramData.accessToken.trim();
    const businessId = instagramData.businessId.trim();

    // Matches backend validation
    if (!accessToken || !businessId) {
      throw new Error("Access token and business ID are required.");
    }

    if (!/^\d+$/.test(businessId)) {
      throw new Error("Instagram Business ID must contain only numbers.");
    }

    const response = await fetch(
      GetbaseUrl_Url("site-settings/instagram-settings"),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ accessToken, businessId }),
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Failed to save Instagram settings.");
    }

    const saved = { accessToken, businessId };
    setInstagramData(saved);
    setInitialInstagram(saved);

    return result.message || "Instagram settings saved successfully.";
  };

  // ----------------------------------------
  // Submit
  // ----------------------------------------
  const handleSubmit = async (e) => {
    e.preventDefault();

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    if (!hasChanges) return;

    setLoading(true);

    // Each API is saved independently so one failure doesn't block the other
    if (linksChanged) {
      try {
        const message = await saveLinks(token);
        toast.success(message);
      } catch (error) {
        console.error("Failed to update social media settings:", error);
        toast.error(error.message || "Failed to update social media settings.");
      }
    }

    if (instagramChanged) {
      try {
        const message = await saveInstagram(token);
        toast.success(message);
      } catch (error) {
        console.error("Failed to save Instagram settings:", error);
        toast.error(error.message || "Failed to save Instagram settings.");
      }
    }

    setLoading(false);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div>
        <h2 className="text-xl font-semibold text-slate-800">
          Social Media Settings
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Configure your website's social media links.
        </p>
      </div>

      {/* Social Media Fields */}
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        {/* Facebook */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Facebook Link
          </label>
          <input
            type="url"
            name="facebookLink"
            value={formData.facebookLink}
            onChange={handleChange}
            placeholder="https://facebook.com/..."
            className={inputClass}
          />
        </div>

        {/* Twitter */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Twitter Link
          </label>
          <input
            type="url"
            name="twitterLink"
            value={formData.twitterLink}
            onChange={handleChange}
            placeholder="https://twitter.com/..."
            className={inputClass}
          />
        </div>

        {/* Instagram */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Instagram Link
          </label>
          <input
            type="url"
            name="instagramLink"
            value={formData.instagramLink}
            onChange={handleChange}
            placeholder="https://instagram.com/..."
            className={inputClass}
          />
        </div>

        {/* YouTube */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            YouTube Link
          </label>
          <input
            type="url"
            name="youtubeLink"
            value={formData.youtubeLink}
            onChange={handleChange}
            placeholder="https://youtube.com/..."
            className={inputClass}
          />
        </div>

        {/* Pinterest */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Pinterest Link
          </label>
          <input
            type="url"
            name="pinterestLink"
            value={formData.pinterestLink}
            onChange={handleChange}
            placeholder="https://pinterest.com/..."
            className={inputClass}
          />
        </div>

        {/* LinkedIn */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            LinkedIn Link
          </label>
          <input
            type="url"
            name="linkedinLink"
            value={formData.linkedinLink}
            onChange={handleChange}
            placeholder="https://linkedin.com/..."
            className={inputClass}
          />
        </div>

        {/* Instagram Access Token */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Instagram Access Token
          </label>
          <div className="relative">
            <input
              type={"password"}
              name="accessToken"
              value={instagramData.accessToken}
              onChange={handleInstagramChange}
              placeholder="Instagram Access Token..."
              autoComplete="off"
              className={`${inputClass} pr-16`}
            />
            {/* <button
              type="button"
              onClick={() => setShowToken((prev) => !prev)}
              className="absolute inset-y-0 right-3 text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              {showToken ? "Hide" : "Show"}
            </button> */}
          </div>
        </div>

        {/* Instagram Business ID */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Instagram Business ID
          </label>
          <input
            type="text"
            inputMode="numeric"
            name="businessId"
            value={instagramData.businessId}
            onChange={handleInstagramChange}
            placeholder="Instagram Business ID..."
            autoComplete="off"
            className={inputClass}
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