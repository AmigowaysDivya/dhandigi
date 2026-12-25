import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Download,
  Image as ImageIcon,
  FolderOpen,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import { ChipInput, ImageUpload, StatusToggle } from "./BlogFormFields";
import { usePermissions } from "../../utils/usePermissions";
const emptyForm = {
  name: "",
  image: "",
  imageFile: null,
  removeImage: false,
  status: "1",
  metaTitle: "",
  metaKeyword: [],
  metaDescription: "",
};

const getHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

const getList = (result) => {
  const candidates = [
    result?.data,
    result?.data?.categories,
    result?.categories,
    result?.data?.data,
  ];
  return candidates.find(Array.isArray) || [];
};

const formatDate = (value) => { return formatSystemDate(value, "-"); };

export default function BlogCategory() {

   const { canView, canAdd, canEdit, canDelete, isAdmin } =
    usePermissions("Blog Management - Blog Category");

  const showView = isAdmin || canView;
  const showAdd = isAdmin || canAdd;
  const showEdit = isAdmin || canEdit;
  const showDelete = isAdmin || canDelete;
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [visibleColumns, setVisibleColumns] = useState({
    image: true,
    status: true,
    metaTitle: true,
    createdAt: true,
  });

  const columns = [
    { key: "name", label: "Category", sortable: true },
    { key: "image", label: "Image", sortable: false },
    { key: "metaTitle", label: "Meta Title", sortable: true },
    { key: "status", label: "Status", sortable: true },
    { key: "createdAt", label: "Created Date", sortable: true },
  ];

  const fetchCategories = async () => {
     if (!showView) return;
    setLoading(true);
    try {
      const response = await fetch(GetbaseUrl_Url("blog-category/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({}),
      });
      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login";
        return;
      }

      if (
        !response.ok ||
        result?.success === false ||
        result?.status === false
      ) {
        throw new Error(result?.message || "Failed to load categories");
      }

      setCategories(getList(result));
    } catch (error) {
      toast.error(error.message || "Unable to load categories");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
}, [showView]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return categories.filter((item) => {
      const matchesSearch =
        !term ||
        [item.name, item.metaTitle, item.metaDescription].some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(term),
        );

      const matchesStatus =
        statusFilter === "all" || String(item.status) === statusFilter;

      const created = item.createdAt ? new Date(item.createdAt) : null;
      const from = dateRange.from ? new Date(dateRange.from) : null;
      const to = dateRange.to ? new Date(dateRange.to) : null;
      if (from) from.setHours(0, 0, 0, 0);
      if (to) to.setHours(23, 59, 59, 999);

      const matchesFrom = !from || (created && created >= from);
      const matchesTo = !to || (created && created <= to);

      return matchesSearch && matchesStatus && matchesFrom && matchesTo;
    });
  }, [categories, search, statusFilter, dateRange]);

  const sortedCategories = useMemo(() => {
    if (!sortField || !sortOrder) return filtered;

    return [...filtered].sort((a, b) => {
      let left = a?.[sortField] ?? "";
      let right = b?.[sortField] ?? "";

      if (sortField === "createdAt") {
        left = left ? new Date(left).getTime() : 0;
        right = right ? new Date(right).getTime() : 0;
      } else {
        left = String(left).toLowerCase();
        right = String(right).toLowerCase();
      }

      if (left < right) return sortOrder === "asc" ? -1 : 1;
      if (left > right) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });
  }, [filtered, sortField, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(sortedCategories.length / limit));
  const currentPage = Math.min(page, totalPages);
  const paginated = sortedCategories.slice(
    (currentPage - 1) * limit,
    currentPage * limit,
  );

  const handleSort = (field) => {
    if (sortField !== field) {
      setSortField(field);
      setSortOrder("asc");
    } else if (sortOrder === "asc") {
      setSortOrder("desc");
    } else {
      setSortField("");
      setSortOrder("");
    }
    setPage(1);
  };

  const updateField = (key, value) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowModal(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      name: item.name || "",
      image: item.image || "",
      imageFile: null,
      removeImage: false,
      status: String(item.status ?? "1"),
      metaTitle: item.metaTitle || "",
      metaKeyword: Array.isArray(item.metaKeyword)
        ? item.metaKeyword
        : typeof item.metaKeyword === "string"
          ? item.metaKeyword
              .split(",")
              .map((word) => word.trim())
              .filter(Boolean)
          : [],
      metaDescription: item.metaDescription || "",
    });
    setShowModal(true);
  };

  const saveCategory = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      toast.error("Please enter a category name");
      return;
    }

    setSaving(true);
    try {
      const payload = new FormData();

      if (editingId) payload.append("id", String(editingId));

      payload.append("name", form.name.trim());
      payload.append("status", form.status);
      payload.append("metaTitle", form.metaTitle.trim());
      payload.append("metaKeyword", JSON.stringify(form.metaKeyword));
      payload.append("metaDescription", form.metaDescription.trim());

      if (form.imageFile) {
        payload.append("image", form.imageFile);
      }

      if (form.removeImage) {
        payload.append("removeImage", "true");
      }

      const response = await fetch(GetbaseUrl_Url("blog-category/save"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: payload,
      });

      const result = await response.json();

      if (
        !response.ok ||
        result?.success === false ||
        result?.status === false
      ) {
        throw new Error(result?.message || "Unable to save category");
      }

      toast.success(result?.message || "Category saved successfully");
      setShowModal(false);
      await fetchCategories();
    } catch (error) {
      toast.error(error.message || "Unable to save category");
    } finally {
      setSaving(false);
    }
  };

  const deleteCategory = async (item) => {
      if (!showDelete) return toast.error("You don't have permission to delete.");
    const confirmed = await confirmToggle({
      title: "Delete Blog Category?",
      text: `Are you sure you want to delete "${item.name}"?`,
      confirmText: "Delete",
    });
    if (!confirmed) return;

    try {
      const response = await fetch(GetbaseUrl_Url("blog-category/delete"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ id: item.id }),
      });
      const result = await response.json();

      if (
        !response.ok ||
        result?.success === false ||
        result?.status === false
      ) {
        throw new Error(result?.message || "Unable to delete category");
      }

      toast.success(result?.message || "Category deleted");
      await fetchCategories();
    } catch (error) {
      toast.error(error.message || "Unable to delete category");
    }
  };

  const toggleStatus = async (item) => {
     if (!showEdit) return toast.error("You don't have permission to edit.");
    const nextStatus = String(item.status) === "1" ? "0" : "1";

    try {
      const response = await fetch(GetbaseUrl_Url("blog-category/save"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ id: item.id, status: nextStatus }),
      });
      const result = await response.json();

      if (
        !response.ok ||
        result?.success === false ||
        result?.status === false
      ) {
        throw new Error(result?.message || "Unable to update status");
      }

      toast.success("Category status updated");
      await fetchCategories();
    } catch (error) {
      toast.error(error.message || "Unable to update status");
    }
  };

  const exportCSV = () => {
    const rows = filtered.map((item) => ({
      ID: item.id,
      Name: item.name || "",
      Image: item.image || "",
      Status: String(item.status) === "1" ? "Active" : "Inactive",
      "Meta Title": item.metaTitle || "",
      "Meta Keywords": Array.isArray(item.metaKeyword)
        ? item.metaKeyword.join(", ")
        : item.metaKeyword || "",
      "Meta Description": item.metaDescription || "",
      "Created Date": formatDate(item.createdAt),
    }));

    if (!rows.length) {
      toast.error("No categories to export");
      return;
    }

    const headers = Object.keys(rows[0]);
    const escapeCSV = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) => headers.map((key) => escapeCSV(row[key])).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "blog-categories.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setDateRange({ from: null, to: null });
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const handleFilterChange = (key, value) => {
    if (key === "status") setStatusFilter(value);
    setPage(1);
  };

  const filters = [
    {
      key: "status",
      type: "select",
      label: "Status",
      placeholder: "All Statuses",
      value: statusFilter === "all" ? "" : statusFilter,
      options: [
        { value: "1", label: "Active" },
        { value: "0", label: "Inactive" },
      ],
    },
  ];

  const columnCount =
    Object.values(visibleColumns).filter(Boolean).length + 3;

  const inputClass =
    "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100";
 if (!showView) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400">
        You don't have permission to view this page.
      </div>
    );
  }
  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Blog Categories
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage blog categories and SEO metadata.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* <button
            type="button"
            onClick={exportCSV}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-green-700 bg-white px-4 py-2.5 text-sm font-semibold text-green-800 transition hover:bg-green-50 dark:border-green-600 dark:bg-gray-800 dark:text-green-400 dark:hover:bg-gray-700"
          >
            <Download size={17} /> Export CSV
          </button> */}
         {showAdd && (
  <button
    type="button"
    onClick={openCreate}
    className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 font-medium text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
  >
    <Plus size={18} /> Add Category
  </button>
)}
        </div>
      </div>

      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        filters={filters}
        onFilterChange={handleFilterChange}
        dateRange={dateRange}
        setDateRange={(value) => {
          setDateRange(value);
          setPage(1);
        }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={resetFilters}
        showDateRange={true}
      />

      <div className="mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px]">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  S.No
                </th>
                <th
                  onClick={() => handleSort("name")}
                  className="cursor-pointer whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300"
                >
                  Category{" "}
                  {sortField === "name"
                    ? sortOrder === "asc"
                      ? "▲"
                      : "▼"
                    : "↕"}
                </th>
                {visibleColumns.image && (
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300">
                    Image
                  </th>
                )}
                {visibleColumns.metaTitle && (
                  <th
                    onClick={() => handleSort("metaTitle")}
                    className="cursor-pointer whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300"
                  >
                    Meta Title{" "}
                    {sortField === "metaTitle"
                      ? sortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "↕"}
                  </th>
                )}
                {visibleColumns.status && (
                  <th
                    onClick={() => handleSort("status")}
                    className="cursor-pointer whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300"
                  >
                    Status{" "}
                    {sortField === "status"
                      ? sortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "↕"}
                  </th>
                )}
                {visibleColumns.createdAt && (
                  <th
                    onClick={() => handleSort("createdAt")}
                    className="cursor-pointer whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300"
                  >
                    Created Date{" "}
                    {sortField === "createdAt"
                      ? sortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "↕"}
                  </th>
                )}
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="px-6 py-12 text-center text-gray-500 dark:text-gray-400"
                  >
                    Loading categories...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="px-6 py-12 text-center"
                  >
                    <FolderOpen
                      className="mx-auto mb-3 text-gray-300"
                      size={36}
                    />
                    <p className="font-medium text-gray-600 dark:text-gray-300">
                      No categories found
                    </p>
                    <p className="mt-1 text-sm text-gray-400">
                      Add a category to get started.
                    </p>
                  </td>
                </tr>
              ) : (
                paginated.map((item, index) => (
                  <tr
                    key={item.id}
                    className="transition hover:bg-gray-50 dark:hover:bg-gray-800/60"
                  >
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                      {(currentPage - 1) * limit + index + 1}
                    </td>
                    <td className="max-w-xs px-6 py-4 text-sm font-semibold text-gray-800 dark:text-gray-100">
                      {item.name || "-"}
                    </td>
                    {visibleColumns.image && (
                      <td className="px-6 py-4">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name || "Category"}
                            className="h-12 w-12 rounded-lg border border-gray-200 object-cover dark:border-gray-700"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-gray-100 text-gray-400 dark:bg-gray-800">
                            <ImageIcon size={20} />
                          </div>
                        )}
                      </td>
                    )}
                    {visibleColumns.metaTitle && (
                      <td className="max-w-xs px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {item.metaTitle || "-"}
                      </td>
                    )}
                    {visibleColumns.status && (
                      <td className="px-6 py-4">
                        <button
  type="button"
  disabled={!showEdit}
  onClick={() => toggleStatus(item)}
  className={`rounded-full px-3 py-1 text-xs font-semibold ${!showEdit ? "cursor-default" : ""} ${
    String(item.status) === "1"
      ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
      : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
  }`}
>
                          {String(item.status) === "1" ? "Active" : "Inactive"}
                        </button>
                      </td>
                    )}
                    {visibleColumns.createdAt && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {formatDate(item.createdAt)}
                      </td>
                    )}
                    <div className="flex items-center gap-2">
  {showEdit && (
    <button
      type="button"
      onClick={() => openEdit(item)}
      title="Edit"
      className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:hover:bg-blue-900/20"
    >
      <Pencil size={16} />
    </button>
  )}
  {showDelete && (
    <button
      type="button"
      onClick={() => deleteCategory(item)}
      title="Delete"
      className="rounded-lg p-2 text-red-600 transition hover:bg-red-50 dark:hover:bg-red-900/20"
    >
      <Trash2 size={16} />
    </button>
  )}
</div>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={currentPage}
          totalPages={totalPages}
          totalCount={sortedCategories.length}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(value) => {
            setLimit(Number(value));
            setPage(1);
          }}
        />
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
          <div className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <h2 className="text-lg font-semibold">
                {editingId ? "Edit Category" : "Add Category"}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={saveCategory} className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Category Name <span className="text-red-500">*</span>
                </label>
                <input
                  value={form.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  className={inputClass}
                  placeholder="Enter category name"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Category Image
                </label>
                <ImageUpload
                  file={form.imageFile}
                  setFile={(file) => updateField("imageFile", file)}
                  currentImage={form.image}
                  setRemoveImage={(remove) =>
                    updateField("removeImage", remove)
                  }
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Status
                </label>
                <div className="flex items-center gap-3">
                  <StatusToggle
                    checked={form.status === "1"}
                    onChange={(checked) =>
                      updateField("status", checked ? "1" : "0")
                    }
                  />
                  <span className="text-sm text-gray-600">
                    {form.status === "1" ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Meta Title
                </label>
                <input
                  value={form.metaTitle}
                  onChange={(e) => updateField("metaTitle", e.target.value)}
                  className={inputClass}
                  maxLength={100}
                  placeholder="Enter SEO title"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Meta Keywords
                </label>
                <ChipInput
                  value={form.metaKeyword}
                  onChange={(value) => updateField("metaKeyword", value)}
                  placeholder="Type a keyword and press Enter"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Meta Description
                </label>
                <textarea
                  rows={4}
                  value={form.metaDescription}
                  onChange={(e) =>
                    updateField("metaDescription", e.target.value)
                  }
                  className={inputClass}
                  placeholder="Enter SEO description"
                />
              </div>

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border px-4 py-2.5 text-sm hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-green-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Category"
                      : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
