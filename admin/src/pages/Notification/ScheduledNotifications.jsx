import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState, useRef, useCallback } from "react";
import {
  Loader2,
  Eye,
  Search,
  Download,
  ChevronDown,
  FileText,
  Sheet,
  Printer,
  Pencil,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import { usePermissions } from "../../utils/usePermissions";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const EXPORT_HEAD = [
  "S.No",
  "Template Name",
  "Notification Type",
  "Channels",
  "Recipients",
  "Title",
  "Scheduled Date",
  "Status",
  "Created Date",
];

const ScheduledNotificationTable = () => {
  const navigate = useNavigate();
  const { canView, canExcel, canPdf, canPrint, isAdmin, canEdit } =
    usePermissions("Notification Management - Scheduled Notification");

  const showView = isAdmin || canView;
  const showExcel = isAdmin || canExcel;
  const showPdf = isAdmin || canPdf;
  const showPrint = isAdmin || canPrint;
  const showEdit = isAdmin || canEdit;

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  // Search & Pagination
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Date filter
  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  // Sorting
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  // UI
  const [showColumns, setShowColumns] = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [editItem, setEditItem] = useState(null);
  const [newDateTime, setNewDateTime] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editMessage, setEditMessage] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [existingImageUrl, setExistingImageUrl] = useState("");
  const [newImagePreview, setNewImagePreview] = useState("");
  const [imageLoading, setImageLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stoppingId, setStoppingId] = useState(null);

  const columnRef = useRef(null);
  const exportRef = useRef(null);
  const reqId = useRef(0);

  // ------------------------------------------------------------
  // Visible Columns
  // ------------------------------------------------------------

  const [visibleColumns, setVisibleColumns] = useState({
    templateName: true,
    notificationType: true,
    channels: true,
    recipients: true,
    title: true,
    scheduledAt: true,
    status: true,
    createdAt: true,
  });

  const columns = [
    {
      key: "templateName",
      label: "Template Name",
    },
    {
      key: "notificationType",
      label: "Notification Type",
    },
    {
      key: "channels",
      label: "Channels",
    },
    {
      key: "recipients",
      label: "Recipients",
    },
    {
      key: "title",
      label: "Title",
    },
    {
      key: "scheduledAt",
      label: "Scheduled",
    },
    {
      key: "status",
      label: "Status",
    },
    {
      key: "createdAt",
      label: "Created",
    },
  ];

  const visibleCount = Object.values(visibleColumns).filter(Boolean).length;

  const handleColumnToggle = (key) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const toLocalInput = (date) => {
    const d = new Date(new Date(date).getTime() + 5.5 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  };

  const openEdit = (notification) => {
    setEditItem(notification);
    setNewDateTime(toLocalInput(notification.scheduledAt));
    setEditTitle(notification.title || "");
    setEditMessage(notification.message || "");
    setImageFile(null);
    setRemoveImage(false);
    setExistingImageUrl("");
  };

  const closeEdit = () => {
    setEditItem(null);
    setImageFile(null);
    setRemoveImage(false);
  };

  // ------------------------------------------------------------
  // Headers
  // ------------------------------------------------------------

  const getHeaders = () => {
    const token = localStorage.getItem("token");

    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  // ------------------------------------------------------------
  // Date Helpers
  // ------------------------------------------------------------

  const formatDateForApi = (date) => {
    if (!date) return null;

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  const formatDateTime = (date) => { return formatSystemDate(date, "-"); };

  // ------------------------------------------------------------
  // Filter Payload
  // ------------------------------------------------------------

  const getFilterPayload = useCallback(() => {
    return {
      search,
      sortField,
      sortOrder,
      fromDate: formatDateForApi(dateRange.from),
      toDate: formatDateForApi(dateRange.to),
    };
  }, [search, sortField, sortOrder, dateRange]);

  // ------------------------------------------------------------
  // Fetch Scheduled Notifications
  // ------------------------------------------------------------

  const fetchNotifications = useCallback(async () => {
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
      const response = await fetch(
        GetbaseUrl_Url("notification-bulk/scheduled/list"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            page,
            limit,
            ...getFilterPayload(),
          }),
        },
      );

      const result = await response.json();

      if (myId !== reqId.current) return;

      if (response.status === 401) {
        localStorage.clear();
        toast.error("Your session has expired. Please log in again.");
        navigate("/login");
        return;
      }

      if (!response.ok || !result?.status) {
        throw new Error(
          result?.message || "Failed to fetch scheduled notifications.",
        );
      }

      setNotifications(
        Array.isArray(result?.data?.scheduledNotifications)
          ? result.data.scheduledNotifications
          : [],
      );

      setTotalPages(Number(result?.data?.pagination?.totalPages) || 1);

      setTotalCount(Number(result?.data?.pagination?.total) || 0);
    } catch (error) {
      console.error("Fetch scheduled notifications error:", error);

      toast.error(error?.message || "Failed to fetch scheduled notifications.");
    } finally {
      if (myId === reqId.current) {
        setLoading(false);
      }
    }
  }, [page, limit, getFilterPayload, navigate, showView]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    if (!editItem?.hasAttachment) {
      setExistingImageUrl("");
      setImageLoading(false);
      return undefined;
    }

    let active = true;
    let objectUrl;
    setImageLoading(true);
    fetch(
      GetbaseUrl_Url(
        `notification-bulk/scheduled/${editItem.id}/attachment`,
      ),
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
        },
      },
    )
      .then(async (response) => {
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.message || "Failed to load notification image.");
        }
        return response.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setExistingImageUrl(objectUrl);
      })
      .catch((error) => {
        if (active) toast.error(error.message || "Failed to load notification image.");
      })
      .finally(() => {
        if (active) setImageLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [editItem]);

  useEffect(() => {
    if (!imageFile) {
      setNewImagePreview("");
      return undefined;
    }

    const objectUrl = URL.createObjectURL(imageFile);
    setNewImagePreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  // ------------------------------------------------------------
  // Reset Page When Filters Change
  // ------------------------------------------------------------

  useEffect(() => {
    setPage(1);
  }, [search, dateRange, sortField, sortOrder]);

  // ------------------------------------------------------------
  // Sorting
  // ------------------------------------------------------------

  const handleSort = (field) => {
    if (sortField !== field) {
      setSortField(field);
      setSortOrder("asc");
    } else if (sortOrder === "asc") {
      setSortOrder("desc");
    } else {
      setSortField("");
      setSortOrder("");
    }

    setPage(1);
  };

  const SortIcon = ({ field }) => {
    if (sortField !== field) {
      return <span className="text-gray-400">⇅</span>;
    }

    return sortOrder === "asc" ? (
      <span className="text-green-700">▲</span>
    ) : (
      <span className="text-green-700">▼</span>
    );
  };

  // ------------------------------------------------------------
  // Clear Filters
  // ------------------------------------------------------------

  const handleClearFilters = () => {
    setSearch("");

    setDateRange({
      from: null,
      to: null,
    });

    setSortField("");
    setSortOrder("");

    setPage(1);
  };

  // ------------------------------------------------------------
  // Status
  // ------------------------------------------------------------

  const getStatusClass = (status) => {
    switch (String(status || "").toUpperCase()) {
      case "COMPLETED":
        return "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";

      case "SENDING":
        return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";

      case "PENDING":
        return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400";

      case "REJECTED":
      case "FAILED":
        return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";

      case "CANCELLED":
        return "bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300";

      default:
        return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
    }
  };

  // ------------------------------------------------------------
  // Outside Click
  // ------------------------------------------------------------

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

    return () => {
      document.removeEventListener("mousedown", onDown);
    };
  }, []);

  // ------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------

  const getRecipientCount = (notification) => {
    if (Array.isArray(notification?.recipients)) {
      return notification.recipients.length;
    }

    return Number(notification?.recipientCount || 0);
  };

  const getChannels = (notification) => {
    if (!Array.isArray(notification?.channels)) {
      return "-";
    }

    return notification.channels.map((channel) => String(channel)).join(", ");
  };

  const getNotificationType = (notification) => {
    const type = String(notification?.notificationType || "").toUpperCase();

    if (type === "MANUAL_WHATSAPP") {
      return "Manual WhatsApp";
    }

    if (type === "MANUAL_NOTIFICATION") {
      return "Manual Notification";
    }

    if (type === "TEMPLATE_NOTIFICATION") {
      return "Template Notification";
    }

    return notification?.notificationType || "-";
  };

  // ------------------------------------------------------------
  // Range / Export
  // ------------------------------------------------------------

  const rangeLabel = () => {
    const f = formatDate(dateRange.from);
    const t = formatDate(dateRange.to);

    if (f !== "-" && t !== "-") {
      return `${f} to ${t}`;
    }

    if (f !== "-") {
      return `From ${f}`;
    }

    if (t !== "-") {
      return `Till ${t}`;
    }

    return "All dates";
  };

  const fileStamp = () => {
    const f = formatDateForApi(dateRange.from);
    const t = formatDateForApi(dateRange.to);

    if (f && t) return `${f}_to_${t}`;
    if (f) return `from_${f}`;
    if (t) return `till_${t}`;

    return formatDateForApi(new Date());
  };

  // ------------------------------------------------------------
  // Export Row
  // ------------------------------------------------------------

  const getExportRow = (notification, index) => {
    return [
      index + 1,
      notification.templateName || "-",
      getNotificationType(notification),
      getChannels(notification),
      getRecipientCount(notification),
      notification.title || "-",
      formatDateTime(notification.scheduledAt),
      notification.status || "-",
      formatDate(notification.createdAt),
    ];
  };

  // ------------------------------------------------------------
  // Fetch All For Export
  // ------------------------------------------------------------

  const fetchAllForExport = async () => {
    try {
      const response = await fetch(
        GetbaseUrl_Url("notification-bulk/scheduled/list"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            all: true,
            ...getFilterPayload(),
          }),
        },
      );

      const result = await response.json();

      if (
        result?.status &&
        Array.isArray(result?.data?.scheduledNotifications)
      ) {
        return result.data.scheduledNotifications;
      }

      return notifications;
    } catch (error) {
      console.error("Export fetch error:", error);

      return notifications;
    }
  };

  // ------------------------------------------------------------
  // Excel
  // ------------------------------------------------------------

  const exportExcel = (list) => {
    const title = "Scheduled Notifications Report";

    const aoa = [
      [title],
      [`Date Range: ${rangeLabel()}`],
      [`Generated on: ${formatDate(new Date())}`],
      [],
      EXPORT_HEAD,
      ...list.map((notification, index) => getExportRow(notification, index)),
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    ws["!cols"] = [6, 30, 24, 24, 12, 30, 22, 14, 14].map((wch) => ({
      wch,
    }));

    ws["!merges"] = [0, 1, 2].map((r) => ({
      s: {
        r,
        c: 0,
      },
      e: {
        r,
        c: EXPORT_HEAD.length - 1,
      },
    }));

    const wb = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(wb, ws, "Scheduled Notifications");

    XLSX.writeFile(wb, `Scheduled_Notifications_${fileStamp()}.xlsx`);
  };

  // ------------------------------------------------------------
  // PDF
  // ------------------------------------------------------------

  const exportPdf = (list) => {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    doc.setFontSize(16);

    doc.text("Scheduled Notifications Report", 14, 14);

    doc.setFontSize(10);

    doc.text(`Date Range: ${rangeLabel()}`, 14, 21);

    doc.text(`Generated on: ${formatDate(new Date())}`, 14, 27);

    autoTable(doc, {
      startY: 32,
      head: [EXPORT_HEAD],
      body: list.map((notification, index) =>
        getExportRow(notification, index),
      ),
      styles: {
        fontSize: 7,
        cellPadding: 2,
      },
      headStyles: {
        fillColor: [22, 101, 52],
      },
    });

    const pages = doc.internal.getNumberOfPages();

    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();

    doc.setFontSize(8);

    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);

      doc.text(`Page ${i} of ${pages}`, w - 14, h - 6, {
        align: "right",
      });
    }

    doc.save(`Scheduled_Notifications_${fileStamp()}.pdf`);
  };

  // ------------------------------------------------------------
  // Print
  // ------------------------------------------------------------

  const exportPrint = (list) => {
    const rows = list
      .map(
        (notification, index) => `
          <tr>
            ${getExportRow(notification, index)
              .map((value) => `<td>${value ?? "-"}</td>`)
              .join("")}
          </tr>
        `,
      )
      .join("");

    const html = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8">

          <title>Scheduled Notifications Report</title>

          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 20px;
              color: #111;
            }

            h2 {
              margin: 0 0 4px;
              color: #166534;
            }

            p {
              margin: 2px 0;
              font-size: 12px;
              color: #444;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 14px;
              font-size: 10px;
            }

            th {
              background: #166534;
              color: #fff;
              text-align: left;
              padding: 6px;
              border: 1px solid #d1d5db;
            }

            td {
              padding: 6px;
              border: 1px solid #d1d5db;
            }

            tr {
              page-break-inside: avoid;
            }

            thead {
              display: table-header-group;
            }
          </style>
        </head>

        <body>
          <h2>Scheduled Notifications Report</h2>

          <p>
            Date Range: ${rangeLabel()}
          </p>

          <p>
            Generated on: ${formatDate(new Date())}
          </p>

          <table>
            <thead>
              <tr>
                ${EXPORT_HEAD.map((head) => `<th>${head}</th>`).join("")}
              </tr>
            </thead>

            <tbody>
              ${rows}
            </tbody>
          </table>
        </body>
      </html>
    `;

    const w = window.open("", "_blank");

    if (!w) {
      toast.error("Please allow pop-ups to print");
      return;
    }

    w.document.open();
    w.document.write(html);
    w.document.close();

    w.focus();

    setTimeout(() => {
      w.print();
    }, 300);
  };

  // ------------------------------------------------------------
  // Export Handler
  // ------------------------------------------------------------

  const handleExport = async (type) => {
    const allowed = { excel: showExcel, pdf: showPdf, print: showPrint }[type];
    if (!allowed) return toast.error("You don't have permission to export.");
    setExportDropdownOpen(false);
    setExporting(true);

    try {
      const list = await fetchAllForExport();

      if (!list.length) {
        toast.info("No scheduled notifications to export");
        return;
      }

      if (type === "excel") {
        exportExcel(list);
      } else if (type === "pdf") {
        exportPdf(list);
      } else if (type === "print") {
        exportPrint(list);
      }
    } catch (error) {
      console.error("Export error:", error);

      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  const handleUpdate = async () => {
    if (!newDateTime) return toast.error("Select date and time");

    const picked = new Date(`${newDateTime}:00+05:30`);
    if (
      Number.isNaN(picked.getTime()) ||
      picked <= new Date(Date.now() + 2 * 60 * 1000)
    ) {
      return toast.error("Choose a time at least 2 minutes from now");
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("id", editItem.id);
      formData.append("scheduledAt", picked.toISOString());
      formData.append("title", editTitle);
      formData.append("message", editMessage);
      formData.append("removeImage", String(removeImage));
      if (imageFile) formData.append("image", imageFile);

      const res = await fetch(
        GetbaseUrl_Url("notification-bulk/scheduled/update"),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
          },
          body: formData,
        },
      );
      const result = await res.json();
      if (!res.ok || !result?.status)
        throw new Error(result?.message || "Failed to update notification");

      toast.success("Scheduled notification updated");
      closeEdit();
      fetchNotifications();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleStop = async (notification) => {
    const confirmed = await confirmToggle({
      title: "Stop Notification?",
      text: "Are you sure you want to stop this scheduled notification? Delivery already in progress may finish for the current small batch.",
      confirmText: "Stop Notification",
    });
    
    if (!confirmed) return;

    setStoppingId(notification.id);
    
    try {
      const res = await fetch(
        GetbaseUrl_Url("notification-bulk/scheduled/stop"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ id: notification.id }),
        },
      );
      const result = await res.json();
      if (!res.ok || !result?.status) {
        throw new Error(result?.message || "Failed to stop notification");
      }
      toast.success(result.message || "Notification stopped");
      fetchNotifications();
    } catch (error) {
      toast.error(error.message || "Failed to stop notification");
    } finally {
      setStoppingId(null);
    }
  };

  // ------------------------------------------------------------
  // Render
  // ------------------------------------------------------------

  const labelClass =
    "block mb-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap";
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
  return (
    <div className=" text-slate-800 dark:text-slate-100 min-h-screen">
      {/* HEADER */}

      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Scheduled Notifications
          </h2>

          <p className="text-sm text-gray-400 dark:text-slate-400 mt-0.5">
            Manage scheduled notifications and delivery status
          </p>
        </div>
      </div>

      {/* TOOLBAR */}

      <div className="grid grid-cols-1 gap-3 mb-5 lg:flex lg:flex-wrap lg:items-end">
        {/* Search */}

        <div className="w-full min-w-0 lg:max-w-xs lg:flex-1">
          <label className={labelClass}>Search</label>

          <div className="relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              placeholder="Search notifications..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 border border-gray-200 dark:border-gray-700 rounded-xl pl-9 pr-3 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
            />
          </div>
        </div>

        {/* Date Range */}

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

        {/* RIGHT SIDE */}

        <div className="flex w-full items-end gap-2 lg:ml-auto lg:w-auto">
          {/* Columns */}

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

          {/* Clear */}

          <div className="min-w-0 flex-1 lg:flex-none">
            <label className={`${labelClass} invisible`}>Clear</label>

            <button
              type="button"
              onClick={handleClearFilters}
              className="h-10 w-full whitespace-nowrap px-2 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 text-sm font-medium transition lg:w-auto lg:px-4"
            >
              Clear
            </button>
          </div>

          {/* Export */}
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

      {/* TABLE */}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                  #
                </th>

                {columns.map((column) => {
                  if (!visibleColumns[column.key]) {
                    return null;
                  }

                  return (
                    <th
                      key={column.key}
                      className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort(column.key)}
                        className="flex items-center gap-2 whitespace-nowrap"
                      >
                        {column.label}

                        <SortIcon field={column.key} />
                      </button>
                    </th>
                  );
                })}

                {showEdit && (
                  <th className="whitespace-nowrap px-6 py-4 text-center text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Action
                  </th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td colSpan={visibleCount + 1 + (showEdit ? 1 : 0)} className="py-14 text-center">
                    <div className="flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                      <Loader2 size={18} className="animate-spin" />
                      Loading scheduled notifications...
                    </div>
                  </td>
                </tr>
              ) : notifications.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleCount + 1 + (showEdit ? 1 : 0)}
                    className="py-14 text-center text-sm text-gray-500 dark:text-gray-400"
                  >
                    No scheduled notifications found.
                  </td>
                </tr>
              ) : (
                notifications.map((notification, index) => {
                  const recipientCount = getRecipientCount(notification);

                  return (
                    <tr
                      key={notification.id}
                      className="transition hover:bg-gray-50 dark:hover:bg-gray-800/50"
                    >
                      {/* Number */}

                      <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-500 dark:text-gray-400">
                        {(page - 1) * limit + index + 1}
                      </td>

                      {/* Template Name */}

                      {visibleColumns.templateName && (
                        <td className="max-w-[240px] px-6 py-4">
                          <div
                            className="truncate text-sm font-semibold text-gray-800 dark:text-gray-200"
                            title={notification.templateName || ""}
                          >
                            {notification.templateName || "-"}
                          </div>
                        </td>
                      )}

                      {/* Notification Type */}

                      {visibleColumns.notificationType && (
                        <td className="px-6 py-4">
                          <span className="inline-flex rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                            {getNotificationType(notification)}
                          </span>
                        </td>
                      )}

                      {/* Channels */}

                      {visibleColumns.channels && (
                        <td className="px-6 py-4">
                          <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                            {getChannels(notification)}
                          </span>
                        </td>
                      )}

                      {/* Recipients */}

                      {visibleColumns.recipients && (
                        <td className="px-6 py-4 text-center text-sm font-medium text-gray-700 dark:text-gray-300">
                          {recipientCount}
                        </td>
                      )}

                      {/* Title */}

                      {visibleColumns.title && (
                        <td className="max-w-[220px] px-6 py-4">
                          <div
                            className="truncate text-sm text-gray-700 dark:text-gray-300"
                            title={notification.title || ""}
                          >
                            {notification.title || "-"}
                          </div>
                        </td>
                      )}

                      {/* Scheduled */}

                      {visibleColumns.scheduledAt && (
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                          <div className="flex items-center gap-2">
                            <span>
                              {formatDateTime(notification.scheduledAt)}
                            </span>

                          </div>
                        </td>
                      )}

                      {/* Status */}

                      {visibleColumns.status && (
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusClass(
                              notification.status,
                            )}`}
                          >
                            {notification.status || "-"}
                          </span>
                        </td>
                      )}

                      {/* Created */}

                      {visibleColumns.createdAt && (
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                          {formatDate(notification.createdAt)}
                        </td>
                      )}

                      {showEdit && (
                        <td className="px-6 py-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            {String(notification.status).toUpperCase() ===
                              "PENDING" && (
                              <button
                                type="button"
                                onClick={() => openEdit(notification)}
                                title="Edit scheduled notification"
                                aria-label="Edit scheduled notification"
                                className="inline-flex items-center gap-1 rounded-md bg-green-50 px-2.5 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-100 dark:bg-green-900/30 dark:text-green-300"
                              >
                                <Pencil size={14} />
                                Edit
                              </button>
                            )}
                            {["PENDING", "SENDING"].includes(
                              String(notification.status).toUpperCase(),
                            ) && (
                              <button
                                type="button"
                                disabled={stoppingId === notification.id}
                                onClick={() => handleStop(notification)}
                                title="Stop notification"
                                className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-900/30 dark:text-red-300"
                              >
                                {stoppingId === notification.id ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <Square size={14} />
                                )}
                                Stop
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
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
          onLimitChange={(value) => {
            setLimit(value);
            setPage(1);
          }}
        />
      </div>

      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl dark:bg-gray-900">
            <h3 className="text-lg font-semibold text-green-800 dark:text-emerald-400">
              Edit Scheduled Notification
            </h3>
            <p className="mt-1 truncate text-sm text-gray-500 dark:text-gray-400">
              {editItem.templateName || editItem.title || "-"}
            </p>

            <label className={`${labelClass} mt-4`}>Date & Time</label>
            <input
              type="datetime-local"
              value={newDateTime}
              min={toLocalInput(Date.now() + 2 * 60 * 1000)}
              onChange={(e) => setNewDateTime(e.target.value)}
              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            />

            <label className={`${labelClass} mt-4`}>Title</label>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            />

            <label className={`${labelClass} mt-4`}>Message / Content</label>
            <textarea
              rows={5}
              value={editMessage}
              onChange={(e) => setEditMessage(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            />

            <label className={`${labelClass} mt-4`}>Image (optional, JPG/PNG up to 5 MB)</label>
            <input
              type="file"
              accept="image/jpeg,image/png"
              onChange={(event) => {
                const file = event.target.files?.[0] || null;
                setImageFile(file);
                if (file) setRemoveImage(false);
                event.target.value = "";
              }}
              className="block max-w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-sm dark:text-gray-300 dark:file:border-gray-700 dark:file:bg-gray-800"
            />
            {imageLoading && (
              <div className="mt-3 flex items-center gap-2 text-sm text-gray-500">
                <Loader2 size={16} className="animate-spin" />
                Loading current image...
              </div>
            )}
            {(newImagePreview || (existingImageUrl && !removeImage)) && (
              <div className="mt-3 flex items-start gap-3">
                <img
                  src={newImagePreview || existingImageUrl}
                  alt={imageFile?.name || editItem.attachmentName || "Notification"}
                  className="h-24 w-24 rounded-lg border border-gray-200 object-cover dark:border-gray-700"
                />
                <div className="min-w-0">
                  <p className="max-w-xs truncate text-xs text-gray-500 dark:text-gray-400">
                    {imageFile?.name || editItem.attachmentName || "Current image"}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (imageFile) {
                        setImageFile(null);
                      } else {
                        setRemoveImage(true);
                      }
                    }}
                    className="mt-2 text-xs font-medium text-red-600 hover:text-red-700"
                  >
                    Remove image
                  </button>
                </div>
              </div>
            )}
            {removeImage && !imageFile && (
              <button
                type="button"
                onClick={() => setRemoveImage(false)}
                className="mt-2 text-xs font-medium text-green-700 hover:text-green-800"
              >
                Keep current image
              </button>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeEdit}
                disabled={saving}
                className="h-10 rounded-xl border border-gray-200 px-4 text-sm font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdate}
                disabled={saving}
                className="flex h-10 items-center gap-2 rounded-xl bg-green-800 px-4 text-sm font-medium text-white hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600"
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScheduledNotificationTable;
