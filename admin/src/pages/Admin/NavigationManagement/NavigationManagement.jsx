import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import NavigationModal from "./NavigationModal";
import NavigationTable from "./NavigationTable";

const emptyForm = () => ({ id: null, name: "", slug: "" });

export default function NavigationManagement() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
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
      const filters = overrides.filters ?? { search };
      const response = await fetch(GetbaseUrl_Url("list-navigation"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          page: overrides.page ?? page,
          limit: overrides.entriesPerPage ?? entriesPerPage,
          sortField: overrides.sort?.field ?? sort.field,
          sortOrder: overrides.sort?.order ?? sort.order,
          filters,
        }),
      });
      const data = await response.json();
      if (!data.success)
        throw new Error(data.message || "Failed to load navigation items");
      setRows(data.data || []);
      setPagination(data.pagination || { total: 0, totalPages: 1 });
    } catch (error) {
      console.error("Failed to fetch navigation list:", error);
      toast.error(error.message || "Failed to load navigation items");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
    return () => clearTimeout(filterDebounceRef.current);
  }, [page, entriesPerPage, sort]);

  const handleSearchChange = (value) => {
    setSearch(value);
    clearTimeout(filterDebounceRef.current);
    filterDebounceRef.current = setTimeout(() => {
      setPage(1);
      fetchList({ page: 1, filters: { search: value } });
    }, 400);
  };

  const clearFilters = () => {
    setSearch("");
    setPage(1);
    fetchList({ page: 1, filters: { search: "" } });
  };

  const handleSort = (field) => {
    setSort((previous) => ({
      field,
      order:
        previous.field === field && previous.order === "asc" ? "desc" : "asc",
    }));
    setPage(1);
  };

  const openAddModal = () => {
    setForm(emptyForm());
    setIsModalOpen(true);
  };

  const openEditModal = (row) => {
    setForm({ id: row.id, name: row.name, slug: row.slug });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setForm(emptyForm());
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error("Please enter a name");
      return;
    }

    try {
      setSaving(true);
      const token = localStorage.getItem("token");
      const response = await fetch(GetbaseUrl_Url("save-navigation"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.message || "Failed to save");
      toast.success(data.message || "Saved successfully");
      closeModal();
      fetchList();
    } catch (error) {
      console.error("Failed to save navigation item:", error);
      toast.error(error.message || "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    const confirmed = await confirmToggle({
      title: "Delete Navigation Item?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });
    if (!confirmed) return;

    try {
      setDeletingId(row.id);
      const token = localStorage.getItem("token");
      const response = await fetch(GetbaseUrl_Url("delete-navigation"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: row.id }),
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.message || "Failed to delete");
      toast.success(data.message || "Deleted successfully");
      fetchList();
    } catch (error) {
      console.error("Failed to delete navigation item:", error);
      toast.error(error.message || "Something went wrong");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h1 className="text-3xl font-bold text-green-800 dark:text-green-300">
          Navigation List
        </h1>
        <button
          type="button"
          onClick={openAddModal}
          className="flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-green-900"
        >
          <Plus size={18} /> Add Navigation Item
        </button>
      </div>

      <TableToolbar
        search={search}
        setSearch={handleSearchChange}
        searchPlaceholder="Search by name or slug..."
        filters={[]}
        onFilterChange={() => {}}
        dateRange={{ from: null, to: null }}
        setDateRange={() => {}}
        columns={[]}
        visibleColumns={{}}
        setVisibleColumns={() => {}}
        showDateRange={false}
        showColumnSelector={false}
        onClear={clearFilters}
      />

      <NavigationTable
        rows={rows}
        loading={loading}
        sort={sort}
        onSort={handleSort}
        onEdit={openEditModal}
        onDelete={handleDelete}
        deletingId={deletingId}
        page={page}
        entriesPerPage={entriesPerPage}
        total={pagination.total}
        totalPages={pagination.totalPages}
        onPageChange={setPage}
        onLimitChange={(value) => {
          setEntriesPerPage(value);
          setPage(1);
        }}
      />

      {isModalOpen && (
        <NavigationModal
          form={form}
          setForm={setForm}
          onClose={closeModal}
          onSubmit={handleSubmit}
          saving={saving}
        />
      )}
    </>
  );
}
