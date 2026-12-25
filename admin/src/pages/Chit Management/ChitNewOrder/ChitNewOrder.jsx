import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { getDeviceDiagnosticsInfo } from "../../../utils/deviceInfo";
import SearchableSelect from "../../../components/ui/SearchableSelect";

const PAYMENT_MODES = {
  CASH: "cash",
  ONLINE: "online payment",
  CARD: "card",
  UPI: "upi",
};

const PAYMENT_METHODS = {
  MANUAL: "0",
  AUTOMATIC: "1",
};

const inputClass =
  "h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none transition focus:border-green-700 focus:ring-1 focus:ring-green-700";

const readonlyClass =
  "h-10 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 text-sm text-gray-600";

const getToken = () => localStorage.getItem("token");

const getHeaders = () => {
  const token = getToken();

  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const todayDate = () => {
  const date = new Date();

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(date.getDate()).padStart(2, "0")}`;
};

// Always use IST so the created chit time matches the business timezone, even if
// the browser or server is running on a different local timezone.
const currentTime = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date());

  const getPart = (type) =>
    parts.find((part) => part.type === type)?.value ?? "00";

  return `${getPart("hour")}:${getPart("minute")}:${getPart("second")}`;
};

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatWeight = (value) => Number(value || 0).toFixed(3);

const emptyCustomer = () => ({
  id: null,
  customerId: "",
  fullName: "",
  phoneNumber: "",
  address: "",
  verified: false,
});

// Represents one entry in the "payment_mode" array the backend stores/expects.
// Field names here are the internal (camelCase) shape used by the UI; they get
// translated to the backend's snake_case keys only at submit time.
const emptyTransaction = (mode = PAYMENT_MODES.CASH) => ({
  id: `${Date.now()}-${Math.random()}`,
  paymentMode: mode,
  amount: "",
  bankAccount: "",
  bankName: "",
  transactionId: "",
  notes: "",
});

const getAddressText = (address) => {
  if (!address) return "";

  if (typeof address === "string") {
    return address;
  }

  if (typeof address === "object") {
    return (
      address.address ||
      address.fullAddress ||
      [
        address.addressLine1,
        address.addressLine2,
        address.city,
        address.district,
        address.state,
        address.pincode,
      ]
        .filter(Boolean)
        .join(", ")
    );
  }

  return "";
};

/* ---------------------------------------------------------
   HELPERS
--------------------------------------------------------- */

const parseJsonValue = (value) => {
  if (typeof value !== "string") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const getFrequencyData = (plan) => {
  if (!plan) {
    return null;
  }

  const frequencyAmounts = parseJsonValue(plan.frequencyAmounts);
  const planFrequency = parseJsonValue(plan.planFrequency);

  if (!frequencyAmounts || typeof frequencyAmounts !== "object") {
    return null;
  }

  let frequency = "daily";

  if (Array.isArray(planFrequency)) {
    frequency = planFrequency[0] || "daily";
  } else if (typeof planFrequency === "string" && planFrequency.trim()) {
    frequency = planFrequency.trim();
  }

  return (
    frequencyAmounts?.[frequency] ||
    frequencyAmounts?.[String(frequency).toLowerCase()] ||
    null
  );
};

const getPlanAmount = (plan) => {
  const frequency = getFrequencyData(plan);

  if (!frequency?.amounts) {
    return 0;
  }

  if (Array.isArray(frequency.amounts)) {
    return Number(frequency.amounts[0] || 0);
  }

  return Number(frequency.amounts || 0);
};

const getSchemeFrequencyBlock = (plan) => {
  if (!plan) {
    return null;
  }

  const rawFrequencyAmounts = parseJsonValue(plan.frequencyAmounts) || {};
  const configuredPlanFrequency = parseJsonValue(plan.planFrequency);
  const preferredOrder = Array.isArray(configuredPlanFrequency)
    ? configuredPlanFrequency
    : configuredPlanFrequency
      ? [String(configuredPlanFrequency)]
      : ["monthly", "weekly", "daily", "onetime", "flexible"];

  for (const key of preferredOrder) {
    const block = rawFrequencyAmounts?.[key];
    if (block && typeof block === "object") {
      return block;
    }
  }

  for (const key of ["monthly", "weekly", "daily", "onetime", "flexible"]) {
    const block = rawFrequencyAmounts?.[key];
    if (block && typeof block === "object") {
      return block;
    }
  }

  return null;
};

const getPlanAmountOptions = (plan) => {
  const block = getSchemeFrequencyBlock(plan);
  const amounts = Array.isArray(block?.amounts) ? block.amounts : [];

  return amounts
    .map((amount) => Number(amount || 0))
    .filter((amount) => Number.isFinite(amount) && amount >= 0);
};

const getDueCount = (plan) => {
  const frequency = getFrequencyData(plan);

  return Number(
    frequency?.duration || frequency?.dueCount || frequency?.due_count || 0,
  );
};

const getPlanAmountLimits = (plan) => {
  const frequency = getFrequencyData(plan);

  return {
    minAmount: Number(frequency?.minAmount || frequency?.min_amount || 0),
    maxAmount: Number(frequency?.maxAmount || frequency?.max_amount || 0),
  };
};

const isPlanAmountFlexible = (plan) => {
  const block = getSchemeFrequencyBlock(plan);
  const planFrequency = parseJsonValue(plan?.planFrequency);
  const frequencies = Array.isArray(planFrequency)
    ? planFrequency
    : planFrequency
      ? [planFrequency]
      : [];

  // Flexible and One-Time schemes always accept the amount entered by the
  // user, even when older scheme data does not contain the customAmount flag.
  const hasManualAmountFrequency = frequencies.some((frequency) => {
    const normalizedFrequency = String(frequency || "")
      .toLowerCase()
      .replace(/[\s_-]/g, "");

    return (
      normalizedFrequency === "flexible" ||
      normalizedFrequency === "onetime"
    );
  });

  return Boolean(block?.customAmount) || hasManualAmountFrequency;
};

const getAllowedPaymentMode = (plan) => {
  const block = getSchemeFrequencyBlock(plan);
  const value = String(block?.paymentMethod || "all").toLowerCase();

  if (["all", "automatic", "manual"].includes(value)) {
    return value;
  }

  return "all";
};

const normalizePaymentMethod = (value) => {
  const normalized = String(value || "").toUpperCase();

  if (normalized === "ZERO" || normalized === "0" || normalized === "MANUAL") {
    return "manual";
  }

  return "automatic";
};

// The backend's view endpoint returns the order's stored `payment_mode` JSON
// array (each entry: { type, amount, bank_account?, bank_name?, transaction_id?, notes? }).
// It does NOT return a separate `transactions` array, so edit mode rebuilds
// the payment list from `payment_mode` instead.
const normalizePaymentEntries = (paymentModeList) => {
  if (!Array.isArray(paymentModeList)) {
    return [];
  }

  return paymentModeList.map((entry, index) => ({
    id: `existing-${index}-${Date.now()}`,
    paymentMode: entry?.type || PAYMENT_MODES.CASH,
    amount: Number(entry?.amount || 0),
    bankAccount: entry?.bank_account || "",
    bankName: entry?.bank_name || "",
    transactionId: entry?.transaction_id || "",
    notes: entry?.notes || "",
  }));
};

/* ---------------------------------------------------------
   FIELD
--------------------------------------------------------- */

function Field({ label, required = false, children, hint = "" }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[12px] font-semibold text-gray-600">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </label>

      {children}

      {hint && <p className="text-[11px] text-gray-400">{hint}</p>}
    </div>
  );
}

/* ---------------------------------------------------------
   PAYMENT MODE BUTTON
--------------------------------------------------------- */

function PaymentModeButton({ active, icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition ${
        active
          ? "border-green-800 bg-green-800 text-white"
          : "border-gray-300 bg-white text-gray-600 hover:border-green-300"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

/* ---------------------------------------------------------
   ADD CUSTOMER MODAL
--------------------------------------------------------- */

function AddCustomerModal({ onClose, onSuccess }) {
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    pincode: "",
    locality: "",
    district: "",
    address: "",
  });

  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [localities, setLocalities] = useState([]);

  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [loading, setLoading] = useState(false);

  const updateField = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const sendOtp = async () => {
    if (!/^\d{10}$/.test(form.phone)) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }

    setOtpLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("customer-send-otp"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          phone: form.phone,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error || result?.message || "Failed to send OTP",
        );
      }

      setOtpSent(true);

      toast.success(
        result?.otp
          ? `OTP sent successfully. Dev OTP: ${result.otp}`
          : "OTP sent successfully",
      );
    } catch (error) {
      toast.error(error?.message || "Failed to send OTP");
    } finally {
      setOtpLoading(false);
    }
  };

  const handlePincodeChange = async (e) => {
    const pin = e.target.value.replace(/\D/g, "");

    setForm((prev) => ({
      ...prev,
      pincode: pin,
      locality: "",
      district: "",
    }));

    setLocalities([]);

    if (pin.length !== 6) {
      return;
    }

    setPincodeLoading(true);

    try {
      const response = await fetch(
        `https://api.postalpincode.in/pincode/${pin}`,
      );

      const result = await response.json();

      if (
        result?.[0]?.Status !== "Success" ||
        !result?.[0]?.PostOffice?.length
      ) {
        toast.error("Invalid pincode");
        return;
      }

      const offices = result[0].PostOffice;
      const district = offices[0]?.District || "";

      const uniqueLocalities = [
        ...new Set(offices.map((office) => office.Name).filter(Boolean)),
      ];

      setForm((prev) => ({
        ...prev,
        district,
        locality: uniqueLocalities.length === 1 ? uniqueLocalities[0] : "",
      }));

      setLocalities(uniqueLocalities);
    } catch (error) {
      console.error("Pincode API error:", error);
      toast.error("Unable to fetch location details");
    } finally {
      setPincodeLoading(false);
    }
  };

  const createCustomer = async (e) => {
    e.preventDefault();

    if (!form.full_name.trim()) {
      toast.error("Customer name is required");
      return;
    }

    if (!/^\d{10}$/.test(form.phone)) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }

    if (!otpSent) {
      toast.error("Please send OTP first");
      return;
    }

    if (!/^\d{4}$/.test(otp)) {
      toast.error("Enter the 4-digit OTP");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("customer-create"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          ...form,
          otp,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error || result?.message || "Failed to create customer",
        );
      }

      toast.success("Customer created successfully");

      onSuccess(result?.data);
    } catch (error) {
      toast.error(error?.message || "Failed to create customer");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-800">
              Add New Customer
            </h2>
            <p className="text-xs text-gray-400">
              Create customer and verify mobile number
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={createCustomer} className="space-y-4 p-5">
          <Field label="Customer Name" required>
            <input
              className={inputClass}
              value={form.full_name}
              onChange={(e) => updateField("full_name", e.target.value)}
              placeholder="Enter customer name"
            />
          </Field>

          <Field label="Mobile Number" required>
            <div className="flex gap-2">
              <input
                className={inputClass}
                value={form.phone}
                maxLength={10}
                onChange={(e) =>
                  updateField("phone", e.target.value.replace(/\D/g, ""))
                }
                placeholder="10-digit mobile number"
              />

              <button
                type="button"
                onClick={sendOtp}
                disabled={otpLoading}
                className="flex h-10 items-center justify-center whitespace-nowrap rounded-lg bg-green-800 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {otpLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  "Send OTP"
                )}
              </button>
            </div>
          </Field>

          {otpSent && (
            <Field label="OTP" required>
              <input
                className={inputClass}
                value={otp}
                maxLength={4}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="Enter 4-digit OTP"
              />
            </Field>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Email">
              <input
                className={inputClass}
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                placeholder="Email"
              />
            </Field>

            <Field label="Pincode">
              <div className="relative">
                <input
                  className={inputClass}
                  value={form.pincode}
                  maxLength={6}
                  onChange={handlePincodeChange}
                  placeholder="6-digit Pincode"
                />

                {pincodeLoading && (
                  <Loader2
                    size={15}
                    className="absolute right-3 top-3 animate-spin text-gray-400"
                  />
                )}
              </div>
            </Field>

            <Field label="Locality">
              <select
                className={inputClass}
                value={form.locality}
                onChange={(e) => updateField("locality", e.target.value)}
              >
                <option value="">
                  {localities.length === 0
                    ? "Enter Pincode first"
                    : "Select Locality"}
                </option>

                {localities.map((locality) => (
                  <option key={locality} value={locality}>
                    {locality}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="District">
              <input
                className={readonlyClass}
                readOnly
                value={form.district}
                placeholder="Auto-filled"
              />
            </Field>
          </div>

          <Field label="Address">
            <textarea
              rows={3}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700"
              value={form.address}
              onChange={(e) => updateField("address", e.target.value)}
              placeholder="Customer address"
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-semibold text-gray-600"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {loading && <Loader2 size={15} className="animate-spin" />}
              Create Customer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function ChitNewOrder() {
  const { id } = useParams();
  const navigate = useNavigate();

  const isEditMode = Boolean(id);

  /* -------------------------------------------------------
     CUSTOMER
  ------------------------------------------------------- */

  const [mobile, setMobile] = useState("");
  const [customer, setCustomer] = useState(emptyCustomer());
  const [lookupLoading, setLookupLoading] = useState(false);
  const [customerSearchResults, setCustomerSearchResults] = useState([]);
  const [customerSearchLoading, setCustomerSearchLoading] = useState(false);
  const [showCustomerModal, setShowCustomerModal] = useState(false);

  /* -------------------------------------------------------
     POS / BANK ACCOUNTS
  ------------------------------------------------------- */

  const [posBanks, setPosBanks] = useState([]);
  const [posLoading, setPosLoading] = useState(false);

  /* -------------------------------------------------------
     SALES PERSON
  ------------------------------------------------------- */

  const [salesPersons, setSalesPersons] = useState([]);
  const [selectedSalesPerson, setSelectedSalesPerson] = useState("");
  const [salesPersonLoading, setSalesPersonLoading] = useState(false);
  const [salesPersonsLoaded, setSalesPersonsLoaded] = useState(false);

  /* -------------------------------------------------------
     DATE
  ------------------------------------------------------- */

  const [date, setDate] = useState(todayDate());

  /* -------------------------------------------------------
     SCHEMES
  ------------------------------------------------------- */

  const [schemes, setSchemes] = useState([]);
  const [selectedScheme, setSelectedScheme] = useState(null);
  const [selectedMetal, setSelectedMetal] = useState(null);
  const [selectedPurity, setSelectedPurity] = useState("");
  const [schemesLoading, setSchemesLoading] = useState(false);
  const [schemesLoaded, setSchemesLoaded] = useState(false);
  const [planAmount, setPlanAmount] = useState("");

  /* -------------------------------------------------------
     GOLD RATE
  ------------------------------------------------------- */

  const [goldRate, setGoldRate] = useState(null);
  const [goldRateLoading, setGoldRateLoading] = useState(false);
  const [goldRateSyncedAt, setGoldRateSyncedAt] = useState(null);

  /* -------------------------------------------------------
     PAYMENT
  ------------------------------------------------------- */

  const [paymentDraft, setPaymentDraft] = useState(
    emptyTransaction(PAYMENT_MODES.CASH),
  );
  const [paymentMethod, setPaymentMethod] = useState("manual");
  const [paymentTransactions, setPaymentTransactions] = useState([]);

  /* -------------------------------------------------------
     SUBMIT / EDIT LOADING
  ------------------------------------------------------- */

  const [submitting, setSubmitting] = useState(false);
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [rewardData, setRewardData] = useState({
    gift: null,
    giftVoucher: null,
    offerProduct: null,
  });
  const [giftAccepted, setGiftAccepted] = useState(false);

  const [purityOptions, setPurityOptions] = useState([]);
  const [purityLoading, setPurityLoading] = useState(false);

  /* =======================================================
     LOAD GOLD RATE
  ======================================================= */

  const formatPurityLabel = (purityItem) => {
    const name = String(
      purityItem?.purityName || purityItem?.karatLabel || "",
    ).trim();

    const purityValue = purityItem?.purityValue;

    if (
      purityValue === null ||
      purityValue === undefined ||
      purityValue === ""
    ) {
      return name || "Select purity";
    }

    return `${name} (${Number(purityValue).toFixed(2)}%)`;
  };

  /* =======================================================
     LOAD PURITY FROM BACKEND
  ======================================================= */

  const fetchPurityList = async (metalType) => {
    const normalizedMetal = String(metalType || "").toLowerCase();

    console.log("NormalizedMetal: ", normalizedMetal);

    if (normalizedMetal !== "gold" && normalizedMetal !== "silver") {
      setPurityOptions([]);
      setSelectedPurity("");
      return;
    }

    setPurityLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("purity-list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          metalType: normalizedMetal,
          status: "active",
        }),
      });

      const result = await response.json();

      console.log("Purity list result: ", result);

      if (!response.ok) {
        throw new Error(
          result?.message || result?.error || "Failed to fetch purity list",
        );
      }

      const list = Array.isArray(result?.data)
        ? result.data
        : Array.isArray(result)
          ? result
          : [];

      console.log("Raw purity list before filter:", list);
      console.log("First item shape:", list[0]);

      const activePurities = list
        .filter((item) => {
          const itemMetal = String(item?.metalType || "").toLowerCase();
          const itemStatus = String(item?.status || "").toLowerCase();
          const isActive = itemStatus === "active" || itemStatus === "1";
          return itemMetal === normalizedMetal && isActive;
        })
        .sort(
          (a, b) =>
            Number(a?.sortOrder ?? Number.MAX_SAFE_INTEGER) -
            Number(b?.sortOrder ?? Number.MAX_SAFE_INTEGER),
        );

      setPurityOptions(activePurities);
    } catch (error) {
      console.error(`${normalizedMetal} purity API error:`, error);

      setPurityOptions([]);

      toast.error(error?.message || `Unable to load ${normalizedMetal} purity`);
    } finally {
      setPurityLoading(false);
    }
  };

  useEffect(() => {
    if (selectedMetal === "gold" || selectedMetal === "silver") {
      fetchPurityList(selectedMetal);
    } else {
      setPurityOptions([]);
      setSelectedPurity("");
    }
  }, [selectedMetal]);

  const fetchGoldRate = async () => {
    setGoldRateLoading(true);

    try {
      const response = await fetch(
        "https://dhanbill.dhandigigold.com/api/?url=digigold-rates",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            apiKey:
              "c3b0d97abf437f9ba91c0c78e0f1c2b3a4a5c78e6d7b3e0fe2c5b6a7e2b1d9b0e",
          }),
        },
      );

      const result = await response.json();

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Gold rate not found");
      }

      const rates = result?.rates;
      if (!rates || typeof rates !== "object") {
        throw new Error("Today's gold rate is not available");
      }

      setGoldRate({
        ...rates,
        gold: rates.gold || rates.mcx?.gold || {},
        silver: rates.silver ?? rates.mcx?.silver ?? {},
        manualSilverRate: Number(
          rates.manual?.boardRateSilver || rates.boardRateSilver || 0,
        ),
      });
      setGoldRateSyncedAt(result?.lastSyncedAt || null);
    } catch (error) {
      console.error("Gold rate API error:", error);

      setGoldRate(null);
      setGoldRateSyncedAt(null);

      toast.error(error?.message || "Unable to fetch today's gold rate");
    } finally {
      setGoldRateLoading(false);
    }
  };

  /* =======================================================
     LOAD SALES PERSON
  ======================================================= */

  const fetchSalesperson = async () => {
    setSalesPersonLoading(true);

    try {
      const response = await fetch(
        "https://dhanbill.dhandigigold.com/api/?url=kas-employee-lists",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.message || "Employee list API failed");
      }

      if (result?.success === false) {
        throw new Error(result?.message || "Employee list not found");
      }

      const employees = Array.isArray(result?.employees)
        ? result.employees
        : Array.isArray(result?.data)
          ? result.data
          : Array.isArray(result?.data?.employees)
            ? result.data.employees
            : Array.isArray(result)
              ? result
              : [];

      setSalesPersons(employees);
      setSalesPersonsLoaded(true);
    } catch (error) {
      console.error("Employees list API error:", error);

      setSalesPersons([]);

      toast.error(error?.message || "Unable to fetch sales person list");
    } finally {
      setSalesPersonLoading(false);
    }
  };

  /* =======================================================
     CUSTOMER LOOKUP
  ======================================================= */

  const lookupCustomer = async (phone = mobile) => {
    if (!/^\d{10}$/.test(phone)) {
      return;
    }

    setLookupLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("customer-lookup"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          phone,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error || result?.message || "Customer not found",
        );
      }

      const c = result?.data;

      if (!c?.id) {
        throw new Error("Customer not found");
      }

      setCustomer({
        id: c.id ?? null,
        customerId: c.customerId ?? "",
        fullName: c.fullName ?? "",
        phoneNumber: c.phoneNumber ?? "",
        address: getAddressText(c.address),
        verified: true,
      });

      setCustomerSearchResults([]);

      toast.success(
        `Customer found: ${c.customerId || c.fullName || "Customer"}`,
      );
    } catch (error) {
      setCustomer(emptyCustomer());

      toast.error(error?.message || "Customer not found. Use + to create.");
    } finally {
      setLookupLoading(false);
    }
  };

  const searchCustomers = async (term) => {
    const normalized = String(term || "").trim();

    if (!normalized || normalized.length < 2) {
      setCustomerSearchResults([]);
      return;
    }

    try {
      setCustomerSearchLoading(true);

      const response = await fetch(
        `${GetbaseUrl_Url("user")}?query=${encodeURIComponent(normalized)}`,
        {
          method: "GET",
          headers: {
            ...(localStorage.getItem("token")
              ? { Authorization: `Bearer ${localStorage.getItem("token")}` }
              : {}),
          },
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.message || "No customer found");
      }

      const users = Array.isArray(result?.users)
        ? result.users
        : result?.users
          ? [result.users]
          : [];

      setCustomerSearchResults(users.filter(Boolean));
    } catch (error) {
      setCustomerSearchResults([]);
    } finally {
      setCustomerSearchLoading(false);
    }
  };

  const handleCustomerSelect = (selectedUser) => {
    if (!selectedUser) {
      return;
    }

    const phone = String(selectedUser.phoneNumber || "").replace(/\D/g, "");

    setCustomer({
      id: selectedUser.id ?? null,
      customerId: selectedUser.customerId ?? "",
      fullName: selectedUser.fullName ?? selectedUser.userName ?? "",
      phoneNumber: phone,
      address: "",
      verified: true,
    });
    setMobile(phone.slice(-10));
    setCustomerSearchResults([]);
  };

  /* =======================================================
     LOAD SCHEMES
  ======================================================= */

  const loadSchemes = async () => {
    setSchemesLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("chit-plan/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({}),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.message || result?.error || "Failed to fetch schemes",
        );
      }

      const list = Array.isArray(result?.data)
        ? result.data
        : Array.isArray(result)
          ? result
          : [];

      setSchemes(list);
      setSchemesLoaded(true);

      if (!isEditMode) {
        setSelectedScheme(null);
        setPlanAmount("");

        setPaymentTransactions([]);
        setPaymentDraft(emptyTransaction(PAYMENT_MODES.CASH));
      }
    } catch (error) {
      console.error("Scheme API error:", error);

      setSchemes([]);
      setSelectedScheme(null);

      toast.error(error?.message || "Unable to load chit schemes");
    } finally {
      setSchemesLoading(false);
    }
  };

  /* =======================================================
     LOAD POS / BANK ACCOUNTS
  ======================================================= */

  const fetchPosBanks = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired.");
      navigate("/login");
      return;
    }

    setPosLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("pos-management/list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          page: 1,
          limit: 100,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to fetch POS banks.");
      }

      setPosBanks(Array.isArray(result.data) ? result.data : []);
    } catch (error) {
      console.error("Fetch POS banks error:", error);

      toast.error(error.message || "Failed to fetch bank details.");
    } finally {
      setPosLoading(false);
    }
  };

  const handleBankAccountChange = (value) => {
    const selected = posBanks.find((item) => item.posMachineName === value);

    setPaymentDraft((prev) => ({
      ...prev,
      bankAccount: value,
      bankName: selected?.connectedBankAccount || "",
    }));
  };

  /* =======================================================
     INITIAL LOAD
  ======================================================= */

  useEffect(() => {
    fetchGoldRate();
    fetchPosBanks();

    // The edit flow needs the scheme list to resolve the order's saved scheme.
    // New orders load both dropdowns only when the user opens them.
    if (isEditMode) {
      loadSchemes();
    }
  }, []);

  /* =======================================================
     LOAD EXISTING ORDER
  ======================================================= */

  const loadExistingOrder = async () => {
    if (!isEditMode || !id) {
      return;
    }

    if (!schemes.length) {
      return;
    }

    setLoadingOrder(true);

    try {
      const response = await fetch(GetbaseUrl_Url(`chit-scheme/view/${id}`), {
        method: "POST",
        headers: getHeaders(),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.message || result?.error || "Failed to load chit order",
        );
      }

      const order = result?.data;

      if (!order) {
        throw new Error("Chit order not found");
      }

      /* CUSTOMER */

      const customerData = order.customer || {};
      const customerId = order.user_id ?? customerData.id ?? null;

      setCustomer({
        id: customerId,
        customerId: customerData.customer_id ?? "",
        fullName: customerData.name ?? "",
        phoneNumber: customerData.mobile ?? "",
        address: getAddressText(customerData.address),
        verified: true,
      });

      setMobile(
        String(customerData.mobile ?? "")
          .replace(/\D/g, "")
          .slice(-10),
      );

      setSelectedSalesPerson(String(order.sales_person ?? ""));

      const existingDate = order.date;

      if (existingDate) {
        setDate(String(existingDate).slice(0, 10));
      }

      /* SCHEME */

      const schemeId = order.scheme_id;

      const existingScheme = schemes.find(
        (scheme) => String(scheme.id) === String(schemeId),
      );

      if (!existingScheme) {
        throw new Error("Existing scheme not found");
      }

      setSelectedScheme(existingScheme);
      setSelectedMetal(
        String(
          order.metal_type ||
            order.metalType ||
            existingScheme.metalType ||
            "gold",
        ).toLowerCase() === "silver"
          ? "silver"
          : "gold",
      );

      /* PLAN AMOUNT */

      const existingAmount = order.total_payable ?? "";

      setPlanAmount(
        existingAmount !== "" && existingAmount !== null
          ? String(existingAmount)
          : String(getPlanAmount(existingScheme) || ""),
      );

      setPaymentMethod(normalizePaymentMethod(order.payment_method));

      /* PAYMENTS - rebuilt from the order's payment_mode JSON, since the
         view endpoint doesn't return a separate transactions list */

      setPaymentTransactions(normalizePaymentEntries(order.payment_mode));
      setPaymentDraft(emptyTransaction(PAYMENT_MODES.CASH));
    } catch (error) {
      console.error("Load chit order error:", error);

      toast.error(error?.message || "Failed to load chit order");
    } finally {
      setLoadingOrder(false);
    }
  };

  useEffect(() => {
    if (isEditMode && id && schemes.length > 0) {
      loadExistingOrder();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditMode, id, schemes.length]);

  useEffect(() => {
    if (!selectedScheme?.id) {
      setRewardData({ gift: null, giftVoucher: null, offerProduct: null });
      setGiftAccepted(false);
      return;
    }

    const nextPaymentMode = getAllowedPaymentMode(selectedScheme);
    if (nextPaymentMode === "manual" || nextPaymentMode === "automatic") {
      setPaymentMethod(nextPaymentMode);
    }

    setGiftAccepted(Boolean(selectedScheme.giftMandatory));

    const loadRewardData = async () => {
      const nextRewardData = await resolveSchemeRewardData(selectedScheme);
      setRewardData(nextRewardData);
    };

    loadRewardData();
  }, [
    selectedScheme?.id,
    selectedScheme?.giftMandatory,
    selectedScheme?.giftId,
    selectedScheme?.giftVoucherId,
    selectedScheme?.offerProductId,
  ]);

  /* =======================================================
     AUTO CUSTOMER LOOKUP
  ======================================================= */

  useEffect(() => {
    if (!mobile || mobile.length < 2) {
      setCustomerSearchResults([]);
      return;
    }

    const timer = setTimeout(() => {
      if (/^\d{10}$/.test(mobile)) {
        lookupCustomer(mobile);
        return;
      }

      searchCustomers(mobile);
    }, 300);

    return () => {
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobile]);

  /* =======================================================
     PLAN DATA
  ======================================================= */

  const dueCount = useMemo(() => getDueCount(selectedScheme), [selectedScheme]);

  const schemeAmount = useMemo(() => Number(planAmount || 0), [planAmount]);

  const schemeAmountOptions = useMemo(
    () => getPlanAmountOptions(selectedScheme),
    [selectedScheme],
  );

  const planAmountFlexible = useMemo(
    () => isPlanAmountFlexible(selectedScheme),
    [selectedScheme],
  );

  const planAmountLimits = useMemo(
    () => getPlanAmountLimits(selectedScheme),
    [selectedScheme],
  );

  const allowedPaymentMode = useMemo(
    () => getAllowedPaymentMode(selectedScheme),
    [selectedScheme],
  );

  /* =======================================================
     GOLD CALCULATION
  ======================================================= */

  const K24 = Number(goldRate?.gold?.["24KT"] ?? 0);
  const K22 = Number(goldRate?.gold?.["22KT"] ?? 0);
  const K18 = Number(goldRate?.gold?.["18KT"] ?? 0);
  const silver = Number(goldRate?.silver ?? 0);

  console.log("Gold Rate: ", goldRate);

  console.log("K18: ", K18);

  const normalizeRateKey = (value) => {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, "");
  };

  const getDynamicRate = (rateObject, selectedValue, metalType) => {
    if (!rateObject || !selectedValue) {
      return 0;
    }

    const normalizedSelected = normalizeRateKey(selectedValue);

    // -----------------------------------------
    // 1. Try exact key first
    // -----------------------------------------

    if (rateObject[selectedValue] !== undefined) {
      return Number(rateObject[selectedValue] || 0);
    }

    // -----------------------------------------
    // 2. Gold aliases:
    // 14K === 14KT
    // 22K === 22KT
    // 24K === 24KT
    // -----------------------------------------

    const normalizedGoldSelected =
      normalizedSelected.endsWith("k") && !normalizedSelected.endsWith("kt")
        ? `${normalizedSelected}t`
        : normalizedSelected;

    // -----------------------------------------
    // 3. Find matching key dynamically
    // -----------------------------------------

    const matchedEntry = Object.entries(rateObject).find(([key]) => {
      const normalizedKey = normalizeRateKey(key);

      if (metalType === "gold") {
        return normalizedKey === normalizedGoldSelected;
      }

      return normalizedKey === normalizedSelected;
    });

    if (!matchedEntry) {
      console.warn(
        "No matching rate found for:",
        selectedValue,
        "Available keys:",
        Object.keys(rateObject),
      );

      return 0;
    }

    return Number(matchedEntry[1] || 0);
  };

  const todayRate = useMemo(() => {
    const schemeMetalType = String(selectedScheme?.metalType ?? "").toLowerCase();
    const metalType = schemeMetalType === "all" ? String(selectedMetal || "").toLowerCase() : schemeMetalType;
    const purity = String(selectedPurity || "").trim();

    console.log("=================================");
    console.log("Scheme Metal Type:", schemeMetalType);
    console.log("Selected Metal:", metalType);
    console.log("Selected Purity:", purity);
    console.log("Complete Gold Rate Object:", goldRate);
    console.log("=================================");

    if (!goldRate || !metalType) {
      return 0;
    }

    if (metalType === "gold") {
      if (!purity) {
        return 0;
      }

      const purityOption = purityOptions.find(
        (option) => String(option.purityName || "").trim() === purity,
      );
      const purityLabel = `${purity} ${purityOption?.karatLabel || ""}`;
      let karat = Number(
        purityLabel.match(/(?:^|\D)(24|22|18|14|9)(?:\D|$)/)?.[1],
      );
      if (![24, 22, 18, 14, 9].includes(karat)) {
        let purityValue = Number.parseFloat(purityOption?.purityValue);
        if (purityValue > 100) purityValue /= 10;
        karat = purityValue >= 98 ? 24
          : purityValue >= 90 ? 22
            : purityValue >= 74 ? 18
              : purityValue >= 57 ? 14
                : purityValue >= 36 ? 9
                  : null;
      }
      const rate = karat
        ? Number(
            goldRate?.[`${karat}kt_save_gold`] ??
              goldRate?.mcx?.gold?.[`${karat}KT`] ??
              goldRate?.gold?.[`${karat}KT`] ??
              0,
          )
        : getDynamicRate(goldRate?.gold, purity, "gold");
      console.log("Dynamic Gold Rate: ", rate);
      return rate;
    }

    if (metalType === "silver") {
      const silverRates = goldRate?.silver;
      const fallbackSilverRate = Number(goldRate?.manualSilverRate || 0);
      const purityOption = purityOptions.find(
        (option) => String(option.purityName || "").trim() === purity,
      );
      const purityLabel = `${purity} ${purityOption?.karatLabel || ""}`.toLowerCase();
      let purityValue = Number.parseFloat(purityOption?.purityValue);
      if (purityValue > 100) purityValue /= 10;
      const isSterling = purityLabel.includes("sterling") ||
        (Number.isFinite(purityValue) && purityValue > 0 && purityValue < 99);
      const savedRate = isSterling
        ? goldRate?.sterling_save_silver
        : goldRate?.pure_save_silver;
      if (savedRate !== undefined && savedRate !== null) {
        return Number(savedRate) || fallbackSilverRate;
      }

      // The rate API can return a single silver price or an object keyed by
      // purity. The current MCX response can contain zero silver values, so
      // fall back to the manual board silver rate when one is available.
      if (
        typeof silverRates === "number" ||
        typeof silverRates === "string"
      ) {
        return Number(silverRates || 0) || fallbackSilverRate;
      }

      if (!purity) {
        return fallbackSilverRate;
      }

      const rate = getDynamicRate(silverRates, purity, "silver");
      console.log("Dynamic Silver Rate: ", rate);
      return rate || fallbackSilverRate;
    }

    return 0;
  }, [selectedScheme?.metalType, selectedMetal, selectedPurity, goldRate]);

  console.log("Today rate: ", todayRate);

  const weight = useMemo(() => {
    const parsedAmount = Number(schemeAmount || 0);
    const rateValue = Number(todayRate || 0);

    if (!parsedAmount || rateValue === 0) {
      return 0;
    }

    return parsedAmount / rateValue;
  }, [schemeAmount, todayRate]);

  console.log("Weight: ", weight);

  const totalPayable = useMemo(() => Number(schemeAmount || 0), [schemeAmount]);

  /* =======================================================
     PAYMENT CALCULATIONS
  ======================================================= */

  const totalPaid = useMemo(
    () =>
      paymentTransactions.reduce(
        (total, payment) => total + Number(payment.amount || 0),
        0,
      ),
    [paymentTransactions],
  );

  const remainingAmount = useMemo(
    () => Math.max(totalPayable - totalPaid, 0),
    [totalPayable, totalPaid],
  );

  const excessAmount = useMemo(
    () => Math.max(totalPaid - totalPayable, 0),
    [totalPayable, totalPaid],
  );

  const currentDraftAmount = Number(paymentDraft.amount || 0);

  const draftAvailableAmount = Math.max(totalPayable - totalPaid, 0);

  /* =======================================================
     PAYMENT DRAFT
  ======================================================= */

  const updatePaymentDraft = (field, value) => {
    setPaymentDraft((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const changePaymentMode = (mode) => {
    setPaymentDraft(emptyTransaction(mode));
  };

  /* =======================================================
     PAYMENT VALIDATION (mirrors backend's per-mode rules)
  ======================================================= */

  const validatePayment = () => {
    const amount = Number(paymentDraft.amount || 0);

    if (!paymentDraft.paymentMode) {
      toast.error("Please select payment mode");
      return false;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Please enter a valid payment amount");
      return false;
    }

    if (amount > draftAvailableAmount) {
      toast.error(
        `Maximum payment allowed is ₹${formatMoney(draftAvailableAmount)}`,
      );
      return false;
    }

    if (!selectedSalesPerson) {
      toast.error("Please select a sales person first");
      return false;
    }

    if (paymentDraft.paymentMode === PAYMENT_MODES.ONLINE) {
      if (!paymentDraft.bankAccount) {
        toast.error("Bank account is required for online payment");
        return false;
      }

      if (!paymentDraft.bankName) {
        toast.error("Bank name is required for online payment");
        return false;
      }

      if (!paymentDraft.transactionId) {
        toast.error("Transaction ID is required for online payment");
        return false;
      }
    }

    if (paymentDraft.paymentMode === PAYMENT_MODES.CARD) {
      if (!paymentDraft.bankName) {
        toast.error("Bank name is required for card payment");
        return false;
      }

      if (!paymentDraft.transactionId) {
        toast.error("Transaction ID is required for card payment");
        return false;
      }
    }

    if (paymentDraft.paymentMode === PAYMENT_MODES.UPI) {
      if (!paymentDraft.transactionId) {
        toast.error("Transaction ID is required for UPI payment");
        return false;
      }
    }

    return true;
  };

  const addPaymentTransaction = () => {
    if (!validatePayment()) {
      return;
    }

    const transaction = {
      id: `${Date.now()}-${Math.random()}`,
      paymentMode: paymentDraft.paymentMode,
      amount: Number(paymentDraft.amount),
      bankAccount: paymentDraft.bankAccount || "",
      bankName: paymentDraft.bankName || "",
      transactionId: paymentDraft.transactionId || "",
      notes: paymentDraft.notes || "",
    };

    setPaymentTransactions((prev) => [...prev, transaction]);

    setPaymentDraft(emptyTransaction(PAYMENT_MODES.CASH));

    toast.success("Payment transaction added");
  };

  const removePaymentTransaction = (transactionId) => {
    setPaymentTransactions((prev) =>
      prev.filter((transaction) => transaction.id !== transactionId),
    );
  };

  /* =======================================================
     CUSTOMER CREATED
  ======================================================= */

  const handleCustomerCreated = (data) => {
    if (!data?.id) {
      toast.error("Customer was created but customer ID was not returned");
      return;
    }

    setCustomer({
      id: data.id ?? null,
      customerId: data.customerId ?? "",
      fullName: data.fullName ?? "",
      phoneNumber: data.phoneNumber ?? "",
      address: getAddressText(data.address),
      verified: true,
    });

    setMobile(
      data?.phoneNumber
        ? String(data.phoneNumber).replace(/\D/g, "").slice(-10)
        : "",
    );

    setShowCustomerModal(false);
  };

  /* =======================================================
     RESET
  ======================================================= */

  const resetForm = () => {
    setMobile("");
    setCustomer(emptyCustomer());
    setSelectedSalesPerson("");

    const firstScheme = schemes.length > 0 ? schemes[0] : null;

    setSelectedScheme(firstScheme);

    const defaultAmount = getPlanAmount(firstScheme);

    setPlanAmount(defaultAmount > 0 ? String(defaultAmount) : "");

    setPaymentDraft(emptyTransaction(PAYMENT_MODES.CASH));
    setPaymentTransactions([]);
    setPaymentMethod("manual");
    setDate(todayDate());
  };

  /* =======================================================
     RESOLVE REWARD DATA
  ======================================================= */

  const resolveSchemeRewardData = async (scheme) => {
    const rewardData = {
      gift: null,
      giftVoucher: null,
      offerProduct: null,
    };

    if (!scheme) {
      return rewardData;
    }

    try {
      if (scheme.giftId) {
        const giftResponse = await fetch(
          "https://dhanbill.dhandigigold.com/api/?url=get-all-gifts",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
          },
        );

        const giftResult = await giftResponse.json();

        if (giftResponse.ok && Array.isArray(giftResult?.data)) {
          const matchedGift = giftResult.data.find(
            (item) =>
              String(item.gift_id) === String(scheme.giftId) ||
              String(item._id) === String(scheme.giftId),
          );

          rewardData.gift = matchedGift || {
            gift_id: scheme.giftId,
            Name: scheme.giftName || null,
            Price: null,
            Image: null,
            _id: null,
          };
        } else {
          rewardData.gift = {
            gift_id: scheme.giftId,
            Name: scheme.giftName || null,
            Price: null,
            Image: null,
            _id: null,
          };
        }
      }
    } catch (error) {
      console.error("Failed to resolve gift data:", error);
      rewardData.gift = {
        gift_id: scheme.giftId || null,
        Name: scheme.giftName || null,
        Price: null,
        Image: null,
        _id: null,
      };
    }

    try {
      if (scheme.giftVoucherId) {
        const token = localStorage.getItem("token");

        if (token) {
          const voucherResponse = await fetch(
            GetbaseUrl_Url("coupon-code/list"),
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                page: 1,
                limit: 1000,
                search: "",
                couponType: "chit_scheme",
              }),
            },
          );

          const voucherResult = await voucherResponse.json();

          if (voucherResponse.ok && Array.isArray(voucherResult?.data)) {
            const matchedVoucher = voucherResult.data.find(
              (item) => Number(item.id) === Number(scheme.giftVoucherId),
            );

            rewardData.giftVoucher = matchedVoucher || {
              id: Number(scheme.giftVoucherId),
              couponCode: null,
              maxNoOfCoupons: null,
              couponValidFrom: null,
              couponValidTill: null,
              couponType: "chit_scheme",
              discountType: null,
              priceValue: null,
              description: null,
              status: null,
            };
          } else {
            rewardData.giftVoucher = {
              id: Number(scheme.giftVoucherId),
              couponCode: null,
              maxNoOfCoupons: null,
              couponValidFrom: null,
              couponValidTill: null,
              couponType: "chit_scheme",
              discountType: null,
              priceValue: null,
              description: null,
              status: null,
            };
          }
        }
      }
    } catch (error) {
      console.error("Failed to resolve voucher data:", error);
      rewardData.giftVoucher = {
        id: Number(scheme.giftVoucherId || 0),
        couponCode: null,
        maxNoOfCoupons: null,
        couponValidFrom: null,
        couponValidTill: null,
        couponType: "chit_scheme",
        discountType: null,
        priceValue: null,
        description: null,
        status: null,
      };
    }

    try {
      if (scheme.offerProductId) {
        const offerResponse = await fetch(
          "https://dhanbill.dhandigigold.com/api/?url=get-all-offers",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
          },
        );

        const offerResult = await offerResponse.json();

        if (offerResponse.ok && Array.isArray(offerResult?.data)) {
          const matchedOffer = offerResult.data.find(
            (item) =>
              String(item.pro_id) === String(scheme.offerProductId) ||
              String(item._id) === String(scheme.offerProductId),
          );

          rewardData.offerProduct = matchedOffer || {
            pro_id: scheme.offerProductId,
            Name: scheme.offerProductName || null,
            Price: null,
            Image: null,
            Weight: null,
            _id: null,
          };
        } else {
          rewardData.offerProduct = {
            pro_id: scheme.offerProductId,
            Name: scheme.offerProductName || null,
            Price: null,
            Image: null,
            Weight: null,
            _id: null,
          };
        }
      }
    } catch (error) {
      console.error("Failed to resolve offer data:", error);
      rewardData.offerProduct = {
        pro_id: scheme.offerProductId || null,
        Name: scheme.offerProductName || null,
        Price: null,
        Image: null,
        Weight: null,
        _id: null,
      };
    }

    return rewardData;
  };

  const handleSubmit = async () => {
    if (!customer?.id) {
      toast.error("Please select a customer");
      return;
    }

    if (!selectedSalesPerson) {
      toast.error("Please select a sales person");
      return;
    }

    if (!selectedScheme?.id) {
      toast.error("Please select a scheme");
      return;
    }

    const schemeMetalType = String(
      selectedScheme.metalType || "",
    ).toLowerCase();
    if (
      schemeMetalType !== "all" &&
      schemeMetalType !== "gold" &&
      schemeMetalType !== "silver"
    ) {
      toast.error("This scheme has an invalid metal type");
      return;
    }

    if (schemeMetalType !== "all" && selectedMetal !== schemeMetalType) {
      setSelectedMetal(schemeMetalType);
    }

    const rateValue = Number(todayRate ?? 0);

    if (
      todayRate === null ||
      todayRate === undefined ||
      Number.isNaN(rateValue)
    ) {
      toast.error("Today's gold rate is not available");
      return;
    }

    if (!schemeAmount) {
      toast.error("Scheme amount is not available");
      return;
    }

    /* FLEXIBLE PLAN VALIDATION */

    if (planAmountFlexible) {
      const amount = Number(planAmount);

      if (!amount || amount <= 0) {
        toast.error("Please enter a valid plan amount");
        return;
      }

      if (
        planAmountLimits.minAmount > 0 &&
        amount < planAmountLimits.minAmount
      ) {
        toast.error(
          `Minimum plan amount is ₹${formatMoney(planAmountLimits.minAmount)}`,
        );
        return;
      }

      if (
        planAmountLimits.maxAmount > 0 &&
        amount > planAmountLimits.maxAmount
      ) {
        toast.error(
          `Maximum plan amount is ₹${formatMoney(planAmountLimits.maxAmount)}`,
        );
        return;
      }
    }

    /* DRAFT PAYMENT NOT YET ADDED */

    if (paymentMethod === "manual" && currentDraftAmount > 0) {
      toast.error('Please click "Add Payment Transaction" first');
      return;
    }

    /* MANUAL PAYMENT */

    if (paymentMethod === "manual" && paymentTransactions.length === 0) {
      toast.error("Please add at least one payment transaction");
      return;
    }

    if (paymentMethod === "manual" && excessAmount > 0) {
      toast.error(
        `Payment exceeds payable amount by ₹${formatMoney(excessAmount)}`,
      );
      return;
    }

    if (paymentMethod === "manual" && remainingAmount > 0) {
      toast.error(
        `₹${formatMoney(remainingAmount)} payment is still remaining`,
      );
      return;
    }

    const payments =
      paymentMethod === "manual"
        ? paymentTransactions.map((transaction) => ({
            payment_mode: transaction.paymentMode,
            amount: Number(transaction.amount),
            ...(transaction.bankAccount
              ? { bank_account: transaction.bankAccount }
              : {}),
            ...(transaction.bankName
              ? { bank_name: transaction.bankName }
              : {}),
            ...(transaction.transactionId
              ? { transaction_id: transaction.transactionId }
              : {}),
            ...(transaction.notes ? { notes: transaction.notes } : {}),
          }))
        : [];

    const payload = {
      ...(isEditMode ? { id: Number(id) } : {}),
      user_id: Number(customer.id),
      sales_person: selectedSalesPerson,
      date,
      time: currentTime(),
      scheme_id: Number(selectedScheme.id),
      metal_type: selectedMetal,
      gift_id: selectedScheme?.giftId ?? null,
      gift_voucher_id: selectedScheme?.giftVoucherId ?? null,
      offer_product_id: selectedScheme?.offerProductId ?? null,
      gift_data: rewardData.gift,
      gift_voucher_data: rewardData.giftVoucher,
      offer_product_data: rewardData.offerProduct,
      gift_accepted: selectedScheme?.giftEnabled
        ? selectedScheme?.giftMandatory
          ? true
          : Boolean(giftAccepted)
        : false,
      weight: Number(weight.toFixed(3)),
      today_rate: Number(todayRate),
      payment_method:
        paymentMethod === "manual"
          ? PAYMENT_METHODS.MANUAL
          : PAYMENT_METHODS.AUTOMATIC,
      total_payable: Number(totalPayable),
      status: "1",
      payments,
      device_diagnostics_info: getDeviceDiagnosticsInfo(),
    };

    console.log("Chot new order payload: ", payload);

    setSubmitting(true);

    try {
      const response = await fetch(GetbaseUrl_Url("chit-scheme-create"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      let result = {};

      try {
        result = await response.json();
      } catch {
        throw new Error("Invalid server response");
      }

      if (!response.ok) {
        throw new Error(
          result?.message ||
            result?.error ||
            `Failed to ${isEditMode ? "update" : "create"} chit order`,
        );
      }

      if (result?.success === false) {
        throw new Error(
          result?.message ||
            `Failed to ${isEditMode ? "update" : "create"} chit order`,
        );
      }

      toast.success(
        result?.message ||
          `Chit order ${isEditMode ? "updated" : "created"} successfully`,
      );

      navigate("/chit-list");
    } catch (error) {
      console.error("Chit order submit error:", error);

      toast.error(
        error?.message ||
          `Failed to ${isEditMode ? "update" : "create"} chit order`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSchemeSelect = (schemeId) => {
    const scheme = schemes.find(
      (item) => String(item.id) === String(schemeId),
    );

    setSelectedScheme(scheme || null);

    const schemePurity = String(scheme?.purity || "").trim();
    const schemeMetalType = String(scheme?.metalType || "").toLowerCase();

    if (schemeMetalType === "all" || schemeMetalType === "gold") {
      setSelectedMetal("gold");
      setSelectedPurity(schemePurity);
    } else if (schemeMetalType === "silver") {
      setSelectedMetal("silver");
      setSelectedPurity(schemePurity);
    } else {
      setSelectedMetal("");
      setSelectedPurity("");
    }

    const defaultAmount = getPlanAmount(scheme);
    const allowManualAmount = isPlanAmountFlexible(scheme);

    setPlanAmount(
      !allowManualAmount && defaultAmount > 0 ? String(defaultAmount) : "",
    );
    setPaymentTransactions([]);
    setPaymentDraft(emptyTransaction(PAYMENT_MODES.CASH));
  };

  const salesPersonOptions = useMemo(
    () =>
      salesPersons.map((person, index) => ({
        value: person.employeeId ?? person.id ?? index,
        label: person.employeeName ?? person.name ?? "Unknown",
      })),
    [salesPersons],
  );

  const schemeOptions = useMemo(
    () =>
      schemes.map((scheme) => ({
        value: scheme.id,
        label: scheme.planName || scheme.name || `Scheme ${scheme.id}`,
      })),
    [schemes],
  );

  console.log("Selected scheme: ", selectedScheme);

  // console.log("Selected scheme purity: ", selectedScheme.purity);

  console.log("Schemes: ", schemes);

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <>
      <div className="chit-dark-surface min-h-screen bg-gray-50 p-3 pb-10 md:p-5">
        <div className="mx-auto max-w-[1600px]">
          {/* HEADER */}

          <div className="mb-4 flex items-center gap-2 rounded-t-lg bg-green-900 px-4 py-3 text-white shadow">
            <div className="h-2 w-2 rounded-full bg-white" />

            <h1 className="text-sm font-bold tracking-wide">
              {isEditMode ? "EDIT CHIT ORDER" : "CREATE CHIT ORDER"}
            </h1>
          </div>

          {loadingOrder && (
            <div className="mb-4 flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
              <Loader2 size={16} className="animate-spin" />
              Loading chit order...
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
            {/* =================================================
                LEFT
            ================================================= */}

            <div className="space-y-5">
              {/* CUSTOMER */}

              <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
                <div className="border-b border-gray-200 px-5 py-3">
                  <h2 className="text-sm font-bold text-gray-800">
                    Customer Details
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
                  <Field label="Search Customer" required>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          className={`${inputClass} pl-9`}
                          value={mobile}
                          maxLength={40}
                          onChange={(e) => {
                            const value = e.target.value;
                            setMobile(value);
                            if (customer.id) {
                              setCustomer(emptyCustomer());
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              if (/^\d{10}$/.test(String(mobile).trim())) {
                                lookupCustomer();
                              } else {
                                searchCustomers(mobile);
                              }
                            }
                          }}
                          placeholder="Search Customer"
                        />

                        {customerSearchLoading && (
                          <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[11px] text-gray-500 shadow-lg">
                            <span className="flex items-center gap-1">
                              <Loader2 size={11} className="animate-spin" />
                              Looking up matches...
                            </span>
                          </div>
                        )}

                        {!customerSearchLoading &&
                          customerSearchResults.length > 0 && (
                            <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                              {customerSearchResults.map((user) => (
                                <button
                                  key={user.id}
                                  type="button"
                                  onClick={() => handleCustomerSelect(user)}
                                  className="flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 text-left transition hover:bg-gray-50 last:border-b-0"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-gray-800">
                                      {user.fullName ||
                                        user.userName ||
                                        "Customer"}
                                    </p>
                                    <p className="text-[11px] text-gray-500">
                                      {user.customerId ||
                                        "Customer ID not available"}
                                    </p>
                                  </div>
                                  <div className="shrink-0 text-right">
                                    <p className="text-xs font-medium text-gray-700">
                                      {formatPhoneNumber(user) || "No mobile"}
                                    </p>
                                    <p className="text-[10px] text-gray-400">
                                      {user.status === "1"
                                        ? "Active"
                                        : "Inactive"}
                                    </p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowCustomerModal(true)}
                        className="grid h-10 w-10 place-items-center rounded-lg bg-green-600 text-white hover:bg-green-700"
                        title="Create new customer"
                      >
                        <Plus size={18} />
                      </button>
                    </div>

                    {lookupLoading && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-gray-400">
                        <Loader2 size={11} className="animate-spin" />
                        Searching customer...
                      </p>
                    )}
                  </Field>

                  <Field label="Customer ID">
                    <input
                      className={readonlyClass}
                      readOnly
                      value={customer.customerId}
                      placeholder="Auto filled"
                    />
                  </Field>

                  <Field label="Customer Name" required>
                    <input
                      className={readonlyClass}
                      readOnly
                      value={customer.fullName}
                      placeholder="Auto filled"
                    />
                  </Field>

                  <Field label="Customer Address">
                    <div className="relative">
                      <MapPin
                        size={15}
                        className="absolute left-3 top-3 text-gray-400"
                      />

                      <textarea
                        rows={1}
                        className={`${readonlyClass} h-10 resize-none pl-9 pt-2`}
                        readOnly
                        value={customer.address}
                        placeholder="Auto filled"
                      />
                    </div>
                  </Field>
                </div>
              </div>

              {/* ORDER DETAILS */}

              <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
                {/* Header */}
                <div className="border-b border-gray-200 px-5 py-3">
                  <h2 className="text-sm font-bold text-gray-800">
                    Chit Order Details
                  </h2>
                </div>

                {/* Content */}
                <div className="grid grid-cols-1 gap-x-4 gap-y-4 p-5 md:grid-cols-2 xl:grid-cols-4">
                  {/* SALES PERSON */}
                  <Field label="Sales Person" required>
                    <SearchableSelect
                      options={salesPersonOptions}
                      value={selectedSalesPerson}
                      onChange={setSelectedSalesPerson}
                      placeholder="Choose sales person"
                      loading={salesPersonLoading}
                      loadingText="Loading sales persons..."
                      onOpen={() => {
                        if (!salesPersonsLoaded && !salesPersonLoading) {
                          fetchSalesperson();
                        }
                      }}
                    />
                  </Field>

                  {/* DATE */}
                  <Field label="Date" required>
                    <input
                      type="date"
                      className={`${readonlyClass} h-10 w-full`}
                      readOnly
                      value={date}
                    />
                  </Field>

                  {/* SCHEME */}
                  <Field label="Choose Scheme" required>
                    <SearchableSelect
                      options={schemeOptions}
                      value={selectedScheme?.id ?? ""}
                      disabled={isEditMode}
                      onChange={handleSchemeSelect}
                      placeholder="Choose scheme"
                      loading={schemesLoading}
                      loadingText="Loading schemes..."
                      onOpen={() => {
                        if (!schemesLoaded && !schemesLoading) {
                          loadSchemes();
                        }
                      }}
                    />
                  </Field>

                  {/* METAL */}
                  {String(selectedScheme?.metalType || "").toLowerCase() ===
                    "all" && (
                    <Field
                      label="Metal"
                      required
                      hint="Choose the metal used for this order"
                    >
                      <div className="flex h-10 w-full rounded-xl border border-gray-200 bg-gray-100 p-1">
                        {["gold", "silver"].map((metalOption) => (
                          <button
                            key={metalOption}
                            type="button"
                            onClick={() => {
                              setSelectedMetal(metalOption);
                              setSelectedPurity("");
                            }}
                            className={`flex-1 rounded-lg px-3 text-sm font-semibold capitalize transition ${
                              selectedMetal === metalOption
                                ? "bg-green-800 text-white shadow-sm"
                                : "text-gray-600 hover:bg-gray-200"
                            }`}
                          >
                            {metalOption}
                          </button>
                        ))}
                      </div>
                    </Field>
                  )}

                  {/* GOLD PURITY */}
                  {(selectedScheme?.metalType || "").toLowerCase() === "all" && (
                    <Field
                      label={`${selectedMetal === "gold" ? "Gold" : "Silver"} Purity`}
                      required
                      hint={`Choose ${selectedMetal} purity used for this order`}
                    >
                      <select
                        className={inputClass}
                        value={selectedPurity}
                        disabled={purityLoading}
                        onChange={(e) => {
                          setSelectedPurity(e.target.value)}
                        }
                      >
                        <option value="">
                          {purityLoading
                            ? `Loading ${selectedMetal} purities...`
                            : purityOptions.length
                              ? "Select purity"
                              : `No active ${selectedMetal} purity found`}
                        </option>

                        {purityOptions.map((option) => (
                          <option key={option.id} value={String(option.purityName || "").trim()}>
                            {formatPurityLabel(option)}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}

                  {/* DUE COUNT */}
                  <Field label="Due Count" required>
                    <input
                      className={`${readonlyClass} h-10 w-full`}
                      readOnly
                      value={dueCount || ""}
                      placeholder="Auto filled"
                    />
                  </Field>

                  {/* PLAN AMOUNT */}
                  <Field
                    label="Plan Amount"
                    required
                    hint={
                      planAmountFlexible
                        ? `Custom amount${
                            planAmountLimits.minAmount
                              ? ` • Min ₹${formatMoney(
                                  planAmountLimits.minAmount,
                                )}`
                              : ""
                          }${
                            planAmountLimits.maxAmount
                              ? ` • Max ₹${formatMoney(
                                  planAmountLimits.maxAmount,
                                )}`
                              : ""
                          }`
                        : schemeAmountOptions.length > 0
                          ? "Suggested amount"
                          : "Fixed amount"
                    }
                  >
                    <div className="flex h-10 w-full gap-2">
                      {/* Suggested Amount Dropdown */}
                      {!planAmountFlexible && schemeAmountOptions.length > 0 && (
                        <select
                          className={`h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm font-medium text-gray-800 shadow-sm outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-100 ${
                            planAmountFlexible ? "w-1/2" : "w-full"
                          }`}
                          value={planAmount || ""}
                          onChange={(e) => setPlanAmount(e.target.value)}
                        >
                          {schemeAmountOptions.map((amount) => (
                            <option key={amount} value={String(amount)}>
                              ₹{formatMoney(amount)}
                            </option>
                          ))}
                        </select>
                      )}

                      {/* Amount Input */}
                      <div
                        className={`relative ${
                          schemeAmountOptions.length > 0 ? "flex-1" : "w-full"
                        }`}
                      >
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-600">
                          ₹
                        </span>

                        <input
                          type="number"
                          min={
                            planAmountLimits.minAmount > 0
                              ? planAmountLimits.minAmount
                              : undefined
                          }
                          max={
                            planAmountLimits.maxAmount > 0
                              ? planAmountLimits.maxAmount
                              : undefined
                          }
                          step="0.01"
                          inputMode="decimal"
                          className={`h-10 w-full rounded-xl px-3 pl-8 text-sm font-medium outline-none transition ${
                            planAmountFlexible
                              ? "border border-gray-300 bg-white text-gray-900 shadow-sm focus:border-green-600 focus:ring-2 focus:ring-green-100"
                              : "border border-gray-200 bg-gray-100 text-gray-700 shadow-sm"
                          }`}
                          readOnly={!planAmountFlexible}
                          value={planAmount}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => {
                            if (!planAmountFlexible) return;

                            const nextValue = e.target.value;

                            if (nextValue === "") {
                              setPlanAmount("");
                              return;
                            }

                            setPlanAmount(nextValue);
                          }}
                          placeholder={
                            planAmountFlexible ? "Enter amount" : "Auto filled"
                          }
                        />
                      </div>
                    </div>
                  </Field>

                  {/* WEIGHT */}
                  <Field label="Weight">
                    <input
                      className={`${readonlyClass} h-10 w-full`}
                      readOnly
                      value={weight ? `${formatWeight(weight)} g` : ""}
                      placeholder="Auto calculated"
                    />
                  </Field>

                  {/* TODAY'S RATE */}
                  <Field label="Today's Rate">
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                        ₹
                      </span>

                      <input
                        className={`${readonlyClass} h-10 w-full pl-8`}
                        readOnly
                        value={todayRate ? formatMoney(todayRate) : ""}
                        placeholder="Today's rate"
                      />
                    </div>
                  </Field>

                  {/* RATE STATUS */}
                  <Field label="Rate Status">
                    <div className="h-10 w-full rounded-xl border border-gray-200 bg-gray-50 px-3">
                      <div className="flex h-full items-center justify-between">
                        <div className="flex min-w-0 items-center gap-2">
                          {goldRateLoading ? (
                            <Loader2
                              size={15}
                              className="shrink-0 animate-spin text-gray-500"
                            />
                          ) : todayRate ? (
                            <CheckCircle2
                              size={15}
                              className="shrink-0 text-green-600"
                            />
                          ) : (
                            <AlertTriangle
                              size={15}
                              className="shrink-0 text-red-500"
                            />
                          )}

                          <span
                            className={`truncate text-xs font-medium ${
                              goldRateLoading
                                ? "text-gray-500"
                                : todayRate
                                  ? "text-green-700"
                                  : "text-red-500"
                            }`}
                          >
                            {goldRateLoading
                              ? "Fetching rate..."
                              : todayRate
                                ? "Live Rate"
                                : "Rate unavailable"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {goldRateSyncedAt && (
                      <p className="mt-1 truncate text-[10px] text-gray-400">
                        Last synced: {goldRateSyncedAt}
                      </p>
                    )}
                  </Field>
                </div>
              </div>

              {(selectedScheme?.giftEnabled ||
                selectedScheme?.giftVoucherEnabled ||
                selectedScheme?.offerEnabled) && (
                <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
                  <div className="border-b border-gray-200 px-5 py-3">
                    <h2 className="text-sm font-bold text-gray-800">
                      Offer Section
                    </h2>
                  </div>

                  <div className="grid gap-4 p-5 lg:grid-cols-3">
                    {selectedScheme?.giftEnabled && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-bold uppercase tracking-wide text-amber-700">
                              Gift
                            </p>
                            <p className="text-sm text-amber-900">
                              {selectedScheme.giftMandatory
                                ? "Mandatory gift"
                                : "Optional gift"}
                            </p>
                          </div>

                          {!selectedScheme.giftMandatory && (
                            <button
                              type="button"
                              onClick={() => setGiftAccepted((prev) => !prev)}
                              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                giftAccepted
                                  ? "border-green-700 bg-green-700 text-white"
                                  : "border-gray-300 bg-white text-gray-600"
                              }`}
                            >
                              <span
                                className={`h-2.5 w-2.5 rounded-full ${
                                  giftAccepted ? "bg-white" : "bg-gray-300"
                                }`}
                              />
                              {giftAccepted ? "Yes" : "No"}
                            </button>
                          )}
                        </div>

                        {rewardData.gift ? (
                          <div className="flex items-center gap-3">
                            {rewardData.gift.Image && (
                              <img
                                src={rewardData.gift.Image}
                                alt={rewardData.gift.Name || "Gift"}
                                className="h-14 w-14 rounded-lg border border-amber-200 bg-white object-cover"
                              />
                            )}

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-gray-800">
                                {rewardData.gift.Name ||
                                  rewardData.gift.name ||
                                  "Gift"}
                              </p>
                              <div className="mt-1 space-y-0.5 text-[11px] text-gray-600">
                                {rewardData.gift.Price !== undefined &&
                                  rewardData.gift.Price !== null && (
                                    <p>
                                      Price:{" "}
                                      <span className="font-semibold text-gray-800">
                                        ₹{formatMoney(rewardData.gift.Price)}
                                      </span>
                                    </p>
                                  )}
                                {rewardData.gift.Weight !== undefined &&
                                  rewardData.gift.Weight !== null && (
                                    <p>
                                      Weight:{" "}
                                      <span className="font-semibold text-gray-800">
                                        {Number(rewardData.gift.Weight).toFixed(
                                          3,
                                        )}{" "}
                                        g
                                      </span>
                                    </p>
                                  )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-gray-500">
                            No gift details found for this scheme.
                          </p>
                        )}
                      </div>
                    )}

                    {selectedScheme?.giftVoucherEnabled && (
                      <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
                        <p className="mb-3 text-xs font-bold uppercase tracking-wide text-sky-700">
                          Gift Voucher
                        </p>

                        {rewardData.giftVoucher ? (
                          <div className="space-y-1.5">
                            <p className="text-sm font-semibold text-gray-800">
                              {rewardData.giftVoucher.couponCode ||
                                "Gift Voucher"}
                            </p>
                            <div className="space-y-0.5 text-[11px] text-gray-600">
                              {rewardData.giftVoucher.discountType !==
                                undefined &&
                                rewardData.giftVoucher.discountType !==
                                  null && (
                                  <p>
                                    Discount:{" "}
                                    <span className="font-semibold text-gray-800">
                                      {rewardData.giftVoucher.discountType ===
                                        "1" ||
                                      rewardData.giftVoucher.discountType === 1
                                        ? "Percentage"
                                        : "Fixed"}
                                    </span>
                                  </p>
                                )}
                              {rewardData.giftVoucher.priceValue !==
                                undefined &&
                                rewardData.giftVoucher.priceValue !== null && (
                                  <p>
                                    Value:{" "}
                                    <span className="font-semibold text-gray-800">
                                      ₹
                                      {formatMoney(
                                        rewardData.giftVoucher.priceValue,
                                      )}
                                    </span>
                                  </p>
                                )}
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-gray-500">
                            No gift voucher details found for this scheme.
                          </p>
                        )}
                      </div>
                    )}

                    {selectedScheme?.offerEnabled && (
                      <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
                        <p className="mb-3 text-xs font-bold uppercase tracking-wide text-violet-700">
                          Offer Product
                        </p>

                        {rewardData.offerProduct ? (
                          <div className="flex items-center gap-3">
                            {rewardData.offerProduct.Image && (
                              <img
                                src={rewardData.offerProduct.Image}
                                alt={rewardData.offerProduct.Name || "Offer"}
                                className="h-14 w-14 rounded-lg border border-violet-200 bg-white object-cover"
                              />
                            )}

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-gray-800">
                                {rewardData.offerProduct.Name ||
                                  rewardData.offerProduct.name ||
                                  "Offer Product"}
                              </p>
                              <div className="mt-1 space-y-0.5 text-[11px] text-gray-600">
                                {rewardData.offerProduct.Price !== undefined &&
                                  rewardData.offerProduct.Price !== null && (
                                    <p>
                                      Price:{" "}
                                      <span className="font-semibold text-gray-800">
                                        ₹
                                        {formatMoney(
                                          rewardData.offerProduct.Price,
                                        )}
                                      </span>
                                    </p>
                                  )}
                                {rewardData.offerProduct.Weight !== undefined &&
                                  rewardData.offerProduct.Weight !== null && (
                                    <p>
                                      Weight:{" "}
                                      <span className="font-semibold text-gray-800">
                                        {Number(
                                          rewardData.offerProduct.Weight,
                                        ).toFixed(3)}{" "}
                                        g
                                      </span>
                                    </p>
                                  )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-gray-500">
                            No offer product details found for this scheme.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* PAYMENT */}

              <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
                  <div>
                    <h2 className="text-sm font-bold text-gray-800">
                      Payment Transaction
                    </h2>

                    <p className="text-[11px] text-gray-400">
                      {allowedPaymentMode === "manual"
                        ? "Add one or more payment transactions"
                        : allowedPaymentMode === "automatic"
                          ? "Payment will be handled automatically"
                          : paymentMethod === "manual"
                            ? "Add one or more payment transactions"
                            : "Payment will be handled automatically"}
                    </p>
                  </div>

                  {allowedPaymentMode === "all" && (
                    <div className="flex items-center rounded-lg border border-gray-300 bg-gray-100 p-1">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("manual")}
                        className={`rounded-md px-4 py-2 text-xs font-semibold transition ${
                          paymentMethod === "manual"
                            ? "bg-green-800 text-white shadow-sm"
                            : "text-gray-600 hover:bg-white"
                        }`}
                      >
                        Manual
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod("automatic");
                          setPaymentTransactions([]);
                          setPaymentDraft(emptyTransaction(PAYMENT_MODES.CASH));
                        }}
                        className={`rounded-md px-4 py-2 text-xs font-semibold transition ${
                          paymentMethod === "automatic"
                            ? "bg-green-800 text-white shadow-sm"
                            : "text-gray-600 hover:bg-white"
                        }`}
                      >
                        Automatic
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-5 p-5">
                  {/* MANUAL */}

                  {paymentMethod === "manual" && (
                    <>
                      <Field label="Payment Mode" required>
                        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                          <PaymentModeButton
                            active={
                              paymentDraft.paymentMode === PAYMENT_MODES.CASH
                            }
                            icon={<Banknote size={17} />}
                            label="Cash"
                            onClick={() =>
                              changePaymentMode(PAYMENT_MODES.CASH)
                            }
                          />

                          <PaymentModeButton
                            active={
                              paymentDraft.paymentMode === PAYMENT_MODES.ONLINE
                            }
                            icon={<Wallet size={17} />}
                            label="Online Payment"
                            onClick={() =>
                              changePaymentMode(PAYMENT_MODES.ONLINE)
                            }
                          />

                          <PaymentModeButton
                            active={
                              paymentDraft.paymentMode === PAYMENT_MODES.CARD
                            }
                            icon={<CreditCard size={17} />}
                            label="Card"
                            onClick={() =>
                              changePaymentMode(PAYMENT_MODES.CARD)
                            }
                          />

                          <PaymentModeButton
                            active={
                              paymentDraft.paymentMode === PAYMENT_MODES.UPI
                            }
                            icon={<Wallet size={17} />}
                            label="UPI"
                            onClick={() => changePaymentMode(PAYMENT_MODES.UPI)}
                          />
                        </div>
                      </Field>

                      {/* CASH */}

                      {paymentDraft.paymentMode === PAYMENT_MODES.CASH && (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <Field label="Amount" required>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                                ₹
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                max={draftAvailableAmount || undefined}
                                className={`${inputClass} pl-8`}
                                value={paymentDraft.amount}
                                onChange={(e) =>
                                  updatePaymentDraft("amount", e.target.value)
                                }
                                placeholder="Amount"
                              />
                            </div>
                          </Field>

                          <Field label="Notes">
                            <input
                              className={inputClass}
                              value={paymentDraft.notes}
                              onChange={(e) =>
                                updatePaymentDraft("notes", e.target.value)
                              }
                              placeholder="Notes"
                            />
                          </Field>
                        </div>
                      )}

                      {/* ONLINE */}

                      {paymentDraft.paymentMode === PAYMENT_MODES.ONLINE && (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <Field label="Bank Account" required>
                            <select
                              className={inputClass}
                              value={paymentDraft.bankAccount}
                              disabled={posLoading}
                              onChange={(e) =>
                                handleBankAccountChange(e.target.value)
                              }
                            >
                              <option value="">
                                {posLoading
                                  ? "Loading..."
                                  : "Choose Bank Account"}
                              </option>

                              {posBanks.map((item) => (
                                <option
                                  key={item.id}
                                  value={item.posMachineName || ""}
                                >
                                  {item.posMachineName || ""}
                                </option>
                              ))}
                            </select>
                          </Field>

                          <Field label="Bank Name">
                            <input
                              className={readonlyClass}
                              readOnly
                              value={paymentDraft.bankName}
                              placeholder="Auto filled"
                            />
                          </Field>

                          <Field label="Amount" required>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                                ₹
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                max={draftAvailableAmount || undefined}
                                className={`${inputClass} pl-8`}
                                value={paymentDraft.amount}
                                onChange={(e) =>
                                  updatePaymentDraft("amount", e.target.value)
                                }
                                placeholder="Amount"
                              />
                            </div>
                          </Field>

                          <Field label="Transaction ID" required>
                            <input
                              className={inputClass}
                              value={paymentDraft.transactionId}
                              onChange={(e) =>
                                updatePaymentDraft(
                                  "transactionId",
                                  e.target.value,
                                )
                              }
                              placeholder="Transaction ID"
                            />
                          </Field>

                          <div className="md:col-span-2">
                            <Field label="Notes">
                              <input
                                className={inputClass}
                                value={paymentDraft.notes}
                                onChange={(e) =>
                                  updatePaymentDraft("notes", e.target.value)
                                }
                                placeholder="Notes"
                              />
                            </Field>
                          </div>
                        </div>
                      )}

                      {/* CARD */}

                      {paymentDraft.paymentMode === PAYMENT_MODES.CARD && (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <Field label="Amount" required>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                                ₹
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                max={draftAvailableAmount || undefined}
                                className={`${inputClass} pl-8`}
                                value={paymentDraft.amount}
                                onChange={(e) =>
                                  updatePaymentDraft("amount", e.target.value)
                                }
                                placeholder="Amount"
                              />
                            </div>
                          </Field>

                          <Field label="Transaction ID" required>
                            <input
                              className={inputClass}
                              value={paymentDraft.transactionId}
                              onChange={(e) =>
                                updatePaymentDraft(
                                  "transactionId",
                                  e.target.value,
                                )
                              }
                              placeholder="Transaction ID"
                            />
                          </Field>

                          <Field label="Bank Name" required>
                            <select
                              className={inputClass}
                              value={paymentDraft.bankName}
                              disabled={posLoading}
                              onChange={(e) =>
                                updatePaymentDraft("bankName", e.target.value)
                              }
                            >
                              <option value="">
                                {posLoading ? "Loading..." : "Choose Bank Name"}
                              </option>

                              {posBanks.map((item) => (
                                <option
                                  key={item.id}
                                  value={item.connectedBankAccount || ""}
                                >
                                  {item.connectedBankAccount || "Unknown Bank"}
                                </option>
                              ))}
                            </select>
                          </Field>
                        </div>
                      )}

                      {/* UPI */}

                      {paymentDraft.paymentMode === PAYMENT_MODES.UPI && (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <Field label="Amount" required>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                                ₹
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                max={draftAvailableAmount || undefined}
                                className={`${inputClass} pl-8`}
                                value={paymentDraft.amount}
                                onChange={(e) =>
                                  updatePaymentDraft("amount", e.target.value)
                                }
                                placeholder="Amount"
                              />
                            </div>
                          </Field>

                          <Field label="Transaction ID" required>
                            <input
                              className={inputClass}
                              value={paymentDraft.transactionId}
                              onChange={(e) =>
                                updatePaymentDraft(
                                  "transactionId",
                                  e.target.value,
                                )
                              }
                              placeholder="Transaction ID"
                            />
                          </Field>

                          <div className="md:col-span-2">
                            <Field label="Notes">
                              <input
                                className={inputClass}
                                value={paymentDraft.notes}
                                onChange={(e) =>
                                  updatePaymentDraft("notes", e.target.value)
                                }
                                placeholder="Notes"
                              />
                            </Field>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* AUTOMATIC */}

                  {paymentMethod === "automatic" && (
                    <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-5">
                      <div className="flex items-center gap-3">
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-green-100">
                          <CheckCircle2 size={18} className="text-green-700" />
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-green-900">
                            Automatic Payment Selected
                          </p>

                          <p className="mt-0.5 text-xs text-green-700">
                            Manual payment methods are hidden.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* REMAINING */}

                  <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-blue-800">
                        Remaining payment to add
                      </span>

                      <span className="font-bold text-blue-900">
                        ₹{formatMoney(draftAvailableAmount)}
                      </span>
                    </div>
                  </div>

                  {/* ADD */}

                  {paymentMethod === "manual" && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={addPaymentTransaction}
                        disabled={
                          !totalPayable ||
                          currentDraftAmount <= 0 ||
                          currentDraftAmount > draftAvailableAmount
                        }
                        className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Plus size={17} />
                        Add Payment Transaction
                      </button>
                    </div>
                  )}

                  {/* TRANSACTIONS */}

                  {paymentTransactions.length > 0 && (
                    <div className="overflow-hidden rounded-lg border border-gray-200">
                      <div className="border-b bg-gray-50 px-4 py-3">
                        <h3 className="text-sm font-bold text-gray-700">
                          Added Payment Transactions
                        </h3>
                      </div>

                      <div className="divide-y divide-gray-200">
                        {paymentTransactions.map((payment, index) => (
                          <div
                            key={payment.id}
                            className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-gray-500">
                                  #{index + 1}
                                </span>

                                <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold uppercase text-green-800">
                                  {payment.paymentMode}
                                </span>
                              </div>

                              <div className="mt-2 text-sm text-gray-700">
                                Amount:{" "}
                                <span className="font-bold">
                                  ₹{formatMoney(payment.amount)}
                                </span>
                              </div>

                              {payment.bankAccount && (
                                <div className="text-xs text-gray-500">
                                  Bank Account: {payment.bankAccount}
                                </div>
                              )}

                              {payment.bankName && (
                                <div className="text-xs text-gray-500">
                                  Bank: {payment.bankName}
                                </div>
                              )}

                              {payment.transactionId && (
                                <div className="text-xs text-gray-500">
                                  Transaction ID: {payment.transactionId}
                                </div>
                              )}

                              {payment.notes && (
                                <div className="text-xs text-gray-500">
                                  Notes: {payment.notes}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                removePaymentTransaction(payment.id)
                              }
                              className="flex items-center justify-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                            >
                              <Trash2 size={14} />
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* =================================================
                SUMMARY
            ================================================= */}

            <div className="xl:sticky xl:top-4 xl:h-fit">
              <div className="overflow-hidden rounded-lg border border-gray-300 bg-white shadow-md">
                <div className="bg-gray-50 px-5 py-3">
                  <h2 className="text-base font-bold text-gray-800">
                    Order Summary
                  </h2>
                </div>

                <div className="divide-y divide-gray-200">
                  <SummaryRow
                    label="Plan Name"
                    value={
                      selectedScheme?.planName || selectedScheme?.name || "—"
                    }
                  />

                  <SummaryRow
                    label="Duration"
                    value={dueCount ? `${dueCount} Months` : "—"}
                  />

                  <SummaryRow
                    label="Gold Weight"
                    value={weight ? `${formatWeight(weight)} g` : "—"}
                  />

                  <SummaryRow
                    label="Gold Rate"
                    value={todayRate ? `₹${formatMoney(todayRate)}` : "—"}
                  />

                  <SummaryRow
                    label="Plan Amount"
                    value={`₹${formatMoney(schemeAmount)}`}
                  />

                  {excessAmount > 0 && (
                    <div className="flex items-center gap-2 bg-red-50 px-5 py-3 text-sm text-red-700">
                      <AlertTriangle size={16} />
                      <span>Excess: ₹{formatMoney(excessAmount)}</span>
                    </div>
                  )}

                  <div className="bg-green-50 px-5 py-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-green-900">
                        Total Payable
                      </span>

                      <span className="text-lg font-extrabold text-green-900">
                        ₹{formatMoney(totalPayable)}
                      </span>
                    </div>
                  </div>

                  {paymentTransactions.length > 0 && (
                    <div className="px-5 py-4">
                      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-500">
                        Payment Breakdown
                      </p>

                      <div className="space-y-2">
                        {paymentTransactions.map((payment, index) => (
                          <div
                            key={payment.id}
                            className="flex items-center justify-between text-sm"
                          >
                            <span className="capitalize text-gray-600">
                              {index + 1}. {payment.paymentMode}
                            </span>

                            <span className="font-semibold text-gray-800">
                              ₹{formatMoney(payment.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-4">
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={
                      submitting ||
                      loadingOrder ||
                      !customer.id ||
                      !selectedScheme ||
                      !totalPayable ||
                      (paymentMethod === "manual" &&
                        (remainingAmount > 0 ||
                          paymentTransactions.length === 0))
                    }
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-green-800 text-sm font-bold text-white shadow transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={17} className="animate-spin" />
                        {isEditMode ? "Updating Order..." : "Creating Order..."}
                      </>
                    ) : isEditMode ? (
                      "Update Order"
                    ) : (
                      "Create Order"
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showCustomerModal && (
        <AddCustomerModal
          onClose={() => setShowCustomerModal(false)}
          onSuccess={handleCustomerCreated}
        />
      )}
    </>
  );
}

/* =========================================================
   SUMMARY ROW
========================================================= */

function SummaryRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3">
      <span className="text-xs font-semibold text-gray-600">{label}</span>
      <span className="text-right text-sm font-medium text-gray-800">
        {value}
      </span>
    </div>
  );
}
