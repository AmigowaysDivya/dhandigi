import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Trash2, Plus, Eye } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import FaqContactUsModal from "./FaqContactUsModal";

export default function FaqContactUs() {
  const navigate = useNavigate();

  const [records, setRecords] = useState([]);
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
    title: true,
    subTitle: true,
    image: true,
    description: true,
    createdAt: true,
    updatedAt: true,
  });

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);

  const columns = [
    { key: "title", label: "Title" },
    { key: "subTitle", label: "Subtitle" },
    { key: "image", label: "Image" },
    { key: "description", label: "Description" },
    { key: "createdAt", label: "Created Date" },
    { key: "updatedAt", label: "Updated Date" },
  ];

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
  };

  const fetchRecords = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("faq-contact-us/list"), {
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
        throw new Error(
          result.message || "Failed to fetch Contact Us records.",
        );
      }

      setRecords(result.data || []);
      setTotalPages(result.pagination?.totalPages || 1);
      setTotalCount(result.pagination?.totalCount || 0);
    } catch (error) {
      console.error("Fetch Contact Us error:", error);
      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Contact Us?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) return;

    try {
      const response = await fetch(GetbaseUrl_Url("faq-contact-us/delete"), {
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
        throw new Error(result.message || "Failed to delete Contact Us.");
      }

      toast.success(result.message || "Contact Us deleted successfully.");

      if (records.length === 1 && page > 1) {
        setPage((previous) => previous - 1);
      } else {
        fetchRecords();
      }
    } catch (error) {
      console.error("Delete Contact Us error:", error);
      toast.error(error.message || "Something went wrong.");
    }
  };

  const handleAdd = () => {
    setSelectedRecord(null);
    setIsEdit(false);
    setShowModal(true);
  };

  const handleEdit = (record) => {
    setSelectedRecord(record);
    setIsEdit(true);
    setShowModal(true);
  };

  const handleClose = () => {
    setShowModal(false);
    setSelectedRecord(null);
    setIsEdit(false);
  };

  useEffect(() => {
    fetchRecords();
  }, [page, limit, search, dateRange, sortField, sortOrder]);

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  const renderSortIndicator = (field) =>
    sortField === field ? (
      sortOrder === "asc" ? (
        "▲"
      ) : (
        "▼"
      )
    ) : (
      <span className="text-gray-400">⇅</span>
    );

  return (
    <div className="text-gray-900 dark:text-gray-100">
      {/* HEADER */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            FAQ Contact
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage FAQ Contact page content.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Plus size={18} />
          Add FAQ Contact
        </button>
      </div>

      {/* TOOLBAR */}
      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search title, subtitle, or description..."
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

                {visibleColumns.title && (
                  <th
                    onClick={() => handleSort("title")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Title {renderSortIndicator("title")}
                    </div>
                  </th>
                )}

                {visibleColumns.subTitle && (
                  <th
                    onClick={() => handleSort("subTitle")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Subtitle {renderSortIndicator("subTitle")}
                    </div>
                  </th>
                )}

                {visibleColumns.image && (
                  <th className="px-6 py-4 text-left">Image</th>
                )}

                {visibleColumns.description && (
                  <th className="px-6 py-4 text-left">Description</th>
                )}

                {visibleColumns.createdAt && (
                  <th
                    onClick={() => handleSort("createdAt")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Created Date {renderSortIndicator("createdAt")}
                    </div>
                  </th>
                )}

                {visibleColumns.updatedAt && (
                  <th
                    onClick={() => handleSort("updatedAt")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Updated Date {renderSortIndicator("updatedAt")}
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
              ) : records.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      Object.values(visibleColumns).filter(Boolean).length + 2
                    }
                    className="py-10 text-center text-gray-500"
                  >
                    No Contact Us records found
                  </td>
                </tr>
              ) : (
                records.map((record, index) => (
                  <tr
                    key={record.id}
                    className="border-t border-gray-100 dark:border-slate-700"
                  >
                    <td className="px-6 py-4">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.title && (
                      <td className="px-6 py-4 font-medium">
                        {record.title || "-"}
                      </td>
                    )}

                    {visibleColumns.subTitle && (
                      <td className="px-6 py-4">
                        <div className="max-w-xs line-clamp-2">
                          {record.subTitle || "-"}
                        </div>
                      </td>
                    )}

                    {visibleColumns.image && (
                      <td className="px-6 py-4">
                        {record.image ? (
                          <a
                            href={record.image}
                            target="_blank"
                            rel="noreferrer"
                            title="Open image"
                            className="inline-block"
                          >
                            <img
                              src={record.image}
                              alt={record.title || "Contact Us"}
                              className="h-12 w-16 rounded-md border border-gray-200 object-cover dark:border-slate-700"
                            />
                          </a>
                        ) : (
                          "-"
                        )}
                      </td>
                    )}

                    {visibleColumns.description && (
                      <td className="max-w-sm px-6 py-4">
                        <div
                          className="line-clamp-2 break-words"
                          title={record.description || ""}
                        >
                          {record.description || "-"}
                        </div>
                      </td>
                    )}

                    {visibleColumns.createdAt && (
                      <td className="whitespace-nowrap px-6 py-4">
                        {formatDate(record.createdAt)}
                      </td>
                    )}

                    {visibleColumns.updatedAt && (
                      <td className="whitespace-nowrap px-6 py-4">
                        {formatDate(record.updatedAt)}
                      </td>
                    )}

                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(record)}
                          className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-100 dark:hover:bg-blue-900/30"
                          title="Edit"
                        >
                          <Edit3 size={16} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(record.id)}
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
      <FaqContactUsModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedRecord}
        onSuccess={() => {
          handleClose();
          fetchRecords();
        }}
      />
    </div>
  );
}
