import { formatSystemDate } from "@/utils/commonfunctions";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Edit3,
  Trash2,
  Plus,
  Ticket as TicketIcon,
  FolderOpen,
} from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../../api/Urls";
import TablePagination from "../../../../components/ui/TablePagination";
import TableToolbar from "../../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../../components/ui/ConfirmToggle";
import TicketModal from "./TicketModal";

const STATUS_OPTIONS = [
  { value: "1", label: "Active" },
  { value: "0", label: "Inactive" },
];

export default function Ticket() {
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
  const [statusFilter, setStatusFilter] = useState("");

  const [visibleColumns, setVisibleColumns] = useState({
    id: true,
    subject: true,
    description: true,
    category: true,
    status: true,
    createdAt: true,
  });

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);

  const columns = [
    { key: "id", label: "Ticket ID", sortable: true },
    { key: "subject", label: "Subject", sortable: true },
    { key: "description", label: "Description", sortable: false },
    { key: "category", label: "Category", sortable: false },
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

  const getSortIcon = (field) => {
    if (sortField !== field) return "↕";
    return sortOrder === "asc" ? "▲" : "▼";
  };

  // ========================================
  // FETCH TICKETS
  // ========================================

  const fetchTickets = useCallback(async () => {
    const token = getToken();

    if (!token) {
      handleAuthError();
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("ticket/list"), {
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
          ...(statusFilter !== "" ? { status: Number(statusFilter) } : {}),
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
      setTotalPages(Math.max(1, result.pagination?.totalPages || 1));
      setTotalCount(result.pagination?.totalCount || 0);
    } catch (error) {
      console.error("Fetch tickets error:", error);
      toast.error(error.message || "Something went wrong.");
      setTickets([]);
      setTotalPages(1);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    search,
    sortField,
    sortOrder,
    statusFilter,
    handleAuthError,
  ]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  // ========================================
  // DELETE TICKET
  // ========================================

  const handleDelete = async (id, subject) => {
    const token = getToken();

    if (!token) {
      handleAuthError();
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Ticket?",
      text: `Are you sure you want to delete "${subject}"?`,
      confirmText: "Delete",
    });

    if (!confirmed) return;

    try {
      const response = await fetch(GetbaseUrl_Url("ticket/delete"), {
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
    setSelectedTicket(null);
    setShowModal(true);
  };

  const openEditModal = (ticket) => {
    setIsEdit(true);
    setSelectedTicket(ticket);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setIsEdit(false);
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

  // ========================================
  // HELPERS
  // ========================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ========================================
  // RETURN
  // ========================================

  return (
    <>
      {/* Page heading */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-3xl font-bold text-green-800 dark:text-emerald-400">
            <TicketIcon size={29} />
            Tickets
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage your support tickets and their categories.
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
        showDateRange={false}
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
                <th className="whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  S.No
                </th>

                {visibleColumns.subject && (
                  <th
                    onClick={() => handleSort("subject")}
                    className="cursor-pointer select-none px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300"
                  >
                    Subject {getSortIcon("subject")}
                  </th>
                )}

                {visibleColumns.description && (
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    Description
                  </th>
                )}

                {visibleColumns.category && (
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    Category
                  </th>
                )}

                {visibleColumns.status && (
                  <th
                    onClick={() => handleSort("status")}
                    className="cursor-pointer select-none whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300"
                  >
                    Status {getSortIcon("status")}
                  </th>
                )}

                {visibleColumns.createdAt && (
                  <th
                    onClick={() => handleSort("createdAt")}
                    className="cursor-pointer select-none whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300"
                  >
                    Created Date {getSortIcon("createdAt")}
                  </th>
                )}

                <th className="whitespace-nowrap px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  Actions
                </th>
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
                      {search
                        ? "Try another search term."
                        : "Add a ticket to get started."}
                    </p>
                  </td>
                </tr>
              ) : (
                tickets.map((ticket, index) => (
                  <tr
                    key={ticket.id}
                    className="transition hover:bg-gray-50 dark:hover:bg-gray-800/60"
                  >
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.subject && (
                      <td className="max-w-xs px-6 py-4 text-sm font-semibold text-gray-800 dark:text-gray-100">
                        <span className="block break-words">
                          {ticket.subject}
                        </span>
                      </td>
                    )}

                    {visibleColumns.description && (
                      <td className="max-w-md px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        <p className="whitespace-pre-wrap break-words">
                          {ticket.description || "-"}
                        </p>
                      </td>
                    )}

                    {visibleColumns.category && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm">
                        <span className="inline-flex rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800 dark:bg-green-900/30 dark:text-emerald-400">
                          {ticket.ticketCategory?.title || "-"}
                        </span>
                      </td>
                    )}

                    {visibleColumns.status && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                            Number(ticket.status) === 1
                              ? "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                          }`}
                        >
                          {Number(ticket.status) === 1 ? "Active" : "Inactive"}
                        </span>
                      </td>
                    )}

                    {visibleColumns.createdAt && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {formatDate(ticket.createdAt)}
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
                          onClick={() =>
                            handleDelete(ticket.id, ticket.subject)
                          }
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

      {/* Add / Edit Modal */}
      <TicketModal
        open={showModal}
        data={selectedTicket}
        onClose={closeModal}
        onSaved={handleSaveSuccess}
      />
    </>
  );
}
