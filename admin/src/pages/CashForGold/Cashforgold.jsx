import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Banknote,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Wallet,
  ImageIcon,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";

/* =========================================================
   CONSTANTS
========================================================= */

const METAL_TYPES = [
  { value: "gold", label: "Gold" },
  { value: "silver", label: "Silver" },
];

const PAWN_SETTINGS_TYPE = {
  gold: "physical_gold",
  silver: "physical_silver",
};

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

const SUB_ITEM_TYPES = {
  STONE: "stone",
  BEAD: "bead",
  PEARL: "pearl",
};

const inputClass =
  "h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none transition focus:border-purple-700 focus:ring-1 focus:ring-purple-700";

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

const oneYearFromToday = () => {
  const date = new Date();

  date.setFullYear(date.getFullYear() + 1);

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(date.getDate()).padStart(2, "0")}`;
};

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatWeight = (value) => Number(value || 0).toFixed(3);

const createId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const emptyCustomer = () => ({
  id: null,
  customerId: "",
  customerName: "",
  phoneNumber: "",
  verified: false,
});

const emptySubItem = (type = SUB_ITEM_TYPES.STONE) => ({
  id: createId(),
  type,
  wst: "",
  oc: "",
  huid: "",
  expiryDate: "",
  lotDate: todayDate(),
  productImage: null,
});

const emptyItem = () => ({
  id: createId(),

  metalName: "",

  // category: "gold",

  quantity: 1,

  weight: "",

  purity: "",

  purityId: "",

  purityValue: 0,

  images: [],

  wastage: "",

  deduction: "",

  notes: "",

  expanded: false,

  subItems: [],
});

const emptyTransaction = (mode = PAYMENT_MODES.CASH) => ({
  id: createId(),
  paymentMode: mode,
  amount: "",
  bankAccount: "",
  bankName: "",
  transactionId: "",
  notes: "",
});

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

export default function CashForGold() {
  const navigate = useNavigate();

  /* =======================================================
     CUSTOMER
  ======================================================= */

  const [customerQuery, setCustomerQuery] = useState("");

  const [customer, setCustomer] = useState(emptyCustomer());

  const [customerSearchResults, setCustomerSearchResults] = useState([]);

  const [customerSearchLoading, setCustomerSearchLoading] = useState(false);

  const [manualCustomerEntry, setManualCustomerEntry] = useState(false);

  /* =======================================================
     LOAN HEADER
  ======================================================= */

  const [metalType, setMetalType] = useState("gold");

  const [startDate, setStartDate] = useState(todayDate());

  const [maturityDate, setMaturityDate] = useState(oneYearFromToday());

  const [interestRate, setInterestRate] = useState("");

  const [notes, setNotes] = useState("");

  /* =======================================================
     PAWN SETTINGS
  ======================================================= */

  const [settings, setSettings] = useState(null);

  const [settingsLoading, setSettingsLoading] = useState(false);

  /* =======================================================
     PURITY
  ======================================================= */

  const [purities, setPurities] = useState([]);

  const [purityLoading, setPurityLoading] = useState(false);

  /* =======================================================
     FETCH PAWN SETTINGS
  ======================================================= */

  const fetchSettingsForType = async (metal) => {
    setSettingsLoading(true);

    try {
      const settingsType = PAWN_SETTINGS_TYPE[metal];

      const response = await fetch(GetbaseUrl_Url("pawn-broking-settings"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          type: settingsType,
        }),
      });

      const result = await response.json();

      console.log("PAWN SETTINGS RESPONSE:", result);

      if (
        !result.success ||
        !Array.isArray(result.data) ||
        !result.data.length
      ) {
        setSettings(null);
        setInterestRate("");

        toast.error(
          result.message ||
            `No pawn broking settings found for ${settingsType}`,
        );

        return;
      }

      const latest = result.data[0];

      const ratePerGm = Number(latest.ratePerGm || 0);

      const interest =
        Array.isArray(latest.interestRate) && latest.interestRate.length > 0
          ? Number(latest.interestRate[0].interestRatePercent || 0)
          : 0;

      setSettings({
        ...latest,
        ratePerGm,
        interestRateValue: interest,
      });

      setInterestRate(Number.isFinite(interest) ? String(interest) : "");

      console.log("INTEREST RATE PERCENT:", interest);
      console.log("SETTINGS TYPE:", settingsType);
      console.log("RATE PER GM:", ratePerGm);
      console.log("INTEREST RATE:", interest);
    } catch (error) {
      console.error("Fetch pawn broking settings error:", error);

      setSettings(null);
      setInterestRate("");

      toast.error("Failed to load pawn broking settings");
    } finally {
      setSettingsLoading(false);
    }
  };

  useEffect(() => {
    if (metalType) {
      fetchSettingsForType(metalType);
    }
  }, [metalType]);

  const ratePerGm = Number(settings?.ratePerGm || 0);

  /* =======================================================
     FETCH PURITY LIST
  ======================================================= */

  const fetchPurities = async (type) => {
    if (!type) {
      setPurities([]);
      return;
    }

    try {
      setPurityLoading(true);

      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("purity-list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {}),
        },
        body: JSON.stringify({
          metalType: type,
          status: "active",
        }),
      });

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.message || "Failed to fetch purity");
      }

      setPurities(Array.isArray(json.data) ? json.data : []);
    } catch (error) {
      console.error("Purity fetch error:", error);

      setPurities([]);

      toast.error(error.message || "Failed to load purity");
    } finally {
      setPurityLoading(false);
    }
  };

  useEffect(() => {
    fetchPurities(metalType);
  }, [metalType]);

  /* =======================================================
     ITEMS
  ======================================================= */

  const [items, setItems] = useState([]);

  /*
   * Number of rows selected by user.
   */
  const [rowCount, setRowCount] = useState("");

  /* =======================================================
     CREATE / RESIZE ITEM ROWS
  ======================================================= */

  const createItemRows = (value) => {
    const count = Number(value);

    setRowCount(value);

    if (!count || count < 1) {
      setItems([]);
      return;
    }

    setItems((previousItems) => {
      /*
       * If increasing rows, preserve existing entered data.
       */
      if (count > previousItems.length) {
        const additionalRows = Array.from(
          {
            length: count - previousItems.length,
          },
          () => emptyItem(),
        );

        return [...previousItems, ...additionalRows];
      }

      /*
       * If reducing rows, preserve the first rows.
       */
      return previousItems.slice(0, count);
    });
  };

  /* =======================================================
     ITEM UPDATE
  ======================================================= */

  const updateItem = (itemId, field, value) => {
    setItems((previousItems) =>
      previousItems.map((item) =>
        item.id === itemId
          ? {
              ...item,
              [field]: value,
            }
          : item,
      ),
    );
  };

  const removeItem = (itemId) => {
    setItems((previousItems) =>
      previousItems.filter((item) => item.id !== itemId),
    );

    setRowCount((previousCount) => {
      const count = Number(previousCount || 0);

      if (count <= 1) {
        return "";
      }

      return String(count - 1);
    });
  };

  const toggleItemExpanded = (itemId) => {
    setItems((previousItems) =>
      previousItems.map((item) =>
        item.id === itemId
          ? {
              ...item,
              expanded: !item.expanded,
            }
          : item,
      ),
    );
  };

  /* =======================================================
     ITEM IMAGES
  ======================================================= */

  const handleItemImageChange = (itemId, fileList) => {
    const files = Array.from(fileList || []);

    updateItem(itemId, "images", files);
  };
  /* =======================================================
     ITEM CALCULATIONS
  ======================================================= */

  /*
   * Stone / other weight comes from the expanded
   * product details.
   */
  const getItemStoneWeight = (item) =>
    item.subItems.reduce((sum, sub) => sum + Number(sub.wst || 0), 0);

  /*
   * Original weight entered by user.
   */
  const getItemOriginalWeight = (item) => Number(item.weight || 0);

  /*
   * Quantity.
   */
  const getItemQuantity = (item) => Math.max(Number(item.quantity || 1), 1);

  /*
   * Metal weight:
   *
   * Original Weight - Stone Weight
   */
  const getItemMetalWeight = (item) => {
    const originalWeight = getItemOriginalWeight(item);

    const stoneWeight = getItemStoneWeight(item);

    return Math.max(originalWeight - stoneWeight, 0);
  };

  /*
   * Wastage weight.
   *
   * Wastage is calculated from the metal weight,
   * after removing stone/other weight.
   */
  const getItemWastageWeight = (item) => {
    const metalWeight = getItemMetalWeight(item);

    const wastagePercent = Number(item.wastage || 0);

    return (metalWeight * wastagePercent) / 100;
  };

  /*
   * Deduction weight.
   */
  const getItemDeductionWeight = (item) => {
    const metalWeight = getItemMetalWeight(item);

    const deductionPercent = Number(item.deduction || 0);

    return (metalWeight * deductionPercent) / 100;
  };

  /*
   * Final net weight:
   *
   * Metal Weight
   * - Wastage Weight
   * - Deduction Weight
   */
  const getItemNetWeight = (item) => {
    const metalWeight = getItemMetalWeight(item);

    const wastageWeight = getItemWastageWeight(item);

    const deductionWeight = getItemDeductionWeight(item);

    return Math.max(metalWeight - wastageWeight - deductionWeight, 0);
  };

  /*
   * Loan amount:
   *
   * Net Weight × Rate × Quantity
   */
  const getItemAmount = (item) => {
    const netWeight = getItemNetWeight(item);

    const quantity = getItemQuantity(item);

    return netWeight * ratePerGm * quantity;
  };

  /* =======================================================
     TOTALS
  ======================================================= */

  const totalOriginalWeight = useMemo(
    () => items.reduce((sum, item) => sum + getItemOriginalWeight(item), 0),
    [items],
  );

  const totalStoneWeight = useMemo(
    () => items.reduce((sum, item) => sum + getItemStoneWeight(item), 0),
    [items],
  );

  const totalMetalWeight = useMemo(
    () => items.reduce((sum, item) => sum + getItemMetalWeight(item), 0),
    [items],
  );

  const totalWastageWeight = useMemo(
    () => items.reduce((sum, item) => sum + getItemWastageWeight(item), 0),
    [items],
  );

  const totalDeductionWeight = useMemo(
    () => items.reduce((sum, item) => sum + getItemDeductionWeight(item), 0),
    [items],
  );

  const totalNetWeight = useMemo(
    () => items.reduce((sum, item) => sum + getItemNetWeight(item), 0),
    [items],
  );

  const totalLoanAmount = useMemo(
    () => items.reduce((sum, item) => sum + getItemAmount(item), 0),
    [items, ratePerGm],
  );

  /* =======================================================
     CUSTOMER SEARCH
  ======================================================= */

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

  useEffect(() => {
    const trimmed = String(customerQuery || "").trim();

    if (!trimmed) {
      setCustomerSearchResults([]);
      return;
    }

    const timer = setTimeout(() => searchCustomers(trimmed), 300);

    return () => clearTimeout(timer);
  }, [customerQuery]);

  const handleCustomerSelect = (selectedUser) => {
    if (!selectedUser) return;

    const phone = String(selectedUser.phoneNumber || "").replace(/\D/g, "");

    setCustomer({
      id: selectedUser.id ?? null,

      customerId: selectedUser.customerId ?? "",

      customerName: selectedUser.fullName ?? selectedUser.fullName ?? "",

      phoneNumber: phone,

      verified: true,
    });

    setCustomerQuery(selectedUser.fullName || phone);

    setCustomerSearchResults([]);

    setManualCustomerEntry(false);
  };

  /* =======================================================
     PAYMENT / POS
  ======================================================= */

  const [posBanks, setPosBanks] = useState([]);

  const [posLoading, setPosLoading] = useState(false);

  const fetchPosBanks = async () => {
    setPosLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("pos-management/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          page: 1,
          limit: 100,
        }),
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

  useEffect(() => {
    fetchPosBanks();
  }, []);

  const [paymentDraft, setPaymentDraft] = useState(
    emptyTransaction(PAYMENT_MODES.CASH),
  );

  const [paymentMethod, setPaymentMethod] = useState("manual");

  const [paymentTransactions, setPaymentTransactions] = useState([]);

  const [submitting, setSubmitting] = useState(false);

  const totalPaidInDraft = useMemo(
    () =>
      paymentTransactions.reduce(
        (total, payment) => total + Number(payment.amount || 0),
        0,
      ),
    [paymentTransactions],
  );

  const remainingAmount = useMemo(
    () => Math.max(totalLoanAmount - totalPaidInDraft, 0),
    [totalLoanAmount, totalPaidInDraft],
  );

  const currentDraftAmount = Number(paymentDraft.amount || 0);

  const updatePaymentDraft = (field, value) => {
    setPaymentDraft((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const changePaymentMode = (mode) => {
    setPaymentDraft({
      ...emptyTransaction(mode),

      amount: remainingAmount > 0 ? String(remainingAmount) : "",
    });
  };

  const handleBankAccountChange = (value) => {
    const selected = posBanks.find((item) => item.posMachineName === value);

    setPaymentDraft((previous) => ({
      ...previous,

      bankAccount: value,

      bankName: selected?.connectedBankAccount || "",
    }));
  };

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

    if (amount > remainingAmount) {
      toast.error(
        `Maximum payment allowed is ₹${formatMoney(remainingAmount)}`,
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
      id: createId(),

      paymentMode: paymentDraft.paymentMode,

      amount: Number(paymentDraft.amount),

      bankAccount: paymentDraft.bankAccount || "",

      bankName: paymentDraft.bankName || "",

      transactionId: paymentDraft.transactionId || "",

      notes: paymentDraft.notes || "",
    };

    const nextRemaining = remainingAmount - transaction.amount;

    setPaymentTransactions((previous) => [...previous, transaction]);

    setPaymentDraft({
      ...emptyTransaction(PAYMENT_MODES.CASH),

      amount: nextRemaining > 0 ? String(nextRemaining) : "",
    });

    toast.success("Payment mode entry added");
  };

  const removePaymentTransaction = (transactionId) => {
    setPaymentTransactions((previous) =>
      previous.filter((transaction) => transaction.id !== transactionId),
    );
  };

  const handleSubmit = async () => {
    if (!customer?.id && !manualCustomerEntry) {
      toast.error("Please select a customer");
      return;
    }

    if (!items.length) {
      toast.error("Please add at least one item");

      return;
    }

    if (!startDate || !maturityDate) {
      toast.error("Please select start and maturity dates");

      return;
    }

    /*
     * Validate every item.
     */
    for (let index = 0; index < items.length; index++) {
      const item = items[index];

      if (!item.metalName.trim()) {
        toast.error(`Please enter metal name for item ${index + 1}`);

        return;
      }

      if (Number(item.weight || 0) <= 0) {
        toast.error(`Please enter weight for item ${index + 1}`);

        return;
      }

      if (!item.purityId && !item.purity) {
        toast.error(`Please select purity for item ${index + 1}`);

        return;
      }
    }

    if (paymentMethod === "manual" && currentDraftAmount > 0) {
      toast.error('Please click "Add Payment Transaction" first');

      return;
    }

    if (paymentMethod === "manual" && paymentTransactions.length === 0) {
      toast.error("Please add at least one payment transaction");

      return;
    }

    if (paymentMethod === "manual" && remainingAmount > 0) {
      toast.error(`₹${formatMoney(remainingAmount)} is still pending`);

      return;
    }

    const payments =
      paymentMethod === "manual"
        ? paymentTransactions.map((tx) => ({
            payment_mode: tx.paymentMode,

            amount: Number(tx.amount),

            ...(tx.bankAccount
              ? {
                  bank_account: tx.bankAccount,
                }
              : {}),

            ...(tx.bankName
              ? {
                  bank_name: tx.bankName,
                }
              : {}),

            ...(tx.transactionId
              ? {
                  transaction_id: tx.transactionId,
                }
              : {}),

            ...(tx.notes
              ? {
                  notes: tx.notes,
                }
              : {}),
          }))
        : [];

    // pawn-broking-create-loan validates metalType against plain
    // "gold" / "silver" — strip the "physical_" prefix used by
    // the Metal Type dropdown before sending it.
    const apiMetalType = metalType;

    const payload = {
      customerId: customer.id,

      metalType: apiMetalType,

      startDate,

      maturityDate,

      interestRate: Number(interestRate || 0),

      ratePerGm,

      notes,

      /*
       * Item payload.
       */
      items: items.map((item) => {
        const stoneWeight = getItemStoneWeight(item);

        const originalWeight = getItemOriginalWeight(item);

        const metalWeight = getItemMetalWeight(item);

        const wastagePercent = Number(item.wastage || 0);

        const wastageWeight = getItemWastageWeight(item);

        const deductionPercent = Number(item.deduction || 0);

        const deductionWeight = getItemDeductionWeight(item);

        const netWeight = getItemNetWeight(item);

        const quantity = getItemQuantity(item);

        const amount = getItemAmount(item);

        return {
          metalName: item.metalName,

          // category: item.category,

          quantity,

          weight: originalWeight,

          // Preferred match on the backend — the purity record's
          // own id, set when the Purity dropdown is selected.
          purityId: item.purityId || null,

          purity: item.purity,

          stoneWeight,

          metalWeight,

          wastagePercent,

          wastageWeight,

          deductionPercent,

          deductionWeight,

          netWeight,

          totalWeight: originalWeight,

          amount,

          notes: item.notes,
        };
      }),

      paymentMethod:
        paymentMethod === "manual"
          ? PAYMENT_METHODS.MANUAL
          : PAYMENT_METHODS.AUTOMATIC,

      payments,
    };

    console.log("CREATE PAWN LOAN PAYLOAD:", payload);

    setSubmitting(true);

    try {
      const formData = new FormData();

      formData.append("customerId", String(customer.id));

      formData.append(
        "customerName",
        String(
          customer.fullName ||
            customer.name ||
            customer.firstName ||
            customer.userName ||
            "",
        ),
      );

      formData.append("metalType", metalType);
      formData.append("startDate", startDate);
      formData.append("maturityDate", maturityDate);

      formData.append(
        "deductionPercent",
        String(customer.deductionPercent || 0),
      );

      formData.append("notes", notes || "");
      formData.append("paymentMethod", String(paymentMethod));

      formData.append("items", JSON.stringify(items));
      formData.append("payments", JSON.stringify(payments));

      // ============================================================
      // IMAGES
      // ============================================================

      const imageIndexes = [];

      items.forEach((item, itemIndex) => {
        (item.images || []).forEach((file) => {
          if (file instanceof File) {
            formData.append("itemImages", file);
            imageIndexes.push(itemIndex);
          }
        });
      });

      formData.append("itemImageIndexes", JSON.stringify(imageIndexes));

      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("pawn-broking-create-loan"), {
        method: "POST",

        headers: {
          ...(token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {}),
        },

        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result?.message || "Failed to create pawn loan");
      }

      toast.success(result.message || "Pawn loan created successfully");
      // setItems([]);
      // setCustomer(null);
      // setManualCustomerEntry(false);
      // setMetalType("");
      // setStartDate("");
      // setMaturityDate("");
      // setInterestRate("");
      // setRatePerGm("");
      // setNotes("");
      // setPaymentMethod("automatic");
      // setPaymentTransactions([]);

      // navigate("/pawn-loan-list");
    } catch (error) {
      console.error("Create pawn loan error:", error);

      toast.error(error?.message || "Failed to create pawn loan");
    } finally {
      setSubmitting(false);
    }
  };
  const openCamera = async (itemId) => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        toast.error("Camera is not supported by this browser");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: {
            ideal: "environment",
          },
        },
        audio: false,
      });

      streamRef.current = stream;
      setCameraItemId(itemId);
      setCameraOpen(true);

      // Wait for modal/video to render
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);
    } catch (error) {
      console.error("Camera access error:", error);

      if (error.name === "NotAllowedError") {
        toast.error("Camera permission was denied");
      } else if (error.name === "NotFoundError") {
        toast.error("No camera found on this device");
      } else {
        toast.error("Unable to open camera");
      }
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop();
      });

      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraOpen(false);
    setCameraItemId(null);
  };

  const capturePhoto = () => {
    if (!videoRef.current || !cameraItemId) {
      return;
    }

    const video = videoRef.current;

    if (!video.videoWidth || !video.videoHeight) {
      toast.error("Camera is not ready");
      return;
    }

    const canvas = document.createElement("canvas");

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");

    if (!context) {
      toast.error("Unable to capture photo");
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          toast.error("Unable to capture photo");
          return;
        }

        const file = new File([blob], `pawn-photo-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });

        // Use your existing image handler
        handleItemImageChange(cameraItemId, [file]);

        closeCamera();
      },
      "image/jpeg",
      0.9,
    );
  };

  return (
    <div className="min-h-screen p-3 pb-10 md:p-5">
      <div className="mx-auto max-w-[1600px]">
        {/* HEADER */}
        <div className="mb-5">
          <h1 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Cash For Gold
          </h1>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
          {/* =================================================
              LEFT
          ================================================= */}

          <div className="space-y-5 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
            {/* =================================================
                CUSTOMER / METAL / INTEREST
            ================================================= */}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* CUSTOMER */}

              <Field label="Customer" required>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      className={inputClass}
                      value={customerQuery}
                      onChange={(e) => {
                        setCustomerQuery(e.target.value);

                        if (customer.id) {
                          setCustomer(emptyCustomer());
                        }
                      }}
                      placeholder="Search by name, phone number"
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
                                  {user.fullName || user.fullName || "Customer"}
                                </p>

                                <p className="text-[11px] text-gray-500">
                                  {user.customerId ||
                                    "Customer ID not available"}
                                </p>
                              </div>

                              <p className="shrink-0 text-xs font-medium text-gray-700">
                                {formatPhoneNumber(user) || "No mobile"}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                  </div>

                  <button
                    type="button"
                    title="Add new customer"
                    onClick={() =>
                      setManualCustomerEntry((previous) => !previous)
                    }
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-purple-800 text-white transition hover:bg-purple-700"
                  >
                    <Pencil size={15} />
                  </button>
                </div>
              </Field>

              {/* METAL TYPE */}

              <Field label="Metal Type" required>
                <select
                  className={inputClass}
                  value={metalType}
                  onChange={(e) => setMetalType(e.target.value)}
                >
                  {METAL_TYPES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <p className="text-[11px] text-gray-500">
                  {settingsLoading ? (
                    <span className="flex items-center gap-1">
                      <Loader2 size={11} className="animate-spin" />
                      Loading rate...
                    </span>
                  ) : (
                    <>Rate : {ratePerGm ? formatMoney(ratePerGm) : "—"}</>
                  )}
                </p>
              </Field>

              {/* INTEREST */}

              <Field label="Interest Rate">
                <input
                  className={inputClass}
                  value={interestRate ? `${interestRate}%` : ""}
                  onChange={(e) => setInterestRate(e.target.value)}
                  placeholder="From pawn broking settings"
                />
              </Field>
            </div>

            {/* =================================================
                DATES
            ================================================= */}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Start Date" required>
                <input
                  type="date"
                  className={inputClass}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>

              <Field label="Maturity Date" required>
                <input
                  type="date"
                  className={inputClass}
                  value={maturityDate}
                  onChange={(e) => setMaturityDate(e.target.value)}
                />
              </Field>
            </div>

            {/* =================================================
                CUSTOMER DETAILS
            ================================================= */}

            {(customer.id || manualCustomerEntry) && (
              <div className="flex flex-wrap items-start gap-8 border-t border-gray-100 pt-4">
                {manualCustomerEntry && !customer.id ? (
                  <>
                    <Field label="Name" required>
                      <input
                        className={inputClass}
                        value={customer.fullName}
                        onChange={(e) =>
                          setCustomer((previous) => ({
                            ...previous,
                            fullName: e.target.value,
                          }))
                        }
                        placeholder="Customer name"
                      />
                    </Field>

                    <Field label="Phone Number" required>
                      <input
                        className={inputClass}
                        value={customer.phoneNumber}
                        onChange={(e) =>
                          setCustomer((previous) => ({
                            ...previous,
                            phoneNumber: e.target.value,
                          }))
                        }
                        placeholder="Phone number"
                      />
                    </Field>
                  </>
                ) : (
                  <>
                    <div>
                      <p className="text-xs text-gray-500">Customer Name :</p>

                      <p className="text-sm font-bold text-gray-800">
                        {customer.customerName}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Phone Number :</p>

                      <p className="text-sm font-bold text-gray-800">
                        {formatPhoneNumber(customer)}
                      </p>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* =================================================
                NUMBER OF ROWS
            ================================================= */}

             <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">Enter the no of rows:</span>

                <input
                  type="number"
                  min="1"
                  max="20"
                  value={rowCount}
                  onChange={(e) => createItemRows(e.target.value)}
                  className="h-8 w-16 rounded-md border border-gray-300 px-2 text-center text-sm focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500"
                />
              </div>

              <div className="text-sm text-gray-500">
                {items.length > 0
                  ? `1–${items.length} of ${items.length}`
                  : "0 rows"}
              </div>
            </div>

            {/* =================================================
                ITEMS TABLE
            ================================================= */}

            {items.length > 0 && (
              <div className="overflow-hidden rounded-lg border border-gray-200">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1500px] text-left text-sm">
                    <thead className="bg-green-700 text-xs font-semibold uppercase text-white">
                      <tr>
                        <th className="w-8 px-3 py-3" />

                        <th className="px-3 py-3">Metal Name</th>

                        {/* <th className="px-3 py-3">Category</th> */}

                        {/* <th className="px-3 py-3">Sub Category</th> */}

                        <th className="px-3 py-3">Quantity</th>

                        <th className="px-3 py-3">Weight (gm)</th>

                        <th className="px-3 py-3">Purity</th>

                        <th className="px-3 py-3">Photo</th>

                        <th className="px-3 py-3">Wastage (%)</th>

                        <th className="px-3 py-3">Deduction (%)</th>

                        <th className="px-3 py-3">Stone Weight</th>

                        <th className="px-3 py-3">Metal Weight</th>

                        <th className="px-3 py-3">Net Weight</th>

                        <th className="px-3 py-3">Amount</th>

                        <th className="px-3 py-3">Notes</th>

                        <th className="px-3 py-3 text-center">Remove</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {items.map((item) => {
                        const stoneWeight = getItemStoneWeight(item);

                        const metalWeight = getItemMetalWeight(item);

                        const wastageWeight = getItemWastageWeight(item);

                        const deductionWeight = getItemDeductionWeight(item);

                        const netWeight = getItemNetWeight(item);

                        const amount = getItemAmount(item);

                        return (
                          <>
                            <tr
                              key={item.id}
                              className="align-top hover:bg-gray-50"
                            >
                              {/* EXPAND */}

                              <td className="px-3 py-3">
                                <button
                                  type="button"
                                  onClick={() => toggleItemExpanded(item.id)}
                                  className="text-gray-500 hover:text-gray-800"
                                >
                                  {item.expanded ? (
                                    <ChevronUp size={15} />
                                  ) : (
                                    <ChevronDown size={15} />
                                  )}
                                </button>
                              </td>

                              {/* METAL NAME */}

                              <td className="px-3 py-3">
                                <input
                                  className={`${inputClass} w-36`}
                                  value={item.metalName}
                                  onChange={(e) =>
                                    updateItem(
                                      item.id,
                                      "metalName",
                                      e.target.value,
                                    )
                                  }
                                  placeholder="e.g. Chain"
                                />
                              </td>

                              {/* CATEGORY */}
                              {/* <td className="px-3 py-3">
                                <select
                                  className={`${inputClass} w-36`}
                                  value={item.category || ""}
                                  onChange={(e) => {
                                    const selectedCategory = categories.find(
                                      (category) =>
                                        String(category.id) === e.target.value,
                                    );

                                    updateItem(
                                      item.id,
                                      "category",
                                      e.target.value,
                                    );

                                    updateItem(
                                      item.id,
                                      "subcatitems",
                                      selectedCategory?.subcatitems || [],
                                    );

                                    // Reset selected subcategory
                                    updateItem(item.id, "subCategory", "");
                                  }}
                                >
                                  <option value="">Select Category</option>

                                  {categories.map((category) => (
                                    <option
                                      key={category.id}
                                      value={category.id}
                                    >
                                      {category.name}
                                    </option>
                                  ))}
                                </select>
                              </td> */}

                              {/* SUB CATEGORY */}
                              {/* <td className="px-3 py-3">
                                <select
                                  className={`${inputClass} w-36`}
                                  value={item.subCategory || ""}
                                  onChange={(e) =>
                                    updateItem(
                                      item.id,
                                      "subCategory",
                                      e.target.value,
                                    )
                                  }
                                  disabled={!item.subcatitems?.length}
                                >
                                  <option value="">
                                    {!item.category
                                      ? "Select Category First"
                                      : !item.subcatitems?.length
                                        ? "No Sub Category"
                                        : "Select Sub Category"}
                                  </option>

                                  {(item.subcatitems || []).map((subItem) => (
                                    <option key={subItem.id} value={subItem.id}>
                                      {subItem.name}
                                    </option>
                                  ))}
                                </select>
                              </td> */}

                              {/* QUANTITY */}

                              <td className="px-3 py-3">
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  className={`${inputClass} w-24`}
                                  value={item.quantity}
                                  onChange={(e) =>
                                    updateItem(
                                      item.id,
                                      "quantity",
                                      e.target.value,
                                    )
                                  }
                                />
                              </td>

                              {/* WEIGHT */}

                              <td className="px-3 py-3">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.001"
                                  className={`${inputClass} w-32`}
                                  value={item.weight}
                                  onChange={(e) =>
                                    updateItem(
                                      item.id,
                                      "weight",
                                      e.target.value,
                                    )
                                  }
                                  placeholder="0.000"
                                />
                              </td>

                              {/* PURITY */}

                              <td className="px-3 py-3">
                                <select
                                  value={item.purityId ?? ""}
                                  onChange={(e) => {
                                    const selectedId = e.target.value;
                                    const selectedPurity = purities.find(
                                      (purity) =>
                                        String(purity.id) === selectedId,
                                    );

                                    updateItem(item.id, "purityId", selectedId);
                                    updateItem(
                                      item.id,
                                      "purity",
                                      selectedPurity?.purityName || "",
                                    );
                                    updateItem(
                                      item.id,
                                      "purityValue",
                                      selectedPurity?.purityValue || 0,
                                    );
                                  }}
                                  disabled={purityLoading || !metalType}
                                  className="w-full rounded-md border px-2 py-2"
                                >
                                  <option value="">
                                    {purityLoading
                                      ? "Loading Purity..."
                                      : "Select Purity"}
                                  </option>

                                  {purities.map((purity) => (
                                    <option
                                      key={purity.id}
                                      value={String(purity.id)}
                                    >
                                      {purity.purityName}
                                      {/* {purity.purityValue
                                        ? ` (${purity.purityValue})`
                                        : ""} */}
                                    </option>
                                  ))}
                                </select>
                              </td>

                              {/* PHOTO */}

                              <td className="px-3 py-3">
                                <div className="flex w-36 flex-col gap-2">
                                  {/* TAKE PHOTO */}
                                  <button
                                    type="button"
                                    onClick={() => openCamera(item.id)}
                                    className="flex items-center justify-center gap-2 rounded-lg border border-purple-300 bg-purple-50 px-2 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-100"
                                  >
                                    <Camera size={16} />
                                    Take Photo
                                  </button>

                                  {/* UPLOAD PHOTO */}
                                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-gray-300 bg-gray-50 px-2 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100">
                                    <ImageIcon size={16} />
                                    Upload Photo
                                    <input
                                      type="file"
                                      accept="image/*"
                                      multiple
                                      className="hidden"
                                      onChange={(e) => {
                                        handleItemImageChange(
                                          item.id,
                                          e.target.files,
                                        );
                                        e.target.value = "";
                                      }}
                                    />
                                  </label>

                                  {/* PHOTO COUNT */}
                                  {item.images?.length > 0 && (
                                    <p className="text-center text-[10px] font-medium text-green-700">
                                      {item.images.length} photo
                                      {item.images.length > 1 ? "s" : ""}{" "}
                                      selected
                                    </p>
                                  )}
                                </div>
                              </td>

                              {/* WASTAGE */}

                              <td className="px-3 py-3">
                                <div className="relative">
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={`${inputClass} w-28 pr-7`}
                                    value={item.wastage}
                                    onChange={(e) =>
                                      updateItem(
                                        item.id,
                                        "wastage",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="0"
                                  />

                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                                    %
                                  </span>
                                </div>

                                <p className="mt-1 text-[10px] text-gray-400">
                                  -{formatWeight(wastageWeight)} gm
                                </p>
                              </td>

                              {/* DEDUCTION */}

                              <td className="px-3 py-3">
                                <div className="relative">
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={`${inputClass} w-28 pr-7`}
                                    value={item.deduction}
                                    onChange={(e) =>
                                      updateItem(
                                        item.id,
                                        "deduction",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="0"
                                  />

                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                                    %
                                  </span>
                                </div>

                                <p className="mt-1 text-[10px] text-gray-400">
                                  -{formatWeight(deductionWeight)} gm
                                </p>
                              </td>

                              {/* STONE */}

                              <td className="px-3 py-3 text-right font-semibold text-gray-700">
                                {formatWeight(stoneWeight)} g
                              </td>

                              {/* METAL */}

                              <td className="px-3 py-3 text-right font-semibold text-gray-700">
                                {formatWeight(metalWeight)} g
                              </td>

                              {/* NET */}

                              <td className="px-3 py-3 text-right font-bold text-green-700">
                                {formatWeight(netWeight)} g
                              </td>

                              {/* AMOUNT */}

                              <td className="px-3 py-3 text-right">
                                <div className="whitespace-nowrap text-sm font-bold text-gray-800">
                                  ₹{formatMoney(amount)}
                                </div>
                              </td>

                              {/* NOTES */}

                              <td className="px-3 py-3">
                                <input
                                  className={`${inputClass} w-36`}
                                  value={item.notes}
                                  onChange={(e) =>
                                    updateItem(item.id, "notes", e.target.value)
                                  }
                                  placeholder="Notes"
                                />
                              </td>

                              {/* REMOVE */}

                              <td className="px-3 py-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => removeItem(item.id)}
                                  className="text-red-600 hover:text-red-800"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </td>
                            </tr>
                          </>
                        );
                      })}
                    </tbody>

                    {/* TOTALS */}

                    <tfoot>
                      <tr className="border-t border-gray-200 bg-gray-50 font-bold text-gray-800">
                        <td colSpan={4} className="px-3 py-3 text-xs uppercase">
                          Total
                        </td>

                        <td className="px-3 py-3">
                          {formatWeight(totalOriginalWeight)} gm
                        </td>

                        <td />

                        <td />

                        <td className="px-3 py-3">
                          {formatWeight(totalWastageWeight)} gm
                        </td>

                        <td className="px-3 py-3">
                          {formatWeight(totalDeductionWeight)} gm
                        </td>

                        <td className="px-3 py-3">
                          {formatWeight(totalStoneWeight)} gm
                        </td>

                        <td className="px-3 py-3">
                          {formatWeight(totalMetalWeight)} gm
                        </td>

                        <td className="px-3 py-3 text-green-700">
                          {formatWeight(totalNetWeight)} gm
                        </td>

                        <td className="px-3 py-3 text-right">
                          ₹{formatMoney(totalLoanAmount)}
                        </td>

                        <td />

                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {/* =================================================
                NOTES
            ================================================= */}

            <Field label="Notes" required>
              <textarea
                rows={3}
                className={`${inputClass} h-auto resize-none py-2`}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes"
              />
            </Field>

            {/* =================================================
                PAYMENT TRANSACTION
            ================================================= */}

            <div className="rounded-lg border border-gray-200 bg-white">
              <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
                <div>
                  <h2 className="text-sm font-bold text-gray-800">
                    Payment Transaction
                  </h2>

                  <p className="text-[11px] text-gray-400">
                    {paymentMethod === "manual"
                      ? "Add one or more payment mode transactions"
                      : "Payment will be handled automatically"}
                  </p>
                </div>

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
                              max={remainingAmount || undefined}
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

                            {posBanks.map((bank) => (
                              <option
                                key={bank.id}
                                value={bank.posMachineName || ""}
                              >
                                {bank.posMachineName || ""}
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
                              max={remainingAmount || undefined}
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
                              max={remainingAmount || undefined}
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

                            {posBanks.map((bank) => (
                              <option
                                key={bank.id}
                                value={bank.connectedBankAccount || ""}
                              >
                                {bank.connectedBankAccount || "Unknown Bank"}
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
                              max={remainingAmount || undefined}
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
                          Manual payment inputs are hidden.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* REMAINING */}

                <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-blue-800">
                      Remaining to add
                    </span>

                    <span className="font-bold text-blue-900">
                      ₹{formatMoney(remainingAmount)}
                    </span>
                  </div>
                </div>

                {/* ADD PAYMENT */}

                {paymentMethod === "manual" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={addPaymentTransaction}
                      disabled={
                        !totalLoanAmount ||
                        currentDraftAmount <= 0 ||
                        currentDraftAmount > remainingAmount
                      }
                      className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus size={17} />
                      Add Payment Transaction
                    </button>
                  </div>
                )}

                {/* PAYMENT LIST */}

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
              ORDER SUMMARY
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
                  label="Customer"
                  value={customer.customerName || "—"}
                />

                <SummaryRow
                  label="Metal Type"
                  value={
                    METAL_TYPES.find((option) => option.value === metalType)
                      ?.label || "—"
                  }
                />

                <SummaryRow
                  label="Items"
                  value={
                    items.length
                      ? `${items.length} Item${items.length > 1 ? "s" : ""}`
                      : "—"
                  }
                />

                <SummaryRow
                  label="Original Weight"
                  value={
                    totalOriginalWeight
                      ? `${formatWeight(totalOriginalWeight)} g`
                      : "—"
                  }
                />

                <SummaryRow
                  label="Stone / Other Weight"
                  value={
                    totalStoneWeight
                      ? `${formatWeight(totalStoneWeight)} g`
                      : "—"
                  }
                />

                <SummaryRow
                  label="Metal Weight"
                  value={
                    totalMetalWeight
                      ? `${formatWeight(totalMetalWeight)} g`
                      : "—"
                  }
                />

                <SummaryRow
                  label="Wastage"
                  value={
                    totalWastageWeight
                      ? `-${formatWeight(totalWastageWeight)} g`
                      : "0.000 g"
                  }
                />

                <SummaryRow
                  label="Deduction"
                  value={
                    totalDeductionWeight
                      ? `-${formatWeight(totalDeductionWeight)} g`
                      : "0.000 g"
                  }
                />

                <SummaryRow
                  label="Net Weight"
                  value={
                    totalNetWeight ? `${formatWeight(totalNetWeight)} g` : "—"
                  }
                />

                <SummaryRow
                  label="Rate"
                  value={ratePerGm ? `₹${formatMoney(ratePerGm)}` : "—"}
                />

                <SummaryRow
                  label="Interest Rate"
                  value={interestRate ? `${interestRate}%` : "—"}
                />

                <div className="bg-green-50 px-5 py-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-green-900">
                      Total Loan Amount
                    </span>

                    <span className="text-lg font-extrabold text-green-900">
                      ₹{formatMoney(totalLoanAmount)}
                    </span>
                  </div>
                </div>

                <SummaryRow
                  label="Remaining to Add"
                  value={`₹${formatMoney(remainingAmount)}`}
                />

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
                    !items.length ||
                    (paymentMethod === "manual" &&
                      (remainingAmount > 0 || paymentTransactions.length === 0))
                  }
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-green-800 text-sm font-bold text-white shadow transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    "Submit"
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
