import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Loader2, ReceiptText  } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../api/Urls";
import TableToolbar from "../../components/ui/TableToolbar";
import TablePagination from "../../components/ui/TablePagination";

import TestAccountModal from "./TestAccountModal";

import { confirmToggle } from "../../components/ui/ConfirmToggle";

import ExportButton from "../../components/ui/ExportButton";

const TestAccount = () => {
  const navigate = useNavigate();

  // ============================================================
  // DATA
  // ============================================================

  const [testAccounts, setTestAccounts] = useState([]);

  // ============================================================
  // LOADING
  // ============================================================

  const [loading, setLoading] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  // ============================================================
  // SEARCH
  // ============================================================

  const [search, setSearch] = useState("");

  // ============================================================
  // PAGINATION
  // ============================================================

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // ============================================================
  // SORT
  // ============================================================

  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  // ============================================================
  // FILTERS
  // ============================================================

  const [status, setStatus] = useState("");

  // ============================================================
  // MODAL
  // ============================================================

  const [showModal, setShowModal] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState(null);

  // ============================================================
  // VISIBLE COLUMNS
  // ============================================================

  const [visibleColumns, setVisibleColumns] = useState({
    customer: true,
    mobile: true,
    notifications: true,
    staticOtp: true,
    staticMpin: true,
    permissions: true,
    ipAddress: true,
    status: true,
  });

  // ============================================================
  // HEADERS
  // ============================================================

  const getHeaders = () => {
    const token = localStorage.getItem("token");

    return {
      "Content-Type": "application/json",
      ...(token
        ? {
            Authorization: `Bearer ${token}`,
          }
        : {}),
    };
  };

  // ============================================================
  // UNAUTHORIZED
  // ============================================================

  const handleUnauthorized = () => {
    localStorage.clear();

    toast.error("Your session has expired. Please log in again.");

    navigate("/login");
  };

  // ============================================================
  // SORT
  // ============================================================

  const handleSort = (field) => {
    if (sortField !== field) {
      setSortField(field);
      setSortOrder("asc");
      setPage(1);
      return;
    }

    if (sortOrder === "asc") {
      setSortOrder("desc");
      setPage(1);
      return;
    }

    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  // ============================================================
  // SORT ICON
  // ============================================================

  const SortIcon = ({ field }) => {
    if (sortField !== field) {
      return <span className="text-gray-400">⇅</span>;
    }

    return sortOrder === "asc" ? <span>▲</span> : <span>▼</span>;
  };

  // ============================================================
  // TABLE COLUMNS
  // ============================================================

  const columns = [
    {
      key: "customer",
      label: "Customer",
    },
    {
      key: "mobile",
      label: "Mobile",
    },
    {
      key: "notifications",
      label: "Notifications",
    },
    {
      key: "staticOtp",
      label: "Static OTP",
    },
    {
      key: "staticMpin",
      label: "Static MPIN",
    },
    // {
    //   key: "permissions",
    //   label: "Permissions",
    // },
    {
      key: "ipAddress",
      label: "IP Address",
    },
    {
      key: "status",
      label: "Status",
    },
  ];

  // ============================================================
  // FILTERS
  // ============================================================

  const filters = [
    {
      key: "status",
      value: status,
      placeholder: "All Status",
      options: [
        {
          value: "1",
          label: "Active",
        },
        {
          value: "0",
          label: "Inactive",
        },
      ],
    },
  ];

  // ============================================================
  // FILTER CHANGE
  // ============================================================

  const handleFilterChange = (key, value) => {
    if (key === "status") {
      setStatus(value);
      setPage(1);
    }
  };

  // ============================================================
  // CLEAR FILTERS
  // ============================================================

  const handleClearFilters = () => {
    setSearch("");
    setStatus("");
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  // ============================================================
  // FETCH TEST ACCOUNTS
  // ============================================================

  const fetchTestAccounts = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      handleUnauthorized();
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("test-account/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          page,
          limit,
          search,
          status,
          sortField,
          sortOrder,
        }),
      });

      const result = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to fetch test accounts.");
      }

      const records = result?.data?.records || [];

      setTestAccounts(Array.isArray(records) ? records : []);

      setTotalPages(Number(result?.data?.totalPages || 1));

      setTotalCount(Number(result?.data?.total || 0));
    } catch (error) {
      console.error("Fetch test accounts error:", error);

      toast.error(error?.message || "Failed to fetch test accounts.");

      setTestAccounts([]);
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // LOAD TABLE
  // ============================================================

  useEffect(() => {
    fetchTestAccounts();
  }, [page, limit, search, status, sortField, sortOrder]);

  // ============================================================
  // SEARCH
  // ============================================================

  const handleSearch = (value) => {
    setSearch(value);
    setPage(1);
  };

  // ============================================================
  // ADD
  // ============================================================

  const handleAdd = () => {
    setSelectedAccountId(null);
    setShowModal(true);
  };

  // ============================================================
  // EDIT
  // ============================================================

  const handleEdit = (account) => {
    if (!account?.id) {
      toast.error("Invalid test account.");
      return;
    }

    setSelectedAccountId(account.id);
    setShowModal(true);
  };

  // ============================================================
  // DELETE
  // ============================================================

  const handleDelete = async (id) => {
    if (!id) {
      toast.error("Invalid test account.");
      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Test Account?",
      text: "This test account will be permanently removed.",
      confirmText: "Delete",
    });

    if (!confirmed) {
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      handleUnauthorized();
      return;
    }

    setDeleteId(id);

    try {
      const response = await fetch(GetbaseUrl_Url("test-account/delete"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          id: Number(id),
        }),
      });

      const result = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to delete test account.");
      }

      toast.success(result?.message || "Test account deleted successfully.");

      if (testAccounts.length === 1 && page > 1) {
        setPage((previousPage) => previousPage - 1);
      } else {
        fetchTestAccounts();
      }
    } catch (error) {
      console.error("Delete test account error:", error);

      toast.error(error?.message || "Failed to delete test account.");
    } finally {
      setDeleteId(null);
    }
  };

  // ============================================================
  // EXPORT
  // ============================================================

  const handleExport = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      handleUnauthorized();
      return;
    }

    setExporting(true);

    try {
      const response = await fetch(GetbaseUrl_Url("test-account/export"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          search,
          status,
        }),
      });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!response.ok) {
        let errorMessage = "Failed to export test account report.";

        try {
          const result = await response.json();

          errorMessage = result?.message || errorMessage;
        } catch {
          // Non JSON response.
        }

        throw new Error(errorMessage);
      }

      const blob = await response.blob();

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;

      link.download = "test-account-report.xlsx";

      document.body.appendChild(link);

      link.click();

      link.remove();

      window.URL.revokeObjectURL(url);

      toast.success("Test account report exported successfully.");
    } catch (error) {
      console.error("Test account export error:", error);

      toast.error(error?.message || "Failed to export test account report.");
    } finally {
      setExporting(false);
    }
  };

  // ============================================================
  // CLOSE MODAL
  // ============================================================

  const handleModalClose = () => {
    setShowModal(false);
    setSelectedAccountId(null);
  };

  // ============================================================
  // MODAL SUCCESS
  // ============================================================

  const handleModalSuccess = () => {
    handleModalClose();

    fetchTestAccounts();
  };

  // ============================================================
  // GET USER
  // ============================================================

  const getUser = (account) => {
    return account?.user || account?.customer || {};
  };

  // ============================================================
  // GET NOTIFICATIONS
  // ============================================================

  const getNotifications = (account) => {
    return [
      account?.sms && "SMS",
      account?.email && "Email",
      account?.whatsapp && "WhatsApp",
      account?.mobilePush && "Mobile Push",
      account?.webPush && "Web Push",
    ].filter(Boolean);
  };

  // ============================================================
  // GET PERMISSIONS
  // ============================================================

  const getPermissions = (account) => {
    return [
      account?.saveOrder && "Save Order",

      account?.buyOrder && "Buy",

      account?.sellOrder && "Sell",

      account?.chitOrder && "Chit",

      account?.transaction && "Transaction",
    ].filter(Boolean);
  };

  // ============================================================
  // STATUS
  // ============================================================

  const getStatus = (isActive) => {
    return isActive ? "Active" : "Inactive";
  };

  const getLocalDateTimeForFileName = () => {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const seconds = String(now.getSeconds()).padStart(2, "0");

    return `${year}-${month}-${day}-${hours}-${minutes}-${seconds}`;
  };

  // ============================================================
  // RETURN
  // ============================================================

  return (
    <>
      {/* ======================================================
          HEADER
      ====================================================== */}

      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800">Test Accounts</h2>

          <p className="mt-1 text-sm text-gray-500">
            Manage customer test account configurations
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* ==================================================
              EXPORT
          ================================================== */}

          <ExportButton
            endpoint="test-account"
            fileName={`test-account-list-${getLocalDateTimeForFileName()}`}
            filters={{
              search,
              status,
            }}
            columns={[
              { key: "customer", label: "Customer" },
              { key: "mobile", label: "Mobile" },
              { key: "notifications", label: "Notifications" },
              { key: "staticOtp", label: "Static OTP" },
              { key: "staticMpin", label: "Static MPIN" },
              // { key: "permissions", label: "Permissions" },
              { key: "ipAddress", label: "IP Address" },
              { key: "status", label: "Status" },
            ]}
            rows={testAccounts}
            formatCell={(row, col) => {
              const user = row?.user || {};

              if (col.key === "customer") {
                return `${user.fullName || "-"} (${user.customerId || "-"})`;
              }

              if (col.key === "mobile") {
                return formatPhoneNumber(user, "-");
              }

              if (col.key === "notifications") {
                return (
                  [
                    row.sms && "SMS",
                    row.email && "Email",
                    row.whatsapp && "WhatsApp",
                    row.mobilePush && "Mobile Push",
                    row.webPush && "Web Push",
                  ]
                    .filter(Boolean)
                    .join(", ") || "None"
                );
              }

              if (col.key === "staticOtp") {
                return row.staticOtp || "-";
              }

              if (col.key === "staticMpin") {
                return row.staticMpin || "-";
              }

              if (col.key === "permissions") {
                return (
                  [
                    row.saveOrder && "Save Order",
                    row.buyOrder && "Buy",
                    row.sellOrder && "Sell",
                    row.chitOrder && "Chit",
                    row.transaction && "Transaction",
                  ]
                    .filter(Boolean)
                    .join(", ") || "None"
                );
              }

              if (col.key === "ipAddress") {
                return row.ipAddress || "-";
              }

              if (col.key === "status") {
                return row.isActive ? "Active" : "Inactive";
              }

              return undefined;
            }}
          />

          {/* ==================================================
              ADD
          ================================================== */}

          <button
            type="button"
            onClick={handleAdd}
            className="
              flex
              items-center
              gap-2
              rounded-lg
              bg-green-800
              px-6
              py-2.5
              text-white
              transition
              hover:bg-green-900
            "
          >
            <Plus size={18} />
            Add Test Account
          </button>
        </div>
      </div>

      {/* ======================================================
          TOOLBAR
      ====================================================== */}

      <TableToolbar
        search={search}
        setSearch={handleSearch}
        filters={filters}
        onFilterChange={handleFilterChange}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={handleClearFilters}
        showDateRange={false}
        showColumnSelector={true}
      />

      {/* ======================================================
          TABLE
      ====================================================== */}

      <div
        className="
          overflow-hidden
          rounded-xl
          border
          border-gray-200
          bg-white
          shadow-sm
          dark:border-gray-700
          dark:bg-gray-900
        "
      >
        <div className="overflow-x-auto">
          <table className="w-full">
            {/* ==================================================
                TABLE HEADER
            ================================================== */}

            <thead
              className="
                bg-gray-50
                dark:bg-gray-800
              "
            >
              <tr>
                {/* S.NO */}

                <th
                  className="
                    px-6
                    py-4
                    text-left
                  "
                >
                  S.No
                </th>

                {/* DYNAMIC COLUMNS */}

                {columns.map((column) => {
                  if (!visibleColumns[column.key]) {
                    return null;
                  }

                  return (
                    <th
                      key={column.key}
                      className="
                          px-6
                          py-4
                          text-left
                        "
                    >
                      <button
                        type="button"
                        onClick={() => handleSort(column.key)}
                        className="
                            flex
                            items-center
                            gap-2
                            whitespace-nowrap
                          "
                      >
                        {column.label}

                        <SortIcon field={column.key} />
                      </button>
                    </th>
                  );
                })}

                {/* ACTION */}

                <th
                  className="
                    whitespace-nowrap
                    px-6
                    py-4
                    text-right
                  "
                >
                  Action
                </th>
              </tr>
            </thead>

            {/* ==================================================
                TABLE BODY
            ================================================== */}

            <tbody
              className="
                divide-y
                divide-gray-100
                dark:divide-gray-800
              "
            >
              {/* ==================================================
                  LOADING
              ================================================== */}

              {loading ? (
                <tr>
                  <td
                    colSpan={
                      columns.filter((column) => visibleColumns[column.key])
                        .length + 2
                    }
                    className="
                      px-6
                      py-14
                      text-center
                    "
                  >
                    <div
                      className="
                        flex
                        items-center
                        justify-center
                        gap-2
                        text-sm
                        text-gray-500
                        dark:text-gray-400
                      "
                    >
                      <Loader2 size={18} className="animate-spin" />
                      Loading test accounts...
                    </div>
                  </td>
                </tr>
              ) : testAccounts.length === 0 ? (
                /* ==================================================
                    EMPTY
                ================================================== */

                <tr>
                  <td
                    colSpan={
                      columns.filter((column) => visibleColumns[column.key])
                        .length + 2
                    }
                    className="
                      px-6
                      py-14
                      text-center
                      text-sm
                      text-gray-500
                      dark:text-gray-400
                    "
                  >
                    No test accounts found.
                  </td>
                </tr>
              ) : (
                /* ==================================================
                    DATA
                ================================================== */

                testAccounts.map((account, index) => {
                  const user = getUser(account);

                  const notifications = getNotifications(account);

                  const permissions = getPermissions(account);

                  return (
                    <tr
                      key={account.id}
                      className="
                          transition
                          hover:bg-gray-50
                          dark:hover:bg-gray-800/50
                        "
                    >
                      {/* ==================================================
                            S.NO
                        ================================================== */}

                      <td
                        className="
                            whitespace-nowrap
                            px-6
                            py-4
                            text-sm
                            text-gray-500
                            dark:text-gray-400
                          "
                      >
                        {(page - 1) * limit + index + 1}
                      </td>

                      {/* ==================================================
                            CUSTOMER
                        ================================================== */}

                      {visibleColumns.customer && (
                        <td
                          className="
                              whitespace-nowrap
                              px-6
                              py-4
                            "
                        >
                          <div>
                            <div
                              className="
                                  font-medium
                                  text-gray-900
                                  dark:text-gray-100
                                "
                            >
                              {user?.fullName || user?.full_name || "-"}
                            </div>

                            <div
                              className="
                                  mt-0.5
                                  text-xs
                                  text-gray-500
                                  dark:text-gray-400
                                "
                            >
                              {user?.customerId || user?.customer_id || "-"}
                            </div>
                          </div>
                        </td>
                      )}

                      {/* ==================================================
                            MOBILE
                        ================================================== */}

                      {visibleColumns.mobile && (
                        <td
                          className="
                              whitespace-nowrap
                              px-6
                              py-4
                              text-sm
                              text-gray-700
                              dark:text-gray-300
                            "
                        >
                          {formatPhoneNumber(user, "-")}
                        </td>
                      )}

                      {/* ==================================================
                            NOTIFICATIONS
                        ================================================== */}

                      {visibleColumns.notifications && (
                        <td className="px-6 py-4">
                          {notifications.length > 0 ? (
                            <div
                              className="
                                  flex
                                  max-w-[250px]
                                  flex-wrap
                                  gap-1
                                "
                            >
                              {notifications.map((item) => (
                                <span
                                  key={item}
                                  className="
                                        rounded-full
                                        bg-green-50
                                        px-2
                                        py-1
                                        text-[11px]
                                        font-medium
                                        text-green-700
                                        dark:bg-green-900/30
                                        dark:text-green-400
                                      "
                                >
                                  {item}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span
                              className="
                                  text-sm
                                  text-gray-400
                                "
                            >
                              None
                            </span>
                          )}
                        </td>
                      )}

                      {/* ==================================================
                            STATIC OTP
                        ================================================== */}

                      {visibleColumns.staticOtp && (
                        <td
                          className="
                              whitespace-nowrap
                              px-6
                              py-4
                            "
                        >
                          <span
                            className="
                                rounded-full
                                bg-gray-50
                                px-2.5
                                py-1
                                font-mono
                                text-xs
                                font-medium
                                text-gray-700
                                dark:bg-gray-800
                                dark:text-gray-300
                              "
                          >
                            {account?.staticOtp || "-"}
                          </span>
                        </td>
                      )}

                      {/* ==================================================
                            STATIC MPIN
                        ================================================== */}

                      {visibleColumns.staticMpin && (
                        <td
                          className="
                              whitespace-nowrap
                              px-6
                              py-4
                            "
                        >
                          <span
                            className="
                                rounded-full
                                bg-gray-50
                                px-2.5
                                py-1
                                font-mono
                                text-xs
                                font-medium
                                text-gray-700
                                dark:bg-gray-800
                                dark:text-gray-300
                              "
                          >
                            {account?.staticMpin || "-"}
                          </span>
                        </td>
                      )}

                      {/* ==================================================
                            PERMISSIONS
                        ================================================== */}

                      {/* {visibleColumns.permissions && (
                        <td className="px-6 py-4">
                          {permissions.length > 0 ? (
                            <div
                              className="
                                  flex
                                  max-w-[300px]
                                  flex-wrap
                                  gap-1
                                "
                            >
                              {permissions.map((item) => (
                                <span
                                  key={item}
                                  className="
                                        rounded-full
                                        bg-blue-50
                                        px-2
                                        py-1
                                        text-[11px]
                                        font-medium
                                        text-blue-700
                                        dark:bg-blue-900/30
                                        dark:text-blue-400
                                      "
                                >
                                  {item}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span
                              className="
                                  text-sm
                                  text-gray-400
                                "
                            >
                              None
                            </span>
                          )}
                        </td>
                      )} */}

                      {/* ==================================================
                            IP ADDRESS
                        ================================================== */}

                      {visibleColumns.ipAddress && (
                        <td className="px-6 py-4">
                          {(() => {
                            const rawIpAddress =
                              account?.ipAddress ?? account?.ip_address ?? [];

                            const ipAddresses = Array.isArray(rawIpAddress)
                              ? rawIpAddress
                              : typeof rawIpAddress === "string"
                                ? rawIpAddress
                                    .split(",")
                                    .map((ip) => ip.trim())
                                    .filter(Boolean)
                                : [];

                            return ipAddresses.length > 0 ? (
                              <div className="flex max-w-[250px] flex-wrap gap-1">
                                {ipAddresses.map((ip) => (
                                  <span
                                    key={ip}
                                    className="
                rounded-full
                bg-green-50
                px-2
                py-1
                text-[11px]
                font-medium
                text-green-700
                dark:bg-green-900/30
                dark:text-green-400
              "
                                  >
                                    {ip}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-sm text-gray-400">
                                None
                              </span>
                            );
                          })()}
                        </td>
                      )}

                      {/* ==================================================
                            STATUS
                        ================================================== */}

                      {visibleColumns.status && (
                        <td
                          className="
                              whitespace-nowrap
                              px-6
                              py-4
                            "
                        >
                          <span
                            className={`
                                inline-flex
                                rounded-full
                                px-2.5
                                py-1
                                text-xs
                                font-medium

                                ${
                                  account?.isActive
                                    ? `
                                      bg-green-50
                                      text-green-700
                                      dark:bg-green-900/30
                                      dark:text-green-400
                                    `
                                    : `
                                      bg-gray-100
                                      text-gray-600
                                      dark:bg-gray-800
                                      dark:text-gray-400
                                    `
                                }
                              `}
                          >
                            {getStatus(account?.isActive)}
                          </span>
                        </td>
                      )}

                      {/* ==================================================
                            ACTIONS
                        ================================================== */}

                      <td
                        className="
                            whitespace-nowrap
                            px-6
                            py-4
                          "
                      >
                        <div
                          className="
                              flex
                              justify-end
                              gap-2
                            "
                        >

                          {/* VIEW TRANSACTIONS */}
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/test-account/${account.id}/transactions`)
                            }
                            className="
                              rounded-lg
                              p-2
                              text-green-700
                              transition
                              hover:bg-green-50
                              hover:text-green-900
                              dark:text-green-400
                              dark:hover:bg-green-900/20
                            "
                            title="View Transactions"
                          >
                            <ReceiptText size={16} />
                          </button>

                          {/* EDIT */}

                          <button
                            type="button"
                            onClick={() => handleEdit(account)}
                            className="
                                rounded-lg
                                p-2
                                text-gray-600
                                transition
                                hover:bg-green-50
                                hover:text-green-600
                                dark:text-gray-300
                                dark:hover:bg-green-900/20
                                dark:hover:text-green-400
                              "
                            title="Edit"
                          >
                            <Pencil size={16} />
                          </button>

                          {/* DELETE */}

                          <button
                            type="button"
                            onClick={() => handleDelete(account.id)}
                            disabled={deleteId === account.id}
                            className="
                                rounded-lg
                                p-2
                                text-red-600
                                transition
                                hover:bg-red-50
                                disabled:cursor-not-allowed
                                disabled:opacity-50
                                dark:text-red-400
                                dark:hover:bg-red-900/20
                              "
                            title="Delete"
                          >
                            {deleteId === account.id ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              <Trash2 size={16} />
                            )}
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

        {/* ====================================================
            PAGINATION
        ==================================================== */}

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

      {/* ======================================================
          MODAL
      ====================================================== */}

      {showModal && (
        <TestAccountModal
          open={showModal}
          accountId={selectedAccountId}
          onClose={handleModalClose}
          onSuccess={handleModalSuccess}
        />
      )}
    </>
  );
};

export default TestAccount;
