import { useEffect, useRef, useState } from "react";
import { X, Upload, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../../api/Urls";
import { getNavigationOptions } from "../../../api/fetchNavigation";

const PLACEMENT_OPTIONS = [
  { value: "SPIN_HOME", label: "Spin home screen" },
  { value: "SAVINGS_ELIGIBLE", label: "Savings screen (amount reached)" },
  { value: "PAYMENT_SUCCESS", label: "After payment success" },
];

const defaultForm = {
  popup_type: "GENERAL",
  placement: "",
  contest_id: "",
  title: "",
  description: "",
  image: null,
  imagePreview: "",
  removeImage: false,
  navigation: "",
  button_value: "",
  background: "#FFFFFF",
  text_color: "#000000",
  button_bg: "#000000",
  button_text: "#FFFFFF",
  status: "1",
};

const fieldCls =
  "w-full rounded-xl border px-4 py-3 outline-none transition focus:ring-2";

// Defined outside the modal so it is not remounted on every keystroke
function ColorInput({ label, name, value, defaultColor, onChange }) {
  const colorValue = /^#[0-9A-Fa-f]{6}$/.test(value) ? value : defaultColor;

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">{label}</label>
      <div className="flex items-center gap-3">
        <input
          type="color"
          value={colorValue}
          onChange={(e) => onChange(name, e.target.value)}
          className="h-11 w-14 cursor-pointer rounded-lg border border-gray-300 bg-white p-1"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(name, e.target.value)}
          placeholder="#FFFFFF"
          maxLength={7}
          className="flex-1 rounded-xl border px-4 py-2.5 uppercase outline-none transition focus:ring-2"
        />
      </div>
    </div>
  );
}

export default function PopupModal({ open, onClose, isEdit, data, onSuccess }) {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState(defaultForm);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [navigationOptions, setNavigationOptions] = useState([]);
  const [contests, setContests] = useState([]);

  const isContest = formData.popup_type === "CONTEST";
  const selectedContest = contests.find((c) => String(c.id) === String(formData.contest_id));

  // =====================================================
  // LOAD DROPDOWNS
  // =====================================================

  useEffect(() => {
    (async () => {
      try {
        setNavigationOptions(await getNavigationOptions());
      } catch (error) {
        console.error("Failed to load navigation options:", error);
      }
    })();
  }, []);

  useEffect(() => {
    if (!open) return;

    (async () => {
      try {
        const token = localStorage.getItem("token");
        const r = await fetch(GetbaseUrl_Url("popup/contest-options"), {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: "{}",
        });
        const d = await r.json();
        if (d.success) setContests(d.data || []);
      } catch (error) {
        console.error("Failed to load contests:", error);
      }
    })();
  }, [open]);

  // =====================================================
  // LOAD EDIT DATA
  // =====================================================

  useEffect(() => {
    if (!open) return;

    if (data) {
      setFormData({
        popup_type: data.popupType || "GENERAL",
        placement: data.placement || "",
        contest_id: data.contestId != null ? String(data.contestId) : "",
        title: data.title || "",
        description: data.description || "",
        image: null,
        imagePreview: data.image || "",
        removeImage: false,
        navigation: data.navigation || "",
        button_value: data.buttonValue || "",
        background: data.background || "#FFFFFF",
        text_color: data.textColor || "#000000",
        button_bg: data.buttonBg || "#000000",
        button_text: data.buttonText || "#FFFFFF",
        status: data.status !== undefined ? String(data.status) : "1",
      });
      return;
    }

    setFormData({ ...defaultForm });
  }, [data, open]);

  // =====================================================
  // HANDLERS
  // =====================================================

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleTypeChange = (e) => {
    const next = e.target.value;
    setFormData((prev) => ({
      ...prev,
      popup_type: next,
      // placement and contest only belong to a special contest popup
      placement: next === "CONTEST" ? prev.placement : "",
      contest_id: next === "CONTEST" ? prev.contest_id : "",
    }));
  };

  const handleColorChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image.");
      e.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image size must be less than 10 MB.");
      e.target.value = "";
      return;
    }

    setFormData((prev) => ({
      ...prev,
      image: file,
      imagePreview: URL.createObjectURL(file),
      removeImage: false,
    }));

    e.target.value = "";
  };

  const handleImageRemove = () => {
    setFormData((prev) => ({
      ...prev,
      image: null,
      imagePreview: "",
      removeImage: true, // tells the server to clear the saved image
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setSubmitLoading(true);

      const payload = new FormData();

      if (isEdit && data?.id) payload.append("id", data.id);

      payload.append("popup_type", formData.popup_type);
      payload.append("placement", isContest ? formData.placement : "");
      payload.append("contest_id", isContest ? formData.contest_id : "");

      payload.append("title", formData.title.trim());
      payload.append("description", formData.description.trim());
      payload.append("navigation", formData.navigation.trim());
      payload.append("button_value", formData.button_value.trim());

      payload.append("background", formData.background);
      payload.append("text_color", formData.text_color);
      payload.append("button_bg", formData.button_bg);
      payload.append("button_text", formData.button_text);

      payload.append("status", formData.status);

      if (formData.image) payload.append("image", formData.image);
      else if (formData.removeImage) payload.append("remove_image", "true");

      const response = await fetch(GetbaseUrl_Url("popup/save"), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: payload,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to save popup.");
      }

      if (result.success) {
        toast.success(
          result.message ||
            (isEdit ? "Popup updated successfully." : "Popup created successfully.")
        );
        onSuccess();
        onClose();
      } else {
        toast.error(result.message || "Failed to save popup.");
      }
    } catch (error) {
      console.error("Popup save error:", error);
      toast.error(error.message || "Something went wrong.");
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleModalClose = () => {
    if (submitLoading) return;
    setFormData({ ...defaultForm });
    onClose();
  };

  // =====================================================
  // UI
  // =====================================================

  if (!open) return null;

  // preview text with the live contest values filled in
  const fill = (s) =>
    String(s || "")
      .replace(/{{\s*minAmount\s*}}/g, selectedContest ? `₹${selectedContest.minAmount}` : "₹…")
      .replace(/{{\s*title\s*}}/g, selectedContest ? selectedContest.title : "the contest")
       .replace(/{{\s*name\s*}}/g, "Customer");   

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={handleModalClose}
    >
      <div
        className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="space-y-6 p-8">
          {/* HEADER */}
          <div className="flex items-center justify-between border-b pb-6">
            <h3 className="text-2xl font-bold text-gray-900">
              {isEdit ? "Edit Popup" : "Add Popup"}
            </h3>
            <button
              type="button"
              onClick={handleModalClose}
              disabled={submitLoading}
              className="rounded-xl p-2 transition hover:bg-gray-100"
            >
              <X size={24} className="text-gray-500" />
            </button>
          </div>

          <div className="space-y-5">
            {/* POPUP TYPE */}
            <div>
              <label className="mb-2 block text-sm font-medium">Popup Type</label>
              <select
                name="popup_type"
                value={formData.popup_type}
                onChange={handleTypeChange}
                className={fieldCls}
              >
                <option value="GENERAL">Normal popup</option>
                <option value="CONTEST">Special contest popup</option>
                 <option value="WELCOME">Welcome popup</option>
              </select>

               {formData.popup_type === "WELCOME" && (
    <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
      Shown to users after registration. Only one welcome popup can be active. Use{" "}
      <code>{"{{name}}"}</code> in the text to insert the customer's name.
    </p>
  )}
            </div>

            

            {/* CONTEST + PLACEMENT (special contest only) */}
            {isContest && (
              <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <div>
                  <label className="mb-2 block text-sm font-medium">Contest</label>
                  <select
                    name="contest_id"
                    value={formData.contest_id}
                    onChange={handleChange}
                    className={`${fieldCls} bg-white`}
                  >
                    <option value="">Select contest</option>
                    {contests.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} (min ₹{c.minAmount})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">Placement</label>
                  <select
                    name="placement"
                    value={formData.placement}
                    onChange={handleChange}
                    className={`${fieldCls} bg-white`}
                  >
                    <option value="">Select where it shows</option>
                    {PLACEMENT_OPTIONS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-xs text-amber-800">
                  Shown only to users who have not joined this contest yet. Use{" "}
                  <code>{"{{minAmount}}"}</code> and <code>{"{{title}}"}</code> in the text, they
                  are filled from the contest. Create one popup per placement.
                </p>
              </div>
            )}

            {/* TITLE */}
            <div>
              <label className="mb-2 block text-sm font-medium">Title</label>
              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="Enter popup title"
                className={fieldCls}
              />
            </div>

            {/* DESCRIPTION */}
            <div>
              <label className="mb-2 block text-sm font-medium">Description</label>
              <textarea
                rows={4}
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Enter popup description"
                className={`${fieldCls} resize-y`}
              />
            </div>

            {/* IMAGE */}
            <div>
              <label className="mb-2 block text-sm font-medium">Image</label>

              <div className="rounded-xl border border-dashed p-4">
                {formData.imagePreview ? (
                  <div className="mb-4">
                    <div className="relative w-fit">
                      <img
                        src={formData.imagePreview}
                        alt="Popup Preview"
                        className="h-40 w-64 rounded-xl border object-cover"
                      />
                      <button
                        type="button"
                        onClick={handleImageRemove}
                        className="absolute right-2 top-2 rounded-full bg-red-600 p-1.5 text-white hover:bg-red-700"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mb-4 flex items-center justify-center py-4">
                    <div className="text-center text-gray-400">
                      <ImageIcon size={35} className="mx-auto mb-2" />
                      <p className="text-sm">No image selected</p>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={submitLoading}
                  className="flex w-full flex-col items-center justify-center rounded-xl border border-gray-200 bg-gray-50 px-4 py-6 text-gray-600 transition hover:bg-gray-100"
                >
                  <Upload size={24} className="mb-2" />
                  <span className="text-sm font-medium">
                    {formData.imagePreview ? "Change Image" : "Upload Image"}
                  </span>
                  <span className="mt-1 text-xs text-gray-400">
                    JPG, JPEG, PNG, WEBP · Max 10 MB
                  </span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </div>
            </div>

            {/* NAVIGATION */}
            <div>
              <label className="mb-2 block text-sm font-medium">Navigation</label>
              <select
                name="navigation"
                value={formData.navigation}
                onChange={handleChange}
                className={fieldCls}
              >
             <option value="">
  {isContest || formData.popup_type === "WELCOME"
    ? "No navigation (button just closes the popup)"
    : "Select navigation"}
</option>
                {navigationOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {/* BUTTON VALUE */}
            <div>
              <label className="mb-2 block text-sm font-medium">Button Value</label>
              <input
                type="text"
                name="button_value"
                value={formData.button_value}
                onChange={handleChange}
                placeholder="Enter button label"
                className={fieldCls}
              />
            </div>

            {/* COLORS */}
            <div>
              <h4 className="mb-4 text-base font-semibold text-gray-800">Popup Colors</h4>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <ColorInput
                  label="Background"
                  name="background"
                  value={formData.background}
                  defaultColor="#FFFFFF"
                  onChange={handleColorChange}
                />
                <ColorInput
                  label="Text Color"
                  name="text_color"
                  value={formData.text_color}
                  defaultColor="#000000"
                  onChange={handleColorChange}
                />
                <ColorInput
                  label="Button BG"
                  name="button_bg"
                  value={formData.button_bg}
                  defaultColor="#000000"
                  onChange={handleColorChange}
                />
                <ColorInput
                  label="Button Text"
                  name="button_text"
                  value={formData.button_text}
                  defaultColor="#FFFFFF"
                  onChange={handleColorChange}
                />
              </div>
            </div>

            {/* LIVE PREVIEW */}
            <div>
              <h4 className="mb-3 text-base font-semibold text-gray-800">Preview</h4>

              <div
                className="rounded-2xl border p-5"
                style={{
                  backgroundColor: formData.background || "#FFFFFF",
                  color: formData.text_color || "#000000",
                }}
              >
                {formData.imagePreview && (
                  <img
                    src={formData.imagePreview}
                    alt="Popup"
                    className="mb-4 h-40 w-full rounded-xl object-cover"
                  />
                )}

                <h3 className="text-xl font-bold">{fill(formData.title) || "Popup Title"}</h3>

                <p className="mt-2 text-sm">
                  {fill(formData.description) || "Popup description will appear here."}
                </p>

                {(formData.navigation || formData.button_value) && (
                  <button
                    type="button"
                    className="mt-4 rounded-lg px-5 py-2.5 font-medium"
                    style={{
                      backgroundColor: formData.button_bg || "#000000",
                      color: formData.button_text || "#FFFFFF",
                    }}
                  >
                    {fill(formData.button_value) || formData.navigation || "Learn More"}
                  </button>
                )}
              </div>
            </div>

            {/* STATUS */}
            <div>
              <label className="mb-2 block text-sm font-medium">Status</label>

              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({ ...prev, status: prev.status === "1" ? "0" : "1" }))
                }
                className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${
                  formData.status === "1" ? "bg-green-500" : "bg-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    formData.status === "1" ? "translate-x-8" : "translate-x-1"
                  }`}
                />
              </button>

              <span
                className={`ml-3 text-sm font-medium ${
                  formData.status === "1" ? "text-green-600" : "text-gray-500"
                }`}
              >
                {formData.status === "1" ? "Active" : "Inactive"}
              </span>
            </div>
          </div>

          {/* FOOTER */}
          <div className="flex justify-end gap-3 border-t pt-6">
            <button
              type="button"
              onClick={handleModalClose}
              disabled={submitLoading}
              className="rounded-xl border border-gray-300 px-8 py-3 font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitLoading}
              className="flex items-center gap-2 rounded-xl bg-green-700 px-8 py-3 font-medium text-white shadow-sm transition hover:bg-green-800 disabled:bg-green-400"
            >
              {submitLoading ? (
                <>
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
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