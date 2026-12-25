import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Trash2, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import CouponCodeModal from "./CouponCodeModal";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

// ============================================================
// HELPERS
// ============================================================

const COUPON_TYPE_LABELS = {
  chit_scheme:          "Chit Scheme",
  free_shipping:        "Free Shipping",
  coupon_for_category:  "Coupon for Category",
  coupon_for_product:   "Coupon for Product",
};

const TYPES_WITH_MAX       = ["coupon_for_category", "coupon_for_product"];
const TYPES_WITH_CUSTOMERS = ["coupon_for_category", "coupon_for_product"];

const getCouponTypeLabel   = (t) => COUPON_TYPE_LABELS[t] || t || "-";
const getDiscountTypeLabel = (t) => (Number(t) === 0 ? "Flat" : "Percentage");

const formatDuration = (value, type) => {
  if (!value) return "-";
  return `${value} ${type === "years" ? (value === 1 ? "Year" : "Years") : (value === 1 ? "Month" : "Months")}`;
};

const truncate = (str, n = 50) =>
  !str ? "-" : str.length <= n ? str : str.substring(0, n) + "…";

// ============================================================
// STATUS TOGGLE COMPONENT
// ============================================================

function StatusToggle({ couponId, currentStatus, onToggled }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  // local optimistic state: 0 = Active, 1 = Inactive
  const [status, setStatus] = useState(Number(currentStatus));

  // keep in sync if parent re-fetches
  useEffect(() => {
    setStatus(Number(currentStatus));
  }, [currentStatus]);

  const handleToggle = async () => {
    const newStatus = status === 0 ? 1 : 0;
    const label     = newStatus === 0 ? "activate" : "deactivate";

    const confirmed = await confirmToggle({
      title:       `${label.charAt(0).toUpperCase() + label.slice(1)} Coupon?`,
      text:        `This coupon will be ${newStatus === 0 ? "activated" : "deactivated"}.`,
      confirmText: label.charAt(0).toUpperCase() + label.slice(1),
    });
    if (!confirmed) return;

  const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    // Optimistic update
    setStatus(newStatus);
    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("coupon-code/toggle-status"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ id: couponId, status: newStatus }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Failed to update status.");

      if (result.success) {
        toast.success(result.message || `Coupon ${newStatus === 0 ? "activated" : "deactivated"} successfully.`);
        onToggled?.();
      } else {
        // Revert on failure
        setStatus(status);
        toast.error(result.message || "Failed to update status.");
      }
    } catch (err) {
      // Revert on error
      setStatus(status);
      toast.error(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const isActive = status === 0;

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={loading}
      title={isActive ? "Click to deactivate" : "Click to activate"}
      className={`group relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent
        transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-offset-1
        disabled:cursor-not-allowed disabled:opacity-60
        ${isActive
          ? "bg-green-500 focus:ring-green-400"
          : "bg-gray-300 focus:ring-gray-400"
        }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md
          transition-transform duration-200 ease-in-out
          ${isActive ? "translate-x-5" : "translate-x-0.5"}
          ${loading ? "opacity-60" : ""}`}
      />
      {/* Spinner overlay while loading */}
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
        </span>
      )}
    </button>
  );
}

// ============================================================
// COMPONENT
// ============================================================

export default function CouponCode() {
  const navigate = useNavigate();

  // ── Table state ──────────────────────────────────────────
  const [couponCodes, setCouponCodes] = useState([]);
  const [page,        setPage]        = useState(1);
  const [limit,       setLimit]       = useState(10);
  const [totalPages,  setTotalPages]  = useState(1);
  const [totalCount,  setTotalCount]  = useState(0);
  const [loading,     setLoading]     = useState(false);
  const [search,      setSearch]      = useState("");
  const [sortField,   setSortField]   = useState("");
  const [sortOrder,   setSortOrder]   = useState("");
  const [typeFilter,  setTypeFilter]  = useState("");

  // ── Modal state ───────────────────────────────────────────
  const [showModal,      setShowModal]      = useState(false);
  const [isEdit,         setIsEdit]         = useState(false);
  const [selectedCoupon, setSelectedCoupon] = useState(null);

  // ── Visible columns ───────────────────────────────────────
  const [visibleColumns, setVisibleColumns] = useState({
    couponLabel:    true,
    couponType:     true,
    maxNoOfCoupons: true,
    duration:       true,
    discountType:   true,
    priceValue:     true,
    customerScope:  true,
    assignedUsers:  true,
    description:    true,
    status:         true,
    createdAt:      true,
  });

  const columns = [
    { key: "couponLabel",    label: "Coupon Label"   },
    { key: "couponType",     label: "Coupon Type"    },
    { key: "maxNoOfCoupons", label: "Max Coupons"    },
    { key: "duration",       label: "Duration"       },
    { key: "discountType",   label: "Discount Type"  },
    { key: "priceValue",     label: "Price Value"    },
    { key: "customerScope",  label: "Customer Scope" },
    { key: "assignedUsers",  label: "Assigned Users" },
    { key: "description",    label: "Description"    },
    { key: "status",         label: "Status"         },
    { key: "createdAt",      label: "Created Date"   },
  ];

  // ── Sort ──────────────────────────────────────────────────
  const handleSort = (field) => {
    if (sortField !== field) { setSortField(field); setSortOrder("asc"); return; }
    if (sortOrder === "asc") { setSortOrder("desc"); return; }
    setSortField(""); setSortOrder("");
  };

  const SortIcon = ({ field }) =>
    sortField === field
      ? <span>{sortOrder === "asc" ? "▲" : "▼"}</span>
      : <span className="text-gray-400 dark:text-slate-500">⇅</span>;

  // ── Fetch ─────────────────────────────────────────────────
  const fetchCouponCodes = async () => {
  const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear(); navigate("/login"); return;
    }

    setLoading(true);
    try {
      const response = await fetch(GetbaseUrl_Url("coupon-code/list"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ page, limit, search, couponType: typeFilter, sortField, sortOrder }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Failed to fetch coupon codes.");

      if (result.success) {
        setCouponCodes(result.data || []);
        setTotalPages(result.pagination?.totalPages || 1);
        setTotalCount(result.pagination?.totalCount || 0);
      } else {
        toast.error(result.message || "Failed to fetch coupon codes.");
      }
    } catch (error) {
      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // ── Delete ────────────────────────────────────────────────
  const handleDelete = async (id) => {
    const confirmed = await confirmToggle({
      title:       "Delete Coupon?",
      text:        "This action cannot be undone.",
      confirmText: "Delete",
    });
    if (!confirmed) return;

 const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear(); navigate("/login"); return;
    }

    try {
      const response = await fetch(GetbaseUrl_Url("coupon-code/delete"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ id }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Failed to delete coupon.");

      if (result.success) {
        toast.success(result.message || "Coupon deleted successfully.");
        if (couponCodes.length === 1 && page > 1) setPage((p) => p - 1);
        else fetchCouponCodes();
      } else {
        toast.error(result.message || "Failed to delete coupon.");
      }
    } catch (error) {
      toast.error(error.message || "Something went wrong.");
    }
  };

  // ── Effects ───────────────────────────────────────────────
  useEffect(() => { fetchCouponCodes(); }, [page, limit, search, typeFilter, sortField, sortOrder]);

  // ── Render ────────────────────────────────────────────────
  return (
    <>

      {/* Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800">Coupon Codes</h2>

        <button
          type="button"
          className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900"
          onClick={() => { setIsEdit(false); setSelectedCoupon(null); setShowModal(true); }}
        >
          <Plus size={18} />
          Add Coupon
        </button>
      </div>

      {/* Type filter tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {[{ value: "", label: "All" }, ...Object.entries(COUPON_TYPE_LABELS).map(([value, label]) => ({ value, label }))].map(({ value, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => { setTypeFilter(value); setPage(1); }}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              typeFilter === value
                ? "bg-green-800 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <TableToolbar
        search={search}
        setSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Search coupon label or type…"
        filters={[]}
        onFilterChange={() => {}}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => { setSearch(""); setTypeFilter(""); setSortField(""); setSortOrder(""); setPage(1); }}
      />

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">

            <thead className="bg-gray-50 text-gray-600 dark:bg-slate-800 dark:text-slate-200">
              <tr>
                <th className="px-5 py-4 text-left">SNo</th>

                {visibleColumns.couponLabel && (
                  <th onClick={() => handleSort("couponLabel")} className="cursor-pointer select-none px-5 py-4 text-left">
                    <div className="flex items-center gap-1">Coupon Label <SortIcon field="couponLabel" /></div>
                  </th>
                )}

                {visibleColumns.couponType && (
                  <th className="px-5 py-4 text-left">Coupon Type</th>
                )}

                {visibleColumns.maxNoOfCoupons && (
                  <th onClick={() => handleSort("maxNoOfCoupons")} className="cursor-pointer select-none px-5 py-4 text-left">
                    <div className="flex items-center gap-1">Max Coupons <SortIcon field="maxNoOfCoupons" /></div>
                  </th>
                )}

                {visibleColumns.duration && (
                  <th onClick={() => handleSort("durationValue")} className="cursor-pointer select-none px-5 py-4 text-left">
                    <div className="flex items-center gap-1">Duration <SortIcon field="durationValue" /></div>
                  </th>
                )}

                {visibleColumns.discountType && (
                  <th className="px-5 py-4 text-left">Discount Type</th>
                )}

                {visibleColumns.priceValue && (
                  <th onClick={() => handleSort("priceValue")} className="cursor-pointer select-none px-5 py-4 text-left">
                    <div className="flex items-center gap-1">Price Value <SortIcon field="priceValue" /></div>
                  </th>
                )}

                {visibleColumns.customerScope && (
                  <th className="px-5 py-4 text-left">Customer Scope</th>
                )}

                {visibleColumns.assignedUsers && (
                  <th className="px-5 py-4 text-left">Assigned Users</th>
                )}

                {visibleColumns.description && (
                  <th className="px-5 py-4 text-left">Description</th>
                )}

                {/* ✅ Status column header updated to indicate it's interactive */}
                {visibleColumns.status && (
                  <th onClick={() => handleSort("status")} className="cursor-pointer select-none px-5 py-4 text-left">
                    <div className="flex items-center gap-1">Status <SortIcon field="status" /></div>
                  </th>
                )}

                {visibleColumns.createdAt && (
                  <th onClick={() => handleSort("createdAt")} className="cursor-pointer select-none px-5 py-4 text-left">
                    <div className="flex items-center gap-1">Created <SortIcon field="createdAt" /></div>
                  </th>
                )}

                <th className="px-5 py-4 text-left">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr><td colSpan={14} className="py-10 text-center text-gray-400 dark:text-slate-500">Loading…</td></tr>
              ) : couponCodes.length === 0 ? (
                <tr><td colSpan={14} className="py-10 text-center text-gray-500 dark:text-slate-400">No coupons found</td></tr>
              ) : (
                couponCodes.map((coupon, index) => {
                  const isCustomerType = TYPES_WITH_CUSTOMERS.includes(coupon.couponType);
                  const hasMaxCoupons  = TYPES_WITH_MAX.includes(coupon.couponType);

                  return (
                    <tr key={coupon.id} className="border-t border-gray-100 hover:bg-gray-50/50 dark:border-slate-700 dark:hover:bg-slate-800/50">

                      {/* SNo */}
                      <td className="px-5 py-4 text-gray-500">{(page - 1) * limit + index + 1}</td>

                      {/* Label */}
                      {visibleColumns.couponLabel && (
                        <td className="px-5 py-4">
                          <span className="rounded-lg bg-green-50 px-3 py-1.5 font-semibold text-green-700 dark:bg-green-900/50 dark:text-green-200">
                            {coupon.couponLabel}
                          </span>
                        </td>
                      )}

                      {/* Type */}
                      {visibleColumns.couponType && (
                        <td className="px-5 py-4">
                          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:bg-blue-900/50 dark:text-blue-200">
                            {getCouponTypeLabel(coupon.couponType)}
                          </span>
                        </td>
                      )}

                      {/* Max Coupons */}
                      {visibleColumns.maxNoOfCoupons && (
                        <td className="px-5 py-4 text-gray-700 dark:text-slate-300">
                          {hasMaxCoupons ? (coupon.maxNoOfCoupons ?? "-") : <span className="text-gray-300">—</span>}
                        </td>
                      )}

                      {/* Duration */}
                      {visibleColumns.duration && (
                        <td className="px-5 py-4 text-gray-700 dark:text-slate-300">
                          {formatDuration(coupon.durationValue, coupon.durationType)}
                        </td>
                      )}

                      {/* Discount Type */}
                      {visibleColumns.discountType && (
                        <td className="px-5 py-4 text-gray-700 dark:text-slate-300">
                          {getDiscountTypeLabel(coupon.discountType)}
                        </td>
                      )}

                      {/* Price Value */}
                      {visibleColumns.priceValue && (
                        <td className="px-5 py-4 font-medium text-gray-800 dark:text-slate-100">
                          {Number(coupon.discountType) === 1
                            ? `${coupon.priceValue}%`
                            : `₹${coupon.priceValue}`}
                        </td>
                      )}

                      {/* Customer Scope */}
                      {visibleColumns.customerScope && (
                        <td className="px-5 py-4">
                          {isCustomerType ? (
                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                              coupon.customerScope === "all"
                                ? "bg-purple-50 text-purple-700 dark:bg-purple-900/50 dark:text-purple-200"
                                : "bg-orange-50 text-orange-700 dark:bg-orange-900/50 dark:text-orange-200"
                            }`}>
                              {coupon.customerScope === "all" ? "All Customers" : "Particular"}
                            </span>
                          ) : <span className="text-gray-300">—</span>}
                        </td>
                      )}

                      {/* Assigned Users */}
                      {visibleColumns.assignedUsers && (
                        <td className="px-5 py-4">
                          {isCustomerType && coupon.customerScope === "particular" && coupon.couponUsers?.length > 0 ? (
                            <div className="flex flex-col gap-1 max-w-[200px]">
                              {coupon.couponUsers.slice(0, 2).map(({ user }) => (
                                <div key={user.id} className="flex items-center gap-1.5 text-xs text-gray-700 dark:text-slate-300">
                                  <Users size={11} className="shrink-0 text-gray-400" />
                                  <span className="truncate">{user.fullName || "—"}</span>
                                  <span className="shrink-0 text-gray-400">#{user.customerId}</span>
                                </div>
                              ))}
                              {coupon.couponUsers.length > 2 && (
                                <span className="text-xs text-gray-400">+{coupon.couponUsers.length - 2} more</span>
                              )}
                            </div>
                          ) : <span className="text-gray-300">—</span>}
                        </td>
                      )}

                      {/* Description */}
                      {visibleColumns.description && (
                        <td className="px-5 py-4 text-gray-600 dark:text-slate-400" title={coupon.description || ""}>
                          <div className="max-w-[160px] truncate">{truncate(coupon.description)}</div>
                        </td>
                      )}

                      {/* ✅ Status — now a live toggle switch + label */}
                      {visibleColumns.status && (
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <StatusToggle
                              couponId={coupon.id}
                              currentStatus={coupon.status}
                              onToggled={fetchCouponCodes}
                            />
                            <span className={`text-xs font-medium ${
                              Number(coupon.status) === 0 ? "text-green-600" : "text-gray-400"
                            }`}>
                              {Number(coupon.status) === 0 ? "Active" : "Inactive"}
                            </span>
                          </div>
                        </td>
                      )}

                      {/* Created */}
                      {visibleColumns.createdAt && (
                        <td className="px-5 py-4 text-gray-500 dark:text-slate-400">
                          {formatSystemDate(coupon.createdAt, "-")}
                        </td>
                      )}

                      {/* Actions */}
                      <td className="px-5 py-4">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => { setIsEdit(true); setSelectedCoupon(coupon); setShowModal(true); }}
                            className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:hover:bg-blue-950/40"
                            title="Edit"
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(coupon.id)}
                            className="rounded-lg p-2 text-red-500 transition hover:bg-red-50 dark:hover:bg-red-950/40"
                            title="Delete"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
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

      {/* Modal */}
      <CouponCodeModal
        open={showModal}
        onClose={() => { setShowModal(false); setIsEdit(false); setSelectedCoupon(null); }}
        isEdit={isEdit}
        data={selectedCoupon}
        onSuccess={fetchCouponCodes}
      />

    </>
  );
}