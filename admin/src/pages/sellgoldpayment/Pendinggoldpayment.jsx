import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Download, 
  Printer, 
  FileText, 
  FileSpreadsheet, 
  MoreVertical, 
  Eye, 
  RotateCcw 
} from "lucide-react";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";

const Paidgoldpayment = () => {
  const navigate = useNavigate();

  /* ── List State (Empty for UI) ──────────────────────────────── */
  const [orders,      setOrders]      = useState([]); 
  const [loading,     setLoading]     = useState(false);
  const [page,        setPage]        = useState(1);
  const [limit,       setLimit]       = useState(10);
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
    bankDetails:    true,
    grandTotal:     true,
    undoAction:     true,
  });

  /* ── Toolbar Configuration ──────────────────────────────────── */
  const columns = [
    { key: "orderNumber",   label: "Order Number" },
    { key: "orderDateTime", label: "Ordered Date & Time" },
    { key: "customerInfo",  label: "Customer Name / Id" },
    { key: "mobileNumber",  label: "Mobile Number" },
    { key: "email",         label: "Email" },
    { key: "bankDetails",   label: "Bank Details" },
    { key: "grandTotal",    label: "Grand Total (₹)" },
    { key: "undoAction",    label: "Undo Action" },
  ];

  return (
    <>
      {/* Page Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800">Pending Sell Order Gold</h2>

        <div className="relative">
          {/* Export Button */}
          <button
            onClick={() => setShowExportMenu(!showExportMenu)}
            className="flex items-center gap-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium transition shadow-sm"
          >
            <Download size={16} /> Export <MoreVertical size={14} />
          </button>

          {/* Export Dropdown */}
          {showExportMenu && (
            <div className="absolute right-0 mt-2 w-48 bg-white border rounded-xl shadow-lg z-50 py-2 overflow-hidden animate-in fade-in zoom-in duration-150">
              <button 
                onClick={() => setShowExportMenu(false)}
                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition"
              >
                <Printer size={16} className="text-gray-500" /> Print List
              </button>
              <button 
                onClick={() => setShowExportMenu(false)}
                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition"
              >
                <FileText size={16} className="text-red-500" /> Export as PDF
              </button>
              <button 
                onClick={() => setShowExportMenu(false)}
                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition"
              >
                <FileSpreadsheet size={16} className="text-green-600" /> Export as XLSX
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <TableToolbar
        search={search}
        setSearch={setSearch}
        filters={[]} // No dropdown filters needed for this specific list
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
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3 text-left w-12">SNo</th>
                {visibleColumns.orderNumber   && <th className="px-4 py-3 text-left">Order Number</th>}
                {visibleColumns.orderDateTime && <th className="px-4 py-3 text-left">Ordered Date & Time</th>}
                {visibleColumns.customerInfo  && <th className="px-4 py-3 text-left">Customer Name / Id</th>}
                {visibleColumns.mobileNumber  && <th className="px-4 py-3 text-left">Mobile Number</th>}
                {visibleColumns.email         && <th className="px-4 py-3 text-left">Email</th>}
                {visibleColumns.bankDetails   && <th className="px-4 py-3 text-left">Bank Details</th>}
                {visibleColumns.grandTotal    && <th className="px-4 py-3 text-left">Grand Total (₹)</th>}
                {visibleColumns.undoAction    && <th className="px-4 py-3 text-left">Undo</th>}
                <th className="px-4 py-3 text-center">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="text-center py-10 text-gray-400">Loading…</td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-20 text-gray-400 italic">
                    No data available in table.
                  </td>
                </tr>
              ) : (
                orders.map((order, i) => (
                  <tr key={order.id} className="border-t hover:bg-gray-50 transition">
                    <td className="px-4 py-3 text-gray-500">{(page - 1) * limit + i + 1}</td>
                    {visibleColumns.orderNumber   && <td className="px-4 py-3 font-medium">#{order.orderNumber}</td>}
                    {visibleColumns.orderDateTime && <td className="px-4 py-3">{order.orderDateTime}</td>}
                    {visibleColumns.customerInfo  && <td className="px-4 py-3">{order.customerName}</td>}
                    {visibleColumns.mobileNumber  && <td className="px-4 py-3">{formatPhoneNumber(order)}</td>}
                    {visibleColumns.email         && <td className="px-4 py-3 text-gray-500">{order.email}</td>}
                    {visibleColumns.bankDetails   && <td className="px-4 py-3">{order.bankDetails}</td>}
                    {visibleColumns.grandTotal    && <td className="px-4 py-3 font-semibold">₹{order.grandTotal}</td>}
                    {visibleColumns.undoAction    && (
                      <td className="px-4 py-3">
                        <button className="text-blue-600 hover:underline font-medium text-xs">
                          Undo Wallet
                        </button>
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition"><Eye size={15} /></button>
                        <button className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 transition"><RotateCcw size={15} /></button>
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
    </>
  );
};

export default Paidgoldpayment;