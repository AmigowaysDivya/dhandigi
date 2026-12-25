import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Edit3, Trash2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import PlanModal from "./palnmodel";
import { getDeviceDiagnosticsInfo } from "../../utils/deviceInfo";
import { usePermissions } from "../../utils/usePermissions";

const PERIOD_LABEL = {
  day: "Day(s)",
  week: "Week(s)",
  month: "Month(s)",
  year: "Year(s)",
};

function periodLabel(plan) {
  if (!plan.subscriptionPeriodUnit) return "—";
  return `${plan.subscriptionPeriodValue} ${PERIOD_LABEL[plan.subscriptionPeriodUnit] || plan.subscriptionPeriodUnit}`;
}

function formatMoney(n) {
  return (Number(n) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatDateTime(iso) { return formatSystemDate(iso, "—"); }

function formatWeight(value) {
  return Number(value || 0).toFixed(3);
}

export default function PlanList() {
  const navigate = useNavigate();
  const { canAdd, canEdit, canDelete, isAdmin } = usePermissions(
    "Digigold Management - Plan Management",
  );
  const [plans, setPlans] = useState([]);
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
  const [selectedPlan, setSelectedPlan] = useState(null);

  const [visibleColumns, setVisibleColumns] = useState({
    metal: true,
    planName: true,
    planMode: true,
    period: true,
    amountFrom: true,
    amountTo: true,
    quickAmounts: true,
    weightFrom: true,
    weightTo: true,
    quickWeights: true,
    purities: true,
    createdAt: true,
    status: true,
  });

  const fetchPlans = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("plan-list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ search, metal_type: metalType, status }),
      });
      const json = await res.json();
      if (json.data) {
        setPlans(json.data);
        setTotalCount(json.data.length);
        setTotalPages(Math.max(1, Math.ceil(json.data.length / limit)));
      }
    } catch {
      toast.error("Could not load plans.");
    } finally {
      setLoading(false);
    }
  }, [search, metalType, status, limit, navigate]);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);
  useEffect(() => {
    setPage(1);
  }, [search, metalType, status, limit]);

  const pageRows = plans.slice((page - 1) * limit, page * limit);

  const handleToggleStatus = async (plan) => {
    const newStatus = plan.status === "published" ? "unpublished" : "published";

    const confirmed = await confirmToggle({
      title: `Set to ${newStatus === "published" ? "Published" : "Unpublished"}?`,
      text: `"${plan.planName}" will be marked as ${newStatus}.`,
      confirmText: "Yes, change it",
    });
    if (!confirmed) return;

    const token = localStorage.getItem("token");
    try {
      const res = await fetch(GetbaseUrl_Url("plan-publish"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids: [plan.id], status: newStatus }),
      });
      if (res.ok) {
        toast.success(`Plan ${newStatus} successfully.`);
        fetchPlans();
      } else {
        toast.error("Could not update status.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  const handleDelete = async (id) => {
    const confirmed = await confirmToggle({
      title: "Delete Plan?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });
    if (!confirmed) return;

    const token = localStorage.getItem("token");
    const device_diagnostics_info = getDeviceDiagnosticsInfo();
    try {
      const res = await fetch(GetbaseUrl_Url("plan-delete"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id, device_diagnostics_info }),
      });
      if (res.ok) {
        toast.success("Plan deleted.");
        fetchPlans();
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  const openAdd = () => {
    setIsEdit(false);
    setSelectedPlan(null);
    setShowModal(true);
  };
  const openEdit = (plan) => {
    setIsEdit(true);
    setSelectedPlan(plan);
    setShowModal(true);
  };
  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedPlan(null);
  };

  const filters = [
    {
      key: "metal_type",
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
        { label: "Published", value: "published" },
        { label: "Unpublished", value: "unpublished" },
      ],
    },
  ];

  const columns = [
    { key: "metal", label: "Metal" },
    { key: "planName", label: "Plan Name" },
    { key: "planMode", label: "Mode" },
    { key: "period", label: "Period" },
    { key: "amountFrom", label: "From (₹)" },
    { key: "amountTo", label: "To (₹)" },
    { key: "quickAmounts", label: "Quick Amounts" },
    { key: "weightFrom", label: "From (g)" },
    { key: "weightTo", label: "To (g)" },
    { key: "quickWeights", label: "Quick Weights" },
    { key: "purities", label: "Purities" },
    { key: "createdAt", label: "Created" },
    { key: "status", label: "Status" },
  ];

  return (
    <>
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800">Plans</h2>
        {(isAdmin || canAdd) && (
          <button
            onClick={openAdd}
            className="bg-green-800 hover:bg-green-900 text-white px-5 py-2.5 rounded-lg flex items-center gap-2 text-sm font-medium transition"
          >
            <Plus size={16} /> Add Plan
          </button>
        )}
      </div>

      <TableToolbar
        search={search}
        setSearch={setSearch}
        filters={filters}
        onFilterChange={(key, value) => {
          if (key === "metal_type") setMetalType(value);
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

      <div className="bg-white border rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3 text-left">SNo</th>
                {visibleColumns.metal && (
                  <th className="px-4 py-3 text-left">Metal</th>
                )}
                {visibleColumns.planName && (
                  <th className="px-4 py-3 text-left">Plan Name</th>
                )}
                {visibleColumns.planMode && (
                  <th className="px-4 py-3 text-left">Mode</th>
                )}
                {visibleColumns.period && (
                  <th className="px-4 py-3 text-left">Period</th>
                )}
                {visibleColumns.amountFrom && (
                  <th className="px-4 py-3 text-left">From (₹)</th>
                )}
                {visibleColumns.amountTo && (
                  <th className="px-4 py-3 text-left">To (₹)</th>
                )}
                {visibleColumns.quickAmounts && (
                  <th className="px-4 py-3 text-left">Quick Amounts</th>
                )}
                {visibleColumns.weightFrom && (
                  <th className="px-4 py-3 text-left">From (g)</th>
                )}
                {visibleColumns.weightTo && (
                  <th className="px-4 py-3 text-left">To (g)</th>
                )}
                {visibleColumns.quickWeights && (
                  <th className="px-4 py-3 text-left">Quick Weights</th>
                )}
                {visibleColumns.purities && (
                  <th className="px-4 py-3 text-left">Purities</th>
                )}
                {visibleColumns.createdAt && (
                  <th className="px-4 py-3 text-left">Created</th>
                )}
                {visibleColumns.status && (
                  <th className="px-4 py-3 text-left">Status</th>
                )}
                <th className="px-4 py-3 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={15} className="text-center py-10 text-gray-400">
                    Loading…
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="text-center py-10 text-gray-400">
                    No plans found.
                  </td>
                </tr>
              ) : (
                pageRows.map((p, i) => (
                  <tr
                    key={p.id}
                    className="border-t hover:bg-gray-50 transition"
                  >
                    <td className="px-4 py-3 text-gray-500">
                      {(page - 1) * limit + i + 1}
                    </td>
                    {visibleColumns.metal && (
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${p.metalType === "gold" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}
                        >
                          {p.metalType}
                        </span>
                      </td>
                    )}
                    {visibleColumns.planName && (
                      <td className="px-4 py-3 font-medium">{p.planName}</td>
                    )}
                    {visibleColumns.planMode && (
                      <td className="px-4 py-3 capitalize">
                        {p.planType === "subscription"
                          ? "Cash"
                          : p.planMode || "amount"}
                      </td>
                    )}
                    {visibleColumns.period && (
                      <td className="px-4 py-3 text-gray-600">
                        {periodLabel(p)}
                      </td>
                    )}
                    {visibleColumns.amountFrom && (
                      <td className="px-4 py-3">
                        ₹{formatMoney(p.amountFrom)}
                      </td>
                    )}
                    {visibleColumns.amountTo && (
                      <td className="px-4 py-3">₹{formatMoney(p.amountTo)}</td>
                    )}
                    {visibleColumns.quickAmounts && (
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {Array.isArray(p.quickAmounts)
                          ? p.quickAmounts.join(", ")
                          : p.quickAmounts}
                      </td>
                    )}
                    {visibleColumns.weightFrom && (
                      <td className="px-4 py-3">
                        {p.planMode === "weight" || p.planMode === "all"
                          ? `${formatWeight(p.weightFrom)}g`
                          : "—"}
                      </td>
                    )}
                    {visibleColumns.weightTo && (
                      <td className="px-4 py-3">
                        {p.planMode === "weight" || p.planMode === "all"
                          ? `${formatWeight(p.weightTo)}g`
                          : "—"}
                      </td>
                    )}
                    {visibleColumns.quickWeights && (
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {(p.planMode === "weight" || p.planMode === "all") &&
                        Array.isArray(p.quickWeights) &&
                        p.quickWeights.length > 0
                          ? p.quickWeights.join(", ")
                          : "—"}
                      </td>
                    )}
                    {visibleColumns.purities && (
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {Array.isArray(p.purities) &&
                          p.purities.length > 0 ? (
                            p.purities.map((purity, index) => {
                              const karat =
                                typeof purity === "object" && purity !== null
                                  ? purity.karat
                                  : purity;

                              return (
                                <span
                                  key={karat || index}
                                  className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-100 text-green-800 border border-green-200"
                                >
                                  {karat}
                                </span>
                              );
                            })
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </div>
                      </td>
                    )}
                    {visibleColumns.createdAt && (
                      <td className="px-4 py-3 text-xs text-gray-400">
                        {formatDateTime(p.createdAt)}
                      </td>
                    )}
                    {/* STATUS COLUMN WITH TOGGLE SWITCH (Matching Purity UI) */}
                    {visibleColumns.status && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            onClick={() =>
                              isAdmin || canEdit ? handleToggleStatus(p) : null
                            }
                            disabled={!isAdmin && !canEdit}
                            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-green-500/40
          ${p.status === "published" ? "bg-green-600" : "bg-gray-300"}
          ${!isAdmin && !canEdit ? "cursor-not-allowed opacity-60" : "cursor-pointer"}
        `}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${p.status === "published" ? "translate-x-5" : "translate-x-0"}`}
                            />
                          </button>
                          <span
                            className={`text-xs font-medium ${p.status === "published" ? "text-green-700" : "text-gray-400"}`}
                          >
                            {p.status === "published"
                              ? "Published"
                              : "Unpublished"}
                          </span>
                        </div>
                      </td>
                    )}

                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {(isAdmin || canEdit) && (
                          <button
                            onClick={() => openEdit(p)}
                            className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition"
                          >
                            <Edit3 size={15} />
                          </button>
                        )}
                        {(isAdmin || canDelete) && (
                          <button
                            onClick={() => handleDelete(p.id)}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 transition"
                          >
                            <Trash2 size={15} />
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

      <PlanModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedPlan}
        onSuccess={fetchPlans}
      />
    </>
  );
}
