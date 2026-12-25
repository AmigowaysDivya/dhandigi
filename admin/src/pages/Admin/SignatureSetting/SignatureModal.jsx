import { useEffect, useRef, useState } from "react";
import { X, Upload, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../../api/Urls";

const defaultForm = {
  name: "",
  title: "",
};

export default function SignatureModal({
  open,
  onClose,
  isEdit,
  data,
  onSuccess,
}) {
  const navigate = useNavigate();

  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState(defaultForm);

  const [existingImage, setExistingImage] = useState(null);

  const [newImage, setNewImage] = useState(null);

  const [submitLoading, setSubmitLoading] = useState(false);

  // ========================================
  // LOAD EDIT DATA
  // ========================================

  useEffect(() => {
    if (!open) {
      return;
    }

    if (data) {
      setFormData({
        name: data.name || "",
        title: data.title || "",
      });

      setExistingImage(data.image || null);

      setNewImage(null);
    } else {
      setFormData({
        ...defaultForm,
      });

      setExistingImage(null);
      setNewImage(null);
    }
  }, [data, open]);

  // ========================================
  // INPUT CHANGE
  // ========================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ========================================
  // IMAGE CHANGE
  // ========================================

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) {
      return;
    }

    // Image validation

    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image.");

      e.target.value = "";
      return;
    }

    // 10 MB

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image size should not exceed 10 MB.");

      e.target.value = "";
      return;
    }

    // Revoke previous preview

    if (newImage?.preview) {
      URL.revokeObjectURL(newImage.preview);
    }

    setNewImage({
      file,
      preview: URL.createObjectURL(file),
    });

    e.target.value = "";
  };

  // ========================================
  // REMOVE IMAGE
  // ========================================

  const removeNewImage = () => {
    if (newImage?.preview) {
      URL.revokeObjectURL(newImage.preview);
    }

    setNewImage(null);
  };

  // ========================================
  // SUBMIT
  // ========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();
      navigate("/login");

      return;
    }

    // ====================================
    // VALIDATION
    // ====================================

    if (!formData.name.trim()) {
      toast.error("Name is required.");

      return;
    }

    if (!formData.title.trim()) {
      toast.error("Title is required.");

      return;
    }

    // Image required only on CREATE

    if (!isEdit && !newImage) {
      toast.error("Signature image is required.");

      return;
    }

    // ====================================
    // SUBMIT
    // ====================================

    setSubmitLoading(true);

    try {
      const payload = new FormData();

      // UPDATE ID

      if (isEdit && data?.id) {
        payload.append("id", data.id);
      }

      // NAME

      payload.append("name", formData.name.trim());

      // TITLE

      payload.append("title", formData.title.trim());

      // IMAGE

      if (newImage?.file) {
        payload.append("image", newImage.file);
      }

      const response = await fetch(
        GetbaseUrl_Url("signature/create-or-update"),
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
        throw new Error(result.message || "Failed to save signature.");
      }

      if (result.success || result.text === "Success") {
        toast.success(
          result.message ||
            (isEdit
              ? "Signature updated successfully."
              : "Signature created successfully."),
        );

        onSuccess();
        handleClose();
      } else {
        toast.error(result.message || "Failed to save signature.");
      }
    } catch (error) {
      console.error("Save signature error:", error);

      toast.error(error.message || "Something went wrong.");
    } finally {
      setSubmitLoading(false);
    }
  };

  // ========================================
  // CLOSE
  // ========================================

  const handleClose = () => {
    if (submitLoading) {
      return;
    }

    if (newImage?.preview) {
      URL.revokeObjectURL(newImage.preview);
    }

    setNewImage(null);
    setExistingImage(null);

    setFormData({
      ...defaultForm,
    });

    onClose();
  };

  // ========================================
  // UI
  // ========================================

  if (!open) {
    return null;
  }

  const previewImage = newImage?.preview || existingImage;

  return (
    <div
      className="
        fixed
        inset-0
        z-50
        flex
        items-center
        justify-center
        bg-black/50
        p-4
        backdrop-blur-sm
      "
      onClick={handleClose}
    >
      <div
        className="
          max-h-[95vh]
          w-full
          max-w-xl
          overflow-y-auto
          rounded-2xl
          bg-white
          text-gray-900
          shadow-2xl
          dark:bg-slate-900
          dark:text-slate-100
        "
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="space-y-6 p-8">
          {/* =================================
              HEADER
          ================================== */}

          <div
            className="
            flex
            items-center
            justify-between
            border-b
            border-gray-200
            pb-6
            dark:border-slate-700
          "
          >
            <h3
              className="
              text-2xl
              font-bold
              text-gray-900
              dark:text-white
            "
            >
              {isEdit ? "Edit Signature" : "Add Signature"}
            </h3>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitLoading}
              className="
                rounded-xl
                p-2
                transition
                hover:bg-gray-100
                dark:hover:bg-slate-800
              "
            >
              <X
                size={24}
                className="
                  text-gray-500
                  dark:text-slate-400
                "
              />
            </button>
          </div>

          {/* =================================
              FORM
          ================================== */}

          <div className="space-y-5">
            {/* NAME */}

            <div>
              <label
                className="
                mb-2
                block
                text-sm
                font-medium
              "
              >
                Name
                <span className="text-red-500"> *</span>
              </label>

              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Enter signature name"
                className="
                  w-full
                  rounded-xl
                  border
                  border-gray-200
                  bg-white
                  px-4
                  py-3
                  text-gray-900
                  placeholder:text-gray-400
                  outline-none
                  transition
                  focus:ring-2
                  dark:border-slate-600
                  dark:bg-slate-800
                  dark:text-slate-100
                  dark:placeholder:text-slate-500
                "
              />
            </div>

            {/* TITLE */}

            <div>
              <label
                className="
                mb-2
                block
                text-sm
                font-medium
              "
              >
                Title
                <span className="text-red-500"> *</span>
              </label>

              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="Enter signature title"
                className="
                  w-full
                  rounded-xl
                  border
                  border-gray-200
                  bg-white
                  px-4
                  py-3
                  text-gray-900
                  placeholder:text-gray-400
                  outline-none
                  transition
                  focus:ring-2
                  dark:border-slate-600
                  dark:bg-slate-800
                  dark:text-slate-100
                  dark:placeholder:text-slate-500
                "
              />
            </div>

            {/* IMAGE */}

            <div>
              <div
                className="
                mb-2
                flex
                items-center
                justify-between
              "
              >
                <label
                  className="
                  block
                  text-sm
                  font-medium
                "
                >
                  Signature Image
                  {!isEdit && <span className="text-red-500"> *</span>}
                </label>
              </div>

              <div
                className="
                rounded-xl
                border
                border-dashed
                border-gray-200
                p-4
                dark:border-slate-700
              "
              >
                {/* PREVIEW */}

                {previewImage && (
                  <div
                    className="
                    relative
                    mb-4
                    overflow-hidden
                    rounded-xl
                    border
                    bg-gray-50
                    dark:border-slate-600
                    dark:bg-slate-800
                  "
                  >
                    <div
                      className="
                      flex
                      min-h-[180px]
                      items-center
                      justify-center
                      p-6
                    "
                    >
                      <img
                        src={previewImage}
                        alt="Signature preview"
                        className="
                          max-h-40
                          max-w-full
                          object-contain
                        "
                      />
                    </div>

                    {/* Remove NEW IMAGE */}

                    {newImage && (
                      <button
                        type="button"
                        onClick={removeNewImage}
                        disabled={submitLoading}
                        className="
                          absolute
                          right-2
                          top-2
                          rounded-full
                          bg-red-600
                          p-1.5
                          text-white
                          shadow
                          transition
                          hover:bg-red-700
                        "
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                )}

                {/* UPLOAD */}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={submitLoading}
                  className="
                    flex
                    w-full
                    flex-col
                    items-center
                    justify-center
                    rounded-xl
                    border
                    border-gray-200
                    bg-gray-50
                    px-4
                    py-6
                    text-gray-600
                    transition
                    hover:bg-gray-100
                    dark:border-slate-600
                    dark:bg-slate-800
                    dark:text-slate-200
                    dark:hover:bg-slate-700
                  "
                >
                  <Upload size={24} className="mb-2" />

                  <span
                    className="
                    text-sm
                    font-medium
                  "
                  >
                    {isEdit
                      ? "Replace Signature Image"
                      : "Upload Signature Image"}
                  </span>

                  <span
                    className="
                    mt-1
                    text-xs
                    text-gray-400
                  "
                  >
                    JPG, JPEG, PNG, WEBP or GIF · Max 10 MB
                  </span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="
                    image/jpeg,
                    image/jpg,
                    image/png,
                    image/webp,
                    image/gif
                  "
                  onChange={handleImageChange}
                  className="hidden"
                />

                {!previewImage && (
                  <div
                    className="
                    mt-3
                    flex
                    items-center
                    justify-center
                    gap-2
                    text-xs
                    text-gray-400
                  "
                  >
                    <ImageIcon size={14} />
                    No image selected
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* =================================
              FOOTER
          ================================== */}

          {/* =================================
    FOOTER
================================== */}
          <div
            className="
    flex
    justify-end
    gap-3
    border-t
    border-gray-200
    pt-6
    dark:border-slate-700
  "
          >
            <button
              type="button"
              onClick={handleClose}
              disabled={submitLoading}
              className="
      rounded-xl
      border
      border-gray-300
      px-8
      py-3
      font-medium
      text-gray-700
      transition
      hover:bg-gray-50
      disabled:opacity-50
      dark:border-slate-600
      dark:text-slate-200
      dark:hover:bg-slate-800
    "
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitLoading}
              className="
      flex
      items-center
      gap-2
      rounded-xl
      bg-green-700
      px-8
      py-3
      font-medium
      text-white
      shadow-sm
      transition
      hover:bg-green-800
      disabled:bg-green-400
    "
            >
              {submitLoading ? (
                <>
                  <div
                    className="
            h-5
            w-5
            animate-spin
            rounded-full
            border-2
            border-white
            border-t-transparent
          "
                  />
                  Saving...
                </>
              ) : isEdit ? (
                "Update"
              ) : (
                "Save"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
