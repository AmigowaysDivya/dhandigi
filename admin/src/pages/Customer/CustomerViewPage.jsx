import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, Activity, CheckCircle2, FileText, Fingerprint, Landmark,
  Loader2, MapPin, Phone, ReceiptText, ShieldCheck, User, Users,
  XCircle, X, Hash, Bell, LayoutGrid, MapPinned,
  ArrowDownLeft, ArrowUp, ArrowDown, ArrowUpRight, ChevronLeft, ChevronRight,
   ChevronsUpDown, RotateCcw, Search, Smartphone,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { GetbaseUrl_Url } from "../../api/Urls";
import CustomerActivity from "./CustomerActivity";
import CustomerLogs from "./CustomerLogs";

/* Tabs are grouped: profile data first, then records */
const tabGroups = [
  {
    title: "Profile",
    items: [
      { key: "basic",         label: "Overview",      icon: LayoutGrid },
      { key: "kyc",           label: "KYC",           icon: Fingerprint },
      { key: "bank",          label: "Bank",          icon: Landmark },
      { key: "addresses",     label: "Addresses",     icon: MapPinned },
      { key: "nominee",       label: "Nominee",       icon: Users },
      { key: "notifications", label: "Notifications", icon: Bell },
    ],
  },
  {
    title: "Records",
    items: [
      { key: "transactions", label: "Transactions", icon: ReceiptText },
      { key: "activities",   label: "Activities",   icon: Activity },
      { key: "logs",         label: "Logs",         icon: FileText },
    ],
  },
];

/* ── Helpers ── */
const hasVal = (v) =>
  v !== null && v !== undefined &&
  String(v).trim() !== "" && String(v) !== "null" && String(v) !== "undefined";

const disp = (v) => (hasVal(v) ? String(v) : "—");

const fmtDate = (v) => { return formatSystemDate(v, "—"); };
const fmtDT = (v) => { return formatSystemDate(v, "—"); };

const getName    = (c) => { const d = c?.customer || c || {}; return d.full_name || d.fullName || "—"; };
const getAvatar  = (c) => { const d = c?.customer || c || {}; return d.profile_picture || d.profilePicture || null; };
const getStatus  = (c) => {
  const d = c?.customer || c || {};
  const s = d.status ?? c?.status;
  return String(s) === "1" || String(s).toLowerCase() === "active"
    ? { label: "Active",   cls: "bg-emerald-100 text-emerald-700" }
    : { label: "Inactive", cls: "bg-red-100 text-red-600" };
};
const getVerified = (c) => {
  const d = c?.customer || c || {};
  const v = d.is_verified ?? d.isVerified ?? c?.isVerified;
  return String(v) === "1" || String(v).toLowerCase() === "true";
};

/* =========================================================
   Page
========================================================= */
const CustomerViewPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [activeTab,    setActiveTab]    = useState("basic");
  const [customer,     setCustomer]     = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [previewImage, setPreviewImage] = useState(null);
const [clearing, setClearing] = useState(false);
  const token = localStorage.getItem("token");

  const fetchCustomer = async () => {
    try {
      setLoading(true);
      const res = await fetch(GetbaseUrl_Url(`customer/${id}`), {
        method: "GET",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { localStorage.clear(); navigate("/login"); return; }
      const result = await res.json();
      if (result.status === false) { toast.error(result.message || "Failed to fetch"); return; }
      setCustomer(result.data || result.customer || result);
    } catch (e) {
      console.error(e);
      toast.error("Failed to load customer details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (id) fetchCustomer(); }, [id]);

  /* ── Data extraction (unchanged field mapping) ── */
  const c        = customer || {};
  const cd       = c.customer        || {};
  const profile  = c.profile         || {};
  const address  = c.address         || {};
  const kyc      = c.kyc             || {};
  const bank     = c.bank            || {};
  const nominee  = c.nominee         || {};
  const billing  = c.billing_address || c.billingAddress || {};
  const settings = c.settings        || {};
  const notif = c.notification_settings || {};
  const referBy  = c.Refer_by_customer || c.referByCustomer || null;
  const shipping = c.shipping_addresses || c.shippingAddresses || [];

  const name     = getName(customer);
  const avatar   = getAvatar(customer);
  const status   = getStatus(customer);
  const verified = getVerified(customer);
  const pct      = hasVal(cd.profile_completion_percentage) ? Number(cd.profile_completion_percentage) : null;

  const totalGold   = disp(cd.total_save_gold);
  const totalSilver = disp(cd.total_save_silver);
  const goldAmt     = cd.total_save_amount;
  const silverAmt   = cd.total_save_silver_amount;
  const goldCarat   = disp(cd.current_gold_carat  || cd.gold_carat);
  const silverCarat = disp(cd.current_silver_carat || cd.silver_carat);
  const goldVal     = cd.current_gold_value;
  const silverVal   = cd.current_silver_value;
  const goldRate    = disp(cd.current_gold_rate);
  const silverRate  = disp(cd.current_silver_rate);


  const tabBadge = {
      kyc: customer ? { text: String(kyc.kyc_verified) === "1" ? "Verified" : "Pending", ok: String(kyc.kyc_verified) === "1" } : null,
    addresses: shipping.length > 0 ? { text: String(shipping.length), ok: null } : null,
  };

  /* ── Hero (always visible above the tabs) ── */
  const renderHero = () => (
    <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      <div className="h-1 w-full" style={{ background: "linear-gradient(90deg,#0f766e,#0e9f8e,#38bdf8)" }} />

      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => avatar && setPreviewImage(avatar)}
            className={`group relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-gray-100 bg-teal-50 text-teal-700 ${avatar ? "cursor-pointer" : "cursor-default"}`}
          >
            {avatar
              ? <>
                  <img src={avatar} alt={name} className="h-full w-full object-cover" onError={e => { e.currentTarget.style.display = "none"; }} />
                  <span className="absolute inset-0 hidden items-center justify-center bg-black/40 text-[10px] font-semibold tracking-wide text-white group-hover:flex">VIEW</span>
                </>
              : <User size={28} className="absolute inset-0 m-auto" />
            }
          </button>

          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold tracking-tight text-gray-900">{name}</h2>
            <p className="truncate text-sm text-gray-500">{disp(cd.email)}</p>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.cls}`}>{status.label}</span>
              {verified
                ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"><CheckCircle2 size={11} /> Verified</span>
                : <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-600"><XCircle size={11} /> Not Verified</span>
              }
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                <Hash size={10} /> {disp(cd.customer_id || cd.customerId)}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-gray-600">
                <Phone size={12} className="shrink-0 text-teal-600" />
 {disp(formatPhoneNumber(cd))}
              </span>
              {(hasVal(address.city) || hasVal(address.state)) && (
                <span className="flex items-center gap-1.5 text-xs text-gray-600">
                  <MapPin size={12} className="shrink-0 text-teal-600" />
                  {[address.city, address.state].filter(hasVal).join(", ")}
                </span>
              )}
            </div>
          </div>
        </div>

        {pct !== null && (
          <div className="flex items-center gap-3 sm:flex-col sm:gap-1">
            <div className="relative h-14 w-14">
              <svg className="h-14 w-14 -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e5e7eb" strokeWidth="2.8" />
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="#0f766e" strokeWidth="2.8"
                  strokeDasharray={`${pct} ${100 - pct}`} strokeLinecap="round" />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-teal-700">{pct}%</span>
            </div>
            <p className="text-xs text-gray-400">Profile complete</p>
          </div>
        )}
      </div>

      {/* savings bar */}
      <div className="grid grid-cols-2 border-t border-gray-100 md:grid-cols-4">
        {[
          { emoji: "🪙", label: "Gold",         gram: totalGold,   carat: goldCarat,   amount: goldVal,                                   rate: goldRate   },
          { emoji: "🥈", label: "Silver",       gram: totalSilver, carat: silverCarat, amount: silverVal,                                 rate: silverRate },
          { emoji: "💰", label: "Gold Value",   gram: null,        carat: null,        amount: hasVal(goldAmt)   ? `₹${goldAmt}`   : "—", rate: null },
          { emoji: "💰", label: "Silver Value", gram: null,        carat: null,        amount: hasVal(silverAmt) ? `₹${silverAmt}` : "—", rate: null },
        ].map((cell, i) => (
          <div key={i} className={`${i < 3 ? "border-r border-gray-100" : ""} ${i >= 2 ? "border-t border-gray-100 md:border-t-0" : ""}`}>
            <SaveCell {...cell} />
          </div>
        ))}
      </div>
    </div>
  );

  /* ── Tab: Overview ── */
  const renderOverview = () => (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Personal Details" icon={<User size={15} />}>
        <Field label="Full Name"      value={name} />
        <Field label="Last Name"      value={cd.last_name || cd.lastName} />
        <Field label="Guardian"       value={cd.guardian_name || cd.guardianName} />
        <Field label="Date of Birth"  value={fmtDate(profile.birthday)} />
        <Field label="Age"            value={profile.age} />
        <Field label="Gender"         value={profile.gender} />
       <Field label="Mobile" value={formatPhoneNumber(cd, "—")} />
        <Field label="WhatsApp"       value={cd.whatsapp_number} />
        <Field label="Email"          value={cd.email} />
        <Field label="Language"       value={cd.language} />
        <Field label="Referred By"    value={referBy ? `${referBy.fullName || referBy.full_name || ""}${referBy.customerId ? ` (${referBy.customerId})` : ""}` : null} />
      </Card>

      <Card title="Account Details" icon={<ShieldCheck size={15} />}>
        <Field label="Customer ID"    value={cd.customer_id || cd.customerId} />
        <Field label="Series"         value={cd.customer_series || cd.customerSeries} />
        <Field label="Username"       value={cd.user_name || cd.userName} />
        <Field label="Group"          value={cd.group} />
        <Field label="Source"         value={cd.source} />
        <Field label="Referral Key"   value={cd.referral_key || cd.referralKey} />
        <Field label="Salesperson ID" value={cd.salesperson_id || cd.salespersonId} />
        <Field label="App Version"    value={cd.app_version || cd.appVersion} />
        <Field label="FCM Token"      value={cd.fcm_token} />
        <Field label="Last Login"     value={fmtDT(cd.last_login_date || cd.lastLoginDate)} />
        <Field label="Last Login IP"  value={cd.last_login_ip || cd.lastLoginIp} />
        <Field label="Created"        value={fmtDT(cd.created)} />
        <Field label="Modified"       value={fmtDT(cd.modified)} />
      </Card>
    </div>
  );

  /* ── Tab: KYC ── */
  const renderKyc = () => (
    <Card title="KYC Details" icon={<Fingerprint size={15} />}>
      <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="KYC Type"      value={kyc.kyc_type || kyc.kycType} />
        <Field label="Aadhaar"       value={kyc.aadhar_number} />
        <Field label="PAN"           value={kyc.pan_number} />
        <Field label="KYC Status"    value={kyc.kyc_status || kyc.kycStatus} />
       <Field label="KYC Verified" value={String(kyc.kyc_verified) === "1" ? "Yes" : "No"} />
        <Field label="Verified Date" value={fmtDate(kyc.kyc_verified_date)} />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-gray-50 pb-3 pt-5 md:grid-cols-4">
        <DocCard title="Aadhaar Front" image={kyc.aadhar_number_front_photo} onPreview={setPreviewImage} />
        <DocCard title="Aadhaar Back"  image={kyc.aadhar_number_back_photo}  onPreview={setPreviewImage} />
        <DocCard title="PAN Front"     image={kyc.pan_number_front_photo}     onPreview={setPreviewImage} />
        <DocCard title="PAN Back"      image={kyc.pan_number_back_photo}      onPreview={setPreviewImage} />
      </div>
    </Card>
  );

  /* ── Tab: Bank ── */
  const renderBank = () => (
    <Card title="Bank Details" icon={<Landmark size={15} />}>
      <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Account Holder" value={bank.bank_acount_holder_name} />
        <Field label="Bank Name"      value={bank.bank_name} />
        <Field label="Account No."    value={bank.bank_account_number} />
        <Field label="IFSC Code"      value={bank.bank_ifsc_code} />
        <Field label="Branch"         value={bank.bank_branch} />
        <Field label="UPI ID"         value={bank.bank_upi_id} />
        <Field label="Verified"       value={bank.bank_verification_status} />
      </div>
      {bank.bank_document && (
        <div className="mt-5 w-44 border-t border-gray-50 pb-3 pt-5">
          <DocCard title="Bank Document" image={bank.bank_document} onPreview={setPreviewImage} />
        </div>
      )}
    </Card>
  );

  /* ── Tab: Addresses (profile, billing, shipping) ── */
  const renderAddresses = () => (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Address" icon={<MapPin size={15} />}>
          <Field label="Street"    value={address.address} />
          <Field label="Locality"  value={address.locality} />
          <Field label="Area"      value={address.area} />
          <Field label="Landmark"  value={address.landmark} />
          <Field label="City"      value={address.city} />
          <Field label="District"  value={address.district} />
          <Field label="State"     value={address.state} />
          <Field label="Country"   value={address.country} />
          <Field label="Pincode"   value={address.postal_code} />
        </Card>

        <Card title="Billing Address" icon={<ReceiptText size={15} />}>
          <Field label="Full Name"  value={billing.bill_add_full_name} />
          <Field label="Company"    value={billing.bill_add_company_name} />
          <Field label="GST"        value={billing.bill_add_gst} />
          <Field label="GSTIN"      value={billing.bill_gstin_number} />
          <Field label="Street"     value={billing.bill_add_street_address} />
          <Field label="Locality"   value={billing.bill_add_locality} />
          <Field label="City"       value={billing.bill_add_city} />
          <Field label="District"   value={billing.bill_add_district} />
          <Field label="State"      value={billing.bill_add_state} />
          <Field label="Country"    value={billing.bill_add_country} />
          <Field label="Pincode"    value={billing.bill_add_postal_code} />
        </Card>
      </div>

      {shipping.length > 0 && (
        <Card title={`Shipping Addresses (${shipping.length})`} icon={<MapPin size={15} />}>
          <div className="grid gap-3 py-3 md:grid-cols-2">
            {shipping.map((s, i) => (
              <div key={s.id || i} className="rounded-xl border border-gray-100 bg-gray-50/70 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-700">Address {i + 1}</p>
                  {s.address_type && (
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-gray-500 ring-1 ring-gray-200">{s.address_type}</span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-gray-600">
                  {[s.address1, s.address2, s.city, s.state, s.country, s.postal_code].filter(hasVal).join(", ") || "—"}
                </p>
                {(s.full_name || s.phone) && (
                  <div className="mt-2 space-y-0.5 border-t border-gray-200 pt-2 text-xs text-gray-500">
                    {s.full_name && <p>Name: <span className="font-medium text-gray-700">{s.full_name}</span></p>}
                    {formatPhoneNumber(s) && <p>Phone: <span className="font-medium text-gray-700">{formatPhoneNumber(s)}</span></p>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );

  /* ── Tab: Nominee ── */
  const renderNominee = () => (
    <Card title="Nominee" icon={<Users size={15} />}>
      <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Name"          value={nominee.nominee_name} />
        <Field label="Gender"        value={nominee.nominee_gender} />
        <Field label="Relationship"  value={nominee.nominee_relationship} />
        <Field label="Date of Birth" value={fmtDate(nominee.nominee_dob)} />
        <Field label="Mobile"        value={formatPhoneNumber(nominee, "—")} />
        <Field label="Email"         value={nominee.nominee_email} />
        <Field label="Address"       value={nominee.nominee_address} />
        <Field label="City"          value={nominee.nominee_city} />
        <Field label="State"         value={nominee.nominee_state} />
        <Field label="Pincode"       value={nominee.nominee_postal_code} />
      </div>
    </Card>
  );

  /* ── Tab: Notifications ── */
const renderNotifications = () => (
  <div className="space-y-5">
    <Card title="Gold Rate Alerts" icon={<Bell size={15} />}>
      <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        <ToggleField label="Push"     value={notif.push_gold_rate} />
        <ToggleField label="WhatsApp" value={notif.whatsapp_gold_rate} />
        <ToggleField label="Email"    value={notif.email_gold_rate} />
        <Field label="Notify when rate reaches" value={notif.push_gold_rate_threshold} />
      </div>
    </Card>

    <Card title="New Digigold/Silver Order" icon={<Bell size={15} />}>
      <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        <ToggleField label="Push"     value={notif.push_new_order} />
        <ToggleField label="WhatsApp" value={notif.whatsapp_new_order} />
        <ToggleField label="Email"    value={notif.email_new_order} />
      </div>
    </Card>
  </div>
);

  const renderTab = () => {
    const needsData = ["basic", "kyc", "bank", "addresses", "nominee", "notifications"].includes(activeTab);
    if (needsData && !customer) return (
      <div className="rounded-2xl border border-gray-100 bg-white py-20 text-center text-sm text-gray-400">
        No customer data found
      </div>
    );
    switch (activeTab) {
      case "basic":         return renderOverview();
      case "kyc":           return renderKyc();
      case "bank":          return renderBank();
      case "addresses":     return renderAddresses();
      case "nominee":       return renderNominee();
      case "notifications": return renderNotifications();
      case "transactions":  return <TransactionsTab userId={Number(id)} />;
      case "activities":    return <CustomerActivity userId={Number(id)} />;
      case "logs":          return <CustomerLogs userId={Number(id)} />;
      default:              return null;
    }
  };

  const clearAppSession = async () => {
  if (!window.confirm(`Log ${name} out of the mobile app?\n\nTheir saved app data will be cleared and they must log in again.`)) return;
  try {
    setClearing(true);
    const res = await fetch(GetbaseUrl_Url(`customer/${id}/clear-app-session`), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) { localStorage.clear(); navigate("/login"); return; }
    const result = await res.json().catch(() => ({}));
    if (!res.ok || result.success === false) {
      toast.error(result.message || "Failed to clear app session");
      return;
    }
    toast.success(result.message || "App session cleared");
  } catch (e) {
    console.error(e);
    toast.error("Failed to clear app session");
  } finally {
    setClearing(false);
  }
};

  if (loading) return (
    <div className="flex min-h-[400px] items-center justify-center">
      <Loader2 className="animate-spin text-teal-700" size={28} />
    </div>
  );

  return (
    <div className="space-y-4">

      <div className="flex items-center gap-3">
  <button type="button" onClick={() => navigate("/customers")}
    className="flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-500 transition hover:bg-gray-50">
    <ArrowLeft size={17} />
  </button>
  <div>
    <h1 className="text-base font-semibold text-gray-900">Customer Profile</h1>
    <p className="text-xs text-gray-400">Full account overview and records</p>
  </div>

  <button type="button" onClick={clearAppSession} disabled={clearing}
    className="ml-auto flex h-9 items-center gap-2 rounded-xl border border-red-200 bg-white px-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50">
    {clearing ? <Loader2 size={15} className="animate-spin" /> : <Smartphone size={15} />}
    Clear App Session
  </button>
</div>

      {/* Persistent summary */}
      {renderHero()}

      {/* Tabs + content */}
      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start">

        {/* Mobile / tablet: horizontal scroll tabs */}
        <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-gray-100 bg-white p-1.5 shadow-sm lg:hidden">
          {tabGroups.flatMap(g => g.items).map(item => (
            <TabButton key={item.key} item={item} active={activeTab === item.key}
              badge={tabBadge[item.key]} onClick={() => setActiveTab(item.key)} horizontal />
          ))}
        </nav>

        {/* Desktop: grouped side tabs */}
        <nav className="sticky top-4 hidden rounded-2xl border border-gray-100 bg-white p-2 shadow-sm lg:block">
          {tabGroups.map((group, gi) => (
            <div key={group.title} className={gi > 0 ? "mt-2 border-t border-gray-100 pt-2" : ""}>
              <p className="px-3 pb-1 pt-2 text-xs font-medium text-gray-400">{group.title}</p>
              <div className="space-y-0.5">
                {group.items.map(item => (
                  <TabButton key={item.key} item={item} active={activeTab === item.key}
                    badge={tabBadge[item.key]} onClick={() => setActiveTab(item.key)} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="min-w-0">{renderTab()}</div>
      </div>

      {/* Image preview */}
      {previewImage && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPreviewImage(null)}>
          <div className="relative max-h-[90vh] max-w-5xl" onClick={e => e.stopPropagation()}>
            <button type="button" onClick={() => setPreviewImage(null)}
              className="absolute right-2 top-2 z-10 rounded-full bg-black/60 p-2 text-white hover:bg-black/80">
              <X size={18} />
            </button>
            <img src={previewImage} alt="Preview" className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl" />
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
   Sub-components
========================================================= */

/** Tab button (side or horizontal) */
const TabButton = ({ item, active, badge, onClick, horizontal }) => {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
        horizontal ? "shrink-0" : "w-full"
      } ${active ? "bg-teal-50 text-teal-700" : "text-gray-500 hover:bg-gray-50 hover:text-gray-800"}`}
    >
      <Icon size={16} className="shrink-0" />
      <span>{item.label}</span>
      {badge && (
        <span className={`${horizontal ? "" : "ml-auto"} rounded-full px-2 py-0.5 text-[10px] font-semibold ${
          badge.ok === true ? "bg-emerald-100 text-emerald-700"
          : badge.ok === false ? "bg-amber-100 text-amber-700"
          : "bg-gray-100 text-gray-600"
        }`}>
          {badge.text}
        </span>
      )}
    </button>
  );
};

/** Card wrapper */
const Card = ({ title, icon, children }) => (
  <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
    <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700">{icon}</span>
      <h3 className="text-base font-semibold text-gray-800">{title}</h3>
    </div>
    <div className="px-5 py-2">{children}</div>
  </div>
);

/** Label / value field row */
const Field = ({ label, value }) => {
  const v = disp(value);
  const isEmpty = v === "—";
  return (
    <div className="flex items-start justify-between gap-4 border-b border-gray-50 py-3 last:border-0">
      <span className="min-w-[120px] shrink-0 text-sm text-gray-500">{label}</span>
      <span className={`break-all text-right text-sm ${isEmpty ? "text-gray-300" : "font-semibold text-gray-800"}`}>{v}</span>
    </div>
  );
};

/** Toggle notification field */
const ToggleField = ({ label, value }) => {
  const on = String(value) === "1" || String(value).toLowerCase() === "true";
  return (
    <div className="flex items-center justify-between border-b border-gray-50 py-3">
      <span className="text-sm text-gray-500">{label}</span>
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${on ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-400"}`}>
        {on ? "On" : "Off"}
      </span>
    </div>
  );
};

/** Savings bar cell */
const SaveCell = ({ emoji, label, gram, carat, amount, rate }) => (
  <div className="flex flex-col justify-between gap-1 px-5 py-4">
    <div className="flex items-center gap-1.5">
      <span className="text-base">{emoji}</span>
      <span className="text-xs font-semibold text-gray-400">{label}</span>
    </div>
    {gram !== null && (
      <span className="text-xl font-bold leading-tight tabular-nums text-gray-900">
        {hasVal(gram) && gram !== "—" ? gram : "0.0000"}
        <span className="ml-1 text-sm font-normal text-gray-400">g</span>
      </span>
    )}
    {gram === null && (
      <span className="text-xl font-bold leading-tight tabular-nums text-gray-900">
        {hasVal(amount) && amount !== "—" ? amount : "—"}
      </span>
    )}
    <div className="flex flex-col gap-0.5">
      {carat && carat !== "—" && <span className="text-xs text-gray-400">{carat}</span>}
      {hasVal(rate) && rate !== "—" && <span className="text-xs text-gray-400">Rate: ₹{rate}/g</span>}
    </div>
  </div>
);

/** KYC / Bank document card */
const DocCard = ({ title, image, onPreview }) => (
  <div className="overflow-hidden rounded-xl border border-gray-100 bg-gray-50">
    <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
      <p className="text-xs font-semibold text-gray-600">{title}</p>
      {image && (
        <button type="button" onClick={() => onPreview(image)}
          className="text-xs font-semibold text-teal-700 hover:underline">View</button>
      )}
    </div>
    <button type="button" disabled={!image} onClick={() => image && onPreview(image)}
      className="flex h-28 w-full items-center justify-center bg-white disabled:cursor-default">
      {image
        ? <img src={image} alt={title} className="h-full w-full object-contain p-2" />
        : <div className="text-center">
            <FileText size={22} className="mx-auto text-gray-200" />
            <p className="mt-1 text-xs text-gray-300">Not uploaded</p>
          </div>
      }
    </button>
  </div>
);

/* =========================================================
   Transactions tab (uses /app-get-transactions)
========================================================= */

const SUB_TABS = [
  { key: "gold_silver", label: "Gold & Silver" },
  { key: "bonus",       label: "Bonus" },
  { key: "referral",    label: "Referral" },
];

const METAL_OPTIONS = [
  { key: "",       value: "All metals" },
  { key: "gold",   value: "Gold" },
  { key: "silver", value: "Silver" },
];

const DEFAULT_FILTERS  = [{ key: "", value: "All types" }];
const DEFAULT_BONUS    = [{ key: "all", value: "All" }, { key: "offer", value: "Offer" }, { key: "welcome", value: "Welcome" }];
const DEFAULT_REFERRAL = [{ key: "all", value: "All" }, { key: "digigold", value: "Digigold" }, { key: "ecommerce", value: "Ecommerce" }];

// Endpoint used by the Transactions tab (relative to the base URL)
const TRANSACTIONS_API = (userId) => `customer/${userId}/transactions`;

const LIMIT = 10;
const DEFAULT_SORT = { by: "date", order: "desc" };

const rupee = (v) => (hasVal(v) ? `₹${Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "—");
const grams = (v) => (hasVal(v) ? `${Number(v).toFixed(4)} g` : "—");

const statusCls = (s) => {
  const v = String(s || "").toLowerCase();
  if (v === "success") return "bg-emerald-100 text-emerald-700";
  if (v === "pending") return "bg-amber-100 text-amber-700";
  if (v === "failed" || v === "failure") return "bg-red-100 text-red-600";
  return "bg-gray-100 text-gray-500";
};

const TransactionsTab = ({ userId }) => {
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  const [subTab, setSubTab] = useState("gold_silver");
  const [filterType, setFilterType] = useState("");
  const [bonusFilterType, setBonusFilterType] = useState("all");
  const [referralFilterType, setReferralFilterType] = useState("all");
  const [metal, setMetal] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reqId = useRef(0);

  // Debounce the search box so we don't hit the API on every keystroke
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch((prev) => {
        const next = searchInput.trim();
        if (next !== prev) setPage(1);
        return next;
      });
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchTransactions = useCallback(async () => {
    if (!userId) return;
    const myReq = ++reqId.current;
    try {
      setLoading(true);
      setError("");
      const res = await fetch(GetbaseUrl_Url(TRANSACTIONS_API(userId)), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          user_id: userId,
          filter_type: filterType,
          bonusFilterType,
          referralFilterType,
          metal_type: metal || undefined,
          search: search || undefined,
          sort_by: sort.by,
          sort_order: sort.order,
          from_date: fromDate || undefined,
          to_date: toDate || undefined,
          page,
          limit: LIMIT,
          lang: "en",
        }),
      });
      if (res.status === 401) { localStorage.clear(); navigate("/login"); return; }
      const result = await res.json().catch(() => null);
      if (myReq !== reqId.current) return; // a newer request replaced this one
      console.log("[transactions] response", res.status, result);
      if (!res.ok || !result || result.status === false || !result.data) {
        const msg = `${res.status} ${res.statusText || ""} – ${result?.message || "Unexpected response from " + TRANSACTIONS_API(userId)}`;
        setError(msg);
        setData(null);
        toast.error(result?.message || "Failed to fetch transactions");
        return;
      }
      setData(result.data);
    } catch (e) {
      console.error(e);
      if (myReq === reqId.current) {
        setError(e.message || "Network error");
        toast.error("Failed to load transactions");
      }
    } finally {
      if (myReq === reqId.current) setLoading(false);
    }
  }, [userId, filterType, bonusFilterType, referralFilterType, metal, search, sort, fromDate, toDate, page, token, navigate]);

  useEffect(() => { fetchTransactions(); }, [fetchTransactions]);

  // Any filter / sort / tab change goes back to page 1 (the API shares one page number across tabs)
  const changeFilter = (setter) => (value) => { setter(value); setPage(1); };
  const changeTab = (key) => { setSubTab(key); setPage(1); };
  const toggleSort = (by) => {
    setSort((s) => (s.by === by ? { by, order: s.order === "desc" ? "asc" : "desc" } : { by, order: "desc" }));
    setPage(1);
  };
  const resetFilters = () => {
    setFilterType(""); setBonusFilterType("all"); setReferralFilterType("all");
    setMetal(""); setFromDate(""); setToDate(""); setSort(DEFAULT_SORT);
    setSearchInput(""); setSearch(""); setPage(1);
  };

  const savings = data?.savings_data || {};
  const rows =
    subTab === "bonus" ? data?.bonus_data
    : subTab === "referral" ? data?.referral_bonus_data
    : data?.transactions_data;
  const pagination =
    (subTab === "bonus" ? data?.bonus_pagination
    : subTab === "referral" ? data?.referral_pagination
    : data?.pagination) || { total: 0, page: 1, total_pages: 1 };

  const summary = [
    { label: "Gold balance",     value: grams(savings.gold_wallet_balance),   sub: `Interest base ${grams(savings.gold_interest_base)}` },
    { label: "Silver balance",   value: grams(savings.silver_wallet_balance), sub: `Interest base ${grams(savings.silver_interest_base)}` },
    { label: "Bonus savings",    value: grams(data?.bonus_savings),           sub: "Converted at live 24K rate" },
    { label: "Referral savings", value: grams(data?.referral_savings),        sub: `Gold ${grams(data?.gold_referral_savings)} · Silver ${grams(data?.silver_referral_savings)}` },
  ];

  const select = (value, onChange, options) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-teal-600"
    >
      {options.map((o) => <option key={o.key} value={o.key}>{o.value}</option>)}
    </select>
  );

  /** Sortable column header (date / amount / grams) */
  const SortTh = ({ by, label, className = "" }) => {
    const active = sort.by === by;
    const Icon = !active ? ChevronsUpDown : sort.order === "asc" ? ArrowUp : ArrowDown;
    return (
      <th className={`py-3 ${className}`}>
        <button type="button" onClick={() => toggleSort(by)}
          className={`inline-flex items-center gap-1 font-semibold transition hover:text-gray-700 ${active ? "text-teal-700" : ""}`}>
          {label}
          <Icon size={12} />
        </button>
      </th>
    );
  };

  const filtersActive =
    filterType || bonusFilterType !== "all" || referralFilterType !== "all" || metal ||
    fromDate || toDate || search || sort.by !== DEFAULT_SORT.by || sort.order !== DEFAULT_SORT.order;

  return (
    <div className="space-y-4">
      {/* Savings summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map((s) => (
          <div key={s.label} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-gray-400">{s.label}</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-gray-900">{data ? s.value : "—"}</p>
            <p className="mt-0.5 truncate text-xs text-gray-400">{data ? s.sub : ""}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        {/* Sub tabs */}
        <div className="flex overflow-x-auto border-b border-gray-100 px-3">
          {SUB_TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => changeTab(t.key)}
              className={`shrink-0 border-b-2 px-4 py-3 text-sm font-semibold transition ${
                subTab === t.key ? "border-teal-700 text-teal-700" : "border-transparent text-gray-400 hover:text-gray-700"
              }`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* Search + filters */}
        <div className="space-y-2 border-b border-gray-100 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={subTab === "gold_silver" ? "Search order number or notes" : "Search notes or order number"}
                className="h-9 w-full rounded-xl border border-gray-200 pl-9 pr-8 text-sm text-gray-700 outline-none focus:border-teal-600"
              />
              {searchInput && (
                <button type="button" onClick={() => { setSearchInput(""); setSearch(""); setPage(1); }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <X size={14} />
                </button>
              )}
            </div>

            {select(metal, changeFilter(setMetal), METAL_OPTIONS)}

            {subTab === "gold_silver" && select(filterType, changeFilter(setFilterType), data?.filter_data || DEFAULT_FILTERS)}
            {subTab === "bonus" && select(bonusFilterType, changeFilter(setBonusFilterType), data?.bonus_filter_data || DEFAULT_BONUS)}
            {subTab === "referral" && select(referralFilterType, changeFilter(setReferralFilterType), data?.referral_bonus_filter_data || DEFAULT_REFERRAL)}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input type="date" value={fromDate} max={toDate || undefined}
              onChange={(e) => changeFilter(setFromDate)(e.target.value)}
              className="h-9 rounded-xl border border-gray-200 px-3 text-sm text-gray-700 outline-none focus:border-teal-600" />
            <span className="text-xs text-gray-400">to</span>
            <input type="date" value={toDate} min={fromDate || undefined}
              onChange={(e) => changeFilter(setToDate)(e.target.value)}
              className="h-9 rounded-xl border border-gray-200 px-3 text-sm text-gray-700 outline-none focus:border-teal-600" />

            <button type="button" onClick={resetFilters} disabled={!filtersActive}
              className="ml-auto flex h-9 items-center gap-1.5 rounded-xl border border-gray-200 px-3 text-sm font-medium text-gray-500 transition hover:bg-gray-50 disabled:opacity-40">
              <RotateCcw size={14} /> Reset
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="relative overflow-x-auto">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70">
              <Loader2 className="animate-spin text-teal-700" size={24} />
            </div>
          )}

          {subTab === "gold_silver" ? (
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs text-gray-400">
                  <SortTh by="date" label="Date" className="px-5" />
                  <th className="px-3 py-3 font-semibold">Order No.</th>
                  <th className="px-3 py-3 font-semibold">Type</th>
                  <th className="px-3 py-3 font-semibold">Metal</th>
                  <SortTh by="amount" label="Amount" className="px-3 text-right" />
                  <SortTh by="grams" label="Grams" className="px-3 text-right" />
                  <th className="px-3 py-3 text-right font-semibold">GST</th>
                  <th className="px-3 py-3 text-right font-semibold">Total paid</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {(rows || []).map((t) => (
                  <tr key={t.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60">
                    <td className="whitespace-nowrap px-5 py-3 text-gray-600">{t.order_date}</td>
                    <td className="px-3 py-3 text-gray-600">{t.order_number || "—"}</td>
                    <td className="px-3 py-3">
                      <span className="flex items-center gap-1.5 font-semibold text-gray-800">
                        {t.credit_type === "debit"
                          ? <ArrowUpRight size={14} className="text-red-500" />
                          : <ArrowDownLeft size={14} className="text-emerald-600" />}
                        {t.transaction_type}
                      </span>
                    </td>
                    <td className="px-3 py-3 capitalize text-gray-600">{String(t.metal_type || "—").toLowerCase()}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-gray-800">{rupee(t.amount)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-gray-800">{grams(t.gold_grams)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-gray-500">{rupee(t.gst_amount)}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums text-gray-900">{rupee(t.total_paid)}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusCls(t.status)}`}>{t.status || "—"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs text-gray-400">
                  <SortTh by="date" label="Date" className="px-5" />
                  <th className="px-3 py-3 font-semibold">Type</th>
                  <th className="px-3 py-3 font-semibold">Metal</th>
                  <th className="px-3 py-3 font-semibold">Source</th>
                  <SortTh by="amount" label="Amount" className="px-3 text-right" />
                  <SortTh by="grams" label="Grams (24K)" className="px-3 text-right" />
                  <th className="px-3 py-3 font-semibold">Notes</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {(rows || []).map((t) => (
                  <tr key={t.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60">
                    <td className="whitespace-nowrap px-5 py-3 text-gray-600">{t.order_date}</td>
                    <td className="px-3 py-3 font-semibold text-gray-800">{t.transaction_type}</td>
                    <td className="px-3 py-3 capitalize text-gray-600">{String(t.metal_type || "—").toLowerCase()}</td>
                    <td className="px-3 py-3 capitalize text-gray-600">{t.bonus_source || "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-gray-800">{rupee(t.amount)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-gray-800">{grams(t.bonus_grams)}</td>
                    <td className="max-w-[240px] truncate px-3 py-3 text-gray-500" title={t.notes}>{t.notes || "—"}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusCls(t.status)}`}>{t.status || "—"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {!loading && error && (
            <div className="mx-5 my-8 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
              <p className="font-semibold">Couldn't load transactions</p>
              <p className="mt-1 break-all text-xs">{error}</p>
              <button type="button" onClick={fetchTransactions}
                className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">
                Retry
              </button>
            </div>
          )}

          {!loading && !error && (!rows || rows.length === 0) && (
            <div className="py-16 text-center text-sm text-gray-400">
              {filtersActive
                ? "No transactions match these filters"
                : data?.lang_data?.no_transactions || "No transactions found"}
            </div>
          )}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3">
          <p className="text-xs text-gray-400">
            {pagination.total} {pagination.total === 1 ? "record" : "records"}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition hover:bg-gray-50 disabled:opacity-40">
              <ChevronLeft size={15} />
            </button>
            <span className="text-xs text-gray-500">
              Page {pagination.page} of {Math.max(pagination.total_pages, 1)}
            </span>
            <button type="button" disabled={page >= pagination.total_pages || loading} onClick={() => setPage((p) => p + 1)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition hover:bg-gray-50 disabled:opacity-40">
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerViewPage;