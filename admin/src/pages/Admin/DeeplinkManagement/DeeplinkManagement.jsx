
import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import DeepLinkModal from "./DeeplinkModal";
import DeepLinkTable from "./DeepLinkTable";

const emptyForm = () => ({
    id: null,
    title: "",
    slug: "",
    description: "",
    footerContent: "If you don't have the app installed, download it to continue.",
    status: 1,
});

export default function DeepLinkManagement() {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState("");
    const [entriesPerPage, setEntriesPerPage] = useState(10);
    const [page, setPage] = useState(1);

    const [pagination, setPagination] = useState({
        total: 0,
        totalPages: 1,
    });

    const [sort, setSort] = useState({
        field: "id",
        order: "desc",
    });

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

            const response = await fetch(
                GetbaseUrl_Url("list-deep-links"),
                {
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
                }
            );

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.message || "Failed to load deep links");
            }

            setRows(data.data || []);
            setPagination(
                data.pagination || { total: 0, totalPages: 1 }
            );
        } catch (error) {
            console.error("Failed to fetch deep links:", error);
            toast.error(error.message || "Failed to load deep links");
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
            fetchList({
                page: 1,
                filters: { search: value },
            });
        }, 400);
    };

    const clearFilters = () => {
        setSearch("");
        setPage(1);

        fetchList({
            page: 1,
            filters: { search: "" },
        });
    };

    const handleSort = (field) => {
        setSort((previous) => ({
            field,
            order:
                previous.field === field && previous.order === "asc"
                    ? "desc"
                    : "asc",
        }));

        setPage(1);
    };

    const openAddModal = () => {
        setForm(emptyForm());
        setIsModalOpen(true);
    };

    const openEditModal = (row) => {
        setForm({
            id: row.id,
            title: row.title || "",
            slug: (row.slug || "").replace(/^\/?deeplink\//, ""),
            description: row.description || "",
            footerContent: row.footerContent || "",
            status: row.status ?? 1,
        });

        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setForm(emptyForm());
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (!form.title.trim()) {
            toast.error("Please enter a title");
            return;
        }

        if (!form.slug.trim()) {
            toast.error("Please enter a slug");
            return;
        }

        if (!form.description.trim()) {
            toast.error("Please enter a description");
            return;
        }

        try {
            setSaving(true);

            const token = localStorage.getItem("token");

            const response = await fetch(
                GetbaseUrl_Url("save-deep-link"),
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        ...form,
                        slug: form.slug.trim().toLowerCase(),
                    }),
                }
            );

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.message || "Failed to save deep link");
            }

            toast.success(data.message || "Saved successfully");

            closeModal();
            fetchList();
        } catch (error) {
            console.error("Failed to save deep link:", error);
            toast.error(error.message || "Something went wrong");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (row) => {
        const confirmed = await confirmToggle({
            title: "Delete Deep Link?",
            text: "This action cannot be undone.",
            confirmText: "Delete",
        });

        if (!confirmed) return;

        try {
            setDeletingId(row.id);

            const token = localStorage.getItem("token");

            const response = await fetch(
                GetbaseUrl_Url("delete-deep-link"),
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ id: row.id }),
                }
            );

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.message || "Failed to delete");
            }

            toast.success(data.message || "Deleted successfully");
            fetchList();
        } catch (error) {
            console.error("Failed to delete deep link:", error);
            toast.error(error.message || "Something went wrong");
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <>
            <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
                <h1 className="text-3xl font-bold text-green-800 dark:text-green-300">
                    Deep Link Management
                </h1>

                <button
                    type="button"
                    onClick={openAddModal}
                    className="flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-green-900"
                >
                    <Plus size={18} />
                    Add Deep Link
                </button>
            </div>

            <TableToolbar
                search={search}
                setSearch={handleSearchChange}
                searchPlaceholder="Search by title or slug..."
                filters={[]}
                onFilterChange={() => { }}
                dateRange={{ from: null, to: null }}
                setDateRange={() => { }}
                columns={[]}
                visibleColumns={{}}
                setVisibleColumns={() => { }}
                showDateRange={false}
                showColumnSelector={false}
                onClear={clearFilters}
            />

            <DeepLinkTable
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
                <DeepLinkModal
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
