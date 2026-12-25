import { useEffect, useState } from "react";
import { X, ImagePlus, Upload, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

const FaqContactUsModal = ({ open, onClose, isEdit, data, onSuccess }) => {
  const [form, setForm] = useState({
    navigationId: "",
    title: "",
    subTitle: "",
    value: "",
    description: "",
  });

  const [navigations, setNavigations] = useState([]);
  const [navLoading, setNavLoading] = useState(false);

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;

    setForm({
      navigationId: data?.navigationId ? String(data.navigationId) : "",
      title: data?.title || "",
      subTitle: data?.subTitle || "",
      value: data?.value || "",
      description: data?.description || "",
    });

    setImageFile(null);
    setImagePreview(data?.image || "");
    setRemoveImage(false);
  }, [open, data]);

  // Fetch navigation list for the dropdown
  useEffect(() => {
    if (!open) return;

    const token = localStorage.getItem("token");
    if (!token) return;

    let cancelled = false;

    const fetchNavigations = async () => {
      setNavLoading(true);

      try {
        const response = await fetch(GetbaseUrl_Url("list-navigation"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            page: 1,
            limit: 100,
          }),
        });

        if (response.status === 401) {
          localStorage.clear();
          window.location.href = "/login";
          return;
        }

        const result = await response.json();

        if (!response.ok || !result.success) {
          if (!cancelled) {
            toast.error(result.message || "Failed to load navigation list");
          }
          return;
        }

        if (!cancelled) {
          setNavigations(Array.isArray(result.data) ? result.data : []);
        }
      } catch (error) {
        console.error("Fetch navigation error:", error);
        if (!cancelled) toast.error("Failed to load navigation list");
      } finally {
        if (!cancelled) setNavLoading(false);
      }
    };

    fetchNavigations();

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!imageFile) return;

    const objectUrl = URL.createObjectURL(imageFile);
    setImagePreview(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  if (!open) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      e.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image size must not exceed 10 MB");
      e.target.value = "";
      return;
    }

    setImageFile(file);
    setRemoveImage(false);
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview("");
    setRemoveImage(true);

    const input = document.getElementById("contactUsImage");
    if (input) input.value = "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.navigationId) {
      toast.error("Please select a navigation");
      return;
    }

    if (!form.title.trim()) {
      toast.error("Please enter the title");
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      window.location.href = "/login";
      return;
    }

    const formData = new FormData();

    if (isEdit && data?.id) {
      formData.append("id", String(data.id));
    }

    formData.append("navigationId", form.navigationId);
    formData.append("title", form.title.trim());
    formData.append("subTitle", form.subTitle.trim());
    formData.append("value", form.value.trim());
    formData.append("description", form.description.trim());

    if (imageFile) {
      formData.append("image", imageFile);
    }

    if (removeImage) {
      formData.append("removeImage", "true");
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("faq-contact-us/save"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();
        window.location.href = "/login";
        return;
      }

      if (!response.ok || !result.success) {
        toast.error(result.message || "Failed to save Contact Us");
        return;
      }

      toast.success(
        result.message ||
          (isEdit
            ? "Contact Us updated successfully"
            : "Contact Us created successfully"),
      );

      onSuccess?.();
    } catch (error) {
      console.error("Save Contact Us error:", error);
      toast.error("Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
            {isEdit ? "Edit FAQ Contact" : "Add FAQ Contact"}
          </h2>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-md p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800"
          >
            <X size={20} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-5 overflow-y-auto px-6 py-5">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Title <span className="text-red-500">*</span>
              </label>

              <input
                name="title"
                value={form.title}
                onChange={handleChange}
                maxLength={255}
                required
                placeholder="Enter title"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Subtitle
              </label>

              <input
                name="subTitle"
                value={form.subTitle}
                onChange={handleChange}
                maxLength={255}
                placeholder="Enter subtitle"
                className={inputClass}
              />
            </div>

            {/* Image Upload */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Contact Us Image
              </label>

              <label
                htmlFor="contactUsImage"
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 px-5 py-6 transition hover:border-green-600 hover:bg-green-50 dark:border-gray-700 dark:hover:bg-gray-800"
              >
                <ImagePlus
                  size={32}
                  className="mb-2 text-green-700 dark:text-emerald-400"
                />

                <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                  {imageFile ? "Choose another image" : "Click to upload image"}
                </span>

                <span className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  JPG, PNG, WEBP or GIF · Maximum 10 MB
                </span>

                <input
                  id="contactUsImage"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleImageChange}
                  className="hidden"
                  disabled={loading}
                />
              </label>

              {imagePreview && !removeImage && (
                <div className="mt-4 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Image Preview
                    </span>

                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      disabled={loading}
                      className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-900/20"
                    >
                      <Trash2 size={14} />
                      Remove
                    </button>
                  </div>

                  <img
                    src={imagePreview}
                    alt="Contact Us preview"
                    className="max-h-56 w-full rounded-lg object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                    onLoad={(e) => {
                      e.currentTarget.style.display = "block";
                    }}
                  />

                  {imageFile && (
                    <p className="mt-2 break-all text-xs text-gray-500">
                      {imageFile.name}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Navigation */}
            <div>
              <label
                htmlFor="navigationId"
                className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Navigation <span className="text-red-500">*</span>
              </label>

              <select
                id="navigationId"
                name="navigationId"
                value={form.navigationId}
                onChange={handleChange}
                required
                disabled={navLoading || loading}
                className={inputClass}
              >
                <option value="">
                  {navLoading ? "Loading navigation..." : "Select navigation"}
                </option>

                {navigations.map((item) => (
                  <option key={item.id} value={String(item.id)}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Value */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Value
              </label>

              <input
                name="value"
                value={form.value}
                onChange={handleChange}
                maxLength={255}
                placeholder="Enter value"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Description
              </label>

              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={6}
                placeholder="Enter Contact Us description"
                className={`${inputClass} resize-y`}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 border-t border-gray-200 px-6 py-4 dark:border-gray-700">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2 text-sm font-medium text-white hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <Upload size={16} />
              {loading
                ? "Saving..."
                : isEdit
                  ? "Update FAQ Contact"
                  : "Save FAQ Contact"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FaqContactUsModal;
