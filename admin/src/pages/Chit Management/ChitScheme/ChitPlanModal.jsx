import { useEffect, useState, useRef } from "react";
import { X, Plus, Trash2, Upload, ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../../api/Urls";
import ToggleSwitch from "../../../components/ui/ToggleSwitch";
import SearchableSelect from "../../../components/ui/SearchableSelect";
import RichTextEditor from "../../../components/ui/RichTextEditor";
import { getDeviceDiagnosticsInfo } from "../../../utils/deviceInfo";

// ========================================
// CONSTANTS
// ========================================

const BENEFIT_TYPES = {
  WASTAGE_MAKING: "wastage_making",
  FIRST_LAST: "first_last",
  DAYS_INTEREST: "days_interest",
};

const MAX_INTEREST_DAYS = 330;

const MAX_CHARGE_DURATION = 11;

const emptyFrequencyBlock = () => ({
  enabled: false,
  customAmount: false,
  paymentMethod: "all",
  duration: "",
  amounts: [""],
  minAmount: "",
  maxAmount: "",
});

const emptyChargeRow = () => ({
  duration: "",
  percentage: "",
});

const emptyDaysRow = () => ({
  fromDay: "",
  toDay: "",
  percentage: "",
});

const createDefaultForm = () => ({
  planType: "",
  planName: "",

  metalType: "",
  purity: "",

  isPersonal: "1",
  isNominee: "1",
  personalChitType: "",
  nomineeChitType: "",

  // Apply Benefits

  applyOnWastage: false,
  applyNoMakingCharges: false,

  benefitConfig: {
    wastage: [emptyChargeRow()],
    makingCharges: [emptyChargeRow()],

    firstLast: {
      position: "first",
      dueCount: "",
    },

    daysInterest: [emptyDaysRow()],
  },

  planFrequencyType: "recurring",

  frequencyAmounts: {
    daily: emptyFrequencyBlock(),
    weekly: emptyFrequencyBlock(),
    monthly: emptyFrequencyBlock(),

    flexible: {
      ...emptyFrequencyBlock(),
      enabled: true,
    },

    onetime: {
      ...emptyFrequencyBlock(),
      enabled: true,
    },
  },

  pastDueCountLimit: "",
  advanceDueCountLimit: "",

  description: "",
  benefits: "",

  giftEnabled: false,
  giftMandatory: false,
  giftId: "",

  giftVoucherEnabled: false,
  giftVoucherId: "",

  offerEnabled: false,
  offerProductId: "",

  image: null,

  status: "0",
});

const toNumber = (value) => {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

// ========================================
// DAYS WISE INTEREST VALIDATION
// ========================================

const getDaysInterestErrors = (rows) => {
  const errors = rows.map(() => "");
  const ranges = [];

  rows.forEach((row, index) => {
    const from = toNumber(row.fromDay);
    const to = toNumber(row.toDay);

    // Row not filled yet
    if (from === null && to === null) {
      return;
    }

    if (from === null || to === null) {
      errors[index] = "Start day and to day are required.";
      return;
    }

    if (from < 1) {
      errors[index] = "Start day must be 1 or more.";
      return;
    }

    if (to < from) {
      errors[index] = "To day cannot be less than start day.";
      return;
    }

    if (from > MAX_INTEREST_DAYS || to > MAX_INTEREST_DAYS) {
      errors[index] = `Days cannot go beyond ${MAX_INTEREST_DAYS}.`;
      return;
    }

    const clash = ranges.find((range) => from <= range.to && to >= range.from);

    if (clash) {
      errors[index] = `Overlaps with ${clash.from} - ${clash.to}.`;
      return;
    }

    ranges.push({ from, to });
  });

  return errors;
};

export default function ChitPlanModal({
  open,
  onClose,
  isEdit,
  data,
  onSuccess,

  giftOptions = [],
  giftVoucherOptions = [],
  offerProductOptions = [],
}) {
  const navigate = useNavigate();

  const [formData, setFormData] = useState(createDefaultForm);
  const [purityOptions, setPurityOptions] = useState([]);
  const [purityLoading, setPurityLoading] = useState(false);

  const fileInputRef = useRef(null);

  const [submitLoading, setSubmitLoading] = useState(false);

  const formatPurityLabel = (purityItem) => {
    const name = String(
      purityItem?.purityName || purityItem?.karatLabel || "",
    ).trim();
    const formattedName = /\d+k/i.test(name) ? name.replace(/k/gi, "k") : name;
    const purityValue = purityItem?.purityValue;

    if (
      purityValue === null ||
      purityValue === undefined ||
      purityValue === ""
    ) {
      return formattedName || "Select purity";
    }

    return `${formattedName} (${Number(purityValue).toFixed(2)}%)`;
  };

  // ========================================
  // PURITY LIST
  // ========================================

  useEffect(() => {
    if (!open) return;

    let active = true;
    setPurityLoading(true);

    (async () => {
      try {
        const token = localStorage.getItem("token");
        const res = await fetch(GetbaseUrl_Url("purity-list"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            metalType: formData.metalType || "",
            status: "active",
          }),
        });

        if (!res.ok) {
          throw new Error("Failed to load purity list");
        }

        const json = await res.json();
        const list = Array.isArray(json)
          ? json
          : Array.isArray(json?.data)
            ? json.data
            : [];
        const activePurities = list.filter((item) => {
          const itemMetal = String(item?.metalType || "").toLowerCase();
          const itemStatus = String(item?.status || "").toLowerCase();
          return (
            itemMetal === String(formData.metalType || "").toLowerCase() &&
            itemStatus === "active"
          );
        });

        if (!active) return;

        const sorted = [...activePurities].sort((a, b) => {
          const aOrder = Number(a?.sortOrder ?? Number.MAX_SAFE_INTEGER);
          const bOrder = Number(b?.sortOrder ?? Number.MAX_SAFE_INTEGER);
          return aOrder - bOrder;
        });

        setPurityOptions(sorted);

        setFormData((prev) => {
          if (
            String(prev.metalType || "").toLowerCase() !==
            String(formData.metalType || "").toLowerCase()
          ) {
            return prev;
          }

          const currentPurity = String(prev.purity ?? "").trim();

          if (!currentPurity) {
            const nextPurity = sorted[0]?.purityName || "";

            if (nextPurity === prev.purity) {
              return prev;
            }

            return {
              ...prev,
              purity: nextPurity,
            };
          }

          const currentPurityNumber = Number(currentPurity);

          const matchingPurity = sorted.find((entry) => {
            const purityName = String(entry?.purityName ?? "").trim();

            const karatLabel = String(entry?.karatLabel ?? "").trim();

            const purityValue = Number(entry?.purityValue);

            if (
              purityName &&
              purityName.toLowerCase() === currentPurity.toLowerCase()
            ) {
              return true;
            }

            if (
              karatLabel &&
              karatLabel.toLowerCase() === currentPurity.toLowerCase()
            ) {
              return true;
            }

            if (
              Number.isFinite(currentPurityNumber) &&
              Number.isFinite(purityValue) &&
              currentPurityNumber === purityValue
            ) {
              return true;
            }

            return false;
          });

          if (matchingPurity) {
            const nextPurity =
              matchingPurity.purityName || matchingPurity.karatLabel || "";

            if (nextPurity === prev.purity) {
              return prev;
            }

            return {
              ...prev,
              purity: nextPurity,
            };
          }

          return prev;
        });
      } catch {
        if (!active) return;
        setPurityOptions([]);
      } finally {
        if (active) setPurityLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open, formData.metalType]);

  // ========================================
  // LOAD FORM
  // ========================================

  useEffect(() => {
    if (!open) {
      return;
    }

    // ----------------------------------------
    // ADD
    // ----------------------------------------

    if (!data) {
      setFormData(createDefaultForm());
      return;
    }

    // ----------------------------------------
    // EDIT
    // ----------------------------------------

    const frequency = data.frequencyAmounts || {};

    let frequencyType = "recurring";

    if (Array.isArray(data.planFrequency)) {
      if (data.planFrequency.includes("flexible")) {
        frequencyType = "flexible";
      } else if (data.planFrequency.includes("onetime")) {
        frequencyType = "onetime";
      }
    }

    // ----------------------------------------
    // Convert recurring block
    // ----------------------------------------

    const convertRecurringBlock = (key) => {
      const apiBlock = frequency[key];

      if (!apiBlock) {
        return emptyFrequencyBlock();
      }

      // API may return array format
      if (Array.isArray(apiBlock)) {
        const first = apiBlock[0] || {};

        return {
          enabled: true,

          customAmount: Boolean(first.customAmount),

          paymentMethod: first.paymentMethod || "automatic",

          duration: String(first.duration ?? ""),

          amounts:
            apiBlock.length > 0
              ? apiBlock.map((item) => String(item.amount ?? ""))
              : [""],

          minAmount: String(first.minAmount ?? ""),

          maxAmount: String(first.maxAmount ?? ""),
        };
      }

      // API object format
      return {
        enabled: apiBlock.enabled ?? true,

        customAmount: Boolean(apiBlock.customAmount),

        paymentMethod: apiBlock.paymentMethod || "automatic",

        duration: String(apiBlock.duration ?? ""),

        amounts: Array.isArray(apiBlock.amounts)
          ? apiBlock.amounts.map((amount) => String(amount))
          : [""],

        minAmount: String(apiBlock.minAmount ?? ""),

        maxAmount: String(apiBlock.maxAmount ?? ""),
      };
    };

    // ----------------------------------------
    // Convert benefit config
    // ----------------------------------------

    const benefitConfig = data.benefitConfig || {};

    const normalizeCharges = (rows) =>
      Array.isArray(rows) && rows.length > 0
        ? rows.map((row) => ({
            duration: String(row?.duration ?? ""),
            percentage: String(row?.percentage ?? ""),
          }))
        : [emptyChargeRow()];

    const normalizeDays = (rows) =>
      Array.isArray(rows) && rows.length > 0
        ? rows.map((row) => ({
            fromDay: String(row?.fromDay ?? ""),
            toDay: String(row?.toDay ?? ""),
            percentage: String(row?.percentage ?? ""),
          }))
        : [emptyDaysRow()];

    setFormData({
      planType: data.planType || "",
      planName: data.planName || "",

      metalType: data.metalType || "",
      purity: data.purity || "",

      isPersonal: data.isPersonal == null ? "1" : ["1", "true"].includes(String(data.isPersonal).toLowerCase()) ? "1" : "0",
      isNominee: data.isNominee == null ? "1" : ["1", "true"].includes(String(data.isNominee).toLowerCase()) ? "1" : "0",
      personalChitType: data.personalChitType ?? data.PersonalChitType ?? "",
      nomineeChitType: data.nomineeChitType ?? data.NomineeChitType ?? "",

      benefitType: data.benefitType || "",

      applyOnWastage: Boolean(data.applyOnWastage),

      applyNoMakingCharges: Boolean(data.applyNoMakingCharges),

      benefitConfig: {
        wastage: normalizeCharges(benefitConfig.wastage),

        makingCharges: normalizeCharges(benefitConfig.makingCharges),

        firstLast: {
          position: benefitConfig.firstLast?.position || "first",
          dueCount: String(benefitConfig.firstLast?.dueCount ?? ""),
        },

        daysInterest: normalizeDays(benefitConfig.daysInterest),
      },

      planFrequencyType: frequencyType,

      frequencyAmounts: {
        daily: convertRecurringBlock("daily"),

        weekly: convertRecurringBlock("weekly"),

        monthly: convertRecurringBlock("monthly"),

        flexible: {
          ...convertRecurringBlock("flexible"),
          enabled: true,
        },

        onetime: {
          ...convertRecurringBlock("onetime"),
          enabled: true,
        },
      },

      pastDueCountLimit: data.pastDueCountLimit ?? "",

      advanceDueCountLimit: data.advanceDueCountLimit ?? "",

      description: data.description || "",

      benefits: data.benefits || "",

      giftEnabled: Boolean(data.giftEnabled),

      giftMandatory: Boolean(data.giftMandatory),

      giftId: data.giftId ?? "",

      giftVoucherEnabled: Boolean(data.giftVoucherEnabled),

      giftVoucherId: data.giftVoucherId ?? "",

      offerEnabled: Boolean(data.offerEnabled),

      offerProductId: data.offerProductId ?? "",

      image: data.image || null,

      status: String(data.status ?? 0),
    });
  }, [open, data]);

  // ========================================
  // BASIC CHANGE
  // ========================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ========================================
  // IMAGE CHANGE
  // ========================================

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) {
      return;
    }

    const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];

    if (!allowedTypes.includes(file.type)) {
      toast.error("Only JPG, JPEG and PNG images are allowed.");

      e.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image size should not exceed 10 MB.");

      e.target.value = "";
      return;
    }

    setFormData((prev) => ({
      ...prev,
      image: file,
    }));

    e.target.value = "";
  };

  const removeImage = () => {
    setFormData((prev) => ({
      ...prev,
      image: null,
    }));

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // ========================================
  // METAL TYPE
  // ========================================

  const handleMetalTypeChange = (value) => {
    setFormData((prev) => ({
      ...prev,
      metalType: value,
      purity: "",
    }));
  };

  // ========================================
  // BENEFIT TYPE
  // ========================================

  const handleBenefitTypeChange = (value) => {
    setFormData((prev) => ({
      ...prev,

      benefitType: value,

      // Leaving the wastage / making mode resets its toggles
      applyOnWastage:
        value === BENEFIT_TYPES.WASTAGE_MAKING ? prev.applyOnWastage : false,

      applyNoMakingCharges:
        value === BENEFIT_TYPES.WASTAGE_MAKING
          ? prev.applyNoMakingCharges
          : false,
    }));
  };

  const updateBenefitRow = (listKey, index, changes) => {
    setFormData((prev) => ({
      ...prev,

      benefitConfig: {
        ...prev.benefitConfig,

        [listKey]: prev.benefitConfig[listKey].map((row, i) =>
          i === index ? { ...row, ...changes } : row,
        ),
      },
    }));
  };

  const addBenefitRow = (listKey, factory) => {
    setFormData((prev) => ({
      ...prev,

      benefitConfig: {
        ...prev.benefitConfig,

        [listKey]: [...prev.benefitConfig[listKey], factory()],
      },
    }));
  };

  const removeBenefitRow = (listKey, index, factory) => {
    setFormData((prev) => {
      const rows = prev.benefitConfig[listKey].filter((_, i) => i !== index);

      return {
        ...prev,

        benefitConfig: {
          ...prev.benefitConfig,

          [listKey]: rows.length > 0 ? rows : [factory()],
        },
      };
    });
  };

  // ========================================
  // FREQUENCY TYPE
  // ========================================

  const handleFrequencyTypeChange = (value) => {
    setFormData((prev) => ({
      ...prev,
      planFrequencyType: value,
    }));
  };

  // ========================================
  // FREQUENCY BLOCK CHANGE
  // ========================================

  const updateFrequencyBlock = (frequency, changes) => {
    setFormData((prev) => ({
      ...prev,

      frequencyAmounts: {
        ...prev.frequencyAmounts,

        [frequency]: {
          ...prev.frequencyAmounts[frequency],

          ...changes,
        },
      },
    }));
  };

  const updateAmount = (frequency, index, value) => {
    const amounts = [...formData.frequencyAmounts[frequency].amounts];

    amounts[index] = value;

    updateFrequencyBlock(frequency, {
      amounts,
    });
  };

  const addAmount = (frequency) => {
    const current = formData.frequencyAmounts[frequency].amounts;

    updateFrequencyBlock(frequency, {
      amounts: [...current, ""],
    });
  };

  const removeAmount = (frequency, index) => {
    const current = formData.frequencyAmounts[frequency].amounts;

    const amounts = current.filter((_, i) => i !== index);

    updateFrequencyBlock(frequency, {
      amounts: amounts.length > 0 ? amounts : [""],
    });
  };

  // ========================================
  // BUILD PLAN FREQUENCY
  // ========================================

  const buildPlanFrequency = () => {
    if (formData.planFrequencyType === "recurring") {
      const frequencies = [];

      ["daily", "weekly", "monthly"].forEach((frequency) => {
        if (formData.frequencyAmounts[frequency].enabled) {
          frequencies.push(frequency);
        }
      });

      return frequencies;
    }

    if (formData.planFrequencyType === "flexible") {
      return ["flexible"];
    }

    return ["onetime"];
  };

  // ========================================
  // BUILD FREQUENCY AMOUNTS
  // ========================================

  const buildFrequencyAmounts = () => {
    const result = {};

    if (formData.planFrequencyType === "recurring") {
      ["daily", "weekly", "monthly"].forEach((frequency) => {
        const block = formData.frequencyAmounts[frequency];

        if (!block.enabled) {
          return;
        }

        result[frequency] = {
          enabled: true,

          customAmount: block.customAmount,

          paymentMethod: block.paymentMethod,

          duration: toNumber(block.duration),

          amounts: block.amounts
            .filter((amount) => String(amount).trim() !== "")
            .map((amount) => toNumber(amount))
            .filter((amount) => amount !== null),

          minAmount: toNumber(block.minAmount),

          maxAmount: toNumber(block.maxAmount),
        };
      });
    }

    if (formData.planFrequencyType === "flexible") {
      const block = formData.frequencyAmounts.flexible;

      result.flexible = {
        enabled: true,
        customAmount: block.customAmount,
        paymentMethod: block.paymentMethod,
        amounts: block.amounts
          .filter((amount) => String(amount).trim() !== "")
          .map((amount) => toNumber(amount))
          .filter((amount) => amount !== null),
        minAmount: toNumber(block.minAmount),
        maxAmount: toNumber(block.maxAmount),
      };
    }

    if (formData.planFrequencyType === "onetime") {
      const block = formData.frequencyAmounts.onetime;

      result.onetime = {
        enabled: true,
        customAmount: block.customAmount,
        paymentMethod: block.paymentMethod,
        amounts: block.amounts
          .filter((amount) => String(amount).trim() !== "")
          .map((amount) => toNumber(amount))
          .filter((amount) => amount !== null),
        minAmount: toNumber(block.minAmount),
        maxAmount: toNumber(block.maxAmount),
      };
    }

    return result;
  };

  // ========================================
  // BUILD BENEFIT CONFIG
  // ========================================

  const buildBenefitConfig = () => {
    const mapCharges = (rows) =>
      rows
        .filter((row) => String(row.duration).trim() !== "")
        .map((row) => ({
          duration: toNumber(row.duration),
          percentage: toNumber(row.percentage),
        }));

    if (formData.benefitType === BENEFIT_TYPES.WASTAGE_MAKING) {
      return {
        wastage: formData.applyOnWastage
          ? mapCharges(formData.benefitConfig.wastage)
          : [],

        makingCharges: formData.applyNoMakingCharges
          ? mapCharges(formData.benefitConfig.makingCharges)
          : [],
      };
    }

    if (formData.benefitType === BENEFIT_TYPES.FIRST_LAST) {
      return {
        firstLast: {
          position: formData.benefitConfig.firstLast.position,
          dueCount: toNumber(formData.benefitConfig.firstLast.dueCount),
        },
      };
    }

    if (formData.benefitType === BENEFIT_TYPES.DAYS_INTEREST) {
      return {
        daysInterest: formData.benefitConfig.daysInterest
          .filter(
            (row) =>
              String(row.fromDay).trim() !== "" ||
              String(row.toDay).trim() !== "",
          )
          .map((row) => ({
            fromDay: toNumber(row.fromDay),
            toDay: toNumber(row.toDay),
            percentage: toNumber(row.percentage),
          })),
      };
    }

    return {};
  };

  // ========================================
  // VALIDATION
  // ========================================

  const validateForm = () => {
    // ----------------------------------------
    // Basic Details
    // ----------------------------------------

    if (!formData.planType.trim()) {
      toast.error("Plan type is required.");

      return false;
    }

    if (!formData.planName.trim()) {
      toast.error("Plan name is required.");

      return false;
    }

    if (!formData.metalType) {
      toast.error("Metal type is required.");

      return false;
    }

    if (formData.metalType === "gold" && !formData.purity) {
      toast.error("Purity is required for Gold.");

      return false;
    }

    // ----------------------------------------
    // Apply Benefits
    // ----------------------------------------

    if (formData.benefitType === BENEFIT_TYPES.WASTAGE_MAKING) {
      if (!formData.applyOnWastage && !formData.applyNoMakingCharges) {
        toast.error("Enable Apply No Wastage or Apply No Making Charges.");

        return false;
      }

      const checkCharges = (listKey, label, enabled) => {
        if (!enabled) {
          return true;
        }

        const rows = formData.benefitConfig[listKey];

        const durations = new Set();

        for (const row of rows) {
          const duration = toNumber(row.duration);
          const percentage = toNumber(row.percentage);

          if (
            duration === null ||
            duration < 1 ||
            duration > MAX_CHARGE_DURATION
          ) {
            toast.error(
              `${label} duration must be between 1 and ${MAX_CHARGE_DURATION}.`,
            );

            return false;
          }

          if (percentage === null || percentage < 0 || percentage > 100) {
            toast.error(`${label} percentage must be between 0 and 100.`);

            return false;
          }

          if (durations.has(duration)) {
            toast.error(`${label} has duplicate duration ${duration}.`);

            return false;
          }

          durations.add(duration);
        }

        return true;
      };

      if (!checkCharges("wastage", "Wastage", formData.applyOnWastage)) {
        return false;
      }

      if (
        !checkCharges(
          "makingCharges",
          "Making charges",
          formData.applyNoMakingCharges,
        )
      ) {
        return false;
      }
    }

    if (formData.benefitType === BENEFIT_TYPES.FIRST_LAST) {
      const { position, dueCount } = formData.benefitConfig.firstLast;

      if (!["first", "last"].includes(position)) {
        toast.error("Select first or last plan amount.");

        return false;
      }

      const parsedDueCount = toNumber(dueCount);

      if (
        parsedDueCount === null ||
        !Number.isInteger(parsedDueCount) ||
        parsedDueCount < 1
      ) {
        toast.error("Due count must be a whole number of 1 or more.");

        return false;
      }
    }

    if (formData.benefitType === BENEFIT_TYPES.DAYS_INTEREST) {
      const rows = formData.benefitConfig.daysInterest;

      const errors = getDaysInterestErrors(rows);

      const firstError = errors.find(Boolean);

      if (firstError) {
        toast.error(firstError);

        return false;
      }

      for (const row of rows) {
        const percentage = toNumber(row.percentage);

        if (toNumber(row.fromDay) === null || toNumber(row.toDay) === null) {
          toast.error("Start day and to day are required.");

          return false;
        }

        if (percentage === null || percentage < 0 || percentage > 100) {
          toast.error("Interest percentage must be between 0 and 100.");

          return false;
        }
      }
    }

    // ----------------------------------------
    // Recurring
    // ----------------------------------------

    if (formData.planFrequencyType === "recurring") {
      const enabledFrequencies = ["daily", "weekly", "monthly"].filter(
        (frequency) => formData.frequencyAmounts[frequency].enabled,
      );

      if (enabledFrequencies.length === 0) {
        toast.error("Select at least one frequency.");

        return false;
      }

      for (const frequency of enabledFrequencies) {
        const block = formData.frequencyAmounts[frequency];

        if (
          !block.customAmount &&
          block.amounts.every((amount) => !String(amount).trim())
        ) {
          toast.error(`${frequency} amount is required.`);

          return false;
        }

        if (block.minAmount === "" || block.maxAmount === "") {
          toast.error(`${frequency} min and max amount are required.`);

          return false;
        }

        const minAmount = toNumber(block.minAmount);
        const maxAmount = toNumber(block.maxAmount);

        if (minAmount === null || maxAmount === null) {
          toast.error(`${frequency} min and max amount must be valid numbers.`);

          return false;
        }

        for (const amountValue of block.amounts) {
          const amount = toNumber(amountValue);

          if (amount === null) {
            continue;
          }

          if (minAmount >= amount) {
            toast.error(`${frequency} min amount must be less than amount.`);

            return false;
          }

          if (amount > maxAmount) {
            toast.error(
              `${frequency} amount cannot be greater than max amount.`,
            );

            return false;
          }
        }
      }
    }

    const validateCustomizableAmountBlock = (label, block) => {
      if (
        !block.customAmount &&
        block.amounts.every((amount) => !String(amount).trim())
      ) {
        toast.error(`${label} amount is required.`);
        return false;
      }

      if (block.minAmount === "" || block.maxAmount === "") {
        toast.error(`${label} min and max amount are required.`);
        return false;
      }

      const minAmount = toNumber(block.minAmount);
      const maxAmount = toNumber(block.maxAmount);

      if (minAmount === null || maxAmount === null) {
        toast.error(`${label} min and max amount must be valid numbers.`);
        return false;
      }

      if (maxAmount < minAmount) {
        toast.error(`${label} max amount cannot be less than min amount.`);
        return false;
      }

      for (const amountValue of block.amounts) {
        const amount = toNumber(amountValue);

        if (amount === null) {
          continue;
        }

        if (minAmount >= amount) {
          toast.error(`${label} min amount must be less than amount.`);
          return false;
        }

        if (amount > maxAmount) {
          toast.error(`${label} amount cannot be greater than max amount.`);
          return false;
        }
      }

      return true;
    };

    // ----------------------------------------
    // Flexible / One Time
    // ----------------------------------------

    if (
      formData.planFrequencyType === "flexible" &&
      !validateCustomizableAmountBlock(
        "Flexible",
        formData.frequencyAmounts.flexible,
      )
    ) {
      return false;
    }

    if (
      formData.planFrequencyType === "onetime" &&
      !validateCustomizableAmountBlock(
        "One time",
        formData.frequencyAmounts.onetime,
      )
    ) {
      return false;
    }

    // ----------------------------------------
    // Gift
    // ----------------------------------------

    if (formData.giftEnabled && !formData.giftId) {
      toast.error("Please select a gift.");

      return false;
    }

    if (formData.giftVoucherEnabled && !formData.giftVoucherId) {
      toast.error("Please select a gift voucher.");

      return false;
    }

    if (formData.offerEnabled && !formData.offerProductId) {
      toast.error("Please select an offer product.");

      return false;
    }

    return true;
  };

  // ========================================
  // SUBMIT
  // ========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();
      navigate("/login");

      return;
    }

    if (!validateForm()) {
      return;
    }

    if (formData.isPersonal === "1" && !formData.personalChitType) {
      toast.error("Please select Personal Chit Type");
      return;
    }

    if (formData.isNominee === "1" && !formData.nomineeChitType) {
      toast.error("Please select Nominee Chit Type");
      return;
    }

    const device_diagnostics_info = getDeviceDiagnosticsInfo();

    const planFrequency = buildPlanFrequency();

    if (planFrequency.length === 0) {
      toast.error("Select at least one plan frequency.");

      return;
    }

    const payload = {
      ...(isEdit && data?.id
        ? {
            id: data.id,
          }
        : {}),

      planType: formData.planType.trim(),
      planName: formData.planName.trim(),
      metalType: formData.metalType,
      purity: formData.purity,

      isPersonal: formData.isPersonal,
      isNominee: formData.isNominee,
      personalChitType: formData.personalChitType,
      nomineeChitType: formData.nomineeChitType,

      benefitType: formData.benefitType,
      benefitConfig: buildBenefitConfig(),

      applyOnWastage: formData.applyOnWastage,
      applyNoMakingCharges: formData.applyNoMakingCharges,

      planFrequency,
      frequencyAmounts: buildFrequencyAmounts(),
      pastDueCountLimit: toNumber(formData.pastDueCountLimit),
      advanceDueCountLimit: toNumber(formData.advanceDueCountLimit),
      description: formData.description.trim() || null,
      benefits: formData.benefits.trim() || null,
      giftEnabled: formData.giftEnabled,
      giftMandatory: formData.giftEnabled ? formData.giftMandatory : null,
      giftId: formData.giftEnabled ? formData.giftId : "",
      giftVoucherEnabled: formData.giftVoucherEnabled,
      giftVoucherId: formData.giftVoucherEnabled
        ? toNumber(formData.giftVoucherId)
        : null,
      offerEnabled: formData.offerEnabled,
      offerProductId: formData.offerEnabled ? formData.offerProductId : "",
      status: toNumber(formData.status),
      image: formData.image,
      device_diagnostics_info,
    };

    const formDataPayload = new FormData();

    Object.entries(payload).forEach(([key, value]) => {
      if (value === null || value === undefined) {
        return;
      }

      if (typeof value === "object" && !(value instanceof File)) {
        formDataPayload.append(key, JSON.stringify(value));
      } else {
        formDataPayload.append(key, value);
      }
    });

    setSubmitLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("chit-plan"), {
        method: "POST",

        headers: {
          Authorization: `Bearer ${token}`,
        },

        body: formDataPayload,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to save chit plan.");
      }

      if (result.success) {
        toast.success(
          result.message ||
            (isEdit
              ? "Chit plan updated successfully."
              : "Chit plan created successfully."),
        );

        onSuccess();
        onClose();
      } else {
        toast.error(result.message || "Failed to save chit plan.");
      }
    } catch (error) {
      console.error("Chit plan save error:", error);

      toast.error(error.message || "Something went wrong.");
    } finally {
      setSubmitLoading(false);
    }
  };

  // ========================================
  // CHARGE ROWS (WASTAGE / MAKING CHARGES)
  // ========================================

  const renderChargeRows = (listKey, title) => {
    const rows = formData.benefitConfig[listKey];

    const seen = new Map();

    rows.forEach((row, index) => {
      const duration = String(row.duration).trim();

      if (!duration) return;

      if (!seen.has(duration)) {
        seen.set(duration, []);
      }

      seen.get(duration).push(index);
    });

    const duplicateIndexes = new Set(
      [...seen.values()].filter((group) => group.length > 1).flat(),
    );

    return (
      <div className="rounded-xl border border-green-200 bg-green-50/30 p-4">
        <h5 className="mb-3 text-sm font-semibold text-gray-800">{title}</h5>

        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={index}>
              <div className="flex items-center gap-2">
                <select
                  value={row.duration}
                  onChange={(e) =>
                    updateBenefitRow(listKey, index, {
                      duration: e.target.value,
                    })
                  }
                  className={`
                    w-full
                    rounded-lg
                    border
                    bg-white
                    px-3
                    py-2.5
                    text-sm
                    outline-none
                    focus:ring-2
                    ${
                      duplicateIndexes.has(index)
                        ? "border-red-500 focus:ring-red-200"
                        : "border-gray-300 focus:ring-blue-200"
                    }
                  `}
                >
                  <option value="">Select duration</option>

                  {Array.from(
                    { length: MAX_CHARGE_DURATION },
                    (_, i) => i + 1,
                  ).map((month) => (
                    <option key={month} value={month}>
                      {month} /Month
                    </option>
                  ))}
                </select>

                <div className="flex w-full items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={row.percentage}
                    onChange={(e) =>
                      updateBenefitRow(listKey, index, {
                        percentage: e.target.value,
                      })
                    }
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="Enter percentage"
                    className="
                      w-full
                      rounded-lg
                      border
                      border-gray-300
                      px-3
                      py-2.5
                      text-sm
                      outline-none
                      focus:ring-2
                      focus:ring-blue-200
                    "
                  />

                  <span className="text-sm text-gray-600">%</span>
                </div>

                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      removeBenefitRow(listKey, index, emptyChargeRow)
                    }
                    className="
                      rounded-lg
                      border
                      border-red-200
                      px-3
                      py-2.5
                      text-red-600
                      hover:bg-red-50
                    "
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>

              {duplicateIndexes.has(index) && (
                <p className="mt-1 text-xs text-red-500">
                  This duration is already used.
                </p>
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => addBenefitRow(listKey, emptyChargeRow)}
          className="
            mt-3
            flex
            items-center
            gap-1.5
            text-sm
            font-semibold
            text-green-700
            hover:text-green-800
          "
        >
          <Plus size={16} />
          Add Row
        </button>
      </div>
    );
  };

  // ========================================
  // DAYS WISE INTEREST
  // ========================================

  const renderDaysInterest = () => {
    const rows = formData.benefitConfig.daysInterest;

    const errors = getDaysInterestErrors(rows);

    return (
      <div className="rounded-xl border border-green-200 bg-green-50/30 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h5 className="text-sm font-semibold text-gray-800">
            Days Wise Interest
          </h5>

          <span className="text-xs text-gray-500">
            Max {MAX_INTEREST_DAYS} days, no overlapping ranges
          </span>
        </div>

        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={index}>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max={MAX_INTEREST_DAYS}
                  value={row.fromDay}
                  onChange={(e) =>
                    updateBenefitRow("daysInterest", index, {
                      fromDay: e.target.value,
                    })
                  }
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="Start day"
                  className={`
                    w-full
                    rounded-lg
                    border
                    px-3
                    py-2.5
                    text-sm
                    outline-none
                    focus:ring-2
                    ${
                      errors[index]
                        ? "border-red-500 focus:ring-red-200"
                        : "border-gray-300 focus:ring-blue-200"
                    }
                  `}
                />

                <input
                  type="number"
                  min="1"
                  max={MAX_INTEREST_DAYS}
                  value={row.toDay}
                  onChange={(e) =>
                    updateBenefitRow("daysInterest", index, {
                      toDay: e.target.value,
                    })
                  }
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="To day"
                  className={`
                    w-full
                    rounded-lg
                    border
                    px-3
                    py-2.5
                    text-sm
                    outline-none
                    focus:ring-2
                    ${
                      errors[index]
                        ? "border-red-500 focus:ring-red-200"
                        : "border-gray-300 focus:ring-blue-200"
                    }
                  `}
                />

                <div className="flex w-full items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={row.percentage}
                    onChange={(e) =>
                      updateBenefitRow("daysInterest", index, {
                        percentage: e.target.value,
                      })
                    }
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="Percentage"
                    className="
                      w-full
                      rounded-lg
                      border
                      border-gray-300
                      px-3
                      py-2.5
                      text-sm
                      outline-none
                      focus:ring-2
                      focus:ring-blue-200
                    "
                  />

                  <span className="text-sm text-gray-600">%</span>
                </div>

                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      removeBenefitRow("daysInterest", index, emptyDaysRow)
                    }
                    className="
                      rounded-lg
                      border
                      border-red-200
                      px-3
                      py-2.5
                      text-red-600
                      hover:bg-red-50
                    "
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>

              {errors[index] && (
                <p className="mt-1 text-xs text-red-500">{errors[index]}</p>
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => addBenefitRow("daysInterest", emptyDaysRow)}
          className="
            mt-3
            flex
            items-center
            gap-1.5
            text-sm
            font-semibold
            text-green-700
            hover:text-green-800
          "
        >
          <Plus size={16} />
          Add Days
        </button>
      </div>
    );
  };

  // ========================================
  // RECURRING BLOCK
  // ========================================

  const renderRecurringBlock = (
    frequency,
    label,
    showFrequencyToggle = true,
    showDuration = true,
  ) => {
    const block = formData.frequencyAmounts[frequency];

    const minAmount = toNumber(block.minAmount);
    const maxAmount = toNumber(block.maxAmount);

    let maxAmountError = "";

    if (minAmount !== null && maxAmount !== null && maxAmount < minAmount) {
      maxAmountError = "Max amount cannot be less than Min amount.";
    }

    return (
      <div
        className={`
          rounded-xl
          border
          p-5
          ${
            !showFrequencyToggle || block.enabled
              ? "border-green-300 bg-green-50/30"
              : "border-gray-200 bg-white"
          }
        `}
      >
        {/* HEADER */}

        {showFrequencyToggle && (
          <div className="flex items-center justify-between">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={block.enabled}
                onChange={(e) =>
                  updateFrequencyBlock(frequency, {
                    enabled: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-green-700"
              />

              <span className="text-sm font-semibold text-gray-800">
                {label}
              </span>
            </label>
          </div>
        )}

        {(!showFrequencyToggle || block.enabled) && (
          <div
            className={
              showFrequencyToggle ? "mt-5 space-y-5 border-t pt-5" : "space-y-5"
            }
          >
            {/* CUSTOM AMOUNT / PAYMENT METHOD */}

            <div
              className={`grid grid-cols-1 gap-5 ${
                showDuration ? "md:grid-cols-3" : "md:grid-cols-2"
              }`}
            >
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Custom Amount
                </label>

                <select
                  value={block.customAmount ? "yes" : "no"}
                  onChange={(e) =>
                    updateFrequencyBlock(frequency, {
                      customAmount: e.target.value === "yes",
                    })
                  }
                  className="
                    w-full
                    rounded-xl
                    border
                    bg-white
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                  "
                >
                  <option value="no">No</option>

                  <option value="yes">Yes</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Payment Method
                </label>

                <select
                  value={block.paymentMethod}
                  onChange={(e) =>
                    updateFrequencyBlock(frequency, {
                      paymentMethod: e.target.value,
                    })
                  }
                  className="
                    w-full
                    rounded-xl
                    border
                    bg-white
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                  "
                >
                  <option value="all">All</option>

                  <option value="automatic">Automatic</option>

                  <option value="manual">Manual</option>
                </select>
              </div>

              {showDuration && (
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Duration
                  </label>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      value={block.duration}
                      onChange={(e) =>
                        updateFrequencyBlock(frequency, {
                          duration: e.target.value,
                        })
                      }
                      onWheel={(e) => e.currentTarget.blur()}
                      placeholder="Enter duration"
                      className="w-full rounded-lg border px-4 py-2.5"
                    />
                    <span className="whitespace-nowrap text-sm text-gray-600">
                      {
                        frequency === "daily" ? "/Daily" : frequency === "weekly" ? "/Week" : "/Month"
                      }
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* AMOUNTS */}

            <div>
              <label className="mb-2 block text-sm font-medium">Amount</label>

              <div className="space-y-2">
                {block.amounts.map((amount, index) => {
                  const amountValue = toNumber(amount);
                  const rowMinAmount = toNumber(block.minAmount);
                  const rowMaxAmount = toNumber(block.maxAmount);

                  let amountError = "";

                  if (
                    amountValue !== null &&
                    rowMinAmount !== null &&
                    rowMinAmount >= amountValue
                  ) {
                    amountError = "Min amount must be less than Amount.";
                  }

                  if (
                    amountValue !== null &&
                    rowMaxAmount !== null &&
                    amountValue > rowMaxAmount
                  ) {
                    amountError = "Amount cannot be greater than Max amount.";
                  }

                  return (
                    <div key={index}>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min="1"
                          value={amount}
                          onChange={(e) =>
                            updateAmount(frequency, index, e.target.value)
                          }
                          onWheel={(e) => e.currentTarget.blur()}
                          placeholder="Enter amount"
                          className={`
                            w-full
                            rounded-xl
                            border
                            px-4
                            py-3
                            text-sm
                            outline-none
                            focus:ring-2
                            ${
                              amountError
                                ? "border-red-500 focus:ring-red-200"
                                : "border-gray-300 focus:ring-blue-200"
                            }
                          `}
                        />

                        {block.amounts.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeAmount(frequency, index)}
                            className="
                              rounded-xl
                              border
                              border-red-200
                              px-3
                              text-red-600
                              hover:bg-red-50
                            "
                          >
                            <Trash2 size={17} />
                          </button>
                        )}
                      </div>

                      {amountError && (
                        <p className="mt-1 text-xs text-red-500">
                          {amountError}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => addAmount(frequency)}
                className="
                  mt-3
                  flex
                  items-center
                  gap-1.5
                  text-sm
                  font-semibold
                  text-green-700
                  hover:text-green-800
                "
              >
                <Plus size={16} />
                Add Amount
              </button>
            </div>

            {/* MIN / MAX */}

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Min Amount
                </label>

                <input
                  type="number"
                  min="1"
                  value={block.minAmount}
                  onChange={(e) =>
                    updateFrequencyBlock(frequency, {
                      minAmount: e.target.value,
                    })
                  }
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="Minimum amount"
                  className="
                    w-full
                    rounded-xl
                    border
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                  "
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Max Amount
                </label>

                <input
                  type="number"
                  min="1"
                  value={block.maxAmount}
                  onChange={(e) =>
                    updateFrequencyBlock(frequency, {
                      maxAmount: e.target.value,
                    })
                  }
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="Maximum amount"
                  className={`w-full
                    rounded-xl
                    border
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                    ${
                      maxAmountError
                        ? "border-red-500 focus:ring-red-200"
                        : "border-gray-300 focus:ring-blue-200"
                    }`}
                />

                {maxAmountError && (
                  <p className="mt-1 text-xs text-red-500">{maxAmountError}</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // ========================================
  // RETURN
  // ========================================

  if (!open) {
    return null;
  }

  return (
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
        backdrop-blur-sm
      "
      onClick={onClose}
    >
      <div
        className="
          max-h-[95vh]
          w-full
          max-w-5xl
          overflow-y-auto
          rounded-2xl
          chit-dark-surface
          bg-white
          shadow-2xl
        "
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="p-8">
          {/* =================================
              HEADER
          ================================== */}

          <div className="mb-7 flex items-center justify-between border-b pb-5">
            <h3 className="text-xl font-bold text-gray-900">
              {isEdit ? "Edit Chit Scheme" : "Add Chit Scheme"}
            </h3>

            <button
              type="button"
              onClick={onClose}
              disabled={submitLoading}
              className="rounded-xl p-2 hover:bg-gray-100"
            >
              <X size={24} className="text-gray-500" />
            </button>
          </div>

          {/* =================================
              BASIC DETAILS
          ================================== */}

          <section className="mb-7">
            <h4 className="mb-4 text-base font-semibold text-green-800">
              Basic Details
            </h4>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {/* PLAN TYPE */}

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Plan Type
                  <span className="text-red-500"> *</span>
                </label>

                <select
                  name="planType"
                  value={formData.planType}
                  onChange={handleChange}
                  className="
                    w-full
                    rounded-xl
                    border
                    bg-white
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                  "
                >
                  <option value="">Select Plan Type</option>

                  <option value="cash">Cash</option>

                  <option value="weight">Weight</option>
                </select>
              </div>

              {/* PLAN NAME */}

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Plan Name
                  <span className="text-red-500"> *</span>
                </label>

                <input
                  type="text"
                  name="planName"
                  value={formData.planName}
                  onChange={handleChange}
                  placeholder="Enter plan name"
                  className="
                    w-full
                    rounded-xl
                    border
                    bg-white
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                  "
                />
              </div>

              {/* METAL TYPE */}

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Metal Type
                  <span className="text-red-500"> *</span>
                </label>

                <select
                  value={formData.metalType}
                  onChange={(e) => handleMetalTypeChange(e.target.value)}
                  className="
                    w-full
                    rounded-xl
                    border
                    bg-white
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                  "
                >
                  <option value="">Select metal type</option>
                  <option value="all">All</option>
                  <option value="gold">Gold</option>
                  <option value="silver">Silver</option>
                </select>
              </div>

              {/* PURITY */}

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Purity
                  <span className="text-red-500"> *</span>
                </label>

                <select
                  value={formData.purity}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      purity: e.target.value,
                    }))
                  }
                  disabled={purityLoading || purityOptions.length === 0}
                  className="
                    w-full
                    rounded-xl
                    border
                    bg-white
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                    disabled:cursor-not-allowed disabled:bg-gray-100
                  "
                >
                  <option value="">
                    {purityLoading
                      ? "Loading purities..."
                      : purityOptions.length
                        ? "Select purity"
                        : "No active purity found"}
                  </option>

                  {purityOptions.map((option) => (
                    <option
                      key={`${option.id}-${option.purityName}`}
                      value={option.purityName}
                    >
                      {formatPurityLabel(option)}
                    </option>
                  ))}
                </select>
              </div>

              {/* IS PERSONAL */}
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Do you need personal details? <span className="text-red-500">*</span>
                </label>

                <select
                  name="isPersonal"
                  value={formData.isPersonal}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      isPersonal: e.target.value,
                      personalChitType:
                        e.target.value === "1" ? prev.personalChitType : "",
                    }))
                  }
                  className="w-full rounded-xl border bg-white px-4 py-3 outline-none focus:ring-2"
                >
                  <option value="1">Yes</option>
                  <option value="0">No</option>
                </select>
              </div>

              {/* PERSONAL CHIT TYPE */}
              {formData.isPersonal === "1" && (
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    When you need the personal details? <span className="text-red-500">*</span>
                  </label>

                  <select
                    name="personalChitType"
                    value={formData.personalChitType}
                    onChange={handleChange}
                    className="w-full rounded-xl border bg-white px-4 py-3 outline-none focus:ring-2"
                  >
                    <option value="">Select Personal Chit Type</option>
                    <option value="CHIT_OPEN">Chit Open</option>
                    <option value="CHIT_CLOSE">Chit Close</option>
                  </select>
                </div>
              )}

              {/* IS NOMINEE */}
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Do you need nominee details? <span className="text-red-500">*</span>
                </label>

                <select
                  name="isNominee"
                  value={formData.isNominee}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      isNominee: e.target.value,
                      nomineeChitType:
                        e.target.value === "1" ? prev.nomineeChitType : "",
                    }))
                  }
                  className="w-full rounded-xl border bg-white px-4 py-3 outline-none focus:ring-2"
                >
                  <option value="1">Yes</option>
                  <option value="0">No</option>
                </select>
              </div>

              {/* NOMINEE CHIT TYPE */}
              {formData.isNominee === "1" && (
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    when you need the nominee details? <span className="text-red-500">*</span>
                  </label>

                  <select
                    name="nomineeChitType"
                    value={formData.nomineeChitType}
                    onChange={handleChange}
                    className="w-full rounded-xl border bg-white px-4 py-3 outline-none focus:ring-2"
                  >
                    <option value="">Select Nominee Chit Type</option>
                    <option value="CHIT_OPEN">Chit Open</option>
                    <option value="CHIT_CLOSE">Chit Close</option>
                  </select>
                </div>
              )}
            </div>

            {/* =================================
                APPLY BENEFITS
            ================================== */}

            <div className="mt-6">
              <label className="mb-2 block text-sm font-medium">
                Apply Benefits
              </label>

              <select
                value={formData.benefitType}
                onChange={(e) => handleBenefitTypeChange(e.target.value)}
                className="
                  w-full
                  rounded-xl
                  border
                  bg-white
                  px-4
                  py-3
                  outline-none
                  focus:ring-2
                  md:w-1/2
                "
              >
                <option value="">Select Benefits</option>

                <option value={BENEFIT_TYPES.WASTAGE_MAKING}>
                  Wastage &amp; Making charges
                </option>

                <option value={BENEFIT_TYPES.FIRST_LAST}>
                  First or last plan amount
                </option>

                <option value={BENEFIT_TYPES.DAYS_INTEREST}>
                  Days wise interest
                </option>
              </select>
            </div>

            {/* WASTAGE & MAKING CHARGES */}

            {formData.benefitType === BENEFIT_TYPES.WASTAGE_MAKING && (
              <div className="mt-6 space-y-5">
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Apply Wastage
                    </label>

                    <ToggleSwitch
                      label=""
                      leftLabel="No"
                      rightLabel="Yes"
                      checked={formData.applyOnWastage}
                      onChange={(checked) =>
                        setFormData((prev) => ({
                          ...prev,

                          applyOnWastage: checked,

                          benefitConfig: {
                            ...prev.benefitConfig,

                            wastage: checked
                              ? prev.benefitConfig.wastage
                              : [emptyChargeRow()],
                          },
                        }))
                      }
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Apply Making Charges
                    </label>

                    <ToggleSwitch
                      label=""
                      leftLabel="No"
                      rightLabel="Yes"
                      checked={formData.applyNoMakingCharges}
                      onChange={(checked) =>
                        setFormData((prev) => ({
                          ...prev,

                          applyNoMakingCharges: checked,

                          benefitConfig: {
                            ...prev.benefitConfig,

                            makingCharges: checked
                              ? prev.benefitConfig.makingCharges
                              : [emptyChargeRow()],
                          },
                        }))
                      }
                    />
                  </div>
                </div>

                {formData.applyOnWastage &&
                  renderChargeRows("wastage", "Wastage")}

                {formData.applyNoMakingCharges &&
                  renderChargeRows("makingCharges", "Making Charges")}
              </div>
            )}

            {/* FIRST OR LAST PLAN AMOUNT */}

            {formData.benefitType === BENEFIT_TYPES.FIRST_LAST && (
              <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Plan Amount
                  </label>

                  <select
                    value={formData.benefitConfig.firstLast.position}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,

                        benefitConfig: {
                          ...prev.benefitConfig,

                          firstLast: {
                            ...prev.benefitConfig.firstLast,

                            position: e.target.value,
                          },
                        },
                      }))
                    }
                    className="
                      w-full
                      rounded-xl
                      border
                      bg-white
                      px-4
                      py-3
                      outline-none
                      focus:ring-2
                    "
                  >
                    <option value="first">First</option>

                    <option value="last">Last</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Due Count
                  </label>

                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={formData.benefitConfig.firstLast.dueCount}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,

                        benefitConfig: {
                          ...prev.benefitConfig,

                          firstLast: {
                            ...prev.benefitConfig.firstLast,

                            dueCount: e.target.value,
                          },
                        },
                      }))
                    }
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="Enter due count"
                    className="
                      w-full
                      rounded-xl
                      border
                      px-4
                      py-3
                      outline-none
                      focus:ring-2
                    "
                  />
                </div>
              </div>
            )}

            {/* DAYS WISE INTEREST */}

            {formData.benefitType === BENEFIT_TYPES.DAYS_INTEREST && (
              <div className="mt-6">{renderDaysInterest()}</div>
            )}
          </section>

          {/* =================================
              PLAN FREQUENCY
          ================================== */}

          <section className="mb-7">
            <h4 className="mb-4 text-base font-semibold text-green-800">
              Plan Frequency
            </h4>

            <div className="flex flex-wrap gap-6">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="planFrequencyType"
                  checked={formData.planFrequencyType === "recurring"}
                  onChange={() => handleFrequencyTypeChange("recurring")}
                  className="h-4 w-4 accent-green-700"
                />
                Daily / Weekly / Monthly
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="planFrequencyType"
                  checked={formData.planFrequencyType === "flexible"}
                  onChange={() => handleFrequencyTypeChange("flexible")}
                  className="h-4 w-4 accent-green-700"
                />
                Flexible
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="planFrequencyType"
                  checked={formData.planFrequencyType === "onetime"}
                  onChange={() => handleFrequencyTypeChange("onetime")}
                  className="h-4 w-4 accent-green-700"
                />
                OneTime
              </label>
            </div>
          </section>

          {/* =================================
              RECURRING
          ================================== */}

          {formData.planFrequencyType === "recurring" && (
            <section className="mb-7 rounded-2xl border bg-gray-50 p-5">
              <h4 className="mb-5 text-base font-semibold text-green-800">
                Frequency &amp; Amounts
              </h4>

              <div className="space-y-4">
                {renderRecurringBlock("daily", "Daily")}

                {renderRecurringBlock("weekly", "Weekly")}

                {renderRecurringBlock("monthly", "Monthly")}
              </div>
            </section>
          )}

          {/* =================================
              FLEXIBLE
          ================================== */}

          {formData.planFrequencyType === "flexible" && (
            <section className="mb-7 rounded-2xl border bg-gray-50 p-5">
              <h4 className="mb-5 text-base font-semibold text-green-800">
                Flexible
              </h4>
              {renderRecurringBlock("flexible", "Flexible", false, false)}
            </section>
          )}

          {/* =================================
              ONE TIME
          ================================== */}

          {formData.planFrequencyType === "onetime" && (
            <section className="mb-7 rounded-2xl border bg-gray-50 p-5">
              <h4 className="mb-5 text-base font-semibold text-green-800">
                OneTime
              </h4>
              {renderRecurringBlock("onetime", "OneTime", false, false)}
            </section>
          )}

          {/* =================================
              DUE COUNT
          ================================== */}

          {(formData.planFrequencyType === "recurring" ||
            formData.planFrequencyType === "flexible") && (
            <section className="mb-7">
              <h4 className="mb-4 text-base font-semibold text-green-800">
                Due Count Limits
              </h4>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Past Due Count Limit (Per Time)
                  </label>

                  <input
                    type="number"
                    min="1"
                    name="pastDueCountLimit"
                    placeholder="Enter Past Count Limit"
                    value={formData.pastDueCountLimit}
                    onChange={handleChange}
                    onWheel={(e) => e.currentTarget.blur()}
                    className="
                    w-full
                    rounded-xl
                    border
                    bg-white
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                  "
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Advance Due Count Limit (Per Time)
                  </label>

                  <input
                    type="number"
                    min="1"
                    name="advanceDueCountLimit"
                    placeholder="Enter Advance Count Limit"
                    value={formData.advanceDueCountLimit}
                    onChange={handleChange}
                    onWheel={(e) => e.currentTarget.blur()}
                    className="
                    w-full
                    rounded-xl
                    border
                    bg-white
                    px-4
                    py-3
                    outline-none
                    focus:ring-2
                  "
                  />
                </div>
              </div>
            </section>
          )}

          {/* =================================
              DESCRIPTION
          ================================== */}

          <section className="mb-7">
            <h4 className="mb-4 text-base font-semibold text-green-800">
              Description &amp; Benefits
            </h4>

            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Description
                </label>

                <RichTextEditor
                  value={formData.description}
                  onChange={(value) =>
                    setFormData((prev) => ({
                      ...prev,
                      description: value,
                    }))
                  }
                  placeholder="Enter description..."
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Benefits
                </label>

                <RichTextEditor
                  value={formData.benefits}
                  onChange={(value) =>
                    setFormData((prev) => ({
                      ...prev,
                      benefits: value,
                    }))
                  }
                  placeholder="Enter benefits..."
                />
              </div>
            </div>
          </section>

          {/* =================================
              GIFT
          ================================== */}

          <section className="mb-7 rounded-2xl border p-5">
            <h4 className="mb-5 text-base font-semibold text-green-800">
              Gift
            </h4>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Gift Enabled
                </label>

                <ToggleSwitch
                  label=""
                  leftLabel="No"
                  rightLabel="Yes"
                  checked={formData.giftEnabled}
                  onChange={(checked) =>
                    setFormData((prev) => ({
                      ...prev,

                      giftEnabled: checked,

                      giftMandatory: checked ? prev.giftMandatory : false,

                      giftId: checked ? prev.giftId : "",
                    }))
                  }
                />
              </div>

              {formData.giftEnabled && (
                <>
                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Gift Mandatory
                    </label>

                    <select
                      value={formData.giftMandatory ? "yes" : "no"}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,

                          giftMandatory: e.target.value === "yes",
                        }))
                      }
                      className="
                        w-full
                        rounded-xl
                        border
                        bg-white
                        px-4
                        py-3
                        outline-none
                        focus:ring-2
                      "
                    >
                      <option value="no">No</option>

                      <option value="yes">Yes</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Gift
                    </label>

                    <SearchableSelect
                      value={formData.giftId}
                      onChange={(value) =>
                        setFormData((prev) => ({
                          ...prev,
                          giftId: value,
                        }))
                      }
                      options={giftOptions}
                      placeholder="Select Gift"
                    />
                  </div>
                </>
              )}
            </div>
          </section>

          {/* =================================
              GIFT VOUCHER
          ================================== */}

          <section className="mb-7 rounded-2xl border p-5">
            <h4 className="mb-5 text-base font-semibold text-green-800">
              Gift Voucher
            </h4>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Gift Voucher Enabled
                </label>

                <ToggleSwitch
                  label=""
                  leftLabel="No"
                  rightLabel="Yes"
                  checked={formData.giftVoucherEnabled}
                  onChange={(checked) =>
                    setFormData((prev) => ({
                      ...prev,

                      giftVoucherEnabled: checked,

                      giftVoucherId: checked ? prev.giftVoucherId : "",
                    }))
                  }
                />
              </div>

              {formData.giftVoucherEnabled && (
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Gift Voucher
                  </label>

                  <SearchableSelect
                    value={formData.giftVoucherId}
                    onChange={(value) =>
                      setFormData((prev) => ({
                        ...prev,

                        giftVoucherId: value,
                      }))
                    }
                    options={giftVoucherOptions}
                    placeholder="Select Gift Voucher"
                  />
                </div>
              )}
            </div>
          </section>

          {/* =================================
              OFFER
          ================================== */}

          <section className="mb-7 rounded-2xl border p-5">
            <h4 className="mb-5 text-base font-semibold text-green-800">
              Offer
            </h4>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Offer Enabled
                </label>

                <ToggleSwitch
                  label=""
                  leftLabel="No"
                  rightLabel="Yes"
                  checked={formData.offerEnabled}
                  onChange={(checked) =>
                    setFormData((prev) => ({
                      ...prev,

                      offerEnabled: checked,

                      offerProductId: checked ? prev.offerProductId : "",
                    }))
                  }
                />
              </div>

              {formData.offerEnabled && (
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Offer Product
                  </label>

                  <SearchableSelect
                    value={formData.offerProductId}
                    onChange={(value) =>
                      setFormData((prev) => ({
                        ...prev,

                        offerProductId: value,
                      }))
                    }
                    options={offerProductOptions}
                    placeholder="Select Offer Product"
                  />
                </div>
              )}
            </div>
          </section>

          {/* =================================
              IMAGE
          ================================== */}

          <div className="mt-6">
            <label className="mb-2 block text-sm font-medium">Image</label>

            <div className="rounded-xl border border-dashed p-4">
              {formData.image ? (
                <div className="relative overflow-hidden rounded-xl border bg-gray-50">
                  <img
                    src={
                      formData.image instanceof File
                        ? URL.createObjectURL(formData.image)
                        : formData.image
                    }
                    alt="Chit plan"
                    className="h-40 w-full object-cover"
                  />

                  <button
                    type="button"
                    onClick={removeImage}
                    disabled={submitLoading}
                    className="
                      absolute
                      right-2
                      top-2
                      rounded-full
                      bg-red-600
                      p-1.5
                      text-white
                      shadow
                      transition
                      hover:bg-red-700
                      disabled:opacity-50
                    "
                  >
                    <X size={16} />
                  </button>

                  <div
                    className="
                      absolute
                      bottom-0
                      left-0
                      right-0
                      bg-black/50
                      px-2
                      py-1
                      text-center
                      text-xs
                      text-white
                    "
                  >
                    Selected Image
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={submitLoading}
                    className="
                      flex
                      w-full
                      flex-col
                      items-center
                      justify-center
                      rounded-xl
                      border
                      border-gray-200
                      bg-gray-50
                      px-4
                      py-8
                      text-gray-600
                      transition
                      hover:bg-gray-100
                      disabled:cursor-not-allowed
                      disabled:opacity-50
                    "
                  >
                    <Upload size={24} className="mb-2" />

                    <span className="text-sm font-medium">Add Image</span>

                    <span className="mt-1 text-xs text-gray-400">
                      JPG, JPEG, PNG · Max 10 MB
                    </span>
                  </button>

                  <div className="mt-3 flex items-center justify-center gap-2 text-xs text-gray-400">
                    <ImageIcon size={14} />
                    No image selected
                  </div>
                </>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png"
                onChange={handleImageChange}
                className="hidden"
              />
            </div>
          </div>

          {/* =================================
              STATUS
          ================================== */}

          <section className="mb-7 mt-7">
            <label className="mb-2 block text-sm font-medium">Status</label>

            <ToggleSwitch
              label=""
              leftLabel="Unpublish"
              rightLabel="Publish"
              checked={Number(formData.status) === 0}
              onChange={(checked) =>
                setFormData((prev) => ({
                  ...prev,

                  status: checked ? "0" : "1",
                }))
              }
            />
          </section>

          {/* =================================
              FOOTER
          ================================== */}

          <div className="flex justify-end gap-3 border-t pt-6">
            <button
              type="button"
              onClick={onClose}
              disabled={submitLoading}
              className="
                rounded-xl
                border
                border-gray-300
                px-8
                py-3
                font-medium
                text-gray-700
                hover:bg-gray-50
              "
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitLoading}
              className="
                flex
                items-center
                gap-2
                rounded-xl
                bg-green-700
                px-8
                py-3
                font-medium
                text-white
                hover:bg-green-800
                disabled:bg-green-400
              "
            >
              {submitLoading ? (
                <>
                  <span
                    className="
                      h-5
                      w-5
                      animate-spin
                      rounded-full
                      border-2
                      border-white
                      border-t-transparent
                    "
                  />
                  Saving...
                </>
              ) : isEdit ? (
                "Update"
              ) : (
                "Save"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
