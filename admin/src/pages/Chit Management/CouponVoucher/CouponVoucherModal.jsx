import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { X, Upload, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../../api/Urls";
import ToggleSwitch from "../../../components/ui/ToggleSwitch";

// CKEditor
import { CKEditor } from "@ckeditor/ckeditor5-react";
import {
  ClassicEditor,
  Essentials,
  Paragraph,
  Bold,
  Italic,
  Link,
  List,
  Heading,
} from "ckeditor5";

import "ckeditor5/ckeditor5.css";

// ========================================
// DEFAULT FORM
// ========================================

const defaultForm = {
  title: "",
  price: "",
  description: "",
  status: 0,
};

export default function CouponVoucherModal({
  open,
  onClose,
  isEdit,
  data,
  onSuccess,
}) {
  const navigate = useNavigate();

  const fileInputRef = useRef(null);

  const [formData, setFormData] =
    useState(defaultForm);

  const [submitLoading, setSubmitLoading] =
    useState(false);

  // ========================================
  // IMAGE
  // ========================================

  const [existingImage, setExistingImage] =
    useState(null);

  const [newImage, setNewImage] =
    useState(null);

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

        price:
          data.price ?? "",

        description:
          data.description || "",

        status:
          Number(data.status ?? 0),
      });

      setExistingImage(
        data.image || null
      );
    }

    // ----------------------------------------
    // CREATE
    // ----------------------------------------

    else {
      setFormData({
        ...defaultForm,
      });

      setExistingImage(null);
    }

    setNewImage(null);
  }, [data, open]);

  // ========================================
  // CLEANUP IMAGE PREVIEW
  // ========================================

  useEffect(() => {
    return () => {
      if (newImage?.preview) {
        URL.revokeObjectURL(
          newImage.preview
        );
      }
    };
  }, [newImage]);

  // ========================================
  // INPUT CHANGE
  // ========================================

  const handleChange = (e) => {
    const {
      name,
      value,
    } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ========================================
  // IMAGE SELECT
  // ========================================

  const handleImageChange = (e) => {
    const file =
      e.target.files?.[0];

    if (!file) {
      return;
    }

    // ----------------------------------------
    // Validate image
    // ----------------------------------------

    if (!file.type.startsWith("image/")) {
      toast.error(
        "Please select a valid image."
      );

      e.target.value = "";

      return;
    }

    // ----------------------------------------
    // 10 MB
    // ----------------------------------------

    if (
      file.size >
      10 * 1024 * 1024
    ) {
      toast.error(
        "Image size must be less than 10 MB."
      );

      e.target.value = "";

      return;
    }

    // ----------------------------------------
    // Remove previous preview
    // ----------------------------------------

    if (newImage?.preview) {
      URL.revokeObjectURL(
        newImage.preview
      );
    }

    // ----------------------------------------
    // Set new image
    // ----------------------------------------

    setNewImage({
      file,
      preview:
        URL.createObjectURL(file),
    });

    // Allow selecting same image again
    e.target.value = "";
  };

  // ========================================
  // REMOVE EXISTING IMAGE
  // ========================================

  const removeExistingImage = () => {
    setExistingImage(null);
  };

  // ========================================
  // REMOVE NEW IMAGE
  // ========================================

  const removeNewImage = () => {
    if (newImage?.preview) {
      URL.revokeObjectURL(
        newImage.preview
      );
    }

    setNewImage(null);
  };

  // ========================================
  // SUBMIT CREATE / UPDATE
  // ========================================

  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();

     const token = localStorage.getItem("token");

      if (!token) {
        toast.error(
          "Your session has expired. Please log in again."
        );

        localStorage.clear();

        navigate("/login");

        return;
      }

      // ========================================
      // VALIDATION
      // ========================================

      if (!formData.title.trim()) {
        toast.error(
          "Title is required."
        );

        return;
      }

      const price = Number(
        formData.price
      );

      if (
        formData.price === "" ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        toast.error(
          "Please enter a valid price."
        );

        return;
      }

      // ========================================
      // SUBMIT
      // ========================================

      setSubmitLoading(true);

      try {
        const payload =
          new FormData();

        // ----------------------------------------
        // ID
        // ----------------------------------------

        if (
          isEdit &&
          data?.id
        ) {
          payload.append(
            "id",
            data.id
          );
        }

        // ----------------------------------------
        // FIELDS
        // ----------------------------------------

        payload.append(
          "title",
          formData.title.trim()
        );

        payload.append(
          "price",
          price
        );

        payload.append(
          "description",
          formData.description || ""
        );

        payload.append(
          "status",
          Number(formData.status)
        );

        // ----------------------------------------
        // IMAGE
        // ----------------------------------------

        if (newImage?.file) {
          payload.append(
            "image",
            newImage.file
          );
        }

        // ----------------------------------------
        // API
        // ----------------------------------------

        const response =
          await fetch(
            GetbaseUrl_Url(
              "coupon-voucher"
            ),
            {
              method: "POST",

              headers: {
                Authorization:
                  `Bearer ${token}`,
              },

              body: payload,
            }
          );

        const result =
          await response.json();

        if (!response.ok) {
          throw new Error(
            result.message ||
            "Failed to save coupon voucher."
          );
        }

        if (result.success) {
          toast.success(
            result.message ||
            (isEdit
              ? "Coupon voucher updated successfully."
              : "Coupon voucher created successfully.")
          );

          onSuccess();

          onClose();
        } else {
          toast.error(
            result.message ||
            "Failed to save coupon voucher."
          );
        }
      } catch (error) {
        console.error(error);

        toast.error(
          error.message ||
          "Something went wrong."
        );
      } finally {
        setSubmitLoading(false);
      }
    },
    [
      formData,
      isEdit,
      data,
      newImage,
      navigate,
      onSuccess,
      onClose,
    ]
  );

  // ========================================
  // CLOSE
  // ========================================

  const handleModalClose = () => {
    if (submitLoading) {
      return;
    }

    if (newImage?.preview) {
      URL.revokeObjectURL(
        newImage.preview
      );
    }

    setNewImage(null);

    onClose();
  };

  // ========================================
  // UI
  // ========================================

  if (!open) {
    return null;
  }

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
        "
        onClick={(e) =>
          e.stopPropagation()
        }
      >

        <form
          onSubmit={handleSubmit}
          className="space-y-6 p-8"
        >

          {/* =================================
              HEADER
          ================================== */}

          <div className="flex items-center justify-between border-b pb-6">

            <h3 className="text-2xl font-bold text-gray-900">
              {isEdit
                ? "Edit Coupon Voucher"
                : "Add Coupon Voucher"}
            </h3>

            <button
              type="button"
              onClick={
                handleModalClose
              }
              disabled={
                submitLoading
              }
              className="
                rounded-xl
                p-2
                transition
                hover:bg-gray-100
              "
            >
              <X
                size={24}
                className="text-gray-500"
              />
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

                <span className="text-red-500">
                  {" "}*
                </span>

              </label>

              <input
                type="text"
                name="title"
                value={
                  formData.title
                }
                onChange={
                  handleChange
                }
                placeholder="Coupon Voucher Title"
                className="
                  w-full
                  rounded-xl
                  border
                  px-4
                  py-3
                  outline-none
                  transition
                  focus:ring-2
                "
              />

            </div>

            {/* =================================
                PRICE
            ================================== */}

            <div>

              <label className="mb-2 block text-sm font-medium">

                Price

                <span className="text-red-500">
                  {" "}*
                </span>

              </label>

              <input
                type="number"
                name="price"
                min="0"
                step="0.01"
                value={
                  formData.price
                }
                onChange={
                  handleChange
                }
                placeholder="Enter price"
                className="
                  w-full
                  rounded-xl
                  border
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

              <div className="overflow-hidden rounded-xl border">

                <CKEditor
                  editor={
                    ClassicEditor
                  }
                  config={{
                    licenseKey:
                      "GPL",

                    plugins: [
                      Essentials,
                      Paragraph,
                      Bold,
                      Italic,
                      Link,
                      List,
                      Heading,
                    ],

                    toolbar: [
                      "undo",
                      "redo",
                      "|",
                      "heading",
                      "|",
                      "bold",
                      "italic",
                      "|",
                      "link",
                      "|",
                      "bulletedList",
                      "numberedList",
                    ],
                  }}
                  data={
                    formData.description
                  }
                  onChange={(
                    event,
                    editor
                  ) => {
                    const data =
                      editor.getData();

                    setFormData(
                      (prev) => ({
                        ...prev,
                        description:
                          data,
                      })
                    );
                  }}
                />

              </div>

            </div>

            {/* =================================
                IMAGE
            ================================== */}

            <div>

              <div className="mb-2 flex items-center justify-between">

                <label className="block text-sm font-medium">
                  Image
                </label>

              </div>

              <div
                className="
                  rounded-xl
                  border
                  border-dashed
                  p-4
                "
              >

                {/* --------------------------------
                    IMAGE PREVIEW
                --------------------------------- */}

                {(existingImage ||
                  newImage) && (

                    <div className="mb-4">

                      <div
                        className="
                        relative
                        w-fit
                        overflow-hidden
                        rounded-xl
                        border
                        bg-gray-50
                      "
                      >

                        <img
                          src={
                            newImage?.preview ||
                            existingImage
                          }
                          alt="Coupon Voucher"
                          className="
                          h-40
                          w-40
                          object-cover
                        "
                        />

                        <button
                          type="button"
                          onClick={
                            newImage
                              ? removeNewImage
                              : removeExistingImage
                          }
                          disabled={
                            submitLoading
                          }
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
                          {newImage
                            ? "New"
                            : "Existing"}
                        </div>

                      </div>

                    </div>

                  )}

                {/* --------------------------------
                    UPLOAD BUTTON
                --------------------------------- */}

                {!newImage && (
                  <button
                    type="button"
                    onClick={() =>
                      fileInputRef.current?.click()
                    }
                    disabled={
                      submitLoading
                    }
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
                    "
                  >

                    <Upload
                      size={24}
                      className="mb-2"
                    />

                    <span className="text-sm font-medium">
                      {existingImage
                        ? "Change Image"
                        : "Add Image"}
                    </span>

                    <span className="mt-1 text-xs text-gray-400">
                      JPG, JPEG, PNG · Max 10 MB
                    </span>

                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="
                    image/jpeg,
                    image/jpg,
                    image/png
                  "
                  onChange={
                    handleImageChange
                  }
                  className="hidden"
                />

                {!existingImage &&
                  !newImage && (

                    <div className="mt-3 flex items-center justify-center gap-2 text-xs text-gray-400">

                      <ImageIcon
                        size={14}
                      />

                      No image selected

                    </div>

                  )}

              </div>

            </div>

            {/* =================================
                STATUS
            ================================== */}

            <div>
              <label className="mb-2 block text-sm font-medium">
                Status
              </label>

              <ToggleSwitch
                label=""
                leftLabel="Unpublish"
                rightLabel="Publish"
                checked={
                  Number(formData.status) === 0
                }
                onChange={(checked) => {
                  setFormData((prev) => ({
                    ...prev,
                    status: checked ? "0" : "1",
                  }));
                }}
              />
            </div>

          </div>

          {/* =================================
              FOOTER
          ================================== */}

          <div className="flex justify-end gap-3 border-t pt-6">

            <button
              type="button"
              onClick={
                handleModalClose
              }
              disabled={
                submitLoading
              }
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
              "
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={
                submitLoading
              }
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

              ) : (

                isEdit
                  ? "Update"
                  : "Save"

              )}

            </button>

          </div>

        </form>

      </div>
    </div>
  );
}