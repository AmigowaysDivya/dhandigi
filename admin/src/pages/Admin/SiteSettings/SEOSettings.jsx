import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import RichTextEditor from "../../../components/ui/RichTextEditor";

export default function SEOSettings({ settings, refreshSettings }) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    metaTitle: "",
    metaKeyword: "",
    metaDescription: "",
    googleAnalyticsCode: "",
    googleMetaVerificationCode: "",
    tawk: "",
    facebookPixel: "",
    pinterest: "",
    facebookDomain: "",
    yandex: "",
    bing: "",
    norton: "",
  });

  const [initialData, setInitialData] = useState({
    metaTitle: "",
    metaKeyword: "",
    metaDescription: "",
    googleAnalyticsCode: "",
    googleMetaVerificationCode: "",
  });

  // ----------------------------------------
  // Load existing settings
  // ----------------------------------------
  useEffect(() => {
    if (!settings) return;

    const data = {
      metaTitle: settings.metaTitle || "",
      metaKeyword: settings.metaKeyword || "",
      metaDescription: settings.metaDescription || "",
      googleAnalyticsCode: settings.googleAnalyticsCode || "",
      googleMetaVerificationCode: settings.googleMetaVerificationCode || "",
      tawk: settings.tawk || "",
      facebookPixel: settings.facebookPixel || "",
      pinterest: settings.pinterest || "",
      facebookDomain: settings.facebookDomain || "",
      yandex: settings.yandex || "",
      bing: settings.bing || "",
      norton: settings.norton || "",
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
  const hasChanges = JSON.stringify(formData) !== JSON.stringify(initialData);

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

    if (!hasChanges) {
      return;
    }

    if (!formData?.metaTitle) {
      toast("Meta title is required");
      return;
    }

    if (!formData?.metaKeyword) {
      toast("Meta Keyword is required");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(GetbaseUrl_Url("site-settings/seo"), {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          metaTitle: formData.metaTitle,
          metaKeyword: formData.metaKeyword,
          metaDescription: formData.metaDescription,
          googleAnalyticsCode: formData.googleAnalyticsCode,
          googleMetaVerificationCode: formData.googleMetaVerificationCode,
          tawk: formData.tawk,
          facebookPixel: formData.facebookPixel,
          facebookDomain: formData.facebookDomain,
          pinterest: formData.pinterest,
          yandex: formData.yandex,
          bing: formData.bing,
          norton: formData.norton,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to update SEO settings.");
      }

      toast.success(result.message);

      refreshSettings();
    } catch (error) {
      console.error(error);

      toast.error(error.message || "Failed to update SEO settings.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (
          e.key === "Enter" &&
          e.target.tagName !== "TEXTAREA" &&
          !e.target.closest(".ck-editor")
        ) {
          e.preventDefault();
        }
      }}
    >
      {/* Header */}
      <div className="mb-6">
        <h3 className="text-2xl font-semibold text-slate-800">
          Search Engine Information
        </h3>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Meta Title */}
        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Meta Title
          </label>

          <input
            type="text"
            name="metaTitle"
            value={formData.metaTitle}
            onChange={handleChange}
            placeholder="Enter meta title"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* Meta Keyword */}
        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Meta Keywords
          </label>

          <input
            type="text"
            name="metaKeyword"
            value={formData.metaKeyword}
            onChange={handleChange}
            placeholder="Enter meta keywords"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />

          <p className="mt-1.5 text-xs text-slate-400">
            Separate multiple keywords with commas.
          </p>
        </div>

        {/* Meta Description */}
        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Meta Description
          </label>

          <RichTextEditor
            value={formData.metaDescription}
            onChange={(value) =>
              setFormData((prev) => ({
                ...prev,
                metaDescription: value,
              }))
            }
            placeholder="Enter meta description..."
          />

          {/* <textarea
            rows={4}
            name="metaDescription"
            value={formData.metaDescription}
            onChange={handleChange}
            placeholder="Enter meta description"
            className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          /> */}
        </div>
      </div>

      <div className="my-8 border-t border-slate-200" />

      <div className="mb-6">
        <h3 className="text-2xl font-semibold text-slate-800">
          Google Webmaster Info
        </h3>
      </div>

      {/* Google Analytics Code */}
      <div className="mb-6">
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Google Analytics Code
        </label>

        <textarea
          rows={5}
          name="googleAnalyticsCode"
          value={formData.googleAnalyticsCode}
          onChange={handleChange}
          placeholder="Enter Google Analytics code"
          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />

        <p className="mt-2 text-sm text-slate-600">For Examples:</p>

        <pre className="mt-1 overflow-x-auto rounded-md border border-slate-300 bg-slate-50 p-1 text-sm leading-6 text-slate-700">
          <code>
            {`  <script type="text/javascript">
     var _gaq = _gaq || [];
      _gaq.push(['_setAccount', 'UA-XXXXX-Y']);
      _gaq.push(['_trackPageview']);

      (function() {
        var ga = document.createElement('script');
        ga.type = 'text/javascript';
        ga.async = true;

        ga.src = (https == document.location.protocol
        ? 'https://ssl'
        : 'http://www') + '.google-analytics.com/ga.js';

        var s = document.getElementsByTagName('script')[0];
        s.parentNode.insertBefore(ga, s);
        })();
  </script>`}
          </code>
        </pre>

        <p className="mt-1.5 text-xs text-slate-400">
          Paste your Google Analytics tracking code here.
        </p>
      </div>

      {/* Google Meta Verification Code */}
      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Google Meta Verification Code
        </label>

        <textarea
          rows={4}
          name="googleMetaVerificationCode"
          value={formData.googleMetaVerificationCode}
          onChange={handleChange}
          placeholder="Enter Google meta verification code"
          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />

        <p className="mt-1.5 text-xs text-slate-400">
          Google Webmaster Verification using Meta tag.
        </p>
        <p>
          For more reference:{" "}
          <a
            href="https://support.google.com/webmasters/answer/9008080"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:underline"
          >
            https://support.google.com/webmasters/answer/35638#3
          </a>
        </p>
        <br />
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Tawk
        </label>

        <textarea
          rows={4}
          name="tawk"
          value={formData.tawk}
          onChange={handleChange}
          placeholder="Enter Tawk Code"
          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Facebook Pixel
        </label>

        <textarea
          rows={4}
          name="facebookPixel"
          value={formData.facebookPixel}
          onChange={handleChange}
          placeholder="Enter Facebook Pixel code"
          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Pinterest
        </label>

        <textarea
          rows={4}
          name="pinterest"
          value={formData.pinterest}
          onChange={handleChange}
          placeholder="Enter Pinterest code"
          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Facebook Domain
        </label>

        <textarea
          rows={4}
          name="facebookDomain"
          value={formData.facebookDomain}
          onChange={handleChange}
          placeholder="Enter Facebook Domain code"
          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Yandex
        </label>

        <textarea
          rows={4}
          name="yandex"
          value={formData.yandex}
          onChange={handleChange}
          placeholder="Enter Yandex code"
          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Bing
        </label>

        <textarea
          rows={4}
          name="bing"
          value={formData.bing}
          onChange={handleChange}
          placeholder="Enter Bing code"
          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Norton
        </label>

        <textarea
          rows={4}
          name="norton"
          value={formData.norton}
          onChange={handleChange}
          placeholder="Enter Norton code"
          className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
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
    </form>
  );
}
