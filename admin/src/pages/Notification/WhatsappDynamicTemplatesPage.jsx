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
const EXPORT_HEAD = [
  "S.No",
  "Template Name",
  "Title",
  "Category",
  "Header",
  "Recipients",
  "Sent",
  "Failed",
  "Scheduled Date",
  "Status",
  "Created Date",
];

const WhatsappDynamicTemplateTable = () => {
  const navigate = useNavigate();


  const { canView, canExcel, canPdf, canPrint, canEdit, isAdmin } =
    usePermissions("Notification Management - Whatsapp Dynamic Template");

  const showView = isAdmin || canView;
  const showExcel = isAdmin || canExcel;
  const showPdf = isAdmin || canPdf;
  const showPrint = isAdmin || canPrint;
  const showStop = isAdmin || canEdit;

  const [templates, setTemplates] = useState([]);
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
  const [stoppingId, setStoppingId] = useState(null);

  const columnRef = useRef(null);
  const exportRef = useRef(null);
  const reqId = useRef(0);

  // ------------------------------------------------------------
  // Visible Columns
  // ------------------------------------------------------------

  const [visibleColumns, setVisibleColumns] = useState({
    templateName: true,
    title: true,
    category: true,
    header: true,
    recipients: true,
    sent: true,
    failed: true,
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
      key: "title",
      label: "Title",
    },
    {
      key: "category",
      label: "Category",
    },
    {
      key: "header",
      label: "Header",
    },
    {
      key: "recipients",
      label: "Recipients",
    },
    {
      key: "sent",
      label: "Sent",
    },
    {
      key: "failed",
      label: "Failed",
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
  // Fetch Templates
  // ------------------------------------------------------------

  const fetchTemplates = useCallback(async () => {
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
        GetbaseUrl_Url("notification-bulk/dynamic-templates"),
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
          result?.message || "Failed to fetch dynamic templates.",
        );
      }

      setTemplates(
        Array.isArray(result?.data?.templates) ? result.data.templates : [],
      );

      setTotalPages(Number(result?.data?.pagination?.totalPages) || 1);

      setTotalCount(Number(result?.data?.pagination?.totalCount) || 0);
    } catch (error) {
      console.error("Fetch dynamic templates error:", error);

      toast.error(error?.message || "Failed to fetch dynamic templates.");
    } finally {
      if (myId === reqId.current) {
        setLoading(false);
      }
    }
  }, [page, limit, getFilterPayload, navigate,showView]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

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

  const handleStop = async (template) => {
    if (!window.confirm("Stop this WhatsApp notification? Meta approval polling and remaining delivery batches will stop.")) return;

    setStoppingId(template.id);
    try {
      const response = await fetch(
        GetbaseUrl_Url("notification-bulk/dynamic-templates/stop"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ id: template.id }),
        },
      );
      const result = await response.json();
      if (!response.ok || !result?.status) {
        throw new Error(result?.message || "Unable to stop WhatsApp notification");
      }
      toast.success(result.message || "WhatsApp notification stopped");
      fetchTemplates();
    } catch (error) {
      toast.error(error.message || "Unable to stop WhatsApp notification");
    } finally {
      setStoppingId(null);
    }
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
  // Export Helpers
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

  const fetchAllForExport = async () => {
    try {
      const response = await fetch(
        GetbaseUrl_Url("notification-bulk/dynamic-templates"),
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

      if (result?.status && Array.isArray(result?.data?.templates)) {
        return result.data.templates;
      }

      return templates;
    } catch (error) {
      console.error("Export fetch error:", error);

      return templates;
    }
  };

  const getRecipientCount = (template) => {
    if (Array.isArray(template?.recipients)) {
      return template.recipients.length;
    }

    return Number(template?.recipientCount || 0);
  };

  const getExportRow = (template, index) => {
    return [
      index + 1,
      template.templateName || "-",
      template.title || "-",
      template.category || "-",
      template.hasImageHeader ? "Image" : "Text",
      getRecipientCount(template),
      template.sentCount ?? 0,
      template.failedCount ?? 0,
      formatDateTime(template.scheduledAt),
      template.status || "-",
      formatDate(template.createdAt),
    ];
  };

  // ------------------------------------------------------------
  // Excel
  // ------------------------------------------------------------

  const exportExcel = (list) => {
    const title = "WhatsApp Dynamic Templates Report";

    const aoa = [
      [title],
      [`Date Range: ${rangeLabel()}`],
      [`Generated on: ${formatDate(new Date())}`],
      [],
      EXPORT_HEAD,
      ...list.map((template, index) => getExportRow(template, index)),
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    ws["!cols"] = [6, 30, 24, 14, 12, 12, 10, 10, 22, 14, 14].map((wch) => ({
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

    XLSX.utils.book_append_sheet(wb, ws, "Dynamic Templates");

    XLSX.writeFile(wb, `WhatsApp_Dynamic_Templates_${fileStamp()}.xlsx`);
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

    doc.text("WhatsApp Dynamic Templates Report", 14, 14);

    doc.setFontSize(10);

    doc.text(`Date Range: ${rangeLabel()}`, 14, 21);

    doc.text(`Generated on: ${formatDate(new Date())}`, 14, 27);

    autoTable(doc, {
      startY: 32,
      head: [EXPORT_HEAD],
      body: list.map((template, index) => getExportRow(template, index)),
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

    doc.save(`WhatsApp_Dynamic_Templates_${fileStamp()}.pdf`);
  };

  // ------------------------------------------------------------
  // Print
  // ------------------------------------------------------------

  const exportPrint = (list) => {
    const rows = list
      .map(
        (template, index) => `
          <tr>
            ${getExportRow(template, index)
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

          <title>WhatsApp Dynamic Templates Report</title>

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
          <h2>WhatsApp Dynamic Templates Report</h2>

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
        toast.info("No dynamic templates to export");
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
      {/* ========================================================= */}
      {/* HEADER */}
      {/* ========================================================= */}

      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            WhatsApp Dynamic Templates
          </h2>

          <p className="text-sm text-gray-400 dark:text-slate-400 mt-0.5">
            Manage WhatsApp dynamic templates and delivery status
          </p>
        </div>
      </div>

      {/* ========================================================= */}
      {/* TOOLBAR */}
      {/* ========================================================= */}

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
              placeholder="Search templates..."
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

        {/* RIGHT SIDE BUTTONS */}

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
            {type === "pdf" ? <FileText size={16} className={cls} /> : type === "excel" ? <Sheet size={16} className={cls} /> : <Printer size={16} className={cls} />}
            {label}
          </button>
        ))}
      </div>
    )}
  </div>
)}
        </div>
      </div>

      {/* ========================================================= */}
      {/* TABLE */}
      {/* ========================================================= */}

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

                {showStop && (
                  <th className="whitespace-nowrap px-6 py-4 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Action
                  </th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td colSpan={visibleCount + 1 + (showStop ? 1 : 0)} className="py-14 text-center">
                    <div className="flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                      <Loader2 size={18} className="animate-spin" />
                      Loading templates...
                    </div>
                  </td>
                </tr>
              ) : templates.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleCount + 1 + (showStop ? 1 : 0)}
                    className="py-14 text-center text-sm text-gray-500 dark:text-gray-400"
                  >
                    No WhatsApp dynamic templates found.
                  </td>
                </tr>
              ) : (
                templates.map((template, index) => {
                  const recipientCount = Array.isArray(template.recipients)
                    ? template.recipients.length
                    : Number(template.recipientCount || 0);

                  return (
                    <tr
                      key={template.id}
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
                            title={template.templateName}
                          >
                            {template.templateName || "-"}
                          </div>
                        </td>
                      )}

                      {/* Title */}

                      {visibleColumns.title && (
                        <td className="max-w-[220px] px-6 py-4">
                          <div
                            className="truncate text-sm text-gray-700 dark:text-gray-300"
                            title={template.title}
                          >
                            {template.title || "-"}
                          </div>
                        </td>
                      )}

                      {/* Category */}

                      {visibleColumns.category && (
                        <td className="px-6 py-4">
                          <span className="inline-flex rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                            {template.category || "-"}
                          </span>
                        </td>
                      )}

                      {/* Header */}

                      {visibleColumns.header && (
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                              template.hasImageHeader
                                ? "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400"
                                : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                            }`}
                          >
                            {template.hasImageHeader ? "Image" : "Text"}
                          </span>
                        </td>
                      )}

                      {/* Recipients */}

                      {visibleColumns.recipients && (
                        <td className="px-6 py-4 text-center text-sm font-medium text-gray-700 dark:text-gray-300">
                          {recipientCount}
                        </td>
                      )}

                      {/* Sent */}

                      {visibleColumns.sent && (
                        <td className="px-6 py-4 text-center">
                          <span className="font-semibold text-green-600 dark:text-green-400">
                            {template.sentCount ?? 0}
                          </span>
                        </td>
                      )}

                      {/* Failed */}

                      {visibleColumns.failed && (
                        <td className="px-6 py-4 text-center">
                          <span className="font-semibold text-red-600 dark:text-red-400">
                            {template.failedCount ?? 0}
                          </span>
                        </td>
                      )}

                      {/* Scheduled */}

                      {visibleColumns.scheduledAt && (
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                          {formatDateTime(template.scheduledAt)}
                        </td>
                      )}

                      {/* Status */}

                      {visibleColumns.status && (
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusClass(
                              template.status,
                            )}`}
                          >
                            {template.status || "-"}
                          </span>
                        </td>
                      )}

                      {/* Created */}

                      {visibleColumns.createdAt && (
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                          {formatDate(template.createdAt)}
                        </td>
                      )}

                      {/* Action */}

                      {showStop && <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              navigate(
                                `/notification-logs?channel=whatsapp&templateType=DYNAMIC&templateName=${encodeURIComponent(
                                  template.templateName,
                                )}`,
                              );
                            }}
                            className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-green-600 dark:hover:bg-gray-800 dark:hover:text-green-400"
                            title="View WhatsApp Logs"
                          >
                            <Eye size={16} />
                          </button>
                          {["PENDING", "SENDING"].includes(
                            String(template.status).toUpperCase(),
                          ) && (
                            <button
                              type="button"
                              disabled={stoppingId === template.id}
                              onClick={() => handleStop(template)}
                              title="Stop WhatsApp notification"
                              className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-900/30 dark:text-red-300"
                            >
                              {stoppingId === template.id ? <Loader2 size={14} className="animate-spin" /> : <Square size={14} />}
                              Stop
                            </button>
                          )}
                        </div>
                      </td>}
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
    </div>
  );
};

export default WhatsappDynamicTemplateTable;
