import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Download,
  FolderOpen,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import RichTextEditor from "../../components/ui/RichTextEditor";
import {
  ChipInput,
  ImageUpload,
  StatusToggle,
  EmployeeLazySelect,
  MultiSelectDropdown,
} from "./BlogFormFields";
import { usePermissions } from "../../utils/usePermissions";

const emptyForm = {
  newsTitle: "",
  seoUrl: "",
  category: [],
  image: "",
  imageFile: null,
  removeImage: false,
  newsContent: "",
  tags: [],
  employee: "",
  status: "1",
  metaTitle: "",
  metaKeyword: [],
  metaDescription: "",
  createdAt: new Date().toISOString().slice(0, 10),
};

const getHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

const formatDate = (value) => { return formatSystemDate(value, "-"); };

const extractArray = (result, keys = []) => {
  const candidates = [
    result?.data,
    ...keys.map((key) => result?.[key]),
    ...keys.map((key) => result?.data?.[key]),
    result?.data?.data,
  ];
  return candidates.find(Array.isArray) || [];
};

// Converts a title into a URL-friendly slug: "My Blog Title!" -> "my-blog-title"
const slugify = (text = "") =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Accepts an array, a JSON string, or a comma separated string -> clean string array
const toStringArray = (value) => {
  let list = value;

  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      list = list.split(",");
    }
  }

  if (!Array.isArray(list)) return [];

  return list.map((item) => String(item).trim()).filter(Boolean);
};

export default function BlogSettings() {
  const { canAdd, canEdit, canDelete, isAdmin } = usePermissions(
    "Blog Management - Blog Settings"
  );
  const allowAdd = isAdmin || canAdd;
  const allowEdit = isAdmin || canEdit;
  const allowDelete = isAdmin || canDelete;
  const showActions = allowEdit || allowDelete;

  const [posts, setPosts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [employees, setEmployees] = useState([]);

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
  const [commentsBlog, setCommentsBlog] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [deletingCommentId, setDeletingCommentId] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState({
    category: true,
    employee: true,
    comments: true,
    status: true,
    createdAt: true,
    updatedAt: true,
  });

  const columns = [
    { key: "newsTitle", label: "Blog Title" },
    { key: "seoUrl", label: "SEO URL" },
    { key: "category", label: "Categories" },
    { key: "employee", label: "Employee" },
    { key: "comments", label: "Comments" },
    { key: "status", label: "Status" },
    { key: "createdAt", label: "Created Date" },
    { key: "updatedAt", label: "Updated Date" },
  ];

  // Resolves employeeName whether the stored/selected value is employeeName, employeeId, _id, or an object
  const getEmployeeName = (value) => {
    if (!value) return "";
    if (typeof value === "object") {
      return (
        value.employeeName ||
        value.name ||
        value.employeeId ||
        value._id ||
        ""
      );
    }

    const val = String(value).trim();
    const matched = employees.find(
      (emp) =>
        String(emp?.employeeName ?? "") === val ||
        String(emp?.employeeId ?? "") === val ||
        String(emp?._id ?? "") === val ||
        String(emp?.id ?? "") === val
    );

    return matched?.employeeName || val;
  };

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

  const SortIcon = ({ field }) => (
    <span className="ml-1 text-xs text-gray-400 dark:text-gray-500">
      {sortField !== field ? "↕" : sortOrder === "asc" ? "↑" : "↓"}
    </span>
  );

  const inputClass =
    "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100";

  const fetchPosts = async () => {
    setLoading(true);
    try {
      const response = await fetch(GetbaseUrl_Url("blog-settings/list"), {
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
        throw new Error(result?.message || "Failed to load blog posts");
      }

      setPosts(extractArray(result, ["posts", "blogSettings", "blogs"]));
    } catch (error) {
      toast.error(error.message || "Unable to load blog posts");
    } finally {
      setLoading(false);
    }
  };

  const openComments = async (blog) => {
    setCommentsBlog(blog);
    setComments([]);
    setCommentsError("");
    setCommentsLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("blog-comment/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ blogId: blog.id }),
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
        throw new Error(result?.message || "Failed to load blog comments");
      }

      setComments(extractArray(result, ["comments"]));
    } catch (error) {
      setCommentsError(error.message || "Unable to load blog comments");
      toast.error(error.message || "Unable to load blog comments");
    } finally {
      setCommentsLoading(false);
    }
  };

  const deleteComment = async (comment) => {
    const confirmed = await confirmToggle({
      title: "Delete Blog Comment?",
      text: `Are you sure you want to delete the comment from "${comment.name}"?`,
      confirmText: "Delete",
    });
    if (!confirmed) return;

    setDeletingCommentId(comment.id);
    try {
      const response = await fetch(GetbaseUrl_Url("blog-comment/delete"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          id: comment.id,
          blogId: commentsBlog.id,
        }),
      });

      if (response.status === 401) {
        localStorage.clear();
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login";
        return;
      }

      const result = await response.json();

      if (
        !response.ok ||
        result?.success === false ||
        result?.status === false
      ) {
        throw new Error(result?.message || "Unable to delete blog comment");
      }

      setComments((previous) =>
        previous.filter((item) => item.id !== comment.id)
      );
      setPosts((previous) =>
        previous.map((post) =>
          post.id === commentsBlog.id
            ? {
                ...post,
                commentCount: Math.max(0, Number(post.commentCount || 0) - 1),
              }
            : post
        )
      );
      toast.success(result?.message || "Blog comment deleted");
    } catch (error) {
      toast.error(error.message || "Unable to delete blog comment");
    } finally {
      setDeletingCommentId(null);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await fetch(GetbaseUrl_Url("blog-category/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ status: "1" }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.message || "Failed to load categories");
      }

      setCategories(
        extractArray(result, ["categories"]).filter(
          (item) => String(item.status) === "1"
        )
      );
    } catch (error) {
      toast.error(error.message || "Unable to load categories");
    }
  };

  const fetchEmployees = async () => {
    try {
      const response = await fetch(GetbaseUrl_Url("blog-settings/employees"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({}),
      });

      const result = await response.json();

      if (
        !response.ok ||
        result?.success === false ||
        result?.status === false
      ) {
        throw new Error(result?.message || "Failed to load employees");
      }

      const list = extractArray(result, [
        "employees",
        "employeeList",
        "employee_list",
        "data",
      ]);

      setEmployees(list);
    } catch (error) {
      console.error("Employee list error:", error);
      toast.error(error.message || "Unable to load employees");
    }
  };

  useEffect(() => {
    fetchPosts();
    fetchCategories();
    fetchEmployees();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return posts.filter((item) => {
      const employeeName = getEmployeeName(item.employee);
      const matchesSearch =
        !term ||
        [item.newsTitle, item.seoUrl, employeeName].some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(term)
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
  }, [posts, employees, search, statusFilter, dateRange]);

  const sortedPosts = useMemo(() => {
    if (!sortField || !sortOrder) return filtered;
    return [...filtered].sort((a, b) => {
      let left = a?.[sortField] ?? "";
      let right = b?.[sortField] ?? "";
      if (sortField === "commentCount") {
        left = Number(left);
        right = Number(right);
      } else if (sortField === "createdAt" || sortField === "updatedAt") {
        left = left ? new Date(left).getTime() : 0;
        right = right ? new Date(right).getTime() : 0;
      } else if (sortField === "employee") {
        left = getEmployeeName(left).toLowerCase();
        right = getEmployeeName(right).toLowerCase();
      } else {
        left = String(left).toLowerCase();
        right = String(right).toLowerCase();
      }
      if (left < right) return sortOrder === "asc" ? -1 : 1;
      if (left > right) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });
  }, [filtered, employees, sortField, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(sortedPosts.length / limit));
  const currentPage = Math.min(page, totalPages);
  const paginated = sortedPosts.slice(
    (currentPage - 1) * limit,
    currentPage * limit
  );

  const updateField = (key, value) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  // Typing the title also fills the SEO URL until the user edits it manually.
  const handleTitleChange = (value) => {
    setForm((previous) => ({
      ...previous,
      newsTitle: value,
      seoUrl: slugTouched ? previous.seoUrl : slugify(value),
    }));
  };

  const handleSeoUrlChange = (value) => {
    // Clearing the field switches back to auto mode.
    setSlugTouched(value.trim() !== "");
    updateField("seoUrl", slugify(value));
  };

  const openCreate = () => {
    if (!allowAdd) return toast.error("You don't have permission to add blogs");
    setEditingId(null);
    setForm(emptyForm);
    setSlugTouched(false);
    setShowModal(true);
  };

  const openEdit = (item) => {
    if (!allowEdit)
      return toast.error("You don't have permission to edit blogs");
    setEditingId(item.id);
    // Existing posts keep their saved slug unless the user changes it.
    setSlugTouched(
      !!item.seoUrl && item.seoUrl !== slugify(item.newsTitle || "")
    );

    // Always store category IDs as strings for the dropdown.
    const selectedCategories = toStringArray(item.category);
    const selectedTags = toStringArray(item.tags);
    const selectedMetaKeywords = toStringArray(item.metaKeyword);

    setForm({
      newsTitle: item.newsTitle || "",
      seoUrl: item.seoUrl || "",
      category: selectedCategories,
      image: item.image || "",
      imageFile: null,
      removeImage: false,
      newsContent: item.newsContent || "",
      tags: selectedTags,
      employee: getEmployeeName(item.employee),
      status: String(item.status ?? "1"),
      metaTitle: item.metaTitle || "",
      metaKeyword: selectedMetaKeywords,
      metaDescription: item.metaDescription || "",
      createdAt: item.createdAt ? new Date(item.createdAt).toISOString().slice(0, 10) : "",
    });

    setShowModal(true);
  };

  const savePost = async (event) => {
    event.preventDefault();

    if (!form.newsTitle.trim()) {
      toast.error("Please enter a blog title");
      return;
    }

    if (!form.newsContent.trim()) {
      toast.error("Please enter blog content");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);

    if (form.createdAt && form.createdAt > today) {
      toast.error("Created date cannot be a future date");
      return;
    }

    // If the slug was left empty, build it from the title.
    const finalSeoUrl = slugify(form.seoUrl || form.newsTitle);
    const selectedEmployeeName = getEmployeeName(form.employee);

    setSaving(true);
    try {
      const payload = new FormData();

      if (editingId) payload.append("id", String(editingId));

      payload.append("newsTitle", form.newsTitle.trim());
      payload.append("seoUrl", finalSeoUrl);
      payload.append("createdAt", form.createdAt);
      payload.append("category", JSON.stringify(form.category));
      payload.append("newsContent", form.newsContent);
      payload.append("tags", JSON.stringify(form.tags));
      payload.append("employee", selectedEmployeeName || "");
      payload.append("status", form.status);

      // SEO fields
      payload.append("metaTitle", form.metaTitle.trim());
      payload.append("metaKeyword", JSON.stringify(form.metaKeyword));
      payload.append("metaDescription", form.metaDescription.trim());

      if (form.imageFile) {
        payload.append("image", form.imageFile);
      }

      if (form.removeImage) {
        payload.append("removeImage", "true");
      }

      const response = await fetch(GetbaseUrl_Url("blog-settings/save"), {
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
        throw new Error(result?.message || "Unable to save blog post");
      }

      toast.success(result?.message || "Blog post saved successfully");
      setShowModal(false);
      await fetchPosts();
    } catch (error) {
      toast.error(error.message || "Unable to save blog post");
    } finally {
      setSaving(false);
    }
  };

  const deletePost = async (item) => {
    const confirmed = await confirmToggle({
      title: "Delete Blog Post?",
      text: `Are you sure you want to delete "${item.newsTitle}"?`,
      confirmText: "Delete",
    });
    if (!confirmed) return;

    try {
      const response = await fetch(GetbaseUrl_Url("blog-settings/delete"), {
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
        throw new Error(result?.message || "Unable to delete blog post");
      }

      toast.success(result?.message || "Blog post deleted");
      await fetchPosts();
    } catch (error) {
      toast.error(error.message || "Unable to delete blog post");
    }
  };

  const toggleStatus = async (item) => {
    const nextStatus = String(item.status) === "1" ? "0" : "1";

    try {
      const response = await fetch(GetbaseUrl_Url("blog-settings/save"), {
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

      toast.success("Blog status updated");
      await fetchPosts();
    } catch (error) {
      toast.error(error.message || "Unable to update status");
    }
  };

  const exportCSV = () => {
    if (!filtered.length) {
      toast.error("No blog posts to export");
      return;
    }

    const rows = filtered.map((item) => ({
      ID: item.id,
      Title: item.newsTitle || "",
      "SEO URL": item.seoUrl || "",
      Categories: toStringArray(item.category).join(", "),
      Comments: Number(item.commentCount || 0),
      Tags: toStringArray(item.tags).join(", "),
      "Meta Title": item.metaTitle || "",
      "Meta Keywords": toStringArray(item.metaKeyword).join(", "),
      "Meta Description": item.metaDescription || "",
      Employee: getEmployeeName(item.employee) || "",
      Status: String(item.status) === "1" ? "Active" : "Inactive",
      "Created Date": formatDate(item.createdAt),
    }));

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
    link.download = "blog-settings.csv";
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

  const categoryNames = (value) => {
    const ids = toStringArray(value);

    if (!ids.length) return "-";

    return ids
      .map((id) => {
        const category = categories.find((item) => String(item.id) === id);
        return category?.name || category?.categoryName || id;
      })
      .join(", ");
  };

  const columnCount =
    Object.values(visibleColumns).filter(Boolean).length + (showActions ? 4 : 3);

  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Blogs
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Create and manage blog posts, categories, and SEO details.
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
          {allowAdd && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 font-medium text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <Plus size={18} /> Add Blog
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
        filters={[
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
        ]}
        onFilterChange={(key, value) => {
          if (key === "status") {
            setStatusFilter(value || "all");
            setPage(1);
          }
        }}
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
        showColumnSelector={true}
      />

      <div className="mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px]">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  S.No
                </th>
                {[
                  ["newsTitle", "Blog Title", true],
                  ["seoUrl", "SEO URL", true],
                  ["category", "Categories", visibleColumns.category],
                  ["employee", "Employee", visibleColumns.employee],
                  ["comments", "Comments", visibleColumns.comments],
                  ["status", "Status", visibleColumns.status],
                  ["createdAt", "Created Date", visibleColumns.createdAt],
                  ["updatedAt", "Updated Date", visibleColumns.updatedAt],
                ]
                  .filter(([, , show]) => show)
                  .map(([field, label]) => (
                    <th
                      key={field}
                      className="cursor-pointer whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handleSort(
                            field === "comments" ? "commentCount" : field
                          )
                        }
                        className="inline-flex items-center hover:text-green-700 dark:hover:text-green-200"
                      >
                        {label}{" "}
                        <SortIcon
                          field={field === "comments" ? "commentCount" : field}
                        />
                      </button>
                    </th>
                  ))}
                {showActions && (
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300">
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="px-6 py-12 text-center text-gray-500 dark:text-gray-400"
                  >
                    Loading blog posts...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} className="px-6 py-12 text-center">
                    <FolderOpen
                      className="mx-auto mb-3 text-gray-300"
                      size={36}
                    />
                    <p className="font-medium text-gray-600 dark:text-gray-300">
                      No blog posts found
                    </p>
                    <p className="mt-1 text-sm text-gray-400">
                      Add a blog post to get started.
                    </p>
                  </td>
                </tr>
              ) : (
                paginated.map((item, index) => (
                  <tr
                    key={item.id}
                    className="transition hover:bg-gray-50 dark:hover:bg-gray-800/60"
                  >
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                      {(currentPage - 1) * limit + index + 1}
                    </td>
                    <td className="max-w-xs px-6 py-4 text-sm font-semibold text-gray-800 dark:text-gray-100">
                      <div className="line-clamp-2">
                        {item.newsTitle || "-"}
                      </div>
                    </td>
                    <td className="max-w-xs px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                      <div className="truncate">{item.seoUrl || "-"}</div>
                    </td>
                    {visibleColumns.category && (
                      <td className="max-w-xs px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        <div className="line-clamp-2">
                          {categoryNames(item.category)}
                        </div>
                      </td>
                    )}
                    {visibleColumns.employee && (
                      <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {getEmployeeName(item.employee) || "-"}
                      </td>
                    )}
                    {visibleColumns.comments && (
                      <td className="px-6 py-4 text-sm">
                        <button
                          type="button"
                          onClick={() => openComments(item)}
                          className="font-semibold text-green-700 underline decoration-green-300 underline-offset-2 transition hover:text-green-900 dark:text-emerald-400 dark:hover:text-emerald-300"
                          aria-label={`View ${Number(
                            item.commentCount || 0
                          )} comments for ${item.newsTitle || "blog"}`}
                        >
                          {Number(item.commentCount || 0)}
                        </button>
                      </td>
                    )}
                    {visibleColumns.status && (
                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() => allowEdit && toggleStatus(item)}
                          disabled={!allowEdit}
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            !allowEdit ? "cursor-default" : ""
                          } ${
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
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                        {formatDate(item.createdAt)}
                      </td>
                    )}
                    {visibleColumns.updatedAt && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                        {formatDate(item.updatedAt)}
                      </td>
                    )}
                    {showActions && (
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="flex items-center gap-2">
                          {allowEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              title="Edit blog"
                              className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:hover:bg-blue-900/20"
                            >
                              <Pencil size={16} />
                            </button>
                          )}
                          {allowDelete && (
                            <button
                              type="button"
                              onClick={() => deletePost(item)}
                              title="Delete blog"
                              className="rounded-lg p-2 text-red-600 transition hover:bg-red-50 dark:hover:bg-red-900/20"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={currentPage}
          totalPages={totalPages}
          totalCount={sortedPosts.length}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(value) => {
            setLimit(Number(value));
            setPage(1);
          }}
        />
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-5 w-full max-w-4xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <h2 className="text-lg font-semibold">
                {editingId ? "Edit Blog Post" : "Add Blog Post"}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={savePost} className="space-y-5 p-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    Blog Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    value={form.newsTitle}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    className={inputClass}
                    placeholder="Enter blog title"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    SEO URL
                  </label>
                  <input
                    value={form.seoUrl}
                    onChange={(e) => handleSeoUrlChange(e.target.value)}
                    className={inputClass}
                    placeholder="Auto-generated from title"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    Created Date
                  </label>
                  <input
                    type="date"
                    value={form.createdAt}
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => updateField("createdAt", e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    Employee
                  </label>

                  <EmployeeLazySelect
                    value={form.employee}
                    onChange={(value) =>
                      updateField("employee", getEmployeeName(value))
                    }
                    getHeaders={getHeaders}
                    getBaseUrl={GetbaseUrl_Url}
                    pageSize={20}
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

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">
                    Categories
                  </label>

                  <MultiSelectDropdown
                    options={categories}
                    value={form.category}
                    onChange={(value) => updateField("category", value)}
                    placeholder="Search and select categories"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium">
                    Featured Image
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

                <div className="md:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium">
                    Tags
                  </label>

                  <ChipInput
                    value={form.tags}
                    onChange={(value) => updateField("tags", value)}
                    placeholder="Type a tag and press Enter"
                  />
                </div>

                <div className="rounded-xl border border-gray-200 p-4 md:col-span-2">
                  <h3 className="mb-3 text-sm font-semibold text-gray-800">
                    SEO Settings
                  </h3>

                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium">
                        Meta Title
                      </label>
                      <input
                        value={form.metaTitle}
                        onChange={(e) =>
                          updateField("metaTitle", e.target.value)
                        }
                        className={inputClass}
                        placeholder="Enter meta title"
                        maxLength={70}
                      />
                      <p className="mt-1 text-xs text-gray-400">
                        {form.metaTitle.length}/70 characters
                      </p>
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
                        value={form.metaDescription}
                        onChange={(e) =>
                          updateField("metaDescription", e.target.value)
                        }
                        className={`${inputClass} min-h-[90px] resize-y`}
                        placeholder="Enter meta description"
                        maxLength={160}
                      />
                      <p className="mt-1 text-xs text-gray-400">
                        {form.metaDescription.length}/160 characters
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Blog Content <span className="text-red-500">*</span>
                </label>
                <RichTextEditor
                  value={form.newsContent}
                  onChange={(value) => updateField("newsContent", value)}
                  placeholder="Write your blog content..."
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
                      ? "Update Blog"
                      : "Save Blog"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {commentsBlog && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
          <div className="my-5 w-full max-w-3xl rounded-2xl bg-white shadow-xl dark:bg-gray-900">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-gray-700">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  Blog Comments
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  {commentsBlog.newsTitle || "Blog post"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCommentsBlog(null);
                  setComments([]);
                }}
                className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
                aria-label="Close comments"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-3 overflow-y-auto p-5">
              {commentsLoading ? (
                <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                  Loading comments...
                </p>
              ) : commentsError ? (
                <p className="py-10 text-center text-sm text-red-600">
                  {commentsError}
                </p>
              ) : comments.length === 0 ? (
                <div className="py-10 text-center">
                  <FolderOpen
                    className="mx-auto mb-3 text-gray-300"
                    size={36}
                  />
                  <p className="font-medium text-gray-600 dark:text-gray-300">
                    No comments found
                  </p>
                </div>
              ) : (
                comments.map((comment) => (
                  <article
                    key={comment.id}
                    className="rounded-xl border border-gray-200 p-4 dark:border-gray-700"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-800 dark:text-gray-100">
                          {comment.name || "Anonymous"}
                        </p>
                        <p className="mt-0.5 break-all text-sm text-gray-500 dark:text-gray-400">
                          {comment.email || "-"}
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          {comment.createdAt
                            ? formatSystemDate(comment.createdAt, "-")
                            : "-"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {allowDelete && (
                          <button
                            type="button"
                            onClick={() => deleteComment(comment)}
                            disabled={deletingCommentId === comment.id}
                            title="Delete comment"
                            className="rounded-lg p-2 text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-red-900/20"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-700 dark:text-gray-300">
                      {comment.comment}
                    </p>
                  </article>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}