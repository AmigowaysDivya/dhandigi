import { useCallback, useEffect, useRef, useState } from "react";

import { X, Upload, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../api/Urls";

const defaultForm = {
  title: "",
  description: "",
  amounts: [],
  defaultAmount: "",
  expiryDays: 0,
};

export default function GiftCardModal({
  open,
  onClose,
  isEdit,
  data,
  onSuccess,
}) {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [formData, setFormData] = useState(defaultForm);
  const [amountInput, setAmountInput] = useState("");
  const [submitLoading, setSubmitLoading] = useState(false);

  // ========================================
  // IMAGES
  // ========================================

  const [existingImages, setExistingImages] = useState([]);
  const [newImages, setNewImages] = useState([]);

  // ========================================
  // LOAD EDIT DATA
  // ========================================

  useEffect(() => {
    if (!open) {
      return;
    }

    // ----------------------------------------
    // EDIT
    // ----------------------------------------

    if (data) {
      setFormData({
        title: data.title || "",
        description: data.description || "",
        amounts: Array.isArray(data.amounts) ? data.amounts : [],
        defaultAmount: data.defaultAmount ?? "",
        expiryDays: data.expiryDays ?? 0,
      });

      // Existing images
      setExistingImages(Array.isArray(data.images) ? data.images : []);
    }

    // ----------------------------------------
    // CREATE
    // ----------------------------------------
    else {
      setFormData({
        ...defaultForm,
        amounts: [],
      });

      setExistingImages([]);
    }

    setNewImages([]);
    setAmountInput("");
  }, [data, open]);

  // ========================================
  // CLEANUP IMAGE PREVIEWS
  // ========================================

  useEffect(() => {
    return () => {
      newImages.forEach((image) => {
        URL.revokeObjectURL(image.preview);
      });
    };
  }, [newImages]);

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
  // IMAGE SELECT
  // ========================================

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) {
      return;
    }

    // ----------------------------------------
    // Maximum 10 total images
    // ----------------------------------------

    const totalImages = existingImages.length + newImages.length;
    if (totalImages + files.length > 10) {
      toast.error("You can upload a maximum of 10 images.");

      // Reset input
      e.target.value = "";

      return;
    }

    // ----------------------------------------
    // Validate images
    // ----------------------------------------

    const validFiles = [];

    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        toast.error(`${file.name} is not a valid image.`);
        continue;
      }

      // 10 MB
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`${file.name} exceeds the 10 MB limit.`);
        continue;
      }
      validFiles.push(file);
    }

    // ----------------------------------------
    // Add files
    // ----------------------------------------

    const imageObjects = validFiles.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));
    setNewImages((prev) => [...prev, ...imageObjects]);
    e.target.value = "";
  };

  // ========================================
  // REMOVE EXISTING IMAGE
  // ========================================

  const removeExistingImage = (index) => {
    setExistingImages((prev) =>
      prev.filter((_, imageIndex) => imageIndex !== index),
    );
  };

  // ========================================
  // REMOVE NEW IMAGE
  // ========================================

  const removeNewImage = (index) => {
    setNewImages((prev) => {
      const imageToRemove = prev[index];
      if (imageToRemove?.preview) {
        URL.revokeObjectURL(imageToRemove.preview);
      }
      return prev.filter((_, imageIndex) => imageIndex !== index);
    });
  };

  // ========================================
  // ADD AMOUNT
  // ========================================

  const handleAmountKeyDown = (e) => {
    if (e.key !== "Enter") {
      return;
    }
    e.preventDefault();
    const value = Number(amountInput);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Please enter a valid amount.");

      return;
    }

    if (formData.amounts.includes(value)) {
      toast.error("This amount has already been added.");

      return;
    }

    setFormData((prev) => ({
      ...prev,

      amounts: [...prev.amounts, value],
    }));

    setAmountInput("");
  };

  // ========================================
  // REMOVE AMOUNT
  // ========================================

  const removeAmount = (amount) => {
    setFormData((prev) => {
      const updatedAmounts = prev.amounts.filter((item) => item !== amount);

      let updatedDefault = prev.defaultAmount;

      if (Number(updatedDefault) === amount) {
        updatedDefault = "";
      }

      return {
        ...prev,
        amounts: updatedAmounts,
        defaultAmount: updatedDefault,
      };
    });
  };

  const getImageFileName = (image) => {
    if (!image) {
      return "";
    }

    // Already filename
    if (!image.startsWith("http://") && !image.startsWith("https://")) {
      return image;
    }

    try {
      const url = new URL(image);

      return decodeURIComponent(url.pathname.split("/").pop());
    } catch {
      return image.split("/").pop();
    }
  };

  // ========================================
  // SUBMIT CREATE / UPDATE
  // ========================================

  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();

      const token = localStorage.getItem("token");

      if (!token) {
        toast.error("Your session has expired. Please log in again.");
        localStorage.clear();
        navigate("/login");
        return;
      }

      // ----------------------------------------
      // Validation
      // ----------------------------------------

      if (!formData.title.trim()) {
        toast.error("Title is required.");
        return;
      }

      if (!formData.description.trim()) {
        toast.error("Description is required.");
        return;
      }

      const totalImages = existingImages.length + newImages.length;

      if (totalImages === 0) {
        toast.error("Please add at least one image.");
        return;
      }

      if (totalImages > 10) {
        toast.error("You can upload a maximum of 10 images.");
        return;
      }

      if (formData.amounts.length === 0) {
        toast.error("Please add at least one amount.");
        return;
      }

      const defaultAmount = Number(formData.defaultAmount);

      if (!Number.isFinite(defaultAmount) || defaultAmount <= 0) {
        toast.error("Please select a default amount.");
        return;
      }

      const expiryDays = Number(formData.expiryDays);

      if (!Number.isInteger(expiryDays) || expiryDays < 0) {
        toast.error("Expiry days must be a valid number.");
        return;
      }

      // ----------------------------------------
      // Submit
      // ----------------------------------------

      setSubmitLoading(true);

      try {
        const payload = new FormData();

        if (isEdit && data?.id) {
          payload.append("id", data.id);
        }

        payload.append("title", formData.title.trim());
        payload.append("description", formData.description.trim());
        payload.append("amounts", JSON.stringify(formData.amounts));
        payload.append("defaultAmount", defaultAmount);
        payload.append("expiryDays", expiryDays);
        const existingImageNames = existingImages.map(getImageFileName);
        payload.append("existingImages", JSON.stringify(existingImageNames));
        newImages.forEach((image) => {
          payload.append("images", image.file);
        });

        const response = await fetch(GetbaseUrl_Url("gift-card"), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: payload,
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Failed to save gift card.");
        }

        if (result.success) {
          toast.success(
            result.message ||
              (isEdit
                ? "Gift card updated successfully."
                : "Gift card created successfully."),
          );

          onSuccess();

          onClose();
        } else {
          toast.error(result.message || "Failed to save gift card.");
        }
      } catch (error) {
        console.error(error);

        toast.error(error.message || "Something went wrong.");
      } finally {
        setSubmitLoading(false);
      }
    },
    [
      formData,
      isEdit,
      data,
      existingImages,
      newImages,
      navigate,
      onSuccess,
      onClose,
    ],
  );

  // ========================================
  // CLOSE
  // ========================================

  const handleModalClose = () => {
    if (submitLoading) {
      return;
    }

    newImages.forEach((image) => {
      if (image.preview) {
        URL.revokeObjectURL(image.preview);
      }
    });

    setNewImages([]);
    onClose();
  };

  // ========================================
  // UI
  // ========================================

  if (!open) {
    return null;
  }

  const totalImageCount = existingImages.length + newImages.length;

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

          <div className="flex items-center justify-between border-b border-gray-200 pb-6 dark:border-slate-700">
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white">
              {isEdit ? "Edit Gift Card" : "Add Gift Card"}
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
                dark:hover:bg-slate-800
              "
            >
              <X size={24} className="text-gray-500 dark:text-slate-400" />
            </button>
          </div>

          {/* =================================
              FORM
          ================================== */}

          <div className="space-y-5">
            {/* =================================
                TITLE
            ================================== */}

            <div>
              <label className="mb-2 block text-sm font-medium">
                Title
                <span className="text-red-500"> *</span>
              </label>

              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="Gift Card Title"
                className="
                  w-full
                  rounded-xl
                  border
                  border-gray-200
                  bg-white
                  text-gray-900
                  placeholder:text-gray-400
                  dark:border-slate-600
                  dark:bg-slate-800
                  dark:text-slate-100
                  dark:placeholder:text-slate-500
                  px-4
                  py-3
                  outline-none
                  transition
                  focus:ring-2
                "
              />
            </div>

            {/* =================================
                DESCRIPTION
            ================================== */}

            <div>
              <label className="mb-2 block text-sm font-medium">
                Description
              </label>

              <textarea
                rows={4}
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Enter gift card description"
                className="
                  w-full
                  resize-y
                  rounded-xl
                  border
                  border-gray-200
                  bg-white
                  text-gray-900
                  placeholder:text-gray-400
                  dark:border-slate-600
                  dark:bg-slate-800
                  dark:text-slate-100
                  dark:placeholder:text-slate-500
                  px-4
                  py-3
                  outline-none
                  transition
                  focus:ring-2
                "
              />
            </div>

            {/* =================================
                IMAGES
            ================================== */}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="block text-sm font-medium">Images</label>

                <span className="text-xs text-gray-500">
                  {totalImageCount}/10
                </span>
              </div>

              <div
                className="
                  rounded-xl
                  border
                  border-gray-200
                  dark:border-slate-700
                  border-dashed
                  p-4
                "
              >
                {/* --------------------------------
                    IMAGE PREVIEWS
                --------------------------------- */}

                {totalImageCount > 0 && (
                  <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {/* Existing Images */}

                    {existingImages.map((image, index) => (
                      <div
                        key={`existing-${index}`}
                        className="
                            group
                            relative
                            overflow-hidden
                            rounded-xl
                            border
                            bg-gray-50 dark:border-slate-600 dark:bg-slate-800
                          "
                      >
                        <img
                          src={image}
                          alt={`Gift card ${index + 1}`}
                          className="
                              h-28
                              w-full
                              object-cover
                            "
                        />

                        <button
                          type="button"
                          onClick={() => removeExistingImage(index)}
                          disabled={submitLoading}
                          className="
                              absolute
                              right-1
                              top-1
                              rounded-full
                              bg-red-600
                              p-1
                              text-white
                              shadow
                              transition
                              hover:bg-red-700
                            "
                        >
                          <X size={14} />
                        </button>

                        <div
                          className="
                              absolute
                              bottom-0
                              left-0
                              right-0
                              bg-black/50
                              px-2
                              py-1
                              text-center
                              text-[10px]
                              text-white
                            "
                        >
                          Existing
                        </div>
                      </div>
                    ))}

                    {/* New Images */}

                    {newImages.map((image, index) => (
                      <div
                        key={`new-${index}`}
                        className="
                            relative
                            overflow-hidden
                            rounded-xl
                            border
                            bg-gray-50 dark:border-slate-600 dark:bg-slate-800
                          "
                      >
                        <img
                          src={image.preview}
                          alt={`New gift card ${index + 1}`}
                          className="
                              h-28
                              w-full
                              object-cover
                            "
                        />

                        <button
                          type="button"
                          onClick={() => removeNewImage(index)}
                          disabled={submitLoading}
                          className="
                              absolute
                              right-1
                              top-1
                              rounded-full
                              bg-red-600
                              p-1
                              text-white
                              shadow
                              transition
                              hover:bg-red-700
                            "
                        >
                          <X size={14} />
                        </button>

                        <div
                          className="
                              absolute
                              bottom-0
                              left-0
                              right-0
                              bg-black/50
                              px-2
                              py-1
                              text-center
                              text-[10px]
                              text-white
                            "
                        >
                          New
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* --------------------------------
                    UPLOAD BUTTON
                --------------------------------- */}

                {totalImageCount < 10 && (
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
                      dark:border-slate-600
                      dark:bg-slate-800
                      dark:text-slate-200
                      bg-gray-50
                      px-4
                      py-6
                      text-gray-600
                      transition
                      hover:bg-gray-100
                      dark:hover:bg-slate-700
                    "
                  >
                    <Upload size={24} className="mb-2" />

                    <span className="text-sm font-medium">Add Images</span>

                    <span className="mt-1 text-xs text-gray-400">
                      JPG, JPEG, PNG · Max 10 MB each
                    </span>
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png"
                  multiple
                  onChange={handleImageChange}
                  className="hidden"
                />

                {totalImageCount === 0 && (
                  <div className="mt-3 flex items-center justify-center gap-2 text-xs text-gray-400">
                    <ImageIcon size={14} />
                    No images selected
                  </div>
                )}
              </div>
            </div>

            {/* =================================
                AMOUNTS
            ================================== */}

            <div>
              <label className="mb-2 block text-sm font-medium">
                Amounts (Press Enter to add an amount)
                <span className="text-red-500"> *</span>
              </label>

              <div
                className="
                  min-h-[100px]
                  rounded-xl
                  border
                  border-gray-200
                  dark:border-slate-600
                  p-3
                  transition
                  focus-within:ring-2
                "
              >
                <div className="mb-2 flex flex-wrap gap-2">
                  {formData.amounts.map((amount) => (
                    <span
                      key={amount}
                      className="
                          inline-flex
                          items-center
                          gap-1
                          rounded-md
                          bg-blue-600
                          px-3
                          py-1.5
                          text-sm
                          font-medium
                          text-white
                        "
                    >
                      ₹{amount}
                      <button
                        type="button"
                        onClick={() => removeAmount(amount)}
                        className="
                            text-white/80
                            hover:text-white
                          "
                      >
                        ×
                      </button>
                    </span>
                  ))}

                  <input
                    type="text"
                    inputMode="numeric"
                    value={amountInput}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "");
                      setAmountInput(value);
                    }}
                    onKeyDown={handleAmountKeyDown}
                    placeholder="Add amount"
                    className="
                      min-w-[120px]
                      flex-1
                      border-none
                      bg-transparent
                      py-1
                      text-sm
                      text-gray-900
                      outline-none
                      placeholder:text-gray-400
                      dark:text-slate-100
                      dark:placeholder:text-slate-500
                    "
                  />
                </div>
              </div>
            </div>

            {/* =================================
                DEFAULT AMOUNT
            ================================== */}

            <div>
              <label className="mb-2 block text-sm font-medium">
                Default Amount
                <span className="text-red-500"> *</span>
              </label>

              <input
                type="text"
                inputMode="numeric"
                name="defaultAmount"
                value={formData.defaultAmount}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, "");

                  setFormData((prev) => ({
                    ...prev,
                    defaultAmount: value,
                  }));
                }}
                placeholder="Enter default amount"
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

            {/* =================================
                EXPIRY DAYS
            ================================== */}

            <div>
              <label className="mb-2 block text-sm font-medium">
                Expiry Days
                <span className="text-red-500"> *</span>
              </label>

              <input
                type="text"
                inputMode="numeric"
                name="expiryDays"
                value={formData.expiryDays}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, "");

                  setFormData((prev) => ({
                    ...prev,
                    expiryDays: value,
                  }));
                }}
                placeholder="Enter expiry days"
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

              <p className="mt-1.5 text-xs text-slate-400">
                Enter 0 if the gift card has no expiry.
              </p>
            </div>
          </div>

          {/* =================================
              FOOTER
          ================================== */}

          <div className="flex justify-end gap-3 border-t border-gray-200 pt-6 dark:border-slate-700">
            <button
              type="button"
              onClick={handleModalClose}
              disabled={submitLoading}
              className="
                rounded-xl
                border
                border-gray-300
                dark:border-slate-600
                px-8
                py-3
                font-medium
                text-gray-700
                dark:text-slate-200
                transition
                hover:bg-gray-50
                dark:hover:bg-slate-800
                disabled:opacity-50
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
