import { useEffect, useState } from "react";
import { X, Upload } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";

// ========================================
// CONSTANTS
// ========================================

const ORDER_OPTIONS = [
  { value: "none", label: "None" },
  { value: "prefix", label: "Prefix" },
  { value: "autoincrementnumber", label: "Auto Increment Number" },
  { value: "date-month-year", label: "Date-Month-Year" },
  { value: "suffix", label: "Suffix" },
];

const SEPARATOR_OPTIONS = [
  { value: "NONE", label: "None" },
  { value: "-", label: "-" },
  { value: "/", label: "/" },
  { value: "_", label: "_" },
];

const DEFAULT_FORMAT = ["none", "none", "none", "none"];
const DEFAULT_SEPARATORS = ["NONE", "NONE", "NONE", "NONE"];
const ORDINALS = ["First", "Second", "Third", "Fourth"];

const TABS = [
  { id: "order", label: "Order Format" },
  { id: "invoice", label: "Invoice" },
  { id: "passbook", label: "Passbook" },
];

const LABEL_CLASS = "mb-2 block text-sm font-medium text-gray-700";

const INPUT_CLASS =
  "w-full rounded-lg border border-gray-300 px-4 py-2.5 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-100";

const SELECT_CLASS = `${INPUT_CLASS} bg-white`;

const TEXTAREA_CLASS = `${INPUT_CLASS} resize-none py-3`;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

// ========================================
// HELPERS
// ========================================

const parseJsonArray = (value) => {
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch (error) {
      return null;
    }
  }

  return value;
};

const getTodayDate = () => {
  const today = new Date();

  const day = String(today.getDate()).padStart(2, "0");
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const year = String(today.getFullYear()).slice(-2);

  return `${day}${month}${year}`;
};

// ========================================
// IMAGE UPLOAD COMPONENT
// (defined outside the modal so it is not
// re-created on every render)
// ========================================

function ImageUploadBox({
  label,
  file,
  preview,
  onChange,
  disabled = false,
  required = false,
}) {
  return (
    <div>
      <label className={LABEL_CLASS}>
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>

      <label className="flex min-h-[170px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-4 transition hover:border-green-500 hover:bg-green-50">
        {preview ? (
          <div className="flex w-full flex-col items-center gap-3">
            <img
              src={preview}
              alt={label}
              className="max-h-32 max-w-full rounded-lg object-contain"
            />

            <span className="rounded-lg bg-green-800 px-4 py-2 text-sm font-medium text-white">
              Change Image
            </span>
          </div>
        ) : (
          <>
            <Upload size={28} className="mb-2 text-gray-400" />

            <span className="text-sm font-medium text-gray-600">
              Click to upload
            </span>

            <span className="mt-1 text-xs text-gray-400">
              JPG, JPEG, PNG or WEBP
            </span>
          </>
        )}

        <input
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          className="hidden"
          disabled={disabled}
          onChange={onChange}
        />
      </label>

      {file && (
        <p className="mt-2 truncate text-xs text-gray-500">
          Selected: {file.name}
        </p>
      )}
    </div>
  );
}

// ========================================
// MAIN COMPONENT
// ========================================

export default function ChitOrderPrefixModal({
  open,
  onClose,
  isEdit,
  data,
  onSuccess,
}) {
  // ========================================
  // TABS
  // ========================================

  const [activeTab, setActiveTab] = useState("order");

  // ========================================
  // ORDER FORMAT FORM
  // ========================================

  const [title, setTitle] = useState("");
  const [value, setValue] = useState("");
  const [prefix, setPrefix] = useState("");
  const [startingNumber, setStartingNumber] = useState("");
  const [suffix, setSuffix] = useState("");

  const [orderFormat, setOrderFormat] = useState(DEFAULT_FORMAT);
  const [orderSeparators, setOrderSeparators] = useState(DEFAULT_SEPARATORS);

  // ========================================
  // INVOICE FORM
  // ========================================

  const [invoiceColor, setInvoiceColor] = useState("#008000");

  const [invoiceLogo, setInvoiceLogo] = useState(null);
  const [watermarkLogo, setWatermarkLogo] = useState(null);

  const [existingInvoiceLogo, setExistingInvoiceLogo] = useState("");
  const [existingWatermarkLogo, setExistingWatermarkLogo] = useState("");

  const [signatureId, setSignatureId] = useState("");
  const [signatures, setSignatures] = useState([]);
  const [signatureLoading, setSignatureLoading] = useState(false);

  const [showPaymentStatusWatermark, setShowPaymentStatusWatermark] =
    useState(false);

  const [termsAndCondition, setTermsAndCondition] = useState("");
  const [notes, setNotes] = useState("");

  // ========================================
  // PASSBOOK FORM
  // ========================================

  const [passbookFront, setPassbookFront] = useState(null);
  const [passbookBack, setPassbookBack] = useState(null);

  const [existingPassbookFront, setExistingPassbookFront] = useState("");
  const [existingPassbookBack, setExistingPassbookBack] = useState("");

  // ========================================
  // FILE PREVIEWS
  // ========================================

  const [invoiceLogoPreview, setInvoiceLogoPreview] = useState("");
  const [watermarkLogoPreview, setWatermarkLogoPreview] = useState("");
  const [passbookFrontPreview, setPassbookFrontPreview] = useState("");
  const [passbookBackPreview, setPassbookBackPreview] = useState("");

  // ========================================
  // LOADING
  // ========================================

  const [loading, setLoading] = useState(false);

  const [isInvoice, setIsInvoice] = useState(false);

  // ========================================
  // FILE PREVIEW EFFECTS
  // ========================================

  useEffect(() => {
    if (!invoiceLogo) {
      setInvoiceLogoPreview(existingInvoiceLogo || "");
      return;
    }

    const url = URL.createObjectURL(invoiceLogo);
    setInvoiceLogoPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [invoiceLogo, existingInvoiceLogo]);

  useEffect(() => {
    if (!watermarkLogo) {
      setWatermarkLogoPreview(existingWatermarkLogo || "");
      return;
    }

    const url = URL.createObjectURL(watermarkLogo);
    setWatermarkLogoPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [watermarkLogo, existingWatermarkLogo]);

  useEffect(() => {
    if (!passbookFront) {
      setPassbookFrontPreview(existingPassbookFront || "");
      return;
    }

    const url = URL.createObjectURL(passbookFront);
    setPassbookFrontPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [passbookFront, existingPassbookFront]);

  useEffect(() => {
    if (!passbookBack) {
      setPassbookBackPreview(existingPassbookBack || "");
      return;
    }

    const url = URL.createObjectURL(passbookBack);
    setPassbookBackPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [passbookBack, existingPassbookBack]);

  // ========================================
  // FETCH SIGNATURES
  // ========================================

  const fetchSignatures = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      return;
    }

    setSignatureLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("signature/list"), {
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

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.message || "Failed to fetch signatures.");
      }

      let signatureData = [];

      if (Array.isArray(result?.data)) {
        signatureData = result.data;
      } else if (Array.isArray(result?.data?.data)) {
        signatureData = result.data.data;
      } else if (Array.isArray(result?.signatures)) {
        signatureData = result.signatures;
      }

      setSignatures(signatureData);
    } catch (error) {
      console.error("Signature List Error:", error);

      setSignatures([]);

      toast.error(error.message || "Failed to load signatures.");
    } finally {
      setSignatureLoading(false);
    }
  };

  // ========================================
  // RESET FORM
  // ========================================

  const resetForm = () => {
    setActiveTab("order");

    // Order
    setTitle("");
    setValue("");
    setPrefix("");
    setStartingNumber("");
    setSuffix("");
    setOrderSeparators(DEFAULT_SEPARATORS);
    setOrderFormat(DEFAULT_FORMAT);

    // Invoice
    setInvoiceColor("#008000");
    setInvoiceLogo(null);
    setWatermarkLogo(null);
    setExistingInvoiceLogo("");
    setExistingWatermarkLogo("");
    setSignatureId("");
    setShowPaymentStatusWatermark(false);
    setTermsAndCondition("");
    setNotes("");

    // Passbook
    setPassbookFront(null);
    setPassbookBack(null);
    setExistingPassbookFront("");
    setExistingPassbookBack("");

    setIsInvoice(false);
  };

  // ========================================
  // LOAD EDIT DATA
  // ========================================

  useEffect(() => {
    if (!open) {
      return;
    }

    setActiveTab("order");

    if (isEdit && data) {
      // ORDER
      setTitle(data.title || "");
      setValue(data.titleValue || "");
      setPrefix(data.prefix || "");
      setIsInvoice(Boolean(data.isInvoice ?? data.is_invoice ?? false));

      setStartingNumber(
        data.startingNumber !== undefined && data.startingNumber !== null
          ? String(data.startingNumber)
          : "",
      );

      setSuffix(data.suffix || "");

      const savedSeparators = parseJsonArray(
        data.orderSeparators || data.order_separators,
      );

      if (Array.isArray(savedSeparators) && savedSeparators.length === 4) {
        setOrderSeparators(savedSeparators);
      } else {
        setOrderSeparators(DEFAULT_SEPARATORS);
      }

      const savedOrder = parseJsonArray(data.orderFormat || data.order);

      if (Array.isArray(savedOrder) && savedOrder.length === 4) {
        setOrderFormat(savedOrder);
      } else {
        setOrderFormat([
          "prefix",
          "autoincrementnumber",
          "date-month-year",
          "suffix",
        ]);
      }

      // INVOICE
      setInvoiceColor(data.invoiceColor || data.invoice_color || "#008000");

      const savedSignatureId = data.signatureId ?? data.signature_id;

      setSignatureId(
        savedSignatureId !== undefined && savedSignatureId !== null
          ? String(savedSignatureId)
          : "",
      );

      setShowPaymentStatusWatermark(
        Boolean(
          data.showPaymentStatusWatermark ??
          data.show_payment_status_watermark ??
          false,
        ),
      );

      setTermsAndCondition(
        data.termsAndCondition || data.terms_and_condition || "",
      );

      setNotes(data.notes || "");

      // EXISTING FILES
      setExistingInvoiceLogo(data.invoiceLogo || data.invoice_logo || "");
      setExistingWatermarkLogo(data.watermarkLogo || data.watermark_logo || "");
      setExistingPassbookFront(data.passbookFront || data.passbook_front || "");
      setExistingPassbookBack(data.passbookBack || data.passbook_back || "");

      setInvoiceLogo(null);
      setWatermarkLogo(null);
      setPassbookFront(null);
      setPassbookBack(null);
    } else {
      resetForm();
    }

    fetchSignatures();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, data]);

  // ========================================
  // CLOSE
  // ========================================

  const handleClose = () => {
    if (loading) {
      return;
    }

    resetForm();
    onClose();
  };

  // ========================================
  // ORDER FORMAT / SEPARATOR CHANGE
  // ========================================

  const handleOrderChange = (index, value) => {
    setOrderFormat((prev) => {
      const updated = [...prev];
      updated[index] = value;
      return updated;
    });
  };

  const handleOrderSeparatorChange = (index, value) => {
    setOrderSeparators((prev) => {
      const updated = [...prev];
      updated[index] = value;
      return updated;
    });
  };

  // ========================================
  // ORDER PREVIEW
  // ========================================

  const getOrderComponentValue = (value) => {
    switch (value) {
      case "prefix":
        return prefix.trim() || "PREFIX";

      case "autoincrementnumber":
        return startingNumber || "1001";

      case "date-month-year":
        return getTodayDate();

      case "suffix":
        return suffix.trim() || "SUFFIX";

      default:
        return null;
    }
  };

  const getOrderPreview = () => {
    const values = orderFormat
      .map((item, index) => {
        const value = getOrderComponentValue(item);

        if (!value) {
          return null;
        }

        const separator = orderSeparators[index];

        if (separator && separator !== "NONE") {
          return `${value}${separator}`;
        }

        return value;
      })
      .filter((value) => value !== null && value !== "");

    if (values.length === 0) {
      return "Order Number Preview";
    }

    return values.join("");
  };

  // ========================================
  // FILE HANDLER
  // ========================================

  const handleFileChange = (e, setter) => {
    const file = e.target.files?.[0];

    if (!file) {
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.error("Please select a JPG, JPEG, PNG or WEBP image.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      toast.error("Image size must be less than 5MB.");
      e.target.value = "";
      return;
    }

    setter(file);
  };

  // ========================================
  // VALIDATION
  // ========================================

  const fail = (tab, message) => {
    setActiveTab(tab);
    toast.error(message);
    return false;
  };

  const validateForm = () => {
    // ====================================
    // ORDER TAB
    // ====================================

    if (!title.trim()) {
      return fail("order", "Title is required.");
    }

    if(!value.trim()) {
      return fail("order", "Value is required.");
    }

    if (!prefix.trim()) {
      return fail("order", "Prefix is required.");
    }

    if (startingNumber === "") {
      return fail("order", "Starting Number is required.");
    }

    if (!/^\d+$/.test(startingNumber)) {
      return fail("order", "Starting Number must contain only numbers.");
    }

    if (!Array.isArray(orderFormat) || orderFormat.length !== 4) {
      return fail("order", "Please configure all four order format fields.");
    }

    const validOrderValues = ORDER_OPTIONS.map((option) => option.value);

    if (!orderFormat.every((value) => validOrderValues.includes(value))) {
      return fail("order", "Please select a valid order format.");
    }

    const validSeparators = SEPARATOR_OPTIONS.map((option) => option.value);

    if (
      !Array.isArray(orderSeparators) ||
      orderSeparators.length !== 4 ||
      !orderSeparators.every((value) => validSeparators.includes(value))
    ) {
      return fail("order", "Please select a valid separator.");
    }

    const selectedComponents = orderFormat.filter((value) => value !== "none");

    if (new Set(selectedComponents).size !== selectedComponents.length) {
      return fail(
        "order",
        "Each order format component can only be used once.",
      );
    }

    if (!selectedComponents.includes("autoincrementnumber")) {
      return fail(
        "order",
        "Order Format must include the Auto Increment Number.",
      );
    }

    // ====================================
    // INVOICE TAB
    // ====================================

    if (isInvoice && !/^#[0-9A-Fa-f]{6}$/.test(invoiceColor)) {
      return fail(
        "invoice",
        "Invoice Color must be a valid hex color, e.g. #008000.",
      );
    }

    return true;
  };

  // ========================================
  // SUBMIT
  // ========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (loading || !validateForm()) {
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();

      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();

      // ORDER
      formData.append("title", title.trim());
      formData.append("titleValue", value.trim());
      formData.append("prefix", prefix.trim());
      formData.append("startingNumber", startingNumber);
      formData.append("suffix", suffix.trim());
      formData.append("orderSeparators", JSON.stringify(orderSeparators));
      formData.append("orderFormat", JSON.stringify(orderFormat));

      // Also send order for backend compatibility
      formData.append("order", JSON.stringify(orderFormat));

      formData.append("isInvoice", String(isInvoice));

      if (isInvoice) {
        // INVOICE
        formData.append("invoiceColor", invoiceColor);
        formData.append("signatureId", signatureId);
        formData.append(
          "showPaymentStatusWatermark",
          String(showPaymentStatusWatermark),
        );
        formData.append("termsAndCondition", termsAndCondition.trim());
        formData.append("notes", notes.trim());

        // FILES
        if (invoiceLogo) {
          formData.append("invoiceLogo", invoiceLogo);
        }

        if (watermarkLogo) {
          formData.append("watermarkLogo", watermarkLogo);
        }

        if (passbookFront) {
          formData.append("passbookFront", passbookFront);
        }

        if (passbookBack) {
          formData.append("passbookBack", passbookBack);
        }
      }

      // UPDATE
      if (isEdit && data?.id) {
        formData.append("id", String(data.id));
      }

      const response = await fetch(GetbaseUrl_Url("chit-order-prefix"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Something went wrong.");
      }

      if (result.success) {
        toast.success(
          result.message ||
            (isEdit
              ? "Chit order prefix updated successfully."
              : "Chit order prefix created successfully."),
        );

        onSuccess?.();

        handleClose();
      } else {
        toast.error(result.message || "Failed to save chit order prefix.");
      }
    } catch (error) {
      console.error("Chit Order Prefix Error:", error);

      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const visibleTabs = isInvoice
    ? TABS
    : TABS.filter((tab) => tab.id === "order");

  const tabIds = visibleTabs.map((tab) => tab.id);
  const tabIndex = tabIds.indexOf(activeTab);
  const hasPrevTab = tabIndex > 0;
  const hasNextTab = tabIndex !== -1 && tabIndex < tabIds.length - 1;

  // ========================================
  // DON'T RENDER
  // ========================================

  if (!open) {
    return null;
  }

  // ========================================
  // RETURN
  // ========================================

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={handleClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}

        <div className="flex flex-shrink-0 items-center justify-between border-b bg-white px-6 py-4">
          <div>
            <h3 className="text-xl font-semibold text-gray-800">
              {isEdit ? "Edit Invoice and Prefix" : "Add Invoice and Prefix"}
            </h3>

            <p className="mt-1 text-sm text-gray-500">
              {isEdit
                ? "Update invoice and prefix details."
                : "Create a new invoice and prefix."}
            </p>
          </div>

          {/* IS INVOICE */}

          <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 py-4">
            <div>
              <p className="text-sm font-medium text-gray-800">
                Is this for Invoice?
              </p>

              <p className="mt-1 text-xs text-gray-500">
                Turn on to configure invoice and passbook details.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isInvoice}
              onClick={() => setIsInvoice((prev) => !prev)}
              disabled={loading}
              className={`relative h-7 w-12 flex-shrink-0 rounded-full transition ${
                isInvoice ? "bg-green-700" : "bg-gray-300"
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${
                  isInvoice ? "left-6" : "left-1"
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
          >
            <X size={20} />
          </button>
        </div>

        {/* TABS */}
        {isInvoice && (
          <div className="flex flex-shrink-0 border-b bg-gray-50 px-6">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`border-b-2 px-5 py-3 text-sm font-medium transition ${
                  activeTab === tab.id
                    ? "border-green-700 text-green-800"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* FORM */}

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
            {/* ORDER TAB */}

            {activeTab === "order" && (
              <div className="space-y-5">
                {/* TITLE */}

                <div className="flex justify-between gap-4">
                  <div className="w-1/2">
                    <label className={LABEL_CLASS}>
                      Title
                      <span className="text-red-500"> *</span>
                    </label>

                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Enter title"
                      maxLength={50}
                      disabled={loading}
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="w-1/2">
                    <label className={LABEL_CLASS}>
                      Value (cannot change this value once created)
                      <span className="text-red-500"> *</span>
                    </label>

                    <input
                      type="text"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      placeholder="Enter Value"
                      maxLength={50}
                      disabled={isEdit}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* PREFIX */}

                <div>
                  <label className={LABEL_CLASS}>
                    Prefix
                    <span className="text-red-500"> *</span>
                  </label>

                  <input
                    type="text"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    placeholder="Enter prefix"
                    maxLength={20}
                    disabled={loading}
                    className={`${INPUT_CLASS}`}
                  />
                </div>

                {/* STARTING NUMBER */}

                <div>
                  <label className={LABEL_CLASS}>
                    Starting Number
                    <span className="text-red-500"> *</span>
                  </label>

                  <input
                    type="text"
                    value={startingNumber}
                    onChange={(e) => {
                      const value = e.target.value;

                      if (/^\d*$/.test(value)) {
                        setStartingNumber(value);
                      }
                    }}
                    placeholder="Enter starting number"
                    inputMode="numeric"
                    disabled={loading}
                    className={INPUT_CLASS}
                  />
                </div>

                {/* SUFFIX */}

                <div>
                  <label className={LABEL_CLASS}>Suffix</label>

                  <input
                    type="text"
                    value={suffix}
                    onChange={(e) => setSuffix(e.target.value)}
                    placeholder="Enter suffix"
                    maxLength={20}
                    disabled={loading}
                    className={`${INPUT_CLASS}`}
                  />
                </div>

                {/* ORDER FORMAT */}

                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <div className="mb-4">
                    <h4 className="text-sm font-semibold text-gray-800">
                      Order Format
                    </h4>

                    <p className="mt-1 text-xs text-gray-500">
                      Select the order in which each component should appear.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {orderFormat.map((selectedValue, index) => (
                      <div key={index}>
                        <label className="mb-1.5 block text-sm font-medium text-gray-700">
                          {ORDINALS[index]}
                        </label>

                        <div className="grid grid-cols-2 gap-3">
                          {/* Format dropdown */}
                          <select
                            value={selectedValue}
                            onChange={(e) =>
                              handleOrderChange(index, e.target.value)
                            }
                            disabled={loading}
                            className={SELECT_CLASS}
                          >
                            {ORDER_OPTIONS.map((option) => {
                              const isAlreadySelected =
                                option.value !== "none" &&
                                option.value !== selectedValue &&
                                orderFormat.includes(option.value);

                              return (
                                <option
                                  key={option.value}
                                  value={option.value}
                                  disabled={isAlreadySelected}
                                >
                                  {option.label}
                                </option>
                              );
                            })}
                          </select>

                          {/* Separator dropdown */}
                          <select
                            value={orderSeparators[index] || "NONE"}
                            onChange={(e) =>
                              handleOrderSeparatorChange(index, e.target.value)
                            }
                            disabled={loading}
                            className={SELECT_CLASS}
                          >
                            {SEPARATOR_OPTIONS.map((separator) => (
                              <option
                                key={separator.value}
                                value={separator.value}
                              >
                                {separator.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* PREVIEW */}

                <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-green-700">
                    Order Number Preview
                  </p>

                  <div className="break-all rounded-lg border border-green-200 bg-white px-4 py-3 font-mono text-lg font-semibold text-gray-800">
                    {getOrderPreview()}
                  </div>

                  <p className="mt-2 text-xs text-gray-500">
                    Preview uses today's date and the configured starting
                    number.
                  </p>
                </div>
              </div>
            )}

            {/* INVOICE TAB */}

            {activeTab === "invoice" && (
              <div className="space-y-5">
                {/* INVOICE COLOR */}

                <div>
                  <label className={LABEL_CLASS}>
                    Invoice Color
                    <span className="text-red-500"> *</span>
                  </label>

                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={
                        /^#[0-9A-Fa-f]{6}$/.test(invoiceColor)
                          ? invoiceColor
                          : "#008000"
                      }
                      onChange={(e) => setInvoiceColor(e.target.value)}
                      disabled={loading}
                      className="h-11 w-16 cursor-pointer rounded-lg border border-gray-300 bg-white p-1"
                    />

                    <input
                      type="text"
                      value={invoiceColor}
                      onChange={(e) => setInvoiceColor(e.target.value)}
                      maxLength={7}
                      disabled={loading}
                      placeholder="#008000"
                      className={`${INPUT_CLASS} flex-1 uppercase`}
                    />
                  </div>
                </div>

                {/* INVOICE LOGO */}

                <ImageUploadBox
                  label="Invoice Logo"
                  file={invoiceLogo}
                  preview={invoiceLogoPreview}
                  disabled={loading}
                  onChange={(e) => handleFileChange(e, setInvoiceLogo)}
                />

                {/* WATERMARK LOGO */}

                <ImageUploadBox
                  label="Watermark Logo"
                  file={watermarkLogo}
                  preview={watermarkLogoPreview}
                  disabled={loading}
                  onChange={(e) => handleFileChange(e, setWatermarkLogo)}
                />

                {/* SIGNATURE */}

                <div>
                  <label className={LABEL_CLASS}>
                    Signature
                    <span className="text-red-500"> *</span>
                  </label>

                  <select
                    value={signatureId}
                    onChange={(e) => setSignatureId(e.target.value)}
                    disabled={loading || signatureLoading}
                    className={SELECT_CLASS}
                  >
                    <option value="">
                      {signatureLoading
                        ? "Loading signatures..."
                        : signatures.length === 0
                          ? "No signatures available"
                          : "Select Signature"}
                    </option>

                    {signatures.map((signature) => (
                      <option key={signature.id} value={signature.id}>
                        {signature.name ||
                          signature.title ||
                          `Signature ${signature.id}`}
                      </option>
                    ))}
                  </select>

                  {!signatureLoading && signatures.length === 0 && (
                    <p className="mt-2 text-xs text-gray-500">
                      No signatures found. Create one from Signature Management.
                    </p>
                  )}
                </div>

                {/* PAYMENT STATUS WATERMARK */}

                <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 py-4">
                  <div>
                    <p className="text-sm font-medium text-gray-800">
                      Show Payment Status Watermark
                    </p>

                    <p className="mt-1 text-xs text-gray-500">
                      Show PAID, FAILED or PENDING status on the invoice.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showPaymentStatusWatermark}
                    onClick={() =>
                      setShowPaymentStatusWatermark((prev) => !prev)
                    }
                    disabled={loading}
                    className={`relative h-7 w-12 rounded-full transition ${
                      showPaymentStatusWatermark
                        ? "bg-green-700"
                        : "bg-gray-300"
                    }`}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${
                        showPaymentStatusWatermark ? "left-6" : "left-1"
                      }`}
                    />
                  </button>
                </div>

                {/* STATUS TEXT */}

                <div className="flex justify-end">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      showPaymentStatusWatermark
                        ? "bg-green-100 text-green-700"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    Payment Status Watermark:{" "}
                    {showPaymentStatusWatermark ? "Yes" : "No"}
                  </span>
                </div>

                {/* TERMS */}

                <div>
                  <label className={LABEL_CLASS}>Terms & Conditions</label>

                  <textarea
                    value={termsAndCondition}
                    onChange={(e) => setTermsAndCondition(e.target.value)}
                    rows={5}
                    maxLength={2000}
                    disabled={loading}
                    placeholder="Enter invoice terms and conditions..."
                    className={TEXTAREA_CLASS}
                  />

                  <p className="mt-1 text-right text-xs text-gray-400">
                    {termsAndCondition.length}/2000
                  </p>
                </div>

                {/* NOTES */}

                <div>
                  <label className={LABEL_CLASS}>Notes</label>

                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={4}
                    maxLength={1000}
                    disabled={loading}
                    placeholder="Enter invoice notes..."
                    className={TEXTAREA_CLASS}
                  />

                  <p className="mt-1 text-right text-xs text-gray-400">
                    {notes.length}/1000
                  </p>
                </div>
              </div>
            )}

            {/* PASSBOOK TAB */}

            {activeTab === "passbook" && (
              <div className="space-y-5">
                <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                  <h4 className="text-sm font-semibold text-blue-800">
                    Passbook Information
                  </h4>

                  <p className="mt-1 text-xs text-blue-700">
                    Upload the front and back images of the passbook.
                  </p>
                </div>

                <ImageUploadBox
                  label="Passbook Front"
                  file={passbookFront}
                  preview={passbookFrontPreview}
                  required={!isEdit}
                  disabled={loading}
                  onChange={(e) => handleFileChange(e, setPassbookFront)}
                />

                <ImageUploadBox
                  label="Passbook Back"
                  file={passbookBack}
                  preview={passbookBackPreview}
                  required={!isEdit}
                  disabled={loading}
                  onChange={(e) => handleFileChange(e, setPassbookBack)}
                />

                {!isEdit && (
                  <p className="text-xs text-gray-500">
                    Both passbook front and back images are required when
                    creating a new prefix.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* FOOTER */}

          <div className="flex flex-shrink-0 items-center justify-between gap-3 border-t bg-gray-50 px-6 py-4">
            {/* PREVIOUS / NEXT */}

            <div className="flex items-center gap-2">
              {hasPrevTab && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setActiveTab(tabIds[tabIndex - 1])}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
                >
                  Previous
                </button>
              )}

              {hasNextTab && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setActiveTab(tabIds[tabIndex + 1])}
                  className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-green-800"
                >
                  Next
                </button>
              )}
            </div>

            {/* SAVE BUTTONS */}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={loading}
                className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 font-medium text-gray-700 transition hover:bg-gray-100"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={loading}
                className="rounded-lg bg-green-800 px-6 py-2.5 font-medium text-white transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Saving..." : isEdit ? "Update" : "Create"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
