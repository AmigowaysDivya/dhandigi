import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

// import { useState, useEffect, useCallback } from "react";
// import { useNavigate } from "react-router-dom";
// import {
//   Eye, Search, ChevronLeft, ChevronRight, X,
//   Package, User, MapPin, FileText, ArrowLeft,
// } from "lucide-react";
// import { GetbaseUrl_Url } from "../../api/Urls";
// import { toast } from "sonner";

// /* ── helpers ─────────────────────────────────────────────── */
// const fmtAmt = (v) =>
//   v != null ? `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2 })}` : "—";

// const STATUS_BADGE = {
//   processing: "bg-blue-50 text-blue-700 border border-blue-200",
//   pending:    "bg-amber-50 text-amber-700 border border-amber-200",
//   completed:  "bg-emerald-50 text-emerald-700 border border-emerald-200",
//   cancelled:  "bg-red-50 text-red-600 border border-red-200",
//   paid:       "bg-emerald-50 text-emerald-700 border border-emerald-200",
// };
// const badge = (s = "") =>
//   STATUS_BADGE[s.toLowerCase()] ?? "bg-gray-100 text-gray-600 border border-gray-200";

// /* ── Order Detail Page ───────────────────────────────────── */
// function OrderDetail({ orderId, onBack }) {
//   const [order,   setOrder]   = useState(null);
//   const [loading, setLoading] = useState(true);

//   useEffect(() => {
//     const fetch_ = async () => {
//       const token = localStorage.getItem("token");
//       try {
//         const res  = await fetch(GetbaseUrl_Url("admin-buy-order-details"), {
//           method:  "POST",
//           headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
//           body:    JSON.stringify({ order_id: orderId }),
//         });
//         const json = await res.json();
//         if (json.text === "Success") setOrder(json.data);
//         else toast.error(json.message || "Failed to fetch order details.");
//       } catch (e) {
//         toast.error(e.message);
//       } finally {
//         setLoading(false);
//       }
//     };
//     fetch_();
//   }, [orderId]);

//   if (loading) return (
//     <div className="p-8 space-y-4">
//       {[...Array(6)].map((_, i) => (
//         <div key={i} className="h-10 bg-gray-100 rounded-xl animate-pulse" />
//       ))}
//     </div>
//   );

//   if (!order) return (
//     <div className="p-8 text-center text-gray-400">Order not found.</div>
//   );

//   return (
//     <div className="p-6 lg:p-8 min-h-screen bg-gray-50">

//       {/* Header */}
//       <div className="flex items-center gap-3 mb-6">
//         <button onClick={onBack}
//           className="p-2 rounded-lg border border-gray-200 hover:bg-gray-100 transition">
//           <ArrowLeft size={16} />
//         </button>
//         <div>
//           <h2 className="text-xl font-bold text-green-800">{order.order_number}</h2>
//           <p className="text-xs text-gray-400 mt-0.5">{order.created}</p>
//         </div>
//         <span className={`ml-auto px-3 py-1 rounded-full text-xs font-medium capitalize ${badge(order.order_status)}`}>
//           {order.order_status}
//         </span>
//       </div>

//       <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

//         {/* Left col */}
//         <div className="lg:col-span-2 space-y-5">

//           {/* Order Items */}
//           <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
//             <div className="px-5 py-4 border-b flex items-center gap-2">
//               <Package size={15} className="text-green-700" />
//               <h3 className="font-semibold text-gray-800 text-sm">Order Items</h3>
//               <span className="ml-auto text-xs text-gray-400">{order.order_items?.length || 0} item(s)</span>
//             </div>
//             {order.order_items?.length > 0 ? (
//               <div className="divide-y divide-gray-50">
//                 {order.order_items.map((item, i) => (
//                   <div key={i} className="flex items-center gap-4 px-5 py-4">
//                     {item.productimg ? (
//                       <img src={item.productimg} alt={item.product_name}
//                         className="w-14 h-14 rounded-lg object-cover border border-gray-100" />
//                     ) : (
//                       <div className="w-14 h-14 rounded-lg bg-amber-50 flex items-center justify-center">
//                         <Package size={20} className="text-amber-400" />
//                       </div>
//                     )}
//                     <div className="flex-1 min-w-0">
//                       <p className="text-sm font-semibold text-gray-800 truncate">{item.product_name}</p>
//                       <p className="text-xs text-gray-400 mt-0.5">
//                         {item.gold_type && <span className="mr-2">{item.gold_type}</span>}
//                         {item.gold && item.gold !== "0" && <span>{item.gold}g</span>}
//                         {item.sku && <span className="ml-2 text-gray-300">SKU: {item.sku}</span>}
//                       </p>
//                     </div>
//                     <div className="text-right shrink-0">
//                       <p className="text-sm font-semibold text-gray-800">{fmtAmt(item.total)}</p>
//                       <p className="text-xs text-gray-400 mt-0.5">
//                         Qty: {item.quantity} × {fmtAmt(item.price)}
//                       </p>
//                     </div>
//                   </div>
//                 ))}
//               </div>
//             ) : (
//               <div className="px-5 py-8 text-center text-gray-400 text-sm">No items found.</div>
//             )}
//           </div>

//           {/* Summary */}
//           {order.summary?.length > 0 && (
//             <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
//               <div className="px-5 py-4 border-b flex items-center gap-2">
//                 <FileText size={15} className="text-green-700" />
//                 <h3 className="font-semibold text-gray-800 text-sm">Price Summary</h3>
//               </div>
//               <div className="px-5 py-4 space-y-2">
//                 {order.summary.map((row, i) => (
//                   <div key={i} className={`flex justify-between text-sm py-1.5 ${
//                     row.name === "Grand Total" || row.key === "grand_total"
//                       ? "border-t border-gray-200 mt-2 pt-3 font-semibold text-gray-800"
//                       : "text-gray-600"
//                   }`}>
//                     <span>{row.name || row.key}</span>
//                     <span>{fmtAmt(row.value)}</span>
//                   </div>
//                 ))}
//               </div>
//             </div>
//           )}
//         </div>

//         {/* Right col */}
//         <div className="space-y-5">

//           {/* Customer */}
//           <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
//             <div className="px-5 py-4 border-b flex items-center gap-2">
//               <User size={15} className="text-green-700" />
//               <h3 className="font-semibold text-gray-800 text-sm">Customer</h3>
//             </div>
//             <div className="px-5 py-4 space-y-2">
//               <p className="text-sm font-semibold text-gray-800">{order.user?.name || "—"}</p>
//               <p className="text-sm text-gray-500">{order.user?.mobile || "—"}</p>
//               <p className="text-sm text-gray-500">{order.user?.email  || "—"}</p>
//               {order.user?.city && (
//                 <p className="text-xs text-gray-400">{order.user.city}</p>
//               )}
//             </div>
//           </div>

//           {/* Order Info */}
//           <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
//             <div className="px-5 py-4 border-b">
//               <h3 className="font-semibold text-gray-800 text-sm">Order Info</h3>
//             </div>
//             <div className="px-5 py-4 space-y-3">
//               {[
//                 ["Metal Type",    order.metal_type],
//                 ["Gold Rate",     fmtAmt(order.current_gold_rate)],
//                 ["Payment Type",  order.payment_type],
//                 ["Delivery",      order.delivery_method],
//                 ["Tracking ID",   order.tracking_id || "—"],
//                 ["Coupon Code",   order.coupon_code  || "—"],
//               ].map(([label, val]) => (
//                 <div key={label} className="flex justify-between text-sm">
//                   <span className="text-gray-400">{label}</span>
//                   <span className="text-gray-800 font-medium capitalize">{val || "—"}</span>
//                 </div>
//               ))}
//             </div>
//           </div>

//           {/* Shipping Address */}
//           {order.shipping_address?.address && (
//             <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
//               <div className="px-5 py-4 border-b flex items-center gap-2">
//                 <MapPin size={15} className="text-green-700" />
//                 <h3 className="font-semibold text-gray-800 text-sm">Shipping Address</h3>
//               </div>
//               <div className="px-5 py-4 text-sm text-gray-600 space-y-1">
//                 {order.shipping_address.name    && <p className="font-medium text-gray-800">{order.shipping_address.name}</p>}
//                 {order.shipping_address.phone   && <p>{order.shipping_address.phone}</p>}
//                 {order.shipping_address.address && <p>{order.shipping_address.address}</p>}
//                 <p>
//                   {[order.shipping_address.city, order.shipping_address.state, order.shipping_address.pincode]
//                     .filter(Boolean).join(", ")}
//                 </p>
//                 {order.shipping_address.country && <p>{order.shipping_address.country}</p>}
//               </div>
//             </div>
//           )}

//         </div>
//       </div>
//     </div>
//   );
// }

// /* ── Main List Page ──────────────────────────────────────── */
// export default function BuyOrderList() {
//   const navigate = useNavigate();

//   const [orders,      setOrders]      = useState([]);
//   const [loading,     setLoading]     = useState(false);
//   const [page,        setPage]        = useState(1);
//   const [limit,       setLimit]       = useState(10);
//   const [totalPages,  setTotalPages]  = useState(1);
//   const [totalCount,  setTotalCount]  = useState(0);

//   const [search,      setSearch]      = useState("");
//   const [orderStatus, setOrderStatus] = useState("");
//   const [fromDate,    setFromDate]    = useState("");
//   const [toDate,      setToDate]      = useState("");

//   const [detailId,    setDetailId]    = useState(null);

//   /* ── fetch ─────────────────────────────────────────────── */
//   const fetchOrders = useCallback(async () => {
//     const token = localStorage.getItem("token");
//     if (!token) { navigate("/login"); return; }

//     setLoading(true);
//     try {
//       const res  = await fetch(GetbaseUrl_Url("admin-buy-order-list"), {
//         method:  "POST",
//         headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
//         body:    JSON.stringify({
//           page, limit, search,
//           order_status: orderStatus,
//           from_date:    fromDate,
//           to_date:      toDate,
//         }),
//       });
//       const json = await res.json();
//       if (json.text === "Success") {
//         setOrders(json.data?.orders || []);
//         setTotalPages(json.data?.pagination?.total_pages  || 1);
//         setTotalCount(json.data?.pagination?.total        || 0);
//       } else {
//         toast.error(json.message || "Failed to fetch.");
//       }
//     } catch (e) {
//       toast.error(e.message || "Something went wrong.");
//     } finally {
//       setLoading(false);
//     }
//   }, [page, limit, search, orderStatus, fromDate, toDate, navigate]);

//   useEffect(() => { fetchOrders(); }, [fetchOrders]);
//   useEffect(() => { setPage(1); }, [search, orderStatus, fromDate, toDate]);

//   const clearFilters = () => {
//     setSearch(""); setOrderStatus(""); setFromDate(""); setToDate(""); setPage(1);
//   };

//   // ── Show detail page ─────────────────────────────────────
//   if (detailId) {
//     return <OrderDetail orderId={detailId} onBack={() => setDetailId(null)} />;
//   }

//   return (
//     <div className="p-6 lg:p-8 min-h-screen bg-gray-50">

//       {/* Header */}
//       <div className="flex items-center justify-between mb-6">
//         <div>
//           <h2 className="text-2xl font-bold text-green-800">Buy Orders</h2>
//           <p className="text-sm text-gray-400 mt-0.5">View all product purchase orders</p>
//         </div>
//         <span className="text-xs text-gray-400 bg-white border border-gray-200 px-3 py-1.5 rounded-lg shadow-sm">
//           {totalCount} orders
//         </span>
//       </div>

//       {/* Filters */}
//       <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 mb-4 flex flex-wrap gap-3 items-center shadow-sm">
//         <div className="relative flex-1 min-w-[180px]">
//           <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
//           <input
//             value={search} onChange={(e) => setSearch(e.target.value)}
//             placeholder="Search order number…"
//             className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400"
//           />
//         </div>
//         <select value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)}
//           className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/30 text-gray-600"
//         >
//           <option value="">Status — All</option>
//           <option value="Processing">Processing</option>
//           <option value="Pending">Pending</option>
//           <option value="Completed">Completed</option>
//           <option value="Cancelled">Cancelled</option>
//         </select>
//         <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)}
//           className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/30 text-gray-500"
//         />
//         <span className="text-gray-400 text-sm">to</span>
//         <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)}
//           className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/30 text-gray-500"
//         />
//         {(search || orderStatus || fromDate || toDate) && (
//           <button onClick={clearFilters}
//             className="flex items-center gap-1 text-xs text-gray-400 hover:text-red-500 transition">
//             <X size={13} /> Clear
//           </button>
//         )}
//       </div>

//       {/* Table */}
//       <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
//         <div className="overflow-x-auto">
//           <table className="w-full text-sm">
//             <thead className="bg-gray-50 border-b border-gray-200">
//               <tr className="text-xs text-gray-500 uppercase tracking-wide font-semibold">
//                 <th className="px-4 py-3 text-left w-10">#</th>
//                 <th className="px-4 py-3 text-left">Order</th>
//                 <th className="px-4 py-3 text-left">Customer</th>
//                 <th className="px-4 py-3 text-left">Items</th>
//                 <th className="px-4 py-3 text-left">Metal</th>
//                 <th className="px-4 py-3 text-right">Total</th>
//                 <th className="px-4 py-3 text-left">Status</th>
//                 <th className="px-4 py-3 text-left">Date</th>
//                 <th className="px-4 py-3 text-center">Action</th>
//               </tr>
//             </thead>
//             <tbody className="divide-y divide-gray-50">
//               {loading ? (
//                 [...Array(5)].map((_, i) => (
//                   <tr key={i}>
//                     {[...Array(9)].map((_, j) => (
//                       <td key={j} className="px-4 py-4">
//                         <div className="h-3 bg-gray-100 rounded animate-pulse" />
//                       </td>
//                     ))}
//                   </tr>
//                 ))
//               ) : orders.length === 0 ? (
//                 <tr>
//                   <td colSpan={9} className="text-center py-20">
//                     <div className="flex flex-col items-center gap-2 text-gray-400">
//                       <Package size={32} className="text-gray-200" />
//                       <p className="text-sm">No orders found.</p>
//                     </div>
//                   </td>
//                 </tr>
//               ) : (
//                 orders.map((order, i) => (
//                   <tr key={order.order_id} className="hover:bg-gray-50/60 transition">
//                     <td className="px-4 py-3 text-gray-400 text-xs">
//                       {(page - 1) * limit + i + 1}
//                     </td>

//                     {/* Order */}
//                     <td className="px-4 py-3">
//                       <p className="font-semibold text-gray-800 text-xs">{order.order_number}</p>
//                       <p className="text-gray-400 text-xs mt-0.5 capitalize">{order.delivery_method}</p>
//                     </td>

//                     {/* Customer */}
//                     <td className="px-4 py-3">
//                       <p className="text-gray-800 font-medium text-xs">{order.user?.name || "—"}</p>
//                       <p className="text-gray-400 text-xs mt-0.5">{order.user?.mobile || ""}</p>
//                     </td>

//                     {/* Items */}
//                   {/* Items */}
// <td className="px-4 py-3">
//   <div className="flex -space-x-2">
//     {order.order_items?.slice(0, 3).map((item, idx) => (
//       item.productimg ? (
//         <img key={idx} src={item.productimg} alt={item.product_name}
//           className="w-7 h-7 rounded-full border-2 border-white object-cover"
//           title={item.product_name}
//         />
//       ) : (
//         <div key={idx}
//           className={`w-7 h-7 rounded-full border-2 border-white flex items-center justify-center ${
//             item.is_redeem === "1" ? "bg-yellow-100" : "bg-amber-100"
//           }`}
//           title={item.product_name}
//         >
//           <Package size={10} className={item.is_redeem === "1" ? "text-yellow-500" : "text-amber-500"} />
//         </div>
//       )
//     ))}
//     {order.order_items?.length > 3 && (
//       <div className="w-7 h-7 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center">
//         <span className="text-xs text-gray-500">+{order.order_items.length - 3}</span>
//       </div>
//     )}
//   </div>
//   <p className="text-xs text-gray-400 mt-1">
//     {order.items_count} item(s)
//     {order.order_items?.some(i => i.is_redeem === "1") && (
//       <span className="ml-1 text-yellow-600">· redeem</span>
//     )}
//   </p>
// </td>
//                     {/* Metal */}
//                     <td className="px-4 py-3">
//                       <p className="text-gray-700 font-medium text-xs">{order.metal_type}</p>
//                     </td>

//                     {/* Total */}
//                     <td className="px-4 py-3 text-right">
//                       <p className="font-semibold text-gray-800 text-xs">{fmtAmt(order.grand_total)}</p>
//                       <p className="text-gray-400 text-xs mt-0.5">Tax: {fmtAmt(order.tax)}</p>
//                     </td>

//                     {/* Status */}
//                     <td className="px-4 py-3">
//                       <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium capitalize ${badge(order.order_status)}`}>
//                         {order.order_status}
//                       </span>
//                     </td>

//                     {/* Date */}
//                     <td className="px-4 py-3 text-xs text-gray-500">{order.created}</td>

//                     {/* Action */}
//                     <td className="px-4 py-3 text-center">
//                       <button onClick={() => setDetailId(order.order_id)}
//                         className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-500 transition" title="View">
//                         <Eye size={14} />
//                       </button>
//                     </td>
//                   </tr>
//                 ))
//               )}
//             </tbody>
//           </table>
//         </div>

//         {/* Pagination */}
//         <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between">
//           <div className="flex items-center gap-2">
//             <span className="text-xs text-gray-400">Rows per page</span>
//             <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
//               className="border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none"
//             >
//               {[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}
//             </select>
//             <span className="text-xs text-gray-400 ml-2">
//               {totalCount > 0
//                 ? `${(page - 1) * limit + 1}–${Math.min(page * limit, totalCount)} of ${totalCount}`
//                 : "0 results"}
//             </span>
//           </div>
//           <div className="flex items-center gap-1">
//             <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
//               className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 transition"
//             >
//               <ChevronLeft size={14} />
//             </button>
//             {[...Array(Math.min(5, totalPages))].map((_, idx) => {
//               const pg = totalPages <= 5 ? idx + 1
//                 : page <= 3 ? idx + 1
//                 : page >= totalPages - 2 ? totalPages - 4 + idx
//                 : page - 2 + idx;
//               return (
//                 <button key={pg} onClick={() => setPage(pg)}
//                   className={`w-7 h-7 rounded-lg text-xs font-medium transition ${
//                     pg === page
//                       ? "bg-green-700 text-white"
//                       : "border border-gray-200 text-gray-600 hover:bg-gray-50"
//                   }`}
//                 >
//                   {pg}
//                 </button>
//               );
//             })}
//             <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}
//               className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 transition"
//             >
//               <ChevronRight size={14} />
//             </button>
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// }

import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Eye,
  Search,
  X,
  Package,
  User,
  MapPin,
  FileText,
  FileDown,
  Ban,
  ArrowLeft,
  Download,
  ChevronDown,
  Sheet,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { usePermissions } from "../../utils/usePermissions";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";

/* ── helpers ─────────────────────────────────────────────── */
const toYMD = (d) =>
  d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate(),
      ).padStart(2, "0")}`
    : undefined;

const fmtDate = (d) =>
  formatSystemDate(d, "—");

const fmtAmt = (v) =>
  v != null
    ? `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : "—";

const pdfMoney = (v) =>
  `Rs. ${(Number(v) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const STATUS_BADGE = {
  processing:
    "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
  pending:
    "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
  completed:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  cancelled:
    "bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900",
  failed:
    "bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900",
  paid: "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
};

const badge = (s = "") =>
  STATUS_BADGE[s.toLowerCase()] ??
  "bg-gray-100 text-gray-600 border border-gray-200 dark:bg-slate-800 dark:text-slate-300";

const paymentStatusLabel = (status) => {
  const normalized = String(status || "")
    .trim()
    .toLowerCase();
  if (["1", "paid", "success", "completed"].includes(normalized)) return "Paid";
  if (["0", "pending", "processing"].includes(normalized)) return "Pending";
  if (["2", "failed", "failure"].includes(normalized)) return "Failed";
  if (["cancelled", "canceled"].includes(normalized)) return "Cancelled";
  return status || "—";
};

const orderAllowsCancellation = (order) => {
  const orderStatus = String(order.order_status || "")
    .trim()
    .toLowerCase();
  const shippingStatus = String(order.shipping_status || "")
    .trim()
    .toLowerCase();
  return (
    ["processing", "pending", "paid", "confirmed"].includes(orderStatus) &&
    !["shipped", "delivered", "cancelled"].includes(shippingStatus)
  );
};

const EXPORT_HEAD = [
  "S.No",
  "Order No",
  "Delivery Method",
  "Customer Name",
  "Mobile Number",
  "Items Count",
  "Metal",
  "Total Amount",
  "Tax",
  "Order Status",
  "Shipping Status",
  "Payment Status",
  "Date",
];

/* ── Order Detail Page (Slide/Page View) ─────────────────── */
function OrderDetail({ orderId, onBack }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch_ = async () => {
      const token = localStorage.getItem("token");
      try {
        const res = await fetch(GetbaseUrl_Url("admin-buy-order-details"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ order_id: orderId }),
        });
        const json = await res.json();
        if (json.text === "Success" || json.success) setOrder(json.data);
        else toast.error(json.message || "Failed to fetch order details.");
      } catch (e) {
        toast.error(e.message);
      } finally {
        setLoading(false);
      }
    };
    fetch_();
  }, [orderId]);

  if (loading)
    return (
      <div className="p-8 space-y-4">
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className="h-10 bg-gray-100 dark:bg-slate-800 rounded-xl animate-pulse"
          />
        ))}
      </div>
    );

  if (!order)
    return (
      <div className="p-8 text-center text-gray-400 dark:text-slate-500">
        Order not found.
      </div>
    );

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#151722] text-slate-800 dark:text-slate-100">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={onBack}
          className="p-2 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 transition"
        >
          <ArrowLeft size={16} />
        </button>
        <div>
          <h2 className="text-xl font-bold text-green-800 dark:text-emerald-400">
            {order.order_number}
          </h2>
          <p className="text-xs text-gray-400 dark:text-slate-400 mt-0.5">
            {order.created}
          </p>
        </div>
        <span
          className={`ml-auto px-3 py-1 rounded-full text-xs font-semibold capitalize ${badge(order.order_status)}`}
        >
          {order.order_status}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left column */}
        <div className="lg:col-span-2 space-y-5">
          {/* Order Items */}
          <div className="bg-white dark:bg-[#1c1f2b] border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-slate-700 flex items-center gap-2">
              <Package
                size={15}
                className="text-green-700 dark:text-emerald-400"
              />
              <h3 className="font-semibold text-gray-800 dark:text-slate-100 text-sm">
                Order Items
              </h3>
              <span className="ml-auto text-xs text-gray-400 dark:text-slate-400">
                {order.order_items?.length || 0} item(s)
              </span>
            </div>
            {order.order_items?.length > 0 ? (
              <div className="divide-y divide-gray-50 dark:divide-slate-800">
                {order.order_items.map((item, i) => (
                  <div key={i} className="flex items-center gap-4 px-5 py-4">
                    {item.productimg ? (
                      <img
                        src={item.productimg}
                        alt={item.product_name}
                        className="w-14 h-14 rounded-lg object-cover border border-gray-100 dark:border-slate-700"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center">
                        <Package size={20} className="text-amber-500" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800 dark:text-slate-100 truncate">
                        {item.product_name}
                      </p>
                      <p className="text-xs text-gray-400 dark:text-slate-400 mt-0.5">
                        {item.gold_type && (
                          <span className="mr-2">{item.gold_type}</span>
                        )}
                        {item.gold && item.gold !== "0" && (
                          <span>{item.gold}g</span>
                        )}
                        {item.sku && (
                          <span className="ml-2 text-gray-300 dark:text-slate-600">
                            SKU: {item.sku}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">
                        {fmtAmt(item.total)}
                      </p>
                      <p className="text-xs text-gray-400 dark:text-slate-400 mt-0.5">
                        Qty: {item.quantity} × {fmtAmt(item.price)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-5 py-8 text-center text-gray-400 dark:text-slate-500 text-sm">
                No items found.
              </div>
            )}
          </div>

          {/* Summary */}
          {order.summary?.length > 0 && (
            <div className="bg-white dark:bg-[#1c1f2b] border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-gray-100 dark:border-slate-700 flex items-center gap-2">
                <FileText
                  size={15}
                  className="text-green-700 dark:text-emerald-400"
                />
                <h3 className="font-semibold text-gray-800 dark:text-slate-100 text-sm">
                  Price Summary
                </h3>
              </div>
              <div className="px-5 py-4 space-y-2">
                {order.summary.map((row, i) => (
                  <div
                    key={i}
                    className={`flex justify-between text-sm py-1.5 ${
                      row.name === "Grand Total" || row.key === "grand_total"
                        ? "border-t border-gray-200 dark:border-slate-700 mt-2 pt-3 font-semibold text-gray-800 dark:text-slate-100 text-base"
                        : "text-gray-600 dark:text-slate-300"
                    }`}
                  >
                    <span>{row.name || row.key}</span>
                    <span>{fmtAmt(row.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Customer */}
          <div className="bg-white dark:bg-[#1c1f2b] border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-slate-700 flex items-center gap-2">
              <User
                size={15}
                className="text-green-700 dark:text-emerald-400"
              />
              <h3 className="font-semibold text-gray-800 dark:text-slate-100 text-sm">
                Customer
              </h3>
            </div>
            <div className="px-5 py-4 space-y-2">
              <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">
                {order.user?.name || "—"}
              </p>
              <p className="text-sm text-gray-500 dark:text-slate-400">
                {formatPhoneNumber(order.user, "—")}
              </p>
              <p className="text-sm text-gray-500 dark:text-slate-400">
                {order.user?.email || "—"}
              </p>
              {order.user?.city && (
                <p className="text-xs text-gray-400 dark:text-slate-500">
                  {order.user.city}
                </p>
              )}
            </div>
          </div>

          {/* Order Info */}
          <div className="bg-white dark:bg-[#1c1f2b] border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-slate-700">
              <h3 className="font-semibold text-gray-800 dark:text-slate-100 text-sm">
                Order Info
              </h3>
            </div>
            <div className="px-5 py-4 space-y-3">
              {[
                ["Metal Type", order.metal_type],
                ["Gold Rate", fmtAmt(order.current_gold_rate)],
                [
                  "Payment Type",
                  (order.payment_type || "—").replace(/_/g, " "),
                ],
                ["Order Status", order.order_status],
                ["Shipping Status", order.shipping_status || "—"],
                [
                  "Payment Status",
                  paymentStatusLabel(
                    order.buy_gold_payment_status || order.payment_status,
                  ),
                ],
                ["Delivery", order.delivery_method],
                ["Tracking ID", order.tracking_id || "—"],
                ["Coupon Code", order.coupon_code || "—"],
              ].map(([label, val]) => (
                <div key={label} className="flex justify-between text-sm">
                  <span className="text-gray-400 dark:text-slate-400">
                    {label}
                  </span>
                  <span className="text-gray-800 dark:text-slate-200 font-medium capitalize">
                    {val || "—"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Shipping Address */}
          {order.shipping_address?.address && (
            <div className="bg-white dark:bg-[#1c1f2b] border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-gray-100 dark:border-slate-700 flex items-center gap-2">
                <MapPin
                  size={15}
                  className="text-green-700 dark:text-emerald-400"
                />
                <h3 className="font-semibold text-gray-800 dark:text-slate-100 text-sm">
                  Shipping Address
                </h3>
              </div>
              <div className="px-5 py-4 text-sm text-gray-600 dark:text-slate-300 space-y-1">
                {order.shipping_address.name && (
                  <p className="font-medium text-gray-800 dark:text-slate-100">
                    {order.shipping_address.name}
                  </p>
                )}
                {order.shipping_address.phone && (
                  <p>{formatPhoneNumber(order.shipping_address)}</p>
                )}
                {order.shipping_address.address && (
                  <p>{order.shipping_address.address}</p>
                )}
                <p>
                  {[
                    order.shipping_address.city,
                    order.shipping_address.state,
                    order.shipping_address.pincode,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                {order.shipping_address.country && (
                  <p>{order.shipping_address.country}</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Main List Page ──────────────────────────────────────── */
export default function BuyOrderList() {
  const navigate = useNavigate();
  const { canView, canEdit, canExcel, canPdf, canPrint, isAdmin } =
    usePermissions("Digigold Management - Buy Order");

  const showView = isAdmin || canView;
  const canManageOrders = isAdmin || canEdit;
  const showExcel = isAdmin || canExcel;
  const showPdf = isAdmin || canPdf;
  const showPrint = isAdmin || canPrint;
  // Data & Pagination
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
  const [selectedMetals, setSelectedMetals] = useState([]);
  const [selectedShippingStatuses, setSelectedShippingStatuses] = useState([]);
  const [selectedPaymentStatuses, setSelectedPaymentStatuses] = useState([]);

  // Detail View ID
  const [detailId, setDetailId] = useState(null);
  const [deliveryOrder, setDeliveryOrder] = useState(null);
  const [deliveryMethod, setDeliveryMethod] = useState("Own Delivery");
  const [shippingStatus, setShippingStatus] = useState("Processing");
  const [updatingDelivery, setUpdatingDelivery] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState(null);

  const [sequelLoading, setSequelLoading] = useState(false);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [cancelShipmentLoading, setCancelShipmentLoading] = useState(false);

  const [fromStoreCode, setFromStoreCode] = useState("");

  const [cancelReason, setCancelReason] = useState("");
  const [trackingData, setTrackingData] = useState(null);

  // Dropdown & Export states
  const [showColumns, setShowColumns] = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [packingGroups, setPackingGroups] = useState([]);
  const [packingItems, setPackingItems] = useState([]);

  const [selectedPackingGroup, setSelectedPackingGroup] = useState("");
  const [selectedPackingItem, setSelectedPackingItem] = useState("");

  const [packingGroupsLoading, setPackingGroupsLoading] = useState(false);
  const [packingItemsLoading, setPackingItemsLoading] = useState(false);

  const [packageCount, setPackageCount] = useState("");
  const [grossWeight, setGrossWeight] = useState("");

  const [needMultipleBoxes, setNeedMultipleBoxes] = useState(false);
  const [selectedPackingGroups, setSelectedPackingGroups] = useState([]);
  const [selectedPackingItems, setSelectedPackingItems] = useState([]);

  const columnRef = useRef(null);
  const exportRef = useRef(null);
  const reqId = useRef(0);

  // Column Visibility
  const [visibleColumns, setVisibleColumns] = useState({
    order: true,
    customer: true,
    items: true,
    metal: true,
    total: true,
    orderStatus: true,
    shippingStatus: true,
    paymentStatus: true,
    date: true,
  });

  const columns = [
    { key: "order", label: "Order" },
    { key: "customer", label: "Customer" },
    { key: "items", label: "Items" },
    { key: "metal", label: "Metal" },
    { key: "total", label: "Total Amount" },
    { key: "orderStatus", label: "Order Status" },
    { key: "shippingStatus", label: "Shipping Status" },
    { key: "paymentStatus", label: "Payment Status" },
    { key: "date", label: "Date" },
  ];

  const visibleCount = Object.values(visibleColumns).filter(Boolean).length;

  const handleColumnToggle = (key) => {
    setVisibleColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const getShipmentStatus = (data) =>
    String(data?.shipment_status || "").toUpperCase();

  const isShipmentCancelled = (data) =>
    getShipmentStatus(data) === "SCANCELLED";

  const isShipmentDelivered = (data) => getShipmentStatus(data) === "SDELVD";

  const parseShipmentDetails = (value) => {
    if (!value) return null;

    if (typeof value === "object") return value;

    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  };

  const openDeliveryDialog = (order) => {
    const savedMethod = String(order.delivery_method || "").toLowerCase();

    const savedShipment = parseShipmentDetails(
      order.shipment_details ?? order.shipmentDetails,
    );

    setDeliveryOrder(order);

    setDeliveryMethod(
      savedMethod.includes("sequel") || order.tracking_id
        ? "Sequel Global"
        : "Own Delivery",
    );

    setShippingStatus(order.shipping_status || "Processing");

    setSequelLoading(false);
    setTrackingLoading(false);
    setCancelShipmentLoading(false);

    setCancelReason("");
    setTrackingData(savedShipment);

    setFromStoreCode("");

    fetchPackingGroups();

    setSelectedPackingGroup("");
    setSelectedPackingItem("");

    setNeedMultipleBoxes(false);

    setSelectedPackingGroups([]);
    setSelectedPackingItems([]);
    setPackingItems([]);
    setPackageCount("");
    setGrossWeight("");
  };

  const handleCancelOrder = async (order) => {
    if (!canManageOrders || cancellingOrderId !== null) return;
    setCancellingOrderId(order.order_id);
    try {
      const confirmed = await confirmToggle({
        title: "Cancel this order?",
        text: `Order ${order.order_number || order.order_id} will have its shipping status set to Cancelled. Its order status will not change.`,
        confirmText: "Cancel order",
      });
      if (!confirmed) return;

      const token = localStorage.getItem("token");
      const res = await fetch(GetbaseUrl_Url("admin-buy-order-cancel"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ order_id: order.order_id }),
      });
      const json = await res.json();
      if (!res.ok || !(json.text === "Success" || json.success)) {
        throw new Error(json.message || "Could not cancel this order.");
      }

      toast.success(json.message || "Shipping status set to Cancelled.");
      await fetchOrders();
    } catch (error) {
      toast.error(error.message || "Could not cancel this order.");
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleCreateSequelShipment = async () => {
    if (!canManageOrders || !deliveryOrder || sequelLoading) return;

    // Validate pickup store code
    if (!fromStoreCode.trim()) {
      toast.error("Enter Sequel pickup store code.");
      return;
    }

    // Validate selected packing item
    if (!selectedItems.length || !selectedBoxes.length) {
      toast.error("Select a packing item with box details.");
      return;
    }

    const count = Number(packageCount);
    if (!Number.isInteger(count) || count < 1) {
      toast.error("Enter a valid package count.");
      return;
    }

    const weight = Number(grossWeight);
    if (!Number.isFinite(weight) || weight <= 0) {
      toast.error("Enter a valid gross weight.");
      return;
    }

    if (count !== selectedBoxes.length) {
      toast.error(
        `Number of packages (${count}) must match the box details (${selectedBoxes.length}).`,
      );
      return;
    }

    // Build boxes from the selected packing item
    const boxes = selectedBoxes.map((box, index) => ({
      box_number: String(box.box_number || index + 1),
      lock_number: String(box.lock_number || ""),
      length: String(box.length || ""),
      breadth: String(box.breadth || ""),
      height: String(box.height || ""),
      gross_weight: String(box.gross_weight || ""),
    }));

    const invalidBox = boxes.some(
      (box) =>
        !box.lock_number.trim() ||
        ["length", "breadth", "height", "gross_weight"].some(
          (key) => !(Number(box[key]) > 0),
        ),
    );

    if (invalidBox) {
      toast.error("The selected packing item has incomplete box details.");
      return;
    }

    setSequelLoading(true);

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Session expired. Please log in again.");
      }

      const res = await fetch(GetbaseUrl_Url("admin/sequel/create-shipment"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          order_id: deliveryOrder.order_id,
          fromStoreCode: fromStoreCode.trim(),
          no_of_packages: String(count),
          gross_weight: String(weight),
          boxes,
        }),
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.message || "Shipment creation failed.");
      }

      const docketNumber =
        json.data?.docket_number ||
        json.data?.docketNumber ||
        json.data?.sequel_response?.data?.docketNumber;

      if (!docketNumber) {
        throw new Error(
          "Shipment created, but docket number was not returned.",
        );
      }

      setDeliveryOrder((prev) => ({
        ...prev,
        delivery_method: "Sequel Global",
        tracking_id: String(docketNumber),
      }));

      setDeliveryMethod("Sequel Global");
      setTrackingData(null);

      toast.success("Shipment created successfully.");

      await fetchOrders();
    } catch (error) {
      toast.error(error.message || "Shipment creation failed.");
    } finally {
      setSequelLoading(false);
    }
  };

  const handleTrackSequelShipment = async () => {
    if (!deliveryOrder || trackingLoading) return;

    setTrackingLoading(true);

    try {
      const token = localStorage.getItem("token");

      const res = await fetch(GetbaseUrl_Url("admin/sequel/track-shipment"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          order_id: deliveryOrder.order_id,
        }),
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.message || "Tracking failed.");
      }

      setTrackingData(json.data);

      toast.success("Tracking details fetched successfully.");
    } catch (error) {
      toast.error(error.message || "Unable to track shipment.");
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleCancelSequelShipment = async () => {
    if (!canManageOrders || !deliveryOrder || cancelShipmentLoading) return;

    if (!deliveryOrder.tracking_id) {
      toast.error("Docket number not found.");
      return;
    }

    if (!cancelReason.trim()) {
      toast.error("Enter cancellation reason.");
      return;
    }

    if (
      isShipmentDelivered(trackingData) ||
      isShipmentCancelled(trackingData)
    ) {
      toast.error("This shipment cannot be cancelled.");
      return;
    }

    const confirmed = await confirmToggle({
      title: "Cancel Sequel Shipment?",
      text: "This will request cancellation of the shipment with Sequel Global.",
      confirmText: "Cancel Shipment",
    });

    if (!confirmed) return;

    setCancelShipmentLoading(true);

    try {
      const token = localStorage.getItem("token");

      const res = await fetch(GetbaseUrl_Url("admin/sequel/cancel-shipment"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          order_id: deliveryOrder.order_id,
          cancelReason: cancelReason.trim(),
        }),
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.message || "Shipment cancellation failed.");
      }

      setTrackingData((prev) => ({
        ...(prev || {}),
        shipment_status: "SCANCELLED",
        shipment_status_label: "Cancelled",
      }));

      setCancelReason("");

      toast.success(json.message || "Shipment cancelled successfully.");

      await fetchOrders();
    } catch (error) {
      toast.error(error.message || "Shipment cancellation failed.");
    } finally {
      setCancelShipmentLoading(false);
    }
  };

  const handleDeliveryUpdate = async () => {
    if (!canManageOrders || !deliveryOrder || updatingDelivery) return;
    if (deliveryMethod !== "Own Delivery" || !shippingStatus) {
      toast.error("Choose a delivery method and shipping status.");
      return;
    }

    setUpdatingDelivery(true);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(
        GetbaseUrl_Url("admin-buy-order-shipping-update"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            order_id: deliveryOrder.order_id,
            delivery_method: deliveryMethod,
            shipping_status: shippingStatus,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !(json.text === "Success" || json.success)) {
        throw new Error(json.message || "Could not update delivery status.");
      }

      toast.success(json.message || "Delivery status updated successfully.");
      setDeliveryOrder(null);
      await fetchOrders();
    } catch (error) {
      toast.error(error.message || "Could not update delivery status.");
    } finally {
      setUpdatingDelivery(false);
    }
  };

  const handleInvoiceDownload = async (order) => {
    if (downloadingInvoiceId !== null) return;
    setDownloadingInvoiceId(order.order_id);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(GetbaseUrl_Url("admin-buy-order-invoice"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ order_id: order.order_id }),
      });

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({}));
        throw new Error(errorBody.message || "Could not download the invoice.");
      }

      const pdf = await res.blob();
      if (!pdf.size) throw new Error("The invoice PDF is empty.");
      const downloadUrl = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `Invoice-${String(order.order_number || order.order_id).replace(/[^\w.-]/g, "_")}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      toast.error(error.message || "Could not download the invoice.");
    } finally {
      setDownloadingInvoiceId(null);
    }
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const onDown = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) {
        setExportDropdownOpen(false);
      }
      if (columnRef.current && !columnRef.current.contains(e.target)) {
        setShowColumns(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  /* ── Payload Builder ─────────────────────────────────────── */
  const getFilterPayload = useCallback(() => {
    return {
      search,
      customerIds: selectedCustomerIds,
      metal_type: selectedMetals.join(","),
      shipping_status: selectedShippingStatuses.join(","),
      payment_status: selectedPaymentStatuses.join(","),
      from_date: toYMD(dateRange.from),
      to_date: toYMD(dateRange.to),
    };
  }, [
    search,
    selectedCustomerIds,
    selectedMetals,
    selectedShippingStatuses,
    selectedPaymentStatuses,
    dateRange,
  ]);

  const fetchPackingGroups = async () => {
    try {
      setPackingGroupsLoading(true);

      const response = await fetch(
        "https://dhanbill.dhandigigold.com/api/?url=getall-packing-groups",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        },
      );

      const result = await response.json();

      if (result.success) {
        setPackingGroups(result.data || []);
      } else {
        toast.error(result.message || "Unable to fetch packing groups");
      }
    } catch (error) {
      console.error("Packing groups error:", error);
      toast.error("Failed to fetch packing groups");
    } finally {
      setPackingGroupsLoading(false);
    }
  };

  const fetchPackingItems = async (groupIds) => {
    if (!groupIds.length) {
      setPackingItems([]);
      setSelectedPackingItems([]);
      return;
    }
    try {
      setPackingItemsLoading(true);
      const results = await Promise.all(
        groupIds.map(async (groupId) => {
          const response = await fetch(
            "https://dhanbill.dhandigigold.com/api/?url=get-packing-items-bygroup",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${localStorage.getItem("token")}`,
              },
              body: JSON.stringify({ packingGroupId: groupId }),
            },
          );
          const result = await response.json();
          if (!result.success) {
            throw new Error(result.message || "Unable to fetch packing items");
          }
          return result.data || [];
        }),
      );
      const items = results.flat();
      setPackingItems(items);
      // keep only selections that still exist
      setSelectedPackingItems((prev) =>
        prev.filter((id) => items.some((i) => i._id === id)),
      );
    } catch (error) {
      console.error("Packing items error:", error);
      toast.error(error.message || "Failed to fetch packing items");
    } finally {
      setPackingItemsLoading(false);
    }
  };

  const handleGroupChange = (ids) => {
    setSelectedPackingGroups(ids);
    fetchPackingItems(ids);
  };

  const toggleGroup = (id) =>
    handleGroupChange(
      selectedPackingGroups.includes(id)
        ? selectedPackingGroups.filter((g) => g !== id)
        : [...selectedPackingGroups, id],
    );

  const toggleItem = (id) =>
    setSelectedPackingItems((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );

  const isMulti = Number(packageCount) > 1;
  const activeItemIds = isMulti
    ? selectedPackingItems
    : selectedPackingItems.slice(0, 1);

  const selectedItems = packingItems.filter((i) => activeItemIds.includes(i._id));
  const selectedBoxes = selectedItems.flatMap((i) => i.boxes || []);
  const selectedPackageCount = selectedBoxes.length;
  const selectedGrossWeight = selectedBoxes.reduce(
    (total, box) => total + Number(box.gross_weight || 0),
    0,
  );

  useEffect(() => {
    if (!selectedBoxes.length) return;
    setGrossWeight(String(Number(selectedGrossWeight.toFixed(2))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPackingItems, packingItems, isMulti]);

  /* ── Fetch Orders ────────────────────────────────────────── */
  const fetchOrders = useCallback(async () => {
    if (!showView) return;
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    const myId = ++reqId.current;
    setLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("admin-buy-order-list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          page,
          limit,
          ...getFilterPayload(),
        }),
      });
      const json = await res.json();
      if (myId !== reqId.current) return;

      if (json.text === "Success" || json.success) {
        setOrders(json.data?.orders || []);
        setTotalPages(json.data?.pagination?.total_pages || 1);
        setTotalCount(json.data?.pagination?.total || 0);
      } else {
        toast.error(json.message || "Failed to fetch orders.");
      }
    } catch (e) {
      toast.error(e.message || "Something went wrong.");
    } finally {
      if (myId === reqId.current) setLoading(false);
    }
  }, [page, limit, getFilterPayload, navigate, showView]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    setPage(1);
  }, [
    search,
    dateRange,
    selectedCustomerIds,
    selectedMetals,
    selectedShippingStatuses,
    selectedPaymentStatuses,
    limit,
  ]);

  /* ── Export Helpers ──────────────────────────────────────── */
  const rangeLabel = () => {
    const f = fmtDate(dateRange.from);
    const t = fmtDate(dateRange.to);
    if (f !== "—" && t !== "—") return `${f} to ${t}`;
    if (f !== "—") return `From ${f}`;
    if (t !== "—") return `Till ${t}`;
    return "All dates";
  };

  const fileStamp = () => {
    const f = toYMD(dateRange.from);
    const t = toYMD(dateRange.to);
    if (f && t) return `${f}_to_${t}`;
    if (f) return `from_${f}`;
    if (t) return `till_${t}`;
    return toYMD(new Date());
  };

  const fetchAllForExport = async () => {
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(GetbaseUrl_Url("admin-buy-order-list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          all: true,
          ...getFilterPayload(),
        }),
      });
      const json = await res.json();
      if (json.text === "Success" || json.success) {
        return json.data?.orders || [];
      }
      return orders;
    } catch {
      return orders;
    }
  };

  const baseExportRow = (order, i) => [
    i + 1,
    order.order_number || "-",
    order.delivery_method || "-",
    order.user?.name || "-",
    formatPhoneNumber(order.user, "-"),
    order.items_count || 0,
    order.metal_type?.toUpperCase() || "-",
  ];

  const exportExcel = (list) => {
    const title = "Buy Orders Report";
    const aoa = [
      [title],
      [`Date Range: ${rangeLabel()}`],
      [`Generated on: ${fmtDate(new Date())}`],
      [],
      EXPORT_HEAD,
      ...list.map((o, i) => [
        ...baseExportRow(o, i),
        Number(o.grand_total) || 0,
        Number(o.tax) || 0,
        o.order_status || "-",
        o.shipping_status || "-",
        paymentStatusLabel(o.payment_status),
        o.created || "-",
      ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [6, 18, 16, 20, 16, 12, 10, 16, 14, 16, 18, 16, 16].map(
      (wch) => ({
        wch,
      }),
    );
    ws["!merges"] = [0, 1, 2].map((r) => ({
      s: { r, c: 0 },
      e: { r, c: EXPORT_HEAD.length - 1 },
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Buy Orders");
    XLSX.writeFile(wb, `Buy_Orders_${fileStamp()}.xlsx`);
  };

  const exportPdf = (list) => {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    doc.setFontSize(16);
    doc.text("Buy Orders Report", 14, 14);
    doc.setFontSize(10);
    doc.text(`Date Range: ${rangeLabel()}`, 14, 21);
    doc.text(`Generated on: ${fmtDate(new Date())}`, 14, 27);

    autoTable(doc, {
      startY: 32,
      head: [EXPORT_HEAD],
      body: list.map((o, i) => [
        ...baseExportRow(o, i),
        pdfMoney(o.grand_total),
        pdfMoney(o.tax),
        o.order_status || "-",
        o.shipping_status || "-",
        paymentStatusLabel(o.payment_status),
        o.created || "-",
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [22, 101, 52] },
      columnStyles: {
        7: { halign: "right" },
        8: { halign: "right" },
      },
    });

    const pages = doc.internal.getNumberOfPages();
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.text(`Page ${i} of ${pages}`, w - 14, h - 6, { align: "right" });
    }
    doc.save(`Buy_Orders_${fileStamp()}.pdf`);
  };

  const exportPrint = (list) => {
    const rows = list
      .map(
        (o, i) => `<tr>
          ${baseExportRow(o, i)
            .map((v) => `<td>${esc(v)}</td>`)
            .join("")}
          <td class="r">${esc(fmtAmt(o.grand_total))}</td>
          <td class="r">${esc(fmtAmt(o.tax))}</td>
          <td>${esc(o.order_status || "-")}</td>
          <td>${esc(o.shipping_status || "-")}</td>
          <td>${esc(paymentStatusLabel(o.payment_status))}</td>
          <td>${esc(o.created || "-")}</td>
        </tr>`,
      )
      .join("");

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Buy Orders Report</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#111}
        h2{margin:0 0 4px;color:#166534}
        p{margin:2px 0;font-size:12px;color:#444}
        table{width:100%;border-collapse:collapse;margin-top:14px;font-size:11px}
        th{background:#166534;color:#fff;text-align:left;padding:6px;border:1px solid #d1d5db}
        td{padding:6px;border:1px solid #d1d5db}
        .r{text-align:right}
        tr{page-break-inside:avoid}
        thead{display:table-header-group}
      </style></head><body>
      <h2>Buy Orders Report</h2>
      <p>Date Range: ${esc(rangeLabel())}</p>
      <p>Generated on: ${esc(fmtDate(new Date()))}</p>
      <table><thead><tr>${EXPORT_HEAD.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody></table>
      </body></html>`;

    const w = window.open("", "_blank");
    if (!w) {
      toast.error("Please allow pop-ups to print");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const handleExport = async (type) => {
    const allowed = { excel: showExcel, pdf: showPdf, print: showPrint }[type];
    if (!allowed) return toast.error("You don't have permission to export.");
    setExportDropdownOpen(false);
    setExporting(true);
    try {
      const list = await fetchAllForExport();
      if (!list.length) {
        toast.info("No data to export");
        return;
      }
      if (type === "excel") exportExcel(list);
      else if (type === "pdf") exportPdf(list);
      else if (type === "print") exportPrint(list);
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  const exportOptions = [
    ["pdf", "PDF", "text-red-500", showPdf],
    ["excel", "Excel", "text-emerald-600", showExcel],
    ["print", "Print", "text-blue-500", showPrint],
  ].filter((o) => o[3]);

  if (!showView) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400">
        You don't have permission to view this page.
      </div>
    );
  }

  // ── Show detail page if selected ──────────────────────────
  if (detailId) {
    return <OrderDetail orderId={detailId} onBack={() => setDetailId(null)} />;
  }

  const labelClass =
    "block mb-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap";

  return (
    <div className="min-h-screen text-slate-800 dark:text-slate-100">
      {/* Top Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Buy Orders
          </h2>
          <p className="text-sm text-gray-400 dark:text-slate-400 mt-0.5">
            View and manage product purchase orders
          </p>
        </div>
        <span className="text-xs font-semibold text-gray-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 px-3.5 py-2 rounded-xl shadow-sm">
          {totalCount} total orders
        </span>
      </div>

      {/* ========================================================================= */}
      {/* DIRECT INLINE TOOLBAR                                                     */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 gap-3 mb-5 lg:flex lg:flex-wrap lg:items-end">
        {/* 1. Search */}
        <div className="w-full min-w-0 lg:max-w-xs lg:flex-1">
          <label className={labelClass}>Search</label>
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search order number…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 border border-gray-200 dark:border-gray-700 rounded-xl pl-9 pr-3 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
            />
          </div>
        </div>

        {/* 2. Date Range */}
        <div className="w-full lg:w-[220px]">
          <label className={labelClass}>Date Range</label>
          <div className="w-full h-10 [&>div]:w-full [&_button]:w-full">
            <AdvancedDateRangePicker
              defaultFrom={dateRange?.from}
              defaultTo={dateRange?.to}
              onApply={({ from, to }) => setDateRange({ from, to })}
            />
          </div>
        </div>

        {/* 3. Customers MultiSelect */}
        <div className="w-full lg:w-[170px]">
          <MultiSelectDropdown
            label="Customers"
            placeholder="Choose customers"
            apiUrl="customer/dropdown-list"
            value={selectedCustomerIds}
            onChange={(ids) => setSelectedCustomerIds(ids)}
          />
        </div>

        {/* 4. Metal MultiSelect */}
        <div className="w-full lg:w-[140px]">
          <MultiSelectDropdown
            label="Metal"
            placeholder="Choose metals"
            options={[
              { label: "Gold", value: "gold" },
              { label: "Silver", value: "silver" },
            ]}
            value={selectedMetals}
            onChange={(metals) => setSelectedMetals(metals)}
          />
        </div>

        {/* 5. Shipping Status MultiSelect */}
        <div className="w-full lg:w-[190px]">
          <MultiSelectDropdown
            label="Shipping Status"
            placeholder="Choose shipping status"
            options={[
              { label: "Processing", value: "Processing" },
              { label: "Processed", value: "Processed" },
              { label: "Ready to Ship", value: "Ready to Ship" },
              { label: "Shipped", value: "Shipped" },
              { label: "Delivered", value: "Delivered" },
              { label: "Cancel Request", value: "Cancel Request" },
              { label: "Cancelled", value: "Cancelled" },
            ]}
            value={selectedShippingStatuses}
            onChange={(statuses) => setSelectedShippingStatuses(statuses)}
          />
        </div>

        {/* 6. Payment Status MultiSelect */}
        {/* <div className="w-[150px]">
          <MultiSelectDropdown
            label="Payment Status"
            placeholder="Choose payment status"
            options={[{ label: "Paid", value: "Paid" }]}
            value={selectedPaymentStatuses}
            onChange={(statuses) => setSelectedPaymentStatuses(statuses)}
          />
        </div> */}

        {/* 7. Action Buttons Grouped to Right */}
        <div className="flex w-full items-end gap-2 lg:ml-auto lg:w-auto">
          {/* Columns Selector Dropdown */}
          <div ref={columnRef} className="relative min-w-0 flex-1 lg:flex-none">
            <label className={labelClass}>Columns</label>
            <button
              type="button"
              onClick={() => setShowColumns((prev) => !prev)}
              className="h-10 w-full whitespace-nowrap px-2 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium transition lg:w-auto lg:px-4"
            >
              Columns
            </button>

            {showColumns && (
              <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-56 max-h-80 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 rounded-xl shadow-xl p-3 z-50">
                <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 px-1">
                  Toggle Columns
                </div>
                {columns.map((column) => (
                  <label
                    key={column.key}
                    className="flex items-center gap-2 py-1.5 px-1 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={!!visibleColumns?.[column.key]}
                      onChange={() => handleColumnToggle(column.key)}
                      className="rounded text-green-700 accent-green-700 cursor-pointer"
                    />
                    <span>{column.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Clear Filters Button */}
          <div className="min-w-0 flex-1 lg:flex-none">
            <label className={`${labelClass} invisible`}>Clear</label>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setDateRange({ from: null, to: null });
                setSelectedCustomerIds([]);
                setSelectedMetals([]);
                setSelectedShippingStatuses([]);
                setSelectedPaymentStatuses([]);
              }}
              className="h-10 w-full whitespace-nowrap px-2 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 text-sm font-medium transition lg:w-auto lg:px-4"
            >
              Clear
            </button>
          </div>

          {exportOptions.length > 0 && (
            <div className="relative min-w-0 flex-1 lg:flex-none" ref={exportRef}>
              <label className={`${labelClass} invisible`}>Export</label>
              <button
                disabled={exporting}
                onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
                className="flex h-10 w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-green-800 px-2 text-sm font-medium text-white transition hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 shadow-sm lg:w-auto lg:gap-2 lg:px-4"
              >
                <Download size={16} />
                {exporting ? "Exporting..." : "Export"}
                <ChevronDown size={14} />
              </button>

              {exportDropdownOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white shadow-xl py-2 z-50 dark:border-slate-700 dark:bg-[#1c1f2b]">
                  {exportOptions.map(([type, label, cls]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleExport(type)}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]"
                    >
                      {type === "pdf" ? (
                        <FileText size={16} className={cls} />
                      ) : type === "excel" ? (
                        <Sheet size={16} className={cls} />
                      ) : (
                        <Printer size={16} className={cls} />
                      )}
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {/* ========================================================================= */}

      {/* Main Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-[#1c1f2b]">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                  #
                </th>

                {visibleColumns.order && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Order
                  </th>
                )}
                {visibleColumns.customer && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Customer
                  </th>
                )}
                {visibleColumns.items && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Items
                  </th>
                )}
                {visibleColumns.metal && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Metal
                  </th>
                )}
                {visibleColumns.total && (
                  <th className="px-6 py-4 text-right text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Total
                  </th>
                )}
                {/* {visibleColumns.orderStatus && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Order Status
                  </th>
                )} */}
                {visibleColumns.shippingStatus && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Shipping Status
                  </th>
                )}
                {visibleColumns.paymentStatus && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Payment Status
                  </th>
                )}
                {visibleColumns.date && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Date
                  </th>
                )}

                <th className="px-6 py-4 text-center text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={visibleCount + 2}
                    className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={visibleCount + 2} className="py-14 text-center">
                    <div className="flex flex-col items-center gap-2 text-gray-400 dark:text-slate-500">
                      <Package
                        size={36}
                        className="text-gray-300 dark:text-slate-600"
                      />
                      <p className="text-sm">
                        No buy orders found matching your filters.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                orders.map((order, i) => (
                  <tr
                    key={order.order_id || i}
                    className="border-t border-slate-200 transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-[#1c1f2b]"
                  >
                    {/* # */}
                    <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                      {(page - 1) * limit + i + 1}
                    </td>

                    {/* Order */}
                    {visibleColumns.order && (
                      <td className="px-6 py-4 text-sm">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {order.order_number}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 capitalize">
                          {order.delivery_method || "—"}
                        </p>
                      </td>
                    )}

                    {/* Customer */}
                    {visibleColumns.customer && (
                      <td className="px-6 py-4 text-sm">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {order.user?.name || "—"}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                          {formatPhoneNumber(order.user)}
                        </p>
                      </td>
                    )}

                    {/* Items */}
                    {visibleColumns.items && (
                      <td className="px-6 py-4 text-sm">
                        <div className="flex -space-x-2">
                          {order.order_items?.slice(0, 3).map((item, idx) =>
                            item.productimg ? (
                              <img
                                key={idx}
                                src={item.productimg}
                                alt={item.product_name}
                                className="w-7 h-7 rounded-full border-2 border-white dark:border-[#151722] object-cover shadow-sm"
                                title={item.product_name}
                              />
                            ) : (
                              <div
                                key={idx}
                                className={`w-7 h-7 rounded-full border-2 border-white dark:border-[#151722] flex items-center justify-center ${
                                  item.is_redeem === "1"
                                    ? "bg-yellow-100"
                                    : "bg-amber-100"
                                }`}
                                title={item.product_name}
                              >
                                <Package
                                  size={11}
                                  className={
                                    item.is_redeem === "1"
                                      ? "text-yellow-600"
                                      : "text-amber-600"
                                  }
                                />
                              </div>
                            ),
                          )}
                          {order.order_items?.length > 3 && (
                            <div className="w-7 h-7 rounded-full border-2 border-white dark:border-[#151722] bg-gray-100 dark:bg-slate-700 flex items-center justify-center">
                              <span className="text-[10px] font-semibold text-gray-500 dark:text-slate-300">
                                +{order.order_items.length - 3}
                              </span>
                            </div>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                          {order.items_count} item(s)
                          {order.order_items?.some(
                            (it) => it.is_redeem === "1",
                          ) && (
                            <span className="ml-1 text-yellow-600 dark:text-yellow-400 font-medium">
                              · redeem
                            </span>
                          )}
                        </p>
                      </td>
                    )}

                    {/* Metal */}
                    {visibleColumns.metal && (
                      <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300 uppercase font-medium">
                        {order.metal_type || "—"}
                      </td>
                    )}

                    {/* Total */}
                    {visibleColumns.total && (
                      <td className="px-6 py-4 text-right text-sm">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {fmtAmt(order.grand_total)}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                          Tax: {fmtAmt(order.tax)}
                        </p>
                      </td>
                    )}

                    {/* Order Status */}
                    {/* {visibleColumns.orderStatus && (
                      <td className="px-6 py-4 text-sm">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${badge(
                            order.order_status,
                          )}`}
                        >
                          {order.order_status || "—"}
                        </span>
                      </td>
                    )} */}

                    {/* Shipping Status */}
                    {visibleColumns.shippingStatus && (
                      <td className="px-6 py-4 text-sm">
                        {canManageOrders ? (
                          <button
                            type="button"
                            onClick={() => openDeliveryDialog(order)}
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize transition hover:ring-2 hover:ring-green-500/30 ${badge(
                              order.shipping_status || "",
                            )}`}
                            title="Configure delivery status"
                          >
                            {order.shipping_status || "—"}
                          </button>
                        ) : (
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${badge(
                              order.shipping_status || "",
                            )}`}
                          >
                            {order.shipping_status || "—"}
                          </span>
                        )}
                      </td>
                    )}

                    {/* Payment Status */}
                    {visibleColumns.paymentStatus && (
                      <td className="px-6 py-4 text-sm">
                        {(() => {
                          const status = paymentStatusLabel(
                            order.payment_status,
                          );
                          return (
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${badge(
                                status,
                              )}`}
                            >
                              {status}
                            </span>
                          );
                        })()}
                      </td>
                    )}

                    {/* Date */}
                    {visibleColumns.date && (
                      <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                        {order.created}
                      </td>
                    )}

                    {/* Action */}
                    <td className="px-6 py-4 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setDetailId(order.order_id)}
                          className="inline-flex items-center gap-1 rounded-md p-1.5 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40 transition"
                          title="View Order Details"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleInvoiceDownload(order)}
                          disabled={downloadingInvoiceId !== null}
                          className="inline-flex items-center rounded-md p-1.5 text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40 transition"
                          title="Download invoice"
                        >
                          {downloadingInvoiceId === order.order_id ? (
                            <span className="text-xs">…</span>
                          ) : (
                            <FileDown size={16} />
                          )}
                        </button>
                        {canManageOrders && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order)}
                            disabled={
                              cancellingOrderId !== null ||
                              !orderAllowsCancellation(order)
                            }
                            className="inline-flex items-center rounded-md p-1.5 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-950/40 transition"
                            title="Cancel order"
                          >
                            <Ban size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </div>

      <Dialog
        open={Boolean(deliveryOrder)}
        onOpenChange={(open) => {
          if (!open && !updatingDelivery) setDeliveryOrder(null);
        }}
      >
        <DialogContent className="bg-white text-slate-900 dark:bg-[#1c1f2b] dark:text-slate-100 w-full max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Delivery Configuration</DialogTitle>
            <DialogDescription>
              {deliveryOrder
                ? `Update delivery for order ${deliveryOrder.order_number || deliveryOrder.order_id}.`
                : "Configure order delivery."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <label className="block text-sm font-medium">
              Delivery Method
              <select
                value={deliveryMethod}
                onChange={(event) => setDeliveryMethod(event.target.value)}
                disabled={updatingDelivery}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
              >
                <option value="Own Delivery">Own Delivery</option>
                <option value="Sequel Global">Sequel Global</option>
              </select>
            </label>

            {deliveryMethod === "Own Delivery" ? (
              <>
                <label className="block text-sm font-medium">
                  Shipping Status
                  <select
                    value={shippingStatus}
                    onChange={(e) => setShippingStatus(e.target.value)}
                    disabled={updatingDelivery}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
                  >
                    {[
                      "Processing",
                      "Processed",
                      "Ready to Ship",
                      "Shipped",
                      "Delivered",
                      "Cancel Request",
                      "Cancelled",
                    ].map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={handleDeliveryUpdate}
                  disabled={updatingDelivery}
                  className="h-10 rounded-lg bg-green-800 px-4 text-sm font-medium text-white hover:bg-green-900 disabled:opacity-60"
                >
                  {updatingDelivery ? "Updating..." : "Update"}
                </button>
              </>
            ) : (
              <div className="space-y-4">
                {!deliveryOrder?.tracking_id ? (
                  <>
                    <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-700 dark:bg-blue-950/30 dark:text-blue-300">
                      Enter the shipment details below. You can optionally
                      select a packing item to prefill the box details.
                    </div>

                    <label className="block text-sm font-medium">
                      Pickup Store Code
                      <input
                        value={fromStoreCode}
                        onChange={(e) => setFromStoreCode(e.target.value)}
                        placeholder="Enter registered store code"
                        disabled={sequelLoading}
                        className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-sm font-medium">
                        Number of Packages
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={packageCount}
                          onChange={(e) => setPackageCount(e.target.value)}
                          placeholder="Enter number of packages"
                          disabled={sequelLoading}
                          className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
                        />
                      </label>

                      <label className="block text-sm font-medium">
                        Gross Weight (grams)
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={grossWeight}
                          onChange={(e) => setGrossWeight(e.target.value)}
                          placeholder="Enter total gross weight"
                          disabled={sequelLoading}
                          className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
                        />
                      </label>
                    </div>

                    {/* Packing Group */}
                    {!isMulti ? (
                      <label className="block text-sm font-medium">
                        Packing Group
                        <select
                          value={selectedPackingGroups[0] || ""}
                          disabled={packingGroupsLoading || sequelLoading}
                          onChange={(e) =>
                            handleGroupChange(e.target.value ? [e.target.value] : [])
                          }
                          className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
                        >
                          <option value="">
                            {packingGroupsLoading ? "Loading packing groups..." : "Select Packing Group"}
                          </option>
                          {packingGroups.map((g) => (
                            <option key={g._id} value={g._id}>{g.name}</option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div className="text-sm font-medium">
                        Packing Groups (select multiple)
                        <div className="mt-1.5 max-h-32 overflow-y-auto rounded-lg border border-slate-300 p-2 dark:border-slate-600">
                          {packingGroups.map((g) => (
                            <label
                              key={g._id}
                              className="flex cursor-pointer items-center gap-2 rounded px-1 py-1.5 text-sm font-normal hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <input
                                type="checkbox"
                                checked={selectedPackingGroups.includes(g._id)}
                                disabled={sequelLoading}
                                onChange={() => toggleGroup(g._id)}
                                className="h-4 w-4 accent-green-700"
                              />
                              {g.name}
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Packing Item */}
                    {!isMulti ? (
                      <label className="block text-sm font-medium">
                        Packing Item
                        <select
                          value={selectedPackingItems[0] || ""}
                          disabled={!selectedPackingGroups.length || packingItemsLoading || sequelLoading}
                          onChange={(e) =>
                            setSelectedPackingItems(e.target.value ? [e.target.value] : [])
                          }
                          className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
                        >
                          <option value="">
                            {packingItemsLoading ? "Loading packing items..." : "Select Packing Item"}
                          </option>
                          {packingItems.map((item) => (
                            <option key={item._id} value={item._id} disabled={!item.boxes?.length}>
                              {item.name} ({item.type}) - {item.quantity}
                              {!item.boxes?.length ? " - No box details" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div className="text-sm font-medium">
                        Packing Items (select multiple)
                        <div className="mt-1.5 max-h-40 overflow-y-auto rounded-lg border border-slate-300 p-2 dark:border-slate-600">
                          {!selectedPackingGroups.length ? (
                            <p className="p-1 text-xs text-slate-500">Select a packing group first.</p>
                          ) : packingItemsLoading ? (
                            <p className="p-1 text-xs text-slate-500">Loading packing items...</p>
                          ) : packingItems.length === 0 ? (
                            <p className="p-1 text-xs text-slate-500">No packing items found.</p>
                          ) : (
                            packingItems.map((item) => (
                              <label
                                key={item._id}
                                className={`flex items-center gap-2 rounded px-1 py-1.5 text-sm font-normal ${
                                  item.boxes?.length
                                    ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                                    : "cursor-not-allowed opacity-50"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedPackingItems.includes(item._id)}
                                  disabled={!item.boxes?.length || sequelLoading}
                                  onChange={() => toggleItem(item._id)}
                                  className="h-4 w-4 accent-green-700"
                                />
                                <span>
                                  {item.name} ({item.type}) - {item.quantity}
                                  {!item.boxes?.length ? " - No box details" : ""}
                                </span>
                              </label>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {/* Selected Box Details */}
                    {selectedItems && (
                      <div className="rounded-lg border border-slate-200 p-3 space-y-3 dark:border-slate-700">
                        <div>
                          <p className="text-sm font-semibold">
                            Selected Packing Details
                          </p>
                          <p className="text-xs text-slate-500">
                            {selectedItems
                              .map((i) => `${i.name} (${i.type})`)
                              .join(", ")}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <p className="text-xs text-slate-500">
                              Number of Packages
                            </p>
                            <p className="text-sm font-semibold">
                              {selectedPackageCount}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Total Gross Weight
                            </p>
                            <p className="text-sm font-semibold">
                              {selectedGrossWeight} grams
                            </p>
                          </div>
                        </div>

                        {selectedBoxes.map((box, index) => (
                          <div
                            key={`${box.box_number}-${index}`}
                            className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800"
                          >
                            <p className="font-semibold">Box {index + 1}</p>

                            <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                              <p>Box Number: {box.box_number}</p>
                              <p>Lock Number: {box.lock_number}</p>
                              <p>Length: {box.length} cm</p>
                              <p>Breadth: {box.breadth} cm</p>
                              <p>Height: {box.height} cm</p>
                              <p>Weight: {box.gross_weight} grams</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleCreateSequelShipment}
                      disabled={
                        sequelLoading || !canManageOrders || !selectedItems
                      }
                      className="h-10 w-full rounded-lg bg-green-800 px-4 text-sm font-medium text-white hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600"
                    >
                      {sequelLoading
                        ? "Creating Shipment..."
                        : "Create Shipment"}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="rounded-lg border border-green-200 bg-green-50 p-3 dark:border-green-900 dark:bg-green-950/30">
                      <p className="text-xs text-green-700 dark:text-green-400">
                        Shipment Docket Number
                      </p>

                      <p className="font-semibold text-green-800 dark:text-green-300">
                        {deliveryOrder.tracking_id}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleTrackSequelShipment}
                      disabled={trackingLoading || !canManageOrders}
                      className="h-10 w-full rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {trackingLoading
                        ? "Fetching Tracking..."
                        : "Track Shipment"}
                    </button>

                    {trackingData && (
                      <div className="rounded-lg border border-slate-200 p-3 space-y-3 dark:border-slate-700">
                        <div>
                          <p className="text-xs text-slate-500">
                            Current Status
                          </p>
                          <p className="font-semibold">
                            {trackingData.shipment_status_label ||
                              trackingData.shipment_status ||
                              "Not fetched yet"}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            Estimated Delivery
                          </p>
                          <p className="text-sm">
                            {trackingData.estimated_delivery || "—"}
                          </p>
                        </div>

                        {trackingData.tracking?.length > 0 && (
                          <div className="space-y-3">
                            <p className="text-sm font-semibold">
                              Tracking History
                            </p>

                            {trackingData.tracking.map((item, index) => (
                              <div
                                key={index}
                                className="border-l-2 border-green-600 pl-3"
                              >
                                <p className="text-sm font-medium">
                                  {item.description || "Shipment Update"}
                                </p>

                                <p className="text-xs text-slate-500">
                                  {item.location || "—"}
                                </p>

                                <p className="text-xs text-slate-400">
                                  {item.date_time || "—"}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {!isShipmentCancelled(trackingData) &&
                      !isShipmentDelivered(trackingData) && (
                        <>
                          <label className="block text-sm font-medium">
                            Cancellation Reason
                            <textarea
                              value={cancelReason}
                              onChange={(e) => setCancelReason(e.target.value)}
                              rows={3}
                              placeholder="Enter reason for cancellation"
                              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm dark:border-slate-600 dark:bg-slate-800"
                            />
                          </label>

                          <button
                            type="button"
                            onClick={handleCancelSequelShipment}
                            disabled={cancelShipmentLoading || !canManageOrders}
                            className="h-10 w-full rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
                          >
                            {cancelShipmentLoading
                              ? "Cancelling..."
                              : "Cancel Shipment"}
                          </button>
                        </>
                      )}

                    {isShipmentCancelled(trackingData) && (
                      <div className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700 dark:bg-red-950/30 dark:text-red-300">
                        This shipment has been cancelled.
                      </div>
                    )}

                    {isShipmentDelivered(trackingData) && (
                      <div className="rounded-lg bg-green-50 p-3 text-sm font-medium text-green-700 dark:bg-green-950/30 dark:text-green-300">
                        This shipment has been delivered.
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
