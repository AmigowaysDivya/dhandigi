import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";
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

const ContactUsTable = () => {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(false);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [search, setSearch] = useState("");

  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [selectedContact, setSelectedContact] = useState(null);
  const [showViewModal, setShowViewModal] = useState(false);

  const [showColumnDropdown, setShowColumnDropdown] = useState(false);
  const [showExportDropdown, setShowExportDropdown] = useState(false);

  const columnDropdownRef = useRef(null);
  const exportDropdownRef = useRef(null);

  const [visibleColumns, setVisibleColumns] = useState({
    userId: true,
    fullname: true,
    phone: true,
    email: true,
    subject: true,
    message: true,
    createdAt: true,
  });

  const requestIdRef = useRef(0);

  const columns = [

    {
      key: "fullname",
      label: "Customer Name",
      sortable: true,
    },
    {
      key: "phone",
      label: "Mobile",
      sortable: true,
    },
    {
      key: "email",
      label: "Email",
      sortable: true,
    },
    {
      key: "subject",
      label: "Subject",
      sortable: true,
    },
    {
      key: "message",
      label: "Message",
      sortable: false,
    },
    {
      key: "createdAt",
      label: "Created",
      sortable: true,
    },
  ];

  const getHeaders = () => {
    const token = localStorage.getItem("token");

    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const formatDateForApi = (date) => {
    if (!date) return null;

    const d = new Date(date);

    if (Number.isNaN(d.getTime())) return null;

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  const formatDateOnly = (date) => { return formatSystemDate(date, "-"); };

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

    if (dateRange.from && dateRange.to) {
      return `${from} - ${to}`;
    }

    if (dateRange.from) {
      return `From ${from}`;
    }

    if (dateRange.to) {
      return `Until ${to}`;
    }

    return "All Dates";
  };

  const fetchContacts = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;

    try {
      setLoading(true);

      const response = await fetch(GetbaseUrl_Url("contact-us/list"), {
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
        throw new Error(
          result?.message || "Failed to fetch contact enquiries.",
        );
      }

      setContacts(Array.isArray(result.data) ? result.data : []);

      const pagination = result.pagination || {};

      setTotalCount(Number(pagination.totalCount || 0));
      setTotalPages(Number(pagination.totalPages || 0));
    } catch (error) {
      if (currentRequestId !== requestIdRef.current) return;

      console.error("CONTACT US LIST ERROR:", error);

      setContacts([]);
      setTotalCount(0);
      setTotalPages(0);

      toast.error(error?.message || "Unable to fetch contact enquiries.");
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [page, limit, search, sortField, sortOrder, dateRange.from, dateRange.to]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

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

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSort = (field) => {
    if (!columns.find((column) => column.key === field)?.sortable) {
      return;
    }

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
    setDateRange({
      from: null,
      to: null,
    });
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const toggleColumn = (key) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const showAllColumns = () => {
    const nextState = {};

    columns.forEach((column) => {
      nextState[column.key] = true;
    });

    setVisibleColumns(nextState);
  };

  const hideAllColumns = () => {
    const nextState = {};

    columns.forEach((column) => {
      nextState[column.key] = false;
    });

    setVisibleColumns(nextState);
  };

  const handleView = (contact) => {
    setSelectedContact(contact);
    setShowViewModal(true);
  };

  const closeViewModal = () => {
    setShowViewModal(false);
    setSelectedContact(null);
  };

  const getVisibleColumns = () => {
    return columns.filter((column) => visibleColumns[column.key]);
  };

  const visibleColumnCount = getVisibleColumns().length;

  const getValue = (contact, key) => {
    switch (key) {
      case "userId":
        return contact?.userId ?? "-";

      case "fullname":
        return contact?.fullname || "-";

      case "phone":
        return formatPhoneNumber(contact, "-");

      case "email":
        return contact?.email || "-";

      case "subject":
        return contact?.subject || "-";

      case "message":
        return contact?.message || "-";

      case "createdAt":
        return formatDate(contact?.createdAt);

      default:
        return "-";
    }
  };

  const fetchAllForExport = async () => {
    try {
      const response = await fetch(GetbaseUrl_Url("contact-us/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          page: 1,
          limit: 100,
          all: true,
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
        return [];
      }

      const result = await response.json();

      if (!response.ok || !result?.success) {
        throw new Error(
          result?.message || "Failed to fetch contact enquiries.",
        );
      }

      return Array.isArray(result.data) ? result.data : [];
    } catch (error) {
      console.error("CONTACT US EXPORT FETCH ERROR:", error);

      toast.error(
        error?.message || "Unable to fetch contact enquiries for export.",
      );

      return [];
    }
  };

  const getExportHeaders = () => {
    return [
      "S.No",
      "Customer ID",
      "Customer Name",
      "Mobile Number",
      "Email",
      "Subject",
      "Message",
      "Created Date",
    ];
  };

  const getExportRows = (data) => {
    return data.map((contact, index) => [
      index + 1,
      contact?.userId ?? "-",
      contact?.fullname || "-",
      formatPhoneNumber(contact, "-"),
      contact?.email || "-",
      contact?.subject || "-",
      contact?.message || "-",
      formatDate(contact?.createdAt),
    ]);
  };

  const exportExcel = async () => {
    setShowExportDropdown(false);

    const data = await fetchAllForExport();

    if (!data.length) {
      toast.info("No contact enquiries available for export.");
      return;
    }

    try {
      const headers = getExportHeaders();
      const rows = getExportRows(data);

      const worksheetData = [
        ["Contact Us Enquiries"],
        [`Date Range: ${rangeLabel()}`],
        [],
        headers,
        ...rows,
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);

      worksheet["!merges"] = [
        {
          s: { r: 0, c: 0 },
          e: { r: 0, c: headers.length - 1 },
        },
        {
          s: { r: 1, c: 0 },
          e: { r: 1, c: headers.length - 1 },
        },
      ];

      worksheet["!cols"] = [
        { wch: 8 },
        { wch: 14 },
        { wch: 22 },
        { wch: 18 },
        { wch: 30 },
        { wch: 28 },
        { wch: 60 },
        { wch: 24 },
      ];

      const workbook = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(workbook, worksheet, "Contact Us");

      XLSX.writeFile(workbook, `Contact_Us_${fileStamp()}.xlsx`);

      toast.success("Excel exported successfully.");
    } catch (error) {
      console.error("EXCEL EXPORT ERROR:", error);
      toast.error("Failed to export Excel.");
    }
  };

  const exportPDF = async () => {
    setShowExportDropdown(false);

    const data = await fetchAllForExport();

    if (!data.length) {
      toast.info("No contact enquiries available for export.");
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
      doc.text("Contact Us Enquiries", 14, 15);

      doc.setFontSize(9);
      doc.text(`Date Range: ${rangeLabel()}`, 14, 22);

      autoTable(doc, {
        head: [headers],
        body: rows,
        startY: 28,
        theme: "grid",
        styles: {
          fontSize: 7,
          cellPadding: 2,
          overflow: "linebreak",
          valign: "top",
        },
        headStyles: {
          fontSize: 7,
          fontStyle: "bold",
        },
        columnStyles: {
          0: {
            cellWidth: 10,
          },
          1: {
            cellWidth: 18,
          },
          2: {
            cellWidth: 28,
          },
          3: {
            cellWidth: 25,
          },
          4: {
            cellWidth: 42,
          },
          5: {
            cellWidth: 35,
          },
          6: {
            cellWidth: 75,
          },
          7: {
            cellWidth: 32,
          },
        },
      });

      doc.save(`Contact_Us_${fileStamp()}.pdf`);

      toast.success("PDF exported successfully.");
    } catch (error) {
      console.error("PDF EXPORT ERROR:", error);
      toast.error("Failed to export PDF.");
    }
  };

  const escapeHtml = (value) => {
    if (value === null || value === undefined) {
      return "";
    }

    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  };

  const printContacts = async () => {
    setShowExportDropdown(false);

    const data = await fetchAllForExport();

    if (!data.length) {
      toast.info("No contact enquiries available for print.");
      return;
    }

    try {
      const headers = getExportHeaders();

      const tableRows = data
        .map(
          (contact, index) => `
            <tr>
              <td>${index + 1}</td>
              <td>${escapeHtml(contact?.userId ?? "-")}</td>
              <td>${escapeHtml(contact?.fullname || "-")}</td>
              <td>${escapeHtml(formatPhoneNumber(contact, "-"))}</td>
              <td>${escapeHtml(contact?.email || "-")}</td>
              <td>${escapeHtml(contact?.subject || "-")}</td>
              <td class="message-cell">${escapeHtml(
                contact?.message || "-",
              )}</td>
              <td>${escapeHtml(formatDate(contact?.createdAt))}</td>
            </tr>
          `,
        )
        .join("");

      const printWindow = window.open("", "_blank", "width=1400,height=900");

      if (!printWindow) {
        toast.error("Please allow popups to print the data.");
        return;
      }

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Contact Us Enquiries</title>

            <style>
              * {
                box-sizing: border-box;
              }

              body {
                font-family: Arial, Helvetica, sans-serif;
                margin: 24px;
                color: #111827;
              }

              h1 {
                margin: 0 0 8px;
                font-size: 22px;
              }

              .date-range {
                margin-bottom: 20px;
                color: #6b7280;
                font-size: 13px;
              }

              table {
                width: 100%;
                border-collapse: collapse;
                table-layout: fixed;
              }

              th,
              td {
                border: 1px solid #d1d5db;
                padding: 7px;
                text-align: left;
                vertical-align: top;
                font-size: 10px;
                word-break: break-word;
              }

              th {
                background: #f3f4f6;
                font-weight: 700;
              }

              .message-cell {
                white-space: pre-wrap;
                min-width: 250px;
              }

              @media print {
                body {
                  margin: 10px;
                }

                @page {
                  size: landscape;
                  margin: 10mm;
                }
              }
            </style>
          </head>

          <body>
            <h1>Contact Us Enquiries</h1>

            <div class="date-range">
              Date Range: ${escapeHtml(rangeLabel())}
            </div>

            <table>
              <thead>
                <tr>
                  ${headers
                    .map((header) => `<th>${escapeHtml(header)}</th>`)
                    .join("")}
                </tr>
              </thead>

              <tbody>
                ${tableRows}
              </tbody>
            </table>
          </body>
        </html>
      `);

      printWindow.document.close();

      printWindow.focus();

      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 300);
    } catch (error) {
      console.error("PRINT ERROR:", error);
      toast.error("Failed to print contact enquiries.");
    }
  };

  const SortIcon = ({ field }) => {
    if (sortField !== field) {
      return <span className="ml-1 text-gray-400 text-xs">↕</span>;
    }

    return (
      <span className="ml-1 text-green-600 text-xs">
        {sortOrder === "asc" ? "↑" : "↓"}
      </span>
    );
  };

  return (
    <div className="w-full">
      {/* Header */}
      <div className="mb-5">
        <h1 className="text-3xl font-semibold text-green-900 dark:text-white">
          Contact Us
        </h1>

        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Manage customer contact enquiries and messages
        </p>
      </div>

      {/* Toolbar */}
      <div className="mb-4 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          {/* Search */}
          <div className="relative w-full xl:max-w-sm">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer, email, phone, subject..."
              className="h-10 w-full rounded-lg border border-gray-300 bg-white pl-10 pr-3 text-sm text-gray-800 outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-100 dark:border-gray-600 dark:bg-gray-900 dark:text-white dark:focus:ring-green-900"
            />
          </div>

          {/* Date Range */}
          <div className="w-full xl:w-[230px]">
            <AdvancedDateRangePicker
              value={dateRange}
              onChange={(range) => {
                setDateRange(
                  range || {
                    from: null,
                    to: null,
                  },
                );

                setPage(1);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
            {/* Columns */}
            <div className="relative" ref={columnDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setShowColumnDropdown((prev) => !prev);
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

            {/* Clear */}
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              <X size={16} />
              Clear
            </button>

            {/* Export */}
            <div className="relative" ref={exportDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setShowExportDropdown((prev) => !prev);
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
                    onClick={printContacts}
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

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900/50">
              <tr>
                <th className="w-16 px-4 py-3 font-semibold text-gray-700 dark:text-gray-200">
                  #
                </th>

                {columns.map((column) => {
                  if (!visibleColumns[column.key]) {
                    return null;
                  }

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
                        Loading contact enquiries...
                      </span>
                    </div>
                  </td>
                </tr>
              ) : contacts.length === 0 ? (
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
                        No contact enquiries found
                      </p>

                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        Try changing your search or filters.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                contacts.map((contact, index) => {
                  const serialNumber = (page - 1) * limit + index + 1;

                  return (
                    <tr
                      key={contact?.id ?? `${contact?.userId}-${index}`}
                      className="transition hover:bg-gray-50 dark:hover:bg-gray-700/40"
                    >
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                        {serialNumber}
                      </td>

                      {visibleColumns.fullname && (
                        <td className="px-4 py-3">
                          <div
                            className="max-w-[180px] truncate font-medium text-gray-800 dark:text-gray-200"
                            title={contact?.fullname || "-"}
                          >
                            {contact?.fullname || "-"}
                          </div>
                        </td>
                      )}

                      {visibleColumns.phone && (
                        <td className="px-4 py-3 whitespace-nowrap text-gray-700 dark:text-gray-300">
                          {formatPhoneNumber(contact, "-")}
                        </td>
                      )}

                      {visibleColumns.email && (
                        <td className="px-4 py-3">
                          <div
                            className="max-w-[240px] truncate text-gray-700 dark:text-gray-300"
                            title={contact?.email || "-"}
                          >
                            {contact?.email || "-"}
                          </div>
                        </td>
                      )}

                      {visibleColumns.subject && (
                        <td className="px-4 py-3">
                          <div
                            className="max-w-[200px] truncate text-gray-700 dark:text-gray-300"
                            title={contact?.subject || "-"}
                          >
                            {contact?.subject || "-"}
                          </div>
                        </td>
                      )}

                      {visibleColumns.message && (
                        <td className="px-4 py-3">
                          <div
                            className="max-w-[300px] truncate text-gray-600 dark:text-gray-400"
                            title={contact?.message || "-"}
                          >
                            {contact?.message || "-"}
                          </div>
                        </td>
                      )}

                      {visibleColumns.createdAt && (
                        <td className="whitespace-nowrap px-4 py-3 text-gray-600 dark:text-gray-400">
                          {formatDate(contact?.createdAt)}
                        </td>
                      )}

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => handleView(contact)}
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

        {/* Pagination */}
        {!loading && contacts.length > 0 && (
          <div className="border-t border-gray-200 dark:border-gray-700">
            <TablePagination
              page={page}
              limit={limit}
              totalCount={totalCount}
              totalPages={totalPages}
              onPageChange={(newPage) => {
                setPage(newPage);
              }}
              onLimitChange={(newLimit) => {
                setLimit(newLimit);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>

      {/* View Contact Modal */}
      {showViewModal && selectedContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-gray-800">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Contact Details
                </h2>

                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Customer contact enquiry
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

            {/* Modal Body */}
            <div className="max-h-[75vh] overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">

                {/* Name */}
                <div>
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Customer Name
                  </p>

                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {selectedContact?.fullname || "-"}
                  </p>
                </div>

                {/* Mobile */}
                <div>
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Mobile Number
                  </p>

                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {formatPhoneNumber(selectedContact, "-")}
                  </p>
                </div>

                {/* Email */}
                <div>
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Email
                  </p>

                  <p className="break-all text-sm font-medium text-gray-900 dark:text-white">
                    {selectedContact?.email || "-"}
                  </p>
                </div>

                {/* Subject */}
                <div className="sm:col-span-2">
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Subject
                  </p>

                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {selectedContact?.subject || "-"}
                  </p>
                </div>

                {/* Created */}
                <div>
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Created Date
                  </p>

                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {formatDate(selectedContact?.createdAt)}
                  </p>
                </div>

                {/* Updated */}
                <div>
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Updated Date
                  </p>

                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {formatDate(selectedContact?.updatedAt)}
                  </p>
                </div>

                {/* Message */}
                <div className="sm:col-span-2">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Message
                  </p>

                  <div className="min-h-[120px] rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-900">
                    <p className="whitespace-pre-wrap break-words text-sm leading-6 text-gray-700 dark:text-gray-300">
                      {selectedContact?.message || "No message provided."}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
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

export default ContactUsTable;
