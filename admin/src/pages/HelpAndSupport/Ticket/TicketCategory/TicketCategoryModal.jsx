import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  X,
  Image as ImageIcon,
  LoaderCircle,
  Upload,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../../api/Urls";

const getImageUrl = (category) => {
  if (!category) return "";
  const image = category.imageUrl || category.image;
  if (!image) return "";
  if (/^(blob:|data:|https?:\/\/)/i.test(image)) return image;
  return GetbaseUrl_Url(
    `uploads/ticket-categories/${String(image).replace(/^\/+/, "")}`,
  );
};

const TicketCategoryModal = ({
  open,
  onClose,
  isEdit = false,
  data = null,
  onSuccess,
}) => {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("1");
  const [imageFile, setImageFile] = useState(null);
  const [existingImage, setExistingImage] = useState("");
  const [preview, setPreview] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(data?.title || "");
    setDescription(data?.description || "");
    setStatus(String(data?.status ?? 1));
    setExistingImage(data?.image || "");
    setImageFile(null);
    setPreview(getImageUrl(data));
  }, [open, data]);

  useEffect(
    () => () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  if (!open) return null;

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size must be 5 MB or less.");
      event.target.value = "";
      return;
    }
    setImageFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const removeSelectedImage = () => {
    setImageFile(null);
    setPreview(getImageUrl({ image: existingImage }));
    const input = document.getElementById("ticket-category-image");
    if (input) input.value = "";
  };

  const handleAuthError = () => {
    toast.error("Session expired. Please log in again.");
    localStorage.clear();
    navigate("/login");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!title.trim()) return toast.error("Please enter a category title.");
    if (title.trim().length > 150)
      return toast.error("Category title cannot exceed 150 characters.");
    if (!isEdit && !imageFile)
      return toast.error("Please select a category image.");
    if (!["0", "1"].includes(status))
      return toast.error("Please select a valid status.");

    const token = localStorage.getItem("token");
    if (!token) return handleAuthError();

    const formData = new FormData();
    if (isEdit && data?.id != null) formData.append("id", String(data.id));
    formData.append("title", title.trim());
    formData.append("description", description.trim());
    formData.append("status", status);
    if (imageFile) formData.append("image", imageFile);

    try {
      setLoading(true);
      const response = await fetch(GetbaseUrl_Url("ticket-category/save"), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      if (response.status === 401) return handleAuthError();
      const result = await response.json();
      if (!response.ok || !result.success) {
        toast.error(result.message || "Failed to save ticket category.");
        return;
      }
      toast.success(
        result.message ||
          `Ticket category ${isEdit ? "updated" : "created"} successfully.`,
      );
      onSuccess?.();
      onClose();
    } catch (error) {
      console.error("Save ticket category error:", error);
      toast.error("Unable to save ticket category.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {isEdit ? "Edit Ticket Category" : "Add Ticket Category"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Category Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter category title"
              required
              maxLength={150}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter category description"
              rows={3}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Status <span className="text-red-500">*</span>
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
            >
              <option value="1">Active</option>
              <option value="0">Inactive</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Category Image{" "}
              {!isEdit && <span className="text-red-500">*</span>}
            </label>
            <label
              htmlFor="ticket-category-image"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 p-5 transition hover:border-green-600 dark:border-gray-700"
            >
              {preview ? (
                <img
                  src={preview}
                  alt="Category preview"
                  className="mb-3 h-36 w-36 rounded-lg border border-gray-200 object-cover dark:border-gray-700"
                />
              ) : (
                <ImageIcon size={38} className="mb-3 text-gray-400" />
              )}
              <span className="flex items-center gap-2 text-sm font-medium text-green-700 dark:text-green-400">
                <Upload size={16} />
                {preview ? "Choose another image" : "Upload image"}
              </span>
              <span className="mt-1 text-xs text-gray-500">
                JPG, PNG, WEBP or GIF · Maximum 5 MB
              </span>
              <input
                id="ticket-category-image"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleImageChange}
                className="hidden"
              />
            </label>
            {imageFile && (
              <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                <span className="max-w-[80%] truncate">{imageFile.name}</span>
                <button
                  type="button"
                  onClick={removeSelectedImage}
                  className="flex items-center gap-1 text-red-600 hover:text-red-700"
                >
                  <Trash2 size={14} />
                  Remove selection
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 border-t border-gray-200 pt-4 dark:border-gray-700">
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
              className="flex items-center gap-2 rounded-lg bg-green-700 px-5 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading && <LoaderCircle size={16} className="animate-spin" />}
              {loading
                ? "Saving..."
                : isEdit
                  ? "Update Category"
                  : "Save Category"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default TicketCategoryModal;
