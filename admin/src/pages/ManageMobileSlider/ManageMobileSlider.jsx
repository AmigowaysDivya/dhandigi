import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Eye, EyeOff, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { GetbaseUrl_Url } from "../../api/Urls";
import { getNavigationOptions } from "../../api/fetchNavigation";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

const defaultFilters = {
  search: "",
  status: "",
  navigation: "",
};

const defaultFormState = {
  title: "",
  description: "",
  navigation: "",
  bgColor: "#000000",
  textColor: "#000000",
  buttonBgColor: "#000000",
  buttonTextColor: "#000000",
  buttonValue: "",
  status: "1",
};

export default function ManageMobileSlider() {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filters, setFilters] = useState(defaultFilters);
  const [open, setOpen] = useState(false);
  const [selectedBanner, setSelectedBanner] = useState(null);
  const [navigationOptions, setNavigationOptions] = useState([]);

  useEffect(() => {
    loadNavigationOptions();
  }, []);

  async function loadNavigationOptions() {
    try {
      const options = await getNavigationOptions();
      setNavigationOptions(options);
    } catch (error) {
      toast.error(error.message || "Failed to load navigation");
    }
  }


  useEffect(() => {
    loadBanners();
  }, []);

  const loadBanners = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const res = await fetch(GetbaseUrl_Url("listmobile-sliders"), {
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

      const result = await res.json();
      if (!res.ok) throw new Error(result.message);

      setBanners(
        (result.sliders || []).map((item) => ({
          id: item.id,
          title: item.title,
          content: item.description,
          navigation: item.navigation,
          status: item.status === "1" ? "Active" : "Inactive",
          bgColor: item.bgColor,
          textColor: item.textColor,
          buttonTextColor: item.buttonTextColor,
        buttonValue: item.buttonValue || "",
          image: item.imageUrl,
        }))
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredBanners = useMemo(() => {
    const search = filters.search.trim().toLowerCase();

    return banners.filter((b) => {
      if (search && !b.title?.toLowerCase().includes(search)) return false;
      if (filters.status && b.status !== filters.status) return false;
      if (filters.navigation && b.navigation !== filters.navigation)
        return false;
      return true;
    });
  }, [banners, filters]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleClearFilters = () => setFilters(defaultFilters);

  const handleAdd = () => {
    setSelectedBanner(null);
    setOpen(true);
  };

  const handleEdit = (banner) => {
    setSelectedBanner({ ...banner });
    setOpen(true);
  };

  const handleSubmit = async (form) => {
    try {
      setSaving(true);

      const token = localStorage.getItem("token");

      const fd = new FormData();

      if (selectedBanner) fd.append("id", selectedBanner.id);

      fd.append("title", form.title);
      fd.append("description", form.description);
      fd.append("navigation", form.navigation);
      fd.append("bg_color", form.bgColor);
      fd.append("text_color", form.textColor);
      fd.append("button_bg_color", form.buttonBgColor);
      fd.append("button_text_color", form.buttonTextColor);
      fd.append("button_value", form.buttonValue || "");
      fd.append("status", form.status);

      if (form.imageFile instanceof File) {
        fd.append("image", form.imageFile);
      }

      const endpoint = selectedBanner
        ? "updatemobile-slider"
        : "createmobile-slider";

      const res = await fetch(GetbaseUrl_Url(endpoint), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: fd,
      });

      const result = await res.json();

      if (!res.ok) throw new Error(result.message);

      toast.success(result.message);

      // Only close on success — a failed save now leaves the modal open
      // with the person's input intact instead of silently discarding it.
      setOpen(false);
      loadBanners();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const confirmed = await confirmToggle({
          title: "Delete Gift Card?",
          text: "This action cannot be undone.",
          confirmText: "Delete",
        });
    
        if (!confirmed) {
          return;
        }

    try {
      const token = localStorage.getItem("token");

      const res = await fetch(GetbaseUrl_Url("deletemobile-slider"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id,
        }),
      });

      const result = await res.json();

      if (!res.ok) throw new Error(result.message);

      toast.success(result.message);

      loadBanners();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleStatus = async (banner) => {
    try {
      const confirmed = await confirmToggle({
			title: "Change Banner Status?",
			text: `Are you sure you want to change the status ?  ${banner.status === "Active" ? " It will be deactivated." : " It will be activated."}`,
			confirmText: "Change Status",
		});

		if (!confirmed) {
			return;
		}
      const token = localStorage.getItem("token");

      const fd = new FormData();

      fd.append("id", banner.id);
      fd.append("status", banner.status === "Active" ? "0" : "1");

      const res = await fetch(GetbaseUrl_Url("updatemobile-slider"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: fd,
      });

      const result = await res.json();

      if (!res.ok) throw new Error(result.message);

      toast.success(result.message);

      loadBanners();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="">
      <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-[#086656]">Mobile Banner List</h2>

        <button
          onClick={handleAdd}
          className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 h-11 rounded-lg flex items-center gap-2 font-medium transition-colors"
        >
          <Plus size={18} />
          Add Mobile Banner
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100">
        {/* Filter row */}
        <div className="px-6 py-4 flex flex-wrap items-center gap-3 border-b border-gray-100">
          <input
            placeholder="Search by title..."
            value={filters.search}
            onChange={(e) => handleFilterChange("search", e.target.value)}
            className="flex-1 min-w-[180px] h-11 rounded-lg border border-gray-300 px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
          />

          <select
            value={filters.status}
            onChange={(e) => handleFilterChange("status", e.target.value)}
            className="flex-1 min-w-[140px] h-11 rounded-lg border border-gray-300 px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
          >
            <option value="">All Status</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>

          <select
            value={filters.navigation}
            onChange={(e) => handleFilterChange("navigation", e.target.value)}
            className="flex-1 min-w-[160px] h-11 rounded-lg border border-gray-300 px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
          >
            <option value="">All Navigation</option>
            {navigationOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleClearFilters}
            className="flex-1 min-w-[120px] h-11 rounded-lg border border-gray-300 bg-white text-sm text-gray-600 hover:bg-gray-50 transition-colors"
          >
            Clear Filters
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr className="text-gray-700 text-sm font-semibold">
                <th className="px-6 py-4 text-left w-16">S.No</th>
                <th className="px-6 py-4 text-left">Image</th>
                <th className="px-6 py-4 text-left">Title</th>
                <th className="px-6 py-4 text-left">Navigation</th>
                <th className="px-6 py-4 text-center">Status</th>
                <th className="px-6 py-4 text-center w-32">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-500">
                    Loading...
                  </td>
                </tr>
              ) : filteredBanners.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-500">
                    No Banner Found
                  </td>
                </tr>
              ) : (
                filteredBanners.map((banner, index) => (
                  <tr
                    key={banner.id}
                    className="border-b hover:bg-gray-50 transition"
                  >
                    <td className="px-6 py-5">{index + 1}</td>

                    <td className="px-6 py-5">
                      {banner.image ? (
                        <img
                          src={banner.image}
                          alt={banner.title}
                          className="w-16 h-16 rounded-lg border object-cover"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-lg border bg-gray-50 flex items-center justify-center text-xs text-gray-400">
                          No image
                        </div>
                      )}
                    </td>

                    <td className="px-6 py-5 font-medium">{banner.title}</td>

                    <td className="px-6 py-5">
                      {navigationOptions.find((opt) => opt.value === banner.navigation)?.label || banner.navigation || "—"}
                    </td>

                    <td className="px-6 py-5 text-center">
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                          banner.status === "Active"
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-600"
                        }`}
                      >
                        {banner.status}
                      </span>
                    </td>

                    <td className="px-6 py-5">
                      <div className="flex justify-center gap-3">
                        <button
                          onClick={() => handleToggleStatus(banner)}
                          className="text-blue-600 hover:text-blue-800"
                          title={
                            banner.status === "Active"
                              ? "Deactivate"
                              : "Activate"
                          }
                        >
                          {banner.status === "Active" ? (
                            <Eye size={18} />
                          ) : (
                            <EyeOff
                              size={18}
                              className="text-red-600 hover:text-red-700"
                            />
                          )}
                        </button>

                        <button
                          onClick={() => handleEdit(banner)}
                          className="text-indigo-600 hover:text-indigo-800"
                        >
                          <Pencil size={18} />
                        </button>

                        <button
                          onClick={() => handleDelete(banner.id)}
                          className="text-red-500 hover:text-red-700"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <BannerModal
        open={open}
        setOpen={setOpen}
        banner={selectedBanner}
        onSubmit={handleSubmit}
        saving={saving}
        navigationOptions={navigationOptions}
      />
    </div>
  );
}

function BannerModal({ open, setOpen, banner, onSubmit, saving, navigationOptions = [] }) {
  const [form, setForm] = useState(defaultFormState);
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (banner) {
      setForm({
        title: banner.title || "",
        description: banner.content || "",
        navigation: banner.navigation || "",
        bgColor: banner.bgColor || "#000000",
        textColor: banner.textColor || "#000000",
        buttonBgColor: banner.buttonBgColor || "#000000",
        buttonTextColor: banner.buttonTextColor || "#000000",
        buttonValue: banner.buttonValue || banner.button_value || banner.buttonText || banner.button_text || "",
        status: banner.status === "Active" ? "1" : "0",
      });
      setPreview(banner.image || "");
      setImageFile(null);
    } else {
      setForm(defaultFormState);
      setPreview("");
      setImageFile(null);
    }
  }, [banner, open]);

  const handleChange = (e) => {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleImage = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setImageFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const handleClose = () => {
    setForm(defaultFormState);
    setImageFile(null);
    setPreview("");
    setOpen(false);
  };

  const submit = (e) => {
    e.preventDefault();

    onSubmit({
      ...form,
      id: banner?.id,
      imageFile,
    });
  };


  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={handleClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[95vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b p-4">
          <h3 className="text-2xl font-bold text-gray-900">
            {banner ? "Edit Mobile Banner" : "Add Mobile Banner"}
          </h3>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 hover:bg-gray-100 rounded-xl"
          >
            <X size={24} className="text-gray-500" />
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="p-4 space-y-5">
            <div>
              <label className="block mb-2 font-medium">Banner Title</label>
              <input
                name="title"
                value={form.title}
                onChange={handleChange}
                className="w-full border rounded-lg p-3"
                placeholder="Banner title"
              />
            </div>

            <div>
              <label className="block mb-2 font-medium">Banner Content</label>
              <textarea
                rows={6}
                name="description"
                value={form.description}
                onChange={handleChange}
                className="w-full border rounded-lg p-3"
                placeholder="Banner Description..."
              />
            </div>

            <div>
              <label className="block mb-2 font-medium">Banner Image<span className="text-red-500">*</span></label>

              <label className="flex items-center justify-center w-full h-32 border-2 border-dashed rounded-xl cursor-pointer hover:border-indigo-500 transition">
                {preview ? (
                  <div className="relative h-full w-full">
                    <img
                      src={preview}
                      alt="Preview"
                      className="h-full w-full rounded-xl object-cover"
                    />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setPreview("");
                        setImageFile(null);
                      }}
                      className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <span className="text-gray-500">Click to upload image</span>
                )}

                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImage}
                />
              </label>
            </div>

            <div>
              <label className="block mb-2 font-medium">Navigation</label>
              <select
                name="navigation"
                value={form.navigation}
                onChange={handleChange}
                className="w-full border rounded-lg p-3"
              >
                <option value="">Select</option>
                {navigationOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
              <div>
                <label className="block mb-2 font-medium">Background</label>
                <input
                  type="color"
                  name="bgColor"
                  value={form.bgColor}
                  onChange={handleChange}
                  className="w-full h-12"
                />
              </div>

              <div>
                <label className="block mb-2 font-medium">Text Color</label>
                <input
                  type="color"
                  name="textColor"
                  value={form.textColor}
                  onChange={handleChange}
                  className="w-full h-12"
                />
              </div>

              <div>
                <label className="block mb-2 font-medium">Button BG</label>
                <input
                  type="color"
                  name="buttonBgColor"
                  value={form.buttonBgColor}
                  onChange={handleChange}
                  className="w-full h-12"
                />
              </div>

              <div>
                <label className="block mb-2 font-medium">Button Text</label>
                <input
                  type="color"
                  name="buttonTextColor"
                  value={form.buttonTextColor}
                  onChange={handleChange}
                  className="w-full h-12"
                />
              </div>
            </div>

            <div>
              <label className="block mb-2 font-medium">Button Value</label>
              <input
                name="buttonValue"
                value={form.buttonValue}
                onChange={handleChange}
                className="w-full border rounded-lg p-3"
                placeholder="e.g. Explore Now"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Status</label>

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
                      status: prev.status === "1" ? "0" : "1",
                    }))
                  }
                  className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${
                    form.status === "1" ? "bg-green-500" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      form.status === "1" ? "translate-x-8" : "translate-x-1"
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

          <div className="flex justify-end gap-3 p-4 border-t">
            <button
              type="button"
              onClick={handleClose}
              className="px-6 py-3 rounded-lg border"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="bg-[#086656] hover:bg-[#0a7a67] disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-8 py-3 rounded-lg transition-colors"
            >
              {saving ? "Saving..." : banner ? "Update Banner" : "Save Banner"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}