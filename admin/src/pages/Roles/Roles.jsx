import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Trash2, Plus, Shield } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
// NOTE: AdminSidebar.jsx must have `export const navItems = [...]`
import { navItems } from "../../components/admin/AdminSidebar";

const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#151722] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-900/30";
const thCls = "px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200";

const authHeaders = (token) => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${token}`,
});

// ── Checkbox row (defined outside so it doesn't remount on every render) ──
function Check({ checked, indeterminate, onChange, label, bold }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 py-1 text-sm text-slate-700 dark:text-slate-300">
      <input
        type="checkbox"
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!indeterminate;
        }}
        onChange={onChange}
        className="h-4 w-4 accent-green-700"
      />
      <span className={bold ? "font-semibold" : ""}>{label}</span>
    </label>
  );
}

// ── Sidebar access picker ─────────────────────────────────────
function SidebarAccessPicker({ value, onChange }) {
  const toggle = (path) =>
    onChange(value.includes(path) ? value.filter((p) => p !== path) : [...value, path]);

  const toggleMany = (paths) => {
    const all = paths.every((p) => value.includes(p));
    onChange(
      all ? value.filter((p) => !paths.includes(p)) : [...new Set([...value, ...paths])],
    );
  };

  const allPaths = [
    ...new Set(navItems.flatMap((i) => (i.children ? i.children.map((c) => c.path) : [i.path]))),
  ];
  const allSelected = allPaths.every((p) => value.includes(p));

  return (
    <div className="rounded-lg border border-slate-300 dark:border-slate-600">
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        <Check
          label="Select all"
          bold
          checked={allSelected}
          indeterminate={value.length > 0 && !allSelected}
          onChange={() => toggleMany(allPaths)}
        />
        <span className="text-xs text-slate-400">{value.length} selected</span>
      </div>

      <div className="max-h-64 space-y-2 overflow-y-auto px-3 py-2">
        {navItems.map((item) => {
          if (!item.children) {
            return (
              <Check
                key={item.label}
                label={item.label}
                bold
                checked={value.includes(item.path)}
                onChange={() => toggle(item.path)}
              />
            );
          }
          const paths = item.children.map((c) => c.path);
          const selected = paths.filter((p) => value.includes(p)).length;
          return (
            <div key={item.label}>
              <Check
                label={item.label}
                bold
                checked={selected === paths.length}
                indeterminate={selected > 0 && selected < paths.length}
                onChange={() => toggleMany(paths)}
              />
              <div className="ml-6 border-l border-slate-200 pl-3 dark:border-slate-700">
                {item.children.map((c) => (
                  <Check
                    key={`${item.label}-${c.path}`}
                    label={c.label}
                    checked={value.includes(c.path)}
                    onChange={() => toggle(c.path)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Modal ─────────────────────────────────────────────────────
function RoleModal({ open, onClose, isEdit, data, onSuccess }) {
  const [form, setForm] = useState({ name: "", description: "", sidebar: [], is_active: true });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit && data) {
      setForm({
        name: data.name ?? "",
        description: data.description ?? "",
        sidebar: Array.isArray(data.permissions?.sidebar) ? data.permissions.sidebar : [],
        is_active: data.is_active ?? true,
      });
    } else {
      setForm({ name: "", description: "", sidebar: [], is_active: true });
    }
  }, [isEdit, data, open]);

  if (!open) return null;

  const handleSubmit = async () => {
    const token = localStorage.getItem("token");
    if (!token) return toast.error("Session expired. Please log in again.");

    const name = form.name.trim();
    if (name.length < 2 || name.length > 50) return toast.error("Role name must be 2 to 50 characters.");

    const payload = {
      name,
      description: form.description.trim() || null,
      // keep any other permission keys already stored on this role
      permissions: { ...(isEdit ? data?.permissions ?? {} : {}), sidebar: form.sidebar },
      is_active: form.is_active,
    };

    setSaving(true);
    try {
      const res = await fetch(
        isEdit ? GetbaseUrl_Url(`roles/${data.id}`) : GetbaseUrl_Url("roles/create"),
        { method: isEdit ? "PUT" : "POST", headers: authHeaders(token), body: JSON.stringify(payload) },
      );
      const json = await res.json();
      if (json.status) {
        toast.success(isEdit ? "Role updated successfully." : "Role created successfully.");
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
            <Shield size={18} className="text-green-700 dark:text-emerald-400" />
            {isEdit ? "Edit Role" : "Add Role"}
          </h3>
          <button onClick={onClose} className="text-xl leading-none text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            &times;
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Name <span className="text-red-500">*</span>
            </label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Manager"
              className={inputCls}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Short description (max 255)"
              maxLength={255}
              className={inputCls}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Sidebar Access
            </label>
            <SidebarAccessPicker
              value={form.sidebar}
              onChange={(sidebar) => setForm({ ...form, sidebar })}
            />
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
            {saving ? "Saving…" : isEdit ? "Save Changes" : "Create Role"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
//  ROLES LIST
// ═════════════════════════════════════════════════════════════
export default function RolesList() {
  const navigate = useNavigate();
  const [roles, setRoles] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedRole, setSelectedRole] = useState(null);

  const [visibleColumns, setVisibleColumns] = useState({
    name: true,
    description: true,
    sidebar_count: true,
    employee_count: true,
    is_active: true,
    created_at: true,
  });

  const columns = [
    { key: "name", label: "Name" },
    { key: "description", label: "Description" },
    { key: "sidebar_count", label: "Menu Access" },
    { key: "employee_count", label: "Employees" },
    { key: "is_active", label: "Status" },
    { key: "created_at", label: "Created At" },
  ];

  const filters = [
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

  const fetchRoles = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("roles/list"), {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({
          page,
          limit,
          search,
          ...(statusFilter !== "" && { is_active: statusFilter === "true" }),
        }),
      });
      const json = await res.json();
      if (json.status) {
        setRoles(json.data);
        setTotalPages(json.pagination.total_pages);
        setTotalCount(json.pagination.total);
      } else {
        toast.error(json.message || "Failed to fetch roles.");
      }
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (role) => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Role?",
      text: `"${role.name}" will be permanently removed. This cannot be undone.`,
      confirmText: "Delete",
    });
    if (!confirmed) return;

    try {
      const res = await fetch(GetbaseUrl_Url(`roles/${role.id}`), {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.status) {
        toast.success("Role deleted successfully.");
        // step back a page if we just deleted the last row on this one
        if (roles.length === 1 && page > 1) setPage(page - 1);
        else fetchRoles();
      } else {
        toast.error(json.message || "Failed to delete role."); // 409 when role in use
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedRole(null);
  };

  useEffect(() => {
    fetchRoles();
  }, [page, limit, search, statusFilter]);

  const colCount = 2 + Object.values(visibleColumns).filter(Boolean).length;

  return (
    <div className="p-6 text-slate-800 dark:text-slate-100 lg:p-8">
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">Roles</h2>
        <button
          onClick={() => {
            setIsEdit(false);
            setSelectedRole(null);
            setShowModal(true);
          }}
          className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Plus size={18} />
          Add Role
        </button>
      </div>

      <TableToolbar
        search={searchInput}
        setSearch={setSearchInput}
        filters={filters}
        onFilterChange={(key, value) => {
          if (key === "is_active") {
            setStatusFilter(value);
            setPage(1);
          }
        }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearchInput("");
          setSearch("");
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
                {visibleColumns.name && <th className={thCls}>Name</th>}
                {visibleColumns.description && <th className={thCls}>Description</th>}
                {visibleColumns.sidebar_count && <th className={thCls}>Menu Access</th>}
                {visibleColumns.employee_count && <th className={thCls}>Employees</th>}
                {visibleColumns.is_active && <th className={thCls}>Status</th>}
                {visibleColumns.created_at && <th className={thCls}>Created At</th>}
                <th className={thCls}>Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={colCount} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    Loading…
                  </td>
                </tr>
              ) : roles.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No roles found
                  </td>
                </tr>
              ) : (
                roles.map((role, index) => (
                  <tr
                    key={role.id}
                    className="border-t border-slate-200 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                  >
                    <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.name && (
                      <td className="px-6 py-4 text-sm font-medium text-slate-800 dark:text-slate-200">
                        <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-medium text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                          {role.name}
                        </span>
                      </td>
                    )}

                    {visibleColumns.description && (
                      <td className="max-w-xs truncate px-6 py-4 text-sm text-slate-600 dark:text-slate-300" title={role.description || ""}>
                        {role.description || <span className="text-slate-400">—</span>}
                      </td>
                    )}

                    {visibleColumns.sidebar_count && (
                      <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {Array.isArray(role.permissions?.sidebar)
                          ? `${role.permissions.sidebar.length} pages`
                          : <span className="text-slate-400">None</span>}
                      </td>
                    )}

                    {visibleColumns.employee_count && (
                      <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {role.employee_count ?? 0}
                      </td>
                    )}

                    {visibleColumns.is_active && (
                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            role.is_active
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                          }`}
                        >
                          {role.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                    )}

                    {visibleColumns.created_at && (
                      <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">
                        {role.created_at
                          ? formatSystemDate(role.created_at, "—")
                          : "—"}
                      </td>
                    )}

                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setIsEdit(true);
                            setSelectedRole(role);
                            setShowModal(true);
                          }}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-blue-400"
                          title="Edit"
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(role)}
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
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
        />
      </div>

      <RoleModal open={showModal} onClose={handleClose} isEdit={isEdit} data={selectedRole} onSuccess={fetchRoles} />
    </div>
  );
}