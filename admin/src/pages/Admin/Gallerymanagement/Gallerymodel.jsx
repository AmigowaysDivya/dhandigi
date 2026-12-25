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

/* ── UI Field Helper ── */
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

function Input({ className = "", ...props }) {
  return (
    <input
      {...props}
      className={`h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm
        focus:outline-none focus:ring-2 focus:ring-green-500/40 focus:border-green-500
        disabled:opacity-50 transition ${className}`}
    />
  );
}

function Select({ value, onChange, options, className = "", disabled = false }) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm
        focus:outline-none focus:ring-2 focus:ring-green-500/40 focus:border-green-500
        disabled:opacity-50 transition ${className}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

const TYPE_OPTIONS = [
  { value: "image", label: "Image" },
  { value: "video", label: "Video File" },
  { value: "url", label: "YouTube URL" },
];

export default function GalleryModal({ open, onClose, isEdit, data: gallery, onSuccess }) {
  const [type, setType] = useState("image");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [sortOrder, setSortOrder] = useState(1);
  const [files, setFiles] = useState([]);
  const [singleFile, setSingleFile] = useState(null);
  const [existingPreview, setExistingPreview] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (open) {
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
    }
  }, [open, isEdit, gallery]);

  const handleMultipleFiles = (e) => {
    const selected = Array.from(e.target.files || []);
    if (!selected.length) return;

    if (type === "image") {
      const invalid = selected.find((f) => !f.type.startsWith("image/"));
      if (invalid) {
        setError("Only image files are allowed.");
        return;
      }
    } else if (type === "video") {
      const invalid = selected.find((f) => !f.type.startsWith("video/"));
      if (invalid) {
        setError("Only video files are allowed.");
        return;
      }
    }

    setError(null);
    setFiles((prev) => [...prev, ...selected]);
    e.target.value = "";
  };

  const handleSingleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (type === "image" && !file.type.startsWith("image/")) {
      setError("Only image files are allowed.");
      return;
    }
    if (type === "video" && !file.type.startsWith("video/")) {
      setError("Only video files are allowed.");
      return;
    }

    setError(null);
    setSingleFile(file);
  };

  const removeSelectedFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const token = localStorage.getItem("token");

    if (type === "url") {
      const clean = youtubeUrl.trim();
      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//i;
      if (!clean || !youtubeRegex.test(clean)) {
        setError("Please provide a valid YouTube URL.");
        setSaving(false);
        return;
      }
    } else if (!isEdit && files.length === 0) {
      setError(`Please upload at least one ${type} file.`);
      setSaving(false);
      return;
    }

    const endpoint = isEdit ? "update-gallery" : "create-gallery";
    const fd = new FormData();

    if (isEdit) {
      fd.append("id", gallery.id.toString());
      fd.append("type", type);
      fd.append("sort_order", String(sortOrder));

      if (type === "url") {
        fd.append("youtube_url", youtubeUrl.trim());
      } else if (singleFile) {
        fd.append("file", singleFile);
      }
    } else {
      fd.append("type", type);

      if (type === "url") {
        fd.append("youtube_url", youtubeUrl.trim());
      } else {
        files.forEach((file) => {
          fd.append("files", file);
        });
      }
    }

    try {
      const headers = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(GetbaseUrl_Url(endpoint), {
        method: "POST",
        headers,
        body: fd,
      });

      const json = await res.json();

      if (!res.ok) {
        setError(json?.message || "Failed to save gallery item.");
        return;
      }

      toast.success(
        isEdit ? "Gallery item updated successfully." : "Gallery uploaded successfully."
      );
      onSuccess?.();
      onClose();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-2xl">
          <div>
            <h2 className="text-sm font-semibold text-gray-800">
              {isEdit ? "Edit Gallery Item" : "Add Gallery Media"}
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {isEdit ? "Update media item or YouTube URL." : "Upload images, videos or add YouTube links."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-7 rounded-lg grid place-items-center text-gray-400 hover:bg-gray-100 transition"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="px-5 py-4 flex flex-col gap-4">
          <Field label="Media Type" required>
            <Select
              value={type}
              onChange={(val) => {
                setType(val);
                setError(null);
              }}
              options={TYPE_OPTIONS}
            />
          </Field>

          {isEdit && (
            <Field label="Sort Order" required>
              <Input
                type="number"
                min={1}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                required
              />
            </Field>
          )}

          {/* YouTube URL Form */}
          {type === "url" && (
            <Field label="YouTube URL" required hint="e.g. https://www.youtube.com/watch?v=...">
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

          {/* File Upload Section */}
          {type !== "url" && !isEdit && (
            <Field label={`Upload ${type === "image" ? "Images" : "Videos"}`} required>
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
                className="flex flex-col items-center justify-center gap-2 min-h-[120px] w-full rounded-xl border border-dashed border-gray-300 bg-gray-50 hover:bg-green-50/50 hover:border-green-500 transition py-4 px-3"
              >
                <div className="size-10 rounded-full bg-green-100 text-green-800 grid place-items-center">
                  {type === "image" ? <ImageIcon size={20} /> : <VideoIcon size={20} />}
                </div>
                <span className="text-xs font-semibold text-gray-700">
                  Click to select {type === "image" ? "images" : "videos"}
                </span>
                <span className="text-[10px] text-gray-400">Multiple files supported (Max 100MB each)</span>
              </button>

              {files.length > 0 && (
                <div className="space-y-1.5 mt-2 max-h-40 overflow-y-auto">
                  {files.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-2 p-2 bg-gray-50 border border-gray-200 rounded-lg text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="text-green-700 font-medium truncate">{file.name}</span>
                        <span className="text-[10px] text-gray-400">
                          ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeSelectedFile(idx)}
                        className="text-red-500 hover:text-red-700 p-1"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Field>
          )}

          {/* Edit Single File Upload */}
          {type !== "url" && isEdit && (
            <Field label="Replace File (Optional)">
              <div className="flex items-center gap-3 border border-gray-200 rounded-xl p-3 bg-gray-50">
                {existingPreview ? (
                  <div className="h-14 w-20 rounded-md border border-gray-200 overflow-hidden bg-white">
                    {type === "image" ? (
                      <img src={existingPreview} alt="Current" className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center bg-gray-100 text-gray-500">
                        <VideoIcon size={18} />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-14 w-20 rounded-md bg-gray-100 text-gray-400 flex items-center justify-center text-[10px]">
                    No Media
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <input
                    type="file"
                    accept={type === "image" ? "image/*" : "video/*"}
                    onChange={handleSingleFile}
                    className="text-xs text-gray-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-green-100 file:text-green-800 hover:file:bg-green-200"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">Select a new file only if replacing</p>
                </div>
              </div>
            </Field>
          )}

          {error && (
            <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle size={13} className="flex-none" />
              {error}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-semibold bg-green-800 hover:bg-green-900 text-white disabled:opacity-50 transition"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              {isEdit ? "Save Changes" : "Upload Media"}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm border border-gray-200 hover:bg-gray-50 text-gray-600 disabled:opacity-50 transition"
            >
              <X size={14} /> Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}