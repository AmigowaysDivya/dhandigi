import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import { usePermissions } from "../../utils/usePermissions";

const emptyForm = { name: "", title: "", content: "", status: "1" };

const getHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

export default function PushNotificationContent() {
  const { canView, canAdd, canEdit, canDelete, isAdmin } = usePermissions(
    "Notification Management - Push Notification Content",
  );
  const showView = isAdmin || canView;
  const showAdd = isAdmin || canAdd;
  const showEdit = isAdmin || canEdit;
  const showDelete = isAdmin || canDelete;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [visibleColumns, setVisibleColumns] = useState({
    name: true,
    title: true,
    content: true,
    status: true,
    createdAt: true,
  });
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const columns = [
    { key: "name", label: "Name" },
    { key: "title", label: "Title" },
    { key: "content", label: "Content" },
    { key: "status", label: "Status" },
    { key: "createdAt", label: "Created Date" },
  ];

  const fetchItems = async () => {
    if (!showView) return;
    setLoading(true);
    try {
      const response = await fetch(
        GetbaseUrl_Url("push-notification-content/list"),
        { method: "POST", headers: getHeaders(), body: JSON.stringify({}) },
      );
      const result = await response.json();
      if (response.status === 401) {
        localStorage.clear();
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login";
        return;
      }
      if (!response.ok || result?.success === false) {
        throw new Error(result?.message || "Unable to load push notification content");
      }
      setItems(Array.isArray(result?.data) ? result.data : []);
    } catch (error) {
      toast.error(error.message || "Unable to load push notification content");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [showView]);

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSearch =
        !term ||
        [item.name, item.title, item.content].some((value) =>
          String(value || "").toLowerCase().includes(term),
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
  }, [items, search, statusFilter, dateRange]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / limit));
  const currentPage = Math.min(page, totalPages);
  const paginatedItems = filteredItems.slice(
    (currentPage - 1) * limit,
    currentPage * limit,
  );

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setDateRange({ from: null, to: null });
    setPage(1);
  };

  const handleFilterChange = (key, value) => {
    if (key === "status") setStatusFilter(value || "all");
    setPage(1);
  };

  const formatDate = (value) => { return formatSystemDate(value, "-"); };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowModal(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      name: item.name || "",
      title: item.title || "",
      content: item.content || "",
      status: String(item.status ?? "1"),
    });
    setShowModal(true);
  };

  const saveItem = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || !form.title.trim() || !form.content.trim()) {
      toast.error("Name, title, and content are required");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(
        GetbaseUrl_Url("push-notification-content/save"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            ...(editingId ? { id: editingId } : {}),
            name: form.name.trim(),
            title: form.title.trim(),
            content: form.content.trim(),
            status: form.status,
          }),
        },
      );
      const result = await response.json();
      if (response.status === 401) {
        localStorage.clear();
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login";
        return;
      }
      if (!response.ok || result?.success === false) {
        throw new Error(result?.message || "Unable to save push notification content");
      }
      toast.success(result?.message || "Push notification content saved");
      setShowModal(false);
      await fetchItems();
    } catch (error) {
      toast.error(error.message || "Unable to save push notification content");
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (item) => {
    if (!showDelete) return toast.error("You don't have permission to delete.");
    const confirmed = await confirmToggle({
      title: "Delete Push Notification Content?",
      text: `Are you sure you want to delete "${item.name}"?`,
      confirmText: "Delete",
    });
    if (!confirmed) return;

    try {
      const response = await fetch(
        GetbaseUrl_Url("push-notification-content/delete"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ id: item.id }),
        },
      );
      const result = await response.json();
      if (response.status === 401) {
        localStorage.clear();
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login";
        return;
      }
      if (!response.ok || result?.success === false) {
        throw new Error(result?.message || "Unable to delete content");
      }
      toast.success(result?.message || "Push notification content deleted");
      await fetchItems();
    } catch (error) {
      toast.error(error.message || "Unable to delete content");
    }
  };

  const updateStatus = async (item) => {
    if (!showEdit) return toast.error("You don't have permission to edit.");
    const status = String(item.status) === "1" ? "0" : "1";
    try {
      const response = await fetch(
        GetbaseUrl_Url("push-notification-content/save"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ id: item.id, status }),
        },
      );
      const result = await response.json();
      if (response.status === 401) {
        localStorage.clear();
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login";
        return;
      }
      if (!response.ok || result?.success === false) {
        throw new Error(result?.message || "Unable to update status");
      }
      toast.success("Status updated");
      await fetchItems();
    } catch (error) {
      toast.error(error.message || "Unable to update status");
    }
  };

  if (!showView) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400">
        You don't have permission to view this page.
      </div>
    );
  }

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100";

  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Push Notification Content
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Create and manage reusable push notification content.
          </p>
        </div>
        {showAdd && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 font-medium text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <Plus size={18} /> Add Content
          </button>
        )}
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
        showDateRange
      />

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-5 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  S.No
                </th>
                {visibleColumns.name && (
                  <th className="px-5 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    Name
                  </th>
                )}
                {visibleColumns.title && (
                  <th className="px-5 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    Title
                  </th>
                )}
                {visibleColumns.content && (
                  <th className="px-5 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    Content
                  </th>
                )}
                {visibleColumns.status && (
                  <th className="px-5 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    Status
                  </th>
                )}
                {visibleColumns.createdAt && (
                  <th className="px-5 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    Created Date
                  </th>
                )}
                <th className="px-5 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={Object.values(visibleColumns).filter(Boolean).length + 2}
                    className="px-5 py-12 text-center text-gray-500"
                  >
                    Loading content...
                  </td>
                </tr>
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={Object.values(visibleColumns).filter(Boolean).length + 2}
                    className="px-5 py-12 text-center text-gray-500"
                  >
                    No push notification content found.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item, index) => (
                  <tr
                    key={item.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-800/60"
                  >
                    <td className="px-5 py-4 text-sm text-gray-500">
                      {(currentPage - 1) * limit + index + 1}
                    </td>
                    {visibleColumns.name && (
                      <td className="px-5 py-4 text-sm font-semibold text-gray-800 dark:text-gray-100">
                        {item.name}
                      </td>
                    )}
                    {visibleColumns.title && (
                      <td className="max-w-xs px-5 py-4 text-sm text-gray-700 dark:text-gray-300">
                        <div className="truncate">{item.title}</div>
                      </td>
                    )}
                    {visibleColumns.content && (
                      <td className="max-w-md px-5 py-4 text-sm text-gray-600 dark:text-gray-300">
                        <div className="truncate">{item.content}</div>
                      </td>
                    )}
                    {visibleColumns.status && (
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          disabled={!showEdit}
                          onClick={() => updateStatus(item)}
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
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
                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-600 dark:text-gray-300">
                        {formatDate(item.createdAt)}
                      </td>
                    )}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        {showEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            title="Edit"
                            className="rounded-lg p-2 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                          >
                            <Pencil size={16} />
                          </button>
                        )}
                        {showDelete && (
                          <button
                            type="button"
                            onClick={() => deleteItem(item)}
                            title="Delete"
                            className="rounded-lg p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={currentPage}
          totalPages={totalPages}
          totalCount={filteredItems.length}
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
          <div className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-xl dark:bg-gray-900">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100">
                {editingId ? "Edit Push Notification Content" : "Add Push Notification Content"}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-gray-800"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveItem} className="space-y-4 p-5">
              <div>
                <label htmlFor="push-content-name" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Name
                </label>
                <input
                  id="push-content-name"
                  placeholder="Add the name"
                  className={inputClass}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  maxLength={150}
                  required
                />
              </div>
              <div>
                <label htmlFor="push-content-title" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Title
                </label>
                <input
                  id="push-content-title"
                  placeholder="Add the Title"
                  className={inputClass}
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  maxLength={255}
                  required
                />
              </div>
              <div>
                <label htmlFor="push-content-content" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Content
                </label>
                <textarea
                  id="push-content-content"
                  placeholder="Add the Content"
                  className={`${inputClass} min-h-32`}
                  value={form.content}
                  onChange={(event) => setForm({ ...form, content: event.target.value })}
                  rows={5}
                  required
                />
              </div>
              <div>
                <label htmlFor="push-content-status" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Status
                </label>
                <select
                  id="push-content-status"
                  className={inputClass}
                  value={form.status}
                  onChange={(event) => setForm({ ...form, status: event.target.value })}
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 border-t border-gray-100 pt-4 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-green-800 px-5 py-2 text-sm font-semibold text-white hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-600"
                >
                  {saving ? "Saving..." : editingId ? "Update" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
