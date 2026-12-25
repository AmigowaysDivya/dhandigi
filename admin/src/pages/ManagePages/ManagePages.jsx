import { useEffect, useRef, useState } from "react";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "@/api/Urls";
import RichTextEditor from "@/components/ui/RichTextEditor";
import { useNavigate } from "react-router-dom";

const entriesOptions = [10, 25, 50, 100];

const defaultFilters = {
  search: "",
  category: "",
  status: "",
  hiddenPage: "",
};

const getDefaultFormState = () => ({
  id: null,
  pageName: "",
  pageTitle: "",
  seourl: "",
  category: "",
  parent: "",
  hiddenPage: "NO",
  status: "1",
  description: "",
  metaTitle: "",
  metaTag: [],
  metaDescription: "",
});

/**
 * Normalize metaTag so the frontend always works with an array.
 *
 * Supports:
 * - Array: ["gold", "investment"]
 * - JSON string: '["gold","investment"]'
 * - Comma string: "gold, investment"
 * - Empty/null/undefined
 */
const normalizeMetaTags = (value) => {
  if (Array.isArray(value)) {
    return value
      .map((tag) => String(tag).trim())
      .filter(Boolean);
  }

  if (typeof value !== "string" || !value.trim()) {
    return [];
  }

  const trimmedValue = value.trim();

  // Try JSON first
  try {
    const parsed = JSON.parse(trimmedValue);

    if (Array.isArray(parsed)) {
      return parsed
        .map((tag) => String(tag).trim())
        .filter(Boolean);
    }

    if (typeof parsed === "string" && parsed.trim()) {
      return [parsed.trim()];
    }
  } catch {
    // Not JSON, continue with comma-separated handling
  }

  return trimmedValue
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
};

// Windowed page-number list
function getPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages = [1];

  if (current > 3) {
    pages.push("...");
  }

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (current < total - 2) {
    pages.push("...");
  }

  pages.push(total);

  return pages;
}

export default function ManageCms() {
  const navigate = useNavigate();

  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [filters, setFilters] = useState(defaultFilters);
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    total: 0,
    totalPages: 0,
  });

  const [sort, setSort] = useState({
    field: "id",
    order: "desc",
  });

  const [open, setOpen] = useState(false);
  const [selectedPage, setSelectedPage] = useState(null);

  const filterDebounceRef = useRef(null);

  /**
   * Load CMS pages
   */
  const loadPages = async (overrides = {}) => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      if (!token) {
        toast.error("Token has expired");
        navigate("/login");
        return;
      }

      const requestPage = overrides.page ?? page;
      const requestLimit =
        overrides.entriesPerPage ?? entriesPerPage;

      const requestSort = overrides.sort ?? sort;
      const requestFilters = overrides.filters ?? filters;

      const res = await fetch(GetbaseUrl_Url("list-cms"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token} `,
        },
        body: JSON.stringify({
          page: requestPage,
          limit: requestLimit,
          sortField: requestSort.field,
          sortOrder: requestSort.order,
          filters: requestFilters,
        }),
      });

      const result = await res.json();

      if (res.status === 401) {
        toast.error("Session expired. Please login again.");
        localStorage.removeItem("token");
        navigate("/login");
        return;
      }

      if (!res.ok || !result.success) {
        throw new Error(
          result.message || "Failed to load CMS pages"
        );
      }

      setPages(Array.isArray(result.data) ? result.data : []);

      setPagination(
        result.pagination || {
          total: 0,
          totalPages: 0,
        }
      );
    } catch (err) {
      console.error("Load CMS pages error:", err);

      toast.error(
        err.message || "Failed to load pages"
      );
    } finally {
      setLoading(false);
    }
  };

  /**
   * Initial load + pagination/sorting changes
   */
  useEffect(() => {
    loadPages();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, entriesPerPage, sort]);

  /**
   * Cleanup debounce timer when component unmounts
   */
  useEffect(() => {
    return () => {
      if (filterDebounceRef.current) {
        clearTimeout(filterDebounceRef.current);
      }
    };
  }, []);

  /**
   * Handle filter changes
   */
  const handleFilterChange = (key, value) => {
    const nextFilters = {
      ...filters,
      [key]: value,
    };

    setFilters(nextFilters);

    if (filterDebounceRef.current) {
      clearTimeout(filterDebounceRef.current);
    }

    filterDebounceRef.current = setTimeout(() => {
      setPage(1);

      loadPages({
        filters: nextFilters,
        page: 1,
      });
    }, 400);
  };

  /**
   * Clear all filters
   */
  const handleClearFilters = () => {
    if (filterDebounceRef.current) {
      clearTimeout(filterDebounceRef.current);
    }

    setFilters(defaultFilters);
    setPage(1);

    loadPages({
      filters: defaultFilters,
      page: 1,
    });
  };

  /**
   * Handle sorting
   */
  const handleSort = (field) => {
    setSort((prev) => ({
      field,
      order:
        prev.field === field && prev.order === "asc"
          ? "desc"
          : "asc",
    }));

    setPage(1);
  };

  /**
   * Sort indicator
   */
  const sortIndicator = (field) => {
    if (sort.field !== field) {
      return "⇅";
    }

    return sort.order === "asc" ? "↑" : "↓";
  };

  /**
   * Add page
   */
  const handleAdd = () => {
    setSelectedPage(null);
    setOpen(true);
  };

  /**
   * Edit page
   */
  const handleEdit = (row) => {
    setSelectedPage({
      id: row.id,
      pageName: row.pageName || "",
      pageTitle: row.pageTitle || "",
      seourl: row.seourl || "",
      category: row.category || "",
      parent: row.parent
        ? String(row.parent)
        : "",
      hiddenPage: row.hiddenPage || "NO",
      status: row.status ?? "1",
      description: row.description || "",
      metaTitle: row.metaTitle || "",

      // IMPORTANT:
      // Always convert metaTag into an array
      metaTag: normalizeMetaTags(row.metaTag),

      metaDescription:
        row.metaDescription || "",
    });

    setOpen(true);
  };

  /**
   * Submit CMS page
   */
  const handleSubmit = async (form) => {
    const token = localStorage.getItem("token");

    // Validate token
    if (!token) {
      toast.error("Token has expired");
      navigate("/login");
      return;
    }

    // Validate Page Name
    if (!form.pageName?.trim()) {
      toast.error("Page Name is required");
      return;
    }

    // Validate Page Title
    if (!form.pageTitle?.trim()) {
      toast.error("Page Title is required");
      return;
    }

    // Optional SEO URL validation
    // if (form.seourl?.trim()) {
    //   const seoUrl = form.seourl.trim();

    //   if (
    //     !seoUrl.startsWith("/") &&
    //     !seoUrl.startsWith("http://") &&
    //     !seoUrl.startsWith("https://")
    //   ) {
    //     toast.error(
    //       "SEO URL must start with / or http:// or https://"
    //     );
    //     return;
    //   }
    // }

    try {
      setSaving(true);

      const payload = {
        ...form,

        pageName: form.pageName.trim(),
        pageTitle: form.pageTitle.trim(),
        seourl: form.seourl?.trim() || "",
        category: form.category?.trim() || "",
        metaTitle: form.metaTitle?.trim() || "",
        metaDescription:
          form.metaDescription?.trim() || "",

        // Always send metaTag as array
        metaTag: normalizeMetaTags(form.metaTag),
      };

      const res = await fetch(
        GetbaseUrl_Url("save-cms"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token} `,
          },
          body: JSON.stringify(payload),
        }
      );

      const result = await res.json();

      if (res.status === 401) {
        toast.error(
          "Session expired. Please login again."
        );

        localStorage.removeItem("token");
        navigate("/login");
        return;
      }

      if (!res.ok || !result.success) {
        throw new Error(
          result.message || "Failed to save page"
        );
      }

      toast.success(
        result.message || "Saved successfully"
      );

      setOpen(false);
      setSelectedPage(null);

      await loadPages();
    } catch (err) {
      console.error("Save CMS error:", err);

      toast.error(
        err.message || "Failed to save"
      );
    } finally {
      setSaving(false);
    }
  };

  /**
   * Delete page
   */
  const handleDelete = async (id) => {
    if (
      !window.confirm(
        "Delete this page? This cannot be undone."
      )
    ) {
      return;
    }

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        toast.error("Token has expired");
        navigate("/login");
        return;
      }

      const res = await fetch(
        GetbaseUrl_Url("delete-cms"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token} `,
          },
          body: JSON.stringify({ id }),
        }
      );

      const result = await res.json();

      if (res.status === 401) {
        toast.error(
          "Session expired. Please login again."
        );

        localStorage.removeItem("token");
        navigate("/login");
        return;
      }

      if (!res.ok || !result.success) {
        throw new Error(
          result.message || "Failed to delete page"
        );
      }

      toast.success(
        result.message || "Deleted successfully"
      );

      await loadPages();
    } catch (err) {
      console.error("Delete CMS error:", err);

      toast.error(
        err.message || "Failed to delete"
      );
    }
  };

  const from =
    pagination.total === 0
      ? 0
      : (page - 1) * entriesPerPage + 1;

  const to = Math.min(
    page * entriesPerPage,
    pagination.total
  );

  const columns = [
    {
      key: "pageName",
      label: "Page Name",
    },
    {
      key: "pageTitle",
      label: "Page Title",
    },
    {
      key: "category",
      label: "Category",
    },
    {
      key: "status",
      label: "Status",
    },
  ];

  const totalPages = pagination.totalPages || 1;

  return (
    <div className="min-h-full">
      {/* Header */}
      <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-[#086656]">
          CMS Pages
        </h2>

        <button
          type="button"
          onClick={handleAdd}
          className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 h-11 rounded-lg flex items-center gap-2 font-medium transition-colors"
        >
          <Plus size={18} />
          Add Page
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-slate-900">
        {/* Filter row */}
        <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-6 py-4 dark:border-gray-700">
          <input
            type="text"
            placeholder="Search by page name or title..."
            value={filters.search}
            onChange={(e) =>
              handleFilterChange(
                "search",
                e.target.value
              )
            }
            className="h-11 min-w-[200px] flex-1 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 dark:border-gray-600 dark:bg-slate-800 dark:text-gray-100 dark:placeholder:text-gray-500"
          />

          <input
            type="text"
            placeholder="Category"
            value={filters.category}
            onChange={(e) =>
              handleFilterChange(
                "category",
                e.target.value
              )
            }
            className="h-11 min-w-[140px] flex-1 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 dark:border-gray-600 dark:bg-slate-800 dark:text-gray-100 dark:placeholder:text-gray-500"
          />

          <select
            value={filters.status}
            onChange={(e) =>
              handleFilterChange(
                "status",
                e.target.value
              )
            }
            className="h-11 min-w-[140px] flex-1 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 dark:border-gray-600 dark:bg-slate-800 dark:text-gray-100"
          >
            <option value="">
              All Status
            </option>
            <option value="1">
              Active
            </option>
            <option value="0">
              Inactive
            </option>
          </select>

          <button
            type="button"
            onClick={handleClearFilters}
            className="h-11 min-w-[120px] flex-1 rounded-lg border border-gray-300 bg-white text-sm text-gray-600 transition-colors hover:bg-gray-50 dark:border-gray-600 dark:bg-slate-800 dark:text-gray-200 dark:hover:bg-slate-700"
          >
            Clear Filters
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead className="border-b border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-slate-800">
              <tr className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                <th className="px-6 py-4 text-left w-16">
                  S.No
                </th>

                {columns.map((col) => (
                  <th
                    key={col.key}
                    className="px-6 py-4 text-left"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleSort(col.key)
                      }
                      className="flex items-center gap-1.5 transition-colors hover:text-emerald-700 dark:hover:text-emerald-300"
                    >
                      {col.label}

                      <span className="text-xs text-gray-400">
                        {sortIndicator(col.key)}
                      </span>
                    </button>
                  </th>
                ))}

                <th className="px-6 py-4 text-left">
                  SEO URL
                </th>

                <th className="px-6 py-4 text-center w-28">
                  Action
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-gray-500"
                  >
                    Loading...
                  </td>
                </tr>
              ) : pages.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-gray-500"
                  >
                    No pages found
                  </td>
                </tr>
              ) : (
                pages.map((row, index) => (
                  <tr
                    key={row.id}
                    className="border-b border-gray-100 transition hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-slate-800/70"
                  >
                    <td className="px-6 py-4">
                      {(page - 1) *
                        entriesPerPage +
                        index +
                        1}
                    </td>

                    <td className="px-6 py-4 font-medium text-gray-900 dark:text-gray-100">
                      {row.pageName}
                    </td>

                    <td className="px-6 py-4">
                      {row.pageTitle}
                    </td>

                    <td className="px-6 py-4">
                      {row.category || "-"}
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${String(row.status) === "1"
                            ? "bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300"
                            : "bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-300"
                          } `}
                      >
                        {String(row.status) === "1"
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-blue-600 dark:text-blue-300">
                      {row.seourl || "-"}
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex justify-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            handleEdit(row)
                          }
                          className="rounded-lg p-2 text-indigo-600 transition hover:bg-indigo-50 hover:text-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
                          title="Edit"
                        >
                          <Pencil size={18} />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleDelete(row.id)
                          }
                          className="rounded-lg p-2 text-red-500 transition hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50"
                          title="Delete"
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

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-6 py-4 dark:border-gray-700">
          <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
            <span>Show</span>

            <select
              value={entriesPerPage}
              onChange={(e) => {
                setEntriesPerPage(
                  Number(e.target.value)
                );
                setPage(1);
              }}
              className="h-8 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-700 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 dark:border-gray-600 dark:bg-slate-800 dark:text-gray-100"
            >
              {entriesOptions.map((opt) => (
                <option
                  key={opt}
                  value={opt}
                >
                  {opt}
                </option>
              ))}
            </select>

            <span>entries</span>

            <span className="ml-2">
              Showing{" "}
              <strong>{from}</strong>{" "}
              to{" "}
              <strong>{to}</strong>{" "}
              of{" "}
              <strong>
                {pagination.total}
              </strong>{" "}
              entries
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setPage((p) =>
                  Math.max(1, p - 1)
                )
              }
              disabled={page <= 1}
              className="px-3 h-9 rounded-lg border border-gray-300 text-sm text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
            >
              Previous
            </button>

            {getPageNumbers(
              page,
              totalPages
            ).map((p, idx) =>
              p === "..." ? (
                <span
                  key={`e - ${idx} `}
                  className="px-2 text-sm text-gray-400"
                >
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() =>
                    setPage(p)
                  }
                  className={`h-9 w-9 rounded-lg text-sm font-medium transition-colors ${p === page
                      ? "bg-[#086656] text-white"
                      : "border border-gray-300 text-gray-600 hover:bg-gray-50"
                    } `}
                >
                  {p}
                </button>
              )
            )}

            <button
              type="button"
              onClick={() =>
                setPage((p) =>
                  Math.min(
                    totalPages,
                    p + 1
                  )
                )
              }
              disabled={
                page >= totalPages
              }
              className="px-3 h-9 rounded-lg border border-gray-300 text-sm text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Modal */}
      <CmsModal
        open={open}
        setOpen={setOpen}
        page={selectedPage}
        onSubmit={handleSubmit}
        saving={saving}
      />
    </div>
  );
}

function CmsModal({
  open,
  setOpen,
  page,
  onSubmit,
  saving,
}) {
  const [tab, setTab] = useState("general");
  const [form, setForm] = useState(
    getDefaultFormState()
  );

  const [parentOptions, setParentOptions] =
    useState([]);

  const [metaTagInput, setMetaTagInput] =
    useState("");

  /**
   * Populate form when modal opens
   */
  useEffect(() => {
    if (!open) {
      return;
    }

    setTab("general");
    setMetaTagInput("");

    if (page) {
      setForm({
        id: page.id,
        pageName: page.pageName || "",
        pageTitle: page.pageTitle || "",
        seourl: page.seourl || "",
        category: page.category || "",
        parent: page.parent || "",
        hiddenPage:
          page.hiddenPage || "NO",
        status:
          page.status ?? "1",
        description:
          page.description || "",
        metaTitle:
          page.metaTitle || "",

        // Always array
        metaTag: normalizeMetaTags(
          page.metaTag
        ),

        metaDescription:
          page.metaDescription || "",
      });
    } else {
      setForm(getDefaultFormState());
    }
  }, [page, open]);

  /**
   * Load parent page options
   */
  useEffect(() => {
    if (!open) {
      return;
    }

    const loadParentOptions = async () => {
      try {
        const token =
          localStorage.getItem("token");

        if (!token) {
          return;
        }

        const excludeParam = page?.id
          ? `? excludeId = ${page.id} `
          : "";

        const res = await fetch(
          `${GetbaseUrl_Url(
            "cms-parent-options"
          )
          }${excludeParam} `,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token} `,
            },
          }
        );

        const result = await res.json();

        if (res.status === 401) {
          localStorage.removeItem("token");
          return;
        }

        if (res.ok && result.success) {
          setParentOptions(
            Array.isArray(result.pages)
              ? result.pages
              : []
          );
        } else {
          setParentOptions([]);
        }
      } catch (err) {
        console.error(
          "Failed to load CMS parent options:",
          err
        );

        setParentOptions([]);
      }
    };

    loadParentOptions();
  }, [open, page]);

  /**
   * Normal input change
   */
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

  /**
   * Close modal
   */
  const handleClose = () => {
    if (saving) {
      return;
    }

    setForm(getDefaultFormState());
    setMetaTagInput("");
    setParentOptions([]);
    setTab("general");

    setOpen(false);
  };

  /**
   * Submit
   */
  const submit = (e) => {
    e.preventDefault();

    if (saving) {
      return;
    }

    onSubmit(form);
  };

  /**
   * Add meta tag
   */
  const addMetaTag = () => {
    const tag = metaTagInput.trim();

    if (!tag) {
      return;
    }

    const alreadyExists =
      form.metaTag.some(
        (existingTag) =>
          existingTag.toLowerCase() ===
          tag.toLowerCase()
      );

    if (alreadyExists) {
      toast.info("Keyword already added");
      setMetaTagInput("");
      return;
    }

    setForm((prev) => ({
      ...prev,
      metaTag: [
        ...prev.metaTag,
        tag,
      ],
    }));

    setMetaTagInput("");
  };

  /**
   * Remove meta tag
   */
  const removeMetaTag = (index) => {
    setForm((prev) => ({
      ...prev,
      metaTag: prev.metaTag.filter(
        (_, i) => i !== index
      ),
    }));
  };

  if (!open) {
    return null;
  }

  const tabButtonClass = (key) =>
    `px-5 h-10 rounded-lg text-sm font-semibold transition-colors ${tab === key
      ? "bg-[#086656] text-white"
      : "text-gray-600 hover:bg-gray-100"
    } `;

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={handleClose}
    >
      <div
        className="cms-modal w-full max-w-2xl max-h-[95vh] overflow-y-auto rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={(e) =>
          e.stopPropagation()
        }
      >
        {/* Modal header */}
        <div className="flex items-center justify-between border-b p-4">
          <h3 className="text-2xl font-bold text-gray-900">
            {page
              ? "Edit Page"
              : "Add Page"}
          </h3>

          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="p-2 hover:bg-gray-100 rounded-xl disabled:opacity-50"
          >
            <X
              size={24}
              className="text-gray-500"
            />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-4 flex items-center gap-2 border-b pb-4">
          <button
            type="button"
            onClick={() =>
              setTab("general")
            }
            className={tabButtonClass(
              "general"
            )}
          >
            General
          </button>

          <button
            type="button"
            onClick={() =>
              setTab("seo")
            }
            className={tabButtonClass(
              "seo"
            )}
          >
            SEO
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="p-4 space-y-5">
            {/* ================= GENERAL TAB ================= */}
            {tab === "general" && (
              <>
                {/* Page Name */}
                <div>
                  <label className="block mb-2 font-medium">
                    Page Name
                  </label>

                  <input
                    type="text"
                    name="pageName"
                    value={form.pageName}
                    onChange={
                      handleChange
                    }
                    className="w-full border rounded-lg p-3"
                    placeholder="e.g. About Us"
                    required
                  />
                </div>

                {/* Page Title */}
                <div>
                  <label className="block mb-2 font-medium">
                    Page Title
                  </label>

                  <input
                    type="text"
                    name="pageTitle"
                    value={
                      form.pageTitle
                    }
                    onChange={
                      handleChange
                    }
                    className="w-full border rounded-lg p-3"
                    placeholder="Displayed page heading"
                    required
                  />
                </div>

                {/* SEO URL */}
                <div>
                  <label className="block mb-2 font-medium">
                    SEO URL
                  </label>

                  <input
                    type="text"
                    name="seourl"
                    value={form.seourl}
                    onChange={
                      handleChange
                    }
                    className="w-full border rounded-lg p-3"
                    placeholder="/about-us"
                  />

                  <p className="mt-1 text-xs text-gray-500">
                    Example: /about-us
                  </p>
                </div>

                {/* Category */}
                <div>
                  <label className="block mb-2 font-medium">
                    Category
                  </label>

                  <input
                    type="text"
                    name="category"
                    value={
                      form.category
                    }
                    onChange={
                      handleChange
                    }
                    className="w-full border rounded-lg p-3"
                    placeholder="e.g. Company"
                  />
                </div>

                {/* Parent */}
                <div>
                  <label className="block mb-2 font-medium">
                    Parent Page
                  </label>

                  <select
                    name="parent"
                    value={
                      form.parent
                    }
                    onChange={
                      handleChange
                    }
                    className="w-full border rounded-lg p-3"
                  >
                    <option value="">
                      None
                    </option>

                    {parentOptions.map(
                      (opt) => (
                        <option
                          key={opt.id}
                          value={opt.id}
                        >
                          {opt.pageName}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Description */}
                <div>
                  <label className="block mb-2 font-medium">
                    Description
                  </label>

                  <RichTextEditor
                    value={
                      form.description
                    }
                    onChange={(value) =>
                      setForm(
                        (prev) => ({
                          ...prev,
                          description:
                            value,
                        })
                      )
                    }
                    placeholder="Page content..."
                    className="ckeditor-resizable"
                  />
                </div>

                {/* Status */}
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Status
                  </label>

                  <div className="flex items-center gap-3">
                    <span
                      className={`text-sm ${form.status === "0"
                          ? "text-red-600 font-semibold"
                          : "text-gray-500"
                        } `}
                    >
                      Inactive
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        setForm(
                          (prev) => ({
                            ...prev,
                            status:
                              String(
                                prev.status
                              ) === "1"
                                ? "0"
                                : "1",
                          })
                        )
                      }
                      className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${String(
                        form.status
                      ) === "1"
                          ? "bg-green-500"
                          : "bg-gray-300"
                        } `}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${String(
                          form.status
                        ) === "1"
                            ? "translate-x-8"
                            : "translate-x-1"
                          } `}
                      />
                    </button>

                    <span
                      className={`text-sm ${String(
                        form.status
                      ) === "1"
                          ? "text-green-600 font-semibold"
                          : "text-gray-500"
                        } `}
                    >
                      Active
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* ================= SEO TAB ================= */}
            {tab === "seo" && (
              <>
                {/* Meta Title */}
                <div>
                  <label className="block mb-2 font-medium">
                    Meta Title
                  </label>

                  <input
                    type="text"
                    name="metaTitle"
                    value={
                      form.metaTitle
                    }
                    onChange={
                      handleChange
                    }
                    className="w-full border rounded-lg p-3"
                    placeholder="Shown in the browser tab / search results"
                  />
                </div>

                {/* Meta Tags */}
                <div>
                  <label className="block mb-2 font-medium">
                    Meta Tag (Keywords)
                  </label>

                  <div className="w-full min-h-[50px] border rounded-lg p-2 flex flex-wrap gap-2 focus-within:ring-2 focus-within:ring-green-500">
                    {/* Existing tags */}
                    {Array.isArray(
                      form.metaTag
                    ) &&
                      form.metaTag.map(
                        (tag, index) => (
                          <span
                            key={`${tag} -${index} `}
                            className="flex items-center gap-2 bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm"
                          >
                            {tag}

                            <button
                              type="button"
                              onClick={() =>
                                removeMetaTag(
                                  index
                                )
                              }
                              className="text-green-700 hover:text-red-600 font-bold"
                              aria-label={`Remove ${tag} `}
                            >
                              ×
                            </button>
                          </span>
                        )
                      )}

                    {/* Tag input */}
                    <input
                      type="text"
                      value={
                        metaTagInput
                      }
                      onChange={(e) =>
                        setMetaTagInput(
                          e.target.value
                        )
                      }
                      onKeyDown={(e) => {
                        if (
                          e.key ===
                          "Enter"
                        ) {
                          e.preventDefault();
                          addMetaTag();
                        }
                      }}
                      className="flex-1 min-w-[150px] outline-none p-2"
                      placeholder={
                        form.metaTag
                          ?.length
                          ? "Add another keyword..."
                          : "Type keyword and press Enter"
                      }
                    />
                  </div>

                  <p className="mt-1 text-xs text-gray-500">
                    Type a keyword and press Enter
                    to add it.
                  </p>
                </div>

                {/* Meta Description */}
                <div>
                  <label className="block mb-2 font-medium">
                    Meta Description
                  </label>

                  <textarea
                    rows={4}
                    name="metaDescription"
                    value={
                      form.metaDescription
                    }
                    onChange={
                      handleChange
                    }
                    className="w-full border rounded-lg p-3"
                    placeholder="Shown under the title in search results"
                  />
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 p-4 border-t">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="px-6 py-3 rounded-lg border disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="bg-[#086656] hover:bg-[#0a7a67] disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-8 py-3 rounded-lg transition-colors"
            >
              {saving
                ? "Saving..."
                : page
                  ? "Update Page"
                  : "Save Page"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}