import { formatSystemDate } from "@/utils/commonfunctions";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Trash2, Plus, Eye, FolderOpen } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../../api/Urls";
import TablePagination from "../../../../components/ui/TablePagination";
import TableToolbar from "../../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../../components/ui/ConfirmToggle";
import TicketListModal from "./TicketListModal";

const STATUS_OPTIONS = [
  { value: "AWAITING_AGENT", label: "Awaiting Agent" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "CANCELLED", label: "Cancelled" },
];

export default function TicketList() {
  const navigate = useNavigate();

  const [tickets, setTickets] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [status, setStatus] = useState("");
  const [dateRange, setDateRange] = useState({
    from: undefined,
    to: undefined,
  });

  const [visibleColumns, setVisibleColumns] = useState({
    referenceNo: true,
    userId: true,
    category: true,
    subject: true,
    status: true,
    estimatedReview: true,
    createdAt: true,
    updatedAt: false,
  });

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [viewOnly, setViewOnly] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);

  const columns = [
    { key: "referenceNo", label: "Ticket Reference", sortable: true },
    { key: "userId", label: "Customer ID", sortable: true },
    { key: "category", label: "Category", sortable: true },
    { key: "subject", label: "Subject", sortable: true },
    { key: "status", label: "Status", sortable: true },
    { key: "estimatedReview", label: "Estimated Review", sortable: false },
    { key: "createdAt", label: "Created Date", sortable: true },
    { key: "updatedAt", label: "Updated Date", sortable: true },
  ];

  const getToken = () => localStorage.getItem("token");

  const handleAuthError = () => {
    toast.error("Your session has expired. Please log in again.");
    localStorage.clear();
    navigate("/login");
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

  // ========================================
  // HELPERS
  // ========================================

  const formatDateForApi = (date) => {
    if (!date) return "";

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  const getStatusStyle = (ticketStatus) => {
    switch (ticketStatus) {
      case "AWAITING_AGENT":
        return "bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:ring-amber-800";

      case "IN_PROGRESS":
        return "bg-blue-50 text-blue-700 ring-1 ring-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:ring-blue-800";

      case "RESOLVED":
        return "bg-green-50 text-green-700 ring-1 ring-green-200 dark:bg-green-900/20 dark:text-green-300 dark:ring-green-800";

      case "CANCELLED":
        return "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-900/20 dark:text-red-300 dark:ring-red-800";

      default:
        return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
    }
  };

  const formatStatus = (value) => {
    if (!value) return "-";

    return value
      .toLowerCase()
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  const renderSortIcon = (field) => {
    if (sortField !== field) return "↕";
    return sortOrder === "asc" ? "▲" : "▼";
  };

  // ========================================
  // FETCH TICKETS
  // ========================================

  const fromDate = dateRange?.from;
  const toDate = dateRange?.to;

  const fetchTickets = useCallback(async () => {
    const token = getToken();

    if (!token) {
      handleAuthError();
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("admin-ticket-list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          page,
          limit,
          search,
          sortField: sortField || "createdAt",
          sortOrder: sortOrder || "desc",
          status,
          fromDate: fromDate ? formatDateForApi(fromDate) : "",
          toDate: toDate ? formatDateForApi(toDate) : "",
        }),
      });

      if (response.status === 401) {
        handleAuthError();
        return;
      }

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to fetch tickets.");
      }

      setTickets(result.data || []);
      setTotalPages(result.pagination?.totalPages || 1);
      setTotalCount(
        result.pagination?.totalCount ?? result.pagination?.total ?? 0,
      );
    } catch (error) {
      console.error("Fetch tickets error:", error);
      toast.error(error.message || "Something went wrong.");
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    search,
    sortField,
    sortOrder,
    status,
    fromDate,
    toDate,
    navigate,
  ]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  // ========================================
  // DELETE TICKET
  // ========================================

  const handleDelete = async (ticket) => {
    const token = getToken();

    if (!token) {
      handleAuthError();
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Ticket?",
      text: `Are you sure you want to delete ${
        ticket.referenceNo || `ticket #${ticket.id}`
      }?`,
      confirmText: "Delete",
    });

    if (!confirmed) return;

    try {
      const response = await fetch(GetbaseUrl_Url("admin-ticket-delete"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: ticket.id }),
      });

      if (response.status === 401) {
        handleAuthError();
        return;
      }

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to delete ticket.");
      }

      toast.success(result.message || "Ticket deleted successfully.");

      if (tickets.length === 1 && page > 1) {
        setPage((previous) => previous - 1);
      } else {
        fetchTickets();
      }
    } catch (error) {
      console.error("Delete ticket error:", error);
      toast.error(error.message || "Failed to delete ticket.");
    }
  };

  // ========================================
  // MODAL
  // ========================================

  const openAddModal = () => {
    setIsEdit(false);
    setViewOnly(false);
    setSelectedTicket(null);
    setShowModal(true);
  };

  const openViewModal = (ticket) => {
    setIsEdit(false);
    setViewOnly(true);
    setSelectedTicket(ticket);
    setShowModal(true);
  };

  const openEditModal = (ticket) => {
    setIsEdit(true);
    setViewOnly(false);
    setSelectedTicket(ticket);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setIsEdit(false);
    setViewOnly(false);
    setSelectedTicket(null);
  };

  const handleSaveSuccess = () => {
    closeModal();
    fetchTickets();
  };

  // ========================================
  // FILTER HANDLERS
  // ========================================

  const handleFilterChange = (key, value) => {
    if (key === "status") {
      setStatus(value);
      setPage(1);
    }
  };

  const handleClear = () => {
    setSearch("");
    setStatus("");
    setDateRange({ from: undefined, to: undefined });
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
      value: status,
      options: STATUS_OPTIONS,
    },
  ];

  const thBase =
    "px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300";

  // ========================================
  // RETURN
  // ========================================

  return (
    <>
      {/* Page heading */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Ticket List
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage and track customer support tickets.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 font-medium text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Plus size={18} />
          Add Ticket
        </button>
      </div>

      {/* Toolbar */}
      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        dateRange={dateRange}
        setDateRange={(value) => {
          setDateRange(value);
          setPage(1);
        }}
        filters={filters}
        onFilterChange={handleFilterChange}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={handleClear}
      />

      {/* Table */}
      <div className="mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className={thBase}>S.No</th>

                {visibleColumns.referenceNo && (
                  <th
                    onClick={() => handleSort("referenceNo")}
                    className={`cursor-pointer select-none whitespace-nowrap ${thBase}`}
                  >
                    Ticket Reference {renderSortIcon("referenceNo")}
                  </th>
                )}

                {visibleColumns.category && (
                  <th
                    onClick={() => handleSort("category")}
                    className={`cursor-pointer select-none whitespace-nowrap ${thBase}`}
                  >
                    Category {renderSortIcon("category")}
                  </th>
                )}

                {visibleColumns.subject && (
                  <th
                    onClick={() => handleSort("subject")}
                    className={`cursor-pointer select-none whitespace-nowrap ${thBase}`}
                  >
                    Subject {renderSortIcon("subject")}
                  </th>
                )}

                {visibleColumns.status && (
                  <th
                    onClick={() => handleSort("status")}
                    className={`cursor-pointer select-none whitespace-nowrap ${thBase}`}
                  >
                    Status {renderSortIcon("status")}
                  </th>
                )}

                {visibleColumns.estimatedReview && (
                  <th className={`whitespace-nowrap ${thBase}`}>
                    Estimated Review
                  </th>
                )}

                {visibleColumns.createdAt && (
                  <th
                    onClick={() => handleSort("createdAt")}
                    className={`cursor-pointer select-none whitespace-nowrap ${thBase}`}
                  >
                    Created Date {renderSortIcon("createdAt")}
                  </th>
                )}

                {visibleColumns.updatedAt && (
                  <th
                    onClick={() => handleSort("updatedAt")}
                    className={`cursor-pointer select-none whitespace-nowrap ${thBase}`}
                  >
                    Updated Date {renderSortIcon("updatedAt")}
                  </th>
                )}

                <th className={thBase}>Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={
                      Object.values(visibleColumns).filter(Boolean).length + 2
                    }
                    className="px-6 py-12 text-center text-gray-500 dark:text-gray-400"
                  >
                    Loading tickets...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      Object.values(visibleColumns).filter(Boolean).length + 2
                    }
                    className="px-6 py-12 text-center"
                  >
                    <FolderOpen
                      className="mx-auto mb-3 text-gray-300"
                      size={36}
                    />

                    <p className="font-medium text-gray-600 dark:text-gray-300">
                      No tickets found
                    </p>

                    <p className="mt-1 text-sm text-gray-400">
                      Add a ticket to get started.
                    </p>
                  </td>
                </tr>
              ) : (
                tickets.map((ticket, index) => (
                  <tr
                    key={ticket.id}
                    className="transition hover:bg-gray-50 dark:hover:bg-gray-800/60"
                  >
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.referenceNo && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm font-semibold text-gray-800 dark:text-gray-100">
                        {ticket.referenceNo || `#${ticket.id}`}
                      </td>
                    )}

                    {visibleColumns.category && (
                      <td className="px-6 py-4 text-sm text-gray-700 dark:text-gray-300">
                        {ticket.category ||
                          ticket.ticket?.ticketCategory?.title ||
                          "-"}
                      </td>
                    )}

                    {visibleColumns.subject && (
                      <td className="max-w-xs px-6 py-4 text-sm text-gray-700 dark:text-gray-300">
                        <span className="break-words">
                          {ticket.subject || "-"}
                        </span>
                      </td>
                    )}

                    {visibleColumns.status && (
                      <td className="whitespace-nowrap px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(
                            ticket.status,
                          )}`}
                        >
                          {formatStatus(ticket.status)}
                        </span>
                      </td>
                    )}

                    {visibleColumns.estimatedReview && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {ticket.estimatedReview || "-"}
                      </td>
                    )}

                    {visibleColumns.createdAt && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {formatDate(ticket.createdAt)}
                      </td>
                    )}

                    {visibleColumns.updatedAt && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {formatDate(ticket.updatedAt)}
                      </td>
                    )}

                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(ticket)}
                          title="Edit Ticket"
                          className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:hover:bg-blue-900/20"
                        >
                          <Edit3 size={17} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(ticket)}
                          title="Delete Ticket"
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

      {/* Add / Edit / View Modal */}
      <TicketListModal
        open={showModal}
        onClose={closeModal}
        isEdit={isEdit}
        viewOnly={viewOnly}
        data={selectedTicket}
        onSuccess={handleSaveSuccess}
      />
    </>
  );
}
