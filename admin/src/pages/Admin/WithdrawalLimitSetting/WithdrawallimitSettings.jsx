import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { Edit, Trash2 } from "lucide-react";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";

const entriesOptions = [10, 25, 50, 100];

const limitTypeOptions = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
];

const columns = [
  { key: "userName", label: "User Name" },
  { key: "mobileNumber", label: "Mobile Number" },
  { key: "dailyLimit", label: "Daily Limit" },
  { key: "weeklyLimit", label: "Weekly Limit" },
  { key: "monthlyLimit", label: "Monthly Limit" },
];

const emptyFilters = {
  userName: "",
  mobileNumber: "",
  dailyLimitMin: "",
  weeklyLimitMin: "",
  monthlyLimitMin: "",
};

const emptyForm = () => ({
  id: null,
  userId: "",
  userLabel: "",
  limitType: "DAILY",
  limitValue: "",
  // keeps the row's existing values around so switching the dropdown
  // while editing shows the right current value for that type
  existingValues: { dailyLimit: "", weeklyLimit: "", monthlyLimit: "" },
});

// Builds a windowed page-number list like "1 2 3 ... 8" instead of
// rendering every page button when there are many pages.
function getPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages = [1];

  if (current > 3) pages.push("...");

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  for (let i = start; i <= end; i++) pages.push(i);

  if (current < total - 2) pages.push("...");

  pages.push(total);

  return pages;
}

export default function WithdrawalLimitList() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [sort, setSort] = useState({ field: "id", order: "desc" });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const filterDebounceRef = useRef(null);

  const fetchList = async (overrides = {}) => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const payload = {
        page: overrides.page ?? page,
        limit: overrides.entriesPerPage ?? entriesPerPage,
        sortField: overrides.sort?.field ?? sort.field,
        sortOrder: overrides.sort?.order ?? sort.order,
        filters: overrides.filters ?? filters,
      };

      const response = await fetch(GetbaseUrl_Url("get-withdrawal-limit-list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.success) {
        setRows(data.data || []);
        setPagination(data.pagination || { total: 0, totalPages: 0 });
      } else {
        toast.error(data.message || "Failed to load withdrawal limits");
      }
    } catch (error) {
      console.error("Failed to fetch withdrawal limit list:", error);
      toast.error("Failed to load withdrawal limits");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, entriesPerPage, sort]);

  const handleFilterChange = (key, value) => {
    const nextFilters = { ...filters, [key]: value };
    setFilters(nextFilters);

    if (filterDebounceRef.current) clearTimeout(filterDebounceRef.current);

    filterDebounceRef.current = setTimeout(() => {
      setPage(1);
      fetchList({ filters: nextFilters, page: 1 });
    }, 400);
  };

  const handleClearFilters = () => {
    setFilters(emptyFilters);
    setPage(1);
    fetchList({ filters: emptyFilters, page: 1 });
  };

  const handleSort = (field) => {
    setSort((prev) => {
      const nextOrder =
        prev.field === field && prev.order === "asc" ? "desc" : "asc";
      return { field, order: nextOrder };
    });
    setPage(1);
  };

  const sortIndicator = (field) => {
    if (sort.field !== field) return "⇅";
    return sort.order === "asc" ? "↑" : "↓";
  };

  const openAddModal = () => {
    setForm(emptyForm());
    setIsModalOpen(true);
  };

  const openEditModal = (row) => {
    setForm({
      id: row.id,
      userId: row.userId,
      userLabel: `${row.userName} (${formatPhoneNumber(row)})`,
      limitType: "DAILY",
      limitValue: String(row.dailyLimit),
      existingValues: {
        dailyLimit: String(row.dailyLimit),
        weeklyLimit: String(row.weeklyLimit),
        monthlyLimit: String(row.monthlyLimit),
      },
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setForm(emptyForm());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.userId) {
      toast.error("Please choose a user");
      return;
    }

    if (form.limitValue === "") {
      toast.error("Please enter a value");
      return;
    }

    try {
      setSaving(true);

      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("save-withdrawal-limit"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: form.id,
          userId: form.userId,
          limitType: form.limitType,
          limitValue: form.limitValue,
        }),
      });

      const data = await response.json();

      if (data.success) {
        toast.success(data.message || "Saved successfully");
        closeModal();
        fetchList();
      } else {
        toast.error(data.message || "Failed to save");
      }
    } catch (error) {
      console.error("Failed to save withdrawal limit:", error);
      toast.error("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {

    const confirmed = await confirmToggle({
                title: "Delete Gift Card?",
                text: "This action cannot be undone.",
                confirmText: "Delete",
            });
    
            if (!confirmed) {
                return;
            }

    try {
      setDeletingId(row.id);

      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("delete-withdrawal-limit"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: row.id }),
      });

      const data = await response.json();

      if (data.success) {
        toast.success(data.message || "Deleted successfully");
        fetchList();
      } else {
        toast.error(data.message || "Failed to delete");
      }
    } catch (error) {
      console.error("Failed to delete withdrawal limit:", error);
      toast.error("Something went wrong");
    } finally {
      setDeletingId(null);
    }
  };

  const from = pagination.total === 0 ? 0 : (page - 1) * entriesPerPage + 1;
  const to = Math.min(page * entriesPerPage, pagination.total);

  return (
    <div className="w-full">
      <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h1 className="text-3xl font-bold text-teal-700">
          Withdrawal Limit List
        </h1>

        <button
          type="button"
          onClick={openAddModal}
          className="flex items-center gap-1.5 px-4 h-11 rounded-lg bg-[#086656] hover:bg-[#075548] text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <span className="text-base leading-none">+</span> Add Withdrawal
          Limit
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 flex items-center gap-3 border-b border-gray-100">
          <div className="relative flex-1 min-w-0">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              value={filters.userName}
              onChange={(e) => handleFilterChange("userName", e.target.value)}
              placeholder="Search..."
              className="w-full h-11 rounded-lg border border-gray-300 bg-white pl-9 pr-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
            />
          </div>

          <input
            type="text"
            value={filters.mobileNumber}
            onChange={(e) => handleFilterChange("mobileNumber", e.target.value)}
            placeholder="Mobile Number"
            className="flex-1 min-w-0 h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
          />

          <input
            type="number"
            min="0"
            value={filters.dailyLimitMin}
            onChange={(e) => handleFilterChange("dailyLimitMin", e.target.value)}
            placeholder="Daily Limit ≥"
            className="flex-1 min-w-0 h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
          />

          <input
            type="number"
            min="0"
            value={filters.weeklyLimitMin}
            onChange={(e) => handleFilterChange("weeklyLimitMin", e.target.value)}
            placeholder="Weekly Limit ≥"
            className="flex-1 min-w-0 h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
          />

          <input
            type="number"
            min="0"
            value={filters.monthlyLimitMin}
            onChange={(e) =>
              handleFilterChange("monthlyLimitMin", e.target.value)
            }
            placeholder="Monthly Limit ≥"
            className="flex-1 min-w-0 h-11 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
          />

          <button
            type="button"
            onClick={handleClearFilters}
            className="flex-1 min-w-0 h-11 rounded-lg border border-gray-300 bg-white text-sm text-gray-600 hover:bg-gray-50 transition-colors"
          >
            Clear Filters
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-700">
                {columns.map((col) => (
                  <th key={col.key} className="px-6 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="flex items-center gap-1.5 hover:text-[#086656] transition-colors"
                    >
                      {col.label}
                      <span className="text-xs text-gray-400">
                        {sortIndicator(col.key)}
                      </span>
                    </button>
                  </th>
                ))}
                <th className="px-6 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-400">
                    Loading...
                  </td>
                </tr>
              )}

              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-400">
                    No data available in table
                  </td>
                </tr>
              )}

              {!loading &&
                rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-t border-gray-100 hover:bg-gray-50/60"
                  >
                    <td className="px-6 py-3 text-gray-700">{row.userName}</td>
                    <td className="px-6 py-3 text-gray-700">
                      {formatPhoneNumber(row)}
                    </td>
                    <td className="px-6 py-3 text-gray-700">
                      {row.dailyLimit}
                    </td>
                    <td className="px-6 py-3 text-gray-700">
                      {row.weeklyLimit}
                    </td>
                    <td className="px-6 py-3 text-gray-700">
                      {row.monthlyLimit}
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          className="px-3 h-8 rounded-lg border text-[#086656] text-xs font-semibold hover:bg-[#086656]/5 transition-colors"
                        >
                          <Edit className="w-4 h-4"/>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(row)}
                          disabled={deletingId === row.id}
                          className="px-3 h-8 rounded-lg border text-red-500 text-xs font-semibold hover:bg-red-50 disabled:opacity-40 transition-colors"
                        >
                          {deletingId === row.id ? "..." : <Trash2 className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span>Show</span>
            <select
              value={entriesPerPage}
              onChange={(e) => {
                setEntriesPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
            >
              {entriesOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <span>entries</span>
            <span className="ml-2">
              Showing <strong>{from}</strong> to <strong>{to}</strong> of{" "}
              <strong>{pagination.total}</strong> entries
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 h-9 rounded-lg border border-gray-300 text-sm text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
            >
              Previous
            </button>

            {getPageNumbers(page, pagination.totalPages || 1).map((p, idx) =>
              p === "..." ? (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-2 text-sm text-gray-400"
                >
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`h-9 w-9 rounded-lg text-sm font-medium transition-colors ${
                    p === page
                      ? "bg-[#086656] text-white"
                      : "border border-gray-300 text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {p}
                </button>
              )
            )}

            <button
              type="button"
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages || 1, p + 1))
              }
              disabled={page >= (pagination.totalPages || 1)}
              className="px-3 h-9 rounded-lg border border-gray-300 text-sm text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {isModalOpen && (
        <SetLimitModal
          form={form}
          setForm={setForm}
          onClose={closeModal}
          onSubmit={handleSubmit}
          saving={saving}
        />
      )}
    </div>
  );
}

function SetLimitModal({ form, setForm, onClose, onSubmit, saving }) {
  const [userQuery, setUserQuery] = useState(form.userLabel || "");
  const [userOptions, setUserOptions] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const debounceRef = useRef(null);

  const fieldForType = {
    DAILY: "dailyLimit",
    WEEKLY: "weeklyLimit",
    MONTHLY: "monthlyLimit",
  };

  // Shown when the field is focused with nothing typed yet, so there's
  // always something to pick from instead of an empty dropdown.
  const loadDefaultUsers = async () => {
    try {
      setSearchingUsers(true);

      const token = localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url("list-users-for-limit"),
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (response.ok && data.success) {
        setUserOptions(data.users || []);
      } else {
        setUserOptions([]);
      }
    } catch (error) {
      console.error("Failed to load default users:", error);
      setUserOptions([]);
    } finally {
      setSearchingUsers(false);
    }
  };

  const searchUsers = async (query) => {
    if (!query || query.trim().length < 2) {
      loadDefaultUsers();
      return;
    }

    try {
      setSearchingUsers(true);

      const token = localStorage.getItem("token");
      const isNumeric = /^\d+$/.test(query.trim());
      const param = isNumeric
        ? `mobile=${encodeURIComponent(query.trim())}`
        : `name=${encodeURIComponent(query.trim())}`;

      const response = await fetch(`${GetbaseUrl_Url("user")}?${param}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (response.ok) {
        const users = Array.isArray(data.users) ? data.users : [data.users];
        setUserOptions(users.filter(Boolean));
      } else {
        setUserOptions([]);
      }
    } catch (error) {
      console.error("User search failed:", error);
      setUserOptions([]);
    } finally {
      setSearchingUsers(false);
    }
  };

  const handleQueryChange = (e) => {
    const value = e.target.value;
    setUserQuery(value);
    setShowDropdown(true);

    // Clear the previously selected user once they start typing again
    setForm((prev) => ({ ...prev, userId: "", userLabel: "" }));

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => searchUsers(value), 350);
  };

  const handleFocus = () => {
    setShowDropdown(true);

    // If nothing has been typed (or the box still shows a previously
    // selected user's label), show the default list to browse.
    if (!userQuery || userQuery.trim().length < 2) {
      loadDefaultUsers();
    }
  };

  const handleSelectUser = (user) => {
    const label = `${user.fullName || user.userName} (${
      formatPhoneNumber(user) || "no mobile"
    })`;

    setForm((prev) => ({ ...prev, userId: user.id, userLabel: label }));
    setUserQuery(label);
    setShowDropdown(false);
    setUserOptions([]);
  };

  const handleLimitTypeChange = (e) => {
    const nextType = e.target.value;

    setForm((prev) => {
      const field = fieldForType[nextType];
      // When editing, switching type prefills the value the row already
      // has for that type; when adding fresh, there's nothing to prefill.
      const prefill = prev.existingValues?.[field] ?? "";

      return {
        ...prev,
        limitType: nextType,
        limitValue: prev.id ? prefill : "",
      };
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="relative w-full max-w-md bg-white rounded-xl shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-4 text-red-500 hover:text-red-600 text-lg font-bold"
        >
          ×
        </button>

        <div className="px-6 py-6">
          <h2 className="text-center text-xl font-bold text-gray-800 mb-5">
            Set Limit
          </h2>

          <form onSubmit={onSubmit} className="space-y-4">
            <div className="relative">
              <label className="text-sm font-semibold text-gray-700 mb-1 block">
                User
                <span className="text-red-500 ml-1">*</span>
              </label>
              <input
                type="text"
                value={userQuery}
                onChange={handleQueryChange}
                onFocus={handleFocus}
                placeholder="Search by name or mobile..."
                required
                className="w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
              />

              {showDropdown && (searchingUsers || userOptions.length > 0) && (
                <div className="absolute z-10 mt-1 w-full max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                  {searchingUsers && (
                    <div className="px-3 py-2 text-sm text-gray-400">
                      Searching...
                    </div>
                  )}

                  {!searchingUsers &&
                    userOptions.map((user) => (
                      <button
                        type="button"
                        key={user.id}
                        onClick={() => handleSelectUser(user)}
                        className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                      >
                        <div className="font-medium">
                          {user.fullName || user.userName}
                        </div>
                        <div className="text-xs text-gray-400">
                          {formatPhoneNumber(user) || "No mobile on file"}
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 mb-1 block">
                Limit Type
                <span className="text-red-500 ml-1">*</span>
              </label>
              <select
                value={form.limitType}
                onChange={handleLimitTypeChange}
                required
                className="w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
              >
                {limitTypeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 mb-1 block">
                Value
                <span className="text-red-500 ml-1">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={form.limitValue}
                onWheel={(e) => e.currentTarget.blur()}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, limitValue: e.target.value }))
                }
                placeholder={`Enter ${form.limitType.toLowerCase()} limit`}
                required
                className="w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-[#086656] focus:ring-2 focus:ring-[#086656]/10"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-10 rounded-lg bg-[#086656] hover:bg-[#075548] disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors mt-2"
            >
              {saving ? "Saving..." : "Submit"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}