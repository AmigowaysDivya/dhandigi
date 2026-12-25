import { useEffect, useState, useRef } from "react";
import {
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Image as ImageIcon,
  Video as VideoIcon,
  Link as LinkIcon,
  Trash2,
} from "lucide-react";

import { GetbaseUrl_Url } from "../../../api/Urls";
import { toast } from "sonner";

// ========================================
// FIELD
// ========================================

function Field({ label, required, hint, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[11px] font-semibold uppercase tracking-widest text-gray-500">
        {label} {required && <span className="text-red-500">*</span>}
      </label>

      {children}

      {hint && <p className="text-[11px] text-gray-400">{hint}</p>}
    </div>
  );
}

// ========================================
// INPUT
// ========================================

function Input({ className = "", ...props }) {
  return (
    <input
      {...props}
      className={`h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm
        transition focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-500/40
        disabled:opacity-50 ${className}`}
    />
  );
}

// ========================================
// SELECT
// ========================================

function Select({
  value,
  onChange,
  options,
  className = "",
  disabled = false,
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm
        transition focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-500/40
        disabled:opacity-50 ${className}`}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

// ========================================
// OPTIONS
// ========================================

const TYPE_OPTIONS = [
  {
    value: "image",
    label: "Image",
  },
  {
    value: "video",
    label: "Video File",
  },
  {
    value: "url",
    label: "YouTube URL",
  },
];

// ========================================
// COMPONENT
// ========================================

export default function GalleryModal({
  open,
  onClose,
  isEdit,
  data: gallery,
  onSuccess,
}) {
  const [type, setType] = useState("image");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [sortOrder, setSortOrder] = useState(1);

  const [files, setFiles] = useState([]);
  const [singleFile, setSingleFile] = useState(null);

  const [existingPreview, setExistingPreview] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const fileInputRef = useRef(null);

  // ========================================
  // RESET / LOAD DATA
  // ========================================

  useEffect(() => {
    if (!open) return;

    setError(null);
    setFiles([]);
    setSingleFile(null);

    if (isEdit && gallery) {
      setType(gallery.type || (gallery.youtube_url ? "url" : "image"));

      setYoutubeUrl(gallery.youtube_url || "");

      setSortOrder(gallery.sort_order || 1);

      setExistingPreview(gallery.file_url || "");
    } else {
      setType("image");
      setYoutubeUrl("");
      setSortOrder(1);
      setExistingPreview("");
    }
  }, [open, isEdit, gallery]);

  // ========================================
  // FILE VALIDATION
  // ========================================

  const validateFile = (file) => {
    if (!file) return false;

    if (type === "image" && !file.type.startsWith("image/")) {
      setError("Only image files are allowed.");
      return false;
    }

    if (type === "video" && !file.type.startsWith("video/")) {
      setError("Only video files are allowed.");
      return false;
    }

    // 100MB validation
    const maxSize = 100 * 1024 * 1024;

    if (file.size > maxSize) {
      setError("File size must not exceed 100MB.");
      return false;
    }

    return true;
  };

  // ========================================
  // MULTIPLE FILE UPLOAD
  // ========================================

  const handleMultipleFiles = (e) => {
    const selected = Array.from(e.target.files || []);

    if (!selected.length) return;

    const invalidFile = selected.find((file) => !validateFile(file));

    if (invalidFile) return;

    setError(null);

    setFiles((previous) => [...previous, ...selected]);

    e.target.value = "";
  };

  // ========================================
  // SINGLE FILE UPLOAD
  // ========================================

  const handleSingleFile = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!validateFile(file)) return;

    setError(null);
    setSingleFile(file);
  };

  // ========================================
  // REMOVE SELECTED FILE
  // ========================================

  const removeSelectedFile = (index) => {
    setFiles((previous) => previous.filter((_, i) => i !== index));
  };

  // ========================================
  // SUBMIT
  // ========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setSaving(true);
    setError(null);

    const token = localStorage.getItem("token");

    if (type === "url") {
      const cleanUrl = youtubeUrl.trim();

      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//i;

      if (!cleanUrl || !youtubeRegex.test(cleanUrl)) {
        setError("Please provide a valid YouTube URL.");
        setSaving(false);
        return;
      }
    } else if (!isEdit && files.length === 0) {
      setError(
        `Please upload at least one ${
          type === "image" ? "image" : "video"
        } file.`,
      );

      setSaving(false);
      return;
    }

    const endpoint = isEdit ? "update-gallery" : "create-gallery";

    const formData = new FormData();

    if (isEdit) {
      formData.append("id", String(gallery.id));

      formData.append("type", type);

      formData.append("sort_order", String(sortOrder));

      if (type === "url") {
        formData.append("youtube_url", youtubeUrl.trim());
      } else if (singleFile) {
        formData.append("file", singleFile);
      }
    } else {
      formData.append("type", type);

      formData.append("sort_order", String(sortOrder));

      if (type === "url") {
        formData.append("youtube_url", youtubeUrl.trim());
      } else {
        files.forEach((file) => {
          formData.append("files", file);
        });
      }
    }

    try {
      const headers = {};

      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(GetbaseUrl_Url(endpoint), {
        method: "POST",
        headers,
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to save gallery item.");
      }

      if (!result.success) {
        throw new Error(result.message || "Failed to save gallery item.");
      }

      toast.success(
        isEdit
          ? "Gallery item updated successfully."
          : "Gallery uploaded successfully.",
      );

      onSuccess?.();
      onClose();
    } catch (error) {
      console.error("Save gallery error:", error);

      setError(error.message || "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
        {/* HEADER */}

        <div className="sticky top-0 z-10 flex items-center justify-between rounded-t-2xl border-b border-gray-100 bg-white px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-gray-800">
              {isEdit ? "Edit Gallery Item" : "Add Gallery Media"}
            </h2>

            <p className="mt-0.5 text-[11px] text-gray-400">
              {isEdit
                ? "Update media item or YouTube URL."
                : "Upload images, videos or add YouTube links."}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid size-7 place-items-center rounded-lg text-gray-400 transition hover:bg-gray-100"
          >
            <X size={14} />
          </button>
        </div>

        {/* FORM */}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-5 py-4">
          {/* TYPE */}

          <Field label="Media Type" required>
            <Select
              value={type}
              onChange={(value) => {
                setType(value);
                setError(null);
                setFiles([]);
                setSingleFile(null);
              }}
              options={TYPE_OPTIONS}
            />
          </Field>

          {/* SORT ORDER */}

          <Field label="Sort Order" required hint="Lower numbers appear first.">
            <Input
              type="number"
              min={1}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              required
            />
          </Field>

          {/* YOUTUBE URL */}

          {type === "url" && (
            <Field
              label="YouTube URL"
              required
              hint="Example: https://www.youtube.com/watch?v=..."
            >
              <div className="relative">
                <Input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://youtu.be/..."
                  required
                />
              </div>
            </Field>
          )}

          {/* CREATE MULTIPLE FILES */}

          {type !== "url" && !isEdit && (
            <Field
              label={`Upload ${type === "image" ? "Images" : "Videos"}`}
              required
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={type === "image" ? "image/*" : "video/*"}
                onChange={handleMultipleFiles}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[120px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 py-4 transition hover:border-green-500 hover:bg-green-50/50"
              >
                <div className="grid size-10 place-items-center rounded-full bg-green-100 text-green-800">
                  {type === "image" ? (
                    <ImageIcon size={20} />
                  ) : (
                    <VideoIcon size={20} />
                  )}
                </div>

                <span className="text-xs font-semibold text-gray-700">
                  Click to select {type === "image" ? "images" : "videos"}
                </span>

                <span className="text-[10px] text-gray-400">
                  Multiple files supported. Maximum 100MB each.
                </span>
              </button>

              {files.length > 0 && (
                <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
                  {files.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 p-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium text-green-700">
                          {file.name}
                        </span>

                        <span className="text-[10px] text-gray-400">
                          ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeSelectedFile(index)}
                        className="p-1 text-red-500 hover:text-red-700"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Field>
          )}

          {/* EDIT FILE */}

          {type !== "url" && isEdit && (
            <Field label="Replace File (Optional)">
              <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                {existingPreview ? (
                  <div className="h-14 w-20 overflow-hidden rounded-md border border-gray-200 bg-white">
                    {type === "image" ? (
                      <img
                        src={existingPreview}
                        alt="Current"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gray-100 text-gray-500">
                        <VideoIcon size={18} />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex h-14 w-20 items-center justify-center rounded-md bg-gray-100 text-[10px] text-gray-400">
                    No Media
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <input
                    type="file"
                    accept={type === "image" ? "image/*" : "video/*"}
                    onChange={handleSingleFile}
                    className="text-xs text-gray-600 file:mr-2 file:rounded-md file:border-0 file:bg-green-100 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-green-800 hover:file:bg-green-200"
                  />

                  <p className="mt-1 text-[10px] text-gray-400">
                    Select a new file only if replacing the current file.
                  </p>

                  {singleFile && (
                    <p className="mt-1 truncate text-[10px] text-green-700">
                      Selected: {singleFile.name}
                    </p>
                  )}
                </div>
              </div>
            </Field>
          )}

          {/* ERROR */}

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
              <AlertTriangle size={13} className="flex-none" />
              {error}
            </div>
          )}

          {/* FOOTER */}

          <div className="flex items-center gap-2 border-t border-gray-100 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-green-800 px-4 text-sm font-semibold text-white transition hover:bg-green-900 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}

              {isEdit ? "Save Changes" : "Upload Media"}
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 px-4 text-sm text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
            >
              <X size={14} />
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
