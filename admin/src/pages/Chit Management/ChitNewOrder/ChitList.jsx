import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { confirmToggle } from "../../../components/ui/ConfirmToggle";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import { getDeviceDiagnosticsInfo } from "../../../utils/deviceInfo";

function PendingApprovalsTable({ orders, loading, approvingId, onApprove }) {
  if (loading) return <div className="py-10 text-center">Loading...</div>;
  if (!orders.length) return (
    <div className="py-10 text-center text-gray-500">No pending approvals</div>
  );
  return (
    <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
      <table className="w-full">
        <thead className="bg-gray-50">
          <tr>
            {["Customer", "Scheme", "Passbook No.", "Instalment", "Submitted", "Action"].map((h) => (
              <th key={h} className="px-6 py-4 text-left text-sm font-medium text-gray-500">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const pm = typeof order.paymentMode === "string"
              ? JSON.parse(order.paymentMode) : order.paymentMode || {};
            const amount = pm.instalmentAmount ?? order.instalmentAmount ?? "-";
            return (
              <tr key={order.id} className="border-t hover:bg-gray-50">
                <td className="px-6 py-4">
                  <div className="font-medium">{order.user?.fullName || "-"}</div>
                  <div className="text-xs text-gray-500">{formatPhoneNumber(order.user)} · {order.user?.customerId}</div>
                </td>
                <td className="px-6 py-4">{order.plan?.planName || "-"}</td>
                <td className="px-6 py-4">{order.passbookNumber || "-"}</td>
                <td className="px-6 py-4 font-semibold">
                  ₹{Number(amount).toLocaleString("en-IN")}
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">
                  {formatSystemDate(order.createdAt, "-")}
                </td>
                <td className="px-6 py-4">
                  <button
                    type="button"
                    onClick={() => onApprove(order.id)}
                    disabled={approvingId === order.id}
                    className="flex items-center gap-1 rounded-lg bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-100 disabled:opacity-50"
                  >
                    {approvingId === order.id ? "Approving…" : "✓ Approve"}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function ChitList() {
  const navigate = useNavigate();

  const [chitOrders, setChitOrders] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all"); // "all" | "pending"
  const [pendingOrders, setPendingOrders] = useState([]);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [approvingId, setApprovingId] = useState(null);
  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");


  const [visibleColumns, setVisibleColumns] = useState({
    customer: true,
    date: true,
     passbook:      true, 
    scheme: true,
    weight: true,
    todayRate: true,
    paymentMethod: true,
    paidAmount: true,
    totalPayable: true,
  });

  // ============================================================
  // TABLE COLUMNS
  // ============================================================

  const columns = [
    {
      key: "customer",
      label: "Customer",
    },
    {
      key: "date",
      label: "Date",
    },
    {
      key: "scheme",
      label: "Scheme",
    },
    {
      key: "weight",
      label: "Weight",
    },
    {
      key: "todayRate",
      label: "Today's Rate",
    },
    { key: "passbook", label: "Passbook No." },
    {
      key: "paymentMethod",
      label: "Payment Method",
    },
    {
      key: "paidAmount",
      label: "Paid Amount",
    },
    {
      key: "totalPayable",
      label: "Total Payable",
    },
  ];

  // ============================================================
  // SORT
  // ============================================================

  const handleSort = (field) => {
    if (sortField !== field) {
      setSortField(field);
      setSortOrder("asc");
      return;
    }

    if (sortOrder === "asc") {
      setSortOrder("desc");
      return;
    }

    setSortField("");
    setSortOrder("");
  };

  // ============================================================
  // SORT ICON
  // ============================================================

  const SortIcon = ({ field }) => {
    if (sortField !== field) {
      return (
        <span className="text-gray-400">
          ⇅
        </span>
      );
    }

    return sortOrder === "asc" ? (
      <span>▲</span>
    ) : (
      <span>▼</span>
    );
  };

  // ============================================================
  // FETCH CHIT ORDERS
  // ============================================================
const fetchPendingOrders = async () => {
  const token = localStorage.getItem("token");
  if (!token) return;
  setPendingLoading(true);
  try {
    const res = await fetch(GetbaseUrl_Url("app-chit-pending-manual-orders?page=1&limit=50"), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const result = await res.json();
    if (res.status === 401) { localStorage.clear(); navigate("/login"); return; }
    if (result.text === "Success") {
      setPendingOrders(result.data.orders);
      setPendingTotal(result.data.pagination.total);
    }
  } catch (err) {
    toast.error("Failed to load pending orders.");
  } finally {
    setPendingLoading(false);
  }
};

useEffect(() => {
  if (activeTab === "pending") fetchPendingOrders();
}, [activeTab]);

const handleApprove = async (chitOrderId) => {
  const token = localStorage.getItem("token");
  if (!token) return;
  setApprovingId(chitOrderId);
  try {
    const res = await fetch(GetbaseUrl_Url("app-chit-approve-manual-payment"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ chit_order_id: chitOrderId }),
    });
    const result = await res.json();
    if (result.text === "Success") {
      toast.success("Payment approved successfully.");
      fetchPendingOrders(); // refresh pending list
    } else {
      toast.error(result.message || "Approval failed.");
    }
  } catch (err) {
    toast.error("Something went wrong.");
  } finally {
    setApprovingId(null);
  }
};
  const fetchChitOrders = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        GetbaseUrl_Url("chit-scheme/list"),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            page,
            limit,
            search,

            fromDate: dateRange.from
              ? dateRange.from.toISOString()
              : null,

            toDate: dateRange.to
              ? dateRange.to.toISOString()
              : null,

            sortField,
            sortOrder,
          }),
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();

        toast.error(
          "Your session has expired. Please log in again."
        );

        navigate("/login");

        return;
      }

      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch chit orders."
        );
      }

      if (!result.success) {
        toast.error(
          result.message ||
          "Failed to fetch chit orders."
        );

        return;
      }

      setChitOrders(
        Array.isArray(result.data)
          ? result.data
          : []
      );

      setTotalPages(
        Number(result.pagination?.totalPages) || 1
      );

      setTotalCount(
        Number(result.pagination?.totalCount) || 0
      );
    } catch (error) {
      console.error(
        "Fetch Chit Orders Error:",
        error
      );

      toast.error(
        error.message ||
        "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  console.log("Chit list: ", chitOrders);

  // ============================================================
  // VIEW CHIT ORDER
  // ============================================================

  const handleView = (chitOrder) => {
    if (!chitOrder?.id) {
      toast.error(
        "Invalid chit order."
      );

      return;
    }

    navigate(
      `/chit-list/view/${chitOrder.id}`
    );
  };

  // ========================================
  // EDIT CHIT ORDER
  // ========================================

  const handleEdit = (chitOrder) => {
    if (!chitOrder?.id) {
      toast.error("Invalid chit order.");
      return;
    }

    navigate(`/chit-new-order/${chitOrder.id}`);
  };

  // ============================================================
  // CREATE CHIT ORDER
  // ============================================================

  const handleCreateChitOrder = () => {
    navigate("/chit-new-order");
  };

  const handleDelete = async (id, userId) => {
    if (!id) {
      toast.error("Invalid chit order ID");
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Gift Card?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) {
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    const payload = {
      userId,
      device_diagnostics_info: getDeviceDiagnosticsInfo()
    }

    try {
      setDeleteId(id);

      const response = await fetch(
        GetbaseUrl_Url(`chit-scheme/delete/${id}`),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json();

      // ---------------------------------------------
      // SESSION EXPIRED
      // ---------------------------------------------

      if (response.status === 401) {
        localStorage.clear();

        toast.error(
          "Your session has expired. Please log in again."
        );

        navigate("/login");

        return;
      }

      // ---------------------------------------------
      // API ERROR
      // ---------------------------------------------

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
          "Failed to delete chit order"
        );
      }

      // ---------------------------------------------
      // SUCCESS
      // ---------------------------------------------

      toast.success(
        result.message ||
        "Chit order deleted successfully"
      );

      // Refresh list
      fetchChitOrders();

    } catch (error) {
      console.error(
        "Delete chit order error:",
        error
      );

      toast.error(
        error.message ||
        "Failed to delete chit order"
      );
    } finally {
      setDeleteId(null);
    }
  };

  // ============================================================
  // LOAD TABLE
  // ============================================================

  useEffect(() => {
    fetchChitOrders();
  }, [
    page,
    limit,
    search,
    dateRange.from,
    dateRange.to,
    sortField,
    sortOrder,
  ]);

  // ============================================================
  // FORMAT DATE
  // ============================================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ============================================================
  // FORMAT TIME
  // ============================================================

  const formatTime = (time) => {
    if (!time) {
      return "-";
    }

    const parsedTime = new Date(time);

    if (Number.isNaN(parsedTime.getTime())) {
      return "-";
    }

    return parsedTime.toLocaleTimeString(
      "en-IN",
      {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }
    );
  };

  // ============================================================
  // FORMAT MONEY
  // ============================================================

  const formatMoney = (amount) => {
    if (
      amount === null ||
      amount === undefined ||
      amount === ""
    ) {
      return "₹0";
    }

    const number = Number(amount);

    if (Number.isNaN(number)) {
      return "₹0";
    }

    return `₹${number.toLocaleString(
      "en-IN",
      {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }
    )}`;
  };

  // ============================================================
  // FORMAT WEIGHT
  // ============================================================

  const formatWeight = (weight) => {
    if (
      weight === null ||
      weight === undefined ||
      weight === ""
    ) {
      return "-";
    }

    const number = Number(weight);

    if (Number.isNaN(number)) {
      return "-";
    }

    return `${number.toFixed(3)} g`;
  };

  // ============================================================
  // PAYMENT METHOD
  // ============================================================

  const getPaymentMethodLabel = (chit) => {
    if (chit?.payment_method_label) {
      return chit.payment_method_label;
    }

    if (chit?.payment_method === "1") {
      return "Automatic";
    }

    if (chit?.payment_method === "0") {
      return "Manual";
    }

    return "-";
  };

  const isAutomaticPayment = (chit) => {
    return (
      chit?.payment_method === "1" ||
      chit?.payment_method_label === "Automatic"
    );
  }

  // ============================================================
  // CLEAR FILTERS
  // ============================================================

  const handleClear = () => {
    setSearch("");

    setDateRange({
      from: null,
      to: null,
    });

    setSortField("");
    setSortOrder("");

    setPage(1);
  };

  // ============================================================
  // VISIBLE COLUMN COUNT
  // ============================================================

  const visibleColumnCount =
    Object.values(visibleColumns).filter(
      Boolean
    ).length;

  const tableColumnCount =
    visibleColumnCount + 2;

  // ============================================================
  // RETURN
  // ============================================================

return (
  <>

    {/* HEADER */}
    <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
      <h2 className="text-3xl font-bold text-green-800">
        Chit List
      </h2>

      <button
        type="button"
        onClick={handleCreateChitOrder}
        className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900"
      >
        <Plus size={18} />
        Create Chit Order
      </button>
    </div>

    {/* TABS */}
    <div className="mb-6 flex gap-0 border-b">
      {[
        { key: "all", label: "All orders" },
        { key: "pending", label: "Pending approvals" },
      ].map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => setActiveTab(tab.key)}
          className={`px-5 py-2.5 text-sm border-b-2 transition ${
            activeTab === tab.key
              ? "border-green-700 text-green-700 font-medium"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          {tab.label}
          {tab.key === "pending" && pendingTotal > 0 && (
            <span className="ml-2 rounded-full bg-red-100 text-red-600 text-xs px-2 py-0.5 font-medium">
              {pendingTotal}
            </span>
          )}
        </button>
      ))}
    </div>

    {/* CONDITIONAL CONTENT */}
    {activeTab === "pending" ? (
      <PendingApprovalsTable
        orders={pendingOrders}
        loading={pendingLoading}
        approvingId={approvingId}
        onApprove={handleApprove}
      />
    ) : (
      <>
        {/* TOOLBAR */}
        <TableToolbar
          search={search}
          setSearch={(value) => {
            setSearch(value);
            setPage(1);
          }}
          searchPlaceholder="Search Passbook, Customer, Sales Person..."
          filters={[]}
          onFilterChange={() => {}}
          dateRange={dateRange}
          setDateRange={(value) => {
            setDateRange(value);
            setPage(1);
          }}
          columns={columns}
          visibleColumns={visibleColumns}
          setVisibleColumns={setVisibleColumns}
          onClear={handleClear}
        />

        {/* TABLE */}
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">

              <thead className="bg-gray-50">
                <tr>
                  <th className="whitespace-nowrap px-6 py-4 text-left">SNo</th>

                  {visibleColumns.customer && (
                    <th className="whitespace-nowrap px-6 py-4 text-left">Customer</th>
                  )}

                  {visibleColumns.passbook && (
                    <th className="whitespace-nowrap px-6 py-4 text-left">Passbook No.</th>
                  )}

                  {visibleColumns.date && (
                    <th
                      onClick={() => handleSort("date")}
                      className="cursor-pointer select-none whitespace-nowrap px-6 py-4 text-left"
                    >
                      <div className="flex items-center gap-2">
                        Date & Time <SortIcon field="date" />
                      </div>
                    </th>
                  )}

                  {visibleColumns.scheme && (
                    <th className="whitespace-nowrap px-6 py-4 text-left">Scheme</th>
                  )}

                  {visibleColumns.weight && (
                    <th
                      onClick={() => handleSort("weight")}
                      className="cursor-pointer select-none whitespace-nowrap px-6 py-4 text-left"
                    >
                      <div className="flex items-center gap-2">
                        Weight <SortIcon field="weight" />
                      </div>
                    </th>
                  )}

                  {visibleColumns.todayRate && (
                    <th
                      onClick={() => handleSort("todayRate")}
                      className="cursor-pointer select-none whitespace-nowrap px-6 py-4 text-left"
                    >
                      <div className="flex items-center gap-2">
                        Metal Rate <SortIcon field="todayRate" />
                      </div>
                    </th>
                  )}

                  {visibleColumns.paymentMethod && (
                    <th
                      onClick={() => handleSort("paymentMethod")}
                      className="cursor-pointer select-none whitespace-nowrap px-6 py-4 text-left"
                    >
                      <div className="flex items-center gap-2">
                        Payment Method <SortIcon field="paymentMethod" />
                      </div>
                    </th>
                  )}

                  {visibleColumns.totalPayable && (
                    <th
                      onClick={() => handleSort("totalPayable")}
                      className="cursor-pointer select-none whitespace-nowrap px-6 py-4 text-left"
                    >
                      <div className="flex items-center gap-2">
                        Total Payable <SortIcon field="totalPayable" />
                      </div>
                    </th>
                  )}

                  <th className="whitespace-nowrap px-6 py-4 text-left">Action</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={tableColumnCount} className="py-10 text-center">
                      Loading...
                    </td>
                  </tr>
                ) : chitOrders.length === 0 ? (
                  <tr>
                    <td colSpan={tableColumnCount} className="py-10 text-center text-gray-500">
                      No Chit Order Found
                    </td>
                  </tr>
                ) : (
                  chitOrders.map((chit, index) => {
                    const paymentMethod = getPaymentMethodLabel(chit);
                    const isAutomatic = isAutomaticPayment(chit);

                    return (
                      <tr key={chit.id} className="border-t transition hover:bg-gray-50">

                        <td className="whitespace-nowrap px-6 py-4">
                          {(page - 1) * limit + index + 1}
                        </td>

                        {visibleColumns.customer && (
                          <td className="px-6 py-4">
                            <div className="leading-5">
                              <div className="font-medium text-gray-800">
                                {chit.customer?.name || "-"}
                              </div>
                              {chit.customer?.mobile && (
                                <div className="text-xs text-gray-500">
                                  Mobile: {formatPhoneNumber(chit.customer)}
                                </div>
                              )}
                            </div>
                          </td>
                        )}

                        {visibleColumns.passbook && (
                          <td className="whitespace-nowrap px-6 py-4 text-gray-700">
                            {chit.passbook_number || "-"}
                          </td>
                        )}

                        {visibleColumns.date && (
                          <td className="px-6 py-4">
                            <div className="leading-5">
                              <div className="text-sm text-gray-800">
                                {formatDate(chit.date)}
                              </div>
                              {chit.time && (
                                <div className="text-xs text-gray-500">
                                  {formatTime(chit.time)}
                                </div>
                              )}
                            </div>
                          </td>
                        )}

                       {visibleColumns.scheme && (
                        <td className="px-6 py-4">
                          <div className="leading-5">
                            <div className="font-medium text-gray-800">
                              {chit.scheme?.name || "-"}
                            </div>
                            {(() => {
                              const pm = Array.isArray(chit.payment_mode) && chit.payment_mode[0];
                              if (!pm) return null;
                              const amount = pm.instalmentAmount ?? pm.amount;
                              const period = pm.durationPeriod;
                              const type   = pm.durationType;
                              if (!amount) return null;
                              return (
                                <div className="text-xs text-gray-500 mt-0.5">
                                  ₹{Number(amount).toLocaleString("en-IN")}
                                  {period ? ` × ${period}` : ""}
                                  {type   ? ` days (${type.charAt(0).toUpperCase() + type.slice(1)})` : ""}
                                </div>
                              );
                            })()}
                          </div>
                        </td>
                      )}

                        {visibleColumns.weight && (
                          <td className="whitespace-nowrap px-6 py-4">
                            {formatWeight(chit.weight)}
                          </td>
                        )}

                        {visibleColumns.todayRate && (
                          <td className="whitespace-nowrap px-6 py-4 font-medium">
                            {formatMoney(chit.today_rate)}
                          </td>
                        )}

                        {visibleColumns.paymentMethod && (
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
                                isAutomatic
                                  ? "bg-blue-50 text-blue-600"
                                  : "bg-green-50 text-green-600"
                              }`}
                            >
                              {paymentMethod}
                            </span>
                          </td>
                        )}

                        {visibleColumns.totalPayable && (
                          <td className="whitespace-nowrap px-6 py-4 font-semibold text-gray-800">
                            {formatMoney(chit.total_payable)}
                          </td>
                        )}

                        <td className="px-6 py-4">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleView(chit)}
                              className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-100"
                              title="View Chit Order"
                            >
                              <Eye size={17} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleEdit(chit)}
                              className="rounded-lg p-2 text-green-600 transition hover:bg-green-100"
                              title="Edit Chit Order"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDelete(chit.id, chit.customer.id)}
                              disabled={deleteId === chit.id}
                              title="Delete Chit Order"
                              className="p-2 rounded-md hover:bg-red-50 text-red-600 disabled:opacity-50"
                            >
                              <Trash2 size={18} />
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
            onLimitChange={(value) => {
              setLimit(value);
              setPage(1);
            }}
          />
        </div>
      </>
    )}

  </>
);}