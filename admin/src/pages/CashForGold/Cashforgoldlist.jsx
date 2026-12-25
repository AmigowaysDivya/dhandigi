import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { Eye, Trash2, Plus, Pencil, X, Download } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

export default function CashForGoldList() {
  const navigate = useNavigate();
  const [loans, setLoans] = useState([]);
  const [editLoan, setEditLoan] = useState(null);
  const [popupMode, setPopupMode] = useState(null); // "view" | "edit"
  const [savingEdit, setSavingEdit] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [exportMenuId, setExportMenuId] = useState(null);
  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });
  const [metalType, setMetalType] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");
  const [visibleColumns, setVisibleColumns] = useState({
    customerName: true,
    metalType: true,
    metalName: true,
    quantity: true,
    weight: true,
    purity: true,
    photo: true,
    wastagePercent: true,
    deductionPercent: true,
    stoneWeight: true,
    metalWeight: true,
    netWeight: true,
    amount: true,
    paymentMethod: true,
    totalPayable: true,
    // paymentMethod: paymentMethod || "",
  });
  const filters = [
    {
      key: "metalType",
      label: "Metal Type",
      value: metalType,
      placeholder: "Select Metal Type",
      options: [
        {
          label: "All",
          value: "",
        },
        {
          label: "Gold",
          value: "gold",
        },
        {
          label: "Silver",
          value: "silver",
        },
      ],
    },

    {
      key: "paymentMethod",
      label: "Payment Method",
      value: paymentMethod,
      placeholder: "Select Payment Method",
      options: [
        {
          label: "All",
          value: "",
        },
        {
          label: "Automatic",
          value: "1",
        },
        {
          label: "Manual",
          value: "0",
        },
      ],
    },

    {
      key: "status",
      label: "Status",
      value: status,
      placeholder: "Select Status",
      options: [
        {
          label: "All",
          value: "",
        },
        {
          label: "Active",
          value: "active",
        },
        {
          label: "Closed",
          value: "closed",
        },
      ],
    },
  ];
  const columns = [
    {
      key: "customerName",
      label: "Customer Name",
    },

    {
      key: "metalType",
      label: "Metal Type",
    },

    {
      key: "metalName",
      label: "Metal Name",
    },

    {
      key: "quantity",
      label: "Quantity",
    },

    {
      key: "weight",
      label: "Weight (gm)",
    },

    {
      key: "purity",
      label: "Purity",
    },

    {
      key: "photo",
      label: "Photo",
    },

    {
      key: "wastagePercent",
      label: "Wastage (%)",
    },

    {
      key: "deductionPercent",
      label: "Deduction (%)",
    },

    {
      key: "stoneWeight",
      label: "Stone Weight",
    },

    {
      key: "metalWeight",
      label: "Metal Weight",
    },

    {
      key: "netWeight",
      label: "Net Weight",
    },

    {
      key: "loanAmount",
      label: "Amount",
    },

    {
      key: "paymentMethod",
      label: "Payment Method",
    },

    {
      key: "totalPayable",
      label: "Total Payable",
    },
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
  const getValidISODate = (date) => {
    if (!date) {
      return null;
    }

    const parsedDate = date instanceof Date ? date : new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return null;
    }

    return parsedDate.toISOString();
  };
  const formatMoney = (value) => {
    const number = Number(value || 0);

    return number.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };
  const formatNumber = (value) => {
    return Number(value || 0).toFixed(3);
  };
  const formatDate = (date) => { return formatSystemDate(date, "-"); };
  const getPaymentMethodLabel = (value) => {
    switch (String(value)) {
      case "0":
        return "Manual";

      case "1":
        return "Automatic";

      default:
        return value || "-";
    }
  };
  const fetchLoans = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      // navigate("/login");
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search: search || "",
        fromDate: getValidISODate(dateRange.from) || "",
        toDate: getValidISODate(dateRange.to) || "",
        metalType: metalType || "",
        paymentMethod: paymentMethod || "",
        status: status || "",
        sortField: sortField || "",
        sortOrder: sortOrder || "desc",
      });
      const response = await fetch(
        `${GetbaseUrl_Url("pawn-broking-loan-list")}?${params.toString()}`,
        {
          method: "GET",

          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result?.message || "Failed to fetch pawn loans.");
      }
      if (result.success) {
        setLoans(result.data || []);
        setTotalPages(result.pagination?.totalPages || 1);
        setTotalCount(result.pagination?.totalCount || 0);
      } else {
        setLoans([]);
        toast.error(result.message || "Failed to fetch pawn loans.");
      }
    } catch (error) {
      console.error("Fetch pawn loans error:", error);
      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!id) {
      toast.error("Loan ID is missing.");
      return;
    }
    const confirmed = await confirmToggle({
      title: "Delete Pawn Loan?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });
    if (!confirmed) {
      return;
    }
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      return;
    }
    try {
      const response = await fetch(GetbaseUrl_Url("pawn-broking-delete"), {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          id: Number(id),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result?.message || "Failed to delete pawn loan.");
      }

      toast.success(result.message || "Pawn loan deleted successfully.");

      // Refresh table after delete
      fetchLoans();
    } catch (error) {
      console.error("Delete pawn loan error:", error);

      toast.error(error.message || "Failed to delete pawn loan.");
    }
  };
  useEffect(() => {
    fetchLoans();
  }, [
    page,
    limit,
    search,
    dateRange,
    metalType,
    paymentMethod,
    status,
    sortField,
    sortOrder,
  ]);
  const handleView = (loan) => {
    setPopupMode("view");

    setEditLoan({
      ...loan,
      customerName: loan.customerName || "",
      customerId: loan.customerId || "",
      metalType: loan.metalType || "",
      metalName: loan.metalName || "",
      quantity: loan.quantity ?? 1,
      weight: loan.weight ?? "",
      purity: loan.purity || "",
      wastagePercent: loan.wastagePercent ?? 0,
      deductionPercent: loan.deductionPercent ?? 0,
      stoneWeight: loan.stoneWeight ?? 0,
      metalWeight: loan.metalWeight ?? 0,
      netWeight: loan.netWeight ?? 0,
      loanAmount: loan.loanAmount ?? "",
      interestRate: loan.interestRate ?? 0,
      interestAmount: loan.interestAmount ?? 0,
      totalPayable: loan.totalPayable ?? 0,
      paymentMethod: loan.paymentMethod ?? "0",
      status: loan.status || "active",
      maturity: loan.maturity || "",
      notes: loan.notes || "",
    });
  };

  const handleEdit = (loan) => {
    setPopupMode("edit");

    setEditLoan({
      ...loan,
      customerName: loan.customerName || "",
      customerId: loan.customerId || "",
      metalType: loan.metalType || "",
      metalName: loan.metalName || "",
      quantity: loan.quantity ?? 1,
      weight: loan.weight ?? "",
      purity: loan.purity || "",
      wastagePercent: loan.wastagePercent ?? 0,
      deductionPercent: loan.deductionPercent ?? 0,
      stoneWeight: loan.stoneWeight ?? 0,
      metalWeight: loan.metalWeight ?? 0,
      netWeight: loan.netWeight ?? 0,
      loanAmount: loan.loanAmount ?? "",
      interestRate: loan.interestRate ?? 0,
      interestAmount: loan.interestAmount ?? 0,
      totalPayable: loan.totalPayable ?? 0,
      paymentMethod: loan.paymentMethod ?? "0",
      status: loan.status || "active",
      maturity: loan.maturity || "",
      notes: loan.notes || "",
    });
  };

  const handleEditChange = (field, value) => {
    setEditLoan((prev) => {
      const updatedLoan = {
        ...prev,
        [field]: value,
      };

      return calculateEditLoan(updatedLoan);
    });
  };

  const calculateEditLoan = (loan) => {
    const weight = Number(loan.weight || 0);
    const stoneWeight = Number(loan.stoneWeight || 0);
    const wastagePercent = Number(loan.wastagePercent || 0);
    const deductionPercent = Number(loan.deductionPercent || 0);
    const quantity = Number(loan.quantity || 1);
    const ratePerGm = Number(loan.ratePerGm || 0);

    // Weight after stone deduction
    const metalWeight = Math.max(weight - stoneWeight, 0);

    // Wastage weight
    const wastageWeight = (metalWeight * wastagePercent) / 100;

    // Deduction weight
    const deductionWeight = (metalWeight * deductionPercent) / 100;

    // Final net weight
    const netWeight = Math.max(
      metalWeight - wastageWeight - deductionWeight,
      0,
    );

    // Final amount
    const loanAmount = netWeight * ratePerGm * metalWeight;

    return {
      ...loan,
      metalWeight: metalWeight.toFixed(3),
      wastageWeight: wastageWeight.toFixed(3),
      deductionWeight: deductionWeight.toFixed(3),
      netWeight: netWeight.toFixed(3),
      loanAmount: loanAmount.toFixed(2),
    };
  };

  const handleSaveEdit = async () => {
    if (!editLoan?.id) {
      toast.error("Loan ID is missing.");
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      return;
    }

    try {
      setSavingEdit(true);

      const response = await fetch(
        GetbaseUrl_Url(`pawn-broking-update-loan/${editLoan.id}`),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            customerId: editLoan.customerId,
            metalType: editLoan.metalType,

            loanAmount: editLoan.loanAmount,
            interestRate: editLoan.interestRate,
            interestAmount: editLoan.interestAmount,

            maturity: editLoan.maturity,
            status: editLoan.status,
            notes: editLoan.notes,

            // Send edited item data
            summary: {
              ...editLoan,

              items: [
                {
                  metalName: editLoan.metalName,
                  quantity: Number(editLoan.quantity || 1),
                  weight: Number(editLoan.weight || 0),
                  purity: editLoan.purity || "",

                  wastagePercent: Number(editLoan.wastagePercent || 0),

                  deductionPercent: Number(editLoan.deductionPercent || 0),

                  stoneWeight: Number(editLoan.stoneWeight || 0),

                  metalWeight: Number(editLoan.metalWeight || 0),

                  netWeight: Number(editLoan.netWeight || 0),

                  wastageWeight: Number(editLoan.wastageWeight || 0),

                  deductionWeight: Number(editLoan.deductionWeight || 0),

                  amount: Number(editLoan.loanAmount || 0),

                  notes: editLoan.notes || "",
                },
              ],
            },
          }),
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result?.message || "Failed to update pawn loan.");
      }

      toast.success(result.message || "Pawn loan updated successfully.");

      // Close popup
      setEditLoan(null);
      setPopupMode(null);

      // Refresh table
      fetchLoans();
    } catch (error) {
      console.error("Update pawn loan error:", error);

      toast.error(error.message || "Failed to update pawn loan.");
    } finally {
      setSavingEdit(false);
    }
  };

  function getPawnImageUrl(filename) {
    if (!filename) return null;

    if (filename.startsWith("http")) {
      return filename;
    }

    const baseUrl =
      import.meta.env.VITE_BASE_URL || "https://www.dhandigigold.com";

    // Remove existing upload path if backend sent the full relative URL
    const cleanFilename = filename
      .replace(/^\/?api\/uploads\/pawn\//, "")
      .replace(/^\/?uploads\/pawn\//, "");

    return `${baseUrl}/api/uploads/pawn/${cleanFilename}`;
  }
  const fetchExportLoans = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      return [];
    }

    try {
      const params = new URLSearchParams({
        page: "1",
        limit: "100000",
        search: search || "",
        fromDate: getValidISODate(dateRange.from) || "",
        toDate: getValidISODate(dateRange.to) || "",
        metalType: metalType || "",
        paymentMethod: paymentMethod || "",
        status: status || "",
        sortField: sortField || "",
        sortOrder: sortOrder || "desc",
      });

      const response = await fetch(
        `${GetbaseUrl_Url("pawn-broking-loan-list")}?${params.toString()}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result?.message || "Failed to fetch loans for export.");
      }

      return Array.isArray(result.data) ? result.data : [];
    } catch (error) {
      console.error("Export fetch error:", error);
      toast.error(error.message || "Failed to fetch loans.");
      return [];
    }
  };
  const viewPDF = async () => {
    const exportLoans = await fetchExportLoans();

    if (!exportLoans.length) {
      toast.error("No loans found for the selected filters.");
      return;
    }

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const metalLabel = metalType ? metalType.toUpperCase() : "ALL";

    doc.setFontSize(16);
    doc.text("Pawn Loan Report", 14, 15);

    doc.setFontSize(9);

    doc.text(
      `Metal: ${metalLabel}${status ? ` | Status: ${status}` : ""}${
        paymentMethod
          ? ` | Payment: ${getPaymentMethodLabel(paymentMethod)}`
          : ""
      }`,
      14,
      22,
    );

    const tableData = exportLoans.map((loan, index) => [
      index + 1,
      loan.customerName || "-",
      loan.pawnOrderNo || "-",
      loan.metalType || "-",
      loan.metalName || "-",
      loan.quantity || 0,
      Number(loan.weight || 0).toFixed(3),
      loan.purity || "-",
      `${Number(loan.wastagePercent || 0)}%`,
      `${Number(loan.deductionPercent || 0)}%`,
      Number(loan.netWeight || 0).toFixed(3),
      `₹${formatMoney(loan.loanAmount)}`,
      `${Number(loan.interestRate || 0)}%`,
      `₹${formatMoney(loan.totalPayable)}`,
      getPaymentMethodLabel(loan.paymentMethod),
      loan.status || "-",
    ]);

    autoTable(doc, {
      startY: 28,
      head: [
        [
          "S.No",
          "Customer",
          "Pawn No",
          "Metal",
          "Metal Name",
          "Qty",
          "Weight",
          "Purity",
          "Wastage",
          "Deduction",
          "Net Weight",
          "Amount",
          "Interest",
          "Total Payable",
          "Payment",
          "Status",
        ],
      ],
      body: tableData,
      styles: {
        fontSize: 6,
        cellPadding: 2,
      },
      headStyles: {
        fontSize: 6,
        fontStyle: "bold",
      },
      margin: {
        left: 5,
        right: 5,
      },
    });

    return doc;
  };
  const downloadPDF = async () => {
    const doc = await viewPDF();

    if (!doc) return;

    const metalLabel = metalType || "all";

    doc.save(`pawn-loans-${metalLabel}.pdf`);

    setExportMenuId(null);

    toast.success("PDF downloaded successfully.");
  };
  const openPDF = async () => {
    const doc = await viewPDF();

    if (!doc) return;

    const blob = doc.output("blob");
    const url = URL.createObjectURL(blob);

    window.open(url, "_blank");

    setExportMenuId(null);
  };
  const downloadExcel = async () => {
    const exportLoans = await fetchExportLoans();

    if (!exportLoans.length) {
      toast.error("No loans found for the selected filters.");
      return;
    }

    const excelData = exportLoans.map((loan, index) => ({
      "S.No": index + 1,
      "Customer Name": loan.customerName || "-",
      "Customer ID": loan.customerId || "-",
      "Pawn Order No": loan.pawnOrderNo || "-",
      "Metal Type": loan.metalType || "-",
      "Metal Name": loan.metalName || "-",
      Quantity: loan.quantity || 0,
      "Weight (gm)": Number(loan.weight || 0),
      Purity: loan.purity || "-",
      "Wastage (%)": Number(loan.wastagePercent || 0),
      "Deduction (%)": Number(loan.deductionPercent || 0),
      "Stone Weight": Number(loan.stoneWeight || 0),
      "Metal Weight": Number(loan.metalWeight || 0),
      "Net Weight": Number(loan.netWeight || 0),
      Amount: Number(loan.loanAmount || 0),
      "Interest Rate (%)": Number(loan.interestRate || 0),
      "Interest Amount": Number(loan.interestAmount || 0),
      "Total Payable": Number(loan.totalPayable || 0),
      "Payment Method": getPaymentMethodLabel(loan.paymentMethod),
      Status: loan.status || "-",
      "Loan Date": formatDate(loan.loanDate),
      "Maturity Date": formatDate(loan.maturityDate || loan.maturity),
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, "Pawn Loans");

    worksheet["!cols"] = Object.keys(excelData[0]).map((key) => ({
      wch:
        Math.max(
          key.length,
          ...excelData.map((row) => String(row[key] ?? "").length),
        ) + 2,
    }));

    const metalLabel = metalType || "all";

    XLSX.writeFile(workbook, `pawn-loans-${metalLabel}.xlsx`);

    setExportMenuId(null);

    toast.success("Excel downloaded successfully.");
  };
  const isViewMode = popupMode === "view";
  return (
    <>
      <div className="mb-5">
        <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
         Cash For Gold List
        </h2>
      </div>
      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search Customer / Pawn Order / Metal..."
        filters={filters}
        onFilterChange={(key, value) => {
          if (key === "metalType") {
            setMetalType(value);
          }

          if (key === "paymentMethod") {
            setPaymentMethod(value);
          }

          if (key === "status") {
            setStatus(value);
          }

          setPage(1);
        }}
        dateRange={dateRange}
        setDateRange={(value) => {
          setDateRange(value);
          setPage(1);
        }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");

          setDateRange({
            from: null,
            to: null,
          });
          setMetalType("");
          setPaymentMethod("");
          setStatus("");
          setSortField("");
          setSortOrder("");
          setPage(1);
        }}
      />
      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1500px] text-xs">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-2 text-left text-base font-semibold">
                  SNo
                </th>
                {visibleColumns.customerName && (
                  <th
                    className="cursor-pointer select-none px-3 py-2 text-left font-semibold"
                    onClick={() => handleSort("customerName")}
                  >
                    Customer Name
                  </th>
                )}
                {visibleColumns.metalType && (
                  <th
                    className="cursor-pointer select-none px-3 py-2 text-left font-semibold"
                    onClick={() => handleSort("metalType")}
                  >
                    Metal Type
                  </th>
                )}
                {visibleColumns.metalName && (
                  <th className="px-3 py-2 text-left font-semibold">
                    Metal Name
                  </th>
                )}
                {visibleColumns.photo && (
                  <th className="px-3 py-2 text-left font-semibold">Photo</th>
                )}
                {visibleColumns.wastagePercent && (
                  <th className="px-3 py-2 text-left font-semibold">
                    Wastage (%)
                  </th>
                )}
                {visibleColumns.deductionPercent && (
                  <th className="px-3 py-2 text-left font-semibold">
                    Deduction (%)
                  </th>
                )}
                {visibleColumns.paymentMethod && (
                  <th className="px-3 py-2 text-left font-semibold">
                    Payment Method
                  </th>
                )}
                {visibleColumns.totalPayable && (
                  <th
                    className="cursor-pointer select-none px-3 py-2 text-left font-semibold"
                    onClick={() => handleSort("totalPayable")}
                  >
                    Total Payable
                  </th>
                )}
                <th className="px-3 py-2 text-left font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={17} className="py-10 text-center">
                    Loading...
                  </td>
                </tr>
              ) : loans.length === 0 ? (
                <tr>
                  <td colSpan={17} className="py-10 text-center text-gray-500">
                    No Pawn Loan Found
                  </td>
                </tr>
              ) : (
                loans.map((loan, index) => {
                  const items = [loan];
                  return (
                    <tr key={loan.id} className="border-t hover:bg-gray-50">
                      <td className="px-3 py-2 align-top">
                        {(page - 1) * limit + index + 1}
                      </td>
                      {visibleColumns.customerName && (
                        <td className="px-3 py-2 align-top font-medium text-gray-800">
                          <div>{loan.customerName || "-"}</div>

                          {loan.customerId && (
                            <div className="mt-1 text-xs text-gray-400">
                              {loan.customerId}
                            </div>
                          )}
                        </td>
                      )}
                      {visibleColumns.metalType && (
                        <td className="px-3 py-2 align-top capitalize">
                          <span
                            className="
                              inline-flex
                              rounded-full
                              bg-green-50
                              px-3
                              py-1
                              text-xs
                              font-medium
                              text-green-700
                            "
                          >
                            {loan.metalType || "-"}
                          </span>
                        </td>
                      )}
                      {visibleColumns.metalName && (
                        <td className="px-3 py-2 align-top">
                          <div className="space-y-2">
                            {items.length
                              ? items.map((item, itemIndex) => (
                                  <div
                                    key={item.id || itemIndex}
                                    className="whitespace-nowrap"
                                  >
                                    {item.metalName || "-"}
                                  </div>
                                ))
                              : "-"}
                          </div>
                        </td>
                      )}
                      {visibleColumns.photo && (
                        <td className="px-3 py-2 align-top">
                          <div className="space-y-2">
                            {items.length
                              ? items.map((item, itemIndex) => (
                                  <div key={item.id || itemIndex}>
                                    {item.photo ||
                                    item.photos?.[0]?.fileName ||
                                    item?.photos?.[0]?.url ? (
                                      <img
                                        src={getPawnImageUrl(
                                          item.photo ||
                                            item.photos?.[0]?.fileName ||
                                            item?.photos?.[0]?.url,
                                        )}
                                        alt={item.metalName || "Metal"}
                                        className="
                                        h-14
                                        w-14
                                        rounded-lg
                                        border
                                        object-cover
                                      "
                                      />
                                    ) : (
                                      <div
                                        className="
                                        flex
                                        h-14
                                        w-14
                                        items-center
                                        justify-center
                                        rounded-lg
                                        border
                                        bg-gray-50
                                        text-xs
                                        text-gray-400
                                      "
                                      >
                                        No Image
                                      </div>
                                    )}
                                    {console.log(
                                      item?.photos?.[0]?.url,
                                      "item....",
                                    )}
                                  </div>
                                ))
                              : "-"}
                          </div>
                        </td>
                      )}
                      {visibleColumns.wastagePercent && (
                        <td className="px-3 py-2 align-top">
                          <div className="space-y-2">
                            {items.length
                              ? items.map((item, itemIndex) => (
                                  <div key={item.id || itemIndex}>
                                    {item.wastagePercent ??
                                      item.wastagePercent ??
                                      0}
                                    %
                                  </div>
                                ))
                              : "-"}
                          </div>
                        </td>
                      )}
                      {visibleColumns.deductionPercent && (
                        <td className="px-3 py-2 align-top">
                          <div className="space-y-2">
                            {items.length
                              ? items.map((item, itemIndex) => (
                                  <div key={item.id || itemIndex}>
                                    {item.deductionPercent ??
                                      item.deductionPercent ??
                                      0}
                                    %
                                  </div>
                                ))
                              : "-"}
                          </div>
                        </td>
                      )}
                      {visibleColumns.paymentMethod && (
                        <td className="px-3 py-2 align-top">
                          <span
                            className="
                              rounded-full
                              bg-blue-50
                              px-3
                              py-1
                              text-xs
                              font-medium
                              text-blue-700
                            "
                          >
                            {getPaymentMethodLabel(loan.paymentMethod)}
                          </span>
                        </td>
                      )}
                      {visibleColumns.totalPayable && (
                        <td
                          className="
                            px-6
                            py-4
                            align-top
                            font-semibold
                            text-green-700
                          "
                        >
                          ₹{formatMoney(loan.totalPayable)}
                          {console.log(loan, "payable")}
                        </td>
                      )}
                      <td className="px-3 py-2 align-top">
                        <div className="flex items-center gap-2">
                          {/* VIEW */}
                          <button
                            type="button"
                            onClick={() => handleView(loan)}
                            className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-100"
                            title="View"
                          >
                            <Eye size={16} />
                          </button>

                          {/* EDIT */}
                          <button
                            type="button"
                            onClick={() => handleEdit(loan)}
                            className="rounded-lg p-2 text-green-600 transition hover:bg-green-100"
                            title="Edit"
                          >
                            <Pencil size={16} />
                          </button>

                          {/* DELETE */}
                          <button
                            type="button"
                            onClick={() => handleDelete(loan.id)}
                            className="rounded-lg p-2 text-red-600 transition hover:bg-red-100"
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button>

                          {/* EXPORT */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setExportMenuId(
                                  exportMenuId === loan.id ? null : loan.id,
                                )
                              }
                              className="rounded-lg p-2 text-purple-600 transition hover:bg-purple-100"
                              title="Export"
                            >
                              <Download size={16} />
                            </button>

                            {exportMenuId === loan.id && (
                              <div className="absolute right-0 top-10 z-50 w-48 rounded-xl border border-gray-200 bg-white p-2 shadow-xl">
                                {/* VIEW PDF */}
                                <button
                                  type="button"
                                  onClick={openPDF}
                                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
                                >
                                  <span className="text-red-600">📄</span>
                                  View PDF
                                </button>

                                {/* DOWNLOAD PDF */}
                                <button
                                  type="button"
                                  onClick={downloadPDF}
                                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
                                >
                                  <span className="text-red-600">⬇️</span>
                                  Download PDF
                                </button>

                                {/* DOWNLOAD EXCEL */}
                                <button
                                  type="button"
                                  onClick={downloadExcel}
                                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
                                >
                                  <span className="text-green-600">📊</span>
                                  Download Excel
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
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
          onLimitChange={(value) => {
            setLimit(value);
            setPage(1);
          }}
        />

        {editLoan && (
          <div
            className="
            fixed
            inset-0
            z-50
            flex
            items-center
            justify-center
            bg-black/50
            p-4
    "
            onClick={() => setEditLoan(null)}
          >
            <div
              className="
              max-h-[92vh]
              w-full
              max-w-5xl
              overflow-y-auto
              rounded-2xl
              bg-white
              shadow-2xl
            "
              onClick={(e) => e.stopPropagation()}
            >
              {/* HEADER */}
              <div
                className="
                sticky
                top-0
                z-10
                flex
                items-center
                justify-between
                border-b
                bg-white
                px-6
                py-4
              "
              >
                <div>
                  <h2 className="text-lg font-bold text-gray-800">
                    {isViewMode ? "View Pawn Loan" : "Edit Pawn Loan"}
                  </h2>

                  <p className="mt-1 text-xs text-gray-500">
                    Pawn Order: {editLoan.pawnOrderNo || "-"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setEditLoan(null)}
                  className="
                  rounded-lg
                  p-2
                  text-gray-500
                  transition
                  hover:bg-gray-100
                  hover:text-gray-700
                "
                >
                  <X size={20} />
                </button>
              </div>

              {/* BODY */}
              <div className="space-y-6 p-6">
                {/* CUSTOMER */}
                <div>
                  <h3 className="mb-3 text-sm font-bold text-gray-800">
                    Customer Details
                  </h3>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Customer Name
                      </label>

                      <input
                        type="text"
                        value={editLoan.customerName || ""}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("customerName", e.target.value)
                        }
                        className={
                          isViewMode
                            ? "h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm text-gray-500"
                            : "h-10 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-purple-600"
                        }
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Customer ID
                      </label>

                      <input
                        type="text"
                        value={editLoan.customerId || ""}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("customerId", e.target.value)
                        }
                        className={
                          isViewMode
                            ? "h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm text-gray-500"
                            : "h-10 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-purple-600"
                        }
                      />
                    </div>
                  </div>
                </div>

                {/* LOAN DETAILS */}
                <div>
                  <h3 className="mb-3 text-sm font-bold text-gray-800">
                    Loan Details
                  </h3>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {/* METAL TYPE */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Metal Type
                      </label>

                      <select
                        value={editLoan.metalType || ""}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("metalType", e.target.value)
                        }
                        className={
                          isViewMode
                            ? "h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm text-gray-500"
                            : "h-10 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-purple-600"
                        }
                      >
                        <option value="">Select</option>
                        <option value="gold">Gold</option>
                        <option value="silver">Silver</option>
                      </select>
                    </div>

                    {/* METAL NAME */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Metal Name
                      </label>
                      <input
                        type="text"
                        value={editLoan.metalName || ""}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("metalName", e.target.value)
                        }
                        className={
                          isViewMode
                            ? "h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm text-gray-500"
                            : "h-10 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-purple-600"
                        }
                      />
                    </div>

                    {/* QUANTITY */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Quantity
                      </label>

                      <input
                        type="text"
                        value={editLoan.quantity || ""}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("quantity", e.target.value)
                        }
                        className={
                          isViewMode
                            ? "h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm text-gray-500"
                            : "h-10 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-purple-600"
                        }
                      />
                    </div>

                    {/* WEIGHT */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Weight (gm)
                      </label>

                      <input
                        type="number"
                        step="0.001"
                        value={editLoan.weight ?? ""}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("weight", e.target.value)
                        }
                        className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
                      />
                    </div>

                    {/* PURITY */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Purity
                      </label>

                      <input
                        type="text"
                        value={editLoan.purity || ""}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("purity", e.target.value)
                        }
                        className={
                          isViewMode
                            ? "h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm text-gray-500"
                            : "h-10 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-purple-600"
                        }
                      />
                    </div>

                    {/* WASTAGE */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Wastage (%)
                      </label>

                      <input
                        type="number"
                        step="0.01"
                        value={editLoan.wastagePercent ?? 0}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("wastagePercent", e.target.value)
                        }
                        className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
                      />
                    </div>

                    {/* DEDUCTION */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Deduction (%)
                      </label>

                      <input
                        type="number"
                        step="0.01"
                        value={editLoan.deductionPercent ?? 0}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("deductionPercent", e.target.value)
                        }
                        className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
                      />
                    </div>

                    {/* STONE WEIGHT */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Stone Weight
                      </label>

                      <input
                        type="number"
                        step="0.001"
                        value={editLoan.stoneWeight ?? ""}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("stoneWeight", e.target.value)
                        }
                        className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
                      />
                    </div>

                    {/* METAL WEIGHT */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Metal Weight
                      </label>

                      <input
                        type="text"
                        value={editLoan.metalWeight}
                        readOnly
                        className="h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm"
                      />
                    </div>

                    {/* NET WEIGHT */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Net Weight
                      </label>

                      <input
                        type="text"
                        value={editLoan.netWeight}
                        readOnly
                        className="h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* FINANCIAL DETAILS */}
                <div>
                  <h3 className="mb-3 text-sm font-bold text-gray-800">
                    Financial Details
                  </h3>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {/* AMOUNT */}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Amount
                      </label>

                      <input
                        type="text"
                        value={`₹${Number(editLoan.amount || 0).toLocaleString(
                          "en-IN",
                          {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          },
                        )}`}
                        readOnly
                        className="h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm font-semibold text-gray-700"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Interest Rate (%)
                      </label>

                      <input
                        type="number"
                        step="0.01"
                        value={editLoan.interestRate ?? 0}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("interestRate", e.target.value)
                        }
                        className="
                        h-10
                        w-full
                        rounded-lg
                        border
                        border-gray-300
                        px-3
                        text-sm
                        outline-none
                        focus:border-purple-600
                      "
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Interest Amount
                      </label>

                      <input
                        type="number"
                        value={editLoan.interestAmount ?? 0}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("interestAmount", e.target.value)
                        }
                        className="
                        h-10
                        w-full
                        rounded-lg
                        border
                        border-gray-300
                        px-3
                        text-sm
                        outline-none
                        focus:border-purple-600
                      "
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Total Payable
                      </label>

                      <input
                        type="number"
                        value={editLoan.totalPayable ?? 0}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("totalPayable", e.target.value)
                        }
                        className="
                        h-10
                        w-full
                        rounded-lg
                        border
                        border-gray-300
                        px-3
                        text-sm
                        outline-none
                        focus:border-purple-600
                      "
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Payment Method
                      </label>

                      <select
                        value={String(editLoan.paymentMethod ?? "0")}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("paymentMethod", e.target.value)
                        }
                        className="
                        h-10
                        w-full
                        rounded-lg
                        border
                        border-gray-300
                        bg-white
                        px-3
                        text-sm
                        outline-none
                        focus:border-purple-600
                      "
                      >
                        <option value="0">Manual</option>
                        <option value="1">Automatic</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Status
                      </label>

                      <select
                        value={editLoan.status || "active"}
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("status", e.target.value)
                        }
                        className="
                        h-10
                        w-full
                        rounded-lg
                        border
                        border-gray-300
                        bg-white
                        px-3
                        text-sm
                        outline-none
                        focus:border-purple-600
                      "
                      >
                        <option value="active">Active</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">
                        Maturity Date
                      </label>

                      <input
                        type="date"
                        value={
                          editLoan.maturity
                            ? String(editLoan.maturity).slice(0, 10)
                            : ""
                        }
                        disabled={isViewMode}
                        onChange={(e) =>
                          handleEditChange("maturity", e.target.value)
                        }
                        className="
                        h-10
                        w-full
                        rounded-lg
                        border
                        border-gray-300
                        px-3
                        text-sm
                        outline-none
                        focus:border-purple-600
                      "
                      />
                    </div>
                  </div>
                </div>

                {/* NOTES */}
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">
                    Notes
                  </label>

                  <textarea
                    rows={3}
                    value={editLoan.notes || ""}
                    onChange={(e) => handleEditChange("notes", e.target.value)}
                    disabled={isViewMode}
                    className="
              w-full
              rounded-lg
              border
              border-gray-300
              px-3
              py-2
              text-sm
              outline-none
              focus:border-purple-600
            "
                  />
                </div>
              </div>

              {/* FOOTER */}
              <div
                className="
                sticky
                bottom-0
                flex
                justify-end
                gap-3
                border-t
                bg-white
                px-6
                py-4
              "
              >
                <button
                  type="button"
                  onClick={() => {
                    setEditLoan(null);
                    setPopupMode(null);
                  }}
                  disabled={savingEdit}
                  className="
                  rounded-lg
                  border
                  border-gray-300
                  px-5
                  py-2.5
                  text-sm
                  font-medium
                  text-gray-700
                  hover:bg-gray-50
                "
                >
                  {isViewMode ? "Close" : "Cancel"}
                </button>

                {!isViewMode && (
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    disabled={savingEdit}
                    className="
                    rounded-lg
                    bg-purple-700
                    px-5
                    py-2.5
                    text-sm
                    font-semibold
                    text-white
                    hover:bg-purple-800
                    disabled:cursor-not-allowed
                    disabled:opacity-60
                  "
                  >
                    {savingEdit ? "Saving..." : "Save Changes"}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
