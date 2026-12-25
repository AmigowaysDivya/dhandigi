import { formatSystemDate } from "@/utils/commonfunctions";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Edit3,
  Trash2,
  Plus,
  Image as ImageIcon,
  FolderOpen,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../../api/Urls";
import TablePagination from "../../../../components/ui/TablePagination";
import TableToolbar from "../../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../../components/ui/ConfirmToggle";
import TicketCategoryModal from "./TicketCategoryModal";

const STATUS_OPTIONS = [
  { value: "1", label: "Active" },
  { value: "0", label: "Inactive" },
];

export default function TicketCategory() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");
  const [visibleColumns, setVisibleColumns] = useState({
    id: true,
    image: true,
    title: true,
    description: true,
    status: true,
    createdAt: true,
  });
  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);

  const columns = [
    { key: "id", label: "Category ID", sortable: true },
    { key: "image", label: "Image", sortable: false },
    { key: "title", label: "Category Title", sortable: true },
    { key: "description", label: "Description", sortable: false },
    { key: "status", label: "Status", sortable: true },
    { key: "createdAt", label: "Created Date", sortable: true },
  ];

  const getToken = () => localStorage.getItem("token");

  const handleAuthError = useCallback(() => {
    toast.error("Your session has expired. Please log in again.");
    localStorage.clear();
    navigate("/login");
  }, [navigate]);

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

  const fetchCategories = useCallback(async () => {
    const token = getToken();
    if (!token) {
      handleAuthError();
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(GetbaseUrl_Url("ticket-category/list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          page,
          limit,
          search,
          ...(statusFilter !== "" ? { status: Number(statusFilter) } : {}),
          sortField: sortField || "createdAt",
          sortOrder: sortOrder || "desc",
        }),
      });

      if (response.status === 401) {
        handleAuthError();
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to fetch ticket categories.");
      }
      setCategories(result.data || []);
      setTotalPages(result.pagination?.totalPages || 1);
      setTotalCount(result.pagination?.totalCount || 0);
    } catch (error) {
      console.error("Fetch ticket categories error:", error);
      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    search,
    statusFilter,
    sortField,
    sortOrder,
    handleAuthError,
  ]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const handleDelete = async (id) => {
    const token = getToken();
    if (!token) {
      handleAuthError();
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Ticket Category?",
      text: "Are you sure you want to delete this category?",
      confirmText: "Delete",
    });
    if (!confirmed) return;

    try {
      const response = await fetch(GetbaseUrl_Url("ticket-category/delete"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id }),
      });
      if (response.status === 401) {
        handleAuthError();
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to delete ticket category.");
      }
      toast.success(result.message || "Ticket category deleted successfully.");
      if (categories.length === 1 && page > 1)
        setPage((previous) => previous - 1);
      else fetchCategories();
    } catch (error) {
      console.error("Delete ticket category error:", error);
      toast.error(error.message || "Failed to delete category.");
    }
  };

  const openAddModal = () => {
    setIsEdit(false);
    setSelectedCategory(null);
    setShowModal(true);
  };

  const openEditModal = (category) => {
    setIsEdit(true);
    setSelectedCategory(category);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedCategory(null);
  };

  const handleSaveSuccess = () => {
    closeModal();
    fetchCategories();
  };

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  const getCategoryImageUrl = (category) => {
    if (category?.imageUrl) return category.imageUrl;
    const image = category?.image;
    if (!image) return "";
    if (/^https?:\/\//i.test(image)) return image;
    return GetbaseUrl_Url(
      `uploads/ticket-categories/${String(image).replace(/^\/+/, "")}`,
    );
  };

  const handleFilterChange = (key, value) => {
    if (key === "status") {
      setStatusFilter(value);
      setPage(1);
    }
  };

  const handleClear = () => {
    setSearch("");
    setStatusFilter("");
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const filters = [
    {
      key: "status",
      type: "select",
      label: "Status",
      placeholder: "All Statuses",
      value: statusFilter,
      options: STATUS_OPTIONS,
    },
  ];

  const columnCount = Object.values(visibleColumns).filter(Boolean).length + 2;

  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Ticket Categories
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage your support ticket categories.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 font-medium text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Plus size={18} /> Add Category
        </button>
      </div>

      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        filters={filters}
        onFilterChange={handleFilterChange}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={handleClear}
      />

      <div className="mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  S.No
                </th>
                {visibleColumns.id && (
                  <th
                    onClick={() => handleSort("id")}
                    className="cursor-pointer whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300"
                  >
                    Category ID{" "}
                    {sortField === "id"
                      ? sortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "↕"}
                  </th>
                )}
                {visibleColumns.title && (
                  <th
                    onClick={() => handleSort("title")}
                    className="cursor-pointer whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300"
                  >
                    Category Title{" "}
                    {sortField === "title"
                      ? sortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "↕"}
                  </th>
                )}
                {visibleColumns.image && (
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300">
                    Image
                  </th>
                )}
                {visibleColumns.description && (
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase text-gray-600 dark:text-gray-300">
                    Description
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
                    Loading ticket categories...
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} className="px-6 py-12 text-center">
                    <FolderOpen
                      className="mx-auto mb-3 text-gray-300"
                      size={36}
                    />
                    <p className="font-medium text-gray-600 dark:text-gray-300">
                      No ticket categories found
                    </p>
                    <p className="mt-1 text-sm text-gray-400">
                      Add a category to get started.
                    </p>
                  </td>
                </tr>
              ) : (
                categories.map((category, index) => (
                  <tr
                    key={category.id}
                    className="transition hover:bg-gray-50 dark:hover:bg-gray-800/60"
                  >
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                      {(page - 1) * limit + index + 1}
                    </td>
                    {visibleColumns.id && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {category.id}
                      </td>
                    )}
                    {visibleColumns.title && (
                      <td className="max-w-xs px-6 py-4 text-sm font-semibold text-gray-800 dark:text-gray-100">
                        <span className="break-words">{category.title}</span>
                      </td>
                    )}
                    {visibleColumns.image && (
                      <td className="px-6 py-4">
                        {getCategoryImageUrl(category) ? (
                          <img
                            src={getCategoryImageUrl(category)}
                            alt={category.title || "Ticket category"}
                            className="h-12 w-12 rounded-lg border border-gray-200 object-cover dark:border-gray-700"
                            onError={(event) => {
                              event.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-gray-100 text-gray-400 dark:bg-gray-800">
                            <ImageIcon size={20} />
                          </div>
                        )}
                      </td>
                    )}
                    {visibleColumns.description && (
                      <td className="max-w-md px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        <p className="whitespace-pre-wrap break-words">
                          {category.description || "-"}
                        </p>
                      </td>
                    )}
                    {visibleColumns.status && (
                      <td className="whitespace-nowrap px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${Number(category.status) === 1 ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"}`}
                        >
                          {Number(category.status) === 1
                            ? "Active"
                            : "Inactive"}
                        </span>
                      </td>
                    )}
                    {visibleColumns.createdAt && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {formatDate(category.createdAt)}
                      </td>
                    )}
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(category)}
                          title="Edit Category"
                          className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:hover:bg-blue-900/20"
                        >
                          <Edit3 size={17} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(category.id)}
                          title="Delete Category"
                          className="rounded-lg p-2 text-red-600 transition hover:bg-red-50 dark:hover:bg-red-900/20"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(value) => {
            setLimit(Number(value));
            setPage(1);
          }}
        />
      </div>

      <TicketCategoryModal
        open={showModal}
        onClose={closeModal}
        isEdit={isEdit}
        data={selectedCategory}
        onSuccess={handleSaveSuccess}
      />
    </>
  );
}
