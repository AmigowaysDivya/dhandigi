import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Loader2,
  Search,
  Smartphone,
  X,
  Mail,
  MessageCircle,
  Globe,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { format } from "date-fns";

import { GetbaseUrl_Url } from "../../api/Urls";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import NotificationComposerModal from "./NotificationComposerModal";
import { usePermissions } from "../../utils/usePermissions";
const TABS = [
  {
    key: "sms",
    label: "SMS",
    icon: MessageCircle,
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    icon: MessageCircle,
  },
  {
    key: "email",
    label: "Email",
    icon: Mail,
  },
  {
    key: "mobilePush",
    label: "Mobile Push",
    icon: Smartphone,
  },
  {
    key: "webPush",
    label: "Web Push",
    icon: Globe,
  },
];

const STATUS_OPTIONS = [
  {
    value: "",
    label: "All Status",
  },
  {
    value: "success",
    label: "Success",
  },
  {
    value: "failed",
    label: "Failed",
  },
];

const TEMPLATE_TYPE_OPTIONS = [
  {
    value: "",
    label: "All Template Types",
  },
  {
    value: "AUTOMATED",
    label: "Automated",
  },
  {
    value: "DYNAMIC",
    label: "Dynamic",
  },
];

const APPLICATION_TYPES = [
  {
    value: "",
    label: "All Applications",
  },
  {
    value: "customer_application",
    label: "Customer Application",
  },
  {
    value: "customer_website",
    label: "Customer Website",
  },
  {
    value: "collection_application",
    label: "Collection Application",
  },
  {
    value: "store_application",
    label: "Store Application",
  },
  {
    value: "marketing_application",
    label: "Marketing Application",
  },
  {
    value: "digigold_admin_panel",
    label: "DigiGold Admin Panel",
  },
];

const NotificationLogPage = () => {
  const [searchParams] = useSearchParams();

   const { canView, canAdd, isAdmin } =
    usePermissions("Notification Management - Notifications");

  const showView = isAdmin || canView;
  const showAdd = isAdmin || canAdd;

  const token = localStorage.getItem("token");

  const [activeTab, setActiveTab] = useState(searchParams.get("channel") || "sms");

  const [logs, setLogs] = useState([]);

  const [loading, setLoading] = useState(false);

  const [selectedLog, setSelectedLog] = useState(null);

  const [composerOpen, setComposerOpen] = useState(false);

  const [types, setTypes] = useState([]);

  const [filters, setFilters] = useState({
    search: "",
    fromDate: undefined,
    toDate: undefined,
    status: "",
    type: "",
    templateType: searchParams.get("templateType") || "",
    templateName: searchParams.get("templateName") || "",
    applicationType: "",
  });

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    total_pages: 0,
    has_next: false,
    has_previous: false,
  });

  const searchTimerRef = useRef(null);

  // ---------------------------------------------------------
  // Date format
  // ---------------------------------------------------------

  const formatApiDate = (date) => {
    if (!date) return "";

    try {
      return format(new Date(date), "yyyy-MM-dd");
    } catch {
      return "";
    }
  };

  // ---------------------------------------------------------
  // Display date
  // ---------------------------------------------------------

  const formatDateTime = (date) => { return formatSystemDate(date, "-"); };

  // ---------------------------------------------------------
  // Fetch notification types
  // ---------------------------------------------------------

  const fetchTypes = async (channel) => {
     if (!showView) return;
    try {
      const response = await fetch(GetbaseUrl_Url("notification-log/types"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          channel,
        }),
      });

      if (response.status === 401) {
        localStorage.clear();
        window.location.href = "/login";
        return;
      }

      const result = await response.json();

      if (!result.status) {
        toast.error(result.message || "Failed to fetch notification types");
        return;
      }

      setTypes(result.data?.types || []);
    } catch (error) {
      console.error("Notification types error:", error);

      toast.error("Failed to load notification types");
    }
  };

  // ---------------------------------------------------------
  // Fetch logs
  // ---------------------------------------------------------

  const fetchLogs = async (
    page = 1,
    customFilters = filters,
    channel = activeTab,
  ) => {
     if (!showView) return;
    try {
      setLoading(true);

      const response = await fetch(GetbaseUrl_Url("notification-log/list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          channel,

          page,

          limit: pagination.limit,

          search: customFilters.search?.trim() || "",

          fromDate: formatApiDate(customFilters.fromDate),

          toDate: formatApiDate(customFilters.toDate),

          status: customFilters.status || "",

          type: customFilters.type || "",

          templateType: customFilters.templateType || "",

          templateName: customFilters.templateName || "",

          applicationType: customFilters.applicationType || "",
        }),
      });

      if (response.status === 401) {
        localStorage.clear();
        window.location.href = "/login";
        return;
      }

      const result = await response.json();

      if (!result.status) {
        toast.error(result.message || "Failed to fetch notification logs");
        return;
      }

      setLogs(result.data?.logs || []);

      setPagination((prev) => ({
        ...prev,
        ...(result.data?.pagination || {}),
      }));
    } catch (error) {
      console.error("Notification logs error:", error);

      toast.error("Failed to load notification logs");
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------
  // Initial
  // ---------------------------------------------------------

  useEffect(() => {
    fetchLogs(1, filters, activeTab);

    fetchTypes(activeTab);
  }, [activeTab]);

  console.log("Logs: ", logs);

  // ---------------------------------------------------------
  // Cleanup
  // ---------------------------------------------------------

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  // ---------------------------------------------------------
  // Tab change
  // ---------------------------------------------------------

  const handleTabChange = (tab) => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }

    setActiveTab(tab);

    const emptyFilters = {
      search: "",
      fromDate: undefined,
      toDate: undefined,
      status: "",
      type: "",
      templateType: "",
      applicationType: "",
    };

    setFilters(emptyFilters);

    setPagination((prev) => ({
      ...prev,
      page: 1,
    }));
  };

  // ---------------------------------------------------------
  // Search
  // ---------------------------------------------------------

  const handleSearchChange = (value) => {
    const updatedFilters = {
      ...filters,
      search: value,
    };

    setFilters(updatedFilters);

    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }

    searchTimerRef.current = setTimeout(() => {
      fetchLogs(1, updatedFilters, activeTab);
    }, 400);
  };

  // ---------------------------------------------------------
  // Status
  // ---------------------------------------------------------

  const handleStatusChange = (value) => {
    const updatedFilters = {
      ...filters,
      status: value,
    };

    setFilters(updatedFilters);

    fetchLogs(1, updatedFilters, activeTab);
  };

  // ---------------------------------------------------------
  // Type
  // ---------------------------------------------------------

  const handleTypeChange = (value) => {
    const updatedFilters = {
      ...filters,
      type: value,
    };

    setFilters(updatedFilters);

    fetchLogs(1, updatedFilters, activeTab);
  };

  // ---------------------------------------------------------
  // Template Type
  // ---------------------------------------------------------

  const handleTemplateTypeChange = (value) => {
    const updatedFilters = {
      ...filters,
      templateType: value,
    };

    setFilters(updatedFilters);

    fetchLogs(1, updatedFilters, activeTab);
  };

  // ---------------------------------------------------------
  // Application
  // ---------------------------------------------------------

  const handleApplicationChange = (value) => {
    const updatedFilters = {
      ...filters,
      applicationType: value,
    };

    setFilters(updatedFilters);

    fetchLogs(1, updatedFilters, activeTab);
  };

  // ---------------------------------------------------------
  // Date
  // ---------------------------------------------------------

  const handleDateRangeApply = ({ from, to }) => {
    const updatedFilters = {
      ...filters,
      fromDate: from,
      toDate: to,
    };

    setFilters(updatedFilters);

    fetchLogs(1, updatedFilters, activeTab);
  };

  // ---------------------------------------------------------
  // Reset
  // ---------------------------------------------------------

  const clearFilters = () => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }

    const emptyFilters = {
      search: "",
      fromDate: undefined,
      toDate: undefined,
      status: "",
      type: "",
      templateType: "",
      applicationType: "",
    };

    setFilters(emptyFilters);

    fetchLogs(1, emptyFilters, activeTab);
  };

  // ---------------------------------------------------------
  // Status badge
  // ---------------------------------------------------------

  const getStatusClass = (status) => {
    const value = String(status || "").toLowerCase();

    if (value === "success") {
      return "border-green-200 bg-green-50 text-green-700";
    }

    if (value === "failed") {
      return "border-red-200 bg-red-50 text-red-700";
    }

    return "border-gray-200 bg-gray-50 text-gray-600";
  };

  // ---------------------------------------------------------
  // Parse JSON
  // ---------------------------------------------------------

  const parseJson = (value) => {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    if (typeof value === "object") {
      return value;
    }

    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  };

  // ---------------------------------------------------------
  // Pretty JSON
  // ---------------------------------------------------------

  const renderJson = (value) => {
    const parsed = parseJson(value);

    if (parsed === null) {
      return "-";
    }

    if (typeof parsed === "object") {
      return JSON.stringify(parsed, null, 2);
    }

    return String(parsed);
  };

  // ---------------------------------------------------------
  // Pagination
  // ---------------------------------------------------------

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > pagination.total_pages) {
      return;
    }

    fetchLogs(newPage, filters, activeTab);
  };

  // ---------------------------------------------------------
  // Render
  // ---------------------------------------------------------
 if (!showView) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400">
        You don't have permission to view this page.
      </div>
    );
  }
  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        {/* Left - Heading */}
        <div>
          <h1 className="text-2xl font-semibold text-green-900">
            Notifications
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            View SMS, WhatsApp, email and push notification delivery history.
          </p>
        </div>

        {/* Right - Send Notification */}
        {showAdd && (
        <div>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="
              inline-flex
              items-center
              gap-2
              rounded-lg
              border
              border-green-700
              bg-green-700
              px-5
              py-2.5
              text-sm
              font-semibold
              text-white
              shadow-sm
              transition-all
              duration-200
              hover:border-green-800
              hover:bg-green-800
              hover:shadow-md
              focus:outline-none
              focus:ring-2
              focus:ring-green-500
              focus:ring-offset-2
              active:scale-[0.98]
            "
          >
            Send Notification
          </button>
        </div>
        )}
      </div>

      {/* Tabs */}
      <div className="rounded-2xl border border-gray-200 bg-white p-2 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;

            const active = activeTab === tab.key;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
                className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-green-700 text-white shadow-sm"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                <Icon size={17} />

                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      {/* Filters */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-[280px]">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={filters.search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search type, user ID, content..."
              className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-3 text-sm outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>

          {/* Date */}
          <div className="w-[145px]">
            <AdvancedDateRangePicker
              fromDate={filters.fromDate}
              toDate={filters.toDate}
              onApply={handleDateRangeApply}
            />
          </div>

          {/* Status */}
          <div className="w-[180px]">
            <select
              value={filters.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              {STATUS_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {/* Template Type */}
          <div className="w-[180px]">
            <select
              value={filters.templateType}
              onChange={(e) => handleTemplateTypeChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              {TEMPLATE_TYPE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {/* Type */}
          <div className="w-[230px]">
            <select
              value={filters.type}
              onChange={(e) => handleTypeChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              <option value="">All Template Names</option>

              {types.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          {/* Application */}
          <div className="w-[210px]">
            <select
              value={filters.applicationType}
              onChange={(e) => handleApplicationChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              {APPLICATION_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {/* Reset */}
          <button
            type="button"
            onClick={clearFilters}
            className="h-10 rounded-xl border border-gray-200 px-4 text-sm font-medium text-gray-600 transition hover:bg-gray-50"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px]">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Date & Time
                </th>

                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  User
                </th>

                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Recipient
                </th>

                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Type
                </th>

                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  OTP
                </th>

                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Status
                </th>

                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Application
                </th>

                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Content
                </th>

                <th className="px-5 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Action
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-14 text-center">
                    <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
                      <Loader2 size={20} className="animate-spin" />
                      Loading notification logs...
                    </div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-14 text-center">
                    <div className="flex flex-col items-center justify-center">
                      <FileText size={38} className="text-gray-300" />

                      <p className="mt-3 text-sm font-medium text-gray-600">
                        No notification logs found
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Try changing your filters.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                logs.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-gray-100 last:border-0 hover:bg-gray-50"
                  >
                    <td className="px-5 py-4 text-sm text-gray-600">
                      {formatDateTime(item.createdAt)}
                    </td>

                    <td className="px-5 py-4">
                      {item.user ? (
                        <div className="flex items-center gap-3">
                          {item.user.profilePicture ? (
                            <img
                              src={item.user.profilePicture}
                              alt={item.user.fullName || "Customer"}
                              className="h-9 w-9 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-green-100 text-sm font-semibold text-green-700">
                              {String(item.user.fullName || "U")
                                .charAt(0)
                                .toUpperCase()}
                            </div>
                          )}

                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-gray-800">
                              {item.user.fullName || "-"}
                            </p>

                            <p className="truncate text-xs text-gray-500">
                              {formatPhoneNumber(item.user, "-")}
                            </p>

                            {item.user.email && (
                              <p className="truncate text-xs text-gray-400">
                                {item.user.email}
                              </p>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-sm text-gray-400">
                          System / Unknown
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-600">
                      {item.recipient || "-"}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
                        {item.notificationType || "-"}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-sm font-mono text-gray-700">
                      {item.otp || "-"}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusClass(
                          item.notificationStatus,
                        )}`}
                      >
                        {item.notificationStatus || "-"}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-600">
                      {item.applicationType || "-"}
                    </td>

                    <td className="max-w-[300px] px-5 py-4">
                      <div className="truncate text-sm text-gray-600">
                        {item.notificationContent || "-"}
                      </div>
                    </td>

                    <td className="px-5 py-4 text-center">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(item)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition hover:border-green-200 hover:bg-green-50 hover:text-green-600"
                        title="View details"
                      >
                        <Eye size={17} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-5 py-4">
            <div className="text-sm text-gray-500">
              Showing{" "}
              <span className="font-medium text-gray-700">
                {(pagination.page - 1) * pagination.limit + 1}
              </span>{" "}
              to{" "}
              <span className="font-medium text-gray-700">
                {Math.min(pagination.page * pagination.limit, pagination.total)}
              </span>{" "}
              of{" "}
              <span className="font-medium text-gray-700">
                {pagination.total}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!pagination.has_previous || loading}
                onClick={() => handlePageChange(pagination.page - 1)}
                className="flex h-9 items-center gap-1 rounded-lg border border-gray-200 px-3 text-sm text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} />
                Previous
              </button>

              <div className="flex h-9 items-center rounded-lg bg-green-50 px-3 text-sm font-medium text-green-700">
                {pagination.page} / {pagination.total_pages}
              </div>

              <button
                type="button"
                disabled={!pagination.has_next || loading}
                onClick={() => handlePageChange(pagination.page + 1)}
                className="flex h-9 items-center gap-1 rounded-lg border border-gray-200 px-3 text-sm text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* View Modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  Notification Details
                </h2>

                <p className="mt-0.5 text-xs text-gray-500">
                  #{selectedLog.id}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="max-h-[calc(90vh-80px)] overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <DetailItem
                  label="Notification Type"
                  value={selectedLog.notificationType}
                />

                <DetailItem
                  label="Recipient"
                  value={selectedLog.recipient}
                />

                <DetailItem
                  label="Status"
                  value={selectedLog.notificationStatus}
                  valueClass={getStatusClass(selectedLog.notificationStatus)}
                  badge
                />

                <DetailItem label="OTP" value={selectedLog.otp} />

                <div className="rounded-xl border border-gray-200 bg-white p-4 md:col-span-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                    Customer
                  </p>

                  {selectedLog.user ? (
                    <div className="mt-3 flex items-center gap-4">
                      {selectedLog.user.profilePicture ? (
                        <img
                          src={selectedLog.user.profilePicture}
                          alt={selectedLog.user.fullName || "Customer"}
                          className="h-14 w-14 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-lg font-semibold text-green-700">
                          {String(selectedLog.user.fullName || "U")
                            .charAt(0)
                            .toUpperCase()}
                        </div>
                      )}

                      <div>
                        <p className="text-base font-semibold text-gray-900">
                          {selectedLog.user.fullName || "-"}
                        </p>

                        <p className="mt-1 text-sm text-gray-600">
                          {formatPhoneNumber(selectedLog.user, "-")}
                        </p>

                        <p className="mt-0.5 text-sm text-gray-500">
                          {selectedLog.user.email || "-"}
                        </p>

                        <p className="mt-0.5 text-xs text-gray-400">
                          User ID: {selectedLog.user.id}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-gray-400">
                      System notification / customer not found
                    </p>
                  )}
                </div>

                <DetailItem
                  label="Application"
                  value={selectedLog.applicationType}
                />

                <DetailItem
                  label="Created At"
                  value={formatDateTime(selectedLog.createdAt)}
                />
              </div>

              {/* Notification Content */}
              <div className="mt-6">
                <h3 className="mb-2 text-sm font-semibold text-gray-800">
                  Notification Content
                </h3>

                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <pre className="whitespace-pre-wrap break-words text-sm leading-6 text-gray-700">
                    {renderJson(selectedLog.notificationContent)}
                  </pre>
                </div>
              </div>

              {/* API Response */}
              <div className="mt-6">
                <h3 className="mb-2 text-sm font-semibold text-gray-800">
                  API Response
                </h3>

                <div className="overflow-x-auto rounded-xl border border-gray-200 bg-gray-950 p-4">
                  <pre className="whitespace-pre-wrap break-words text-xs leading-6 text-gray-100">
                    {renderJson(selectedLog.apiResponse)}
                  </pre>
                </div>
              </div>

              {/* Source */}
              <div className="mt-6">
                <h3 className="mb-2 text-sm font-semibold text-gray-800">
                  Source
                </h3>

                <div className="overflow-x-auto rounded-xl border border-gray-200 bg-gray-950 p-4">
                  <pre className="whitespace-pre-wrap break-words text-xs leading-6 text-gray-100">
                    {renderJson(selectedLog.source)}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {composerOpen && (
        <NotificationComposerModal onClose={() => setComposerOpen(false)} />
      )}
    </div>
  );
};

// ---------------------------------------------------------
// Detail item
// ---------------------------------------------------------

const DetailItem = ({ label, value, badge = false, valueClass = "" }) => {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
        {label}
      </p>

      {badge ? (
        <div className="mt-2">
          <span
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${valueClass}`}
          >
            {value || "-"}
          </span>
        </div>
      ) : (
        <p className="mt-2 break-words text-sm font-medium text-gray-800">
          {value ?? "-"}
        </p>
      )}
    </div>
  );
};

export default NotificationLogPage;
