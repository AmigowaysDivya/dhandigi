import { useEffect, useRef, useState } from "react";

import {
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Star,
} from "lucide-react";

import { toast } from "sonner";

import {
  GetbaseUrl_Url,
  baseUrl,
} from "../../../api/Urls";


// ======================================================
// FIELD
// ======================================================

function Field({
  label,
  required,
  hint,
  children,
}) {
  return (
    <div className="flex flex-col gap-1.5">

      <label
        className="
          text-[11px]
          font-semibold
          uppercase
          tracking-widest
          text-gray-500
        "
      >
        {label}

        {required && (
          <span className="text-red-500">
            {" "}*
          </span>
        )}

      </label>

      {children}

      {hint && (
        <p className="text-[11px] text-gray-400">
          {hint}
        </p>
      )}

    </div>
  );
}


// ======================================================
// INPUT
// ======================================================

function Input({
  className = "",
  ...props
}) {
  return (
    <input
      {...props}
      className={`
        h-9
        w-full
        rounded-lg
        border
        border-gray-200
        bg-gray-50
        px-3
        text-sm
        focus:outline-none
        focus:ring-2
        focus:ring-green-500/40
        focus:border-green-500
        disabled:opacity-50
        transition
        ${className}
      `}
    />
  );
}


// ======================================================
// TEXTAREA
// ======================================================

function TextArea({
  className = "",
  ...props
}) {
  return (
    <textarea
      {...props}
      className={`
        min-h-[120px]
        w-full
        rounded-lg
        border
        border-gray-200
        bg-gray-50
        px-3
        py-2.5
        text-sm
        resize-y
        focus:outline-none
        focus:ring-2
        focus:ring-green-500/40
        focus:border-green-500
        disabled:opacity-50
        transition
        ${className}
      `}
    />
  );
}


// ======================================================
// SELECT
// ======================================================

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
      onChange={(e) =>
        onChange(e.target.value)
      }
      className={`
        h-9
        w-full
        rounded-lg
        border
        border-gray-200
        bg-gray-50
        px-3
        text-sm
        focus:outline-none
        focus:ring-2
        focus:ring-green-500/40
        focus:border-green-500
        disabled:opacity-50
        transition
        ${className}
      `}
    >
      {options.map((option) => (
        <option
          key={option.value}
          value={option.value}
        >
          {option.label}
        </option>
      ))}
    </select>
  );
}


// ======================================================
// IMAGE URL
// ======================================================

function getImageUrl(url) {
  if (!url) return "";

  if (
    url.startsWith("http://") ||
    url.startsWith("https://")
  ) {
    return url;
  }

  return `${baseUrl}${
    url.startsWith("/") ? "" : "/"
  }${url}`;
}


// ======================================================
// REVIEW FORM
// ======================================================

export default function ReviewForm({
  isEdit = false,
  data,
  onClose,
  onSuccess,
}) {
  const [reviewTitle, setReviewTitle] =
    useState("");

  const [rating, setRating] =
    useState(5);

  const [name, setName] =
    useState("");

  const [reviewerPosition, setReviewerPosition] =
    useState("");

  const [reviewerAddress, setReviewerAddress] =
    useState("");

  const [reviewContent, setReviewContent] =
    useState("");

  const [status, setStatus] =
    useState(true);

  const [imageFile, setImageFile] =
    useState(null);

  const [existingImage, setExistingImage] =
    useState("");

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState(null);

  const fileInputRef =
    useRef(null);


  // ====================================================
  // LOAD DATA FOR EDIT
  // ====================================================

  useEffect(() => {
    setError(null);
    setImageFile(null);

    if (isEdit && data) {

      setReviewTitle(
        data.review_title || ""
      );

      setRating(
        Number(data.rating) || 5
      );

      setName(
        data.name || ""
      );

      setReviewerPosition(
        data.reviewer_position || ""
      );

      setReviewerAddress(
        data.reviewer_address || ""
      );

      setReviewContent(
        data.review_content || ""
      );

      setStatus(
        data.status === true ||
        data.status === "true" ||
        data.status === 1 ||
        data.status === "1"
      );

      setExistingImage(
        data.user_image_url || ""
      );

    } else {

      setReviewTitle("");
      setRating(5);
      setName("");
      setReviewerPosition("");
      setReviewerAddress("");
      setReviewContent("");
      setStatus(true);
      setExistingImage("");
      setImageFile(null);

    }

  }, [isEdit, data]);


  // ====================================================
  // IMAGE SELECT
  // ====================================================

  const handleImageChange = (e) => {

    const file =
      e.target.files?.[0];

    if (!file) return;


    if (!file.type.startsWith("image/")) {

      setError(
        "Only image files are allowed."
      );

      return;
    }


    // 100 MB
    if (
      file.size >
      100 * 1024 * 1024
    ) {

      setError(
        "Image size must be less than 100MB."
      );

      return;
    }


    setError(null);
    setImageFile(file);

  };


  // ====================================================
  // RATING
  // ====================================================

  const handleRating = (value) => {
    setRating(value);
    setError(null);
  };


  // ====================================================
  // SUBMIT
  // ====================================================

  const handleSubmit = async (e) => {

    e.preventDefault();

    setSaving(true);
    setError(null);


    // --------------------------------------------------
    // VALIDATION
    // --------------------------------------------------

    if (!reviewTitle.trim()) {

      setError(
        "Review title is required."
      );

      setSaving(false);

      return;
    }


    if (
      !Number.isInteger(Number(rating)) ||
      Number(rating) < 1 ||
      Number(rating) > 5
    ) {

      setError(
        "Rating must be between 1 and 5."
      );

      setSaving(false);

      return;
    }


    if (!name.trim()) {

      setError(
        "Name is required."
      );

      setSaving(false);

      return;
    }


    if (!reviewerPosition.trim()) {

      setError(
        "Reviewer position is required."
      );

      setSaving(false);

      return;
    }


    if (!reviewContent.trim()) {

      setError(
        "Review content is required."
      );

      setSaving(false);

      return;
    }


    // --------------------------------------------------
    // TOKEN
    // --------------------------------------------------

    const token =
      localStorage.getItem("token");


    // --------------------------------------------------
    // FORM DATA
    // --------------------------------------------------

    const formData =
      new FormData();


    if (isEdit) {

      formData.append(
        "id",
        String(data.id)
      );

    }


    formData.append(
      "review_title",
      reviewTitle.trim()
    );

    formData.append(
      "rating",
      String(rating)
    );

    formData.append(
      "name",
      name.trim()
    );

    formData.append(
      "reviewer_position",
      reviewerPosition.trim()
    );

    formData.append(
      "reviewer_address",
      reviewerAddress.trim()
    );

    formData.append(
      "review_content",
      reviewContent.trim()
    );

    formData.append(
      "status",
      status ? "true" : "false"
    );


    // --------------------------------------------------
    // IMAGE
    // --------------------------------------------------

    if (imageFile) {

      formData.append(
        "user_image",
        imageFile
      );

    }


    // --------------------------------------------------
    // ENDPOINT
    // --------------------------------------------------

    const endpoint = isEdit
      ? "review-update"
      : "review-add";


    try {

      const headers = {};

      if (token) {
        headers["Authorization"] =
          `Bearer ${token}`;
      }


      const response =
        await fetch(
          GetbaseUrl_Url(endpoint),
          {
            method: "POST",
            headers,
            body: formData,
          }
        );


      const json =
        await response.json();


      if (
        !response.ok ||
        !json.success
      ) {

        throw new Error(
          json?.message ||
          "Failed to save review."
        );

      }


      toast.success(
        isEdit
          ? "Review updated successfully."
          : "Review created successfully."
      );


      onSuccess?.();

      onClose?.();

    } catch (error) {

      console.error(
        "Save review error:",
        error
      );

      setError(
        error.message ||
        "Something went wrong. Please try again."
      );

    } finally {

      setSaving(false);

    }

  };


  // ====================================================
  // UI
  // ====================================================

  return (
    <>

      {/* HEADER */}

      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">

        <div>

          <h2 className="text-3xl font-bold text-green-800">
            {isEdit
              ? "Edit Review"
              : "Add Review"}
          </h2>

          <p className="text-sm text-gray-400 mt-1">
            {isEdit
              ? "Update the review details."
              : "Create a new customer review."}
          </p>

        </div>


        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="
            h-9
            px-4
            rounded-lg
            border
            border-gray-200
            hover:bg-gray-50
            text-gray-600
            text-sm
            flex
            items-center
            gap-2
            transition
            disabled:opacity-50
          "
        >
          <X size={15} />
          Back
        </button>

      </div>


      {/* FORM CARD */}

      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">

        {/* FORM HEADER */}

        <div className="px-5 py-4 border-b border-gray-100">

          <h3 className="text-sm font-semibold text-gray-800">
            Review Information
          </h3>

          <p className="text-[11px] text-gray-400 mt-0.5">
            Fill in all required review details.
          </p>

        </div>


        {/* FORM */}

        <form
          onSubmit={handleSubmit}
          className="p-5 flex flex-col gap-5"
        >

          {/* TITLE */}

          <Field
            label="Review Title"
            required
          >

            <Input
              type="text"
              value={reviewTitle}
              onChange={(e) =>
                setReviewTitle(
                  e.target.value
                )
              }
              placeholder="Enter review title"
              disabled={saving}
              required
            />

          </Field>


          {/* RATING */}

          <Field
            label="Rating"
            required
          >

            <div className="flex items-center gap-2">

              {[1, 2, 3, 4, 5].map(
                (star) => (

                  <button
                    key={star}
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      handleRating(star)
                    }
                    className="
                      p-1
                      rounded-md
                      hover:bg-yellow-50
                      transition
                    "
                  >

                    <Star
                      size={24}
                      className={
                        star <= rating
                          ? "fill-yellow-400 text-yellow-400"
                          : "text-gray-300"
                      }
                    />

                  </button>

                )
              )}

              <span className="text-sm font-medium text-gray-600 ml-2">
                {rating} / 5
              </span>

            </div>

          </Field>


          {/* NAME + POSITION */}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            <Field
              label="Reviewer Name"
              required
            >

              <Input
                type="text"
                value={name}
                onChange={(e) =>
                  setName(e.target.value)
                }
                placeholder="Enter reviewer name"
                disabled={saving}
                required
              />

            </Field>


            <Field
              label="Reviewer Position"
              required
            >

              <Input
                type="text"
                value={reviewerPosition}
                onChange={(e) =>
                  setReviewerPosition(
                    e.target.value
                  )
                }
                placeholder="e.g. Business Owner"
                disabled={saving}
                required
              />

            </Field>

          </div>


          {/* ADDRESS */}

          <Field
            label="Reviewer Address"
            hint="Optional"
          >

            <Input
              type="text"
              value={reviewerAddress}
              onChange={(e) =>
                setReviewerAddress(
                  e.target.value
                )
              }
              placeholder="Enter reviewer address"
              disabled={saving}
            />

          </Field>


          {/* REVIEW CONTENT */}

          <Field
            label="Review Content"
            required
          >

            <TextArea
              value={reviewContent}
              onChange={(e) =>
                setReviewContent(
                  e.target.value
                )
              }
              placeholder="Enter customer review..."
              disabled={saving}
              required
            />

          </Field>


          {/* IMAGE */}

          <Field
            label="Reviewer Image"
            hint="Optional. JPG, PNG, WEBP etc."
          >

            <div className="border border-gray-200 rounded-xl p-4 bg-gray-50">

              <div className="flex flex-col md:flex-row gap-4">

                {/* CURRENT IMAGE */}

                <div className="flex-none">

                  {existingImage ? (

                    <img
                      src={getImageUrl(
                        existingImage
                      )}
                      alt="Current reviewer"
                      className="
                        h-24
                        w-24
                        rounded-xl
                        object-cover
                        border
                        border-gray-200
                        bg-white
                      "
                    />

                  ) : imageFile ? (

                    <img
                      src={URL.createObjectURL(
                        imageFile
                      )}
                      alt="Selected reviewer"
                      className="
                        h-24
                        w-24
                        rounded-xl
                        object-cover
                        border
                        border-gray-200
                        bg-white
                      "
                    />

                  ) : (

                    <div
                      className="
                        h-24
                        w-24
                        rounded-xl
                        border
                        border-dashed
                        border-gray-300
                        bg-white
                        flex
                        flex-col
                        items-center
                        justify-center
                        text-gray-400
                      "
                    >
                      <Upload size={20} />

                      <span className="text-[10px] mt-1">
                        No Image
                      </span>
                    </div>

                  )}

                </div>


                {/* UPLOAD */}

                <div className="flex-1">

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={
                      handleImageChange
                    }
                    className="
                      text-xs
                      text-gray-600
                      file:mr-3
                      file:py-2
                      file:px-3
                      file:rounded-lg
                      file:border-0
                      file:text-xs
                      file:font-semibold
                      file:bg-green-100
                      file:text-green-800
                      hover:file:bg-green-200
                    "
                    disabled={saving}
                  />

                  <p className="text-[10px] text-gray-400 mt-2">
                    {isEdit
                      ? "Select a new image only if you want to replace the current image."
                      : "Upload an image for the reviewer."}
                  </p>

                </div>

              </div>

            </div>

          </Field>


          {/* STATUS */}

          <Field
            label="Status"
            required
          >

            <Select
              value={
                status
                  ? "published"
                  : "unpublished"
              }
              onChange={(value) =>
                setStatus(
                  value === "published"
                )
              }
              disabled={saving}
              options={[
                {
                  value: "published",
                  label: "Published",
                },
                {
                  value: "unpublished",
                  label: "Unpublished",
                },
              ]}
            />

          </Field>


          {/* ERROR */}

          {error && (

            <div
              className="
                flex
                items-center
                gap-2
                text-xs
                text-red-600
                bg-red-50
                border
                border-red-200
                rounded-lg
                px-3
                py-2.5
              "
            >

              <AlertTriangle
                size={14}
                className="flex-none"
              />

              <span>
                {error}
              </span>

            </div>

          )}


          {/* FOOTER */}

          <div
            className="
              flex
              items-center
              gap-2
              pt-4
              border-t
              border-gray-100
            "
          >

            <button
              type="submit"
              disabled={saving}
              className="
                flex
                items-center
                gap-1.5
                h-9
                px-5
                rounded-lg
                text-sm
                font-semibold
                bg-green-800
                hover:bg-green-900
                text-white
                disabled:opacity-50
                transition
              "
            >

              {saving ? (
                <Loader2
                  size={14}
                  className="animate-spin"
                />
              ) : (
                <CheckCircle2 size={14} />
              )}

              {isEdit
                ? "Save Changes"
                : "Create Review"}

            </button>


            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="
                flex
                items-center
                gap-1.5
                h-9
                px-5
                rounded-lg
                text-sm
                border
                border-gray-200
                hover:bg-gray-50
                text-gray-600
                disabled:opacity-50
                transition
              "
            >

              <X size={14} />

              Cancel

            </button>

          </div>

        </form>

      </div>

    </>
  );
}