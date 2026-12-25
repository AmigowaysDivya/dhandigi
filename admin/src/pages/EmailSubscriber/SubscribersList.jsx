import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState, useRef, useCallback } from "react";
import {
  Loader2,
  Eye,
  X,
  Search,
  Download,
  ChevronDown,
  FileText,
  Sheet,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";

const SubscribersList = () => {
  const [subscribers, setSubscribers] = useState([]);
  const [loading, setLoading] = useState(false);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [selectedSubscriber, setSelectedSubscriber] = useState(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showColumnDropdown, setShowColumnDropdown] = useState(false);
  const [showExportDropdown, setShowExportDropdown] = useState(false);

  const columnDropdownRef = useRef(null);
  const exportDropdownRef = useRef(null);
  const requestIdRef = useRef(0);

  const [visibleColumns, setVisibleColumns] = useState({
    id: true,
    subscripMail: true,
    dateAdded: true,
    isResponse: true,
  });

  const columns = [
    { key: "id", label: "ID", sortable: true },
    { key: "subscripMail", label: "Subscriber Email", sortable: true },
    { key: "dateAdded", label: "Subscribed Date", sortable: true },
    { key: "isResponse", label: "Status", sortable: true },
  ];

  const getHeaders = () => {
    const token = localStorage.getItem("token");
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  // AdvancedDateRangePicker may return Date objects or date-like values.
  // Send YYYY-MM-DD to the API without converting the selected calendar date to UTC.
  const formatDateForApi = (value) => {
    if (!value) return null;

    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return value;
    }

    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const formatDate = (value) => { return formatSystemDate(value, "-"); };

  const formatDateOnly = (value) => { return formatSystemDate(value, "-"); };

  const fileStamp = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const seconds = String(now.getSeconds()).padStart(2, "0");
    return `${year}${month}${day}_${hours}${minutes}${seconds}`;
  };

  const rangeLabel = () => {
    const from = formatDateOnly(dateRange.from);
    const to = formatDateOnly(dateRange.to);
    if (dateRange.from && dateRange.to) return `${from} - ${to}`;
    if (dateRange.from) return `From ${from}`;
    if (dateRange.to) return `Until ${to}`;
    return "All Dates";
  };

  const fetchSubscribers = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;

    try {
      setLoading(true);
      const response = await fetch(GetbaseUrl_Url("subscribers/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          page,
          limit,
          search: search.trim(),
          sortField,
          sortOrder,
          fromDate: formatDateForApi(dateRange.from),
          toDate: formatDateForApi(dateRange.to),
        }),
      });

      if (response.status === 401) {
        localStorage.removeItem("token");
        window.location.href = "/login";
        return;
      }

      const result = await response.json();
      if (currentRequestId !== requestIdRef.current) return;

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to fetch subscribers.");
      }

      setSubscribers(Array.isArray(result.data) ? result.data : []);
      setTotalCount(Number(result.pagination?.totalCount || 0));
      setTotalPages(Number(result.pagination?.totalPages || 0));
    } catch (error) {
      if (currentRequestId !== requestIdRef.current) return;
      console.error("SUBSCRIBERS LIST ERROR:", error);
      setSubscribers([]);
      setTotalCount(0);
      setTotalPages(0);
      toast.error(error?.message || "Unable to fetch subscribers.");
    } finally {
      if (currentRequestId === requestIdRef.current) setLoading(false);
    }
  }, [page, limit, search, sortField, sortOrder, dateRange.from, dateRange.to]);

  useEffect(() => {
    fetchSubscribers();
  }, [page, limit, search, sortField, sortOrder, dateRange.from, dateRange.to]);

  useEffect(() => {
    setPage(1);
  }, [search, dateRange.from, dateRange.to, sortField, sortOrder]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        columnDropdownRef.current &&
        !columnDropdownRef.current.contains(event.target)
      ) {
        setShowColumnDropdown(false);
      }
      if (
        exportDropdownRef.current &&
        !exportDropdownRef.current.contains(event.target)
      ) {
        setShowExportDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSort = (field) => {
    if (!columns.find((column) => column.key === field)?.sortable) return;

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

  const handleClearFilters = () => {
    setSearch("");
    setDateRange({ from: null, to: null });
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const toggleColumn = (key) => {
    setVisibleColumns((previous) => ({ ...previous, [key]: !previous[key] }));
  };

  const showAllColumns = () => {
    const next = {};
    columns.forEach((column) => (next[column.key] = true));
    setVisibleColumns(next);
  };

  const hideAllColumns = () => {
    const next = {};
    columns.forEach((column) => (next[column.key] = false));
    setVisibleColumns(next);
  };

  const handleView = (subscriber) => {
    setSelectedSubscriber(subscriber);
    setShowViewModal(true);
  };

  const closeViewModal = () => {
    setShowViewModal(false);
    setSelectedSubscriber(null);
  };

  const getVisibleColumns = () =>
    columns.filter((column) => visibleColumns[column.key]);
  const visibleColumnCount = getVisibleColumns().length;

  const SortIcon = ({ field }) => {
    if (sortField !== field) {
      return <span className="ml-1 text-xs text-gray-400">↕</span>;
    }
    return (
      <span className="ml-1 text-xs text-green-600">
        {sortOrder === "asc" ? "↑" : "↓"}
      </span>
    );
  };

  // Fetch every matching page for exports, while keeping the same filters and sorting.
  const fetchAllForExport = async () => {
    try {
      const commonBody = {
        limit: 100,
        search: search.trim(),
        sortField,
        sortOrder,
        fromDate: formatDateForApi(dateRange.from),
        toDate: formatDateForApi(dateRange.to),
      };

      const firstResponse = await fetch(GetbaseUrl_Url("subscribers/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ ...commonBody, page: 1 }),
      });

      if (firstResponse.status === 401) {
        localStorage.removeItem("token");
        window.location.href = "/login";
        return [];
      }

      const firstResult = await firstResponse.json();
      if (!firstResponse.ok || !firstResult?.success) {
        throw new Error(
          firstResult?.message || "Failed to fetch subscribers for export.",
        );
      }

      const allData = Array.isArray(firstResult.data)
        ? [...firstResult.data]
        : [];
      const pages = Number(firstResult.pagination?.totalPages || 1);

      for (let currentPage = 2; currentPage <= pages; currentPage += 1) {
        const response = await fetch(GetbaseUrl_Url("subscribers/list"), {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ ...commonBody, page: currentPage }),
        });

        if (!response.ok) {
          throw new Error("Failed to fetch all subscribers for export.");
        }

        const result = await response.json();
        if (!result?.success) {
          throw new Error(
            result?.message || "Failed to fetch subscribers for export.",
          );
        }

        if (Array.isArray(result.data)) allData.push(...result.data);
      }

      return allData;
    } catch (error) {
      console.error("SUBSCRIBERS EXPORT FETCH ERROR:", error);
      toast.error(error?.message || "Unable to fetch subscribers for export.");
      return [];
    }
  };

  const getExportHeaders = () => [
    "S.No",
    "Subscriber ID",
    "Subscriber Email",
    "Subscribed Date (IST)",
    "Status",
  ];

  const getExportRows = (data) =>
    data.map((subscriber, index) => [
      index + 1,
      subscriber?.id ?? "-",
      subscriber?.subscripMail || "-",
      formatDate(subscriber?.dateAdded),
      subscriber?.isResponse ? "Subscribed" : "Inactive",
    ]);

  const escapeHtml = (value) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const exportExcel = async () => {
    setShowExportDropdown(false);
    const data = await fetchAllForExport();
    if (!data.length) {
      toast.info("No subscribers available for export.");
      return;
    }

    try {
      const headers = getExportHeaders();
      const rows = getExportRows(data);
      const worksheetData = [
        ["Email Subscribers"],
        [`Date Range: ${rangeLabel()}`],
        [],
        headers,
        ...rows,
      ];
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      worksheet["!merges"] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
      ];
      worksheet["!cols"] = [
        { wch: 8 },
        { wch: 16 },
        { wch: 36 },
        { wch: 28 },
        { wch: 16 },
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Subscribers");
      XLSX.writeFile(workbook, `Email_Subscribers_${fileStamp()}.xlsx`);
      toast.success("Excel exported successfully.");
    } catch (error) {
      console.error("SUBSCRIBERS EXCEL EXPORT ERROR:", error);
      toast.error("Failed to export Excel.");
    }
  };

  const exportPDF = async () => {
    setShowExportDropdown(false);
    const data = await fetchAllForExport();
    if (!data.length) {
      toast.info("No subscribers available for export.");
      return;
    }

    try {
      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });
      const headers = getExportHeaders();
      const rows = getExportRows(data);

      doc.setFontSize(16);
      doc.text("Email Subscribers", 14, 15);
      doc.setFontSize(9);
      doc.text(`Date Range: ${rangeLabel()}`, 14, 22);

      autoTable(doc, {
        head: [headers],
        body: rows,
        startY: 28,
        theme: "grid",
        styles: {
          fontSize: 8,
          cellPadding: 2,
          overflow: "linebreak",
          valign: "top",
        },
        headStyles: { fontSize: 8, fontStyle: "bold" },
        columnStyles: {
          0: { cellWidth: 14 },
          1: { cellWidth: 22 },
          2: { cellWidth: 75 },
          3: { cellWidth: 45 },
          4: { cellWidth: 28 },
        },
      });

      doc.save(`Email_Subscribers_${fileStamp()}.pdf`);
      toast.success("PDF exported successfully.");
    } catch (error) {
      console.error("SUBSCRIBERS PDF EXPORT ERROR:", error);
      toast.error("Failed to export PDF.");
    }
  };

  const printSubscribers = async () => {
    setShowExportDropdown(false);
    const data = await fetchAllForExport();
    if (!data.length) {
      toast.info("No subscribers available to print.");
      return;
    }

    try {
      const headers = getExportHeaders();
      const rows = data
        .map(
          (subscriber, index) => `
            <tr>
              <td>${index + 1}</td>
              <td>${escapeHtml(subscriber?.id ?? "-")}</td>
              <td>${escapeHtml(subscriber?.subscripMail || "-")}</td>
              <td>${escapeHtml(formatDate(subscriber?.dateAdded))}</td>
              <td>${subscriber?.isResponse ? "Subscribed" : "Inactive"}</td>
            </tr>`,
        )
        .join("");

      const printWindow = window.open("", "_blank", "width=1200,height=800");
      if (!printWindow) {
        toast.error("Please allow popups to print the subscribers.");
        return;
      }

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Email Subscribers</title>
            <style>
              * { box-sizing: border-box; }
              body { font-family: Arial, Helvetica, sans-serif; margin: 24px; color: #111827; }
              h1 { margin: 0 0 8px; font-size: 22px; }
              .date-range { margin-bottom: 20px; color: #6b7280; font-size: 13px; }
              table { width: 100%; border-collapse: collapse; }
              th, td { border: 1px solid #d1d5db; padding: 8px; text-align: left; font-size: 11px; word-break: break-word; }
              th { background: #f3f4f6; font-weight: 700; }
              @media print { body { margin: 10px; } @page { size: landscape; margin: 10mm; } }
            </style>
          </head>
          <body>
            <h1>Email Subscribers</h1>
            <div class="date-range">Date Range: ${escapeHtml(rangeLabel())}</div>
            <table>
              <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
      printWindow.close();
    } catch (error) {
      console.error("SUBSCRIBERS PRINT ERROR:", error);
      toast.error("Failed to print subscribers.");
    }
  };

  return (
    <div className="w-full">
      <div className="mb-5">
        <h1 className="text-3xl font-semibold text-green-900 dark:text-white">
          Email Subscribers
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Manage email newsletter subscribers
        </p>
      </div>

      <div className="mb-4 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative w-full xl:max-w-sm">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search subscriber email..."
              className="h-10 w-full rounded-lg border border-gray-300 bg-white pl-10 pr-3 text-sm text-gray-800 outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-100 dark:border-gray-600 dark:bg-gray-900 dark:text-white dark:focus:ring-green-900"
            />
          </div>

          <div className="w-full xl:w-[230px]">
            <AdvancedDateRangePicker
              defaultFrom={dateRange.from}
              defaultTo={dateRange.to}
              onApply={(range) => {
                console.log("Applied date range:", range);

                setDateRange({
                  from: range.from ?? null,
                  to: range.to ?? null,
                });

                setPage(1);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
            <div className="relative" ref={columnDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setShowColumnDropdown((previous) => !previous);
                  setShowExportDropdown(false);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-700"
              >
                <ChevronDown size={16} />
                Columns
              </button>

              {showColumnDropdown && (
                <div className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-gray-200 bg-white p-3 shadow-xl dark:border-gray-700 dark:bg-gray-800">
                  <div className="mb-3 flex items-center justify-between border-b border-gray-200 pb-2 dark:border-gray-700">
                    <span className="text-sm font-semibold text-gray-800 dark:text-white">
                      Show Columns
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {visibleColumnCount}/{columns.length}
                    </span>
                  </div>
                  <div className="mb-3 flex gap-2">
                    <button
                      type="button"
                      onClick={showAllColumns}
                      className="rounded-md border border-green-200 px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-50 dark:border-green-800 dark:text-green-400 dark:hover:bg-green-900/20"
                    >
                      Show All
                    </button>
                    <button
                      type="button"
                      onClick={hideAllColumns}
                      className="rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
                    >
                      Hide All
                    </button>
                  </div>
                  <div className="max-h-64 space-y-1 overflow-y-auto">
                    {columns.map((column) => (
                      <label
                        key={column.key}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-700"
                      >
                        <input
                          type="checkbox"
                          checked={visibleColumns[column.key]}
                          onChange={() => toggleColumn(column.key)}
                          className="h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
                        />
                        <span className="text-gray-700 dark:text-gray-200">
                          {column.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              <X size={16} />
              Clear
            </button>

            <div className="relative" ref={exportDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setShowExportDropdown((previous) => !previous);
                  setShowColumnDropdown(false);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-green-600 px-3 text-sm font-medium text-white transition hover:bg-green-700"
              >
                <Download size={16} />
                Export
                <ChevronDown size={15} />
              </button>

              {showExportDropdown && (
                <div className="absolute right-0 z-30 mt-2 w-48 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-800">
                  <button
                    type="button"
                    onClick={exportExcel}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-700 transition hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
                  >
                    <Sheet size={17} className="text-green-600" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportPDF}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-700 transition hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
                  >
                    <FileText size={17} className="text-red-500" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={printSubscribers}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-700 transition hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
                  >
                    <Printer size={17} className="text-blue-500" />
                    <span>Print</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mb-3 text-sm text-gray-500 dark:text-gray-400">
        Total subscribers:{" "}
        <span className="font-semibold text-gray-800 dark:text-gray-200">
          {totalCount}
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900/50">
              <tr>
                <th className="w-16 px-4 py-3 font-semibold text-gray-700 dark:text-gray-200">
                  #
                </th>
                {columns.map((column) => {
                  if (!visibleColumns[column.key]) return null;
                  return (
                    <th
                      key={column.key}
                      className={`px-4 py-3 font-semibold text-gray-700 dark:text-gray-200 ${
                        column.sortable ? "cursor-pointer select-none" : ""
                      }`}
                      onClick={() => column.sortable && handleSort(column.key)}
                    >
                      <div className="flex items-center whitespace-nowrap">
                        {column.label}
                        {column.sortable && <SortIcon field={column.key} />}
                      </div>
                    </th>
                  );
                })}
                <th className="w-24 px-4 py-3 text-center font-semibold text-gray-700 dark:text-gray-200">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td
                    colSpan={visibleColumnCount + 2}
                    className="h-56 px-4 text-center"
                  >
                    <div className="flex flex-col items-center justify-center gap-3">
                      <Loader2
                        size={28}
                        className="animate-spin text-green-600"
                      />
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        Loading subscribers...
                      </span>
                    </div>
                  </td>
                </tr>
              ) : subscribers.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColumnCount + 2}
                    className="h-56 px-4 text-center"
                  >
                    <div className="flex flex-col items-center justify-center">
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
                        <Search size={21} className="text-gray-400" />
                      </div>
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                        No subscribers found
                      </p>
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        Try changing your search or date filters.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                subscribers.map((subscriber, index) => {
                  const serialNumber = (page - 1) * limit + index + 1;
                  return (
                    <tr
                      key={subscriber?.id ?? index}
                      className="transition hover:bg-gray-50 dark:hover:bg-gray-700/40"
                    >
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                        {serialNumber}
                      </td>
                      {visibleColumns.id && (
                        <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-200">
                          {subscriber?.id ?? "-"}
                        </td>
                      )}
                      {visibleColumns.subscripMail && (
                        <td className="px-4 py-3">
                          <div
                            className="max-w-[360px] truncate text-gray-700 dark:text-gray-300"
                            title={subscriber?.subscripMail || "-"}
                          >
                            {subscriber?.subscripMail || "-"}
                          </div>
                        </td>
                      )}
                      {visibleColumns.dateAdded && (
                        <td className="whitespace-nowrap px-4 py-3 text-gray-600 dark:text-gray-400">
                          {formatDate(subscriber?.dateAdded)}
                        </td>
                      )}
                      {visibleColumns.isResponse && (
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                              subscriber?.isResponse
                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                            }`}
                          >
                            {subscriber?.isResponse ? "Subscribed" : "Inactive"}
                          </span>
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => handleView(subscriber)}
                            title="View"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-gray-600 transition hover:border-green-200 hover:bg-green-50 hover:text-green-600 dark:border-gray-600 dark:text-gray-300 dark:hover:border-green-800 dark:hover:bg-green-900/20 dark:hover:text-green-400"
                          >
                            <Eye size={16} />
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

        {!loading && subscribers.length > 0 && (
          <div className="border-t border-gray-200 dark:border-gray-700">
            <TablePagination
              page={page}
              limit={limit}
              totalCount={totalCount}
              totalPages={totalPages}
              onPageChange={(newPage) => setPage(newPage)}
              onLimitChange={(newLimit) => {
                setLimit(newLimit);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>

      {showViewModal && selectedSubscriber && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-gray-800">
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Subscriber Details
                </h2>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Email subscription information
                </p>
              </div>
              <button
                type="button"
                onClick={closeViewModal}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              >
                <X size={19} />
              </button>
            </div>

            <div className="max-h-[75vh] overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Subscriber ID
                  </p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {selectedSubscriber?.id ?? "-"}
                  </p>
                </div>
                <div>
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Status
                  </p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {selectedSubscriber?.isResponse ? "Subscribed" : "Inactive"}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Subscriber Email
                  </p>
                  <p className="break-all text-sm font-medium text-gray-900 dark:text-white">
                    {selectedSubscriber?.subscripMail || "-"}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Subscribed Date (IST)
                  </p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {formatDate(selectedSubscriber?.dateAdded)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-gray-200 px-6 py-4 dark:border-gray-700">
              <button
                type="button"
                onClick={closeViewModal}
                className="rounded-lg bg-green-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-green-700"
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

export default SubscribersList;
