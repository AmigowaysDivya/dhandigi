import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Plus, Trash2, Building2, CreditCard } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import PosManagementModal from "./PosManagementModal";

export default function PosManagement() {
  const navigate = useNavigate();

  const [posManagement, setPosManagement] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedPos, setSelectedPos] = useState(null);

  const [visibleColumns, setVisibleColumns] = useState({
    bankAccount: true,
    bankName: true,
    accountNumber: true,
    ifscCode: true,
    hasMachine: true,
    posMachineName: true,
    machineId: true,
    createdAt: true,
  });

  const columns = [
    { key: "bankAccount", label: "Bank Account" },
    { key: "bankName", label: "Bank Name" },
    { key: "accountNumber", label: "Account Number" },
    { key: "ifscCode", label: "IFSC Code" },
    { key: "hasMachine", label: "Has Machine" },
    { key: "posMachineName", label: "Machine Name" },
    { key: "machineId", label: "Machine ID" },
    { key: "createdAt", label: "Created Date" },
  ];

  const handleSort = (field) => {
    if (sortField !== field) { setSortField(field); setSortOrder("asc"); return; }
    if (sortOrder === "asc") { setSortOrder("desc"); return; }
    setSortField(""); setSortOrder("");
  };

  const fetchPosManagement = async () => {
    const token = localStorage.getItem("token");
    if (!token) { toast.error("Session expired."); localStorage.clear(); navigate("/login"); return; }
    setLoading(true);
    try {
      const response = await fetch(GetbaseUrl_Url("pos-management/list"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          page, limit, search,
          fromDate: dateRange.from?.toISOString() || null,
          toDate: dateRange.to?.toISOString() || null,
          sortField, sortOrder,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Failed to fetch.");
      if (result.success) {
        setPosManagement(result.data || []);
        setTotalPages(result.pagination?.totalPages || 1);
        setTotalCount(result.pagination?.totalCount || 0);
      } else {
        toast.error(result.message || "Failed to fetch.");
      }
    } catch (error) {
      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    const confirmed = await confirmToggle({
      title: "Delete Bank Account?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });
    if (!confirmed) return;
    const token = localStorage.getItem("token");
    if (!token) { toast.error("Session expired."); localStorage.clear(); navigate("/login"); return; }
    try {
      const response = await fetch(GetbaseUrl_Url(`pos-management/delete/${id}`), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Failed to delete.");
      if (result.success) {
        toast.success(result.message || "Deleted successfully.");
        if (posManagement.length === 1 && page > 1) setPage((p) => p - 1);
        else fetchPosManagement();
      } else {
        toast.error(result.message || "Failed to delete.");
      }
    } catch (error) {
      toast.error(error.message || "Something went wrong.");
    }
  };

  const handleClose = () => { setShowModal(false); setIsEdit(false); setSelectedPos(null); };

  useEffect(() => { fetchPosManagement(); }, [page, limit, search, dateRange, sortField, sortOrder]);

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  const SortTh = ({ field, label }) => (
    <th
      onClick={() => handleSort(field)}
      className="cursor-pointer select-none px-6 py-4 text-left text-sm font-semibold text-slate-700"
    >
      <div className="flex items-center gap-2">
        {label}
        {sortField === field
          ? sortOrder === "asc" ? <span>▲</span> : <span>▼</span>
          : <span className="text-gray-400">⇅</span>}
      </div>
    </th>
  );

  return (
    <>

      {/* Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800">Bank Account Management</h2>
          <p className="mt-0.5 text-sm text-gray-400">Manage bank accounts and linked POS machines</p>
        </div>
        <button
          type="button"
          onClick={() => { setIsEdit(false); setSelectedPos(null); setShowModal(true); }}
          className="flex items-center gap-2 rounded-xl bg-green-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-green-900"
        >
          <Plus size={16} />
          Add Bank Account
        </button>
      </div>

      {/* Toolbar */}
      <TableToolbar
        search={search}
        setSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Search bank accounts..."
        filters={[]}
        onFilterChange={() => {}}
        dateRange={dateRange}
        setDateRange={(v) => { setDateRange(v); setPage(1); }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => { setSearch(""); setDateRange({ from: null, to: null }); setSortField(""); setSortOrder(""); setPage(1); }}
      />

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700">S.No</th>
                {visibleColumns.bankAccount && <SortTh field="bankAccount" label="Bank Account" />}
                {visibleColumns.bankName && <SortTh field="bankName" label="Bank Name" />}
                {visibleColumns.accountNumber && <SortTh field="accountNumber" label="Account Number" />}
                {visibleColumns.ifscCode && <SortTh field="ifscCode" label="IFSC Code" />}
                {visibleColumns.hasMachine && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700">Has Machine</th>
                )}
                {visibleColumns.posMachineName && <SortTh field="posMachineName" label="Machine Name" />}
                {visibleColumns.machineId && <SortTh field="machineId" label="Machine ID" />}
                {visibleColumns.createdAt && <SortTh field="createdAt" label="Created Date" />}
                <th className="px-6 py-4 text-center text-sm font-semibold text-slate-700">Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-slate-500">Loading...</td>
                </tr>
              ) : posManagement.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center">
                    <Building2 size={36} className="mx-auto mb-3 text-gray-300" />
                    <p className="text-sm text-gray-400">No bank accounts found</p>
                  </td>
                </tr>
              ) : (
                posManagement.map((pos, index) => (
                  <tr key={pos.id} className="border-t border-slate-100 transition hover:bg-slate-50">

                    <td className="px-6 py-4 text-sm text-slate-600">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.bankAccount && (
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                            <Building2 size={15} />
                          </div>
                          <span className="text-sm font-semibold text-slate-800">
                            {pos.bankAccount || pos.posMachineName || "—"}
                          </span>
                        </div>
                      </td>
                    )}

                    {visibleColumns.bankName && (
                      <td className="px-6 py-4 text-sm text-slate-700">
                        {pos.bankName || pos.connectedBankAccount || "—"}
                      </td>
                    )}

                    {visibleColumns.accountNumber && (
                      <td className="px-6 py-4">
                        <span className="font-mono text-sm text-slate-700">
                          {pos.accountNumber ? `••••${String(pos.accountNumber).slice(-4)}` : "—"}
                        </span>
                      </td>
                    )}

                    {visibleColumns.ifscCode && (
                      <td className="px-6 py-4">
                        <span className="font-mono text-xs font-semibold text-slate-600">
                          {pos.ifscCode || "—"}
                        </span>
                      </td>
                    )}

                    {visibleColumns.hasMachine && (
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          pos.hasMachine
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-gray-100 text-gray-500 border border-gray-200"
                        }`}>
                          <CreditCard size={11} />
                          {pos.hasMachine ? "Yes" : "No"}
                        </span>
                      </td>
                    )}

                    {visibleColumns.posMachineName && (
                      <td className="px-6 py-4 text-sm text-slate-700">
                        {pos.posMachineName || "—"}
                      </td>
                    )}

                    {visibleColumns.machineId && (
                      <td className="px-6 py-4">
                        {pos.machineId ? (
                          <span className="rounded-lg bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700 border border-green-100">
                            {pos.machineId}
                          </span>
                        ) : "—"}
                      </td>
                    )}

                    {visibleColumns.createdAt && (
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {formatDate(pos.createdAt)}
                      </td>
                    )}

                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => { setIsEdit(true); setSelectedPos(pos); setShowModal(true); }}
                          className="rounded-lg p-1.5 text-blue-600 transition hover:bg-blue-50"
                          title="Edit"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(pos.id)}
                          className="rounded-lg p-1.5 text-red-500 transition hover:bg-red-50"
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
          onLimitChange={(v) => { setLimit(v); setPage(1); }}
        />
      </div>

      <PosManagementModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedPos}
        onSuccess={fetchPosManagement}
      />
    </>
  );
}