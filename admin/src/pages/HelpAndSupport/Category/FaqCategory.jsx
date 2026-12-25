import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import FaqCategoryModal from "./FaqCategoryModal";

export default function FaqCategory() {
  const navigate = useNavigate();

  // ========================================
  // TABLE DATA
  // ========================================

  const [categories, setCategories] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [visibleColumns, setVisibleColumns] = useState({
    name: true,
    createdAt: true,
    updatedAt: true,
  });

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);

  // ========================================
  // COLUMNS
  // ========================================

  const columns = [
    { key: "name", label: "Category Name" },
    { key: "createdAt", label: "Created Date" },
    { key: "updatedAt", label: "Updated Date" },
  ];

  // ========================================
  // SORT
  // ========================================

  const handleSort = (field) => {
    if (sortField !== field) {
      setSortField(field);
      setSortOrder("asc");
      return;
    }

    if (sortOrder === "asc") {
      setSortOrder("desc");
      return;
    }

    setSortField("");
    setSortOrder("");
  };

  // ========================================
  // FETCH CATEGORIES
  // ========================================

  const fetchCategories = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("faq-category/list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          page,
          limit,
          search,
          fromDate: dateRange.from
            ? dateRange.from.toISOString().slice(0, 10)
            : null,
          toDate: dateRange.to ? dateRange.to.toISOString().slice(0, 10) : null,
          sortField: sortField || "createdAt",
          sortOrder: sortOrder || "desc",
        }),
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();
        navigate("/login");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to fetch FAQ categories.");
      }

      setCategories(result.data || []);
      setTotalPages(result.pagination?.totalPages || 1);
      setTotalCount(result.pagination?.totalCount || 0);
    } catch (error) {
      console.error("Fetch FAQ categories error:", error);
      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // DELETE CATEGORY
  // ========================================

  const handleDelete = async (id) => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete FAQ Category?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) return;

    try {
      const response = await fetch(GetbaseUrl_Url("faq-category/delete"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id }),
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();
        navigate("/login");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to delete FAQ category.");
      }

      toast.success(result.message || "FAQ category deleted successfully.");

      // If the deleted row was the last row on this page,
      // move back one page when possible.
      if (categories.length === 1 && page > 1) {
        setPage((previous) => previous - 1);
      } else {
        fetchCategories();
      }
    } catch (error) {
      console.error("Delete FAQ category error:", error);
      toast.error(error.message || "Something went wrong.");
    }
  };

  // ========================================
  // MODAL
  // ========================================

  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedCategory(null);
  };

  const handleAdd = () => {
    setIsEdit(false);
    setSelectedCategory(null);
    setShowModal(true);
  };

  const handleEdit = (category) => {
    setIsEdit(true);
    setSelectedCategory(category);
    setShowModal(true);
  };

  // ========================================
  // LOAD TABLE
  // ========================================

  useEffect(() => {
    fetchCategories();
  }, [page, limit, search, dateRange, sortField, sortOrder]);

  // ========================================
  // FORMAT DATE
  // ========================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ========================================
  // RETURN
  // ========================================

  return (
    <div className="text-gray-900 dark:text-gray-100">
      {/* HEADER */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            FAQ Categories
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage FAQ categories for your customers.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Plus size={18} />
          Add Category
        </button>
      </div>

      {/* TOOLBAR */}
      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search category name..."
        filters={[]}
        onFilterChange={() => {}}
        dateRange={dateRange}
        setDateRange={(value) => {
          setDateRange(value);
          setPage(1);
        }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");
          setDateRange({ from: null, to: null });
          setSortField("");
          setSortOrder("");
          setPage(1);
        }}
      />

      {/* TABLE */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-slate-800 dark:text-slate-200">
              <tr>
                <th className="px-6 py-4 text-left">SNo</th>

                {visibleColumns.name && (
                  <th
                    onClick={() => handleSort("name")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Category Name
                      {sortField === "name" ? (
                        sortOrder === "asc" ? (
                          "▲"
                        ) : (
                          "▼"
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {visibleColumns.createdAt && (
                  <th
                    onClick={() => handleSort("createdAt")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Created Date
                      {sortField === "createdAt" ? (
                        sortOrder === "asc" ? (
                          "▲"
                        ) : (
                          "▼"
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {visibleColumns.updatedAt && (
                  <th
                    onClick={() => handleSort("updatedAt")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Updated Date
                      {sortField === "updatedAt" ? (
                        sortOrder === "asc" ? (
                          "▲"
                        ) : (
                          "▼"
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                <th className="px-6 py-4 text-left">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={
                      Object.values(visibleColumns).filter(Boolean).length + 2
                    }
                    className="py-10 text-center"
                  >
                    Loading...
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      Object.values(visibleColumns).filter(Boolean).length + 2
                    }
                    className="py-10 text-center text-gray-500"
                  >
                    No FAQ Categories Found
                  </td>
                </tr>
              ) : (
                categories.map((category, index) => (
                  <tr
                    key={category.id}
                    className="border-t border-gray-100 dark:border-slate-700"
                  >
                    <td className="px-6 py-4">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.name && (
                      <td className="px-6 py-4 font-medium text-gray-800 dark:text-slate-100">
                        {category.name}
                      </td>
                    )}

                    {visibleColumns.createdAt && (
                      <td className="px-6 py-4">
                        {formatDate(category.createdAt)}
                      </td>
                    )}

                    {visibleColumns.updatedAt && (
                      <td className="px-6 py-4">
                        {formatDate(category.updatedAt)}
                      </td>
                    )}

                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(category)}
                          className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-100 dark:hover:bg-blue-900/30"
                          title="Edit"
                        >
                          <Edit3 size={16} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(category.id)}
                          className="rounded-lg p-2 text-red-600 transition hover:bg-red-100 dark:hover:bg-red-900/30"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(value) => {
            setLimit(value);
            setPage(1);
          }}
        />
      </div>

      {/* CREATE / UPDATE MODAL */}
      <FaqCategoryModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedCategory}
        onSuccess={() => {
          handleClose();
          fetchCategories();
        }}
      />
    </div>
  );
}
