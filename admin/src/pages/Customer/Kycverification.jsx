import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";
import { useEffect, useState, useRef, useCallback } from "react";
import {
  Search, Filter, Eye, CheckCircle, AlertTriangle,
  Loader2, X, ChevronDown, Download, FileText,
  Sheet, Printer, RefreshCw, Shield, Clock, Ban,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";

// ─── helpers ────────────────────────────────────────────────────────────────

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);

const getHeaders = () => {
  const token = localStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const fmtDate = (d) => { return formatSystemDate(d, "—"); };

// ─── constants ───────────────────────────────────────────────────────────────

const KYC_FILTER_OPTIONS = [
  { key: "",             label: "All" },
  { key: "0",            label: "Pending" },
  { key: "1",            label: "Verified" },
  { key: "2",            label: "Force Verify" },
  { key: "not_uploaded", label: "Not Uploaded" },
];

const KYC_STATUS_META = {
  "1":          { label: "Verified",     cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400", Icon: CheckCircle },
  "2":          { label: "Force Verify", cls: "bg-orange-100  text-orange-700  dark:bg-orange-900/30  dark:text-orange-400",  Icon: AlertTriangle },
  "0":          { label: "Pending",      cls: "bg-yellow-100  text-yellow-700  dark:bg-yellow-900/30  dark:text-yellow-400",  Icon: Clock },
  not_uploaded: { label: "Not Uploaded", cls: "bg-gray-100    text-gray-500    dark:bg-gray-800       dark:text-gray-400",    Icon: Ban },
};

const kycStatusKey = (customer) => {
  const v = String(customer?.isVerified ?? customer?.is_verified ?? "");
  if (v === "1") return "1";
  if (v === "2") return "2";
  if (customer?.kyc) return "0";
  return "not_uploaded";
};

const EXPORT_HEAD = [
  "#", "Customer ID", "Name", "Mobile", "Email",
  "KYC Status", "Aadhaar No.", "PAN No.", "Uploaded On",
];

const SUMMARY_CARDS = [
  { key: "total_pending",      label: "Pending Review", filterVal: "0",            color: "yellow",  Icon: Clock },
  { key: "total_verified",     label: "Verified",       filterVal: "1",            color: "emerald", Icon: CheckCircle },
  { key: "total_force_verify", label: "Force Verify",   filterVal: "2",            color: "orange",  Icon: AlertTriangle },
  { key: "total_not_uploaded", label: "Not Uploaded",   filterVal: "not_uploaded", color: "gray",    Icon: Ban },
];

const COLOR_MAP = {
  yellow:  { card: "border-yellow-200  bg-yellow-50  dark:border-yellow-800  dark:bg-yellow-900/20",  num: "text-yellow-700  dark:text-yellow-400",  dot: "bg-yellow-400"  },
  emerald: { card: "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20", num: "text-emerald-700 dark:text-emerald-400", dot: "bg-emerald-500" },
  orange:  { card: "border-orange-200  bg-orange-50  dark:border-orange-800  dark:bg-orange-900/20",  num: "text-orange-700  dark:text-orange-400",  dot: "bg-orange-400"  },
  gray:    { card: "border-gray-200    bg-gray-50    dark:border-gray-700    dark:bg-gray-800",        num: "text-gray-600    dark:text-gray-400",    dot: "bg-gray-400"    },
};

// ─── KycBadge ────────────────────────────────────────────────────────────────

const KycBadge = ({ customer }) => {
  const key  = kycStatusKey(customer);
  const meta = KYC_STATUS_META[key];
  const { Icon } = meta;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${meta.cls}`}>
      <Icon size={11} />
      {meta.label}
    </span>
  );
};

// ─── DocImage ────────────────────────────────────────────────────────────────

const DocImage = ({ src, label }) => {
  const [open, setOpen] = useState(false);

  if (!src) {
    return (
      <span className="text-xs italic text-gray-400">Not uploaded</span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700 transition hover:border-green-400"
      >
        <img
          src={src}
          alt={label}
          className="h-24 w-36 object-cover transition group-hover:brightness-90"
        />
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/30">
          <Eye size={18} className="text-white opacity-0 transition group-hover:opacity-100" />
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="relative max-h-full max-w-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={src}
              alt={label}
              className="max-h-[80vh] w-auto rounded-xl shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute -right-3 -top-3 grid h-8 w-8 place-items-center rounded-full bg-white text-gray-700 shadow-md hover:bg-gray-100"
            >
              <X size={16} />
            </button>
            <p className="mt-2 text-center text-sm text-white/70">{label}</p>
          </div>
        </div>
      )}
    </>
  );
};

// ─── KycReviewModal ──────────────────────────────────────────────────────────

const KycReviewModal = ({ customer, onClose, onUpdated }) => {
  const navigate = useNavigate();
  const [detail,    setDetail]    = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [saving,    setSaving]    = useState(false);
  const [kycStatus, setKycStatus] = useState("0");
  const [kycMode,   setKycMode]   = useState("0");

  // lock body scroll
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  // close on Escape
  useEffect(() => {
    const fn = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [onClose]);

  // load customer KYC detail
  useEffect(() => {
    if (!customer?.id) return;
    (async () => {
      setLoading(true);
      try {
        const res  = await fetch(GetbaseUrl_Url(`customer/${customer.id}`), {
          method: "GET",
          headers: getHeaders(),
        });
        const json = await res.json();
        if (res.status === 401) { localStorage.clear(); navigate("/login"); return; }
        if (!res.ok || !json?.success) throw new Error(json?.message || "Failed to load");
        setDetail(json.data);
        const v = String(json.data?.customer?.is_verified ?? "0");
        setKycStatus(v);
        const m = json.data?.kyc?.kyc_verification_mode;
        setKycMode(m == null ? "0" : String(m));
      } catch (e) {
        toast.error(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [customer?.id, navigate]);

  const handleSave = async () => {
    if (!customer?.id) return;
    setSaving(true);
    try {
      const fd    = new FormData();
      const token = localStorage.getItem("token");
      fd.append("user_id",    String(customer.id));
      fd.append("is_verified", kycStatus);
      if (kycStatus === "2") fd.append("kyc_verification_mode", kycMode);

      const res  = await fetch(GetbaseUrl_Url("customer/kyc/update"), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.message || "Failed to update");
      toast.success("KYC status updated successfully.");
      onUpdated();
      onClose();
    } catch (e) {
      toast.error(e.message || "Failed to update KYC.");
    } finally {
      setSaving(false);
    }
  };

  const kyc  = detail?.kyc      || {};
  const user = detail?.customer || {};

  // small layout helpers
  const SectionHead = ({ title }) => (
    <div className="border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 px-5 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
        {title}
      </p>
    </div>
  );

  const InfoCell = ({ label, value }) => (
    <div>
      <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-widest text-gray-400">
        {label}
      </p>
      <p className="text-sm font-medium text-gray-800 dark:text-gray-100">
        {value || "—"}
      </p>
    </div>
  );

  const InfoGrid = ({ children }) => (
    <div className="grid grid-cols-2 gap-x-6 gap-y-4 p-5">{children}</div>
  );

  return (
    // backdrop
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      {/* modal box */}
      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-gray-900"
        onClick={(e) => e.stopPropagation()}
      >

        {/* sticky header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              KYC Review
            </h2>
            {customer && (
              <p className="mt-0.5 text-xs text-gray-400">
                {customer.full_name || customer.fullName}
                {" · "}
                {customer.customer_id || customer.customerId}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-gray-100 text-gray-500 transition hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
          >
            <X size={16} />
          </button>
        </div>

        {/* scrollable body */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex h-64 items-center justify-center gap-2 text-gray-400">
              <Loader2 size={20} className="animate-spin" />
              Loading KYC details…
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800">

              {/* CUSTOMER INFO */}
              <section>
                <SectionHead title="Customer Info" />
                <InfoGrid>
                  <InfoCell label="Full Name"    value={user.full_name} />
                  <InfoCell label="Customer ID"  value={user.customer_id} />
                  <InfoCell label="Mobile"       value={formatPhoneNumber(user, "—")} />
                  <InfoCell label="Email"        value={user.email} />
                </InfoGrid>
              </section>

              {/* AADHAAR */}
              <section>
                <SectionHead title="Aadhaar Details" />
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                    <InfoCell label="Name"          value={kyc.aadhar_name || kyc.aadhaar_name} />
                    <InfoCell label="Aadhaar No."   value={kyc.aadhar_number ? `••••••••${kyc.aadhar_number.slice(-4)}` : null} />
                    <InfoCell label="Date of Birth" value={kyc.aadhaar_dob} />
                    <InfoCell label="Gender"        value={kyc.aadhaar_gender} />
                  </div>
                  <div className="flex flex-wrap gap-5 pt-1">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">Front</span>
                      <DocImage src={kyc.aadhar_number_front_photo} label="Aadhaar Front" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">Back</span>
                      <DocImage src={kyc.aadhar_number_back_photo} label="Aadhaar Back" />
                    </div>
                  </div>
                </div>
              </section>

              {/* PAN */}
              <section>
                <SectionHead title="PAN Details" />
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                    <InfoCell label="Name"          value={kyc.pan_name} />
                    <InfoCell label="PAN No."       value={kyc.pan_number} />
                    <InfoCell label="Father Name"   value={kyc.pan_father_name} />
                    <InfoCell label="Date of Birth" value={kyc.pan_dob} />
                  </div>
                  <div className="flex flex-col gap-1.5 pt-1">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">Front</span>
                    <DocImage src={kyc.pan_number_front_photo} label="PAN Front" />
                  </div>
                </div>
              </section>

              {/* BANK — only if data exists */}
              {(kyc.bank_account_number || kyc.bank_ifsc_code) && (
                <section>
                  <SectionHead title="Bank Details" />
                  <InfoGrid>
                    <InfoCell label="Account No." value={kyc.bank_account_number} />
                    <InfoCell label="IFSC Code"   value={kyc.bank_ifsc_code} />
                  </InfoGrid>
                </section>
              )}

              {/* VERIFICATION DECISION */}
              <section>
                <SectionHead title="Verification Decision" />
                <div className="p-5 space-y-4">

                  {/* 3 decision buttons */}
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { value: "1", label: "Approve",      Icon: CheckCircle,  active: "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" },
                      { value: "2", label: "Force Verify",  Icon: AlertTriangle, active: "border-orange-400  bg-orange-50  text-orange-700  dark:border-orange-600  dark:bg-orange-900/30  dark:text-orange-400"  },
                      { value: "0", label: "Pending",       Icon: Clock,         active: "border-yellow-400 bg-yellow-50 text-yellow-700 dark:border-yellow-600 dark:bg-yellow-900/30 dark:text-yellow-400" },
                    ].map(({ value, label, Icon, active }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setKycStatus(value)}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border-2 p-3 text-sm font-semibold transition ${
                          kycStatus === value
                            ? active
                            : "border-gray-200 bg-white text-gray-500 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                        }`}
                      >
                        <Icon size={18} />
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* verification location — only for Force Verify */}
                  {kycStatus === "2" && (
                    <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4 dark:border-orange-800 dark:bg-orange-900/10 space-y-2">
                      <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                        Verification Location
                      </p>
                      {[
                        { value: "0", label: "Inside App",  desc: "Customer must complete KYC verification before entering the app." },
                        { value: "1", label: "Outside App", desc: "Customer must complete KYC verification before accessing the app." },
                      ].map(({ value, label, desc }) => (
                        <label
                          key={value}
                          className="flex cursor-pointer items-start gap-2.5 rounded-lg p-2 transition hover:bg-orange-100/50 dark:hover:bg-orange-900/20"
                        >
                          <input
                            type="radio"
                            name="kycModeModal"
                            value={value}
                            checked={kycMode === value}
                            onChange={(e) => setKycMode(e.target.value)}
                            className="mt-0.5 accent-green-700"
                          />
                          <span>
                            <span className="text-sm font-medium text-gray-800 dark:text-gray-100">{label}</span>
                            <span className="block text-xs text-gray-500 dark:text-gray-400">{desc}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </section>

            </div>
          )}
        </div>

        {/* sticky footer */}
        <div className="flex items-center justify-end gap-3 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2 text-sm font-semibold text-white transition hover:bg-green-900 disabled:opacity-50"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            {saving ? "Saving…" : "Save Decision"}
          </button>
        </div>

      </div>
    </div>
  );
};

// ─── main page ───────────────────────────────────────────────────────────────

const KycManagement = () => {
  const navigate = useNavigate();

  const [customers,  setCustomers]  = useState([]);
  const [loading,    setLoading]    = useState(false);
  const [page,       setPage]       = useState(1);
  const [limit,      setLimit]      = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search,     setSearch]     = useState("");
  const [kycFilter,  setKycFilter]  = useState("");
  const [dateRange,  setDateRange]  = useState({ from: null, to: null });
  const [summary,    setSummary]    = useState({
    total_pending: 0, total_verified: 0, total_force_verify: 0, total_not_uploaded: 0,
  });
  const [reviewCust, setReviewCust] = useState(null);
  const [exporting,  setExporting]  = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const exportRef = useRef(null);
  const reqId     = useRef(0);

  const formatDateForApi = (d) => {
    if (!d) return null;
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  };

  // ── fetch ──────────────────────────────────────────────────────────────────
  const fetchCustomers = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Session expired.");
      localStorage.clear();
      navigate("/login");
      return;
    }
    const myId = ++reqId.current;
    setLoading(true);
    try {
      const res  = await fetch(GetbaseUrl_Url("customer/kyc/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          page,
          limit,
          search,
          kycVerified: kycFilter || undefined,
          fromDate: formatDateForApi(dateRange.from),
          toDate:   formatDateForApi(dateRange.to),
        }),
      });
      const json = await res.json();
      if (myId !== reqId.current) return;
      if (res.status === 401) {
        localStorage.clear();
        toast.error("Session expired.");
        navigate("/login");
        return;
      }
      if (!res.ok || !json?.success) throw new Error(json?.message || "Failed to fetch");
      setCustomers(Array.isArray(json.data) ? json.data : []);
      setTotalPages(Number(json.pagination?.totalPages) || 1);
      setTotalCount(Number(json.pagination?.totalCount) || 0);
      if (json.summary) setSummary(json.summary);
    } catch (e) {
      toast.error(e.message || "Something went wrong.");
    } finally {
      if (myId === reqId.current) setLoading(false);
    }
  }, [page, limit, search, kycFilter, dateRange, navigate]);

  useEffect(() => { fetchCustomers(); }, [fetchCustomers]);
  useEffect(() => { setPage(1); }, [search, kycFilter, dateRange]);

  // close export dropdown on outside click
  useEffect(() => {
    const fn = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) setExportOpen(false);
    };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, []);

  // ── exports ────────────────────────────────────────────────────────────────
  const rangeLabel = () => {
    const f = fmtDate(dateRange.from), t = fmtDate(dateRange.to);
    if (f !== "—" && t !== "—") return `${f} to ${t}`;
    if (f !== "—") return `From ${f}`;
    if (t !== "—") return `Till ${t}`;
    return "All dates";
  };

  const stamp = () => {
    const f = formatDateForApi(dateRange.from), t = formatDateForApi(dateRange.to);
    if (f && t) return `${f}_to_${t}`;
    if (f) return `from_${f}`;
    if (t) return `till_${t}`;
    return formatDateForApi(new Date());
  };

  const fetchAllExport = async () => {
    try {
      const res  = await fetch(GetbaseUrl_Url("customer/kyc/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ all: true, search, kycVerified: kycFilter || undefined }),
      });
      const json = await res.json();
      if (json?.success && Array.isArray(json?.data)) return json.data;
    } catch {}
    return customers;
  };

  const exportRow = (c, i) => {
    const key = kycStatusKey(c);
    const kyc = c.kyc || {};
    return [
      i + 1,
      c.customer_id || "—",
      c.full_name   || "—",
      formatPhoneNumber(c, "—"),
      c.email       || "—",
      KYC_STATUS_META[key]?.label || "—",
      kyc.aadhar_number ? `••••${kyc.aadhar_number.slice(-4)}` : "—",
      kyc.pan_number    || "—",
      fmtDate(c.created),
    ];
  };

  const exportExcel = (list) => {
    const aoa = [
      ["KYC Management Report"],
      [`Date Range: ${rangeLabel()}`],
      [`Generated: ${fmtDate(new Date())}`],
      [],
      EXPORT_HEAD,
      ...list.map(exportRow),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [4,14,20,14,22,14,16,14,14].map(wch => ({ wch }));
    ws["!merges"] = [0,1,2].map(r => ({ s:{r,c:0}, e:{r,c:EXPORT_HEAD.length-1} }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "KYC");
    XLSX.writeFile(wb, `KYC_${stamp()}.xlsx`);
  };

  const exportPdf = (list) => {
    const doc = new jsPDF({ orientation:"landscape", unit:"mm", format:"a4" });
    doc.setFontSize(16); doc.text("KYC Management Report", 14, 14);
    doc.setFontSize(10);
    doc.text(`Date Range: ${rangeLabel()}`, 14, 21);
    doc.text(`Generated: ${fmtDate(new Date())}`, 14, 27);
    autoTable(doc, {
      startY: 32,
      head: [EXPORT_HEAD],
      body: list.map(exportRow),
      styles: { fontSize:8, cellPadding:2 },
      headStyles: { fillColor:[22,101,52] },
    });
    const pg=doc.internal.getNumberOfPages(), w=doc.internal.pageSize.getWidth(), h=doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    for (let i=1;i<=pg;i++) { doc.setPage(i); doc.text(`Page ${i} of ${pg}`,w-14,h-6,{align:"right"}); }
    doc.save(`KYC_${stamp()}.pdf`);
  };

  const exportPrint = (list) => {
    const rows = list.map((c,i) =>
      `<tr>${exportRow(c,i).map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`
    ).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>KYC Report</title>
      <style>body{font-family:Arial,sans-serif;padding:20px}h2{color:#166534}
      table{width:100%;border-collapse:collapse;margin-top:12px;font-size:11px}
      th{background:#166534;color:#fff;padding:6px;border:1px solid #d1d5db;text-align:left}
      td{padding:6px;border:1px solid #d1d5db}</style></head><body>
      <h2>KYC Management Report</h2><p>Date: ${esc(rangeLabel())}</p>
      <table><thead><tr>${EXPORT_HEAD.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody></table></body></html>`;
    const w = window.open("","_blank");
    if (!w) return toast.error("Allow pop-ups to print");
    w.document.open(); w.document.write(html); w.document.close();
    w.focus(); setTimeout(() => w.print(), 300);
  };

  const handleExport = async (type) => {
    setExportOpen(false);
    setExporting(true);
    try {
      const list = await fetchAllExport();
      if (!list.length) return toast.info("No data to export");
      if (type === "excel") exportExcel(list);
      else if (type === "pdf") exportPdf(list);
      else exportPrint(list);
    } catch { toast.error("Export failed"); }
    finally { setExporting(false); }
  };

  const labelClass = "block mb-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap";

  // ── render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen text-slate-800 dark:text-slate-100">

      {/* page header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-green-800 text-white shadow-sm">
            <Shield size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-green-800 dark:text-emerald-400">
              KYC Management
            </h1>
            <p className="mt-0.5 text-sm text-gray-400">
              Review and approve customer KYC documents
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchCustomers()}
          className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 h-10 text-sm text-gray-600 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {/* summary cards */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SUMMARY_CARDS.map(({ key, label, filterVal, color, Icon }) => {
          const cm     = COLOR_MAP[color];
          const active = kycFilter === filterVal;
          return (
            <button
              key={filterVal}
              type="button"
              onClick={() => { setKycFilter(active ? "" : filterVal); setPage(1); }}
              className={`relative flex items-center justify-between rounded-xl border-2 px-4 py-3.5 text-left transition hover:shadow-md ${cm.card} ${active ? "ring-2 ring-offset-1 ring-green-400" : ""}`}
            >
              <div>
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{label}</p>
                <p className={`mt-1 text-3xl font-bold tabular-nums ${cm.num}`}>
                  {summary[key] ?? 0}
                </p>
              </div>
              <Icon size={22} className={`opacity-40 ${cm.num}`} />
              {active && (
                <span className={`absolute -right-1 -top-1 h-3 w-3 rounded-full ${cm.dot} ring-2 ring-white dark:ring-gray-900`} />
              )}
            </button>
          );
        })}
      </div>

      {/* toolbar */}
      <div className="mb-5 grid grid-cols-1 gap-3 lg:flex lg:flex-wrap lg:items-end">

        {/* search */}
        <div className="w-full min-w-0 lg:max-w-sm lg:flex-1">
          <label className={labelClass}>Search</label>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Name, phone, customer ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 pl-9 pr-3 text-sm text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>
        </div>

        {/* date range */}
        <div className="w-full lg:w-[220px]">
          <label className={labelClass}>Date Range</label>
          <div className="h-10 [&>div]:w-full [&_button]:w-full">
            <AdvancedDateRangePicker
              defaultFrom={dateRange.from}
              defaultTo={dateRange.to}
              onApply={({ from, to }) => setDateRange({ from, to })}
            />
          </div>
        </div>

        {/* kyc status tab strip */}
        <div className="w-full lg:w-auto">
          <label className={labelClass}>KYC Status</label>
          <div className="flex h-10 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
            {KYC_FILTER_OPTIONS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => { setKycFilter(key); setPage(1); }}
                className={`px-3 text-xs font-medium transition whitespace-nowrap ${
                  kycFilter === key
                    ? "bg-green-800 text-white"
                    : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* export */}
        <div className="ml-auto w-full lg:w-auto" ref={exportRef}>
          <label className={`${labelClass} invisible`}>Export</label>
          <div className="relative">
            <button
              type="button"
              disabled={exporting}
              onClick={() => setExportOpen((v) => !v)}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-green-800 px-4 text-sm font-medium text-white transition hover:bg-green-900 disabled:opacity-60 lg:w-auto"
            >
              <Download size={15} />
              {exporting ? "Exporting…" : "Export"}
              <ChevronDown size={13} />
            </button>
            {exportOpen && (
              <div className="absolute right-0 mt-2 w-44 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl py-1.5 z-50">
                {[
                  { type:"pdf",   Icon:FileText, color:"text-red-500",     label:"PDF"   },
                  { type:"excel", Icon:Sheet,    color:"text-emerald-600", label:"Excel" },
                  { type:"print", Icon:Printer,  color:"text-blue-500",    label:"Print" },
                ].map(({ type, Icon, color, label }) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleExport(type)}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                  >
                    <Icon size={15} className={color} /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* table */}
      <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                {["#","Customer","Mobile","Email","Aadhaar","PAN","KYC Status","Uploaded On","Action"].map((h) => (
                  <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center">
                    <div className="flex items-center justify-center gap-2 text-sm text-gray-400">
                      <Loader2 size={18} className="animate-spin" /> Loading KYC records…
                    </div>
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center">
                    <div className="flex flex-col items-center gap-2 text-gray-400">
                      <Shield size={32} className="opacity-30" />
                      <p className="text-sm">No KYC records found for the selected filter.</p>
                      <button
                        type="button"
                        onClick={() => { setKycFilter(""); setSearch(""); }}
                        className="text-xs text-green-700 hover:underline dark:text-emerald-400"
                      >
                        Clear filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                customers.map((c, i) => {
                  const kyc = c.kyc || {};
                  return (
                    <tr key={c.id} className="transition hover:bg-gray-50 dark:hover:bg-gray-800/50">

                      <td className="px-5 py-4 text-sm text-gray-400">
                        {(page - 1) * limit + i + 1}
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                          {c.full_name || "—"}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-400">{c.customer_id || "—"}</p>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-700 dark:text-gray-300">
                        {formatPhoneNumber(c, "—")}
                      </td>

                      <td className="px-5 py-4 text-sm text-gray-700 dark:text-gray-300">
                        {c.email || "—"}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-700 dark:text-gray-300">
                        {kyc.aadhar_number
                          ? `••••••••${kyc.aadhar_number.slice(-4)}`
                          : <span className="text-xs italic text-gray-400">Not provided</span>}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-700 dark:text-gray-300">
                        {kyc.pan_number || <span className="text-xs italic text-gray-400">Not provided</span>}
                      </td>

                      <td className="px-5 py-4">
                        <KycBadge customer={c} />
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-500 dark:text-gray-400">
                        {fmtDate(c.created)}
                      </td>

                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => setReviewCust(c)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 transition hover:border-green-300 hover:bg-green-50 hover:text-green-700 dark:hover:border-green-700 dark:hover:bg-green-900/20 dark:hover:text-green-400"
                        >
                          <Eye size={13} /> Review
                        </button>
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
          onLimitChange={(v) => { setLimit(v); setPage(1); }}
        />
      </div>

      {/* KYC review popup modal */}
      {reviewCust && (
        <KycReviewModal
          customer={reviewCust}
          onClose={() => setReviewCust(null)}
          onUpdated={fetchCustomers}
        />
      )}

    </div>
  );
};

export default KycManagement;