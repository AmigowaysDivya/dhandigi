import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import PaymentGatewayModal from "./PaymentGatewayModal";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import { usePermissions } from "../../utils/usePermissions";

export default function PaymentGateway() {
  const { canAdd, canEdit, canDelete, canView, isAdmin } = usePermissions(
    "Admin Management - Payment Gateway",
  );
  const navigate = useNavigate();
  const [gateways, setGateways] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [gatewayName, setGatewayName] = useState("");
  const [paymode, setPaymode] = useState("");
  const [status, setStatus] = useState("");
  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });
  const [visibleColumns, setVisibleColumns] = useState({
    gatewayName: true,
    paymode: true,
    logo: true,
    notes: true,
    standardStatus: true,
    sipStatus: true,
    status: true,
  });

  const [showColumnMenu, setShowColumnMenu] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedGateway, setSelectedGateway] = useState(null);

  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [limit, setLimit] = useState(10);

  const filters = [
    {
      key: "paymode",
      value: paymode,
      placeholder: "Pay Mode",
      options: [
        { label: "Live", value: "Live" },
        { label: "Sandbox", value: "Sandbox" },
      ],
    },
    {
      key: "status",
      value: status,
      placeholder: "Status",
      options: [
        { label: "Publish", value: 0 },
        { label: "Unpublish", value: 1 },
      ],
    },
  ];

  const columns = [
    { key: "gatewayName", label: "Gateway Name" },
    { key: "paymode", label: "Pay Mode" },
    { key: "logo", label: "Gateway Logo" },
    { key: "notes", label: "Gateway Notes" },
    { key: "standardStatus", label: "Standard Status" },
    { key: "sipStatus", label: "SIP Status" },
    { key: "status", label: "Status" },
  ];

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

  const fetchGateways = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }
    setLoading(true);

    try {
      const res = await fetch(GetbaseUrl_Url("payment-gateway/list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          page,
          limit,
          search,
          gatewayName,
          paymode,
          status,
          fromDate: dateRange.from?.toISOString(),
          toDate: dateRange.to?.toISOString(),
          sortField,
          sortOrder,
        }),
      });

      const data = await res.json();

      console.log("payment gateway list: ", data);

      if (data.success) {
        setGateways(data.data);
        setTotalPages(data.pagination.totalPages);
        setTotalCount(data.pagination.totalCount);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }
    const confirmed = await confirmToggle({
      title: "Delete Payment Gateway?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) return;

    try {
      const res = await fetch(GetbaseUrl_Url(`payment-gateway/delete/${id}`), {
        method: "POST",
        Authorization: `Bearer ${token}`,
      });

      const data = await res.json();

      if (data.success) {
        toast.success(data.message);
        fetchGateways();
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      toast.error("Something went wrong.");
    }
  };

  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedGateway(null);
  };

  const handleStatusToggle = async (gateway) => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }
    const newStatus = gateway.status === 0 ? 1 : 0;

    const confirmed = await confirmToggle({
      title: "Change Gateway Status?",
      text: `Are you sure you want to ${
        newStatus === 0 ? "Publish" : "Unpublish"
      } this payment gateway?`,
    });

    if (!confirmed) return;

    try {
      const res = await fetch(
        GetbaseUrl_Url(`payment-gateway/update-status/${gateway.id}`),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: newStatus,
          }),
        },
      );

      const data = await res.json();

      if (data.success) {
        toast.success("Status updated successfully.");
        fetchGateways();
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      toast.error("Something went wrong.");
    }
  };

  const handleFeatureToggle = async (gateway, field, value) => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }
    const confirmed = await confirmToggle({
      title: `Change ${field === "standardStatus" ? "Standard" : "SIP"} Status?`,
      text: `Are you sure you want to ${
        value === 0 ? "Activate" : "Deactivate"
      } this ${field === "standardStatus" ? "Standard" : "SIP"} payment option?`,
    });

    if (!confirmed) return;

    try {
      const res = await fetch(
        GetbaseUrl_Url(`payment-gateway/update-feature/${gateway.id}`),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            field,
            value,
          }),
        },
      );

      const data = await res.json();

      if (data.success) {
        toast.success(data.message);
        fetchGateways();
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  useEffect(() => {
    fetchGateways();
  }, [page, limit, search, paymode, status, dateRange, sortField, sortOrder]);

  console.log("Payment ");

  return (
    <div className=" text-slate-800 dark:text-slate-100">
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
          Payment Gateway
        </h2>

        <div className="flex gap-2 relative">
          {(isAdmin || canAdd) && (
            <button
              className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              onClick={() => {
                setIsEdit(false);
                setSelectedGateway(null);
                setShowModal(true);
              }}
            >
              <Plus size={18} />
              Add Payment Gateway
            </button>
          )}

          {showColumnMenu && (
            <div className="absolute right-0 top-12 bg-white border rounded-lg shadow-lg p-3 z-50 w-52">
              <label className="flex items-center gap-2 py-1 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={visibleColumns.gatewayName}
                  onChange={() =>
                    setVisibleColumns({
                      ...visibleColumns,
                      gatewayName: !visibleColumns.gatewayName,
                    })
                  }
                />
                Gateway Name
              </label>

              <label className="flex items-center gap-2 py-1 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={visibleColumns.paymode}
                  onChange={() =>
                    setVisibleColumns({
                      ...visibleColumns,
                      paymode: !visibleColumns.paymode,
                    })
                  }
                />
                Pay Mode
              </label>

              <label className="flex items-center gap-2 py-1 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={visibleColumns.logo}
                  onChange={() =>
                    setVisibleColumns({
                      ...visibleColumns,
                      logo: !visibleColumns.logo,
                    })
                  }
                />
                Gateway Logo
              </label>

              <label className="flex items-center gap-2 py-1 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={visibleColumns.notes}
                  onChange={() =>
                    setVisibleColumns({
                      ...visibleColumns,
                      notes: !visibleColumns.notes,
                    })
                  }
                />
                Gateway Notes
              </label>

              <label className="flex items-center gap-2 py-1 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={visibleColumns.status}
                  onChange={() =>
                    setVisibleColumns({
                      ...visibleColumns,
                      status: !visibleColumns.status,
                    })
                  }
                />
                Status
              </label>
            </div>
          )}
        </div>
      </div>

      <TableToolbar
        search={search}
        setSearch={setSearch}
        filters={filters}
        onFilterChange={(key, value) => {
          if (key === "paymode") setPaymode(value);
          if (key === "status") setStatus(value);
        }}
        dateRange={dateRange}
        setDateRange={setDateRange}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");
          setGatewayName("");
          setPaymode("");
          setStatus("");
          setDateRange({
            from: null,
            to: null,
          });
        }}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-[#1c1f2b]">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                  SNo
                </th>

                {visibleColumns.gatewayName && (
                  <th
                    onClick={() => handleSort("gatewayName")}
                    className="cursor-pointer select-none px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <div className="flex items-center gap-2">
                      Gateway Name
                      {sortField === "gatewayName" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400 dark:text-slate-500">
                          ⇅
                        </span>
                      )}
                    </div>
                  </th>
                )}

                {visibleColumns.paymode && (
                  <th
                    onClick={() => handleSort("paymode")}
                    className="cursor-pointer select-none px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <div className="flex items-center gap-2">
                      Pay Mode
                      {sortField === "paymode" ? (
                        sortOrder === "asc" ? (
                          "▲"
                        ) : (
                          "▼"
                        )
                      ) : (
                        <span className="text-gray-400 dark:text-slate-500">
                          ⇅
                        </span>
                      )}
                    </div>
                  </th>
                )}

                {visibleColumns.logo && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Gateway Logo
                  </th>
                )}

                {visibleColumns.notes && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Gateway Notes
                  </th>
                )}

                {visibleColumns.standardStatus && (
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Standard Status
                  </th>
                )}

                {visibleColumns.sipStatus && (
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-700 dark:text-slate-200">
                    SIP Status
                  </th>
                )}

                {visibleColumns.status && (
                  <th
                    onClick={() => handleSort("status")}
                    className="cursor-pointer select-none px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <div className="flex items-center gap-2">
                      Status
                      {sortField === "status" ? (
                        sortOrder === "asc" ? (
                          "▲"
                        ) : (
                          "▼"
                        )
                      ) : (
                        <span className="text-gray-400 dark:text-slate-500">
                          ⇅
                        </span>
                      )}
                    </div>
                  </th>
                )}

                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Action
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Loading...
                  </td>
                </tr>
              ) : gateways.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No Payment Gateway Found
                  </td>
                </tr>
              ) : (
                gateways.map((g, index) => (
                  <tr
                    key={g.id}
                    className="border-t border-slate-200 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                  >
                    <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.gatewayName && (
                      <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                        {g.gatewayName}
                      </td>
                    )}

                    {visibleColumns.paymode && (
                      <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                        {g.paymode}
                      </td>
                    )}

                    {visibleColumns.logo && (
                      <td className="px-6 py-4">
                        {g.logo ? (
                          <img
                            src={g.logo}
                            alt={g.gatewayName}
                            className="h-10 w-10 rounded object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded bg-gray-100 text-xs text-slate-500 dark:bg-slate-700 dark:text-slate-400">
                            N/A
                          </div>
                        )}
                      </td>
                    )}

                    {visibleColumns.notes && (
                      <td className="px-6 py-4">
                        <div
                          className="max-w-xs overflow-hidden text-sm text-slate-700 dark:text-slate-300"
                          style={{
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                          }}
                        >
                          {g.notes?.replace(/<[^>]*>/g, "") || "-"}
                        </div>
                      </td>
                    )}

                    {visibleColumns.standardStatus && (
                      <td className="px-6 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={g.standardStatus === 0}
                          onChange={() =>
                            handleFeatureToggle(
                              g,
                              "standardStatus",
                              g.standardStatus === 0 ? 1 : 0,
                            )
                          }
                          className="h-5 w-5 cursor-pointer accent-emerald-600"
                        />
                      </td>
                    )}

                    {visibleColumns.sipStatus && (
                      <td className="px-6 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={g.sipStatus === 0}
                          onChange={() =>
                            handleFeatureToggle(
                              g,
                              "sipStatus",
                              g.sipStatus === 0 ? 1 : 0,
                            )
                          }
                          className="h-5 w-5 cursor-pointer accent-emerald-600"
                        />
                      </td>
                    )}

                    {visibleColumns.status && (
                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-2 py-1 text-sm ${
                            g.status === 0
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                          }`}
                        >
                          {g.status === 0 ? "Publish" : "Unpublish"}
                        </span>
                      </td>
                    )}

                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        {(isAdmin || canEdit) && (
                          <button
                            onClick={() => {
                              setIsEdit(true);
                              setSelectedGateway(g);
                              setShowModal(true);
                            }}
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-blue-400"
                            title="Edit"
                          >
                            <Edit3 size={16} />
                          </button>
                        )}

                        {(isAdmin || canDelete) && (
                          <button
                            onClick={() => handleDelete(g.id)}
                            className="rounded-lg p-2 text-red-600 transition hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-900/30"
                            title="Delete"
                          >
                            <Trash2 size={16} />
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

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </div>

      <PaymentGatewayModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedGateway}
        onSuccess={() => {
          fetchGateways();
        }}
      />
    </div>
  );
}
