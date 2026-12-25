import { formatPhoneNumber } from "@/utils/commonfunctions";
import { useEffect, useMemo, useState } from "react";
import { Eye, Trash2, Pencil, X, Download, Check, Ban } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

const initialColumns = {
  customerName: true,
  customerId: true,
  phone: true,
  bank: true,
  metalType: true,
  metalName: true,
  quantity: true,
  weight: true,
  purity: true,
  photo: true,
  netWeight: true,
  loanAmount: true,
  paymentMethod: true,
  status: true,
};

const initialFilters = {
  search: "",
  metalType: "",
  purity: "",
  paymentMethod: "",
  status: "pending", // opens on the review queue
  from: null,
  to: null,
  sortField: "",
  sortOrder: "",
};

const columns = [
  { key: "customerName", label: "Customer Name" },
  { key: "customerId", label: "Customer ID" },
  { key: "phone", label: "Phone" },
  { key: "bank", label: "Bank Details" },
  { key: "metalType", label: "Metal Type" },
  { key: "metalName", label: "Metal Name" },
  { key: "quantity", label: "Quantity" },
  { key: "weight", label: "Weight (gm)" },
  { key: "purity", label: "Purity" },
  { key: "photo", label: "Photo" },
  { key: "netWeight", label: "Net Weight" },
  { key: "loanAmount", label: "Amount" },
  { key: "paymentMethod", label: "Payment Method" },
  { key: "status", label: "Status" },
];

const STATUS_BADGE = {
  pending: ["In Review", "bg-amber-100 text-amber-700"],
  active: ["Active", "bg-green-100 text-green-700"],
  rejected: ["Rejected", "bg-red-100 text-red-700"],
  closed: ["Closed", "bg-gray-200 text-gray-700"],
};

const inputClass =
  "h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none focus:border-purple-600 disabled:bg-gray-100";

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getPaymentMethodLabel = (value) => {
  if (String(value) === "0") return "Manual";
  if (String(value) === "1") return "Automatic";
  return value || "-";
};

const getStatusLabel = (value) => {
  const s = String(value || "").toLowerCase();
  return STATUS_BADGE[s]?.[0] || value || "-";
};

const getISODate = (value) => {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
};

const parseSummary = (value) => {
  if (!value) return {};
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
};

const normalizePurity = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    value =
      value?.purityName ??
      value?.purityValue ??
      value?.name ??
      value?.value ??
      "";
  }
  return String(value).trim().toLowerCase().replace(/\s+/g, "");
};

const getPurityValue = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    return String(
      value?.purityName ??
        value?.purityValue ??
        value?.name ??
        value?.value ??
        "",
    ).trim();
  }
  return String(value).trim();
};

const getLoanPurity = (loan) => {
  const summary = parseSummary(loan?.summary);
  const items = Array.isArray(summary?.items)
    ? summary.items
    : Array.isArray(loan?.items)
      ? loan.items
      : [];
  const item = items[0] || {};

  const values = [
    loan?.purity,
    item?.purity,
    item?.purityName,
    item?.purityValue,
    summary?.purity,
  ];

  for (const value of values) {
    const purity = getPurityValue(value);
    if (purity && purity !== "-") return purity;
  }
  return "";
};

const getLoanImages = (loan, summary = parseSummary(loan?.summary)) => {
  const images = [];

  if (loan?.photo) images.push(loan.photo);
  if (Array.isArray(loan?.photos)) images.push(...loan.photos);
  if (Array.isArray(loan?.images)) images.push(...loan.images);

  const items = Array.isArray(summary?.items) ? summary.items : [];

  items.forEach((item) => {
    if (Array.isArray(item?.images)) images.push(...item.images);
    if (item?.image) images.push(item.image);
    if (Array.isArray(item?.photos)) images.push(...item.photos);
  });

  return [...new Set(images.filter(Boolean))];
};

const getImageUrl = (image) => {
  const value =
    typeof image === "object"
      ? image?.url || image?.fileName || image?.filename || image?.path
      : image;

  if (!value) return null;

  const stringValue = String(value).trim();

  if (/^https?:\/\//i.test(stringValue)) return stringValue;

  const baseUrl =
    import.meta.env.VITE_BASE_URL || "https://www.dhandigigold.com";

  const clean = stringValue
    .replace(/^\/+/g, "")
    .replace(/^api\/uploads\/pawn\//i, "")
    .replace(/^uploads\/pawn\//i, "")
    .replace(/^pawn\//i, "");

  return `${baseUrl}/uploads/pawn/${clean}`;
};

const maskAccount = (acc) => {
  const s = String(acc || "");
  return s ? `••••${s.slice(-4)}` : "-";
};

const normalizeLoan = (loan) => {
  const summary = parseSummary(loan?.summary);
  const customer = loan?.customer || summary?.customer || {};

  const items = Array.isArray(summary?.items)
    ? summary.items
    : Array.isArray(loan?.items)
      ? loan.items
      : [];

  const item = items[0] || {};
  const photos = getLoanImages(loan, summary);
  const purity = getLoanPurity(loan);

  return {
    ...loan,

    customerName:
      loan?.customerName ||
      summary?.customerName ||
      customer?.name ||
      customer?.fullName ||
      customer?.userName ||
      "",

    customerId:
      loan?.customerId || summary?.customerId || customer?.customerId || "",

    customer,

    bank: loan?.bank || null,

    // `type` is "digital" for app loans, so prefer `metal`
    metalType:
      loan?.metalType || loan?.metal || loan?.type || summary?.metalType || "",

    metalName: loan?.metalName || item?.metalName || item?.name || "",

    quantity: loan?.quantity ?? item?.quantity ?? summary?.quantity ?? 1,

    weight:
      loan?.weight ??
      item?.weight ??
      loan?.totalWeight ??
      summary?.weight ??
      0,

    purity,

    wastagePercent:
      loan?.wastagePercent ??
      item?.wastagePercent ??
      summary?.wastagePercent ??
      0,

    deductionPercent:
      loan?.deductionPercent ??
      item?.deductionPercent ??
      summary?.deductionPercent ??
      0,

    stoneWeight:
      loan?.stoneWeight ?? item?.stoneWeight ?? summary?.stoneWeight ?? 0,

    metalWeight:
      loan?.metalWeight ?? item?.metalWeight ?? summary?.metalWeight ?? 0,

    netWeight:
      loan?.netWeight ??
      item?.netWeight ??
      summary?.netWeight ??
      item?.totalWeight ??
      0,

    loanAmount:
      loan?.loanAmount ??
      loan?.amount ??
      summary?.loanAmount ??
      summary?.totalAmount ??
      item?.amount ??
      0,

    amount:
      loan?.amount ??
      loan?.loanAmount ??
      summary?.loanAmount ??
      summary?.totalAmount ??
      item?.amount ??
      0,

    ratePerGm: loan?.ratePerGm ?? summary?.ratePerGm ?? 0,

    interestRate: loan?.interestRate ?? summary?.interestRate ?? 0,

    interestAmount: loan?.interestAmount ?? summary?.interestAmount ?? 0,

    totalPayable:
      loan?.totalPayable ??
      loan?.maturityAmount ??
      summary?.totalPayable ??
      summary?.maturityAmount ??
      0,

    paidAmount: loan?.paidAmount ?? summary?.paidAmount ?? 0,

    paymentMethod: loan?.paymentMethod ?? summary?.paymentMethod ?? "0",

    status: loan?.status || summary?.status || "active",

    loanDate: loan?.loanDate || loan?.startDate || summary?.loanDate || "",

    maturityDate:
      loan?.maturityDate || loan?.maturity || summary?.maturityDate || "",

    maturity:
      loan?.maturity || loan?.maturityDate || summary?.maturityDate || "",

    notes: loan?.notes || summary?.notes || item?.notes || "",

    subItems: loan?.subItems || item?.subItems || [],

    photos,
  };
};

const calculateLoan = (loan) => {
  const weight = Number(loan?.weight || 0);
  const stoneWeight = Number(loan?.stoneWeight || 0);
  const wastagePercent = Number(loan?.wastagePercent || 0);
  const deductionPercent = Number(loan?.deductionPercent || 0);
  const quantity = Number(loan?.quantity || 1);
  const ratePerGm = Number(loan?.ratePerGm || 0);

  const metalWeight = Math.max(weight - stoneWeight, 0);
  const wastageWeight = (metalWeight * wastagePercent) / 100;
  const deductionWeight = (metalWeight * deductionPercent) / 100;

  const netWeight = Math.max(
    metalWeight - wastageWeight - deductionWeight,
    0,
  );

  const loanAmount = netWeight * ratePerGm * quantity;

  const interestRate = Number(loan?.interestRate || 0);

  const startDate = loan?.loanDate || loan?.startDate || "";
  const maturityDate = loan?.maturityDate || loan?.maturity || "";

  let interestAmount = 0;
  let totalPayable = loanAmount;

  if (startDate && maturityDate) {
    const start = new Date(startDate);
    const maturity = new Date(maturityDate);

    const diffDays =
      (maturity.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);

    const months = diffDays / 30;

    if (Number.isFinite(months) && months >= 0) {
      interestAmount = (loanAmount * interestRate * months) / 100;
      totalPayable = loanAmount + interestAmount;
    }
  } else {
    interestAmount = (loanAmount * interestRate) / 100;
    totalPayable = loanAmount + interestAmount;
  }

  return {
    ...loan,
    ratePerGm,
    metalWeight: metalWeight.toFixed(3),
    wastageWeight: wastageWeight.toFixed(3),
    deductionWeight: deductionWeight.toFixed(3),
    netWeight: netWeight.toFixed(3),
    loanAmount: loanAmount.toFixed(2),
    amount: loanAmount.toFixed(2),
    interestAmount: interestAmount.toFixed(2),
    totalPayable: totalPayable.toFixed(2),
  };
};

function Field({ label, children }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-gray-600">
        {label}
      </label>
      {children}
    </div>
  );
}

export default function PawnLoanList() {
  const [loans, setLoans] = useState([]);
  const [editLoan, setEditLoan] = useState(null);
  const [popupMode, setPopupMode] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const [filters, setFilters] = useState(initialFilters);
  const [visibleColumns, setVisibleColumns] = useState(initialColumns);

  const [purityOptions, setPurityOptions] = useState([]);
  const [purityLoading, setPurityLoading] = useState(false);
  const [exportMenuId, setExportMenuId] = useState(null);

  // review (approve / reject) modal
  const [reviewTarget, setReviewTarget] = useState(null); // { loan, action }
  const [reviewNote, setReviewNote] = useState("");
  const [reviewing, setReviewing] = useState(false);

  const {
    search,
    metalType,
    purity,
    paymentMethod,
    status,
    from,
    to,
    sortField,
    sortOrder,
  } = filters;

  const visibleColumnCount = columns.filter(
    (column) => visibleColumns[column.key],
  ).length;

  const tableColSpan = visibleColumnCount + 2;

  const updateFilter = (key, value) => {
    setPage(1);

    setFilters((prev) => ({
      ...prev,
      [key]:
        key === "purity" || key === "metalType"
          ? String(value || "").trim()
          : value,
    }));
  };

  const fetchPurities = async (metal) => {
    if (!metal) {
      setPurityOptions([]);
      return;
    }

    setPurityLoading(true);

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("purity-list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          metalType: String(metal).toLowerCase(),
          status: "active",
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        setPurityOptions([]);
        return;
      }

      const data = Array.isArray(result.data)
        ? result.data
        : Array.isArray(result.data?.data)
          ? result.data.data
          : [];

      setPurityOptions(data);
    } catch {
      setPurityOptions([]);
    } finally {
      setPurityLoading(false);
    }
  };

  useEffect(() => {
    setFilters((prev) => ({ ...prev, purity: "" }));
    setPage(1);
    fetchPurities(metalType);
  }, [metalType]);

  const filtersConfig = useMemo(
    () => [
      {
        key: "metalType",
        label: "Metal Type",
        placeholder: "Metal Type",
        options: [
          { value: "", label: "All Metals" },
          { value: "gold", label: "Gold" },
          { value: "silver", label: "Silver" },
        ],
      },
      {
        key: "purity",
        label: "Purity",
        placeholder: "Purity",
        disabled: !metalType,
        options: [
          {
            value: "",
            label: metalType ? "All Purities" : "Select Metal First",
          },
          ...purityOptions
            .map((item) => {
              const value = getPurityValue(item);
              return { value, label: value };
            })
            .filter((item) => item.value),
        ],
      },
      {
        key: "paymentMethod",
        label: "Payment Method",
        placeholder: "Payment Method",
        options: [
          { value: "", label: "All" },
          { value: "1", label: "Automatic" },
          { value: "0", label: "Manual" },
        ],
      },
      {
        key: "status",
        label: "Status",
        placeholder: "Status",
        options: [
          { value: "", label: "All" },
          { value: "pending", label: "In Review" },
          { value: "active", label: "Active" },
          { value: "rejected", label: "Rejected" },
          { value: "closed", label: "Closed" },
        ],
      },
    ],
    [metalType, purityOptions],
  );

  const buildLoanParams = ({
    pageNumber = 1,
    pageLimit = limit,
    includePurity = true,
  } = {}) => {
    const params = new URLSearchParams();

    params.set("page", String(pageNumber));
    params.set("limit", String(pageLimit));

    if (search) params.set("search", search);
    if (from) params.set("fromDate", getISODate(from));
    if (to) params.set("toDate", getISODate(to));
    if (metalType) params.set("metalType", String(metalType).trim());
    if (includePurity && purity) params.set("purity", String(purity).trim());
    if (paymentMethod !== "") params.set("paymentMethod", paymentMethod);
    if (status) params.set("status", status);
    if (sortField) params.set("sortField", sortField);

    params.set("sortOrder", sortOrder || "desc");

    return params;
  };

  const fetchLoans = async () => {
    setLoading(true);

    try {
      const token = localStorage.getItem("token");

      const purityFilter = normalizePurity(purity);
      const useClientPurityFilter = Boolean(purityFilter);

      const params = buildLoanParams({
        pageNumber: useClientPurityFilter ? 1 : page,
        pageLimit: useClientPurityFilter ? 100000 : limit,
        includePurity: !useClientPurityFilter,
      });

      const response = await fetch(
        `${GetbaseUrl_Url("pawn-broking-loan-list")}?${params.toString()}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        toast.error(result.message || "Failed to fetch pawn loans");
        setLoans([]);
        setTotalPages(1);
        setTotalCount(0);
        return;
      }

      const rawData = Array.isArray(result.data) ? result.data : [];

      let normalizedData = rawData.map(normalizeLoan);

      if (useClientPurityFilter) {
        normalizedData = normalizedData.filter(
          (loan) => normalizePurity(loan.purity) === purityFilter,
        );

        const filteredTotal = normalizedData.length;
        const calculatedPages = Math.max(1, Math.ceil(filteredTotal / limit));

        const start = (page - 1) * limit;
        const end = start + limit;

        setLoans(normalizedData.slice(start, end));
        setTotalCount(filteredTotal);
        setTotalPages(calculatedPages);

        if (page > calculatedPages && calculatedPages > 0) {
          setPage(calculatedPages);
        }
      } else {
        setLoans(normalizedData);

        setTotalPages(
          Number(result.totalPages || result.pagination?.totalPages || 1),
        );

        setTotalCount(
          Number(
            result.totalCount ||
              result.pagination?.totalCount ||
              result.count ||
              rawData.length,
          ),
        );
      }
    } catch {
      toast.error("Failed to fetch pawn loans");
      setLoans([]);
      setTotalPages(1);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLoans();
  }, [
    page,
    limit,
    search,
    from,
    to,
    metalType,
    purity,
    paymentMethod,
    status,
    sortField,
    sortOrder,
  ]);

  const handleSort = (field) => {
    setPage(1);

    setFilters((prev) => {
      if (prev.sortField !== field) {
        return { ...prev, sortField: field, sortOrder: "asc" };
      }
      if (prev.sortOrder === "asc") {
        return { ...prev, sortField: field, sortOrder: "desc" };
      }
      return { ...prev, sortField: "", sortOrder: "" };
    });
  };

  const handleView = (loan) => {
    const normalized = normalizeLoan(loan);

    setPopupMode("view");
    setEditLoan(normalized);

    if (normalized.metalType) fetchPurities(normalized.metalType);
  };

  const handleEdit = (loan) => {
    const normalized = normalizeLoan(loan);

    setPopupMode("edit");
    setEditLoan(normalized);

    fetchPurities(normalized.metalType);
    fetchEditRate(normalized.metalType);
  };

  const handleClosePopup = () => {
    setPopupMode("");
    setEditLoan(null);
  };

  const updateEditCalculation = (field, value) => {
    setEditLoan((prev) => {
      const updated = { ...prev, [field]: value };

      const weight = Number(updated.weight || 0);
      const stoneWeight = Number(updated.stoneWeight || 0);
      const wastagePercent = Number(updated.wastagePercent || 0);
      const deductionPercent = Number(updated.deductionPercent || 0);
      const quantity = Number(updated.quantity || 1);
      const ratePerGm = Number(updated.ratePerGm || 0);

      const metalWeight = Math.max(weight - stoneWeight, 0);
      const wastageWeight = (metalWeight * wastagePercent) / 100;
      const deductionWeight = (metalWeight * deductionPercent) / 100;

      const calculatedNetWeight = Math.max(
        metalWeight - wastageWeight - deductionWeight,
        0,
      );

      const netWeight =
        field === "netWeight" ? Number(value || 0) : calculatedNetWeight;

      const loanAmount = netWeight * ratePerGm * quantity;

      return {
        ...updated,
        metalWeight: metalWeight.toFixed(3),
        wastageWeight: wastageWeight.toFixed(3),
        deductionWeight: deductionWeight.toFixed(3),
        netWeight:
          field === "netWeight" ? value : calculatedNetWeight.toFixed(3),
        loanAmount: loanAmount.toFixed(2),
        amount: loanAmount.toFixed(2),
      };
    });
  };

  const fetchEditRate = async (metal) => {
    if (!metal) return;

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("pawn-broking-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ type: String(metal).toLowerCase() }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) return;

      const settings = Array.isArray(result.data) ? result.data[0] : result.data;

      const rate = Number(settings?.ratePerGm || 0);

      setEditLoan((prev) => {
        if (!prev) return prev;
        return calculateLoan({ ...prev, ratePerGm: rate });
      });
    } catch {}
  };

  const handleEditChange = (key, value) => {
    setEditLoan((prev) => ({
      ...prev,
      [key]: key === "purity" ? String(value).trim() : value,
    }));
  };

  const handleSaveEdit = async () => {
    if (!editLoan?.id) {
      toast.error("Loan ID is missing");
      return;
    }

    setSavingEdit(true);

    try {
      const token = localStorage.getItem("token");
      const calculated = calculateLoan(editLoan);

      const customerName =
        editLoan.customerName ||
        editLoan.customer?.name ||
        editLoan.customer?.customerName ||
        "";

      const customerId =
        editLoan.customerId || editLoan.customer?.customerId || null;

      const loanAmount = Number(calculated.loanAmount || 0);
      const interestRate = Number(editLoan.interestRate || 0);
      const interestAmount = Number(calculated.interestAmount || 0);
      const totalPayable = Number(calculated.totalPayable || 0);
      const ratePerGm = Number(editLoan.ratePerGm || 0);

      const paidAmount = Number(
        editLoan.paidAmount ?? editLoan.paymentAmount ?? 0,
      );

      const maturityDate = editLoan.maturityDate || editLoan.maturity || "";

      const purityText = String(editLoan.purity || "").trim();

      const existingSummary = parseSummary(editLoan.summary);

      const existingItems = Array.isArray(existingSummary?.items)
        ? existingSummary.items
        : Array.isArray(editLoan.items)
          ? editLoan.items
          : [];

      const updatedFirstItem = {
        ...(existingItems[0] || {}),
        metalType: editLoan.metalType || "",
        metalName: editLoan.metalName || "",
        quantity: Number(editLoan.quantity || 1),
        weight: Number(editLoan.weight || 0),
        purity: purityText,
        purityName: purityText,
        purityValue: purityText,
        wastagePercent: Number(editLoan.wastagePercent || 0),
        deductionPercent: Number(editLoan.deductionPercent || 0),
        stoneWeight: Number(editLoan.stoneWeight || 0),
        metalWeight: Number(calculated.metalWeight || 0),
        netWeight: Number(calculated.netWeight || 0),
        amount: loanAmount,
      };

      const updatedItems = existingItems.length
        ? existingItems.map((item, index) =>
            index === 0 ? updatedFirstItem : item,
          )
        : [updatedFirstItem];

      const summary = {
        ...existingSummary,
        customer: {
          ...(editLoan.customer || {}),
          id: editLoan.customer?.id || null,
          customerId,
          name: customerName,
          email: editLoan.customer?.email || null,
          phone: editLoan.customer?.phone || null,
        },
        customerId,
        customerName,
        metalType: editLoan.metalType || "",
        metalName: editLoan.metalName || "",
        quantity: Number(editLoan.quantity || 1),
        weight: Number(editLoan.weight || 0),
        purity: purityText,
        purityName: purityText,
        purityValue: purityText,
        wastagePercent: Number(editLoan.wastagePercent || 0),
        deductionPercent: Number(editLoan.deductionPercent || 0),
        stoneWeight: Number(editLoan.stoneWeight || 0),
        metalWeight: Number(calculated.metalWeight || 0),
        netWeight: Number(calculated.netWeight || 0),
        ratePerGm,
        totalAmount: loanAmount,
        loanAmount,
        paidAmount,
        interestRate,
        interestAmount,
        totalPayable,
        maturityAmount: totalPayable,
        paymentMethod: String(editLoan.paymentMethod ?? "0"),
        loanDate: editLoan.loanDate || editLoan.startDate || "",
        maturityDate,
        status: editLoan.status || "active",
        notes: editLoan.notes || "",
        photos: editLoan.photos || [],
        subItems: editLoan.subItems || [],
        items: updatedItems,
      };

      const payload = {
        id: editLoan.id,
        customerId,
        customerName,
        metalType: editLoan.metalType || "",
        metalName: editLoan.metalName || "",
        quantity: Number(editLoan.quantity || 1),
        weight: Number(editLoan.weight || 0),
        purity: purityText,
        wastagePercent: Number(editLoan.wastagePercent || 0),
        deductionPercent: Number(editLoan.deductionPercent || 0),
        stoneWeight: Number(editLoan.stoneWeight || 0),
        metalWeight: Number(calculated.metalWeight || 0),
        netWeight: Number(calculated.netWeight || 0),
        ratePerGm,
        loanAmount,
        totalAmount: loanAmount,
        paidAmount,
        interestRate,
        interestAmount,
        totalPayable,
        maturityDate,
        paymentMethod: String(editLoan.paymentMethod ?? "0"),
        status: editLoan.status || "active",
        notes: editLoan.notes || "",
        summary,
      };

      const response = await fetch(
        GetbaseUrl_Url(`pawn-broking-update-loan/${editLoan.id}`),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(payload),
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        toast.error(result.message || "Failed to update loan");
        return;
      }

      toast.success("Pawn loan updated successfully");

      handleClosePopup();
      await fetchLoans();
    } catch {
      toast.error("Failed to update pawn loan");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (loan) => {
    if (!loan?.id) {
      toast.error("Loan ID is missing");
      return;
    }

    const confirmed = await confirmToggle(
      "Delete Pawn Loan",
      "Are you sure you want to delete this pawn loan?",
    );

    if (!confirmed) return;

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("pawn-broking-delete"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ id: loan.id }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        toast.error(result.message || "Failed to delete loan");
        return;
      }

      toast.success("Pawn loan deleted successfully");

      await fetchLoans();
    } catch {
      toast.error("Failed to delete pawn loan");
    }
  };

  // ── Approve / Reject (In Review) with note ──
  const openReview = (loan, action) => {
    setReviewNote("");
    setReviewTarget({ loan, action });
  };

  const closeReview = () => {
    if (reviewing) return;
    setReviewTarget(null);
    setReviewNote("");
  };

  const submitReview = async () => {
    const { loan, action } = reviewTarget;
    const note = reviewNote.trim();

    if (action === "reject" && !note) {
      toast.error("Please enter a rejection note");
      return;
    }

    setReviewing(true);

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        GetbaseUrl_Url(
          action === "approve" ? "pawn-broking-approve" : "pawn-broking-reject",
        ),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ id: loan.id, reason: note }),
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        toast.error(result.message || `Failed to ${action} loan`);
        return;
      }

      toast.success(result.message);
      setReviewTarget(null);
      setReviewNote("");
      await fetchLoans();
    } catch {
      toast.error(`Failed to ${action} loan`);
    } finally {
      setReviewing(false);
    }
  };

  const getCellValue = (loan, key) => {
    switch (key) {
      case "customerName":
        return loan.customerName || "-";

      case "customerId":
        return loan.customerId || "-";

      case "phone":
        return formatPhoneNumber(loan.customer, "-");

      case "bank": {
        const b = loan.bank;

        if (!b) {
          return <span className="text-xs text-gray-400">Not added</span>;
        }

        return (
          <div className="text-xs leading-5">
            <div className="font-medium">{b.bankName || "-"}</div>
            <div className="text-gray-500">
              {maskAccount(b.accountNumber)} · {b.ifsc || "-"}
            </div>
          </div>
        );
      }

      case "metalType":
        return String(loan.metalType || "").toUpperCase() || "-";

      case "metalName":
        return loan.metalName || "-";

      case "quantity":
        return loan.quantity ?? 1;

      case "weight":
        return Number(loan.weight || 0).toFixed(3);

      case "purity":
        return loan.purity || "-";

      case "photo": {
        const src = getImageUrl(loan.photos?.[0]);

        return src ? (
          <img
            src={src}
            alt="Pawn"
            className="h-10 w-10 rounded-md border object-cover"
          />
        ) : (
          <span className="text-xs text-gray-400">No Image</span>
        );
      }

      case "netWeight":
        return Number(loan.netWeight || 0).toFixed(3);

      case "loanAmount":
        return `₹${formatMoney(loan.loanAmount)}`;

      case "paymentMethod":
        return getPaymentMethodLabel(loan.paymentMethod);

      case "status": {
        const s = String(loan.status || "").toLowerCase();
        const [label, cls] = STATUS_BADGE[s] || [
          loan.status || "-",
          "bg-gray-100 text-gray-700",
        ];

        return (
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}
          >
            {label}
          </span>
        );
      }

      default:
        return "-";
    }
  };

  // Plain-text value used for both PDF and Excel exports
  const getExportCellValue = (loan, key) => {
    switch (key) {
      case "customerName":
        return loan.customerName || "-";

      case "customerId":
        return loan.customerId || "-";

      case "phone":
        return formatPhoneNumber(loan.customer, "-");

      case "bank":
        return loan.bank
          ? `${loan.bank.bankName || ""} ${loan.bank.accountNumber || ""} ${loan.bank.ifsc || ""}`.trim() ||
              "-"
          : "-";

      case "metalType":
        return String(loan.metalType || "").toUpperCase() || "-";

      case "metalName":
        return loan.metalName || "-";

      case "quantity":
        return loan.quantity ?? 1;

      case "weight":
        return Number(loan.weight || 0).toFixed(3);

      case "purity":
        return loan.purity || "-";

      case "photo":
        return getLoanImages(loan).length ? "Available" : "No Image";

      case "netWeight":
        return Number(loan.netWeight || 0).toFixed(3);

      case "loanAmount":
        return `₹${formatMoney(loan.loanAmount)}`;

      case "paymentMethod":
        return getPaymentMethodLabel(loan.paymentMethod);

      case "status":
        return getStatusLabel(loan.status);

      default:
        return "-";
    }
  };

  const getPdfCellValue = (loan, key) => String(getExportCellValue(loan, key));

  const fetchAllExportLoans = async () => {
    const token = localStorage.getItem("token");

    const useClientPurityFilter = Boolean(normalizePurity(purity));

    const pageLimit = 100;

    let allLoans = [];
    let currentPage = 1;
    let totalPagesFromServer = 1;

    while (currentPage <= totalPagesFromServer) {
      const params = buildLoanParams({
        pageNumber: currentPage,
        pageLimit,
        includePurity: !useClientPurityFilter,
      });

      const response = await fetch(
        `${GetbaseUrl_Url("pawn-broking-loan-list")}?${params.toString()}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to fetch records");
      }

      const rows = Array.isArray(result.data) ? result.data : [];

      allLoans.push(...rows.map(normalizeLoan));

      const serverTotalPages = Number(
        result.totalPages || result.pagination?.totalPages || 0,
      );

      const serverTotalCount = Number(
        result.totalCount ||
          result.pagination?.totalCount ||
          result.count ||
          0,
      );

      if (serverTotalPages > 0) {
        totalPagesFromServer = serverTotalPages;
      } else if (serverTotalCount > 0) {
        totalPagesFromServer = Math.max(
          1,
          Math.ceil(serverTotalCount / pageLimit),
        );
      } else if (rows.length === pageLimit) {
        totalPagesFromServer = currentPage + 1;
      } else {
        totalPagesFromServer = currentPage;
      }

      if (!rows.length) break;

      currentPage += 1;
    }

    if (useClientPurityFilter) {
      const selectedPurity = normalizePurity(purity);

      allLoans = allLoans.filter(
        (loan) => normalizePurity(getLoanPurity(loan)) === selectedPurity,
      );
    }

    return allLoans;
  };

  const exportLoans = async (type) => {
    try {
      setLoading(true);
      setExportMenuId(null);

      const exportData = await fetchAllExportLoans();

      if (!exportData.length) {
        toast.error("No data available for export");
        return;
      }

      const visibleExportColumns = columns.filter(
        (column) => visibleColumns[column.key],
      );

      if (type === "excel") {
        const rows = exportData.map((loan, index) => {
          const row = { "S.No": index + 1 };

          visibleExportColumns.forEach((column) => {
            row[column.label] = getExportCellValue(loan, column.key);
          });

          return row;
        });

        const worksheet = XLSX.utils.json_to_sheet(rows);

        worksheet["!cols"] = Object.keys(rows[0] || {}).map(() => ({
          wch: 20,
        }));

        const workbook = XLSX.utils.book_new();

        XLSX.utils.book_append_sheet(workbook, worksheet, "Pawn Loans");

        XLSX.writeFile(workbook, "pawn-loans.xlsx");

        toast.success(`${exportData.length} records exported to Excel`);

        return;
      }

      const doc = new jsPDF({
        orientation: visibleExportColumns.length > 7 ? "landscape" : "portrait",
        unit: "mm",
        format: "a4",
      });

      const head = [["S.No", ...visibleExportColumns.map((c) => c.label)]];

      const body = exportData.map((loan, index) => [
        index + 1,
        ...visibleExportColumns.map((column) =>
          getPdfCellValue(loan, column.key),
        ),
      ]);

      doc.setFontSize(15);
      doc.text("Pawn Loan Report", 8, 11);

      doc.setFontSize(8);
      doc.text(`Total Records: ${exportData.length}`, 8, 17);

      const filterParts = [];

      if (search) filterParts.push(`Search: ${search}`);
      if (metalType)
        filterParts.push(`Metal: ${String(metalType).toUpperCase()}`);
      if (purity) filterParts.push(`Purity: ${purity}`);
      if (paymentMethod !== "")
        filterParts.push(`Payment: ${getPaymentMethodLabel(paymentMethod)}`);
      if (status) filterParts.push(`Status: ${getStatusLabel(status)}`);

      if (filterParts.length) {
        doc.setFontSize(7);
        doc.text(filterParts.join(" | "), 8, 22);
      }

      autoTable(doc, {
        startY: filterParts.length ? 27 : 21,
        head,
        body,
        theme: "grid",
        margin: { left: 6, right: 6 },
        styles: {
          fontSize: 6,
          cellPadding: 1.5,
          overflow: "linebreak",
          valign: "middle",
        },
        headStyles: { fontSize: 6, fontStyle: "bold" },
        bodyStyles: { fontSize: 6 },
      });

      if (type === "view") {
        const blob = doc.output("blob");
        const url = URL.createObjectURL(blob);

        window.open(url, "_blank", "noopener,noreferrer");

        setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 60000);

        return;
      }

      doc.save("pawn-loans.pdf");

      toast.success(`${exportData.length} records exported to PDF`);
    } catch (error) {
      console.error("Export error:", error);
      toast.error(error?.message || "Failed to export");
    } finally {
      setLoading(false);
      setExportMenuId(null);
    }
  };

  const clearFilters = () => {
    setFilters({ ...initialFilters });
    setPage(1);
  };

  const getSortIndicator = (field) => {
    if (sortField !== field) return "";
    return sortOrder === "asc" ? " ↑" : " ↓";
  };

  const calculatedEditLoan = editLoan ? calculateLoan(editLoan) : null;
  const isPendingLoan = String(editLoan?.status || "").toLowerCase() === "pending";

  return (
    <div className="w-full space-y-4">
      <TableToolbar
        search={search}
        onSearchChange={(value) => updateFilter("search", value)}
        filters={filtersConfig}
        filterValues={filters}
        onFilterChange={updateFilter}
        columns={columns}
        visibleColumns={visibleColumns}
        onColumnsChange={setVisibleColumns}
        onClearFilters={clearFilters}
        exportMenuId={exportMenuId}
        setExportMenuId={setExportMenuId}
        onExport={(type) => exportLoans(type)}
      />

      {metalType && (
        <div className="flex items-center gap-2 rounded-lg border border-purple-100 bg-purple-50 px-3 py-2 text-xs text-purple-700">
          <span className="font-medium">{String(metalType).toUpperCase()}</span>

          <span>•</span>

          <span>
            {purityLoading
              ? "Loading purities..."
              : purityOptions.length
                ? `${purityOptions.length} purities available`
                : "No active purities found"}
          </span>

          {purity && (
            <>
              <span>•</span>
              <span className="font-semibold">Filter: {purity}</span>
            </>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-[1500px] w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-3 text-left text-xs font-semibold text-gray-600">
                  S.No
                </th>

                {columns
                  .filter((column) => visibleColumns[column.key])
                  .map((column) => {
                    const sortable = [
                      "customerName",
                      "customerId",
                      "metalType",
                      "loanAmount",
                      "paymentMethod",
                    ].includes(column.key);

                    return (
                      <th
                        key={column.key}
                        onClick={() => sortable && handleSort(column.key)}
                        className={`px-3 py-3 text-left text-xs font-semibold text-gray-600 ${
                          sortable
                            ? "cursor-pointer select-none hover:text-purple-600"
                            : ""
                        }`}
                      >
                        {column.label}
                        {sortable && getSortIndicator(column.key)}
                      </th>
                    );
                  })}

                <th className="px-3 py-3 text-center text-xs font-semibold text-gray-600">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={tableColSpan}
                    className="py-12 text-center text-sm text-gray-500"
                  >
                    Loading...
                  </td>
                </tr>
              ) : loans.length === 0 ? (
                <tr>
                  <td
                    colSpan={tableColSpan}
                    className="py-12 text-center text-sm text-gray-500"
                  >
                    No pawn loans found
                  </td>
                </tr>
              ) : (
                loans.map((loan, index) => (
                  <tr
                    key={`${loan.id}-${loan.itemIndex ?? index}`}
                    className="hover:bg-gray-50"
                  >
                    <td className="px-3 py-3 text-sm text-gray-700">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {columns
                      .filter((column) => visibleColumns[column.key])
                      .map((column) => (
                        <td
                          key={column.key}
                          className="px-3 py-3 text-sm text-gray-700"
                        >
                          {getCellValue(loan, column.key)}
                        </td>
                      ))}

                    <td className="px-3 py-3">
                      <div className="flex items-center justify-center gap-2">
                        {String(loan.status).toLowerCase() === "pending" && (
                          <>
                            <button
                              type="button"
                              onClick={() => openReview(loan, "approve")}
                              className="rounded-lg p-2 text-green-600 hover:bg-green-50"
                              title="Approve"
                            >
                              <Check size={17} />
                            </button>

                            <button
                              type="button"
                              onClick={() => openReview(loan, "reject")}
                              className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                              title="Reject"
                            >
                              <Ban size={17} />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleView(loan)}
                          className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                          title="View"
                        >
                          <Eye size={17} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEdit(loan)}
                          className="rounded-lg p-2 text-purple-600 hover:bg-purple-50"
                          title="Edit"
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(loan)}
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                          title="Delete"
                        >
                          <Trash2 size={17} />
                        </button>

                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setExportMenuId(
                                exportMenuId === loan.id ? null : loan.id,
                              )
                            }
                            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
                            title="Download"
                          >
                            <Download size={17} />
                          </button>

                          {exportMenuId === loan.id && (
                            <div className="absolute right-0 top-10 z-50 w-44 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg">
                              <button
                                type="button"
                                onClick={() => exportLoans("view")}
                                className="block w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50"
                              >
                                View PDF
                              </button>

                              <button
                                type="button"
                                onClick={() => exportLoans("pdf")}
                                className="block w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50"
                              >
                                Download PDF
                              </button>

                              <button
                                type="button"
                                onClick={() => exportLoans("excel")}
                                className="block w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50"
                              >
                                Download Excel
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-gray-200 px-4 py-3">
          <TablePagination
            page={page}
            limit={limit}
            totalPages={totalPages}
            totalCount={totalCount}
            onPageChange={setPage}
            onLimitChange={(value) => {
              setLimit(Number(value));
              setPage(1);
            }}
          />
        </div>
      </div>

      {/* ── View / Edit popup ── */}
      {editLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[95vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  {popupMode === "edit" ? "Edit Pawn Loan" : "Pawn Loan Details"}
                </h2>

                <p className="text-xs text-gray-500">
                  {editLoan.pawnOrderNo || `Loan #${editLoan.id}`}
                </p>
              </div>

              <button
                type="button"
                onClick={handleClosePopup}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6 p-5">
              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900">
                  Customer Details
                </h3>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <Field label="Customer Name">
                    <input
                      className={inputClass}
                      value={editLoan.customerName || ""}
                      readOnly
                    />
                  </Field>

                  <Field label="Customer ID">
                    <input
                      className={inputClass}
                      value={editLoan.customerId || ""}
                      disabled
                    />
                  </Field>

                  <Field label="Phone">
                    <input
                      className={inputClass}
                      value={editLoan.customer?.phone || ""}
                      disabled
                    />
                  </Field>

                  <Field label="Email">
                    <input
                      className={inputClass}
                      value={editLoan.customer?.email || ""}
                      disabled
                    />
                  </Field>

                  <Field label="Status">
                    <select
                      className={inputClass}
                      value={editLoan.status || "active"}
                      disabled={popupMode === "view" || isPendingLoan}
                      onChange={(e) =>
                        handleEditChange("status", e.target.value)
                      }
                    >
                      <option value="pending">In Review</option>
                      <option value="active">Active</option>
                      <option value="rejected">Rejected</option>
                      <option value="closed">Closed</option>
                    </select>
                    {isPendingLoan && popupMode === "edit" && (
                      <p className="mt-1 text-xs text-amber-600">
                        Use Approve / Reject in the list to change this status.
                      </p>
                    )}
                  </Field>
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900">
                  Bank Details
                </h3>

                {editLoan.bank ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <Field label="Account Holder">
                      <input
                        className={inputClass}
                        value={editLoan.bank.holderName || ""}
                        disabled
                      />
                    </Field>

                    <Field label="Bank Name">
                      <input
                        className={inputClass}
                        value={editLoan.bank.bankName || ""}
                        disabled
                      />
                    </Field>

                    <Field label="Branch">
                      <input
                        className={inputClass}
                        value={editLoan.bank.branch || ""}
                        disabled
                      />
                    </Field>

                    <Field label="Account Number">
                      <input
                        className={inputClass}
                        value={editLoan.bank.accountNumber || ""}
                        disabled
                      />
                    </Field>

                    <Field label="IFSC">
                      <input
                        className={inputClass}
                        value={editLoan.bank.ifsc || ""}
                        disabled
                      />
                    </Field>

                    <Field label="UPI ID">
                      <input
                        className={inputClass}
                        value={editLoan.bank.upiId || ""}
                        disabled
                      />
                    </Field>

                    <Field label="Verification Status">
                      <input
                        className={inputClass}
                        value={editLoan.bank.verificationStatus || ""}
                        disabled
                      />
                    </Field>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-sm text-gray-400">
                    Customer has not added bank details
                  </div>
                )}
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900">
                  Loan Details
                </h3>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <Field label="Metal Type">
                    <select
                      className={inputClass}
                      value={editLoan.metalType || ""}
                      disabled
                    >
                      <option value="gold">Gold</option>
                      <option value="silver">Silver</option>
                    </select>
                  </Field>

                  <Field label="Metal Name">
                    <input
                      className={inputClass}
                      value={editLoan.metalName || ""}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        handleEditChange("metalName", e.target.value)
                      }
                    />
                  </Field>

                  <Field label="Purity">
                    <select
                      className={inputClass}
                      value={String(editLoan.purity || "").trim()}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        handleEditChange("purity", e.target.value)
                      }
                    >
                      <option value="">Select Purity</option>

                      {purityOptions.map((item) => {
                        const value = getPurityValue(item);

                        if (!value) return null;

                        return (
                          <option key={item.id ?? value} value={value}>
                            {value}
                          </option>
                        );
                      })}
                    </select>
                  </Field>

                  <Field label="Quantity">
                    <input
                      type="number"
                      className={inputClass}
                      value={editLoan.quantity ?? 1}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        handleEditChange("quantity", e.target.value)
                      }
                    />
                  </Field>

                  <Field label="Weight (gm)">
                    <input
                      type="number"
                      step="0.001"
                      className={inputClass}
                      value={editLoan.weight ?? ""}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        updateEditCalculation("weight", e.target.value)
                      }
                    />
                  </Field>

                  <Field label="Stone Weight">
                    <input
                      type="number"
                      step="0.001"
                      className={inputClass}
                      value={editLoan.stoneWeight ?? 0}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        updateEditCalculation("stoneWeight", e.target.value)
                      }
                    />
                  </Field>

                  <Field label="Wastage %">
                    <input
                      type="number"
                      step="0.01"
                      className={inputClass}
                      value={editLoan.wastagePercent ?? 0}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        updateEditCalculation("wastagePercent", e.target.value)
                      }
                    />
                  </Field>

                  <Field label="Deduction %">
                    <input
                      type="number"
                      step="0.01"
                      className={inputClass}
                      value={editLoan.deductionPercent ?? 0}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        updateEditCalculation(
                          "deductionPercent",
                          e.target.value,
                        )
                      }
                    />
                  </Field>

                  <Field label="Net Weight">
                    <input
                      type="number"
                      step="0.001"
                      className={inputClass}
                      value={editLoan.netWeight ?? ""}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        updateEditCalculation("netWeight", e.target.value)
                      }
                    />
                  </Field>

                  <Field label="Loan Date">
                    <input
                      type="date"
                      className={inputClass}
                      value={
                        editLoan.loanDate
                          ? String(editLoan.loanDate).slice(0, 10)
                          : ""
                      }
                      disabled
                    />
                  </Field>

                  <Field label="Maturity Date">
                    <input
                      type="date"
                      className={inputClass}
                      value={
                        editLoan.maturityDate
                          ? String(editLoan.maturityDate).slice(0, 10)
                          : ""
                      }
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        handleEditChange("maturityDate", e.target.value)
                      }
                    />
                  </Field>

                  <Field label="Payment Method">
                    <select
                      className={inputClass}
                      value={String(editLoan.paymentMethod ?? "0")}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        handleEditChange("paymentMethod", e.target.value)
                      }
                    >
                      <option value="0">Manual</option>
                      <option value="1">Automatic</option>
                    </select>
                  </Field>
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900">
                  Financial Details
                </h3>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <Field label="Rate Per Gram">
                    <input
                      type="number"
                      step="0.01"
                      className={inputClass}
                      value={editLoan.ratePerGm ?? 0}
                      readOnly
                    />
                  </Field>

                  <Field label="Loan Amount">
                    <input
                      className={inputClass}
                      value={`₹${formatMoney(editLoan?.loanAmount)}`}
                      readOnly
                    />
                  </Field>

                  <Field label="Paid Amount">
                    <input
                      className={inputClass}
                      value={`₹${formatMoney(editLoan.paidAmount)}`}
                      disabled
                    />
                  </Field>

                  <Field label="Interest Rate">
                    <input
                      type="number"
                      step="0.01"
                      className={inputClass}
                      value={editLoan.interestRate ?? 0}
                      disabled={popupMode === "view"}
                      onChange={(e) =>
                        handleEditChange("interestRate", e.target.value)
                      }
                    />
                  </Field>

                  <Field label="Interest Amount">
                    <input
                      className={inputClass}
                      value={`₹${formatMoney(calculatedEditLoan?.interestAmount)}`}
                      disabled
                    />
                  </Field>

                  <Field label="Total Payable">
                    <input
                      className={inputClass}
                      value={`₹${formatMoney(calculatedEditLoan?.totalPayable)}`}
                      disabled
                    />
                  </Field>
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900">
                  Photos
                </h3>

                {editLoan.photos?.length ? (
                  <div className="flex flex-wrap gap-3">
                    {editLoan.photos.map((image, index) => {
                      const src = getImageUrl(image);

                      if (!src) return null;

                      return (
                        <img
                          key={index}
                          src={src}
                          alt={`Pawn ${index + 1}`}
                          className="h-28 w-28 rounded-lg border object-cover"
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-400">
                    No Image
                  </div>
                )}
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900">
                  Notes
                </h3>

                <textarea
                  className="min-h-[100px] w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-purple-600 disabled:bg-gray-100"
                  value={editLoan.notes || ""}
                  disabled={popupMode === "view"}
                  onChange={(e) => handleEditChange("notes", e.target.value)}
                />
              </section>
            </div>

            {popupMode === "edit" && (
              <div className="sticky bottom-0 flex justify-end gap-3 border-t bg-white px-5 py-4">
                <button
                  type="button"
                  onClick={handleClosePopup}
                  className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={savingEdit}
                  className="rounded-lg bg-purple-600 px-5 py-2 text-sm font-medium text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Approve / Reject modal ── */}
      {reviewTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-lg font-semibold text-gray-900">
              {reviewTarget.action === "approve"
                ? "Approve Pawn Loan"
                : "Reject Pawn Loan"}
            </h3>

            <p className="mt-1 text-xs text-gray-500">
              {reviewTarget.loan.pawnOrderNo} ·{" "}
              {reviewTarget.loan.customerName || "-"} · ₹
              {formatMoney(reviewTarget.loan.loanAmount)}
            </p>

            {reviewTarget.loan.bank && (
              <div className="mt-3 rounded-lg bg-gray-50 p-3 text-xs text-gray-700">
                <div className="font-medium">
                  {reviewTarget.loan.bank.holderName || "-"}
                </div>
                <div>
                  {reviewTarget.loan.bank.bankName || "-"} ·{" "}
                  {reviewTarget.loan.bank.accountNumber || "-"} ·{" "}
                  {reviewTarget.loan.bank.ifsc || "-"}
                </div>
              </div>
            )}

            <label className="mb-1 mt-4 block text-xs font-medium text-gray-600">
              Note {reviewTarget.action === "reject" ? "(required)" : "(optional)"}
            </label>

            <textarea
              className="min-h-[100px] w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-purple-600"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder={
                reviewTarget.action === "approve"
                  ? "Add a note for this approval"
                  : "Reason for rejection"
              }
            />

            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeReview}
                disabled={reviewing}
                className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={submitReview}
                disabled={reviewing}
                className={`rounded-lg px-5 py-2 text-sm font-medium text-white disabled:opacity-60 ${
                  reviewTarget.action === "approve"
                    ? "bg-green-600 hover:bg-green-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {reviewing
                  ? "Please wait..."
                  : reviewTarget.action === "approve"
                    ? "Approve"
                    : "Reject"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}