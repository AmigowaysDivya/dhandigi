import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Trash2, Plus, User } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-900/30";
const thCls = "px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200";

const authHeaders = (token) => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${token}`,
});

// ── Modal ─────────────────────────────────────────────────────
function EmployeeModal({ open, onClose, isEdit, data, roles, onSuccess }) {
  const [form, setForm] = useState({
    full_name: "", email: "", phone: "", employee_code: "",
    role_id: "", password: "", is_active: true,
  });
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (isEdit && data) {
      setForm({
        full_name: data.full_name ?? "",
        email: data.email ?? "",
        phone: data.phone ?? "",
        employee_code: data.employee_code ?? "",
        role_id: data.role_id ?? "",
        password: "",
        is_active: data.is_active ?? true,
      });
    } else {
      setForm({ full_name: "", email: "", phone: "", employee_code: "", role_id: "", password: "", is_active: true });
    }
    setShowPassword(false);
  }, [isEdit, data, open]);

  if (!open) return null;

  // keep an inactive current role selectable on edit
  const roleOptions =
    isEdit && data?.role && !roles.some((r) => r.id === data.role.id)
      ? [...roles, { id: data.role.id, name: `${data.role.name} (inactive)` }]
      : roles;

  const field = (label, key, type = "text", placeholder = "") => (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
      <input
        type={type}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        placeholder={placeholder}
        className={inputCls}
      />
    </div>
  );

  const handleSubmit = async () => {
    const token = localStorage.getItem("token");
    if (!token) return toast.error("Session expired. Please log in again.");

    if (form.full_name.trim().length < 2) return toast.error("Full name is required.");
    if (!form.email.trim()) return toast.error("Email is required.");
    if (!form.role_id) return toast.error("Please select a role.");

    const pwBytes = new TextEncoder().encode(form.password).length;
    if (!isEdit && form.password.length < 8) return toast.error("Password must be at least 8 characters.");
    if (form.password && pwBytes > 72) return toast.error("Password is too long (max 72 bytes).");
    if (isEdit && form.password && form.password.length < 8) return toast.error("Password must be at least 8 characters.");

    const payload = {
      ...form,
      full_name: form.full_name.trim(),
      email: form.email.trim(),
      role_id: Number(form.role_id),
    };
    if (isEdit && !payload.password) delete payload.password;

    setSaving(true);
    try {
      const res = await fetch(
        isEdit ? GetbaseUrl_Url(`employees/${data.id}`) : GetbaseUrl_Url("employees/create"),
        { method: isEdit ? "PUT" : "POST", headers: authHeaders(token), body: JSON.stringify(payload) },
      );
      const json = await res.json();
      if (json.status) {
        toast.success(isEdit ? "Employee updated successfully." : "Employee created successfully.");
        onSuccess();
        onClose();
      } else {
        toast.error(json.message || "Something went wrong.");
      }
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl dark:bg-[#1c1f2b]">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-700">
          <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-800 dark:text-slate-100">
            <User size={18} className="text-green-700 dark:text-emerald-400" />
            {isEdit ? "Edit Employee" : "Add Employee"}
          </h3>
          <button onClick={onClose} className="text-xl leading-none text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            &times;
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-2 gap-4">
            {field("Full Name *", "full_name", "text", "John Doe")}
            {field("Email *", "email", "email", "john@example.com")}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {field("Phone", "phone", "tel", "+91 98765 43210")}
            {field("Employee Code", "employee_code", "text", "EMP-001")}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Role <span className="text-red-500">*</span>
            </label>
            <select
              value={form.role_id}
              onChange={(e) => setForm({ ...form, role_id: e.target.value })}
              className={inputCls}
            >
              <option value="">Select a role…</option>
              {roleOptions.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Password {!isEdit && <span className="text-red-500">*</span>}
              {isEdit && <span className="ml-1 text-xs font-normal text-slate-400">(leave blank to keep current)</span>}
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={isEdit ? "Enter new password…" : "Min. 8 characters"}
                autoComplete="new-password"
                className={`${inputCls} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="relative inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="peer sr-only"
              />
              <div className="h-5 w-9 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-green-600 peer-checked:after:translate-x-4 dark:bg-slate-600 dark:peer-checked:bg-emerald-500" />
            </label>
            <span className="text-sm text-slate-600 dark:text-slate-300">Active</span>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-700">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="rounded-lg bg-green-700 px-5 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {saving ? "Saving…" : isEdit ? "Save Changes" : "Create Employee"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
//  EMPLOYEES LIST
// ═════════════════════════════════════════════════════════════
export default function EmployeesList() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState([]);
  const [roles, setRoles] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  const [visibleColumns, setVisibleColumns] = useState({
    employee_code: true,
    full_name: true,
    email: true,
    phone: true,
    role: true,
    is_active: true,
    last_login_at: true,
    created_at: true,
  });

  const columns = [
    { key: "employee_code", label: "Employee Code" },
    { key: "full_name", label: "Full Name" },
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    { key: "role", label: "Role" },
    { key: "is_active", label: "Status" },
    { key: "last_login_at", label: "Last Login" },
    { key: "created_at", label: "Created At" },
  ];

  const filters = [
    {
      key: "role_id",
      value: roleFilter,
      placeholder: "Role",
      options: roles.map((r) => ({ label: r.name, value: String(r.id) })),
    },
    {
      key: "is_active",
      value: statusFilter,
      placeholder: "Status",
      options: [
        { label: "Active", value: "true" },
        { label: "Inactive", value: "false" },
      ],
    },
  ];

  // debounce search + reset page
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  // active roles for the dropdowns
  const fetchRoles = async () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    try {
      const res = await fetch(GetbaseUrl_Url("roles/list"), {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({ limit: 100, is_active: true }),
      });
      const json = await res.json();
      if (json.status) setRoles(json.data);
    } catch { /* silent */ }
  };

  const fetchEmployees = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("employees/list"), {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({
          page,
          limit,
          search,
          ...(roleFilter && { role_id: Number(roleFilter) }),
          ...(statusFilter !== "" && { is_active: statusFilter === "true" }),
        }),
      });
      const json = await res.json();
      if (json.status) {
        setEmployees(json.data);
        setTotalPages(json.pagination.total_pages);
        setTotalCount(json.pagination.total);
      } else {
        toast.error(json.message || "Failed to fetch employees.");
      }
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (emp) => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Employee?",
      text: `"${emp.full_name}" will be permanently removed. This cannot be undone.`,
      confirmText: "Delete",
    });
    if (!confirmed) return;

    try {
      const res = await fetch(GetbaseUrl_Url(`employees/${emp.id}`), {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.status) {
        toast.success("Employee deleted successfully.");
        if (employees.length === 1 && page > 1) setPage(page - 1);
        else fetchEmployees();
      } else {
        toast.error(json.message || "Failed to delete employee.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedEmployee(null);
  };

  useEffect(() => { fetchRoles(); }, []);
  useEffect(() => { fetchEmployees(); }, [page, limit, search, roleFilter, statusFilter]);

  return (
    <div className="p-6 text-slate-800 dark:text-slate-100 lg:p-8">
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">Employees</h2>
        <button
          onClick={() => { setIsEdit(false); setSelectedEmployee(null); setShowModal(true); }}
          className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Plus size={18} />
          Add Employee
        </button>
      </div>

      <TableToolbar
        search={searchInput}
        setSearch={setSearchInput}
        filters={filters}
        onFilterChange={(key, value) => {
          if (key === "role_id") setRoleFilter(value);
          if (key === "is_active") setStatusFilter(value);
          setPage(1);
        }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearchInput("");
          setSearch("");
          setRoleFilter("");
          setStatusFilter("");
          setPage(1);
        }}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-[#1c1f2b]">
              <tr>
                <th className={thCls}>SNo</th>
                {visibleColumns.employee_code && <th className={thCls}>Code</th>}
                {visibleColumns.full_name && <th className={thCls}>Full Name</th>}
                {visibleColumns.email && <th className={thCls}>Email</th>}
                {visibleColumns.phone && <th className={thCls}>Phone</th>}
                {visibleColumns.role && <th className={thCls}>Role</th>}
                {visibleColumns.is_active && <th className={thCls}>Status</th>}
                {visibleColumns.last_login_at && <th className={thCls}>Last Login</th>}
                {visibleColumns.created_at && <th className={thCls}>Created At</th>}
                <th className={thCls}>Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Loading…</td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No employees found</td>
                </tr>
              ) : (
                employees.map((emp, index) => (
                  <tr
                    key={emp.id}
                    className="border-t border-slate-200 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                  >
                    <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.employee_code && (
                      <td className="px-6 py-4 font-mono text-sm text-slate-500 dark:text-slate-400">
                        {emp.employee_code || <span className="text-slate-400">—</span>}
                      </td>
                    )}

                    {visibleColumns.full_name && (
                      <td className="px-6 py-4 text-sm font-medium text-slate-800 dark:text-slate-200">
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-green-100 text-xs font-semibold text-green-700 dark:bg-emerald-900/40 dark:text-emerald-400">
                            {emp.full_name?.charAt(0)?.toUpperCase() ?? "?"}
                          </div>
                          {emp.full_name}
                        </div>
                      </td>
                    )}

                    {visibleColumns.email && (
                      <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">{emp.email}</td>
                    )}

                    {visibleColumns.phone && (
                      <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {formatPhoneNumber(emp) || <span className="text-slate-400">—</span>}
                      </td>
                    )}

                    {visibleColumns.role && (
                      <td className="px-6 py-4 text-sm">
                        {emp.role ? (
                          <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-medium text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                            {emp.role.name}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    )}

                    {visibleColumns.is_active && (
                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            emp.is_active
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                          }`}
                        >
                          {emp.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                    )}

                    {visibleColumns.last_login_at && (
                      <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                        {emp.last_login_at
                          ? formatSystemDate(emp.last_login_at, "-")
                          : <span className="text-slate-400">Never</span>}
                      </td>
                    )}

                    {visibleColumns.created_at && (
                      <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                        {emp.created_at
                          ? formatSystemDate(emp.created_at, "—")
                          : "—"}
                      </td>
                    )}

                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setIsEdit(true); setSelectedEmployee(emp); setShowModal(true); }}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-blue-400"
                          title="Edit"
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(emp)}
                          className="rounded-lg p-2 text-red-600 transition hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-900/30"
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
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
      </div>

      <EmployeeModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedEmployee}
        roles={roles}
        onSuccess={fetchEmployees}
      />
    </div>
  );
}