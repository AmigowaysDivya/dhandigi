import { useEffect, useState, useRef, useCallback } from "react";
import {
  Plus,
  Filter,
  Pencil,
  Trash2,
  Loader2,
  Eye,
  X,
  Upload,
  Search,
  Download,
  ChevronDown,
  FileText,
  Sheet,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate, Link } from "react-router-dom";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";
import useDateFormat, {
  formatPhoneNumber,
  formatSystemDate,
} from "../../utils/commonfunctions";
import Tesseract from "tesseract.js";
import { usePermissions } from "../../utils/usePermissions";
// ---------- Helpers ----------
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
  "Customer ID",
  "Customer Name",
  "Mobile Number",
  "Email",
  "Status",
  "KYC Verified",
  "Refer By",
  "Created Date",
];

const KycImageUpload = ({
  label,
  fileKey,
  inputId,
  kycFiles,
  kycExisting,
  handleKycFileChange,
  removeKycFile,
  setKycExisting,
  kycOcrFields,
  setKycOcrFields,
  isAadharRequired = false,
  isPanRequired = false,
  isBankRequired = false,
}) => {
  const file = kycFiles[fileKey];
  const previewUrl = file ? URL.createObjectURL(file) : kycExisting[fileKey];
  const hasImage = Boolean(previewUrl);

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
      </label>
      <div
        className={`relative overflow-hidden rounded-xl border bg-gray-50 transition dark:bg-gray-800 ${hasImage
            ? "border-green-300 dark:border-green-700"
            : "border-gray-200 dark:border-gray-700"
          }`}
      >
        {hasImage ? (
          <div className="group relative">
            <img
              src={previewUrl}
              alt={label}
              className="h-44 w-full object-cover"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
              <label
                htmlFor={inputId}
                className="cursor-pointer rounded-lg bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow transition hover:bg-gray-100"
              >
                Change Image
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                removeKycFile(fileKey);
                setKycExisting((prev) => ({ ...prev, [fileKey]: null }));
              }}
              className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white text-gray-600 shadow-md transition hover:bg-red-50 hover:text-red-600"
              title="Remove image"
            >
              <X size={16} />
            </button>
            {file && (
              <div className="absolute bottom-0 left-0 right-0 truncate bg-black/60 px-3 py-2 text-xs text-white">
                {file.name}
              </div>
            )}
            <input
              id={inputId}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              className="hidden"
              onChange={(e) => {
                const selectedFile = e.target.files?.[0];
                if (selectedFile) handleKycFileChange(fileKey, selectedFile);
                e.target.value = "";
              }}
            />
          </div>
        ) : (
          <label
            htmlFor={inputId}
            className="flex h-44 cursor-pointer flex-col items-center justify-center px-4 text-center transition hover:bg-green-50 dark:hover:bg-green-900/10"
          >
            <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400">
              <Upload size={21} />
            </div>
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
              Click to upload
            </p>
            <p className="mt-1 text-xs text-gray-400">PNG, JPG, JPEG or WEBP</p>
            <p className="mt-1 text-xs text-gray-400">Maximum 5MB</p>
            <input
              id={inputId}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              className="hidden"
              onChange={(e) => {
                const selectedFile = e.target.files?.[0];
                if (selectedFile) handleKycFileChange(fileKey, selectedFile);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>

      {fileKey !== "panBack" && (
        <div className="mt-3 space-y-3">
          {(
            {
              aadharFront: [
                ["aadhaarName", "Aadhaar Name"],
                ["aadhaarNumber", "Aadhaar Number"],
                ["aadhaarDob", "Date of Birth"],
                ["aadhaarGender", "Gender"],
              ],
              panFront: [
                ["panName", "PAN Name"],
                ["panNumber", "PAN Number"],
                ["panFatherName", "Father's Name"],
                ["panDob", "Date of Birth"],
              ],
              bankPassbook: [
                ["bankAccountNumber", "Bank Account Number"],
                ["bankIfscCode", "IFSC Code"],
              ],
            }[fileKey] || []
          ).map(([field, fieldLabel]) => (
            <div key={field}>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                {fieldLabel}

                {((fileKey === "aadharFront" && isAadharRequired) ||
                  (fileKey === "panFront" && isPanRequired) ||
                  (fileKey === "bankPassbook" && isBankRequired)) && (
                    <span className="ml-1 text-red-500">*</span>
                  )}

                {fileKey === "bankPassbook" && !isBankRequired && (
                  <span className="ml-1 font-normal normal-case text-gray-400">
                    (Optional)
                  </span>
                )}
              </label>
              <input
                type="text"
                value={kycOcrFields[field] || ""}
                onChange={(e) =>
                  setKycOcrFields((prev) => ({
                    ...prev,
                    [field]: e.target.value,
                  }))
                }
                placeholder={`Enter ${fieldLabel.toLowerCase()}`}
                className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const CustomerTable = () => {
  const navigate = useNavigate();
  const { canAdd, canEdit, canDelete, canView, canExcel, canPdf, canPrint, isAdmin } = usePermissions("Customer Management - Customers");
  const { formatDateTime } = useDateFormat();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  // Search & Pagination
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Sorting
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  // Multi-Select Filters
  const [selectedSources, setSelectedSources] = useState([]);
  const [selectedPurchaseTypes, setSelectedPurchaseTypes] = useState([]);
  const [selectedPurchaseStatuses, setSelectedPurchaseStatuses] = useState([]);
  const [selectedPaymentStatuses, setSelectedPaymentStatuses] = useState([]);
  const [selectedAccountStatuses, setSelectedAccountStatuses] = useState([]);
  const [selectedKycStatuses, setSelectedKycStatuses] = useState([]);
  const [dateRange, setDateRange] = useState({ from: null, to: null });

  // Modals & UI States
  const [showFilters, setShowFilters] = useState(false);
  const [showColumns, setShowColumns] = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Referral Modal States
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [referralCustomerId, setReferralCustomerId] = useState("");
  const [referralCustomers, setReferralCustomers] = useState([]);
  const [referralLoading, setReferralLoading] = useState(false);
  const [referralSaving, setReferralSaving] = useState(false);

  // KYC Modal States
  const [kycCustomer, setKycCustomer] = useState(null);
  const [kycStatus, setKycStatus] = useState("0");
  const [kycLoading, setKycLoading] = useState(false);

  const [sourceOptions, setSourceOptions] = useState([]);
  const [selectedSourceTypes, setSelectedSourceTypes] = useState([]);
  const [selectedActivities, setSelectedActivities] = useState([]);
  const [selectedSipStatuses, setSelectedSipStatuses] = useState([]);
  const [selectedChitStatuses, setSelectedChitStatuses] = useState([]);

  const [kycVerificationMode, setKycVerificationMode] = useState("");

  const [kycFiles, setKycFiles] = useState({
    aadharFront: null,
    aadharBack: null,
    panFront: null,
  });

  const [kycExisting, setKycExisting] = useState({
    aadharFront: null,
    aadharBack: null,
    panFront: null,
  });

  const [kycRestriction, setKycRestriction] = useState(null);
  const [kycRestrictionLoading, setKycRestrictionLoading] = useState(false);

  const emptyKycFields = {
    aadhaarName: "",
    aadhaarNumber: "",
    aadhaarDob: "",
    aadhaarGender: "",
    panName: "",
    panNumber: "",
    panFatherName: "",
    panDob: "",
    bankAccountNumber: "",
    bankIfscCode: "",
  };

  const [kycOcrFields, setKycOcrFields] = useState(emptyKycFields);

  const [kycOcrLoading, setKycOcrLoading] = useState(false);

  // Refs for click outside
  const columnRef = useRef(null);
  const exportRef = useRef(null);
  const reqId = useRef(0);

  // Visible Columns
  const [visibleColumns, setVisibleColumns] = useState({
    customerId: true,
    fullName: true,
    phoneNumber: true,
    email: true,
    wallet: true,
    status: true,
    isVerified: true,
    referBy: true,
    created: true,
  });

  const columns = [
    { key: "customerId", label: "Customer ID" },
    { key: "fullName", label: "Customer Name" },
    { key: "phoneNumber", label: "Mobile" },
    { key: "email", label: "Email" },

    { key: "referBy", label: "Refer By" },
    { key: "wallet", label: "My Savings" },
    { key: "status", label: "Status" },
    { key: "isVerified", label: "KYC" },
    { key: "created", label: "Created" },
  ];

  const visibleCount = Object.values(visibleColumns).filter(Boolean).length;

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(
          "https://dhanbill.dhandigigold.com/api/?url=get-app-options",
          {
            method: "POST",
            headers: getHeaders(),
            body: JSON.stringify({}),
          },
        );
        const json = await res.json();
        if (json?.status) {
          setSourceOptions(
            json.data.map((o) => ({ value: o.key, label: o.value })),
          );
        }
      } catch {
        toast.error("Failed to load source options");
      }
    })();
  }, []);

  const handleColumnToggle = (key) => {
    setVisibleColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const getHeaders = () => {
    const token = localStorage.getItem("token");
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const formatDateForApi = (date) => {
    if (!date) return null;
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  const getStatus = (statusVal) =>
    String(statusVal) === "1" ? "Active" : "Inactive";

  // Close dropdowns on outside click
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
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // Filter Payload Builder
  const getFilterPayload = useCallback(() => {
    return {
      // search,
      // sortField,
      // sortOrder,
      // source: selectedSources.join(","),
      // digiorchit: selectedPurchaseTypes.join(","),
      // purchaseStatus: selectedPurchaseStatuses.join(","),
      // paid: selectedPaymentStatuses.join(","),
      // status: selectedAccountStatuses.join(","),
      // verified: selectedKycStatuses.join(","),
      // fromDate: formatDateForApi(dateRange.from),
      // toDate: formatDateForApi(dateRange.to),

      search,
      sortField,
      sortOrder,
      sourceType: selectedSourceTypes,
      purchaseType: selectedPurchaseTypes,
      paymentActivity: selectedActivities,
      sipPaymentStatus: selectedSipStatuses,
      chitPaymentStatus: selectedChitStatuses,
      status: selectedAccountStatuses,
      verified: selectedKycStatuses,
      fromDate: formatDateForApi(dateRange.from),
      toDate: formatDateForApi(dateRange.to),
    };
  }, [
    search,
    sortField,
    sortOrder,
    selectedSourceTypes,
    selectedPurchaseTypes,
    selectedActivities,
    selectedSipStatuses,
    selectedChitStatuses,
    selectedAccountStatuses,
    selectedKycStatuses,
    dateRange,
  ]);

  // Fetch Customers
  const fetchCustomers = useCallback(async () => {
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
      const response = await fetch(GetbaseUrl_Url("customer/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          page,
          limit,
          ...getFilterPayload(),
        }),
      });

      const result = await response.json();
      if (myId !== reqId.current) return;

      if (response.status === 401) {
        localStorage.clear();
        toast.error("Your session has expired. Please log in again.");
        navigate("/login");
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to fetch customers.");
      }

      setCustomers(Array.isArray(result?.data) ? result.data : []);
      setTotalPages(Number(result?.pagination?.totalPages) || 1);
      setTotalCount(Number(result?.pagination?.totalCount) || 0);
    } catch (error) {
      console.error("Fetch customers error:", error);
      toast.error(error?.message || "Something went wrong.");
    } finally {
      if (myId === reqId.current) setLoading(false);
    }
  }, [page, limit, getFilterPayload, navigate]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  useEffect(() => {
    setPage(1);
  }, [
    search,
    selectedSourceTypes,
    selectedPurchaseTypes,
    selectedActivities,
    selectedSipStatuses,
    selectedChitStatuses,
    selectedAccountStatuses,
    selectedKycStatuses,
    dateRange,
    sortField,
    sortOrder,
  ]);

  // Sorting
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
    if (sortField !== field) return <span className="text-gray-400">⇅</span>;
    return sortOrder === "asc" ? (
      <span className="text-green-700">▲</span>
    ) : (
      <span className="text-green-700">▼</span>
    );
  };

  const handleClearFilters = () => {
    setSearch("");
    setSelectedSourceTypes([]);
    setSelectedPurchaseTypes([]);
    setSelectedActivities([]);
    setSelectedSipStatuses([]);
    setSelectedChitStatuses([]);
    setSelectedAccountStatuses([]);
    setSelectedKycStatuses([]);
    setDateRange({ from: null, to: null });
    setSortField("");
    setSortOrder("");
    setPage(1);
  };
  // Delete Customer
  const handleDelete = async (id) => {
    if (!id) {
      toast.error("Invalid customer ID.");
      return;
    }
    if (!window.confirm("Are you sure you want to delete this customer?"))
      return;

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setDeleteId(id);
      const response = await fetch(GetbaseUrl_Url(`customer/delete/${id}`), {
        method: "POST",
        headers: getHeaders(),
      });
      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();
        navigate("/login");
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to delete customer.");
      }

      toast.success(result?.message || "Customer deleted successfully.");
      if (customers.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        fetchCustomers();
      }
    } catch (error) {
      console.error("Delete customer error:", error);
      toast.error(error?.message || "Failed to delete customer.");
    } finally {
      setDeleteId(null);
    }
  };

  const handleAdd = () => navigate("/customers/create");
  const handleEdit = (customer) => {
    if (!customer?.id) return toast.error("Invalid customer.");
    navigate(`/customers/edit/${customer.id}`);
  };

  // ---------- Exports ----------
  const rangeLabel = () => {
    const f = formatDate(dateRange.from);
    const t = formatDate(dateRange.to);
    if (f !== "-" && t !== "-") return `${f} to ${t}`;
    if (f !== "-") return `From ${f}`;
    if (t !== "-") return `Till ${t}`;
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
    const token = localStorage.getItem("token");
    try {
      const response = await fetch(GetbaseUrl_Url("customer/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          all: true,
          ...getFilterPayload(),
        }),
      });
      const result = await response.json();
      if (result?.success && Array.isArray(result?.data)) {
        return result.data;
      }
      return customers;
    } catch {
      return customers;
    }
  };

  const baseExportRow = (c, i) => [
    i + 1,
    c.customerId || "-",
    c.fullName || "-",
    formatPhoneNumber(c, "-"),
    c.email || "-",
    getStatus(c.status),
    String(c.isVerified) === "1" ? "Verified" : "Not Verified",
    c.referByCustomer?.fullName || "No Referral",
    formatDate(c.created),
  ];

  const exportExcel = (list) => {
    const title = "Customers List Report";
    const aoa = [
      [title],
      [`Date Range: ${rangeLabel()}`],
      [`Generated on: ${formatDate(new Date())}`],
      [],
      EXPORT_HEAD,
      ...list.map((c, i) => baseExportRow(c, i)),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [6, 16, 22, 16, 24, 12, 14, 20, 14].map((wch) => ({ wch }));
    ws["!merges"] = [0, 1, 2].map((r) => ({
      s: { r, c: 0 },
      e: { r, c: EXPORT_HEAD.length - 1 },
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Customers");
    XLSX.writeFile(wb, `Customers_${fileStamp()}.xlsx`);
  };

  const exportPdf = (list) => {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    doc.setFontSize(16);
    doc.text("Customers List Report", 14, 14);
    doc.setFontSize(10);
    doc.text(`Date Range: ${rangeLabel()}`, 14, 21);
    doc.text(`Generated on: ${formatDate(new Date())}`, 14, 27);

    autoTable(doc, {
      startY: 32,
      head: [EXPORT_HEAD],
      body: list.map((c, i) => baseExportRow(c, i)),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [22, 101, 52] },
    });

    const pages = doc.internal.getNumberOfPages();
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.text(`Page ${i} of ${pages}`, w - 14, h - 6, { align: "right" });
    }
    doc.save(`Customers_${fileStamp()}.pdf`);
  };

  const exportPrint = (list) => {
    const rows = list
      .map(
        (c, i) => `<tr>
          ${baseExportRow(c, i)
            .map((v) => `<td>${esc(v)}</td>`)
            .join("")}
        </tr>`,
      )
      .join("");

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Customers Report</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#111}
        h2{margin:0 0 4px;color:#166534}
        p{margin:2px 0;font-size:12px;color:#444}
        table{width:100%;border-collapse:collapse;margin-top:14px;font-size:11px}
        th{background:#166534;color:#fff;text-align:left;padding:6px;border:1px solid #d1d5db}
        td{padding:6px;border:1px solid #d1d5db}
        tr{page-break-inside:avoid}
        thead{display:table-header-group}
      </style></head><body>
      <h2>Customers Report</h2>
      <p>Date Range: ${esc(rangeLabel())}</p>
      <p>Generated on: ${esc(formatDate(new Date()))}</p>
      <table><thead><tr>${EXPORT_HEAD.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody></table>
      </body></html>`;

    const w = window.open("", "_blank");
    if (!w) return toast.error("Please allow pop-ups to print");
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);
    try {
      const list = await fetchAllForExport();
      if (!list.length) return toast.info("No customers to export");
      if (type === "excel") exportExcel(list);
      else if (type === "pdf") exportPdf(list);
      else if (type === "print") exportPrint(list);
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  // ---------- KYC Upload Helpers ----------

  const handleKycFileChange = async (key, file) => {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size should not exceed 5MB.");
      return;
    }

    setKycFiles((prev) => ({ ...prev, [key]: file }));

    // Reset the fields belonging to the replaced document.
    const fieldsByDocument = {
      aadharFront: [
        "aadhaarName",
        "aadhaarNumber",
        "aadhaarDob",
        "aadhaarGender",
      ],
      panFront: ["panName", "panNumber", "panFatherName", "panDob"],
      bankPassbook: ["bankAccountNumber", "bankIfscCode"],
    };

    const resetFields = fieldsByDocument[key] || [];

    setKycOcrFields((prev) => {
      const next = { ...prev };
      resetFields.forEach((field) => {
        next[field] = "";
      });
      return next;
    });

    if (key === "panBack") return;

    try {
      setKycOcrLoading(true);

      const result = await Tesseract.recognize(file, "eng");
      const text = result.data.text || "";
      const normalized = text.replace(/\r/g, "\n");

      const updateFields = {};

      if (key === "aadharFront") {
        const aadhaarNumber =
          normalized
            .match(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/)?.[0]
            ?.replace(/\D/g, "") || "";

        const dob =
          normalized.match(
            /(?:DOB|Date of Birth|Birth)\s*[:\-]?\s*(\d{2}[\/.-]\d{2}[\/.-]\d{4})/i,
          )?.[1] || "";

        const gender = /\b(female|woman)\b/i.test(normalized)
          ? "Female"
          : /\b(male|man)\b/i.test(normalized)
            ? "Male"
            : "";

        // Name recognition is heuristic; review it manually.
        const lines = normalized
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);

        const nameLine = lines.find(
          (line) =>
            /^[A-Za-z][A-Za-z .'-]{2,}$/.test(line) &&
            !/\b(INDIA|GOVERNMENT|AADHAAR|UNIQUE|IDENTIFICATION|MALE|FEMALE)\b/i.test(
              line,
            ),
        );

        updateFields.aadhaarNumber = aadhaarNumber;
        updateFields.aadhaarDob = dob;
        updateFields.aadhaarGender = gender;
        updateFields.aadhaarName = nameLine || "";
      }

      if (key === "panFront") {
        const panNumber =
          normalized.match(/\b[A-Z]{5}\d{4}[A-Z]\b/i)?.[0]?.toUpperCase() || "";

        const dob =
          normalized.match(/\b\d{2}[\/.-]\d{2}[\/.-]\d{4}\b/)?.[0] || "";

        const lines = normalized
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);

        const nameLine = lines.find(
          (line) =>
            /^[A-Za-z][A-Za-z .'-]{2,}$/.test(line) &&
            !/\b(INCOME|TAX|DEPARTMENT|GOVERNMENT|INDIA|PERMANENT|ACCOUNT|NUMBER|CARD|SIGNATURE|FATHER)\b/i.test(
              line,
            ),
        );

        updateFields.panNumber = panNumber;
        updateFields.panDob = dob;
        updateFields.panName = nameLine || "";
        updateFields.panFatherName = "";
      }

      setKycOcrFields((prev) => ({
        ...prev,
        ...updateFields,
      }));

      toast.success("Document scanned. Please verify the extracted details.");
    } catch (error) {
      console.error("KYC OCR processing failed:", error);
      toast.error(
        "Could not read this image. Please enter the details manually.",
      );
    } finally {
      setKycOcrLoading(false);
    }
  };

  const removeKycFile = (key) =>
    setKycFiles((prev) => ({ ...prev, [key]: null }));

  // Referral Modal Helpers
  const fetchReferralCustomers = async (currentCustomerId) => {
    try {
      setReferralLoading(true);
      const response = await fetch(GetbaseUrl_Url("customer/referral-list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ excludeCustomerId: currentCustomerId }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success)
        throw new Error(result?.message || "Failed to fetch.");
      setReferralCustomers(Array.isArray(result.data) ? result.data : []);
    } catch (error) {
      toast.error(error?.message || "Failed to fetch customers.");
    } finally {
      setReferralLoading(false);
    }
  };

  const handleSaveReferral = async () => {
    if (!selectedCustomer?.id) return toast.error("Invalid customer.");
    try {
      setReferralSaving(true);
      const response = await fetch(GetbaseUrl_Url("customer/update-referral"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          referBy: referralCustomerId ? Number(referralCustomerId) : null,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success)
        throw new Error(result?.message || "Failed to update referral.");
      toast.success("Referral customer updated successfully.");
      setShowReferralModal(false);
      setSelectedCustomer(null);
      fetchCustomers();
    } catch (error) {
      toast.error(error?.message || "Failed to update referral.");
    } finally {
      setReferralSaving(false);
    }
  };

  const handleReferralEdit = async (customer) => {
    setSelectedCustomer(customer);
    setReferralCustomerId(customer.referBy ? String(customer.referBy) : "");
    setShowReferralModal(true);
    await fetchReferralCustomers(customer.id);
  };

  const fetchKycRestriction = async () => {
    try {
      const response = await fetch(
        GetbaseUrl_Url("investment-restriction-settings/list"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({}),
        },
      );

      const result = await response.json();

      console.log("Kyc Data: ", result);

      if (!response.ok || result?.success === false) {
        throw new Error(result?.message || "Failed to fetch KYC restriction");
      }

      // Read USER_KYC from the API response.
      const userKyc =
        result?.data
          ?.map((item) => (item.type === "USER_KYC" ? item : null))
          .filter(Boolean)[0] ?? null;

      setKycRestriction(userKyc);
      console.log("USER_KYC restriction:", userKyc);
    } catch (error) {
      console.error("Fetch KYC restriction error:", error);
      setKycRestriction(null);
    }
  };

  useEffect(() => {
    fetchKycRestriction();
  }, []);

  console.log("Kyc Restriction: ", kycRestriction);

  // 1 means mandatory
  const isAadharRequired =
    kycRestriction?.aadhaarMandatory === true ||
    Number(kycRestriction?.aadhaarMandatory) === 1;

  const isPanRequired =
    kycRestriction?.panMandatory === true ||
    Number(kycRestriction?.panMandatory) === 1;

  const isBankRequired =
    kycRestriction?.bankMandatory === true ||
    Number(kycRestriction?.bankMandatory) === 1;

  console.log("Is Aadhar:", isAadharRequired);
  console.log("Is Pan:", isPanRequired);
  console.log("Is Bank:", isBankRequired);

  const handleKycEdit = async (customer) => {
    setKycCustomer(customer);
    setKycStatus(String(customer?.isVerified ?? "0"));
    setKycVerificationMode("");
    setKycFiles({
      aadharFront: null,
      aadharBack: null,
      panFront: null,
      bankPassbook: null,
    });
    setKycExisting({
      aadharFront: null,
      aadharBack: null,
      panFront: null,
      bankPassbook: null,
    });

    setKycOcrFields({ ...emptyKycFields });

    try {
      setKycLoading(true);
      const response = await fetch(GetbaseUrl_Url(`customer/${customer.id}`), {
        method: "GET",
        headers: getHeaders(),
      });
      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();
        toast.error("Your session has expired. Please log in again.");
        navigate("/login");
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to load KYC details.");
      }

      const kyc = result?.data?.kyc || {};

      console.log("Kyc: ", kyc);
      setKycVerificationMode(
        kyc.kyc_verification_mode == null
          ? ""
          : String(kyc.kyc_verification_mode),
      );

      // Refill the saved input fields.
      setKycOcrFields({
        aadhaarName: kyc.aadhaar_name ?? kyc.aadhar_name ?? "",
        aadhaarNumber: kyc.aadhar_number ?? kyc.aadhar_number ?? "",
        aadhaarDob: kyc.aadhaar_dob ?? kyc.aadhaar_dob ?? "",
        aadhaarGender: kyc.aadhaar_gender ?? kyc.aadhaar_gender ?? "",

        panName: kyc.pan_name ?? kyc.pan_name ?? "",
        panNumber: kyc.pan_number ?? kyc.pan_number ?? "",
        panFatherName: kyc.pan_father_name ?? kyc.pan_father_name ?? "",
        panDob: kyc.pan_dob ?? kyc.pan_dob ?? "",

        bankAccountNumber:
          kyc.bank_account_number ?? kyc.bank_account_number ?? "",
        bankIfscCode: kyc.bank_ifsc_code ?? kyc.bank_ifsc_code ?? "",
      });

      // Refill existing document images.
      setKycExisting({
        aadharFront: kyc.aadhar_number_front_photo || null,
        aadharBack: kyc.aadhar_number_back_photo || null,
        panFront: kyc.pan_number_front_photo || null,
      });
    } catch (error) {
      toast.error(error?.message || "Failed to load KYC details.");
    } finally {
      setKycLoading(false);
    }
  };

  const handleKycUpdate = async () => {
    if (!kycCustomer?.id) {
      toast.error("Invalid customer.");
      return;
    }

    const hasAadharFront =
      Boolean(kycFiles.aadharFront) || Boolean(kycExisting.aadharFront);

    const hasAadharBack =
      Boolean(kycFiles.aadharBack) || Boolean(kycExisting.aadharBack);

    const hasPanFront =
      Boolean(kycFiles.panFront) || Boolean(kycExisting.panFront);

    // Apply mandatory KYC validation only for normal verification.
    const shouldValidateKyc = kycStatus === "1";

    if (shouldValidateKyc) {
      if (isAadharRequired) {
        if (
          !kycOcrFields.aadhaarNumber?.trim() ||
          !hasAadharFront ||
          !hasAadharBack
        ) {
          toast.error("Aadhaar number, front image and back image are required.");
          return;
        }
      }

      if (isPanRequired) {
        if (!kycOcrFields.panNumber?.trim() || !hasPanFront) {
          toast.error("PAN number and PAN image are required.");
          return;
        }
      }

      if (isBankRequired) {
        if (
          !kycOcrFields.bankAccountNumber?.trim() ||
          !kycOcrFields.bankIfscCode?.trim()
        ) {
          toast.error("Bank account number and IFSC code are required.");
          return;
        }
      }
    }

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    try {
      setKycLoading(true);

      const formData = new FormData();

      formData.append("user_id", String(kycCustomer.id));
      formData.append("is_verified", String(kycStatus));
      if (kycStatus === "2") {
        formData.append("kyc_verification_mode", kycVerificationMode);
      }

      // Append editable text fields.
      Object.entries(kycOcrFields).forEach(([key, value]) => {
        formData.append(key, value ?? "");
      });

      // Append only newly selected images.
      if (kycFiles.aadharFront) {
        formData.append("aadhar_number_front_photo", kycFiles.aadharFront);
      }

      if (kycFiles.aadharBack) {
        formData.append("aadhar_number_back_photo", kycFiles.aadharBack);
      }

      if (kycFiles.panFront) {
        formData.append("pan_number_front_photo", kycFiles.panFront);
      }

      const response = await fetch(GetbaseUrl_Url("customer/kyc/update"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();
        toast.error("Your session has expired. Please log in again.");
        navigate("/login");
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to save KYC details.");
      }

      toast.success("KYC details saved successfully.");

      setKycCustomer(null);

      setKycFiles({
        aadharFront: null,
        aadharBack: null,
        panFront: null,
        bankPassbook: null,
      });

      setKycOcrFields({ ...emptyKycFields });
      fetchCustomers();
    } catch (error) {
      console.error("KYC update error:", error);
      toast.error(error?.message || "Failed to save KYC details.");
    } finally {
      setKycLoading(false);
    }
  };

  console.log("Kyc verification mode: ", kycVerificationMode);

  const labelClass =
    "block mb-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap";

  return (
    <div className="text-slate-800 dark:text-slate-100 min-h-screen">
      {/* Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Customers
          </h2>
          <p className="text-sm text-gray-400 dark:text-slate-400 mt-0.5">
            Manage customer accounts, KYC verification, and referrals
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowFilters((visible) => !visible)}
            aria-expanded={showFilters}
            aria-controls="customer-filters"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 lg:hidden"
          >
            <Filter size={16} />
            Filters
          </button>
          {(isAdmin || canAdd) && (
            <button
              type="button"
              onClick={handleAdd}
              className="flex items-center gap-2 rounded-xl bg-green-800 px-5 h-10 text-white transition hover:bg-green-900 shadow-sm text-sm font-medium"
            >
              <Plus size={18} /> Add Customer
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* DIRECT INLINE TOOLBAR WITH MULTISELECT DROPDOWNS                           */}
      {/* ========================================================================= */}
      <div
        id="customer-filters"
        className={`${showFilters ? "grid" : "hidden lg:flex"} grid-cols-1 gap-3 mb-5 lg:flex lg:flex-wrap lg:items-end`}
      >
        {/* 1. Search */}
        <div className="w-full min-w-0 lg:max-w-xs lg:flex-1">
          <label className={labelClass}>Search</label>
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search customers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 border border-gray-200 dark:border-gray-700 rounded-xl pl-9 pr-3 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
            />
          </div>
        </div>

        {/* 2. Date Range */}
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

        {/* 3. Source MultiSelect */}
        {/* <div className="w-[220px]">
          <MultiSelectDropdown
            label="Source"
            placeholder="Choose source"
            options={[
              { value: "offline", label: "Offline" },
              { value: "ecommerce", label: "E-commerce" },
              { value: "app", label: "App" },
            ]}
            value={selectedSources}
            onChange={(vals) => setSelectedSources(vals)}
          />
        </div> */}

        {/* 4. Purchase MultiSelect */}
        {/* <div className="w-[220px]">
          <MultiSelectDropdown
            label="Purchase"
            placeholder="Choose type"
            options={[
              { value: "digigold", label: "Digigold" },
              { value: "chit", label: "Chit" },
              { value: "ecommerce", label: "E-Commerce" },
              { value: "loan", label: "Loan" },
            ]}
            value={selectedPurchaseTypes}
            onChange={(vals) => setSelectedPurchaseTypes(vals)}
          />
        </div> */}

        {/* 5. Purchase Status MultiSelect */}
        {/* <div className="w-[220px]">
          <MultiSelectDropdown
            label="Purchase Status"
            placeholder="Choose status"
            options={[
              { value: "1", label: "Active" },
              { value: "0", label: "Inactive" },
            ]}
            value={selectedPurchaseStatuses}
            onChange={(vals) => setSelectedPurchaseStatuses(vals)}
          />
        </div> */}

        {/* 6. Payment Status MultiSelect */}
        {/* <div className="w-[220px]">
          <MultiSelectDropdown
            label="Payment Status"
            placeholder="Choose payment"
            options={[
              { value: "1", label: "Paid" },
              { value: "0", label: "Non Paid" },
            ]}
            value={selectedPaymentStatuses}
            onChange={(vals) => setSelectedPaymentStatuses(vals)}
          />
        </div> */}

        <div className="w-full lg:w-[220px]">
          <MultiSelectDropdown
            label="Source Type"
            placeholder="Choose source type"
            options={sourceOptions}
            value={selectedSourceTypes}
            onChange={setSelectedSourceTypes}
          />
        </div>

        {/* <div className="w-[220px]">
          <MultiSelectDropdown
            label="Payment Activity"
            placeholder="Active / Inactive"
            options={[
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
            value={selectedActivities}
            onChange={setSelectedActivities}
          />
        </div> */}

        {/* <div className="w-[220px]">
          <MultiSelectDropdown
            label="SIP Payment Status"
            placeholder="Choose SIP status"
            options={[
              { value: "paid", label: "Paid" },
              { value: "daily", label: "Daily Non-Paid" },
              { value: "weekly", label: "Weekly Non-Paid" },
              { value: "monthly", label: "Monthly Non-Paid" },
              { value: "quick", label: "Quick Savings Non-Paid" },
            ]}
            value={selectedSipStatuses}
            onChange={setSelectedSipStatuses}
          />
        </div>

        <div className="w-[220px]">
          <MultiSelectDropdown
            label="Chit Payment Status"
            placeholder="Choose chit status"
            options={[
              { value: "paid", label: "Paid" },
              { value: "daily", label: "Daily Non-Paid" },
              { value: "weekly", label: "Weekly Non-Paid" },
              { value: "monthly", label: "Monthly Non-Paid" },
              { value: "flexible", label: "Flexible Non-Paid" },
            ]}
            value={selectedChitStatuses}
            onChange={setSelectedChitStatuses}
          />
        </div> */}

        {/* 7. Account Status MultiSelect */}
        <div className="w-full lg:w-[220px]">
          <MultiSelectDropdown
            label="Account"
            placeholder="Choose status"
            options={[
              { value: "1", label: "Active" },
              { value: "0", label: "Inactive" },
            ]}
            value={selectedAccountStatuses}
            onChange={(vals) => setSelectedAccountStatuses(vals)}
          />
        </div>

        {/* 8. KYC Verification MultiSelect */}
        <div className="w-full lg:w-[220px]">
          <MultiSelectDropdown
            label="KYC Status"
            placeholder="Choose KYC"
            options={[
              { value: "1", label: "Verified" },
              { value: "0", label: "Not Verified" },
            ]}
            value={selectedKycStatuses}
            onChange={(vals) => setSelectedKycStatuses(vals)}
          />
        </div>

        {/* 9. Action Buttons Grouped to the Right */}
        <div className="flex w-full items-end gap-2 lg:ml-auto lg:w-auto">
          {/* Columns Selector Dropdown */}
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

          {/* Clear Filters */}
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

          {/* Export Dropdown Button */}
         {(isAdmin || canExcel || canPdf || canPrint) && (
  <div className="relative min-w-0 flex-1 lg:flex-none" ref={exportRef}>
    <label className={`${labelClass} invisible`}>Export</label>
    <button
      disabled={exporting}
      onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
      className="flex h-10 w-full items-center justify-center gap-1 rounded-xl bg-green-800 px-2 text-white transition hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 shadow-sm text-sm font-medium whitespace-nowrap lg:w-auto lg:gap-2 lg:px-4"
    >
      <Download size={16} />
      {exporting ? "Exporting..." : "Export"}
      <ChevronDown size={14} />
    </button>

    {exportDropdownOpen && (
      <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white shadow-xl py-2 z-50 dark:border-slate-700 dark:bg-[#1c1f2b]">
        {(isAdmin || canPdf) && (
          <button type="button" onClick={() => handleExport("pdf")}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]">
            <FileText size={16} className="text-red-500" /> PDF
          </button>
        )}
        {(isAdmin || canExcel) && (
          <button type="button" onClick={() => handleExport("excel")}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]">
            <Sheet size={16} className="text-emerald-600" /> Excel
          </button>
        )}
        {(isAdmin || canPrint) && (
          <button type="button" onClick={() => handleExport("print")}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]">
            <Printer size={16} className="text-blue-500" /> Print
          </button>
        )}
      </div>
    )}
  </div>
)}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TABLE                                                                     */}
      {/* ========================================================================= */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                  #
                </th>
                {columns.map((column) => {
                  if (!visibleColumns[column.key]) return null;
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
                <th className="whitespace-nowrap px-6 py-4 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td colSpan={visibleCount + 2} className="py-14 text-center">
                    <div className="flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                      <Loader2 size={18} className="animate-spin" /> Loading
                      customers...
                    </div>
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleCount + 2}
                    className="py-14 text-center text-sm text-gray-500 dark:text-gray-400"
                  >
                    No customers found matching your filters.
                  </td>
                </tr>
              ) : (
                customers.map((customer, index) => (
                  <tr
                    key={customer.id}
                    className="transition hover:bg-gray-50 dark:hover:bg-gray-800/50"
                  >
                    <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-500 dark:text-gray-400">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.customerId && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm font-semibold">
                        <Link
                          to={`/customers/view/${customer.id}`}
                          className="text-blue-600 hover:text-blue-800 hover:underline dark:text-blue-400"
                        >
                          {customer.customerId || "-"}
                        </Link>
                      </td>
                    )}

                    {visibleColumns.fullName && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-700 dark:text-gray-300">
                        {customer.fullName || "-"}
                      </td>
                    )}

                    {visibleColumns.phoneNumber && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-700 dark:text-gray-300">
                        {formatPhoneNumber(customer, "-")}
                      </td>
                    )}

                    {visibleColumns.email && (
                      <td className="px-6 py-4 text-sm text-gray-700 dark:text-gray-300">
                        {customer.email || "-"}
                      </td>
                    )}

                    {visibleColumns.referBy && (
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-gray-700 dark:text-gray-300">
                            {customer.referByCustomer?.fullName ||
                              "No Referral"}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleReferralEdit(customer)}
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:border-green-300 hover:bg-green-50 hover:text-green-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-green-700 dark:hover:bg-green-900/20 dark:hover:text-green-400"
                            title={
                              customer.referByCustomer
                                ? "Edit Referral"
                                : "Add Referral"
                            }
                          >
                            <Pencil size={14} />
                          </button>
                        </div>
                      </td>
                    )}
                    {visibleColumns.wallet && (
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="flex flex-col gap-1.5 w-fit">
                          {/* Gold Tag */}
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-slate-50 text-slate-700 border border-slate-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800">
                            <span className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-500">
                              Gold
                            </span>
                            <span className="tabular-nums">
                              {customer.total_save_gold != null
                                ? `${parseFloat(customer.total_save_gold).toFixed(4)} g`
                                : "0.000 g"}
                            </span>
                          </span>

                          {/* Silver Tag */}
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-slate-50 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                            <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                              Silver
                            </span>
                            <span className="tabular-nums">
                              {customer.total_save_silver != null
                                ? `${parseFloat(customer.total_save_silver).toFixed(4)} g`
                                : "0.000 g"}
                            </span>
                          </span>
                        </div>
                      </td>
                    )}

                    {/* {visibleColumns.created && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                        {formatDate(customer.created)}
                      </td>
                    )} */}

                    {visibleColumns.status && (
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${String(customer.status) === "1"
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                            }`}
                        >
                          {getStatus(customer.status)}
                        </span>
                      </td>
                    )}

                    {visibleColumns.isVerified && (
                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() => handleKycEdit(customer)}
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${String(customer.isVerified) === "1"
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                            }`}
                        >
                          {String(customer.isVerified) === "1"
                            ? "Verified"
                            : "Not Verified"}
                        </button>
                      </td>
                    )}

                    {visibleColumns.created && (
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                        {formatDateTime(customer.created)}
                      </td>
                    )}

                   <td className="px-6 py-4">
  <div className="flex items-center justify-center gap-2">
    {(isAdmin || canView) && (
      <button
        type="button"
        onClick={() => navigate(`/customers/view/${customer.id}`)}
        className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-green-600"
        title="View Customer"
      >
        <Eye size={16} />
      </button>
    )}

    {(isAdmin || canEdit) && (
      <button
        type="button"
        onClick={() => handleEdit(customer)}
        className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:border-green-300 hover:bg-green-50 hover:text-green-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-green-700 dark:hover:bg-green-900/20 dark:hover:text-green-400"
        title="Edit Customer"
      >
        <Pencil size={16} />
      </button>
    )}

    {(isAdmin || canDelete) && (
      <button
        type="button"
        disabled={deleteId === customer.id}
        onClick={() => handleDelete(customer.id)}
        className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 bg-white text-red-500 transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-red-700 dark:hover:bg-red-900/20"
        title="Delete Customer"
      >
        {deleteId === customer.id ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Trash2 size={16} />
        )}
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

      {/* ============================================================
          REFERRAL MODAL
      ============================================================ */}
      {showReferralModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl dark:bg-gray-900">
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Edit Referral Customer
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Update the referral customer for{" "}
                  <span className="font-medium">
                    {selectedCustomer?.fullName || "-"}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowReferralModal(false);
                  setSelectedCustomer(null);
                }}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
              >
                ✕
              </button>
            </div>

            <div className="space-y-5 px-6 py-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Current Referral
                </label>
                <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
                  {selectedCustomer?.referByCustomer ? (
                    <div>
                      <div className="font-medium">
                        {selectedCustomer.referByCustomer.fullName}
                      </div>
                      <div className="mt-0.5 text-xs text-gray-500">
                        {selectedCustomer.referByCustomer.customerId}
                      </div>
                    </div>
                  ) : (
                    "No referral customer"
                  )}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Select Referral Customer
                </label>
                {referralLoading ? (
                  <div className="flex h-11 items-center justify-center gap-2 rounded-lg border border-gray-300 text-sm text-gray-500">
                    <Loader2 size={16} className="animate-spin" /> Loading
                    customers...
                  </div>
                ) : (
                  <select
                    value={referralCustomerId}
                    onChange={(e) => setReferralCustomerId(e.target.value)}
                    className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  >
                    <option value="">No Referral</option>
                    {referralCustomers.map((cust) => (
                      <option key={cust.id} value={cust.id}>
                        {cust.fullName || "-"}{" "}
                        {cust.customerId ? `(${cust.customerId})` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-200 px-6 py-4 dark:border-gray-700">
              <button
                type="button"
                onClick={() => {
                  setShowReferralModal(false);
                  setSelectedCustomer(null);
                }}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSaveReferral}
                disabled={referralSaving || referralLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2 text-sm font-medium text-white transition hover:bg-green-900 disabled:opacity-50"
              >
                {referralSaving && (
                  <Loader2 size={16} className="animate-spin" />
                )}
                {referralSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          KYC MODAL
      ============================================================ */}
      {kycCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl dark:bg-gray-900">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4 dark:border-gray-700 dark:bg-gray-900">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                Update KYC Status
              </h2>
              <button
                type="button"
                onClick={() => setKycCustomer(null)}
                className="grid h-9 w-9 place-items-center rounded-full bg-gray-100 text-gray-600 transition hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
                <div className="border-b border-gray-200 bg-gray-50 px-4 py-3 text-sm font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
                  Customer Details
                </div>

                <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-gray-500">Name</p>
                    <p className="mt-1 font-medium text-gray-800 dark:text-gray-200">
                      {kycCustomer.fullName || "-"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Customer ID</p>
                    <p className="mt-1 font-medium text-gray-800 dark:text-gray-200">
                      {kycCustomer.customerId || "-"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Mobile Number</p>
                    <p className="mt-1 font-medium text-gray-800 dark:text-gray-200">
                      {formatPhoneNumber(kycCustomer, "-")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Email</p>
                    <p className="mt-1 font-medium text-gray-800 dark:text-gray-200">
                      {kycCustomer.email || "-"}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-4">
                  <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                    Aadhar / PAN Documents
                  </h4>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Upload clear images of the customer's KYC documents.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <KycImageUpload
                      label="Aadhar Front"
                      fileKey="aadharFront"
                      inputId="kyc-aadhar-front"
                      kycFiles={kycFiles}
                      kycExisting={kycExisting}
                      handleKycFileChange={handleKycFileChange}
                      removeKycFile={removeKycFile}
                      setKycExisting={setKycExisting}
                      kycOcrFields={kycOcrFields}
                      setKycOcrFields={setKycOcrFields}
                      isAadharRequired={isAadharRequired}
                      isPanRequired={isPanRequired}
                      isBankRequired={isBankRequired}
                    />
                  </div>
                  <div>
                    <KycImageUpload
                      label="Aadhar Back"
                      fileKey="aadharBack"
                      inputId="kyc-aadhar-back"
                      kycFiles={kycFiles}
                      kycExisting={kycExisting}
                      handleKycFileChange={handleKycFileChange}
                      removeKycFile={removeKycFile}
                      setKycExisting={setKycExisting}
                      kycOcrFields={kycOcrFields}
                      setKycOcrFields={setKycOcrFields}
                      isAadharRequired={isAadharRequired}
                      isPanRequired={isPanRequired}
                      isBankRequired={isBankRequired}
                    />
                  </div>
                  <div>
                    <KycImageUpload
                      label="PAN Front"
                      fileKey="panFront"
                      inputId="kyc-pan-front"
                      kycFiles={kycFiles}
                      kycExisting={kycExisting}
                      handleKycFileChange={handleKycFileChange}
                      removeKycFile={removeKycFile}
                      setKycExisting={setKycExisting}
                      kycOcrFields={kycOcrFields}
                      setKycOcrFields={setKycOcrFields}
                      isAadharRequired={isAadharRequired}
                      isPanRequired={isPanRequired}
                      isBankRequired={isBankRequired}
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                <h4 className="mb-3 text-sm font-semibold text-gray-800 dark:text-gray-200">
                  Bank Details
                </h4>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Bank Account Number
                      {isBankRequired && (
                        <span className="ml-1 text-red-500">*</span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={kycOcrFields.bankAccountNumber}
                      onChange={(e) =>
                        setKycOcrFields((prev) => ({
                          ...prev,
                          bankAccountNumber: e.target.value,
                        }))
                      }
                      placeholder="Enter bank account number"
                      className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      IFSC Code
                      {isBankRequired && (
                        <span className="ml-1 text-red-500">*</span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={kycOcrFields.bankIfscCode}
                      onChange={(e) =>
                        setKycOcrFields((prev) => ({
                          ...prev,
                          bankIfscCode: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="Enter IFSC code"
                      maxLength={11}
                      className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm uppercase text-gray-900 outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <label className="w-32 text-sm font-medium text-gray-700 dark:text-gray-300">
                    Account Status
                  </label>

                  <select
                    value={kycStatus}
                    onChange={(e) => setKycStatus(e.target.value)}
                    className="h-10 flex-1 rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                  >
                    <option value="1">Verified</option>
                    <option value="0">Not Verified</option>
                    <option value="2">Force Verify</option>
                  </select>
                </div>

                {kycStatus === "2" && (
                  <div className="rounded-xl border border-green-200 bg-green-50/50 p-4 dark:border-green-900 dark:bg-green-900/10">
                    <p className="mb-3 text-sm font-semibold text-gray-800 dark:text-gray-200">
                      Verification Location
                    </p>

                    <div className="flex flex-wrap gap-6">
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                        <input
                          type="radio"
                          name="kycVerificationMode"
                          value="0"
                          checked={kycVerificationMode === "0"}
                          onChange={(e) => {
                            console.log("Event data: ", e.target.value),
                            setKycVerificationMode(e.target.value)
                          }
                          }
                          className="accent-green-700"
                        />
                        Inside App
                        <span>(Customers must complete KYC verification before entering the app.)</span>
                      </label>

                      <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                        <input
                          type="radio"
                          name="kycVerificationMode"
                          value="1"
                          checked={kycVerificationMode === "1"}
                          onChange={(e) => {
                            console.log("Event data: ", e.target.value),
                            setKycVerificationMode(e.target.value)
                          }
                          }
                          className="accent-green-700"
                        />
                        Outside App
                        <span>(Customers must complete KYC verification before accessing the app.)</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={kycLoading}
                  onClick={handleKycUpdate}
                  className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900 disabled:opacity-50"
                >
                  {kycLoading && <Loader2 size={16} className="animate-spin" />}
                  {kycLoading ? "Updating..." : "Update"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerTable;
