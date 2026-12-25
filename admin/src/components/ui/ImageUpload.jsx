import React from "react";
import { UploadCloud, X } from "lucide-react";

export default function ImageUpload({
  label,
  name,
  preview,
  onFileChange,
  onRemove,
  accept = "image/jpeg,image/png,image/webp",
  hint = "PNG, JPG, JPEG, WEBP",
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-slate-700">
        {label}
      </label>

      <input
        id={name}
        name={name}
        type="file"
        accept={accept}
        className="hidden"
        onChange={onFileChange}
      />

      <div className="relative">
        <label
          htmlFor={name}
          className="relative flex h-48 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 transition hover:border-blue-500 hover:bg-blue-50"
        >
          {preview ? (
            <img
              src={preview}
              alt={label}
              className="max-h-36 max-w-full object-contain"
            />
          ) : (
            <>
              <UploadCloud
                size={40}
                className="mb-3 text-slate-400"
              />

              <p className="font-medium text-slate-700">
                Click to Upload
              </p>

              <p className="mt-1 text-xs text-slate-500">
                PNG, JPG, JPEG
              </p>
            </>
          )}
        </label>

        {preview && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onRemove(name);
            }}
            className="absolute right-2 top-2 z-10 rounded-full bg-red-500 p-1 text-white transition hover:bg-red-600"
            title={`Remove ${label}`}
          >
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}