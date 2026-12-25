import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  Camera,
  ImageIcon,
  Loader2,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";

const METAL_TYPES = [
  { value: "gold", label: "Gold" },
  { value: "silver", label: "Silver" },
];

const LOAN_TYPES = [
  { value: "physical", label: "Physical" },
  { value: "digital", label: "Digital" },
];

const PAWN_SETTINGS_TYPE = {
  gold: "physical_gold",
  silver: "physical_silver",
};

const PAYMENT_MODES = {
  CASH: "cash",
  BANK_TRANSFER: "bank_transfer",
  UPI: "upi",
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

  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const oneYearFromToday = () => {
  const date = new Date();

  date.setFullYear(date.getFullYear() + 1);

  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatWeight = (value) => Number(value || 0).toFixed(3);

const createId = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const emptyCustomer = () => ({
  id: null,
  customerId: "",
  customerName: "",
  phoneNumber: "",
  verified: false,
});

const emptyItem = () => ({
  id: createId(),
  metalName: "",
  quantity: 1,
  weight: "",
  purity: "",
  purityId: "",
  purityValue: 0,
  images: [],
  wastage: "",
  deduction: "",
  notes: "",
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

const emptyDigital = () => ({
  walletBalance: 0,
  securityLockWeight: 0,
  availableLockWeight: 0,
  goldSavings: 0,
  silverSavings: 0,
  goldRate: 0,
  silverRate: 0,
  goldSavingsAmount: 0,
  silverSavingsAmount: 0,
  goldSecurityLockWeight: 0,
  silverSecurityLockWeight: 0,
  availableGoldLockWeight: 0,
  availableSilverLockWeight: 0,
});

function Field({ label, required, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[12px] font-semibold text-gray-600">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </label>
      {children}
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

export default function CreatePawnLoan() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraItemId, setCameraItemId] = useState(null);

  const [loanType, setLoanType] = useState("physical");
  const [metalType, setMetalType] = useState("gold");

  const [customerQuery, setCustomerQuery] = useState("");
  const [customer, setCustomer] = useState(emptyCustomer());
  const [customerSearchResults, setCustomerSearchResults] = useState([]);
  const [customerSearchLoading, setCustomerSearchLoading] = useState(false);
  const [manualCustomerEntry, setManualCustomerEntry] = useState(false);

  const [startDate, setStartDate] = useState(todayDate());
  const [maturityDate, setMaturityDate] = useState(oneYearFromToday());

  const [interestRate, setInterestRate] = useState("");
  const [notes, setNotes] = useState("");

  const [settings, setSettings] = useState(null);
  const [settingsLoading, setSettingsLoading] = useState(false);

  const [purities, setPurities] = useState([]);
  const [purityLoading, setPurityLoading] = useState(false);

  const [digitalData, setDigitalData] = useState(emptyDigital());
  const [digitalLoading, setDigitalLoading] = useState(false);

  const [items, setItems] = useState([]);
  const [rowCount, setRowCount] = useState("");

  const [posBanks, setPosBanks] = useState([]);
  const [posLoading, setPosLoading] = useState(false);

  const [paymentDraft, setPaymentDraft] = useState(
    emptyTransaction(PAYMENT_MODES.CASH)
  );

  const [paymentTransactions, setPaymentTransactions] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const ratePerGm = Number(settings?.ratePerGm || 0);

  const availableLockWeight = Number(
    digitalData.availableLockWeight || 0
  );

  const fetchSettingsForType = async (metal) => {
    setSettingsLoading(true);

    try {
      const response = await fetch(
        GetbaseUrl_Url("pawn-broking-settings"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            type: PAWN_SETTINGS_TYPE[metal],
          }),
        }
      );

      const result = await response.json();

      if (
        !result.success ||
        !Array.isArray(result.data) ||
        !result.data.length
      ) {
        setSettings(null);
        setInterestRate("");
        toast.error(
          result.message || "No pawn broking settings found"
        );
        return;
      }

      const latest = result.data[0];

      const rate = Number(latest.ratePerGm || 0);

      const interest = Array.isArray(latest.interestRate)
        ? Number(
            latest.interestRate[0]?.interestRatePercent || 0
          )
        : 0;

      setSettings({
        ...latest,
        ratePerGm: rate,
        interestRateValue: interest,
      });

      setInterestRate(String(interest));
    } catch (error) {
      console.error(error);
      setSettings(null);
      setInterestRate("");
      toast.error("Failed to load pawn broking settings");
    } finally {
      setSettingsLoading(false);
    }
  };

  const fetchPurities = async (type) => {
    if (!type) {
      setPurities([]);
      return;
    }

    setPurityLoading(true);

    try {
      const response = await fetch(
        GetbaseUrl_Url("purity-list"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            metalType: type,
            status: "active",
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to fetch purity"
        );
      }

      setPurities(
        Array.isArray(result.data) ? result.data : []
      );
    } catch (error) {
      console.error(error);
      setPurities([]);
      toast.error(
        error.message || "Failed to load purity"
      );
    } finally {
      setPurityLoading(false);
    }
  };

  const fetchDigitalHoldings = async (userId) => {
    if (!userId) {
      setDigitalData(emptyDigital());
      return;
    }

    setDigitalLoading(true);

    try {
      const response = await fetch(
        GetbaseUrl_Url("pawn-broking-digital-holdings"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            userId,
            metalType,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            "Failed to load customer wallet details"
        );
      }

      const data = result.data || {};

      setDigitalData({
        walletBalance: Number(data.walletBalance || 0),

        securityLockWeight: Number(
          data.securityLockWeight || 0
        ),

        availableLockWeight: Number(
          data.availableLockWeight || 0
        ),

        goldSavings: Number(
          data.goldSavings || 0
        ),

        silverSavings: Number(
          data.silverSavings || 0
        ),

        goldRate: Number(
          data.goldRate || 0
        ),

        silverRate: Number(
          data.silverRate || 0
        ),

        goldSavingsAmount: Number(
          data.goldSavingsAmount || 0
        ),

        silverSavingsAmount: Number(
          data.silverSavingsAmount || 0
        ),

        goldSecurityLockWeight: Number(
          data.goldSecurityLockWeight || 0
        ),

        silverSecurityLockWeight: Number(
          data.silverSecurityLockWeight || 0
        ),

        availableGoldLockWeight: Number(
          data.availableGoldLockWeight || 0
        ),

        availableSilverLockWeight: Number(
          data.availableSilverLockWeight || 0
        ),
      });
    } catch (error) {
      console.error("Customer wallet error:", error);
      setDigitalData(emptyDigital());

      toast.error(
        error.message ||
          "Failed to load customer wallet details"
      );
    } finally {
      setDigitalLoading(false);
    }
  };

  const fetchPosBanks = async () => {
    setPosLoading(true);

    try {
      const response = await fetch(
        GetbaseUrl_Url("pos-management/list"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            page: 1,
            limit: 100,
          }),
        }
      );

      const result = await response.json();

      if (result.success && Array.isArray(result.data)) {
        setPosBanks(result.data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setPosLoading(false);
    }
  };

  useEffect(() => {
    fetchSettingsForType(metalType);
    fetchPurities(metalType);
  }, [metalType]);

  useEffect(() => {
    if (customer?.id) {
      fetchDigitalHoldings(customer.id);
    } else {
      setDigitalData(emptyDigital());
    }
  }, [customer?.id, metalType]);

  useEffect(() => {
    fetchPosBanks();
  }, []);

  const createItemRows = (value) => {
    const count = Number(value);

    setRowCount(value);

    if (!count || count < 1) {
      setItems([]);
      return;
    }

    setItems((previous) => {
      if (count > previous.length) {
        return [
          ...previous,
          ...Array.from(
            {
              length: count - previous.length,
            },
            () => emptyItem()
          ),
        ];
      }

      return previous.slice(0, count);
    });
  };

  const updateItem = (id, field, value) => {
    setItems((previous) =>
      previous.map((item) =>
        item.id === id
          ? {
              ...item,
              [field]: value,
            }
          : item
      )
    );
  };

  const removeItem = (id) => {
    setItems((previous) =>
      previous.filter((item) => item.id !== id)
    );

    setRowCount((previous) => {
      const count = Number(previous || 0);

      return count <= 1 ? "" : String(count - 1);
    });
  };

  const handleItemImageChange = (id, files) => {
    updateItem(id, "images", Array.from(files || []));
  };

  const getItemStoneWeight = (item) =>
    item.subItems?.reduce(
      (sum, sub) => sum + Number(sub.wst || 0),
      0
    ) || 0;

  const getItemOriginalWeight = (item) =>
    Number(item.weight || 0);

  const getItemQuantity = (item) =>
    Math.max(Number(item.quantity || 1), 1);

  const getItemMetalWeight = (item) =>
    Math.max(
      getItemOriginalWeight(item) -
        getItemStoneWeight(item),
      0
    );

  const getItemWastageWeight = (item) =>
    (getItemMetalWeight(item) *
      Number(item.wastage || 0)) /
    100;

  const getItemDeductionWeight = (item) =>
    (getItemMetalWeight(item) *
      Number(item.deduction || 0)) /
    100;

  const getItemNetWeight = (item) =>
    Math.max(
      getItemMetalWeight(item) -
        getItemWastageWeight(item) -
        getItemDeductionWeight(item),
      0
    );

  const getItemAmount = (item) =>
    getItemNetWeight(item) *
    ratePerGm *
    getItemQuantity(item);

  const totalOriginalWeight = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + getItemOriginalWeight(item),
        0
      ),
    [items]
  );

  const totalStoneWeight = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + getItemStoneWeight(item),
        0
      ),
    [items]
  );

  const totalMetalWeight = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + getItemMetalWeight(item),
        0
      ),
    [items]
  );

  const totalWastageWeight = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + getItemWastageWeight(item),
        0
      ),
    [items]
  );

  const totalDeductionWeight = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + getItemDeductionWeight(item),
        0
      ),
    [items]
  );

  const totalNetWeight = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + getItemNetWeight(item),
        0
      ),
    [items]
  );

  const totalLoanAmount = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + getItemAmount(item),
        0
      ),
    [items, ratePerGm]
  );

  const searchCustomers = async (term) => {
    const value = String(term || "").trim();

    if (!value || value.length < 2) {
      setCustomerSearchResults([]);
      return;
    }

    setCustomerSearchLoading(true);

    try {
      const response = await fetch(
        `${GetbaseUrl_Url(
          "user"
        )}?query=${encodeURIComponent(value)}`,
        {
          method: "GET",
          headers: getHeaders(),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.message || "No customer found"
        );
      }

      const users = Array.isArray(result?.users)
        ? result.users
        : result?.users
        ? [result.users]
        : [];

      setCustomerSearchResults(users.filter(Boolean));
    } catch {
      setCustomerSearchResults([]);
    } finally {
      setCustomerSearchLoading(false);
    }
  };

  useEffect(() => {
    const value = String(customerQuery || "").trim();

    if (!value) {
      setCustomerSearchResults([]);
      return;
    }

    const timer = setTimeout(
      () => searchCustomers(value),
      300
    );

    return () => clearTimeout(timer);
  }, [customerQuery]);

  const handleCustomerSelect = (user) => {
    if (!user) return;

    const phone = String(
      user.phoneNumber || ""
    ).replace(/\D/g, "");

    setCustomer({
      id: user.id ?? null,
      customerId: user.customerId ?? "",
      customerName: user.fullName ?? "",
      phoneNumber: phone,
      verified: true,
    });

    setCustomerQuery(
      user.fullName || phone
    );

    setCustomerSearchResults([]);
    setManualCustomerEntry(false);
  };

  const totalPaidInDraft = useMemo(
    () =>
      paymentTransactions.reduce(
        (total, payment) =>
          total + Number(payment.amount || 0),
        0
      ),
    [paymentTransactions]
  );

  const remainingAmount = useMemo(
    () =>
      Math.max(
        Number(totalLoanAmount || 0) -
          totalPaidInDraft,
        0
      ),
    [totalLoanAmount, totalPaidInDraft]
  );

  const currentDraftAmount = Number(
    paymentDraft.amount || 0
  );

  const updatePaymentDraft = (field, value) => {
    setPaymentDraft((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const changePaymentMode = (mode) => {
    setPaymentDraft({
      ...emptyTransaction(mode),
      amount:
        remainingAmount > 0
          ? String(remainingAmount)
          : "",
    });
  };

  const handleBankAccountChange = (value) => {
    const selected = posBanks.find(
      (item) =>
        item.posMachineName === value
    );

    setPaymentDraft((previous) => ({
      ...previous,
      bankAccount: value,
      bankName:
        selected?.connectedBankAccount || "",
    }));
  };

  const validatePayment = () => {
    const amount = Number(
      paymentDraft.amount || 0
    );

    if (!paymentDraft.paymentMode) {
      toast.error("Please select payment mode");
      return false;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error(
        "Please enter a valid payment amount"
      );
      return false;
    }

    if (amount > remainingAmount) {
      toast.error(
        `Maximum payment allowed is ₹${formatMoney(
          remainingAmount
        )}`
      );
      return false;
    }

    if (
      paymentDraft.paymentMode ===
      PAYMENT_MODES.BANK_TRANSFER
    ) {
      if (!paymentDraft.bankAccount) {
        toast.error("Bank account is required");
        return false;
      }

      if (!paymentDraft.bankName) {
        toast.error("Bank name is required");
        return false;
      }

      if (!paymentDraft.transactionId) {
        toast.error(
          "Transaction ID is required"
        );
        return false;
      }
    }

    if (
      paymentDraft.paymentMode ===
        PAYMENT_MODES.UPI &&
      !paymentDraft.transactionId
    ) {
      toast.error(
        "Transaction ID is required"
      );
      return false;
    }

    return true;
  };

  const addPaymentTransaction = () => {
    if (!validatePayment()) return;

    const transaction = {
      id: createId(),
      paymentMode:
        paymentDraft.paymentMode,
      amount: Number(paymentDraft.amount),
      bankAccount:
        paymentDraft.bankAccount || "",
      bankName:
        paymentDraft.bankName || "",
      transactionId:
        paymentDraft.transactionId || "",
      notes: paymentDraft.notes || "",
    };

    const nextRemaining =
      remainingAmount - transaction.amount;

    setPaymentTransactions((previous) => [
      ...previous,
      transaction,
    ]);

    setPaymentDraft({
      ...emptyTransaction(
        PAYMENT_MODES.CASH
      ),
      amount:
        nextRemaining > 0
          ? String(nextRemaining)
          : "",
    });

    toast.success(
      "Payment transaction added"
    );
  };

  const removePaymentTransaction = (id) => {
    setPaymentTransactions(
      (previous) =>
        previous.filter(
          (item) => item.id !== id
        )
    );
  };

  const validateTotalWeight = () => {
    if (loanType !== "physical") {
      return true;
    }

    if (
      totalOriginalWeight >
      availableLockWeight
    ) {
      toast.error(
        `Weight exceeds the available lock weight of ${formatWeight(
          availableLockWeight
        )} g`
      );

      return false;
    }

    return true;
  };

  const validateItemWeight = (id, value) => {
    const weight = Number(value || 0);

    const otherWeight = items
      .filter((item) => item.id !== id)
      .reduce(
        (sum, item) =>
          sum + getItemOriginalWeight(item),
        0
      );

    const total = otherWeight + weight;

    if (
      weight > 0 &&
      total > availableLockWeight
    ) {
      toast.error(
        `Weight exceeds the available lock weight of ${formatWeight(
          availableLockWeight
        )} g`
      );

      return false;
    }

    return true;
  };

  const resetForm = () => {
    setCustomer(emptyCustomer());
    setCustomerQuery("");
    setCustomerSearchResults([]);
    setManualCustomerEntry(false);

    setLoanType("physical");
    setMetalType("gold");

    setStartDate(todayDate());
    setMaturityDate(oneYearFromToday());

    setInterestRate("");
    setNotes("");

    setSettings(null);
    setDigitalData(emptyDigital());

    setItems([]);
    setRowCount("");

    setPaymentTransactions([]);
    setPaymentDraft(
      emptyTransaction(
        PAYMENT_MODES.CASH
      )
    );
  };

  const handleSubmit = async () => {
    if (!customer?.id && !manualCustomerEntry) {
      toast.error("Please select a customer");
      return;
    }

    if (!startDate || !maturityDate) {
      toast.error(
        "Please select start and maturity dates"
      );
      return;
    }

    if (
      new Date(maturityDate) <=
      new Date(startDate)
    ) {
      toast.error(
        "Maturity date must be after start date"
      );
      return;
    }

    if (loanType === "physical") {
      if (!items.length) {
        toast.error(
          "Please add at least one item"
        );
        return;
      }

      for (
        let index = 0;
        index < items.length;
        index++
      ) {
        const item = items[index];

        if (!item.metalName.trim()) {
          toast.error(
            `Please enter metal name for item ${
              index + 1
            }`
          );
          return;
        }

        if (Number(item.weight || 0) <= 0) {
          toast.error(
            `Please enter weight for item ${
              index + 1
            }`
          );
          return;
        }

        if (
          !item.purityId &&
          !item.purity
        ) {
          toast.error(
            `Please select purity for item ${
              index + 1
            }`
          );
          return;
        }
      }

      if (!validateTotalWeight()) {
        return;
      }
    }

    if (!paymentTransactions.length) {
      toast.error(
        "Please add payment transaction"
      );
      return;
    }

    if (remainingAmount > 0) {
      toast.error(
        `Please add the remaining amount ₹${formatMoney(
          remainingAmount
        )}`
      );
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();

      formData.append(
        "customerId",
        String(customer.id)
      );

      formData.append(
        "customerName",
        customer.customerName || ""
      );

      formData.append(
        "loanType",
        loanType
      );

      formData.append(
        "metalType",
        metalType
      );

      formData.append(
        "startDate",
        startDate
      );

      formData.append(
        "maturityDate",
        maturityDate
      );

      formData.append(
        "interestRate",
        String(
          interestRate || 0
        )
      );

      formData.append(
        "ratePerGm",
        String(ratePerGm)
      );

      formData.append(
        "notes",
        notes || ""
      );

      const formattedItems =
        items.map((item) => ({
          metalName:
            item.metalName,
          quantity:
            getItemQuantity(item),
          weight:
            getItemOriginalWeight(item),
          purityId:
            item.purityId || null,
          purity:
            item.purity,
          stoneWeight:
            getItemStoneWeight(item),
          metalWeight:
            getItemMetalWeight(item),
          wastagePercent:
            Number(
              item.wastage || 0
            ),
          wastageWeight:
            getItemWastageWeight(item),
          deductionPercent:
            Number(
              item.deduction || 0
            ),
          deductionWeight:
            getItemDeductionWeight(item),
          netWeight:
            getItemNetWeight(item),
          totalWeight:
            getItemOriginalWeight(item),
          amount:
            getItemAmount(item),
          notes:
            item.notes,
        }));

      formData.append(
        "items",
        JSON.stringify(
          formattedItems
        )
      );

      formData.append(
        "paymentTransactions",
        JSON.stringify(
          paymentTransactions
        )
      );

      formData.append(
        "digitalData",
        JSON.stringify(
          digitalData
        )
      );

      const imageIndexes = [];

      items.forEach(
        (item, index) => {
          (item.images || []).forEach(
            (file) => {
              if (file instanceof File) {
                formData.append(
                  "itemImages",
                  file
                );

                imageIndexes.push(
                  index
                );
              }
            }
          );
        }
      );

      formData.append(
        "itemImageIndexes",
        JSON.stringify(
          imageIndexes
        )
      );

      const response = await fetch(
        GetbaseUrl_Url(
          "pawn-broking-create-loan"
        ),
        {
          method: "POST",
          headers: getToken()
            ? {
                Authorization: `Bearer ${getToken()}`,
              }
            : {},
          body: formData,
        }
      );

      const result =
        await response.json();

      if (
        !response.ok ||
        !result.success
      ) {
        throw new Error(
          result?.message ||
            "Failed to create pawn loan"
        );
      }

      toast.success(
        result.message ||
          "Pawn loan created successfully"
      );

      resetForm();
    } catch (error) {
      console.error(
        "Create pawn loan error:",
        error
      );

      toast.error(
        error?.message ||
          "Failed to create pawn loan"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openCamera = async (itemId) => {
    try {
      if (
        !navigator.mediaDevices
          ?.getUserMedia
      ) {
        toast.error(
          "Camera is not supported by this browser"
        );
        return;
      }

      const stream =
        await navigator.mediaDevices.getUserMedia(
          {
            video: {
              facingMode: {
                ideal: "environment",
              },
            },
            audio: false,
          }
        );

      streamRef.current = stream;

      setCameraItemId(itemId);
      setCameraOpen(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject =
            stream;

          videoRef.current
            .play()
            .catch(() => {});
        }
      }, 100);
    } catch (error) {
      if (
        error.name ===
        "NotAllowedError"
      ) {
        toast.error(
          "Camera permission was denied"
        );
      } else if (
        error.name ===
        "NotFoundError"
      ) {
        toast.error(
          "No camera found on this device"
        );
      } else {
        toast.error(
          "Unable to open camera"
        );
      }
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current
        .getTracks()
        .forEach((track) =>
          track.stop()
        );

      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject =
        null;
    }

    setCameraOpen(false);
    setCameraItemId(null);
  };

  const capturePhoto = () => {
    if (
      !videoRef.current ||
      !cameraItemId
    ) {
      return;
    }

    const video =
      videoRef.current;

    if (
      !video.videoWidth ||
      !video.videoHeight
    ) {
      toast.error(
        "Camera is not ready"
      );
      return;
    }

    const canvas =
      document.createElement(
        "canvas"
      );

    canvas.width =
      video.videoWidth;

    canvas.height =
      video.videoHeight;

    const context =
      canvas.getContext("2d");

    if (!context) {
      toast.error(
        "Unable to capture photo"
      );
      return;
    }

    context.drawImage(
      video,
      0,
      0,
      canvas.width,
      canvas.height
    );

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          toast.error(
            "Unable to capture photo"
          );
          return;
        }

        const file = new File(
          [blob],
          `pawn-photo-${Date.now()}.jpg`,
          {
            type: "image/jpeg",
          }
        );

        handleItemImageChange(
          cameraItemId,
          [file]
        );

        closeCamera();
      },
      "image/jpeg",
      0.9
    );
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current
          .getTracks()
          .forEach((track) =>
            track.stop()
          );
      }
    };
  }, []);

  return (
    <div className="min-h-screen p-3 pb-10 md:p-5">
      <div className="mx-auto max-w-[1600px]">
        <div className="mb-5">
          <h1 className="text-2xl font-bold text-green-800">
            Create Pawn Loan
          </h1>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
          <div className="space-y-5 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
            <div className="rounded-lg border bg-gray-50 p-1">
              <div className="grid grid-cols-2 gap-1">
                {LOAN_TYPES.map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    onClick={() =>
                      setLoanType(type.value)
                    }
                    className={`rounded-lg px-5 py-3 text-sm font-bold transition ${
                      loanType === type.value
                        ? "bg-green-800 text-white shadow"
                        : "bg-transparent text-gray-600 hover:bg-white"
                    }`}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Customer" required>
                <div className="relative">
                  <input
                    className={inputClass}
                    value={customerQuery}
                    onChange={(e) => {
                      setCustomerQuery(
                        e.target.value
                      );

                      if (customer.id) {
                        setCustomer(
                          emptyCustomer()
                        );
                      }
                    }}
                    placeholder="Search by name, phone number"
                  />

                  {customerSearchLoading && (
                    <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border bg-white px-3 py-2 text-xs shadow-lg">
                      <span className="flex items-center gap-1">
                        <Loader2
                          size={12}
                          className="animate-spin"
                        />
                        Looking up matches...
                      </span>
                    </div>
                  )}

                  {!customerSearchLoading &&
                    customerSearchResults.length >
                      0 && (
                      <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-xl border bg-white shadow-xl">
                        {customerSearchResults.map(
                          (user) => (
                            <button
                              key={user.id}
                              type="button"
                              onClick={() =>
                                handleCustomerSelect(
                                  user
                                )
                              }
                              className="flex w-full items-center justify-between gap-3 border-b px-3 py-2.5 text-left hover:bg-gray-50"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">
                                  {user.fullName ||
                                    "Customer"}
                                </p>

                                <p className="text-[11px] text-gray-500">
                                  {user.customerId ||
                                    "No Customer ID"}
                                </p>
                              </div>

                              <p className="text-xs text-gray-600">
                                {formatPhoneNumber(user) ||
                                  "No mobile"}
                              </p>
                            </button>
                          )
                        )}
                      </div>
                    )}
                </div>
              </Field>

              <Field label="Metal Type" required>
                <select
                  className={inputClass}
                  value={metalType}
                  onChange={(e) =>
                    setMetalType(
                      e.target.value
                    )
                  }
                >
                  {METAL_TYPES.map(
                    (option) => (
                      <option
                        key={option.value}
                        value={option.value}
                      >
                        {option.label}
                      </option>
                    )
                  )}
                </select>

                <p className="text-[11px] text-gray-500">
                  {settingsLoading ? (
                    <span className="flex items-center gap-1">
                      <Loader2
                        size={11}
                        className="animate-spin"
                      />
                      Loading rate...
                    </span>
                  ) : (
                    <>
                      Rate :{" "}
                      {ratePerGm
                        ? formatMoney(
                            ratePerGm
                          )
                        : "—"}
                    </>
                  )}
                </p>
              </Field>

              <Field label="Interest Rate">
                <input
                  className={inputClass}
                  value={
                    interestRate
                      ? `${interestRate}%`
                      : ""
                  }
                  onChange={(e) =>
                    setInterestRate(
                      e.target.value.replace(
                        "%",
                        ""
                      )
                    )
                  }
                  placeholder="From pawn broking settings"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Start Date" required>
                <input
                  type="date"
                  className={inputClass}
                  value={startDate}
                  onChange={(e) =>
                    setStartDate(
                      e.target.value
                    )
                  }
                />
              </Field>

              <Field
                label="Maturity Date"
                required
              >
                <input
                  type="date"
                  className={inputClass}
                  value={maturityDate}
                  onChange={(e) =>
                    setMaturityDate(
                      e.target.value
                    )
                  }
                />
              </Field>
            </div>

            {customer.id && (
              <div className="flex gap-8 border-t pt-4">
                <div>
                  <p className="text-xs text-gray-500">
                    Customer Name
                  </p>

                  <p className="text-sm font-bold">
                    {customer.customerName}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">
                    Phone Number
                  </p>

                  <p className="text-sm font-bold">
                    {formatPhoneNumber(customer)}
                  </p>
                </div>
              </div>
            )}

            {customer.id && (
              <div className="border-t pt-4">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-green-800">
                    Customer Details
                  </h2>

                  {digitalLoading && (
                    <Loader2
                      size={16}
                      className="animate-spin text-green-700"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <Field label="Wallet Balance">
                    <input
                      type="text"
                      readOnly
                      value={`₹ ${formatMoney(
                        digitalData.walletBalance
                      )}`}
                      className={readonlyClass}
                    />
                  </Field>

                  <Field label="Gold Savings">
                    <input
                      type="text"
                      readOnly
                      value={`${formatWeight(
                        digitalData.goldSavings
                      )} g`}
                      className={readonlyClass}
                    />
                  </Field>

                  <Field label="Silver Savings">
                    <input
                      type="text"
                      readOnly
                      value={`${formatWeight(
                        digitalData.silverSavings
                      )} g`}
                      className={readonlyClass}
                    />
                  </Field>

                  <Field label="Available Lock Weight">
                    <input
                      type="text"
                      readOnly
                      value={`${formatWeight(
                        availableLockWeight
                      )} g`}
                      className={`${readonlyClass} ${
                        totalOriginalWeight >
                        availableLockWeight
                          ? "border-red-500 bg-red-50 text-red-700"
                          : ""
                      }`}
                    />

                    {totalOriginalWeight >
                      availableLockWeight && (
                      <p className="text-[11px] font-semibold text-red-600">
                        Weight exceeds available lock weight
                      </p>
                    )}
                  </Field>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-lg border bg-gray-50 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-600">
                        Gold Savings Value
                      </span>

                      <span className="text-sm font-bold text-gray-800">
                        ₹
                        {formatMoney(
                          digitalData.goldSavingsAmount
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg border bg-gray-50 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-600">
                        Silver Savings Value
                      </span>

                      <span className="text-sm font-bold text-gray-800">
                        ₹
                        {formatMoney(
                          digitalData.silverSavingsAmount
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {loanType === "physical" && (
              <>
                <div className="flex items-center justify-between border-b px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-gray-600">
                      Enter the no of rows:
                    </span>

                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={rowCount}
                      onChange={(e) =>
                        createItemRows(
                          e.target.value
                        )
                      }
                      className="h-8 w-16 rounded-md border px-2 text-center text-sm focus:border-green-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-gray-500">
                      Available Lock Weight:
                    </span>

                    <span className="font-bold text-blue-700">
                      {formatWeight(
                        availableLockWeight
                      )}{" "}
                      g
                    </span>

                    <span className="text-gray-500">
                      {items.length
                        ? `1–${items.length} of ${items.length}`
                        : "0 rows"}
                    </span>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="overflow-hidden rounded-lg border">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[1500px] text-left text-sm">
                        <thead className="bg-green-700 text-xs font-semibold text-white">
                          <tr>
                            <th className="px-3 py-3 text-center">
                              No.
                            </th>
                            <th className="px-3 py-3">
                              Metal Name
                            </th>
                            <th className="px-3 py-3">
                              Quantity
                            </th>
                            <th className="px-3 py-3">
                              Weight (gm)
                            </th>
                            <th className="px-3 py-3">
                              Purity
                            </th>
                            <th className="px-3 py-3">
                              Photo
                            </th>
                            <th className="px-3 py-3">
                              Wastage (%)
                              <div className="text-[10px]">
                                Weight (gm)
                              </div>
                            </th>
                            <th className="px-3 py-3">
                              Deduction (%)
                              <div className="text-[10px]">
                                Weight (gm)
                              </div>
                            </th>
                            <th className="px-3 py-3">
                              Stone Weight
                              <div className="text-[10px]">
                                (gm)
                              </div>
                            </th>
                            <th className="px-3 py-3">
                              Metal Weight
                              <div className="text-[10px]">
                                (gm)
                              </div>
                            </th>
                            <th className="px-3 py-3">
                              Net Weight
                              <div className="text-[10px]">
                                (gm)
                              </div>
                            </th>
                            <th className="px-3 py-3">
                              Amount
                              <div className="text-[10px]">
                                (₹)
                              </div>
                            </th>
                            <th className="px-3 py-3">
                              Notes
                            </th>
                            <th className="px-3 py-3 text-center">
                              Remove
                            </th>
                          </tr>
                        </thead>

                        <tbody className="divide-y">
                          {items.map(
                            (
                              item,
                              index
                            ) => {
                              const stoneWeight =
                                getItemStoneWeight(
                                  item
                                );

                              const metalWeight =
                                getItemMetalWeight(
                                  item
                                );

                              const wastageWeight =
                                getItemWastageWeight(
                                  item
                                );

                              const deductionWeight =
                                getItemDeductionWeight(
                                  item
                                );

                              const netWeight =
                                getItemNetWeight(
                                  item
                                );

                              const amount =
                                getItemAmount(
                                  item
                                );

                              return (
                                <tr
                                  key={
                                    item.id
                                  }
                                  className="align-top hover:bg-gray-50"
                                >
                                  <td className="px-3 py-3 text-center font-semibold">
                                    {index +
                                      1}
                                  </td>

                                  <td className="px-3 py-3">
                                    <input
                                      className={`${inputClass} w-36`}
                                      value={
                                        item.metalName
                                      }
                                      onChange={(
                                        e
                                      ) =>
                                        updateItem(
                                          item.id,
                                          "metalName",
                                          e.target
                                            .value
                                        )
                                      }
                                      placeholder="e.g. Chain"
                                    />
                                  </td>

                                  <td className="px-3 py-3">
                                    <input
                                      type="number"
                                      min="1"
                                      step="1"
                                      className={`${inputClass} w-24`}
                                      value={
                                        item.quantity
                                      }
                                      onChange={(
                                        e
                                      ) =>
                                        updateItem(
                                          item.id,
                                          "quantity",
                                          e.target
                                            .value
                                        )
                                      }
                                    />
                                  </td>

                                  <td className="px-3 py-3">
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.001"
                                      className={`${inputClass} w-32 ${
                                        Number(
                                          item.weight ||
                                            0
                                        ) +
                                          items
                                            .filter(
                                              (
                                                row
                                              ) =>
                                                row.id !==
                                                item.id
                                            )
                                            .reduce(
                                              (
                                                sum,
                                                row
                                              ) =>
                                                sum +
                                                getItemOriginalWeight(
                                                  row
                                                ),
                                              0
                                            ) >
                                        availableLockWeight
                                          ? "border-red-500 bg-red-50"
                                          : ""
                                      }`}
                                      value={
                                        item.weight
                                      }
                                      onChange={(
                                        e
                                      ) => {
                                        const value =
                                          e.target
                                            .value;

                                        if (
                                          validateItemWeight(
                                            item.id,
                                            value
                                          )
                                        ) {
                                          updateItem(
                                            item.id,
                                            "weight",
                                            value
                                          );
                                        }
                                      }}
                                      placeholder="0.000"
                                    />

                                    {totalOriginalWeight >
                                      availableLockWeight && (
                                      <p className="mt-1 text-[10px] font-semibold text-red-600">
                                        Weight exceeds available lock weight
                                      </p>
                                    )}
                                  </td>

                                  <td className="px-3 py-3">
                                    <select
                                      value={
                                        item.purityId ||
                                        ""
                                      }
                                      onChange={(
                                        e
                                      ) => {
                                        const id =
                                          e.target
                                            .value;

                                        const purity =
                                          purities.find(
                                            (
                                              p
                                            ) =>
                                              String(
                                                p.id
                                              ) ===
                                              id
                                          );

                                        setItems(
                                          (
                                            previous
                                          ) =>
                                            previous.map(
                                              (
                                                row
                                              ) =>
                                                row.id ===
                                                item.id
                                                  ? {
                                                      ...row,
                                                      purityId:
                                                        id,
                                                      purity:
                                                        purity?.purityName ||
                                                        "",
                                                      purityValue:
                                                        purity?.purityValue ||
                                                        0,
                                                    }
                                                  : row
                                            )
                                        );
                                      }}
                                      disabled={
                                        purityLoading ||
                                        !metalType
                                      }
                                      className="w-32 rounded-md border px-2 py-2"
                                    >
                                      <option value="">
                                        {purityLoading
                                          ? "Loading..."
                                          : "Select Purity"}
                                      </option>

                                      {purities.map(
                                        (
                                          purity
                                        ) => (
                                          <option
                                            key={
                                              purity.id
                                            }
                                            value={String(
                                              purity.id
                                            )}
                                          >
                                            {
                                              purity.purityName
                                            }
                                          </option>
                                        )
                                      )}
                                    </select>
                                  </td>

                                  <td className="px-3 py-3">
                                    <div className="flex w-36 flex-col gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openCamera(
                                            item.id
                                          )
                                        }
                                        className="flex items-center justify-center gap-2 rounded-lg border border-purple-300 bg-purple-50 px-2 py-2 text-xs font-semibold text-purple-700"
                                      >
                                        <Camera
                                          size={
                                            16
                                          }
                                        />
                                        Take Photo
                                      </button>

                                      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border bg-gray-50 px-2 py-2 text-xs font-semibold text-gray-600">
                                        <ImageIcon
                                          size={
                                            16
                                          }
                                        />
                                        Upload Photo

                                        <input
                                          type="file"
                                          accept="image/*"
                                          multiple
                                          className="hidden"
                                          onChange={(
                                            e
                                          ) => {
                                            handleItemImageChange(
                                              item.id,
                                              e.target
                                                .files
                                            );

                                            e.target.value =
                                              "";
                                          }}
                                        />
                                      </label>

                                      {item
                                        .images
                                        ?.length >
                                        0 && (
                                        <p className="text-center text-[10px] font-medium text-green-700">
                                          {
                                            item
                                              .images
                                              .length
                                          }{" "}
                                          photo
                                          {item
                                            .images
                                            .length >
                                          1
                                            ? "s"
                                            : ""}{" "}
                                          selected
                                        </p>
                                      )}
                                    </div>
                                  </td>

                                  <td className="px-3 py-3">
                                    <div className="relative">
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        className={`${inputClass} w-28 pr-7`}
                                        value={
                                          item.wastage
                                        }
                                        onChange={(
                                          e
                                        ) =>
                                          updateItem(
                                            item.id,
                                            "wastage",
                                            e.target
                                              .value
                                          )
                                        }
                                      />

                                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                                        %
                                      </span>
                                    </div>

                                    <p className="mt-1 text-[10px] text-gray-400">
                                      -
                                      {formatWeight(
                                        wastageWeight
                                      )}
                                    </p>
                                  </td>

                                  <td className="px-3 py-3">
                                    <div className="relative">
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        className={`${inputClass} w-28 pr-7`}
                                        value={
                                          item.deduction
                                        }
                                        onChange={(
                                          e
                                        ) =>
                                          updateItem(
                                            item.id,
                                            "deduction",
                                            e.target
                                              .value
                                          )
                                        }
                                      />

                                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                                        %
                                      </span>
                                    </div>

                                    <p className="mt-1 text-[10px] text-gray-400">
                                      -
                                      {formatWeight(
                                        deductionWeight
                                      )}
                                    </p>
                                  </td>

                                  <td className="px-3 py-3 text-right font-semibold">
                                    {formatWeight(
                                      stoneWeight
                                    )}
                                  </td>

                                  <td className="px-3 py-3 text-right font-semibold">
                                    {formatWeight(
                                      metalWeight
                                    )}
                                  </td>

                                  <td className="px-3 py-3 text-right font-bold text-green-700">
                                    {formatWeight(
                                      netWeight
                                    )}
                                  </td>

                                  <td className="px-3 py-3 text-right font-bold">
                                    {formatMoney(
                                      amount
                                    )}
                                  </td>

                                  <td className="px-3 py-3">
                                    <input
                                      className={`${inputClass} w-36`}
                                      value={
                                        item.notes
                                      }
                                      onChange={(
                                        e
                                      ) =>
                                        updateItem(
                                          item.id,
                                          "notes",
                                          e.target
                                            .value
                                        )
                                      }
                                      placeholder="Notes"
                                    />
                                  </td>

                                  <td className="px-3 py-3 text-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        removeItem(
                                          item.id
                                        )
                                      }
                                      className="text-red-600"
                                    >
                                      <Trash2
                                        size={
                                          15
                                        }
                                      />
                                    </button>
                                  </td>
                                </tr>
                              );
                            }
                          )}
                        </tbody>

                        <tfoot>
                          <tr className="border-t bg-gray-50 font-bold">
                            <td
                              colSpan={3}
                              className="px-3 py-3"
                            >
                              Total
                            </td>

                            <td className="px-3 py-3 text-right">
                              {formatWeight(
                                totalOriginalWeight
                              )}
                            </td>

                            <td />
                            <td />

                            <td className="px-3 py-3 text-right">
                              {formatWeight(
                                totalWastageWeight
                              )}
                            </td>

                            <td className="px-3 py-3 text-right">
                              {formatWeight(
                                totalDeductionWeight
                              )}
                            </td>

                            <td className="px-3 py-3 text-right">
                              {formatWeight(
                                totalStoneWeight
                              )}
                            </td>

                            <td className="px-3 py-3 text-right">
                              {formatWeight(
                                totalMetalWeight
                              )}
                            </td>

                            <td className="px-3 py-3 text-right text-green-700">
                              {formatWeight(
                                totalNetWeight
                              )}
                            </td>

                            <td className="px-3 py-3 text-right">
                              {formatMoney(
                                totalLoanAmount
                              )}
                            </td>

                            <td />
                            <td />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}

            <Field label="Notes" required>
              <textarea
                rows={3}
                className={`${inputClass} h-auto resize-none py-2`}
                value={notes}
                onChange={(e) =>
                  setNotes(e.target.value)
                }
                placeholder="Notes"
              />
            </Field>

            <div className="rounded-lg border">
              <div className="border-b px-5 py-3">
                <h2 className="text-sm font-bold">
                  Payment Transaction
                </h2>

                <p className="text-[11px] text-gray-400">
                  Add one or more payment transactions
                </p>
              </div>

              <div className="space-y-5 p-5">
                <Field
                  label="Payment Mode"
                  required
                >
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                    <PaymentModeButton
                      active={
                        paymentDraft.paymentMode ===
                        PAYMENT_MODES.CASH
                      }
                      icon={
                        <Banknote size={17} />
                      }
                      label="Cash"
                      onClick={() =>
                        changePaymentMode(
                          PAYMENT_MODES.CASH
                        )
                      }
                    />

                    <PaymentModeButton
                      active={
                        paymentDraft.paymentMode ===
                        PAYMENT_MODES.BANK_TRANSFER
                      }
                      icon={
                        <Wallet size={17} />
                      }
                      label="Bank Transfer"
                      onClick={() =>
                        changePaymentMode(
                          PAYMENT_MODES.BANK_TRANSFER
                        )
                      }
                    />

                    <PaymentModeButton
                      active={
                        paymentDraft.paymentMode ===
                        PAYMENT_MODES.UPI
                      }
                      icon={
                        <Wallet size={17} />
                      }
                      label="UPI"
                      onClick={() =>
                        changePaymentMode(
                          PAYMENT_MODES.UPI
                        )
                      }
                    />
                  </div>
                </Field>

                {paymentDraft.paymentMode ===
                  PAYMENT_MODES.CASH && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Field
                      label="Amount"
                      required
                    >
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2">
                          ₹
                        </span>

                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          max={
                            remainingAmount ||
                            undefined
                          }
                          className={`${inputClass} pl-8`}
                          value={
                            paymentDraft.amount
                          }
                          onChange={(e) =>
                            updatePaymentDraft(
                              "amount",
                              e.target.value
                            )
                          }
                        />
                      </div>
                    </Field>

                    <Field label="Notes">
                      <input
                        className={
                          inputClass
                        }
                        value={
                          paymentDraft.notes
                        }
                        onChange={(e) =>
                          updatePaymentDraft(
                            "notes",
                            e.target.value
                          )
                        }
                        placeholder="Notes"
                      />
                    </Field>
                  </div>
                )}

                {paymentDraft.paymentMode ===
                  PAYMENT_MODES.BANK_TRANSFER && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Field
                      label="Bank Account"
                      required
                    >
                      <select
                        className={
                          inputClass
                        }
                        value={
                          paymentDraft.bankAccount
                        }
                        disabled={
                          posLoading
                        }
                        onChange={(e) =>
                          handleBankAccountChange(
                            e.target.value
                          )
                        }
                      >
                        <option value="">
                          {posLoading
                            ? "Loading..."
                            : "Choose Bank Account"}
                        </option>

                        {posBanks.map(
                          (bank) => (
                            <option
                              key={
                                bank.id
                              }
                              value={
                                bank.posMachineName ||
                                ""
                              }
                            >
                              {bank.posMachineName ||
                                ""}
                            </option>
                          )
                        )}
                      </select>
                    </Field>

                    <Field
                      label="Bank Name"
                      required
                    >
                      <input
                        className={
                          readonlyClass
                        }
                        readOnly
                        value={
                          paymentDraft.bankName
                        }
                        placeholder="Auto filled"
                      />
                    </Field>

                    <Field
                      label="Amount"
                      required
                    >
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2">
                          ₹
                        </span>

                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          max={
                            remainingAmount ||
                            undefined
                          }
                          className={`${inputClass} pl-8`}
                          value={
                            paymentDraft.amount
                          }
                          onChange={(e) =>
                            updatePaymentDraft(
                              "amount",
                              e.target.value
                            )
                          }
                        />
                      </div>
                    </Field>

                    <Field
                      label="Transaction ID"
                      required
                    >
                      <input
                        className={
                          inputClass
                        }
                        value={
                          paymentDraft.transactionId
                        }
                        onChange={(e) =>
                          updatePaymentDraft(
                            "transactionId",
                            e.target.value
                          )
                        }
                        placeholder="Transaction ID"
                      />
                    </Field>

                    <div className="md:col-span-2">
                      <Field label="Notes">
                        <input
                          className={
                            inputClass
                          }
                          value={
                            paymentDraft.notes
                          }
                          onChange={(e) =>
                            updatePaymentDraft(
                              "notes",
                              e.target.value
                            )
                          }
                          placeholder="Notes"
                        />
                      </Field>
                    </div>
                  </div>
                )}

                {paymentDraft.paymentMode ===
                  PAYMENT_MODES.UPI && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Field
                      label="Amount"
                      required
                    >
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2">
                          ₹
                        </span>

                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          max={
                            remainingAmount ||
                            undefined
                          }
                          className={`${inputClass} pl-8`}
                          value={
                            paymentDraft.amount
                          }
                          onChange={(e) =>
                            updatePaymentDraft(
                              "amount",
                              e.target.value
                            )
                          }
                        />
                      </div>
                    </Field>

                    <Field
                      label="Transaction ID"
                      required
                    >
                      <input
                        className={
                          inputClass
                        }
                        value={
                          paymentDraft.transactionId
                        }
                        onChange={(e) =>
                          updatePaymentDraft(
                            "transactionId",
                            e.target.value
                          )
                        }
                        placeholder="Transaction ID"
                      />
                    </Field>

                    <div className="md:col-span-2">
                      <Field label="Notes">
                        <input
                          className={
                            inputClass
                          }
                          value={
                            paymentDraft.notes
                          }
                          onChange={(e) =>
                            updatePaymentDraft(
                              "notes",
                              e.target.value
                            )
                          }
                          placeholder="Notes"
                        />
                      </Field>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-blue-800">
                      Remaining to add
                    </span>

                    <span className="font-bold text-blue-900">
                      ₹
                      {formatMoney(
                        remainingAmount
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={
                      addPaymentTransaction
                    }
                    disabled={
                      !totalLoanAmount ||
                      currentDraftAmount <= 0 ||
                      currentDraftAmount >
                        remainingAmount
                    }
                    className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus size={17} />
                    Add Payment Transaction
                  </button>
                </div>

                {paymentTransactions.length >
                  0 && (
                  <div className="overflow-hidden rounded-lg border">
                    <div className="border-b bg-gray-50 px-4 py-3">
                      <h3 className="text-sm font-bold text-gray-700">
                        Added Payment Transactions
                      </h3>
                    </div>

                    <div className="divide-y">
                      {paymentTransactions.map(
                        (
                          payment,
                          index
                        ) => (
                          <div
                            key={
                              payment.id
                            }
                            className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-gray-500">
                                  #
                                  {index +
                                    1}
                                </span>

                                <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold uppercase text-green-800">
                                  {
                                    payment.paymentMode
                                  }
                                </span>
                              </div>

                              <div className="mt-2 text-sm">
                                Amount:{" "}
                                <span className="font-bold">
                                  ₹
                                  {formatMoney(
                                    payment.amount
                                  )}
                                </span>
                              </div>

                              {payment.bankAccount && (
                                <div className="text-xs text-gray-500">
                                  Bank Account:{" "}
                                  {
                                    payment.bankAccount
                                  }
                                </div>
                              )}

                              {payment.bankName && (
                                <div className="text-xs text-gray-500">
                                  Bank:{" "}
                                  {
                                    payment.bankName
                                  }
                                </div>
                              )}

                              {payment.transactionId && (
                                <div className="text-xs text-gray-500">
                                  Transaction ID:{" "}
                                  {
                                    payment.transactionId
                                  }
                                </div>
                              )}

                              {payment.notes && (
                                <div className="text-xs text-gray-500">
                                  Notes:{" "}
                                  {
                                    payment.notes
                                  }
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                removePaymentTransaction(
                                  payment.id
                                )
                              }
                              className="flex items-center justify-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600"
                            >
                              <Trash2
                                size={14}
                              />
                              Remove
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="xl:sticky xl:top-4 xl:h-fit">
            <div className="overflow-hidden rounded-lg border border-gray-300 bg-white shadow-md">
              <div className="bg-gray-50 px-5 py-3">
                <h2 className="text-base font-bold">
                  Order Summary
                </h2>
              </div>

              <div className="divide-y">
                <SummaryRow
                  label="Customer"
                  value={
                    customer.customerName ||
                    "—"
                  }
                />

                <SummaryRow
                  label="Loan Type"
                  value={
                    loanType ===
                    "physical"
                      ? "Physical"
                      : "Digital"
                  }
                />

                <SummaryRow
                  label="Metal Type"
                  value={
                    METAL_TYPES.find(
                      (item) =>
                        item.value ===
                        metalType
                    )?.label ||
                    "—"
                  }
                />

                {loanType === "physical" && (
                  <>
                    <SummaryRow
                      label="Items"
                      value={
                        items.length
                          ? `${items.length} Item${
                              items.length >
                              1
                                ? "s"
                                : ""
                            }`
                          : "—"
                      }
                    />

                    <SummaryRow
                      label="Original Weight"
                      value={
                        totalOriginalWeight
                          ? `${formatWeight(
                              totalOriginalWeight
                            )} g`
                          : "—"
                      }
                    />

                    <SummaryRow
                      label="Stone / Other Weight"
                      value={
                        totalStoneWeight
                          ? `${formatWeight(
                              totalStoneWeight
                            )} g`
                          : "—"
                      }
                    />

                    <SummaryRow
                      label="Metal Weight"
                      value={
                        totalMetalWeight
                          ? `${formatWeight(
                              totalMetalWeight
                            )} g`
                          : "—"
                      }
                    />

                    <SummaryRow
                      label="Wastage"
                      value={`-${formatWeight(
                        totalWastageWeight
                      )} g`}
                    />

                    <SummaryRow
                      label="Deduction"
                      value={`-${formatWeight(
                        totalDeductionWeight
                      )} g`}
                    />

                    <SummaryRow
                      label="Net Weight"
                      value={
                        totalNetWeight
                          ? `${formatWeight(
                              totalNetWeight
                            )} g`
                          : "—"
                      }
                    />
                  </>
                )}

                {loanType === "digital" && (
                  <>
                    <SummaryRow
                      label="Wallet Balance"
                      value={`₹${formatMoney(
                        digitalData.walletBalance
                      )}`}
                    />

                    <SummaryRow
                      label="Gold Savings"
                      value={`${formatWeight(
                        digitalData.goldSavings
                      )} g`}
                    />

                    <SummaryRow
                      label="Silver Savings"
                      value={`${formatWeight(
                        digitalData.silverSavings
                      )} g`}
                    />

                    <SummaryRow
                      label="Security Lock Weight"
                      value={`${formatWeight(
                        digitalData.securityLockWeight
                      )} g`}
                    />

                    <SummaryRow
                      label="Available Lock Weight"
                      value={`${formatWeight(
                        availableLockWeight
                      )} g`}
                    />
                  </>
                )}

                <SummaryRow
                  label="Rate"
                  value={
                    ratePerGm
                      ? `₹${formatMoney(
                          ratePerGm
                        )}`
                      : "—"
                  }
                />

                <SummaryRow
                  label="Interest Rate"
                  value={
                    interestRate
                      ? `${interestRate}%`
                      : "—"
                  }
                />

                <div className="bg-green-50 px-5 py-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-green-900">
                      Total Loan Amount
                    </span>

                    <span className="text-lg font-extrabold text-green-900">
                      ₹
                      {formatMoney(
                        totalLoanAmount
                      )}
                    </span>
                  </div>
                </div>

                <SummaryRow
                  label="Remaining to Add"
                  value={`₹${formatMoney(
                    remainingAmount
                  )}`}
                />

                {paymentTransactions.length >
                  0 && (
                  <div className="px-5 py-4">
                    <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-500">
                      Payment Breakdown
                    </p>

                    <div className="space-y-2">
                      {paymentTransactions.map(
                        (
                          payment,
                          index
                        ) => (
                          <div
                            key={
                              payment.id
                            }
                            className="flex items-center justify-between text-sm"
                          >
                            <span className="capitalize text-gray-600">
                              {index +
                                1}
                              .{" "}
                              {
                                payment.paymentMode
                              }
                            </span>

                            <span className="font-semibold">
                              ₹
                              {formatMoney(
                                payment.amount
                              )}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4">
                <button
                  type="button"
                  onClick={
                    handleSubmit
                  }
                  disabled={
                    submitting ||
                    (loanType ===
                      "physical" &&
                      (!items.length ||
                        totalOriginalWeight >
                          availableLockWeight)) ||
                    remainingAmount > 0 ||
                    !paymentTransactions.length
                  }
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-green-800 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2
                        size={17}
                        className="animate-spin"
                      />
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

      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="font-bold">
                Take Photo
              </h2>

              <button
                type="button"
                onClick={
                  closeCamera
                }
                className="text-sm font-semibold text-red-600"
              >
                Close
              </button>
            </div>

            <div className="bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-auto w-full"
              />
            </div>

            <div className="flex justify-center gap-3 p-4">
              <button
                type="button"
                onClick={
                  capturePhoto
                }
                className="flex items-center gap-2 rounded-lg bg-green-700 px-5 py-2.5 text-sm font-semibold text-white"
              >
                <Camera size={17} />
                Capture
              </button>

              <button
                type="button"
                onClick={
                  closeCamera
                }
                className="rounded-lg border px-5 py-2.5 text-sm font-semibold text-gray-600"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}