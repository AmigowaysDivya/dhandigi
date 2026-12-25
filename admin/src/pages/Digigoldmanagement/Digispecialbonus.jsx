import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Edit3, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import BonusModal from "./Bonusmodel";
import { getDeviceDiagnosticsInfo } from "../../utils/deviceInfo";

export default function Digispecialbonus() {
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
    metalType: true,
    minimumOrderAmount: true,
    bonusAmount: true,
    fromDate: true,
    toDate: true,
    isCumulative: true,
    status: true,
  });

  /* ── fetch ── */
  const fetchList = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) { navigate("/login"); return; }
    setLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("bonus-settings-list"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ search, metalType, status, fromDate: dateRange?.from || "", toDate: dateRange?.to || "", }),
      });
      const json = await res.json();
      const data = Array.isArray(json) ? json : (Array.isArray(json?.data) ? json.data : []);
      setRows(data);
      setTotalCount(data.length);
      setTotalPages(Math.max(1, Math.ceil(data.length / limit)));
    } catch {
      toast.error("Could not load bonus settings.");
    } finally {
      setLoading(false);
    }
  }, [search, metalType, status, dateRange, limit, navigate]);

  useEffect(() => { fetchList(); }, [fetchList]);
  useEffect(() => { setPage(1); }, [search, metalType, status, limit, dateRange]);

  const pageRows = rows.slice((page - 1) * limit, page * limit);

  /* ── status toggle ── */
  const handleToggleStatus = async (row) => {
    const newStatus = row.status === "Active" ? "Inactive" : "Active";
    const confirmed = await confirmToggle({
      title: `Set to ${newStatus}?`,
      text: `This bonus offer will be marked as ${newStatus}.`,
      confirmText: "Yes, change it",
    });
    if (!confirmed) return;

    const token = localStorage.getItem("token");
    try {
      const res = await fetch(GetbaseUrl_Url("bonus-settings-update"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: row.id, status: newStatus }),
      });
      if (res.ok) {
        toast.success(`Status changed to ${newStatus}.`);
        fetchList();
      } else {
        toast.error("Could not update status.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  /* ── delete ── */
  const handleDelete = async (row) => {
    const confirmed = await confirmToggle({
      title: "Delete Bonus Offer?",
      text: "This action cannot be undone. The offer will be permanently removed.",
      confirmText: "Delete",
    });
    if (!confirmed) return;

    const token = localStorage.getItem("token");
    const device_diagnostics_info = getDeviceDiagnosticsInfo();
    try {
      const res = await fetch(GetbaseUrl_Url("bonus-settings-delete"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: row.id, device_diagnostics_info }),
      });
      if (res.ok) {
        toast.success("Bonus offer deleted.");
        fetchList();
      } else {
        toast.error("Could not delete.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  /* ── modal controls ── */
  const openAdd = () => { setIsEdit(false); setSelectedRow(null); setShowModal(true); };
  const openEdit = (row) => { setIsEdit(true); setSelectedRow(row); setShowModal(true); };
  const handleClose = () => { setShowModal(false); setIsEdit(false); setSelectedRow(null); };

  const filters = [
    {
      key: "metalType",
      value: metalType,
      placeholder: "Metal Type",
      options: [
        { label: "Gold", value: "gold" },
        { label: "Silver", value: "silver" },
        { label: "All", value: "all" },
      ],
    },
    {
      key: "status",
      value: status,
      placeholder: "Status",
      options: [
        { label: "Active", value: "Active" },
        { label: "Inactive", value: "Inactive" },
      ],
    },
  ];

  const columns = [
    { key: "metalType", label: "Metal" },
    { key: "minimumOrderAmount", label: "Min Order" },
    { key: "bonusAmount", label: "Bonus" },
    { key: "fromDate", label: "From Date" },
    { key: "toDate", label: "To Date" },
    { key: "isCumulative", label: "Cumulative" },
    { key: "status", label: "Status" },
  ];

  return (
    <>
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800">Bonus Order Settings</h2>
          <p className="text-sm text-gray-400 mt-1">Configure bonus offers by metal type and order amount.</p>
        </div>
        <button
          onClick={openAdd}
          className="bg-green-800 hover:bg-green-900 text-white px-5 py-2.5 rounded-lg flex items-center gap-2 text-sm font-medium transition"
        >
          <Plus size={16} /> Add Offer
        </button>
      </div>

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
          setSearch(""); setMetalType(""); setStatus(""); setDateRange({ from: null, to: null });
        }}
      />

      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-800 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-300">
              <tr>
                <th className="px-4 py-3 text-left">S.No</th>
                {visibleColumns.metalType && <th className="px-4 py-3 text-left">Metal</th>}
                {visibleColumns.minimumOrderAmount && <th className="px-4 py-3 text-left">Min Order</th>}
                {visibleColumns.bonusAmount && <th className="px-4 py-3 text-left">Bonus</th>}
                {visibleColumns.fromDate && <th className="px-4 py-3 text-left">From</th>}
                {visibleColumns.toDate && <th className="px-4 py-3 text-left">To</th>}
                {visibleColumns.isCumulative && <th className="px-4 py-3 text-left">Cumulative</th>}
                {visibleColumns.status && <th className="px-4 py-3 text-left">Status</th>}
                <th className="px-4 py-3 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="text-center py-10 text-gray-400 dark:text-gray-500">Loading...</td></tr>
              ) : pageRows.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-10 text-gray-400 dark:text-gray-500">No bonus offers found.</td></tr>
              ) : (
                pageRows.map((row, i) => (
                  <tr
                    key={row.id}
                    className="border-t border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition"
                  >
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-300">{(page - 1) * limit + i + 1}</td>
                    {visibleColumns.metalType && (
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize 
                          ${row.metalType === 'gold' ? 'bg-amber-100 text-amber-800' : row.metalType === 'all' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                          {row.metalType}
                        </span>
                      </td>
                    )}
                    {visibleColumns.minimumOrderAmount && <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-100">₹{Number(row.minimumOrderAmount).toLocaleString("en-IN")}</td>}
                    {visibleColumns.bonusAmount && <td className="px-4 py-3 font-medium text-green-700 dark:text-green-400">₹{Number(row.bonusAmount).toLocaleString("en-IN")}</td>}
                    {visibleColumns.fromDate && <td className="px-4 py-3 text-gray-500 dark:text-gray-300">{row.fromDate}</td>}
                    {visibleColumns.toDate && <td className="px-4 py-3 text-gray-500 dark:text-gray-300">{row.toDate}</td>}
                    {visibleColumns.isCumulative && (
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${row.isCumulative ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-400"}`}>
                          {row.isCumulative ? "Yes" : "No"}
                        </span>
                      </td>
                    )}
                    {visibleColumns.status && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleToggleStatus(row)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200
                              ${row.status === "Active" ? "bg-green-600" : "bg-gray-300"}`}
                          >
                            <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md transform transition-transform duration-200
                              ${row.status === "Active" ? "translate-x-5" : "translate-x-0"}`}
                            />
                          </button>
                          <span className={`text-xs font-medium ${row.status === "Active" ? "text-green-700" : "text-gray-400"}`}>
                            {row.status}
                          </span>
                        </div>
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button onClick={() => openEdit(row)} className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition"><Edit3 size={15} /></button>
                        <button onClick={() => handleDelete(row)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 transition"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination page={page} totalPages={totalPages} totalCount={totalCount} limit={limit} onPageChange={setPage} onLimitChange={setLimit} />
      </div>

      <BonusModal open={showModal} onClose={handleClose} isEdit={isEdit} data={selectedRow} onSuccess={fetchList} />
    </>
  );
}