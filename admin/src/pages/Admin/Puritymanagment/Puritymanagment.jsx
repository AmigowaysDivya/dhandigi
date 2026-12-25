import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Edit3, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import PurityModal from "./PurityModal";

export default function PurityManagement() {
  const navigate = useNavigate();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [search, setSearch] = useState("");
  const [metalType, setMetalType] = useState("");
  const [status, setStatus] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);

  const [visibleColumns, setVisibleColumns] = useState({
    metal: true,
    purityName: true,
    purityValue: true,
    karatLabel: true,
    sortOrder: true,
    createdAt: true,
    status: true,
  });

  /* ── fetch ── */
  const fetchList = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) { navigate("/login"); return; }
    setLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("purity-list"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ search, metalType, status, fromDate: dateRange.from ? new Date(dateRange.from).toISOString().split("T")[0] : null, toDate: dateRange.to ? new Date(dateRange.to).toISOString().split("T")[0] : null, }),
      });
      const json = await res.json();
      const data = Array.isArray(json) ? json : (Array.isArray(json?.data) ? json.data : []);
      setRows(data);
      setTotalCount(data.length);
      setTotalPages(Math.max(1, Math.ceil(data.length / limit)));
    } catch {
      toast.error("Could not load purity list.");
    } finally {
      setLoading(false);
    }
  }, [search, metalType, status, dateRange, limit, navigate]);

  useEffect(() => { fetchList(); }, [fetchList]);
  useEffect(() => { setPage(1); }, [search, metalType, status, limit, dateRange]);

  const pageRows = rows.slice((page - 1) * limit, page * limit);

  /* ── status toggle with confirmation ── */
  const handleToggleStatus = async (row) => {
    const newStatus = row.status === "active" ? "inactive" : "active";

    const confirmed = await confirmToggle({
      title: `Set to ${newStatus}?`,
      text: `"${row.purityName}" will be marked as ${newStatus}.`,
      confirmText: "Yes, change it",
    });
    if (!confirmed) return;

    const token = localStorage.getItem("token");
    try {
      const res = await fetch(GetbaseUrl_Url("purity-status-toggle"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: row.id }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(`Status changed to ${json.data.status}.`);
        fetchList();
      } else {
        toast.error(json?.message || "Could not update status.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  /* ── delete ── */
  const handleDelete = async (row) => {
    const confirmed = await confirmToggle({
      title: "Delete Purity?",
      text: `"${row.purityName}" will be permanently removed.`,
      confirmText: "Delete",
    });
    if (!confirmed) return;

    const token = localStorage.getItem("token");
    try {
      const res = await fetch(GetbaseUrl_Url("purity-delete"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: row.id }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success("Purity deleted.");
        fetchList();
      } else {
        toast.error(json?.message || "Could not delete.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  /* ── modal ── */
  const openAdd = () => { setIsEdit(false); setSelectedRow(null); setShowModal(true); };
  const openEdit = (row) => { setIsEdit(true); setSelectedRow(row); setShowModal(true); };
  const handleClose = () => { setShowModal(false); setIsEdit(false); setSelectedRow(null); };

  /* ── toolbar config ── */
  const filters = [
    {
      key: "metalType",
      value: metalType,
      placeholder: "Metal Type",
      options: [
        { label: "Gold", value: "gold" },
        { label: "Silver", value: "silver" },
      ],
    },
    {
      key: "status",
      value: status,
      placeholder: "Status",
      options: [
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
      ],
    },
  ];

  const columns = [
    { key: "metal", label: "Metal" },
    { key: "purityName", label: "Purity Name" },
    { key: "purityValue", label: "Purity Value" },
    { key: "karatLabel", label: "Karat Label" },
    { key: "sortOrder", label: "Sort Order" },
    { key: "createdAt", label: "Created Date" },
    { key: "status", label: "Status" },
  ];

  return (
    <>

      {/* header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800">Purity Management</h2>
        <button
          onClick={openAdd}
          className="bg-green-800 hover:bg-green-900 text-white px-5 py-2.5 rounded-lg
            flex items-center gap-2 text-sm font-medium transition"
        >
          <Plus size={16} /> Add Purity
        </button>
      </div>

      {/* toolbar */}
      <TableToolbar
        search={search}
        setSearch={setSearch}
        filters={filters}
        onFilterChange={(key, value) => {
          if (key === "metalType") setMetalType(value);
          if (key === "status") setStatus(value);
        }}
        dateRange={dateRange}
        setDateRange={setDateRange}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");
          setMetalType("");
          setStatus("");
          setDateRange({ from: null, to: null });
        }}
      />

      {/* table */}
      <div className="bg-white border rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3 text-left">S.No</th>
                {visibleColumns.metal && <th className="px-4 py-3 text-left">Metal</th>}
                {visibleColumns.purityName && <th className="px-4 py-3 text-left">Purity Name</th>}
                {visibleColumns.purityValue && <th className="px-4 py-3 text-left">Purity Value</th>}
                {visibleColumns.karatLabel && <th className="px-4 py-3 text-left">Karat Label</th>}
                {visibleColumns.sortOrder && <th className="px-4 py-3 text-left">Sort Order</th>}
                {visibleColumns.createdAt && <th className="px-4 py-3 text-left">Created</th>}
                {visibleColumns.status && <th className="px-4 py-3 text-left">Status</th>}
                <th className="px-4 py-3 text-left">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-gray-400">Loading…</td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-gray-400">No purity records found.</td>
                </tr>
              ) : (
                pageRows.map((row, i) => (
                  <tr key={row.id} className="border-t hover:bg-gray-50 transition">
                    <td className="px-4 py-3 text-gray-500">{(page - 1) * limit + i + 1}</td>

                    {visibleColumns.metal && (
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize
                          ${row.metalType === "gold"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-600"}`}>
                          {row.metalType === "gold" ? "Gold" : "Silver"}
                        </span>
                      </td>
                    )}
                    {visibleColumns.purityName && <td className="px-4 py-3 font-medium text-gray-800">{row.purityName}</td>}
                    {visibleColumns.purityValue && <td className="px-4 py-3 text-gray-600">{row.purityValue}%</td>}
                    {visibleColumns.karatLabel && <td className="px-4 py-3 text-gray-500">{row.karatLabel || "—"}</td>}
                    {visibleColumns.sortOrder && <td className="px-4 py-3 text-gray-500">{row.sortOrder ?? "—"}</td>}
                    {visibleColumns.createdAt && (
                      <td className="px-4 py-3 text-xs text-gray-400">
                        {row.createdAt ? formatSystemDate(row.createdAt, "—") : "—"}
                      </td>
                    )}
                    {visibleColumns.status && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={row.status === "active"}
                            onClick={() => handleToggleStatus(row)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent
          transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-green-500/40
          ${row.status === "active" ? "bg-green-600" : "bg-gray-300"}`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md
            transform transition-transform duration-200
            ${row.status === "active" ? "translate-x-5" : "translate-x-0"}`}
                            />
                          </button>
                          <span className={`text-xs font-medium ${row.status === "active" ? "text-green-700" : "text-gray-400"}`}>
                            {row.status === "active" ? "Active" : "Inactive"}
                          </span>
                        </div>
                      </td>
                    )}

                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEdit(row)}
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition"
                          title="Edit"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          onClick={() => handleDelete(row)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 transition"
                          title="Delete"
                        >
                          <Trash2 size={15} />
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
          onLimitChange={setLimit}
        />
      </div>

      <PurityModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedRow}
        onSuccess={fetchList}
      />
    </>
  );
}