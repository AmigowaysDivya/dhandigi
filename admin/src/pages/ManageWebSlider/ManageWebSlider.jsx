import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  X,
  Upload,
  Loader2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { GetbaseUrl_Url } from "../../api/Urls";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

const defaultFilters = {
  search: "",
  status: "",
};

const defaultFormState = {
  name: "",
  sliderText: "",
  sliderContent: "",
  buttonValue: "",
  textColor: "#000000",
  status: "1",

  image: "",
  imageMob: "",
  imageMobApp: "",
};

const base = GetbaseUrl_Url("/")
  function removeTrailingSlash(value) {
  return String(value).replace(/\/+$/, "");
    }
  const url = removeTrailingSlash(base)

export default function ManageHomeSlider() {
  const [sliders, setSliders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [filters, setFilters] = useState(defaultFilters);

  const [open, setOpen] = useState(false);
  const [selectedSlider, setSelectedSlider] = useState(null);

  useEffect(() => {
    loadSliders();
  }, []);

    const base = GetbaseUrl_Url("/")
  function removeTrailingSlash(value) {
  return String(value).replace(/\/+$/, "");
    }
  const url = removeTrailingSlash(base)
  // ============================================================
  // LOAD SLIDERS
  // ============================================================

  async function loadSliders() {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url("list-home-sliders"),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.message || "Failed to load home sliders"
        );
      }

      const rows = Array.isArray(result?.data)
        ? result.data
        : [];

      setSliders(
        rows.map((item) => ({
          id: item.id,

          name: item.name || "",

          sliderText:
            item.sliderText ??
            item.slider_text ??
            "",

          sliderContent:
            item.sliderContent ??
            item.slider_content ??
            "",

          image: item.image || "",

          imageMob:
            item.imageMob ??
            item.image_mob ??
            "",

          imageMobApp:
            item.imageMobApp ??
            item.image_mob_app ??
            "",

          buttonValue:
            item.buttonValue ??
            item.button_value ??
            item.buttonText ??
            item.button_text ??
            "",

          textColor:
            item.textColor ??
            item.text_color ??
            "#000000",

          status:
            String(item.status) === "1"
              ? "Active"
              : "Inactive",

          created: item.created || null,
        }))
      );
    } catch (error) {
      console.error("Load home sliders error:", error);

      toast.error(
        error?.message ||
          "Failed to load home sliders"
      );
    } finally {
      setLoading(false);
    }
  }

  // ============================================================
  // FILTER
  // ============================================================

  const filteredSliders = useMemo(() => {
    const search = filters.search
      .trim()
      .toLowerCase();

    return sliders.filter((slider) => {
      if (
        search &&
        !String(slider.name || "")
          .toLowerCase()
          .includes(search)
      ) {
        return false;
      }

      if (
        filters.status &&
        slider.status !== filters.status
      ) {
        return false;
      }

      return true;
    });
  }, [sliders, filters]);

  const handleFilterChange = (
    field,
    value
  ) => {
    setFilters((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const clearFilters = () => {
    setFilters(defaultFilters);
  };

  // ============================================================
  // ADD
  // ============================================================

  const handleAdd = () => {
    setSelectedSlider(null);
    setOpen(true);
  };

  // ============================================================
  // EDIT
  // ============================================================

  const handleEdit = (slider) => {
    setSelectedSlider(slider);
    setOpen(true);
  };

  // ============================================================
  // CREATE / UPDATE
  // ============================================================

  async function handleSubmit(form) {
    try {
      setSaving(true);

     const token = localStorage.getItem("token");

      const formData = new FormData();

      // --------------------------------------------------------
      // UPDATE ID
      // --------------------------------------------------------

      if (selectedSlider) {
        formData.append(
          "id",
          String(selectedSlider.id)
        );
      }

      // --------------------------------------------------------
      // TEXT FIELDS
      // --------------------------------------------------------

      formData.append(
        "name",
        form.name?.trim() || ""
      );

      formData.append(
        "slider_text",
        form.sliderText || ""
      );

      formData.append(
        "slider_content",
        form.sliderContent || ""
      );

      formData.append(
        "button_value",
        form.buttonValue || ""
      );

      formData.append(
        "text_color",
        form.textColor || "#000000"
      );

      formData.append(
        "status",
        form.status || "1"
      );

      // --------------------------------------------------------
      // EXISTING IMAGE PATHS
      //
      // These are useful during update when no new file
      // is selected.
      // --------------------------------------------------------

      if (
        !form.imageFile &&
        form.image
      ) {
        formData.append(
          "image",
          form.image
        );
      }

      if (
        !form.imageMobFile &&
        form.imageMob
      ) {
        formData.append(
          "image_mob",
          form.imageMob
        );
      }

      if (
        !form.imageMobAppFile &&
        form.imageMobApp
      ) {
        formData.append(
          "image_mob_app",
          form.imageMobApp
        );
      }

      // --------------------------------------------------------
      // NEW DESKTOP IMAGE
      // --------------------------------------------------------

      if (
        form.imageFile instanceof File
      ) {
        formData.append(
          "image",
          form.imageFile
        );
      }

      // --------------------------------------------------------
      // NEW MOBILE IMAGE
      // --------------------------------------------------------

      if (
        form.imageMobFile instanceof File
      ) {
        formData.append(
          "image_mob",
          form.imageMobFile
        );
      }

      // --------------------------------------------------------
      // NEW APP IMAGE
      // --------------------------------------------------------

      if (
        form.imageMobAppFile instanceof File
      ) {
        formData.append(
          "image_mob_app",
          form.imageMobAppFile
        );
      }

      
      const endpoint = selectedSlider
        ? "update-home-slider"
        : "create-home-slider";

      const response = await fetch(
        GetbaseUrl_Url(endpoint),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }
      );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result?.message ||
            "Failed to save home slider"
        );
      }

      toast.success(
        result?.message ||
          "Home slider saved successfully"
      );

      setOpen(false);
      setSelectedSlider(null);

      await loadSliders();
    } catch (error) {
      console.error(
        "Save home slider error:",
        error
      );

      toast.error(
        error?.message ||
          "Failed to save home slider"
      );
    } finally {
      setSaving(false);
    }
  }

  // ============================================================
  // DELETE
  // ============================================================

  async function handleDelete(id) {
    const confirmed =
      await confirmToggle({
        title: "Delete Slider?",
        text: "This action cannot be undone.",
        confirmText: "Delete",
      });

    if (!confirmed) return;

    try {
   const token = localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url(
          "delete-home-slider"
        ),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            id: String(id),
          }),
        }
      );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result?.message ||
            "Failed to delete slider"
        );
      }

      toast.success(
        result?.message ||
          "Slider deleted successfully"
      );

      await loadSliders();
    } catch (error) {
      console.error(
        "Delete home slider error:",
        error
      );

      toast.error(
        error?.message ||
          "Failed to delete slider"
      );
    }
  }

  // ============================================================
  // TOGGLE STATUS
  // ============================================================

  async function handleToggleStatus(
    slider
  ) {
    const active =
      slider.status === "Active";

    const confirmed =
      await confirmToggle({
        title: "Change Slider Status?",
        text: `Are you sure you want to ${
          active
            ? "deactivate"
            : "activate"
        } this slider?`,
        confirmText: "Change Status",
      });

    if (!confirmed) return;

    try {
     const token = localStorage.getItem("token");

      const formData = new FormData();

      formData.append(
        "id",
        String(slider.id)
      );

      formData.append(
        "status",
        active ? "0" : "1"
      );

      const response = await fetch(
        GetbaseUrl_Url(
          "update-home-slider"
        ),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }
      );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result?.message ||
            "Failed to update slider status"
        );
      }

      toast.success(
        result?.message ||
          "Slider status updated successfully"
      );

      await loadSliders();
    } catch (error) {
      console.error(
        "Toggle slider status error:",
        error
      );

      toast.error(
        error?.message ||
          "Failed to update slider status"
      );
    }
  }

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <div className="w-full">
      {/* ======================================================
          HEADER
      ====================================================== */}

      <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-[#086656]">
            Website Banner List
          </h2>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="bg-[#086656] hover:bg-[#0a7a67] text-white px-5 h-11 rounded-lg flex items-center gap-2 font-medium transition-colors"
        >
          <Plus size={18} />
          Add Slider
        </button>
      </div>

      {/* ======================================================
          CARD
      ====================================================== */}

      <div className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100">
        {/* ====================================================
            FILTERS
        ==================================================== */}

        <div className="px-6 py-4 flex flex-wrap items-center gap-3 border-b border-gray-100">
          <input
            type="text"
            placeholder="Search by name..."
            value={filters.search}
            onChange={(e) =>
              handleFilterChange(
                "search",
                e.target.value
              )
            }
            className="flex-1 min-w-[220px] h-11 rounded-lg border border-gray-300 px-3 text-sm text-gray-700 outline-none focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
          />

          <select
            value={filters.status}
            onChange={(e) =>
              handleFilterChange(
                "status",
                e.target.value
              )
            }
            className="flex-1 min-w-[150px] h-11 rounded-lg border border-gray-300 px-3 text-sm text-gray-700 outline-none focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
          >
            <option value="">
              All Status
            </option>

            <option value="Active">
              Active
            </option>

            <option value="Inactive">
              Inactive
            </option>
          </select>

          <button
            type="button"
            onClick={clearFilters}
            className="h-11 px-5 rounded-lg border border-gray-300 bg-white text-sm text-gray-600 hover:bg-gray-50 transition-colors"
          >
            Clear Filters
          </button>
        </div>

        {/* ====================================================
            TABLE
        ==================================================== */}

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr className="text-gray-700 text-sm font-semibold">
                <th className="px-6 py-4 text-left w-16">
                  S.No
                </th>

                <th className="px-6 py-4 text-left">
                  Image
                </th>

                <th className="px-6 py-4 text-left">
                  Name
                </th>

                <th className="px-6 py-4 text-left">
                  Button Value
                </th>

                <th className="px-6 py-4 text-center">
                  Status
                </th>

                <th className="px-6 py-4 text-center">
                  Action
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-14 text-center text-gray-500"
                  >
                    <div className="flex flex-col items-center gap-2">
                      <Loader2
                        size={25}
                        className="animate-spin text-[#086656]"
                      />

                      <span>
                        Loading sliders...
                      </span>
                    </div>
                  </td>
                </tr>
              ) : filteredSliders.length ===
                0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-14 text-center text-gray-500"
                  >
                    No sliders found
                  </td>
                </tr>
              ) : (
                filteredSliders.map(
                  (slider, index) => (
                    <tr
                      key={String(
                        slider.id
                      )}
                      className="border-b hover:bg-gray-50 transition"
                    >
                      {/* S.NO */}
                      <td className="px-6 py-5 text-sm text-gray-600">
                        {index + 1}
                      </td>

                      {/* IMAGE */}
                      <td className="px-6 py-5">
                        {slider.image ? (
                          <img
                            src={slider.image}
                            alt={
                              slider.name ||
                              "Slider"
                            }
                            className="w-28 h-16 rounded-lg border object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display =
                                "none";
                            }}
                          />
                        ) : (
                          <div className="w-28 h-16 rounded-lg border bg-gray-50 flex items-center justify-center text-xs text-gray-400">
                            No image
                          </div>
                        )}
                      </td>

                      {/* NAME */}
                      <td className="px-6 py-5">
                        <div className="font-medium text-gray-800">
                          {slider.name ||
                            "-"}
                        </div>

                        {slider.sliderText && (
                          <div className="text-xs text-gray-500 mt-1 max-w-xs truncate">
                            {
                              slider.sliderText
                            }
                          </div>
                        )}
                      </td>

                      {/* BUTTON VALUE */}
                      <td className="px-6 py-5">
                        {slider.buttonValue ? (
                          <span className="text-blue-600 text-sm max-w-xs block truncate">
                            {slider.buttonValue}
                          </span>
                        ) : (
                          <span className="text-gray-400">
                            -
                          </span>
                        )}
                      </td>

                      {/* STATUS */}
                      <td className="px-6 py-5 text-center">
                        <span
                          className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${
                            slider.status ===
                            "Active"
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-600"
                          }`}
                        >
                          {slider.status}
                        </span>
                      </td>

                      {/* ACTION */}
                      <td className="px-6 py-5">
                        <div className="flex justify-center items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleStatus(
                                slider
                              )
                            }
                            className="text-blue-600 hover:text-blue-800 transition"
                            title={
                              slider.status ===
                              "Active"
                                ? "Deactivate"
                                : "Activate"
                            }
                          >
                            {slider.status ===
                            "Active" ? (
                              <Eye size={18} />
                            ) : (
                              <EyeOff
                                size={18}
                                className="text-red-600"
                              />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleEdit(
                                slider
                              )
                            }
                            className="text-indigo-600 hover:text-indigo-800 transition"
                            title="Edit"
                          >
                            <Pencil size={18} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleDelete(
                                slider.id
                              )
                            }
                            className="text-red-500 hover:text-red-700 transition"
                            title="Delete"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                )
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ======================================================
          MODAL
      ====================================================== */}

      <HomeSliderModal
        open={open}
        setOpen={setOpen}
        slider={selectedSlider}
        onSubmit={handleSubmit}
        saving={saving}
      />
    </div>
  );
}

// ============================================================================
// HOME SLIDER MODAL
// ============================================================================

function HomeSliderModal({
  open,
  setOpen,
  slider,
  onSubmit,
  saving,
}) {
  const [form, setForm] = useState(
    defaultFormState
  );

  const [imageFile, setImageFile] =
    useState(null);

  const [imageMobFile, setImageMobFile] =
    useState(null);

  const [
    imageMobAppFile,
    setImageMobAppFile,
  ] = useState(null);

  const [preview, setPreview] =
    useState("");

  const [previewMob, setPreviewMob] =
    useState("");

  const [previewMobApp, setPreviewMobApp] =
    useState("");

  // ==========================================================
  // INITIALIZE
  // ==========================================================

  useEffect(() => {
    if (!open) return;

    if (slider) {
      setForm({
        name: slider.name || "",

        sliderText:
          slider.sliderText || "",

        sliderContent:
          slider.sliderContent || "",

        buttonValue:
          slider.buttonValue ||
          slider.button_value ||
          slider.buttonText ||
          slider.button_text ||
          "",

        textColor:
          slider.textColor ||
          "#000000",

        status:
          slider.status === "Active"
            ? "1"
            : "0",

        image: slider.image || "",

        imageMob:
          slider.imageMob || "",

        imageMobApp:
          slider.imageMobApp || "",
      });

      setPreview(
        slider.image || ""
      );

      setPreviewMob(
        slider.imageMob || ""
      );

      setPreviewMobApp(
        slider.imageMobApp || ""
      );
    } else {
      setForm({
        ...defaultFormState,
      });

      setPreview("");
      setPreviewMob("");
      setPreviewMobApp("");
    }

    setImageFile(null);
    setImageMobFile(null);
    setImageMobAppFile(null);
  }, [open, slider]);

  // ==========================================================
  // CHANGE
  // ==========================================================

  const handleChange = (e) => {
    const {
      name,
      value,
    } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ==========================================================
  // IMAGE CHANGE
  // ==========================================================

  const handleImageChange = (
    e,
    type
  ) => {
    const file =
      e.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error(
        "Please select a valid image"
      );

      e.target.value = "";
      return;
    }

    const previewUrl =
      URL.createObjectURL(file);

    if (type === "desktop") {
      setImageFile(file);
      setPreview(previewUrl);
    }

    if (type === "mobile") {
      setImageMobFile(file);
      setPreviewMob(previewUrl);
    }

    if (type === "app") {
      setImageMobAppFile(file);
      setPreviewMobApp(previewUrl);
    }
  };

  // ==========================================================
  // REMOVE IMAGE
  // ==========================================================

  const removeImage = (type) => {
    if (type === "desktop") {
      setImageFile(null);
      setPreview("");
      setForm((prev) => ({
        ...prev,
        image: "",
      }));
    }

    if (type === "mobile") {
      setImageMobFile(null);
      setPreviewMob("");
      setForm((prev) => ({
        ...prev,
        imageMob: "",
      }));
    }

    if (type === "app") {
      setImageMobAppFile(null);
      setPreviewMobApp("");
      setForm((prev) => ({
        ...prev,
        imageMobApp: "",
      }));
    }
  };

  // ==========================================================
  // CLOSE
  // ==========================================================

  const handleClose = () => {
    if (saving) return;

    setForm({
      ...defaultFormState,
    });

    setImageFile(null);
    setImageMobFile(null);
    setImageMobAppFile(null);

    setPreview("");
    setPreviewMob("");
    setPreviewMobApp("");

    setOpen(false);
  };

  // ==========================================================
  // SUBMIT
  // ==========================================================

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!form.name.trim()) {
      toast.error(
        "Slider name is required"
      );
      return;
    }

    // Require images only for new slider
    if (!slider) {
      if (!imageFile) {
        toast.error(
          "Desktop image is required"
        );
        return;
      }

      if (!imageMobFile) {
        toast.error(
          "Mobile image is required"
        );
        return;
      }

      if (!imageMobAppFile) {
        toast.error(
          "Mobile app image is required"
        );
        return;
      }
    }

    onSubmit({
      ...form,

      imageFile,
      imageMobFile,
      imageMobAppFile,
    });
  };

  if (!open) return null;

  console.log("Form: ", form);


  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[95vh] overflow-y-auto"
        onClick={(e) =>
          e.stopPropagation()
        }
      >
        {/* ====================================================
            HEADER
        ==================================================== */}

        <div className="sticky top-0 z-10 bg-white flex items-center justify-between border-b p-5">
          <div>
            <h3 className="text-2xl font-bold text-gray-900">
              {slider
                ? "Edit Home Slider"
                : "Add Home Slider"}
            </h3>

            <p className="text-sm text-gray-500 mt-1">
              {slider
                ? "Update home slider details"
                : "Create a new home slider"}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="p-2 hover:bg-gray-100 rounded-xl transition disabled:opacity-50"
          >
            <X
              size={24}
              className="text-gray-500"
            />
          </button>
        </div>

        {/* ====================================================
            FORM
        ==================================================== */}

        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-6">
            {/* NAME */}

            <FormField label="Slider Name" required>
              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                placeholder="Enter slider name"
                className={inputClass}
              />
            </FormField>

            {/* SLIDER TEXT */}

            <FormField label="Slider Text">
              <textarea
                name="sliderText"
                value={
                  form.sliderText
                }
                onChange={handleChange}
                rows={3}
                placeholder="Enter slider text"
                className={textareaClass}
              />
            </FormField>

            {/* SLIDER CONTENT */}

            <FormField label="Slider Content">
              <textarea
                name="sliderContent"
                value={
                  form.sliderContent
                }
                onChange={handleChange}
                rows={6}
                placeholder="Enter slider content"
                className={textareaClass}
              />
            </FormField>

            {/* DESKTOP IMAGE */}

            <ImageUpload
              label="Desktop Image"
              required={!slider}
              preview={preview}
              onChange={(e) =>
                handleImageChange(
                  e,
                  "desktop"
                )
              }
              onRemove={() =>
                removeImage("desktop")
              }
            />

            {/* MOBILE IMAGE */}

            <ImageUpload
              label="Mobile Image"
              url={url}
              required={!slider}
              preview={previewMob}
              onChange={(e) =>
                handleImageChange(
                  e,
                  "mobile"
                )
              }
              onRemove={() =>
                removeImage("mobile")
              }
            />

            {/* MOBILE APP IMAGE */}

            <ImageUpload
              label="Mobile App Image"
              url={url}
              required={!slider}
              preview={previewMobApp}
              onChange={(e) =>
                handleImageChange(
                  e,
                  "app"
                )
              }
              onRemove={() =>
                removeImage("app")
              }
            />

            {/* BUTTON VALUE */}

            <FormField label="Button Value">
              <input
                type="text"
                name="buttonValue"
                value={form.buttonValue}
                onChange={handleChange}
                placeholder="Explore Now"
                className={inputClass}
              />
            </FormField>

            {/* TEXT COLOR */}

            <FormField label="Text Color">
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  name="textColor"
                  value={
                    form.textColor ||
                    "#000000"
                  }
                  onChange={handleChange}
                  className="w-16 h-12 rounded-lg border cursor-pointer"
                />

                <input
                  type="text"
                  name="textColor"
                  value={
                    form.textColor
                  }
                  onChange={handleChange}
                  placeholder="#000000"
                  className={`flex-1 ${inputClass}`}
                />
              </div>
            </FormField>

            {/* STATUS */}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Status
              </label>

              <div className="flex items-center gap-3">
                <span
                  className={`text-sm ${
                    form.status === "0"
                      ? "text-red-600 font-semibold"
                      : "text-gray-500"
                  }`}
                >
                  Unpublish
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      status:
                        prev.status ===
                        "1"
                          ? "0"
                          : "1",
                    }))
                  }
                  className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${
                    form.status === "1"
                      ? "bg-green-500"
                      : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform ${
                      form.status === "1"
                        ? "translate-x-8"
                        : "translate-x-1"
                    }`}
                  />
                </button>

                <span
                  className={`text-sm ${
                    form.status === "1"
                      ? "text-green-600 font-semibold"
                      : "text-gray-500"
                  }`}
                >
                  Publish
                </span>
              </div>
            </div>
          </div>

          {/* ==================================================
              FOOTER
          ================================================== */}

          <div className="sticky bottom-0 bg-white flex justify-end gap-3 p-5 border-t">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="px-6 py-3 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="min-w-[150px] bg-[#086656] hover:bg-[#0a7a67] disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-7 py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              {saving && (
                <Loader2
                  size={18}
                  className="animate-spin"
                />
              )}

              {saving
                ? "Saving..."
                : slider
                ? "Update Slider"
                : "Save Slider"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// FORM FIELD
// ============================================================================

function FormField({
  label,
  required = false,
  children,
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">
        {label}

        {required && (
          <span className="text-red-500 ml-1">
            *
          </span>
        )}
      </label>

      {children}
    </div>
  );
}

// ============================================================================
// IMAGE UPLOAD
// ============================================================================

function ImageUpload({
  url,
  label,
  required,
  preview,
  onChange,
  onRemove,
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">
        {label}

        {required && (
          <span className="text-red-500 ml-1">
            *
          </span>
        )}
      </label>

      <div className="relative">
        <label
          className={`flex items-center justify-center w-full h-40 border-2 border-dashed rounded-xl cursor-pointer transition overflow-hidden ${
            preview
              ? "border-gray-300"
              : "border-gray-300 hover:border-[#086656]"
          }`}
        >
          {preview ? (
            <img
            src={preview}
              alt={label}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-gray-400">
              <Upload size={28} />

              <span className="text-sm">
                Click to upload
              </span>

              <span className="text-xs">
                PNG, JPG, JPEG or WEBP
              </span>
            </div>
          )}

          <input
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp"
            className="hidden"
            onChange={onChange}
          />
        </label>

        {preview && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onRemove();
            }}
            className="absolute top-2 right-2 bg-red-500 hover:bg-red-600 text-white rounded-full p-1.5 shadow transition"
            title="Remove image"
          >
            <X size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// COMMON CLASSES
// ============================================================================

const inputClass =
  "w-full h-11 border border-gray-300 rounded-lg px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10";

const textareaClass =
  "w-full border border-gray-300 rounded-lg px-3 py-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10 resize-none";