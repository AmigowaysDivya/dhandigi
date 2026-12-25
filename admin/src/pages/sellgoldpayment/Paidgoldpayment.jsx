import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Download, 
  Printer, 
  FileText, 
  FileSpreadsheet, 
  MoreVertical, 
  RotateCcw 
} from "lucide-react";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";

const Paidgoldpayment = () => {
  const navigate = useNavigate();

  /* ── List State ──────────────────────────────── */
  const [orders,      setOrders]      = useState([]); 
  const [loading,     setLoading]     = useState(false);
  const [page,        setPage]        = useState(1);
  const [limit,       setLimit]       = useState(50); // Default 50 as per image
  const [totalPages,  setTotalPages]  = useState(1);
  const [totalCount,  setTotalCount]  = useState(0);

  /* ── Filter State ───────────────────────────────────────────── */
  const [search,      setSearch]      = useState("");
  const [dateRange,   setDateRange]   = useState({ from: null, to: null });

  /* ── UI State ───────────────────────────────────────────────── */
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState({
    orderNumber:    true,
    orderDateTime:  true,
    customerInfo:   true,
    mobileNumber:   true,
    email:          true,
    grandTotal:     true,
    undoAction:     true,
  });

  /* ── Toolbar Configuration (Columns from Image) ──────────────── */
  const columns = [
    { key: "orderNumber",   label: "# Order Number" },
    { key: "orderDateTime", label: "Ordered Date & Time" },
    { key: "customerInfo",  label: "Customer Name / Customer Id" },
    { key: "mobileNumber",  label: "Mobile Number" },
    { key: "email",         label: "Email" },
    { key: "grandTotal",    label: "Grand Total (₹)" },
    { key: "undoAction",    label: "Undo (Send back to Pending)" },
  ];

  return (
    <>
      {/* Page Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800">Paid Gold Payment</h2>

        <div className="relative">
          <button
            onClick={() => setShowExportMenu(!showExportMenu)}
            className="flex items-center gap-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium transition shadow-sm"
          >
            <Download size={16} /> Export <MoreVertical size={14} />
          </button>

          {showExportMenu && (
            <div className="absolute right-0 mt-2 w-48 bg-white border rounded-xl shadow-lg z-50 py-2 overflow-hidden animate-in fade-in zoom-in duration-150">
              <button onClick={() => setShowExportMenu(false)} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition">
                <Printer size={16} className="text-gray-500" /> Print List
              </button>
              <button onClick={() => setShowExportMenu(false)} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition">
                <FileText size={16} className="text-red-500" /> Export as PDF
              </button>
              <button onClick={() => setShowExportMenu(false)} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition">
                <FileSpreadsheet size={16} className="text-green-600" /> Export as XLSX
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Toolbar (Handles Search and Entries per page) */}
      <TableToolbar
        search={search}
        setSearch={setSearch}
        filters={[]} 
        onFilterChange={() => {}}
        dateRange={dateRange}
        setDateRange={setDateRange}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");
          setDateRange({ from: null, to: null });
        }}
      />

      {/* Table */}
      <div className="bg-white border rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-600 border-b">
              <tr>
                <th className="px-4 py-3 text-left w-10">
                  <input type="checkbox" className="rounded border-gray-300" />
                </th>
                {visibleColumns.orderNumber   && <th className="px-4 py-3 text-left border-l font-medium"># Order Number</th>}
                {visibleColumns.orderDateTime && <th className="px-4 py-3 text-left border-l font-medium">Ordered Date & Time</th>}
                {visibleColumns.customerInfo  && <th className="px-4 py-3 text-left border-l font-medium">Customer Name / Customer Id</th>}
                {visibleColumns.mobileNumber  && <th className="px-4 py-3 text-left border-l font-medium">Mobile Number</th>}
                {visibleColumns.email         && <th className="px-4 py-3 text-left border-l font-medium">Email</th>}
                {visibleColumns.grandTotal    && <th className="px-4 py-3 text-left border-l font-medium">Grand Total (₹)</th>}
                {visibleColumns.undoAction    && <th className="px-4 py-3 text-left border-l font-medium">Undo (Send back to Pending)</th>}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-gray-400">Loading…</td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-gray-500 italic bg-white">
                    No data available in table
                  </td>
                </tr>
              ) : (
                orders.map((order, i) => (
                  <tr key={order.id} className="border-t hover:bg-gray-50 transition">
                    <td className="px-4 py-3"><input type="checkbox" className="rounded border-gray-300" /></td>
                    {visibleColumns.orderNumber   && <td className="px-4 py-3 border-l">#{order.orderNumber}</td>}
                    {visibleColumns.orderDateTime && <td className="px-4 py-3 border-l">{order.orderDateTime}</td>}
                    {visibleColumns.customerInfo  && <td className="px-4 py-3 border-l">{order.customerName}</td>}
                    {visibleColumns.mobileNumber  && <td className="px-4 py-3 border-l">{formatPhoneNumber(order)}</td>}
                    {visibleColumns.email         && <td className="px-4 py-3 border-l text-gray-500">{order.email}</td>}
                    {visibleColumns.grandTotal    && <td className="px-4 py-3 border-l font-semibold">₹{order.grandTotal}</td>}
                    {visibleColumns.undoAction    && (
                      <td className="px-4 py-3 border-l">
                        <button className="flex items-center gap-1 text-blue-600 hover:underline text-xs font-medium">
                          <RotateCcw size={12} /> Undo
                        </button>
                      </td>
                    )}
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
    </>
  );
};

export default Paidgoldpayment;