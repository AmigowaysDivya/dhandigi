import { useCallback, useEffect, useRef, useState } from "react";

import {
  X,
  Upload,
  Image as ImageIcon,
  Video as VideoIcon,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../api/Urls";

// const defaultForm = {
//   title: "",
//   subTitle: "",
//   sortOrder: "",
// };

const defaultForm = {
  title: "",
  subTitle: "",
  sortOrder: "",
  mediaType: "image",
};

const MEDIA_TYPE_OPTIONS = [
  { value: "image", label: "Image" },
  { value: "sliders", label: "Slider" },
];

const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_SIZE = 20 * 1024 * 1024; // 20 MB

const inputClass = `
  w-full
  rounded-xl
  border
  border-gray-300
  bg-white
  px-4
  py-3
  text-gray-900
  placeholder:text-gray-400
  outline-none
  transition
  focus:border-green-500
  focus:ring-2
  focus:ring-green-500/20
  dark:border-gray-700
  dark:bg-gray-800
  dark:text-gray-100
  dark:placeholder:text-gray-500
`;

const labelClass = `
  mb-2
  block
  text-sm
  font-medium
  text-gray-700
  dark:text-gray-200
`;

export default function WelcomeModal({
  open,
  onClose,
  isEdit,
  data,
  onSuccess,
}) {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState(defaultForm);
  const [selectedImage, setSelectedImage] = useState(null); // image OR video file
  const [imagePreview, setImagePreview] = useState(null);
  const [previewType, setPreviewType] = useState("image"); // "image" | "video"
  const [submitLoading, setSubmitLoading] = useState(false);

  // ========================================
  // LOAD DATA
  // ========================================

  useEffect(() => {
    if (!open) {
      return;
    }

    // if (data) {
    //   // EDIT
    //   setFormData({
    //     title: data.title || "",
    //     subTitle: data.subTitle || "",
    //     sortOrder: data.sortOrder ?? "",
    //   });

    //   setSelectedImage(null);
    //   setImagePreview(data.url || data.image || null);
    //   setPreviewType(data.type || "image");
    if (data) {
      // EDIT
      const mediaType = data.mediaType || data.type || "image";

      setFormData({
        title: data.title || "",
        subTitle: data.subTitle || "",
        sortOrder: data.sortOrder ?? "",
        mediaType,
      });

      setSelectedImage(null);
      setImagePreview(data.url || data.image || null);
      setPreviewType(mediaType === "video" ? "video" : "image");


    } else {
      // CREATE
      setFormData({ ...defaultForm });
      setSelectedImage(null);
      setImagePreview(null);
      setPreviewType("image");
    }
  }, [data, open]);

  // ========================================
  // CLEANUP PREVIEW
  // ========================================

  useEffect(() => {
    return () => {
      if (imagePreview && imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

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
  // MEDIA SELECT (IMAGE / VIDEO)
  // ========================================

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) {
      return;
    }

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");

    // TYPE
    if (!isImage && !isVideo) {
      toast.error("Please select a valid image or video.");
      e.target.value = "";
      return;
    }

    // SIZE
    const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;

    if (file.size > maxSize) {
      toast.error(
        isVideo
          ? "Video size must be less than 20 MB."
          : "Image size must be less than 10 MB."
      );
      e.target.value = "";
      return;
    }

    // CLEAN OLD PREVIEW
    if (imagePreview && imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }

    // SET FILE
    setSelectedImage(file);
    setPreviewType(isVideo ? "video" : "image");
    setImagePreview(URL.createObjectURL(file));

    // Allow same file again
    e.target.value = "";
  };

  // ========================================
  // REMOVE MEDIA
  // ========================================

  const handleRemoveImage = () => {
    if (imagePreview && imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }

    setSelectedImage(null);
    setImagePreview(null);
    setPreviewType("image");
  };

  // ========================================
  // CLOSE MODAL
  // ========================================

  const handleModalClose = () => {
    if (submitLoading) {
      return;
    }

    if (imagePreview && imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }

    setSelectedImage(null);
    setImagePreview(null);
    setPreviewType("image");

    setFormData({ ...defaultForm });

    onClose();
  };

  // ========================================
  // SUBMIT (CREATE / UPDATE)
  // ========================================

  // const handleSubmit = useCallback(
  //   async (e) => {
  //     e.preventDefault();

  //     // TOKEN
  //     const token = localStorage.getItem("token");

  //     if (!token) {
  //       toast.error("Your session has expired. Please log in again.");
  //       localStorage.clear();
  //       navigate("/login");
  //       return;
  //     }

  //     // VALIDATION
  //     // if (!formData?.title?.trim()) {
  //     //   toast("Title is required");
  //     //   return;
  //     // }

  //     // if (!formData?.subTitle?.trim()) {
  //     //   toast("Sub title is required");
  //     //   return;
  //     // }

  //     // if (formData.sortOrder === "") {
  //     //   toast("Sort order is required");
  //     //   return;
  //     // }

  //     // if (!isEdit && !selectedImage) {
  //     //   toast("Image or video is required");
  //     //   return;
  //     // }

  //     setSubmitLoading(true);

  //     try {
  //       const payload = new FormData();

  //       // ID - UPDATE
  //       if (isEdit && data?.id) {
  //         payload.append("id", data.id);
  //       }

  //       payload.append("title", formData.title.trim());
  //       payload.append("subTitle", formData.subTitle.trim());
  //       payload.append("sortOrder", Number(formData.sortOrder));

  //       // MEDIA (field name must stay "image" to match upload.single("image"))
  //       if (selectedImage) {
  //         payload.append("image", selectedImage);
  //       }

  //       const response = await fetch(GetbaseUrl_Url("app-welcome-save"), {
  //         method: "POST",
  //         headers: {
  //           Authorization: `Bearer ${token}`,
  //         },
  //         body: payload,
  //       });

  //       const result = await response.json();

  //       if (!response.ok) {
  //         throw new Error(result.message || "Failed to save welcome screen.");
  //       }

  //       if (result.success) {
  //         toast.success(
  //           result.message ||
  //           (isEdit
  //             ? "Welcome screen updated successfully."
  //             : "Welcome screen created successfully.")
  //         );

  //         onSuccess();
  //         handleModalClose();
  //       } else {
  //         toast.error(result.message || "Failed to save welcome screen.");
  //       }
  //     } catch (error) {
  //       console.error("Welcome screen save error:", error);
  //       toast.error(error.message || "Something went wrong.");
  //     } finally {
  //       setSubmitLoading(false);
  //     }
  //   },
  //   // eslint-disable-next-line react-hooks/exhaustive-deps
  //   [formData, isEdit, data, selectedImage, navigate, onSuccess, submitLoading]
  // );

  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();

      // TOKEN
      const token = localStorage.getItem("token");

      if (!token) {
        toast.error("Your session has expired. Please log in again.");
        localStorage.clear();
        navigate("/login");
        return;
      }

      // No validation: all fields are optional

      setSubmitLoading(true);

      try {
        const payload = new FormData();

        // ID - UPDATE
        if (isEdit && data?.id) {
          payload.append("id", data.id);
        }

        payload.append("title", formData.title.trim());
        payload.append("subTitle", formData.subTitle.trim());
        payload.append("mediaType", formData.mediaType);

        // Only send sortOrder when entered (Number("") would become 0)
        if (formData.sortOrder !== "") {
          payload.append("sortOrder", Number(formData.sortOrder));
        }

        // MEDIA (field name must stay "image" to match upload.single("image"))
        if (selectedImage) {
          payload.append("image", selectedImage);
        }

        const response = await fetch(GetbaseUrl_Url("app-welcome-save"), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: payload,
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Failed to save welcome screen.");
        }

        if (result.success) {
          toast.success(
            result.message ||
            (isEdit
              ? "Welcome screen updated successfully."
              : "Welcome screen created successfully.")
          );

          onSuccess();
          handleModalClose();
        } else {
          toast.error(result.message || "Failed to save welcome screen.");
        }
      } catch (error) {
        console.error("Welcome screen save error:", error);
        toast.error(error.message || "Something went wrong.");
      } finally {
        setSubmitLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formData, isEdit, data, selectedImage, navigate, onSuccess, submitLoading]
  );

  // ========================================
  // IF CLOSED
  // ========================================

  if (!open) {
    return null;
  }

  // ========================================
  // UI
  // ========================================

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
      onClick={handleModalClose}
    >
      <div
        className="
          max-h-[95vh]
          w-full
          max-w-2xl
          overflow-y-auto
          rounded-2xl
          bg-white
          shadow-2xl
          dark:bg-gray-900
        "
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="space-y-6 p-8">
          {/* HEADER */}
          <div
            className="
              flex
              items-center
              justify-between
              border-b
              pb-6
              dark:border-gray-700
            "
          >
            <h3
              className="
                text-2xl
                font-bold
                text-gray-900
                dark:text-gray-100
              "
            >
              {isEdit ? "Edit Welcome Screen" : "Add Welcome Screen"}
            </h3>

            <button
              type="button"
              onClick={handleModalClose}
              disabled={submitLoading}
              className="
                rounded-xl
                p-2
                transition
                hover:bg-gray-100
              "
            >
              <X size={24} className="text-gray-500" />
            </button>
          </div>

          {/* FORM */}
          <div className="space-y-5">
            {/* TITLE */}


            {/* MEDIA TYPE */}
            <div>
              <label className={labelClass}>Media Type</label>

              <select
                name="mediaType"
                value={formData.mediaType}
                onChange={handleChange}
                disabled={submitLoading}
                className={inputClass}
              >
                {MEDIA_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>
                Title
                <span className="text-red-500"> *</span>
              </label>

              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="Welcome Screen Title"
                disabled={submitLoading}
                maxLength={100}
                className={inputClass}
              />
            </div>

            {/* SUB TITLE */}
            <div>
              <label className={labelClass}>
                Sub Title
                <span className="text-red-500"> *</span>
              </label>

              <textarea
                rows={4}
                name="subTitle"
                value={formData.subTitle}
                onChange={handleChange}
                placeholder="Enter welcome screen sub title"
                disabled={submitLoading}
                className={inputClass}
              />
            </div>

            {/* SORT ORDER */}
            <div>
              <label className={labelClass}>
                Sort Order
                <span className="text-red-500"> *</span>
              </label>

              <input
                type="number"
                name="sortOrder"
                value={formData.sortOrder}
                onChange={handleChange}
                placeholder="1"
                min="0"
                disabled={submitLoading}
                className={inputClass}
              />

              <p className="mt-1 text-xs text-gray-400">
                Lower numbers will appear first.
              </p>
            </div>

            {/* IMAGE / VIDEO */}
            <div>
              <label className={labelClass}>
                Welcome Image / Video
                {!isEdit && <span className="text-red-500"> *</span>}
              </label>

              <div
                className="
                  rounded-xl
                  border
                  border-dashed
                  border-gray-300
                  p-4
                  dark:border-gray-700
                "
              >
                {/* PREVIEW */}
                {imagePreview ? (
                  <div
                    className="
                      relative
                      overflow-hidden
                      rounded-xl
                      border
                      bg-gray-50
                    "
                  >
                    {previewType === "video" ? (
                      <video
                        key={imagePreview}
                        src={imagePreview}
                        controls
                        muted
                        playsInline
                        className="h-64 w-full bg-gray-100 object-contain"
                      />
                    ) : (
                      <img
                        src={imagePreview}
                        alt="Welcome preview"
                        className="h-64 w-full bg-gray-100 object-contain"
                      />
                    )}

                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      disabled={submitLoading}
                      className="
                        absolute
                        right-2
                        top-2
                        rounded-full
                        bg-red-600
                        p-2
                        text-white
                        shadow
                        transition
                        hover:bg-red-700
                      "
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <div
                    className="
                      flex
                      flex-col
                      items-center
                      justify-center
                      py-10
                      text-gray-400
                    "
                  >
                    <div className="mb-3 flex items-center gap-3">
                      <ImageIcon size={40} />
                      <VideoIcon size={40} />
                    </div>

                    <p className="text-sm">No image or video selected</p>
                  </div>
                )}

                {/* UPLOAD */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={submitLoading}
                  className="
                    mt-4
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
                    dark:border-gray-700
                    dark:bg-gray-800
                    dark:text-gray-200
                    dark:hover:bg-gray-700
                  "
                >
                  <Upload size={24} className="mb-2" />

                  <span className="text-sm font-medium">
                    {imagePreview ? "Change Media" : "Upload Media"}
                  </span>

                  <span className="mt-1 text-xs text-gray-400">
                    JPG, PNG (max 10 MB) · MP4 (max 20 MB)
                  </span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,video/mp4"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* FOOTER */}
          <div
            className="
              flex
              items-center
              justify-end
              gap-3
              border-t
              border-gray-200
              pt-6
              dark:border-gray-700
            "
          >
            <button
              type="button"
              onClick={handleModalClose}
              disabled={submitLoading}
              className="
                rounded-xl
                border
                border-gray-300
                px-6
                py-3
                text-gray-700
                transition
                hover:bg-gray-100
                dark:border-gray-700
                dark:text-gray-200
                dark:hover:bg-gray-800
              "
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitLoading}
              className="
                rounded-xl
                bg-green-800
                px-6
                py-3
                font-medium
                text-white
                transition
                hover:bg-green-900
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >
              {submitLoading
                ? "Saving..."
                : isEdit
                  ? "Update Welcome"
                  : "Create Welcome"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}