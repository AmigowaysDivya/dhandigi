import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { getDeviceDiagnosticsInfo } from "../../../utils/deviceInfo";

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

const currentTime = () => {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}`;
};

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatWeight = (value) => Number(value || 0).toFixed(3);

const formatDate = (dateStr) => { return formatSystemDate(dateStr, "-"); };

const emptyCustomer = () => ({
  id: null,
  customerId: "",
  fullName: "",
  phoneNumber: "",
  address: "",
  verified: false,
});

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
  if (typeof address === "string") return address;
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

const getSchemeFrequencyBlock = (scheme) => {
  if (!scheme) {
    return null;
  }

  const rawFrequencyAmounts = scheme.frequencyAmounts || {};
  const configuredPlanFrequency = Array.isArray(scheme.planFrequency)
    ? scheme.planFrequency
    : scheme.planFrequency
      ? [String(scheme.planFrequency)]
      : ["monthly", "weekly", "daily", "onetime", "flexible"];

  for (const key of configuredPlanFrequency) {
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

const getAllowedPaymentMode = (scheme) => {
  const block = getSchemeFrequencyBlock(scheme);
  const value = String(block?.paymentMethod || "all").toLowerCase();

  if (["all", "automatic", "manual"].includes(value)) {
    return value;
  }

  return "all";
};

/* ---------------------------------------------------------
   FIELD & BUTTON COMPONENTS (Exact match to ChitNewOrder)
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

/* =========================================================
   MAIN CHIT DUE COMPONENT
========================================================= */

export default function ChitDue() {
  const navigate = useNavigate();

  /* -------------------------------------------------------
     CUSTOMER & CHIT ORDERS STATE
  ------------------------------------------------------- */
  const [mobile, setMobile] = useState("");
  const [customer, setCustomer] = useState(emptyCustomer());
  const [lookupLoading, setLookupLoading] = useState(false);
  const [customerSearchResults, setCustomerSearchResults] = useState([]);
  const [customerSearchLoading, setCustomerSearchLoading] = useState(false);

  const [chitOrders, setChitOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [ordersLoading, setOrdersLoading] = useState(false);

  /* -------------------------------------------------------
     SCHEDULE & DUE STATE
  ------------------------------------------------------- */
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleData, setScheduleData] = useState(null);
  const [selectedDue, setSelectedDue] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [rewardData, setRewardData] = useState({
    gift: null,
    giftVoucher: null,
    offerProduct: null,
  });

  /* -------------------------------------------------------
     POS / BANK ACCOUNTS
  ------------------------------------------------------- */
  const [posBanks, setPosBanks] = useState([]);
  const [posLoading, setPosLoading] = useState(false);

  /* -------------------------------------------------------
     PAYMENT TRANSACTION DRAFT STATE
  ------------------------------------------------------- */
  const [paymentDraft, setPaymentDraft] = useState(
    emptyTransaction(PAYMENT_MODES.CASH),
  );
  const [paymentMethod, setPaymentMethod] = useState("manual");
  const [paymentTransactions, setPaymentTransactions] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  /* =======================================================
     LOAD POS / BANK ACCOUNTS
  ======================================================= */
  const fetchPosBanks = async () => {
    setPosLoading(true);
    try {
      const response = await fetch(GetbaseUrl_Url("pos-management/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ page: 1, limit: 100 }),
      });
      const result = await response.json();
      if (result.success && Array.isArray(result.data)) {
        setPosBanks(result.data);
      }
    } catch (error) {
      console.error("Fetch POS banks error:", error);
    } finally {
      setPosLoading(false);
    }
  };

  const fetchEmployees = async () => {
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

      const employeeList = Array.isArray(result?.employees)
        ? result.employees
        : Array.isArray(result?.data)
          ? result.data
          : Array.isArray(result?.data?.employees)
            ? result.data.employees
            : Array.isArray(result)
              ? result
              : [];

      setEmployees(employeeList);
    } catch (error) {
      console.error("Employees list API error:", error);
      setEmployees([]);
    }
  };

  useEffect(() => {
    fetchPosBanks();
    fetchEmployees();
  }, []);

  const getEmployeeNameById = (employeeId) => {
    if (!employeeId && employeeId !== 0) {
      return "—";
    }

    const normalizedValue = String(employeeId).trim();
    if (!normalizedValue) {
      return "—";
    }

    const matchedEmployee = employees.find((employee) => {
      const candidateIds = [
        employee?.employeeId,
        employee?.employeeCode,
        employee?._id,
        employee?.id,
        employee?.employee_id,
      ];

      return candidateIds.some(
        (candidate) =>
          candidate !== undefined &&
          candidate !== null &&
          String(candidate).trim() === normalizedValue,
      );
    });

    return (
      matchedEmployee?.employeeName ||
      matchedEmployee?.name ||
      matchedEmployee?.fullName ||
      normalizedValue
    );
  };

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
      if (scheme.giftId || scheme.gift_id) {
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
              String(item.gift_id) ===
                String(scheme.giftId ?? scheme.gift_id) ||
              String(item._id) === String(scheme.giftId ?? scheme.gift_id),
          );

          rewardData.gift = matchedGift || {
            gift_id: scheme.giftId ?? scheme.gift_id,
            Name: scheme.giftName || null,
            Price: null,
            Image: null,
            _id: null,
          };
        } else {
          rewardData.gift = {
            gift_id: scheme.giftId ?? scheme.gift_id,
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
        gift_id: scheme.giftId ?? scheme.gift_id ?? null,
        Name: scheme.giftName || null,
        Price: null,
        Image: null,
        _id: null,
      };
    }

    try {
      if (scheme.giftVoucherId || scheme.gift_voucher_id) {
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
              (item) =>
                Number(item.id) ===
                Number(scheme.giftVoucherId ?? scheme.gift_voucher_id),
            );

            rewardData.giftVoucher = matchedVoucher || {
              id: Number(scheme.giftVoucherId ?? scheme.gift_voucher_id),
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
              id: Number(scheme.giftVoucherId ?? scheme.gift_voucher_id ?? 0),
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
        id: Number(scheme.giftVoucherId ?? scheme.gift_voucher_id ?? 0),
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
      if (scheme.offerProductId || scheme.offer_product_id) {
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
              String(item.pro_id) ===
                String(scheme.offerProductId ?? scheme.offer_product_id) ||
              String(item._id) ===
                String(scheme.offerProductId ?? scheme.offer_product_id),
          );

          rewardData.offerProduct = matchedOffer || {
            pro_id: scheme.offerProductId ?? scheme.offer_product_id,
            Name: scheme.offerProductName || null,
            Price: null,
            Image: null,
            Weight: null,
            _id: null,
          };
        } else {
          rewardData.offerProduct = {
            pro_id: scheme.offerProductId ?? scheme.offer_product_id,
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
        pro_id: scheme.offerProductId ?? scheme.offer_product_id ?? null,
        Name: scheme.offerProductName || null,
        Price: null,
        Image: null,
        Weight: null,
        _id: null,
      };
    }

    return rewardData;
  };

  useEffect(() => {
    const scheme = scheduleData?.order?.scheme;

    if (
      !scheme ||
      (!scheme.giftEnabled &&
        !scheme.giftVoucherEnabled &&
        !scheme.offerEnabled)
    ) {
      setRewardData({ gift: null, giftVoucher: null, offerProduct: null });
      return;
    }

    const loadRewardData = async () => {
      const nextRewardData = await resolveSchemeRewardData(scheme);
      setRewardData(nextRewardData);
    };

    loadRewardData();
  }, [scheduleData?.order?.scheme]);

  /* =======================================================
     CUSTOMER LOOKUP & ORDER FETCH
  ======================================================= */
  const lookupCustomer = async (phone = mobile) => {
    const normalizedPhone = String(phone || "").replace(/\D/g, "");

    if (!normalizedPhone) {
      return;
    }

    setLookupLoading(true);
    try {
      if (/^\d{10}$/.test(normalizedPhone)) {
        const response = await fetch(GetbaseUrl_Url("customer-lookup"), {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ phone: normalizedPhone }),
        });

        const result = await response.json();

        if (!response.ok || !result?.data?.id) {
          throw new Error(result?.message || "Customer not found");
        }

        const c = result.data;
        setCustomer({
          id: c.id ?? null,
          customerId: c.customerId ?? "",
          fullName: c.fullName ?? "",
          phoneNumber: c.phoneNumber ?? "",
          address: getAddressText(c.address),
          verified: true,
        });

        setCustomerSearchResults([]);
        toast.success(`Customer: ${c.fullName || c.customerId}`);
        fetchCustomerOrders(c.id);
        return;
      }

      await searchCustomers(normalizedPhone);
    } catch (error) {
      setCustomer(emptyCustomer());
      setChitOrders([]);
      setSelectedOrderId("");
      setScheduleData(null);
      setSelectedDue(null);
      toast.error(error?.message || "Customer not found");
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
          headers: getHeaders(),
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

    if (selectedUser.id) {
      fetchCustomerOrders(selectedUser.id);
    }
  };

  const fetchCustomerOrders = async (userId) => {
    setOrdersLoading(true);
    try {
      const response = await fetch(GetbaseUrl_Url("chit-due/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ userId }),
      });
      const result = await response.json();

      const list = Array.isArray(result?.data) ? result.data : [];
      setChitOrders(list);

      if (list.length > 0) {
        const firstOrder = list[0];
        setSelectedOrderId(String(firstOrder.id));
        loadSchedule(firstOrder.id);
      } else {
        toast.info("No chit orders found for this customer");
        setSelectedOrderId("");
        setScheduleData(null);
        setSelectedDue(null);
      }
    } catch (error) {
      console.error("Fetch orders error:", error);
      toast.error("Failed to load customer chit orders");
    } finally {
      setOrdersLoading(false);
    }
  };

  /* =======================================================
     LOAD DUE SCHEDULE
  ======================================================= */
  const loadSchedule = async (orderId) => {
    if (!orderId) return;

    setScheduleLoading(true);
    try {
      const response = await fetch(GetbaseUrl_Url(`chit-due/view/${orderId}`), {
        method: "POST",
        headers: getHeaders(),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to load due schedule");
      }

      setScheduleData(result.data);

      // Auto-select the first pending/overdue due
      const dues = result.data?.dues || [];
      const nextUnpaidDue =
        dues.find(
          (d) =>
            Number(d.balance_amount || 0) > 0 &&
            String(d.status || "").toUpperCase() !== "PAID",
        ) || null;

      if (nextUnpaidDue) {
        handleSelectDue(nextUnpaidDue);
      } else {
        setSelectedDue(null);
        setPaymentTransactions([]);
        setPaymentDraft(emptyTransaction(PAYMENT_MODES.CASH));
      }
    } catch (error) {
      console.error("Load schedule error:", error);
      toast.error(error.message || "Failed to load due schedule");
      setScheduleData(null);
      setSelectedDue(null);
    } finally {
      setScheduleLoading(false);
    }
  };

  // Auto trigger lookup when 10 digits entered or when a partial query is typed.
  useEffect(() => {
    const trimmed = String(mobile || "").trim();

    if (!trimmed) {
      setCustomerSearchResults([]);
      return;
    }

    const timer = setTimeout(() => {
      if (/^\d{10}$/.test(trimmed)) {
        lookupCustomer(trimmed);
        return;
      }

      searchCustomers(trimmed);
    }, 300);

    return () => clearTimeout(timer);
  }, [mobile]);

  useEffect(() => {
    const scheme = scheduleData?.order?.scheme;
    if (!scheme) {
      return;
    }

    const nextMode = getAllowedPaymentMode(scheme);
    if (nextMode === "manual" || nextMode === "automatic") {
      setPaymentMethod(nextMode);
    }
  }, [scheduleData?.order?.scheme]);

  /* =======================================================
     SELECT DUE INSTALLMENT
  ======================================================= */
  const handleSelectDue = (due) => {
    const hasOutstandingBalance = due && Number(due.balance_amount || 0) > 0;
    const isPaidDue = due && String(due.status || "").toUpperCase() === "PAID";

    if (!due || isPaidDue || !hasOutstandingBalance) {
      setSelectedDue(null);
      setPaymentTransactions([]);
      setPaymentDraft(emptyTransaction(PAYMENT_MODES.CASH));
      return;
    }

    setSelectedDue(due);
    setPaymentTransactions([]);
    setPaymentDraft({
      ...emptyTransaction(PAYMENT_MODES.CASH),
      amount: String(due.balance_amount),
    });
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
     PAYMENT CALCULATIONS
  ======================================================= */
  const allowedPaymentMode = useMemo(
    () => getAllowedPaymentMode(scheduleData?.order?.scheme),
    [scheduleData?.order?.scheme],
  );

  const targetDueBalance = useMemo(
    () => Number(selectedDue?.balance_amount || 0),
    [selectedDue],
  );

  const totalPaidInDraft = useMemo(
    () =>
      paymentTransactions.reduce(
        (total, p) => total + Number(p.amount || 0),
        0,
      ),
    [paymentTransactions],
  );

  const remainingDueAmount = useMemo(
    () => Math.max(targetDueBalance - totalPaidInDraft, 0),
    [targetDueBalance, totalPaidInDraft],
  );

  const currentDraftAmount = Number(paymentDraft.amount || 0);

  /* =======================================================
     PAYMENT VALIDATION & DRAFT MANAGEMENT
  ======================================================= */
  const updatePaymentDraft = (field, value) => {
    setPaymentDraft((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const changePaymentMode = (mode) => {
    setPaymentDraft({
      ...emptyTransaction(mode),
      amount: remainingDueAmount > 0 ? String(remainingDueAmount) : "",
    });
  };

  const validatePayment = () => {
    const amount = Number(paymentDraft.amount || 0);

    if (!selectedDue) {
      toast.error("Please select a due installment to pay");
      return false;
    }

    if (!paymentDraft.paymentMode) {
      toast.error("Please select payment mode");
      return false;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Please enter a valid payment amount");
      return false;
    }

    if (amount > remainingDueAmount) {
      toast.error(
        `Maximum payment allowed for this due is ₹${formatMoney(
          remainingDueAmount,
        )}`,
      );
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
    if (!validatePayment()) return;

    const transaction = {
      id: `${Date.now()}-${Math.random()}`,
      paymentMode: paymentDraft.paymentMode,
      amount: Number(paymentDraft.amount),
      bankAccount: paymentDraft.bankAccount || "",
      bankName: paymentDraft.bankName || "",
      transactionId: paymentDraft.transactionId || "",
      notes: paymentDraft.notes || "",
    };

    const nextRemaining = remainingDueAmount - transaction.amount;
    setPaymentTransactions((prev) => [...prev, transaction]);
    setPaymentDraft({
      ...emptyTransaction(PAYMENT_MODES.CASH),
      amount: nextRemaining > 0 ? String(nextRemaining) : "",
    });

    toast.success("Payment mode entry added");
  };

  const removePaymentTransaction = (transactionId) => {
    setPaymentTransactions((prev) =>
      prev.filter((transaction) => transaction.id !== transactionId),
    );
  };

  /* =======================================================
     SUBMIT DUE PAYMENT
  ======================================================= */
  const handleSubmit = async () => {
    if (!customer?.id) {
      toast.error("Please select a valid customer");
      return;
    }

    if (!selectedOrderId) {
      toast.error("Please select a chit order");
      return;
    }

    if (!selectedDue) {
      toast.error("Please select a due installment to pay");
      return;
    }

    if (selectedDue.balance_amount <= 0) {
      toast.error("This due installment is already fully paid");
      return;
    }

    if (paymentMethod === "manual" && currentDraftAmount > 0) {
      toast.error('Please click "Add Payment Transaction" first');
      return;
    }

    if (paymentMethod === "manual" && paymentTransactions.length === 0) {
      toast.error("Please add at least one payment transaction");
      return;
    }

    if (paymentMethod === "manual" && remainingDueAmount > 0) {
      toast.error(
        `₹${formatMoney(
          remainingDueAmount,
        )} is still pending for this installment`,
      );
      return;
    }

    const payments =
      paymentMethod === "manual"
        ? paymentTransactions.map((tx) => ({
            payment_mode: tx.paymentMode,
            amount: Number(tx.amount),
            ...(tx.bankAccount ? { bank_account: tx.bankAccount } : {}),
            ...(tx.bankName ? { bank_name: tx.bankName } : {}),
            ...(tx.transactionId ? { transaction_id: tx.transactionId } : {}),
            ...(tx.notes ? { notes: tx.notes } : {}),
          }))
        : [];

    const payload = {
      chitOrderId: Number(selectedOrderId),
      due_date: selectedDue.due_date,
      paymentMethod:
        paymentMethod === "manual"
          ? PAYMENT_METHODS.MANUAL
          : PAYMENT_METHODS.AUTOMATIC,
      payments,
      device_diagnostics_info: getDeviceDiagnosticsInfo(),
      userId: customer.id,
    };

    setSubmitting(true);
    try {
      const response = await fetch(GetbaseUrl_Url("chit-due/payment"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result?.message || "Failed to collect due payment");
      }

      toast.success(result.message || "Due payment collected successfully");

      // Reload fresh schedule data
      await loadSchedule(selectedOrderId);
    } catch (error) {
      console.error("Payment submission error:", error);
      toast.error(error?.message || "Failed to collect due payment");
    } finally {
      setSubmitting(false);
    }
  };

  console.log("Chit Amount: ", scheduleData);

  const getStatusBadge = (status) => {
    switch (status) {
      case "PAID":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-1 text-xs font-bold text-green-800">
            <CheckCircle2 size={13} /> Paid
          </span>
        );
      case "PARTIAL":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-800">
            <CircleDollarSign size={13} /> Partial
          </span>
        );
      case "OVERDUE":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-800">
            <AlertTriangle size={13} /> Overdue
          </span>
        );
      case "PENDING":
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-yellow-100 px-2.5 py-1 text-xs font-bold text-yellow-800">
            <Clock size={13} /> Pending
          </span>
        );
    }
  };

  return (
    <div className="chit-dark-surface min-h-screen bg-gray-50 p-3 pb-10 md:p-5">
      <div className="mx-auto max-w-[1600px]">
        {/* =================================================
            HEADER
        ================================================= */}
        <div className="mb-4 flex items-center justify-between rounded-t-lg bg-green-900 px-4 py-3 text-white shadow">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-white" />
            <h1 className="text-sm font-bold tracking-wide">
              CHIT DUE COLLECTION
            </h1>
          </div>
          <button
            type="button"
            onClick={() => navigate("/chit-list")}
            className="rounded bg-green-800 px-3 py-1 text-xs font-semibold text-white hover:bg-green-700"
          >
            Chit Order List
          </button>
        </div>

        {scheduleLoading && (
          <div className="mb-4 flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <Loader2 size={16} className="animate-spin" />
            Loading chit due schedule...
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
          {/* =================================================
              LEFT COLUMN
          ================================================= */}
          <div className="space-y-5">
            {/* 1. CUSTOMER DETAILS CARD */}
            <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-200 px-5 py-3">
                <h2 className="text-sm font-bold text-gray-800">
                  Customer Details
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
                <Field label="Search Customer" required>
                  <div className="relative flex-1">
                    <input
                      className={`${inputClass} pl-9`}
                      value={mobile}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMobile(val);
                        if (customer.id) setCustomer(emptyCustomer());
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (String(mobile).trim()) {
                            lookupCustomer(mobile);
                          }
                        }
                      }}
                      placeholder="Search by passbook, mobile, or name"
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
                                  {user.fullName || user.userName || "Customer"}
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
                                  {user.status === "1" ? "Active" : "Inactive"}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                  {lookupLoading && (
                    <p className="flex items-center gap-1 text-[11px] text-gray-400">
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

            {/* 2. CHIT ORDER DETAILS CARD */}
            <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-200 px-5 py-3">
                <h2 className="text-sm font-bold text-gray-800">
                  Chit Order Details
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
                {/* PASSBOOK / ORDER SELECT */}
                <Field label="Choose Passbook / Order" required>
                  <select
                    className={inputClass}
                    value={selectedOrderId}
                    disabled={ordersLoading || chitOrders.length === 0}
                    onChange={(e) => {
                      setSelectedOrderId(e.target.value);
                      loadSchedule(e.target.value);
                    }}
                  >
                    <option value="">
                      {ordersLoading
                        ? "Loading orders..."
                        : chitOrders.length === 0
                          ? "No orders found"
                          : "Select Passbook"}
                    </option>
                    {chitOrders.map((order) => (
                      <option key={order.id} value={order.id}>
                        {order.passbook_number || `Order #${order.id}`} (
                        {order.scheme?.plan_name || "Chit"})
                      </option>
                    ))}
                  </select>
                </Field>

                {/* SALES PERSON */}
                <Field label="Sales Person">
                  <input
                    className={readonlyClass}
                    readOnly
                    value={getEmployeeNameById(
                      scheduleData?.order?.sales_person,
                    )}
                    placeholder="Sales person"
                  />
                </Field>

                {/* DATE */}
                <Field label="Joining Date">
                  <input
                    type="date"
                    className={readonlyClass}
                    readOnly
                    value={
                      scheduleData?.order?.date
                        ? String(scheduleData.order.date).slice(0, 10)
                        : ""
                    }
                  />
                </Field>

                {/* SCHEME */}
                <Field label="Scheme Plan">
                  <input
                    className={readonlyClass}
                    readOnly
                    value={scheduleData?.order?.scheme?.plan_name || "—"}
                    placeholder="Plan name"
                  />
                </Field>

                {/* DUE COUNT */}
                <Field label="Total Dues">
                  <input
                    className={readonlyClass}
                    readOnly
                    value={
                      scheduleData?.summary?.total_due_count
                        ? `${scheduleData.summary.total_due_count} Dues`
                        : "—"
                    }
                    placeholder="Auto filled"
                  />
                </Field>

                {/* WEIGHT */}
                <Field label="Gold Weight">
                  <input
                    className={readonlyClass}
                    readOnly
                    value={
                      scheduleData?.order?.weight
                        ? `${formatWeight(scheduleData.order.weight)} g`
                        : "—"
                    }
                    placeholder="Auto calculated"
                  />
                </Field>

                {/* GOLD RATE */}
                <Field label="Gold Rate">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                      ₹
                    </span>
                    <input
                      className={`${readonlyClass} pl-8`}
                      readOnly
                      value={
                        scheduleData?.order?.today_rate
                          ? formatMoney(scheduleData.order.today_rate)
                          : "—"
                      }
                      placeholder="Gold rate"
                    />
                  </div>
                </Field>

                {/* LIFETIME PAID STATUS */}
                <Field label="Chit Balance">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                      ₹
                    </span>
                    <input
                      className={`${readonlyClass} pl-8 font-bold text-red-600`}
                      readOnly
                      value={formatMoney(scheduleData?.order?.total_payable)}
                      placeholder="Outstanding"
                    />
                  </div>
                </Field>
              </div>
            </div>

            {(scheduleData?.order?.scheme?.giftEnabled ||
              scheduleData?.order?.scheme?.giftVoucherEnabled ||
              scheduleData?.order?.scheme?.offerEnabled) && (
              <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
                <div className="border-b border-gray-200 px-5 py-3">
                  <h2 className="text-sm font-bold text-gray-800">
                    Offer Section
                  </h2>
                </div>

                <div className="grid gap-4 p-5 lg:grid-cols-3">
                  {scheduleData?.order?.scheme?.giftEnabled && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wide text-amber-700">
                            Gift
                          </p>
                          <p className="text-sm text-amber-900">
                            {scheduleData?.order?.scheme?.giftMandatory
                              ? "Mandatory gift"
                              : "Optional gift"}
                          </p>
                        </div>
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

                  {scheduleData?.order?.scheme?.giftVoucherEnabled && (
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
                              rewardData.giftVoucher.discountType !== null && (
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
                            {rewardData.giftVoucher.priceValue !== undefined &&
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

                  {scheduleData?.order?.scheme?.offerEnabled && (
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

            {/* 3. DUE INSTALLMENTS SCHEDULE TABLE CARD */}
            {scheduleData?.dues?.length > 0 && (
              <div className="rounded-lg border border-gray-200 bg-white shadow-sm overflow-hidden">
                <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
                  <div>
                    <h2 className="text-sm font-bold text-gray-800">
                      Pending & Scheduled Dues
                    </h2>
                    <p className="text-[11px] text-gray-400">
                      Click "Collect Due" on any installment to select it for
                      payment
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-green-50 px-2.5 py-1 text-xs font-bold text-green-800">
                      Paid: {scheduleData.summary.paid_due_count}
                    </span>
                    <span className="rounded bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800">
                      Overdue: {scheduleData.summary.overdue_due_count}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-600 border-b">
                      <tr>
                        <th className="px-5 py-3">#</th>
                        <th className="px-5 py-3">Due Date</th>
                        <th className="px-5 py-3 text-right">Due Amount</th>
                        <th className="px-5 py-3 text-right">Paid</th>
                        <th className="px-5 py-3 text-right">Balance</th>
                        <th className="px-5 py-3 text-center">Status</th>
                        <th className="px-5 py-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                      {scheduleData.dues.map((due) => {
                        const isSelected =
                          selectedDue?.due_number === due.due_number;

                        const hasOutstandingBalance =
                          Number(due.balance_amount || 0) > 0;

                        const isCompleted =
                          !hasOutstandingBalance ||
                          String(due.status || "").toUpperCase() === "PAID";

                        const canCollect =
                          due.can_collect === true && !isCompleted;

                        return (
                          <tr
                            key={due.due_number}
                            className={`transition ${
                              isSelected
                                ? "bg-green-50/80 dark:bg-green-900/20 font-medium"
                                : "hover:bg-gray-50 dark:hover:bg-gray-800/60"
                            }`}
                          >
                            <td className="px-5 py-3 text-xs font-bold text-gray-500 dark:text-gray-400">
                              #{due.due_number}
                            </td>

                            <td className="px-5 py-3 text-sm text-gray-900 dark:text-gray-100">
                              {formatDate(due.due_date)}
                            </td>

                            <td className="px-5 py-3 text-right font-semibold text-gray-800 dark:text-gray-200">
                              ₹{formatMoney(due.due_amount)}
                            </td>

                            <td className="px-5 py-3 text-right font-semibold text-green-700 dark:text-green-400">
                              ₹{formatMoney(due.paid_amount)}
                            </td>

                            <td className="px-5 py-3 text-right font-bold text-red-600 dark:text-red-400">
                              ₹{formatMoney(due.balance_amount)}
                            </td>

                            <td className="px-5 py-3 text-center">
                              {getStatusBadge(due.status)}
                            </td>

                            <td className="px-5 py-3 text-center">
                              {isCompleted ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700 dark:text-green-400">
                                  <CheckCircle2 size={13} />
                                  Completed
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canCollect}
                                  onClick={() =>
                                    canCollect && handleSelectDue(due)
                                  }
                                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                                    isSelected
                                      ? "bg-green-800 text-white dark:bg-green-700"
                                      : canCollect
                                        ? "border border-green-800 text-green-800 hover:bg-green-800 hover:text-white dark:border-green-500 dark:text-green-400 dark:hover:bg-green-600 dark:hover:text-white"
                                        : "cursor-not-allowed border border-gray-200 bg-gray-100 text-gray-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-500"
                                  }`}
                                >
                                  {isSelected
                                    ? "Selected"
                                    : canCollect
                                      ? "Collect Due"
                                      : "Not Available"}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 4. PAYMENT TRANSACTION CARD */}
            <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
                <div>
                  <h2 className="text-sm font-bold text-gray-800">
                    Payment Transaction{" "}
                    {selectedDue
                      ? `(Due #${selectedDue.due_number} - ${formatDate(
                          selectedDue.due_date,
                        )})`
                      : ""}
                  </h2>
                  <p className="text-[11px] text-gray-400">
                    {allowedPaymentMode === "manual"
                      ? "Add one or more payment mode transactions"
                      : allowedPaymentMode === "automatic"
                        ? "Payment will be handled automatically"
                        : paymentMethod === "manual"
                          ? "Add one or more payment mode transactions"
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
                          onClick={() => changePaymentMode(PAYMENT_MODES.CASH)}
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
                          onClick={() => changePaymentMode(PAYMENT_MODES.CARD)}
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
                              max={remainingDueAmount || undefined}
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
                              max={remainingDueAmount || undefined}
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
                              max={remainingDueAmount || undefined}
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
                              max={remainingDueAmount || undefined}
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

                {paymentMethod === "automatic" && (
                  <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-5">
                    <div className="flex items-center gap-3">
                      <div className="grid h-9 w-9 place-items-center rounded-full bg-green-100">
                        <CheckCircle2 size={18} className="text-green-700" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-green-100">
                          Automatic Payment Selected
                        </p>
                        <p className="mt-0.5 text-xs text-green-700">
                          Manual payment inputs are hidden.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-blue-100">
                      Remaining due to add for Due #
                      {selectedDue?.due_number || 1}
                    </span>
                    <span className="font-bold text-blue-100">
                      ₹{formatMoney(remainingDueAmount)}
                    </span>
                  </div>
                </div>

                {paymentMethod === "manual" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={addPaymentTransaction}
                      disabled={
                        !targetDueBalance ||
                        currentDraftAmount <= 0 ||
                        currentDraftAmount > remainingDueAmount
                      }
                      className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus size={17} />
                      Add Payment Transaction
                    </button>
                  </div>
                )}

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
                            onClick={() => removePaymentTransaction(payment.id)}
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
              RIGHT COLUMN: ORDER & DUE SUMMARY (Sticky)
          ================================================= */}
          <div className="xl:sticky xl:top-4 xl:h-fit">
            <div className="overflow-hidden rounded-lg border border-gray-300 bg-white shadow-md">
              <div className="bg-gray-50 px-5 py-3">
                <h2 className="text-base font-bold text-gray-800">
                  Due Order Summary
                </h2>
              </div>

              <div className="divide-y divide-gray-200">
                <SummaryRow label="Customer" value={customer.fullName || "—"} />

                <SummaryRow
                  label="Customer ID"
                  value={customer.customerId || "—"}
                />

                <SummaryRow
                  label="Passbook No"
                  value={scheduleData?.order?.passbook_number || "—"}
                />

                <SummaryRow
                  label="Plan Name"
                  value={scheduleData?.order?.scheme?.plan_name || "—"}
                />

                <SummaryRow
                  label="Total Payable"
                  value={`₹${formatMoney(
                    scheduleData?.summary?.total_payable,
                  )}`}
                />

                <SummaryRow
                  label="Lifetime Paid"
                  value={`₹${formatMoney(scheduleData?.summary?.total_paid)}`}
                />

                {/* TARGET DUE SUMMARY BOX */}
                <div className="bg-yellow-50/70 px-5 py-3 dark:bg-yellow-900/20">
                  <div className="flex items-center justify-between text-xs text-yellow-900 dark:text-yellow-200">
                    <span className="font-semibold">Selected Due:</span>
                    <span className="font-bold">
                      {selectedDue ? `Due #${selectedDue.due_number}` : "None"}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between text-xs text-yellow-800 dark:text-yellow-300">
                    <span>Due Date:</span>
                    <span>{formatDate(selectedDue?.due_date)}</span>
                  </div>

                  <div className="mt-1 flex items-center justify-between text-xs text-yellow-800 dark:text-yellow-300">
                    <span>Installment Balance:</span>
                    <span className="font-bold text-red-600 dark:text-red-400">
                      ₹{formatMoney(targetDueBalance)}
                    </span>
                  </div>
                </div>

                <SummaryRow
                  label="Remaining to Add"
                  value={`₹${formatMoney(remainingDueAmount)}`}
                />

                {/* TOTAL DUE PAYABLE HIGHLIGHT */}
                <div className="bg-green-50 px-5 py-4 dark:bg-green-900/20">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-green-900 dark:text-green-200">
                      Collecting for Due
                    </span>

                    <span className="text-lg font-extrabold text-green-900 dark:text-green-300">
                      ₹{formatMoney(totalPaidInDraft || targetDueBalance)}
                    </span>
                  </div>
                </div>

                {/* PAYMENT BREAKDOWN */}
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

              {/* ACTION BUTTON */}
              <div className="p-4">
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={
                    submitting ||
                    scheduleLoading ||
                    !customer.id ||
                    !selectedOrderId ||
                    !selectedDue ||
                    targetDueBalance <= 0 ||
                    (paymentMethod === "manual" &&
                      (remainingDueAmount > 0 ||
                        paymentTransactions.length === 0))
                  }
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-green-800 text-sm font-bold text-white shadow transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      Collecting Payment...
                    </>
                  ) : (
                    "Collect Due Payment"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
