import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Loader2,
  Monitor,
  Search,
  Smartphone,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { format } from "date-fns";
import { GetbaseUrl_Url } from "../../api/Urls";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";

const CustomerLogs = ({ userId }) => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState(null);

  const [filters, setFilters] = useState({
    search: "",
    source: "",
    activity: "",
    fromDate: undefined,
    toDate: undefined,
  });

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    total_pages: 0,
    has_next: false,
  });

  const searchTimerRef = useRef(null);

  const token = localStorage.getItem("token");

  // ----------------------------------------
  // Convert Date -> yyyy-MM-dd
  // ----------------------------------------
  const formatApiDate = (date) => {
    if (!date) return "";

    try {
      return format(new Date(date), "yyyy-MM-dd");
    } catch {
      return "";
    }
  };

  // ----------------------------------------
  // Fetch Logs
  // ----------------------------------------
  const fetchLogs = async (page = 1, customFilters = filters) => {
    try {
      setLoading(true);

      const response = await fetch(GetbaseUrl_Url("customer/logs"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          user_id: userId,
          page,
          limit: pagination.limit,

          search: customFilters.search?.trim() || "",

          source: customFilters.source || "",

          activity: customFilters.activity || "",

          fromDate: formatApiDate(customFilters.fromDate),

          toDate: formatApiDate(customFilters.toDate),
        }),
      });

      if (response.status === 401) {
        localStorage.clear();
        window.location.href = "/login";
        return;
      }

      const result = await response.json();

      console.log("Customer Logs Result:", result);

      if (!result.status) {
        toast.error(result.message || "Failed to fetch logs");
        return;
      }

      setLogs(result.data?.logs || []);

      setPagination((prev) => ({
        ...prev,
        ...(result.data?.pagination || {}),
      }));
    } catch (error) {
      console.error("Customer logs error:", error);

      toast.error("Failed to load customer logs");
    } finally {
      setLoading(false);
    }
  };

  console.log("Customer logs: ", logs);

  // ----------------------------------------
  // Initial Load
  // ----------------------------------------
  useEffect(() => {
    if (userId) {
      fetchLogs(1);
    }
  }, [userId]);

  // ----------------------------------------
  // Cleanup Search Timer
  // ----------------------------------------
  useEffect(() => {
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  // ----------------------------------------
  // Search Change
  // Debounced API call
  // ----------------------------------------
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
      fetchLogs(1, updatedFilters);
    }, 400);
  };

  // ----------------------------------------
  // Source Change
  // Immediate API call
  // ----------------------------------------
  const handleSourceChange = (value) => {
    const updatedFilters = {
      ...filters,
      source: value,
    };

    setFilters(updatedFilters);
    fetchLogs(1, updatedFilters);
  };

  // ----------------------------------------
  // Activity Change
  // Immediate API call
  // ----------------------------------------
  const handleActivityChange = (value) => {
    const updatedFilters = {
      ...filters,
      activity: value,
    };

    setFilters(updatedFilters);
    fetchLogs(1, updatedFilters);
  };

  // ----------------------------------------
  // Date Range Apply
  // Immediate API call
  // ----------------------------------------
  const handleDateRangeApply = ({ from, to }) => {
    const updatedFilters = {
      ...filters,
      fromDate: from,
      toDate: to,
    };

    setFilters(updatedFilters);
    fetchLogs(1, updatedFilters);
  };

  // ----------------------------------------
  // Clear Filters
  // ----------------------------------------
  const clearFilters = () => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }

    const emptyFilters = {
      search: "",
      source: "",
      activity: "",
      fromDate: undefined,
      toDate: undefined,
    };

    setFilters(emptyFilters);

    fetchLogs(1, emptyFilters);
  };

  // ----------------------------------------
  // Parse Source
  // ----------------------------------------
  const parseSource = (source) => {
    if (!source) return {};

    if (typeof source === "object") {
      return source;
    }

    try {
      return JSON.parse(source);
    } catch {
      return {};
    }
  };

  // ----------------------------------------
  // Activity Label
  // ----------------------------------------
  const getActivityLabel = (item) => {
    return (
      item.activity ||
      item.activityType ||
      item.activity_type ||
      item.action ||
      item.title ||
      "-"
    );
  };

  // ----------------------------------------
  // Activity Color
  // ----------------------------------------
  const getActivityColor = (activity) => {
    const value = String(activity || "").toUpperCase();

    if (value.includes("CREATE") || value.includes("ADD")) {
      return "border-blue-100 bg-blue-50 text-blue-700";
    }

    if (value.includes("UPDATE") || value.includes("EDIT")) {
      return "border-amber-100 bg-amber-50 text-amber-700";
    }

    if (value.includes("DELETE") || value.includes("REMOVE")) {
      return "border-red-100 bg-red-50 text-red-700";
    }

    if (value.includes("LOGIN")) {
      return "border-green-100 bg-green-50 text-green-700";
    }

    if (value.includes("LOGOUT")) {
      return "border-gray-200 bg-gray-50 text-gray-700";
    }

    if (value.includes("PAYMENT")) {
      return "border-purple-100 bg-purple-50 text-purple-700";
    }

    return "border-gray-200 bg-gray-50 text-gray-700";
  };

  // ----------------------------------------
  // Device Icon
  // ----------------------------------------
  const getDeviceIcon = (source) => {
    const data = parseSource(source);

    const deviceType = data.device_type || data.deviceType || "";

    const deviceModel = data.device_model || data.deviceModel || "";

    const platform = data.platform || "";

    const isDesktop =
      String(deviceType).toLowerCase().includes("desktop") ||
      String(deviceModel).toLowerCase().includes("desktop") ||
      String(platform).toLowerCase().includes("windows") ||
      String(platform).toLowerCase().includes("mac") ||
      String(platform).toLowerCase().includes("linux");

    return isDesktop ? (
      <Monitor size={16} className="text-gray-600" />
    ) : (
      <Smartphone size={16} className="text-gray-600" />
    );
  };

  // ----------------------------------------
  // Source Summary
  // ----------------------------------------
  const getSourceSummary = (source) => {
    const data = parseSource(source);

    const deviceModel = data.device_model || data.deviceModel;

    const platform = data.platform;

    const browser = data.browser;

    const parts = [
      deviceModel && deviceModel !== "null" ? deviceModel : null,

      platform && platform !== "null" ? platform : null,

      browser && browser !== "null" ? browser : null,
    ].filter(Boolean);

    if (parts.length > 0) {
      return parts.join(" • ");
    }

    return "Device information";
  };

  // ----------------------------------------
  // IPv4
  // ----------------------------------------
  const getIPv4 = (item) => {
    const source = parseSource(item.source);

    return item.ipV4 || item.ip_v4 || source.ip_v4 || source.ipV4 || "-";
  };

  // ----------------------------------------
  // IPv6
  // ----------------------------------------
  const getIPv6 = (item) => {
    const source = parseSource(item.source);

    return item.ipV6 || item.ip_v6 || source.ip_v6 || source.ipV6 || "-";
  };

  // ----------------------------------------
  // Get Raw Date
  // ----------------------------------------
  const getRawDate = (item) => {
    return (
      item.createdAt ||
      item.created_at ||
      item.created ||
      item.timestamp ||
      item.logDate ||
      item.log_date ||
      item.date ||
      item.updatedAt ||
      item.updated_at ||
      null
    );
  };

  // ----------------------------------------
  // Format Date
  // ----------------------------------------
  const formatDate = (item) => { return formatSystemDate(getRawDate(item), "-"); };

  // ----------------------------------------
  // Format Time
  // ----------------------------------------
  const formatTime = (item) => {
    const rawDate = getRawDate(item);

    if (!rawDate) {
      return "-";
    }

    const date = new Date(rawDate);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  // ----------------------------------------
  // Open Device Modal
  // ----------------------------------------
  const openDeviceModal = (source, item) => {
    const sourceData = parseSource(source);

    setSelectedDevice({
      ...sourceData,

      ipV4: item.ipV4 || item.ip_v4 || sourceData.ip_v4 || sourceData.ipV4,

      ipV6: item.ipV6 || item.ip_v6 || sourceData.ip_v6 || sourceData.ipV6,

      activity: item.activity || item.activityType || item.action,

      logDate: getRawDate(item),
    });
  };

  return (
    <div className="space-y-4">
      {/* -------------------------------- */}
      {/* Filters */}
      {/* -------------------------------- */}
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <Search size={16} className="text-gray-500" />

          <h3 className="text-sm font-semibold text-gray-800">Filter Logs</h3>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[minmax(220px,1fr)_150px_160px_250px_auto]">
          {/* Search */}
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={filters.search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search logs..."
              className="h-10 w-full rounded-lg border border-gray-300 pl-9 pr-3 text-sm outline-none transition focus:border-green-600 focus:ring-1 focus:ring-green-100"
            />
          </div>

          {/* Source */}
          <select
            value={filters.source}
            onChange={(e) => handleSourceChange(e.target.value)}
            className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none transition focus:border-green-600 focus:ring-1 focus:ring-green-100"
          >
            <option value="">All Sources</option>

            <option value="APP">APP</option>

            <option value="ADMIN_PANEL">ADMIN PANEL</option>

            <option value="WEBSITE">WEBSITE</option>
          </select>

          {/* Activity */}
          <select
            value={filters.activity}
            onChange={(e) => handleActivityChange(e.target.value)}
            className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none transition focus:border-green-600 focus:ring-1 focus:ring-green-100"
          >
            <option value="">All Activities</option>

            <option value="LOGIN">LOGIN</option>

            <option value="LOGOUT">LOGOUT</option>
          </select>

          {/* Advanced Date Picker */}
          <AdvancedDateRangePicker
            defaultFrom={filters.fromDate}
            defaultTo={filters.toDate}
            onApply={handleDateRangeApply}
          />

          {/* Clear */}
          <button
            type="button"
            onClick={clearFilters}
            className="h-10 rounded-lg border border-gray-300 px-5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
          >
            Clear
          </button>
        </div>
      </div>

      {/* -------------------------------- */}
      {/* Logs Table */}
      {/* -------------------------------- */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-green-50 p-2">
              <FileText size={18} className="text-green-700" />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-800">
                Customer Logs
              </h3>

              <p className="text-xs text-gray-500">
                Customer login and system activity logs
              </p>
            </div>
          </div>

          {pagination.total > 0 && (
            <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
              {pagination.total} Records
            </span>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px]">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="w-14 px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                  #
                </th>

                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                  Activity
                </th>

                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                  Source
                </th>

                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                  Device
                </th>

                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                  Date & Time
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-14 text-center">
                    <Loader2
                      size={25}
                      className="mx-auto animate-spin text-green-700"
                    />

                    <p className="mt-2 text-xs text-gray-500">
                      Loading logs...
                    </p>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-14 text-center">
                    <FileText size={32} className="mx-auto text-gray-300" />

                    <p className="mt-2 text-sm font-medium text-gray-500">
                      No logs found
                    </p>

                    <p className="mt-1 text-xs text-gray-400">
                      Customer logs will appear here
                    </p>
                  </td>
                </tr>
              ) : (
                logs.map((item, index) => {
                  const activityLabel = getActivityLabel(item);

                  return (
                    <tr
                      key={item.id || item.logId || index}
                      className="transition hover:bg-gray-50"
                    >
                      {/* # */}
                      <td className="px-5 py-4 text-sm text-gray-500">
                        {(pagination.page - 1) * pagination.limit + index + 1}
                      </td>

                      {/* Activity */}
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-md border px-2.5 py-1 text-[11px] font-bold tracking-wide ${getActivityColor(
                            activityLabel,
                          )}`}
                        >
                          {activityLabel}
                        </span>
                      </td>

                      {/* Source */}
                      <td className="px-4 py-4">
                        <span className="inline-flex rounded-md bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-700">
                          {item.source &&
                          typeof item.source === "string" &&
                          !item.source.startsWith("{")
                            ? item.source
                            : "DEVICE"}
                        </span>
                      </td>

                      {/* Device */}
                      <td className="px-4 py-4">
                        <div className="flex min-w-[250px] items-center gap-3">
                          <div className="rounded-lg bg-gray-100 p-2">
                            {getDeviceIcon(item.source)}
                          </div>

                          <div className="min-w-0">
                            <p className="max-w-[230px] truncate text-xs font-medium text-gray-700">
                              {getSourceSummary(item.source)}
                            </p>

                            <button
                              type="button"
                              onClick={() => openDeviceModal(item.source, item)}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-green-700 transition hover:text-green-900 hover:underline"
                            >
                              <Eye size={12} />
                              View device information
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* Date & Time */}
                      <td className="px-4 py-4">
                        <div className="whitespace-nowrap">
                          <p className="text-xs font-semibold text-gray-700">
                            {formatDate(item)}
                          </p>

                          <p className="mt-1 text-[11px] text-gray-400">
                            {formatTime(item)}
                          </p>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.total > 0 && (
          <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-gray-500">
              Showing{" "}
              <span className="font-semibold text-gray-700">
                {(pagination.page - 1) * pagination.limit + 1}
              </span>{" "}
              to{" "}
              <span className="font-semibold text-gray-700">
                {Math.min(pagination.page * pagination.limit, pagination.total)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-gray-700">
                {pagination.total}
              </span>
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={pagination.page <= 1 || loading}
                onClick={() => fetchLogs(pagination.page - 1)}
                className="rounded-md border border-gray-300 p-1.5 text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>

              <span className="text-xs font-medium text-gray-600">
                Page {pagination.page} of {pagination.total_pages || 1}
              </span>

              <button
                type="button"
                disabled={!pagination.has_next || loading}
                onClick={() => fetchLogs(pagination.page + 1)}
                className="rounded-md border border-gray-300 p-1.5 text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* -------------------------------- */}
      {/* Device Information Modal */}
      {/* -------------------------------- */}
      {selectedDevice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedDevice(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-green-50 p-2">
                  <Smartphone size={19} className="text-green-700" />
                </div>

                <div>
                  <h3 className="text-base font-semibold text-gray-800">
                    Device Information
                  </h3>

                  <p className="text-xs text-gray-500">
                    Complete device, browser and network details
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDevice(null)}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
              >
                <X size={19} />
              </button>
            </div>

            {/* Body */}
            <div className="max-h-[calc(90vh-145px)] overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <DeviceInfoItem
                  label="Activity"
                  value={selectedDevice.activity}
                />

                <DeviceInfoItem
                  label="Device ID"
                  value={selectedDevice.deviceId}
                />

                <DeviceInfoItem
                  label="Device Model"
                  value={selectedDevice.deviceModel}
                />

                <DeviceInfoItem
                  label="Device Type"
                  value={selectedDevice.deviceType}
                />

                <DeviceInfoItem
                  label="Platform"
                  value={selectedDevice.platform}
                />

                <DeviceInfoItem
                  label="Operating System"
                  value={selectedDevice.osVersion}
                />

                <DeviceInfoItem
                  label="Browser"
                  value={selectedDevice.browser}
                />

                <DeviceInfoItem
                  label="Browser Version"
                  value={selectedDevice.browserVersion}
                />

                <DeviceInfoItem
                  label="App Version"
                  value={selectedDevice.appVersion}
                />

                <DeviceInfoItem
                  label="IPv4 Address"
                  value={selectedDevice.ipV4}
                />

                <DeviceInfoItem
                  label="IPv6 Address"
                  value={selectedDevice.ipV6}
                />

                <DeviceInfoItem
                  label="Screen Resolution"
                  value={selectedDevice.screenResolution}
                />

                <DeviceInfoItem
                  label="Language"
                  value={selectedDevice.language}
                />

                <DeviceInfoItem
                  label="Timezone"
                  value={selectedDevice.timezone}
                />

                <DeviceInfoItem
                  label="CPU Cores"
                  value={selectedDevice.cpuCores}
                />

                <DeviceInfoItem
                  label="Latitude"
                  value={selectedDevice.latitude}
                />

                <DeviceInfoItem
                  label="Longitude"
                  value={selectedDevice.longitude}
                />

                <DeviceInfoItem
                  label="User Agent"
                  value={selectedDevice.userAgent}
                  fullWidth
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end border-t border-gray-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setSelectedDevice(null)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ----------------------------------------
// Device Info Item
// ----------------------------------------
const DeviceInfoItem = ({ label, value, fullWidth = false }) => {
  const displayValue =
    value !== null &&
    value !== undefined &&
    String(value).trim() !== "" &&
    String(value) !== "null"
      ? value
      : "-";

  return (
    <div
      className={`rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 ${
        fullWidth ? "sm:col-span-2" : ""
      }`}
    >
      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-gray-500">
        {label}
      </p>

      <p
        className={`break-words text-sm font-medium ${
          displayValue === "-" ? "text-gray-400" : "text-gray-800"
        }`}
      >
        {displayValue}
      </p>
    </div>
  );
};

export default CustomerLogs;
