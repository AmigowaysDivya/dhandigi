import { formatPhoneNumber } from "@/utils/commonfunctions";

// ─── KYC Review POPUP MODAL ──────────────────────────────────────────────────
// Drop-in replacement for KycReviewDrawer in KycManagement.jsx
// Usage: same props — { customer, onClose, onUpdated }

const DocImage = ({ src, label }) => {
  const [open, setOpen] = useState(false);
  if (!src) return <span className="text-xs text-gray-400 italic">Not uploaded</span>;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700 transition hover:border-green-400"
      >
        <img src={src} alt={label} className="h-24 w-36 object-cover transition group-hover:brightness-90" />
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition">
          <Eye size={18} className="text-white opacity-0 group-hover:opacity-100 transition" />
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setOpen(false)}
        >
          <div className="relative max-h-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <img src={src} alt={label} className="max-h-[80vh] w-auto rounded-xl shadow-2xl" />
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

const KycReviewModal = ({ customer, onClose, onUpdated }) => {
  const navigate = useNavigate();
  const [detail,     setDetail]     = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [saving,     setSaving]     = useState(false);
  const [kycStatus,  setKycStatus]  = useState("0");
  const [kycMode,    setKycMode]    = useState("0");

  // lock body scroll while open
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
  }, [customer?.id]);

  const handleSave = async () => {
    if (!customer?.id) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("user_id",    String(customer.id));
      fd.append("is_verified", kycStatus);
      if (kycStatus === "2") fd.append("kyc_verification_mode", kycMode);
      const token = localStorage.getItem("token");
      const res   = await fetch(GetbaseUrl_Url("customer/kyc/update"), {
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

  // ── small helpers ──
  const InfoGrid = ({ children }) => (
    <div className="grid grid-cols-2 gap-x-6 gap-y-4 p-5">{children}</div>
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

  const SectionHead = ({ title }) => (
    <div className="border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 px-5 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400">
        {title}
      </p>
    </div>
  );

  return (
    // ── backdrop ──
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      {/* ── modal box ── */}
      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl dark:bg-gray-900 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >

        {/* ── sticky header ── */}
        <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 px-6 py-4 bg-white dark:bg-gray-900">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              KYC Review
            </h2>
            {customer && (
              <p className="mt-0.5 text-xs text-gray-400">
                {customer.full_name || customer.fullName} · {customer.customer_id || customer.customerId}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 transition"
          >
            <X size={16} />
          </button>
        </div>

        {/* ── scrollable body ── */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex h-64 items-center justify-center gap-2 text-gray-400">
              <Loader2 size={20} className="animate-spin" />
              Loading KYC details…
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800">

              {/* CUSTOMER INFO */}
              <section className="rounded-none">
                <SectionHead title="Customer Info" />
                <InfoGrid>
                  <InfoCell label="Full Name"   value={user.full_name} />
                  <InfoCell label="Customer ID" value={user.customer_id} />
                  <InfoCell label="Mobile"      value={formatPhoneNumber(user, "—")} />
                  <InfoCell label="Email"       value={user.email} />
                </InfoGrid>
              </section>

              {/* AADHAAR */}
              <section>
                <SectionHead title="Aadhaar Details" />
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                    <InfoCell label="Name"         value={kyc.aadhar_name || kyc.aadhaar_name} />
                    <InfoCell label="Aadhaar No."  value={kyc.aadhar_number ? `••••••••${kyc.aadhar_number.slice(-4)}` : null} />
                    <InfoCell label="Date of Birth" value={kyc.aadhaar_dob} />
                    <InfoCell label="Gender"       value={kyc.aadhaar_gender} />
                  </div>

                  {/* document images */}
                  <div className="flex flex-wrap gap-5 pt-1">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">
                        Front
                      </span>
                      <DocImage src={kyc.aadhar_number_front_photo} label="Aadhaar Front" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">
                        Back
                      </span>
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
                    <InfoCell label="Name"        value={kyc.pan_name} />
                    <InfoCell label="PAN No."     value={kyc.pan_number} />
                    <InfoCell label="Father Name" value={kyc.pan_father_name} />
                    <InfoCell label="Date of Birth" value={kyc.pan_dob} />
                  </div>
                  <div className="flex flex-col gap-1.5 pt-1">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">
                      Front
                    </span>
                    <DocImage src={kyc.pan_number_front_photo} label="PAN Front" />
                  </div>
                </div>
              </section>

              {/* BANK (only if data exists) */}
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
                      {
                        value: "1",
                        label: "Approve",
                        Icon: CheckCircle,
                        active: "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400",
                      },
                      {
                        value: "2",
                        label: "Force Verify",
                        Icon: AlertTriangle,
                        active: "border-orange-400 bg-orange-50 text-orange-700 dark:border-orange-600 dark:bg-orange-900/30 dark:text-orange-400",
                      },
                      {
                        value: "0",
                        label: "Pending",
                        Icon: Clock,
                        active: "border-yellow-400 bg-yellow-50 text-yellow-700 dark:border-yellow-600 dark:bg-yellow-900/30 dark:text-yellow-400",
                      },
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
                        {
                          value: "0",
                          label: "Inside App",
                          desc: "Customer must complete KYC verification before entering the app.",
                        },
                        {
                          value: "1",
                          label: "Outside App",
                          desc: "Customer must complete KYC verification before accessing the app.",
                        },
                      ].map(({ value, label, desc }) => (
                        <label
                          key={value}
                          className="flex cursor-pointer items-start gap-2.5 rounded-lg p-2 hover:bg-orange-100/50 dark:hover:bg-orange-900/20 transition"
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
                            <span className="text-sm font-medium text-gray-800 dark:text-gray-100">
                              {label}
                            </span>
                            <span className="block text-xs text-gray-500 dark:text-gray-400">
                              {desc}
                            </span>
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

        {/* ── sticky footer ── */}
        <div className="flex items-center justify-end gap-3 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-50 transition"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            {saving ? "Saving…" : "Save Decision"}
          </button>
        </div>

      </div>
    </div>
  );
};

export default KycReviewModal;