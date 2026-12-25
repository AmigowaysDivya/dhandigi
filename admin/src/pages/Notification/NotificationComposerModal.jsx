import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Download,
  FileSpreadsheet,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";



const CHANNELS = [
  { key: "whatsapp", label: "WhatsApp" },
  { key: "email", label: "Email" },
  { key: "sms", label: "SMS" },
  { key: "mobilePush", label: "Mobile Push" },
  { key: "webPush", label: "Web Push" },
  { key: "mobilePopup", label: "Mobile Popup" },
  { key: "webPopup", label: "Web Popup" }
];

const OPTION_CLASS = "flex items-center gap-2 text-sm text-gray-700";
const INPUT_CLASS =
  "h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100";
const IST_TIME_ZONE = "Asia/Kolkata";

const formatISTDateTime = (value) =>
  formatSystemDate(value, "-");

const getISTDateInput = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
};
const TEMPLATE_CHANNEL_KEYS = {
  whatsapp: "whatsapp",
  email: "email",
  sms: "sms",
  push: "mobilePush",
  mobilepush: "mobilePush",
  webpush: "webPush",
  mobilepopup: "mobilePopup",
  webpopup: "webPopup",
};
const FEATURE_TYPE_OPTIONS = {
  digigold_silver: [
    { value: "quick_savings", label: "Quick Savings" },
    { value: "daily", label: "SIP Daily" },
    { value: "weekly", label: "SIP Weekly" },
    { value: "monthly", label: "SIP Monthly" },
  ],
  chit: [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly" },
    { value: "flexible", label: "Flexible" },
  ],
};

const normalizeLanguageCode = (value) => {
  const code = String(value || "")
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
  return { ka: "kn", ma: "ml" }[code] || code;
};

const normalizeTemplates = (templates) =>
  Object.fromEntries(
    Object.entries(templates || {})
      .filter(
        ([, channels]) =>
          channels && typeof channels === "object" && !Array.isArray(channels),
      )
      .map(([name, channels]) => [
        name,
        Object.fromEntries(
          Object.entries(channels).flatMap(([channel, content]) => {
            const key =
              TEMPLATE_CHANNEL_KEYS[
              channel.toLowerCase().replace(/[^a-z]/g, "")
              ];
            return key && content && typeof content === "object"
              ? [[key, content]]
              : [];
          }),
        ),
      ]),
  );


const normalizeChannels = (channels) =>
  Object.fromEntries(
    Object.entries(channels || {}).flatMap(([channel, enabled]) => {
      const key =
        TEMPLATE_CHANNEL_KEYS[channel.toLowerCase().replace(/[^a-z]/g, "")];
      const isEnabled =
        enabled === true ||
        enabled === 1 ||
        ["1", "true", "enabled", "on"].includes(String(enabled).toLowerCase());
      return key && isEnabled ? [[key, true]] : [];
    }),
  );

const buildEmailPreviewHtml = (content) => {
  const html = String(content || "").trim();
  if (/<html(?:\s|>)/i.test(html)) return html;
  return `<!doctype html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>body { margin: 16px; font-family: Arial, sans-serif; }</style>
      </head>
      <body>${html || "<p>Paste email HTML to preview it here.</p>"}</body>
    </html>`;
};

const NotificationComposerModal = ({ onClose }) => {
  const token = localStorage.getItem("token");
  const [config, setConfig] = useState({ channels: {}, templates: {} });
  const [configLoading, setConfigLoading] = useState(true);
  const [userType, setUserType] = useState("existing");
  const [appLanguages, setAppLanguages] = useState([]);
  const [selectedLanguageCodes, setSelectedLanguageCodes] = useState(["en"]);
  const [localizedManualContent, setLocalizedManualContent] = useState({});
  const [accountStatuses, setAccountStatuses] = useState([]);
  const [paymentStatuses, setPaymentStatuses] = useState([]);
  const [selectedFeatures, setSelectedFeatures] = useState([]);
  const [featureTypeFilters, setFeatureTypeFilters] = useState({});
  const [featureActivityStatuses, setFeatureActivityStatuses] = useState([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customers, setCustomers] = useState([]);
  const [customerTotalCount, setCustomerTotalCount] = useState(0);
  const [selectedCustomers, setSelectedCustomers] = useState([]);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [selectedChannels, setSelectedChannels] = useState([]);
  const [templateType, setTemplateType] = useState("manual");
  const [templateKey, setTemplateKey] = useState("");
  const [templateSearch, setTemplateSearch] = useState("");
  const [templateListOpen, setTemplateListOpen] = useState(false);
  const [visibleTemplateCount, setVisibleTemplateCount] = useState(50);
  const [previewChannel, setPreviewChannel] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualMessage, setManualMessage] = useState("");
  const [localizedManualButtons, setLocalizedManualButtons] = useState({});
  const [manualTemplateCategory, setManualTemplateCategory] =
    useState("MARKETING");
  const [manualTemplateSubmitting, setManualTemplateSubmitting] =
    useState(false);
  const [submittedTemplateName, setSubmittedTemplateName] = useState("");
  const [submittedTemplateStatus, setSubmittedTemplateStatus] = useState("");
  const [templateApprovalOpen, setTemplateApprovalOpen] = useState(false);
  const [templateApprovalName, setTemplateApprovalName] = useState("");
  const [templateApprovalStatus, setTemplateApprovalStatus] = useState("");
  const [templateApprovalLoading, setTemplateApprovalLoading] = useState(false);
  const [automatedTemplateMeta, setAutomatedTemplateMeta] = useState(null);
  const [automatedTemplateMetaLoading, setAutomatedTemplateMetaLoading] =
    useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleHour, setScheduleHour] = useState("");
  const [scheduleMinute, setScheduleMinute] = useState("");
  const [schedulePeriod, setSchedulePeriod] = useState("");
  const [image, setImage] = useState(null);
  const [mobilePopupContent, setMobilePopupContent] = useState({
    title: "",
    description: "",
    buttonValue: "",
  });
  const [mobilePopupImage, setMobilePopupImage] = useState(null);
  const [localizedManualImages, setLocalizedManualImages] = useState({});
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTab, setUploadTab] = useState("valid");
  const [validRows, setValidRows] = useState([]);
  const [invalidRows, setInvalidRows] = useState([]);
  const [parsing, setParsing] = useState(false);
  const [customerImportLoading, setCustomerImportLoading] = useState(false);
  const [bulkSending, setBulkSending] = useState(false);
  const [recipientMobileNumbers, setRecipientMobileNumbers] = useState([]);
  const [recipientEmailAddresses, setRecipientEmailAddresses] = useState([]);
  const [mobileDraft, setMobileDraft] = useState("");
  const [emailDraft, setEmailDraft] = useState("");
  const [templateValues, setTemplateValues] = useState({});
  const [mobilePushActionLabel, setMobilePushActionLabel] = useState("");
  const [whatsappButtonEnabled, setWhatsappButtonEnabled] = useState(false);
  const [whatsappNavigation, setWhatsappNavigation] = useState("");
  const [navigationPickerLanguage, setNavigationPickerLanguage] =
    useState("automated");
  const [navigationDropdownOpen, setNavigationDropdownOpen] = useState(false);
  const [navigationSearch, setNavigationSearch] = useState("");
  const [navigationOptions, setNavigationOptions] = useState([]);
  const [navigationPage, setNavigationPage] = useState(0);
  const [navigationTotalPages, setNavigationTotalPages] = useState(0);
  const [navigationLoading, setNavigationLoading] = useState(false);
  const [navigationError, setNavigationError] = useState("");
  const navigationRequestId = useRef(0);

  const loadNavigationOptions = useCallback(
    async (page, search, append = false) => {
      const requestId = ++navigationRequestId.current;
      setNavigationLoading(true);
      setNavigationError("");

      try {
        const response = await fetch(GetbaseUrl_Url("list-navigation"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            page,
            limit: 50,
            filters: { search },
          }),
        });
        const result = await response.json();

        if (!response.ok || !result?.success) {
          throw new Error(result?.message || "Failed to load navigations.");
        }
        if (requestId !== navigationRequestId.current) return;

        const options = Array.isArray(result.data) ? result.data : [];
        setNavigationOptions((current) => {
          if (!append) return options;
          const currentSlugs = new Set(current.map((item) => item.slug));
          return [
            ...current,
            ...options.filter((item) => !currentSlugs.has(item.slug)),
          ];
        });
        setNavigationPage(Number(result.pagination?.page) || page);
        setNavigationTotalPages(Number(result.pagination?.totalPages) || 0);
      } catch (error) {
        if (requestId === navigationRequestId.current) {
          setNavigationError(error.message || "Failed to load navigations.");
        }
      } finally {
        if (requestId === navigationRequestId.current) {
          setNavigationLoading(false);
        }
      }
    },
    [token],
  );

  useEffect(() => {
    if (
      !navigationDropdownOpen ||
      !selectedChannels.some((channel) =>
        ["whatsapp", "mobilePush"].includes(channel),
      )
    ) {
      return undefined;
    }

    setNavigationOptions([]);
    setNavigationPage(0);
    setNavigationTotalPages(0);
    const timer = setTimeout(() => {
      loadNavigationOptions(1, navigationSearch);
    }, 250);

    return () => {
      clearTimeout(timer);
      navigationRequestId.current += 1;
    };
  }, [
    loadNavigationOptions,
    navigationDropdownOpen,
    navigationSearch,
    selectedChannels,
  ]);

  useEffect(() => {
    let active = true;

    const fetchLanguages = async () => {
      try {
        const response = await fetch(GetbaseUrl_Url("app-languages-list"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const result = await response.json();
        if (!response.ok || !Array.isArray(result?.data)) {
          throw new Error(result?.message || "Unable to load app languages");
        }

        const languages = result.data
          .map((language) => ({
            ...language,
            lang_code: normalizeLanguageCode(language.lang_code),
          }))
          .filter((language) => language.lang_code);
        if (!languages.some((language) => language.lang_code === "en")) {
          languages.unshift({
            name: "English",
            lang_code: "en",
            default_language: "Yes",
            status: "Active",
          });
        }

        if (active) {
          setAppLanguages(languages);
          setSelectedLanguageCodes((current) =>
            current.includes("en") ? current : ["en"],
          );
        }
      } catch (error) {
        if (active)
          toast.error(error.message || "Unable to load app languages");
      }
    };

    fetchLanguages();
    return () => {
      active = false;
    };
  }, []);

  // "existing" has full filters; "contacted" (amigoContactUs) and
  // "subscribe" (amigoSubscribersList) are simple lists with just an "All" box.
  const isCustomerList = ["existing", "contacted", "subscribe"].includes(
    userType,
  );
  const isSimpleList = userType === "contacted" || userType === "subscribe";

  useEffect(() => {
    let active = true;
    const loadConfig = async () => {
      try {
        const response = await fetch(
          GetbaseUrl_Url("notification-bulk/config"),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          },
        );
        const result = await response.json();

        console.log("Notify Result: ", result);
        console.log("Templates: ", normalizeTemplates(result.data.templates));
        if (!response.ok || !(result.status ?? result.success)) {
          throw new Error(
            result.message || "Unable to load notification settings",
          );
        }
        if (active) {
          const data = result.data || {};
          setConfig({
            ...data,
            channels: normalizeChannels(data.channels),
            templates: normalizeTemplates(data.templates || data),
          });
        }
      } catch (error) {
        if (active)
          toast.error(error.message || "Unable to load notification settings");
      } finally {
        if (active) setConfigLoading(false);
      }
    };
    loadConfig();
    return () => {
      active = false;
    };
  }, [token]);

  // Reset selection/filters whenever the user type changes.
  useEffect(() => {
    setSelectedCustomers([]);
    setCustomers([]);
    setCustomerTotalCount(0);
    setCustomerSearch("");
    setWhatsappButtonEnabled(false);
    setWhatsappNavigation("");
    setNavigationDropdownOpen(false);
    setNavigationSearch("");
    setMobilePushActionLabel("");
    if (userType !== "existing") {
      setAccountStatuses([]);
      setPaymentStatuses([]);
      setSelectedFeatures([]);
      setFeatureTypeFilters({});
      setFeatureActivityStatuses([]);
    }
    if (userType === "subscribe") {
      // Subscribers are email-only.
      setSelectedChannels(["email"]);
      setPreviewChannel("email");
    } else {
      setSelectedChannels([]);
    }
  }, [userType]);

  useEffect(() => {
    if (!isCustomerList) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      setCustomerLoading(true);
      try {
        const body = isSimpleList
          ? { source: userType, search: customerSearch }
          : {
            source: "existing",
            search: customerSearch,
            limit: 500,
            accountStatuses,
            paymentStatuses,
            selectedFeatures,
            featureTypeFilters,
            featureActivityStatuses,
          };
        // Route each recipient type to its own backend endpoint.
        const endpoint =
          userType === "contacted"
            ? "notification-bulk/contacted-customers"
            : userType === "subscribe"
              ? "notification-bulk/subscribed-customers"
              : "notification-bulk/customers";

        const response = await fetch(GetbaseUrl_Url(endpoint), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
        const result = await response.json();
        if (!response.ok || !result.status) {
          throw new Error(result.message || "Customer search failed");
        }
        if (active) {
          setCustomers(result.data?.customers || []);
          setCustomerTotalCount(
            Number(result.data?.totalCount ?? result.data?.customers?.length) ||
            0,
          );
        }
      } catch (error) {
        if (active) toast.error(error.message || "Customer search failed");
      } finally {
        if (active) setCustomerLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    accountStatuses,
    customerSearch,
    featureActivityStatuses,
    featureTypeFilters,
    isCustomerList,
    isSimpleList,
    paymentStatuses,
    selectedFeatures,
    token,
    userType,
  ]);

  const templateEntries = useMemo(
    () =>
      Object.entries(config.templates || {}).filter(
        ([, channels]) => channels && typeof channels === "object",
      ),
    [config.templates],
  );
  const matchingTemplateEntries = useMemo(() => {
    const query = templateSearch.trim().toLowerCase();
    return query
      ? templateEntries.filter(([key]) => key.toLowerCase().includes(query))
      : templateEntries;
  }, [templateEntries, templateSearch]);
  const visibleTemplateEntries = matchingTemplateEntries.slice(
    0,
    visibleTemplateCount,
  );
  const selectedTemplate = templateEntries.find(
    ([key]) => key === templateKey,
  )?.[1];

  console.log("Selected template: ", selectedTemplate);

  const AUTO_KEYS = new Set([
    "NAME",
    "CUSTOMER_NAME",
    "USERNAME",
    "FULL_NAME",
    "CUSTOMERID",
    "CUSTOMER_ID",
    "MOBILE",
    "PHONE",
    "MOBILE_NUMBER",
    "PHONE_NUMBER",
    "EMAIL",
    "EMAIL_ADDRESS",
  ]);

  const requiredVariables = (selectedTemplate?.whatsapp?.variables || [])
    .map(String)
    .filter(
      (v) =>
        !AUTO_KEYS.has(v.toUpperCase()) && !["1", "2", "3", "4"].includes(v),
    );

  //
  const availableChannels = CHANNELS.filter(({ key }) => {
    if (config.channels?.[key] !== true) return false;
    if (userType === "subscribe" && key !== "email") return false;
    if (templateType === "manual" && key === "sms") return false;
    return true;
  });
  console.log("Available channels: ", availableChannels);
  const featureSettings = config.featureSettings || [];
  const updateSchedule = (date, hour, minute, period) => {
    setScheduleDate(date);
    setScheduleHour(hour);
    setScheduleMinute(minute);
    setSchedulePeriod(period);

    if (!date || !hour || !minute || !period) {
      setScheduledAt("");
      return;
    }

    const hour24 = (Number(hour) % 12) + (period === "PM" ? 12 : 0);
    setScheduledAt(`${date}T${String(hour24).padStart(2, "0")}:${minute}`);
  };
  const recipientsCount = isCustomerList
    ? selectedCustomers.length
    : Math.max(recipientMobileNumbers.length, recipientEmailAddresses.length);
  const hasNonPopupChannel = selectedChannels.some(
    (channel) => channel !== "mobilePopup",
  );
  const preview = selectedTemplate?.[previewChannel];
  const selectedWhatsAppTemplateName =
    selectedTemplate?.whatsapp?.whatsappTemplateName || templateKey;
  const showTemplateImageUpload =
    templateType === "manual" ||
    (templateType === "automated" &&
      automatedTemplateMeta?.templateName === selectedWhatsAppTemplateName &&
      automatedTemplateMeta.approvalStatus === "APPROVED" &&
      automatedTemplateMeta.hasImageHeader);

  console.log("Template preview: ", preview);

  useEffect(() => {
    if (templateType === "manual") {
      setSelectedChannels((current) => current.filter((c) => c !== "sms"));
      setPreviewChannel((current) => (current === "sms" ? "" : current));
    }
  }, [templateType]);

  useEffect(() => {
    setSelectedChannels((current) =>
      current.filter((channel) =>
        availableChannels.some((item) => item.key === channel),
      ),
    );
  }, [config.channels, userType]);

  useEffect(() => {
    const selectedTemplateChannels = Object.keys(selectedTemplate || {});
    if (selectedChannels.length) {
      if (!selectedChannels.includes(previewChannel)) {
        setPreviewChannel(selectedChannels[0]);
      }
    } else if (
      selectedTemplateChannels.length &&
      !selectedTemplate?.[previewChannel]
    ) {
      setPreviewChannel(selectedTemplateChannels[0]);
    } else if (!selectedTemplateChannels.length && previewChannel) {
      setPreviewChannel("");
    }
  }, [previewChannel, selectedChannels, selectedTemplate]);

  const toggleChoice = (values, setValues, value, multi = true) => {
    if (value === "all") {
      setValues([]);
      return;
    }
    setValues((current) => {
      const next = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      return multi ? next : [value];
    });
  };

  const handleAccountStatusToggle = (value) => {
    const next =
      value === "all"
        ? []
        : accountStatuses.includes(value)
          ? accountStatuses.filter((item) => item !== value)
          : [...accountStatuses, value];
    setAccountStatuses(next);
    if (next.includes("inactive")) {
      setPaymentStatuses([]);
      setSelectedFeatures([]);
      setFeatureTypeFilters({});
      setFeatureActivityStatuses([]);
    }
  };

  const handlePaymentStatusToggle = (value) => {
    const next =
      value === "all"
        ? []
        : paymentStatuses.includes(value)
          ? paymentStatuses.filter((item) => item !== value)
          : [...paymentStatuses, value];
    setPaymentStatuses(next);
    if (!next.length) {
      setSelectedFeatures([]);
      setFeatureTypeFilters({});
      setFeatureActivityStatuses([]);
    }
  };

  const handleFeatureToggle = (value) => {
    const wasSelected = selectedFeatures.includes(value);
    toggleChoice(selectedFeatures, setSelectedFeatures, value);
    setFeatureTypeFilters((current) => {
      if (value === "all") return {};
      const next = { ...current };
      if (wasSelected) delete next[value];
      return next;
    });
  };

  const handleFeatureTypeChange = (feature, value) => {
    setFeatureTypeFilters((current) => ({ ...current, [feature]: value }));
  };

  const toggleCustomer = (customer) => {
    setSelectedCustomers((current) =>
      current.some((item) => item.id === customer.id)
        ? current.filter((item) => item.id !== customer.id)
        : [...current, customer],
    );
  };

  const allCustomersSelected =
    customers.length > 0 &&
    customers.every((c) => selectedCustomers.some((s) => s.id === c.id));

  const toggleAllCustomers = () => {
    setSelectedCustomers((current) =>
      allCustomersSelected
        ? current.filter((s) => !customers.some((c) => c.id === s.id))
        : [
          ...current,
          ...customers.filter((c) => !current.some((s) => s.id === c.id)),
        ],
    );
  };

  const toggleLanguage = (languageCode) => {
    if (languageCode === "en") return;
    setSelectedLanguageCodes((current) =>
      current.includes(languageCode)
        ? current.filter((code) => code !== languageCode)
        : [...current, languageCode],
    );
  };

  const updateLocalizedManualContent = (languageCode, key, value) => {
    if (
      [
        "pushButtonEnabled",
        "pushButtonLabel",
        "pushNavigation",
      ].includes(key)
    ) {
      setLocalizedManualButtons((current) => ({
        ...current,
        [languageCode]: {
          ...current[languageCode],
          [key]: value,
        },
      }));
      return;
    }

    if (languageCode === "en") {
      if (key === "title") setManualTitle(value);
      else setManualMessage(value);
      return;
    }

    setLocalizedManualContent((current) => ({
      ...current,
      [languageCode]: {
        ...current[languageCode],
        [key]: value,
      },
    }));
  };

  const updateLocalizedWhatsAppButton = (
    languageCode,
    buttonIndex,
    key,
    value,
  ) => {
    setLocalizedManualButtons((current) => {
      const buttons = [
        ...(current[languageCode]?.whatsappButtons || []),
      ];
      buttons[buttonIndex] = { ...buttons[buttonIndex], [key]: value };
      return {
        ...current,
        [languageCode]: {
          ...current[languageCode],
          whatsappButtons: buttons,
        },
      };
    });
  };

  const addLocalizedWhatsAppButton = (languageCode) => {
    setLocalizedManualButtons((current) => ({
      ...current,
      [languageCode]: {
        ...current[languageCode],
        whatsappButtons: [
          ...(current[languageCode]?.whatsappButtons || []),
          { label: "", navigation: "" },
        ],
      },
    }));
  };

  const removeLocalizedWhatsAppButton = (languageCode, buttonIndex) => {
    setLocalizedManualButtons((current) => ({
      ...current,
      [languageCode]: {
        ...current[languageCode],
        whatsappButtons: (
          current[languageCode]?.whatsappButtons || []
        ).filter((_, index) => index !== buttonIndex),
      },
    }));
  };

  const updateMobilePopupImage = (file) => {
    if (file && !["image/jpeg", "image/png"].includes(file.type)) {
      toast.error("Mobile popup images must be JPG or PNG files.");
      return;
    }
    if (file && file.size > 5 * 1024 * 1024) {
      toast.error("Mobile popup images must be 5 MB or smaller.");
      return;
    }
    setMobilePopupImage(file || null);
  };

  const updateLocalizedManualImage = (languageCode, file) => {
    if (file && !["image/jpeg", "image/png"].includes(file.type)) {
      toast.error("Template images must be JPG or PNG files.");
      return;
    }
    if (file && file.size > 5 * 1024 * 1024) {
      toast.error("Template images must be 5 MB or smaller.");
      return;
    }
    setLocalizedManualImages((current) => ({
      ...current,
      [languageCode]: file || null,
    }));
  };

  const getLocalizedManualContent = (languageCode) => ({
    ...(languageCode === "en"
      ? { title: manualTitle, message: manualMessage }
      : localizedManualContent[languageCode] || {
        title: "",
        message: "",
      }),
    whatsappButtons:
      localizedManualButtons[languageCode]?.whatsappButtons || [],
    pushButtonEnabled:
      localizedManualButtons[languageCode]?.pushButtonEnabled ?? false,
    pushButtonLabel:
      localizedManualButtons[languageCode]?.pushButtonLabel || "",
    pushNavigation: localizedManualButtons[languageCode]?.pushNavigation || "",
  });

  const getManualVariants = () =>
    selectedLanguageCodes.map((languageCode) => ({
      languageCode,
      ...getLocalizedManualContent(languageCode),
    }));

  const handleTemplateChange = (value) => {
    setTemplateKey(value);
    setTemplateSearch(value);
    setTemplateListOpen(false);
    const entry = templateEntries.find(([key]) => key === value)?.[1];
    const firstChannel =
      selectedChannels[0] || Object.keys(entry || {})[0] || "";
    setPreviewChannel(firstChannel);
  };

  const handleTemplateSearch = (value) => {
    setTemplateSearch(value);
    setTemplateKey("");
    setVisibleTemplateCount(50);
    setTemplateListOpen(true);
  };

  const normalizeHeader = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const handleExcel = async (file) => {
    if (!file) return;
    setParsing(true);
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const records = XLSX.utils.sheet_to_json(firstSheet, { defval: "" });
      const nextValid = [];
      const nextInvalid = [];

      records.forEach((record, index) => {
        const normalized = Object.fromEntries(
          Object.entries(record).map(([key, value]) => [
            normalizeHeader(key),
            value,
          ]),
        );
        const siNo = String(
          normalized.sino ?? normalized.serialno ?? "",
        ).trim();
        const name = String(
          normalized.name ?? normalized.fullname ?? "",
        ).trim();
        const phoneCode = String(normalized.phonecode ?? "").trim();
        const mobileNumber = String(
          normalized.mobilenumber ?? normalized.mobile ?? "",
        ).trim();
        const email = String(normalized.email ?? "").trim();
        const errors = [];
        if (!siNo) errors.push("SI no is required");
        if (!name) errors.push("Name is required");
        if (!/^\d{10}$/.test(mobileNumber))
          errors.push("Mobile number must contain exactly 10 digits");
        if (!/^\+?\d{1,4}$/.test(phoneCode))
          errors.push("Phone code must contain 1 to 4 digits");
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          errors.push("Email address is invalid");
        const row = {
          id: `${index}-${mobileNumber}`,
          siNo,
          name,
          phoneCode,
          mobileNumber,
          email,
          errors,
        };
        (errors.length ? nextInvalid : nextValid).push(row);
      });

      setValidRows(nextValid);
      setInvalidRows(nextInvalid);
      setUploadTab(nextValid.length ? "valid" : "invalid");
      setUploadOpen(true);
    } catch {
      toast.error(
        "Could not read this file. Upload an Excel workbook with a header row.",
      );
    } finally {
      setParsing(false);
    }
  };

  const deleteUploadedRow = (row, isValid) => {
    if (isValid)
      setValidRows((current) => current.filter((item) => item.id !== row.id));
    else
      setInvalidRows((current) => current.filter((item) => item.id !== row.id));
  };

  const saveUploadedCustomers = async () => {
    const pendingRows = validRows.filter((row) => !row.importStatus);
    if (!pendingRows.length) {
      setUploadOpen(false);
      return;
    }

    setCustomerImportLoading(true);
    try {
      const response = await fetch(
        GetbaseUrl_Url("notification-bulk/customers/import"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            customers: pendingRows.map(
              ({ id, name, phoneCode, mobileNumber, email }) => ({
                id,
                name,
                phoneCode,
                mobileNumber,
                email,
              }),
            ),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok || !result.status) {
        throw new Error(result.message || "Unable to save uploaded customers");
      }

      const createdById = new Map(
        (result.data?.created || []).map((item) => [item.id, item.user]),
      );
      const skippedById = new Map(
        (result.data?.skipped || []).map((item) => [item.id, item.reason]),
      );
      setValidRows((current) =>
        current.map((row) => {
          if (createdById.has(row.id)) {
            const user = createdById.get(row.id);
            return {
              ...row,
              importStatus: "created",
              userId: user?.id,
              customerId: user?.customerId,
            };
          }
          if (skippedById.has(row.id)) {
            return {
              ...row,
              importStatus: "skipped",
              importMessage: skippedById.get(row.id),
            };
          }
          return row;
        }),
      );

      const createdCount = createdById.size;
      const skippedCount = skippedById.size;
      if (createdCount) {
        toast.success(
          `${createdCount} customer${createdCount === 1 ? "" : "s"} saved to users.`,
        );
      }
      if (skippedCount) {
        toast.error(
          `${skippedCount} row${skippedCount === 1 ? " was" : "s were"} skipped. Check the row status.`,
        );
      }
    } catch (error) {
      toast.error(error.message || "Unable to save uploaded customers");
    } finally {
      setCustomerImportLoading(false);
    }
  };

  const sendUploadedNotification = () => {
    const recipients = validRows.filter((row) => !row.errors.length);
    if (!recipients.length) {
      toast.error("Upload at least one valid customer first.");
      return;
    }

    const mobileNumbers = [
      ...new Set(
        recipients.map(
          (row) =>
            `+${String(row.phoneCode).replace(/^\+/, "")}${row.mobileNumber}`,
        ),
      ),
    ];
    const emailAddresses = [
      ...new Set(recipients.map((row) => row.email.trim()).filter(Boolean)),
    ];
    setRecipientMobileNumbers((current) => [
      ...new Set([...current, ...mobileNumbers]),
    ]);
    setRecipientEmailAddresses((current) => [
      ...new Set([...current, ...emailAddresses]),
    ]);
    setUploadOpen(false);
    toast.success(
      `${recipients.length} uploaded customer${recipients.length === 1 ? "" : "s"} added to notification recipients.`,
    );
  };

  const handleRecipientKeyDown = (type, event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const isMobile = type === "mobile";
    const draft = (isMobile ? mobileDraft : emailDraft).trim();
    if (!draft) return;

    if (isMobile) {
      const normalizedMobile = draft.replace(/[\s()-]/g, "");
      if (!/^\+?\d{10,15}$/.test(normalizedMobile)) {
        toast.error("Enter a valid 10-digit mobile number.");
        return;
      }
      setRecipientMobileNumbers((current) =>
        current.includes(normalizedMobile)
          ? current
          : [...current, normalizedMobile],
      );
      setMobileDraft("");
      return;
    }

    const normalizedEmail = draft.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      toast.error("Enter a valid email address.");
      return;
    }
    setRecipientEmailAddresses((current) =>
      current.includes(normalizedEmail)
        ? current
        : [...current, normalizedEmail],
    );
    setEmailDraft("");
  };

  const fetchMetaTemplateStatus = useCallback(
    async (templateName) => {
      const response = await fetch(
        GetbaseUrl_Url("notification-bulk/meta-template-status"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ templateName }),
        },
      );
      const result = await response.json();
      if (!response.ok || !result.status) {
        throw new Error(
          result.message || "Unable to check Meta template status.",
        );
      }
      return result.data;
    },
    [token],
  );

  useEffect(() => {
    if (
      templateType !== "automated" ||
      !templateKey ||
      !selectedTemplate?.whatsapp
    ) {
      setAutomatedTemplateMeta(null);
      setAutomatedTemplateMetaLoading(false);
      return undefined;
    }

    let active = true;
    const templateName =
      selectedTemplate.whatsapp.whatsappTemplateName || templateKey;
    setAutomatedTemplateMeta(null);
    setAutomatedTemplateMetaLoading(true);
    fetchMetaTemplateStatus(templateName)
      .then((result) => {
        if (active) {
          setAutomatedTemplateMeta({
            templateName,
            approvalStatus: String(
              result.approvalStatus || "NOT_FOUND",
            ).toUpperCase(),
            hasImageHeader: result.hasImageHeader === true,
          });
        }
      })
      .catch(() => {
        if (active) {
          setAutomatedTemplateMeta({
            templateName,
            approvalStatus: "UNKNOWN",
            hasImageHeader: false,
          });
        }
      })
      .finally(() => {
        if (active) setAutomatedTemplateMetaLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchMetaTemplateStatus, selectedTemplate, templateKey, templateType]);

  const recheckMetaApproval = async () => {
    if (!templateApprovalName) return;
    setTemplateApprovalLoading(true);
    try {
      const result = await fetchMetaTemplateStatus(templateApprovalName);
      const status = String(result.approvalStatus || "NOT_FOUND").toUpperCase();
      setTemplateApprovalStatus(status);
      setAutomatedTemplateMeta({
        templateName: templateApprovalName,
        approvalStatus: status,
        hasImageHeader: result.hasImageHeader === true,
      });
      if (status === "APPROVED") {
        setTemplateApprovalOpen(false);
        toast.success("Meta approved this template. It is ready to use.");
      } else {
        toast(`Meta template status: ${status}.`);
      }
    } catch (error) {
      toast.error(error.message || "Unable to check Meta template status.");
    } finally {
      setTemplateApprovalLoading(false);
    }
  };

  const recheckSubmittedTemplate = async () => {
    if (!submittedTemplateName) return;
    setTemplateApprovalLoading(true);
    try {
      const result = await fetchMetaTemplateStatus(submittedTemplateName);
      const status = String(result.approvalStatus || "NOT_FOUND").toUpperCase();
      setSubmittedTemplateStatus(status);
      setAutomatedTemplateMeta({
        templateName: submittedTemplateName,
        approvalStatus: status,
        hasImageHeader: result.hasImageHeader === true,
      });
      if (status === "APPROVED") {
        setConfig((current) => ({
          ...current,
          templates: {
            ...current.templates,
            [submittedTemplateName]: {
              isManualMetaTemplate: true,
              whatsapp: {
                subject: manualTitle,
                message: manualMessage,
                whatsappTemplateName: submittedTemplateName,
                variables: [
                  ...new Set(
                    [...manualMessage.matchAll(/\{\{(\d+)\}\}/g)].map(
                      (match) => match[1],
                    ),
                  ),
                ],
              },
            },
          },
        }));
        setTemplateType("automated");
        setTemplateKey(submittedTemplateName);
        setTemplateSearch(submittedTemplateName);
        setPreviewChannel("whatsapp");
        setSelectedChannels(
          availableChannels.some((item) => item.key === "whatsapp")
            ? ["whatsapp"]
            : [],
        );
        toast.success(
          "Meta approved the template. It is selected for the notification.",
        );
      } else {
        toast(`Meta template status: ${status}.`);
      }
    } catch (error) {
      toast.error(error.message || "Unable to check Meta template status.");
    } finally {
      setTemplateApprovalLoading(false);
    }
  };

  const createManualMetaTemplate = async () => {
    if (!selectedChannels.includes("whatsapp")) {
      toast.error("Select WhatsApp as a channel to submit a Meta template.");
      return;
    }
    const variants = getManualVariants().map((variant) => ({
      ...variant,
      title: variant.title.trim(),
      message: variant.message.trim(),
      whatsappButtons: variant.whatsappButtons.map((button) => ({
        ...button,
        label: button.label.trim(),
        navigation: button.navigation.trim(),
      })),
      pushButtonLabel: variant.pushButtonLabel.trim(),
    }));
    for (const variant of variants) {
      const language =
        appLanguages.find((item) => item.lang_code === variant.languageCode)
          ?.name || variant.languageCode;
      if (!variant.title || !variant.message) {
        toast.error(`Enter a template title and message for ${language}.`);
        return;
      }
      if (variant.title.length > 60 || variant.message.length > 1024) {
        toast.error(
          `${language}: Meta allows up to 60 characters in the title and 1024 in the message.`,
        );
        return;
      }
    }
    for (const variant of variants) {
      const variantImage = localizedManualImages[variant.languageCode];
      const language =
        appLanguages.find((item) => item.lang_code === variant.languageCode)
          ?.name || variant.languageCode;
      if (
        variantImage &&
        !["image/jpeg", "image/png"].includes(variantImage.type)
      ) {
        toast.error(`${language}: template images must be JPG or PNG files.`);
        return;
      }
      if (variantImage && variantImage.size > 5 * 1024 * 1024) {
        toast.error(`${language}: template images must be 5 MB or smaller.`);
        return;
      }
    }

    const recipients = buildNotificationRecipients();
    if (!recipients.length) {
      toast.error("Choose at least one recipient.");
      return;
    }
    const invalidButton = variants.find(
      (variant) =>
        variant.whatsappButtons.some(
          (button) => !button.navigation || !button.label,
        ),
    );
    if (invalidButton) {
      const language =
        appLanguages.find(
          (item) => item.lang_code === invalidButton.languageCode,
        )?.name || invalidButton.languageCode;
      toast.error(`Set a button label and navigation for ${language}.`);
      return;
    }
    const longButtonLabel = variants.find(
      (variant) =>
        variant.whatsappButtons.some((button) => button.label.length > 25) ||
        (variant.pushButtonEnabled && variant.pushButtonLabel.length > 25),
    );
    if (longButtonLabel) {
      const language =
        appLanguages.find(
          (item) => item.lang_code === longButtonLabel.languageCode,
        )?.name || longButtonLabel.languageCode;
      toast.error(`${language}: Button labels must be 25 characters or less.`);
      return;
    }
    setManualTemplateSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("variants", JSON.stringify(variants));
      formData.append("category", manualTemplateCategory);
      formData.append("recipients", JSON.stringify(recipients));
      formData.append("channels", JSON.stringify(selectedChannels));
      if (scheduledAt) {
        formData.append("scheduledAt", scheduledAt);
      }
      variants.forEach((variant) => {
        const variantImage = localizedManualImages[variant.languageCode];
        if (variantImage) {
          formData.append(`image_${variant.languageCode}`, variantImage);
        }
      });
      if (selectedChannels.includes("mobilePopup")) {
        formData.append(
          "mobilePopupContent",
          JSON.stringify(mobilePopupContent),
        );
        if (mobilePopupImage) {
          formData.append("popupImage", mobilePopupImage);
        }
      }

      const response = await fetch(
        GetbaseUrl_Url("notification-bulk/meta-template-submit"),
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        },
      );
      const result = await response.json();
      if (!response.ok || !result.status) {
        throw new Error(result.message || "Unable to submit template to Meta.");
      }

      const submittedTemplates = result.data?.templates || [];
      setSubmittedTemplateName(
        submittedTemplates[0]?.templateName || result.data?.templateName || "",
      );
      setSubmittedTemplateStatus(
        submittedTemplates.length
          ? submittedTemplates.map((item) => item.approvalStatus).join(", ")
          : result.data?.approvalStatus || "PENDING",
      );
      toast.success(
        result.message ||
        "Language templates submitted to Meta. They will send to matching customers after approval.",
      );
      onClose();
    } catch (error) {
      toast.error(error.message || "Unable to submit template to Meta.");
    } finally {
      setManualTemplateSubmitting(false);
    }
  };

  const buildNotificationRecipients = () => {
    if (isCustomerList) {
      return selectedCustomers.map((customer) => ({
        userId: userType === "existing" ? customer.id : customer.userId || null,
        fullName: [customer.fullName, customer.lastName]
          .filter(Boolean)
          .join(" "),
        customerId: customer.customerId || "",
        mobileNumber: `${customer.phoneCode || ""}${customer.phoneNumber || ""}`,
        email: customer.email || "",
      }));
    }

    const mobileDigits = (value) => String(value || "").replace(/\D/g, "");
    const recipients = [];
    const usedMobiles = new Set();
    const usedEmails = new Set();

    for (const row of validRows) {
      const rowMobile = mobileDigits(
        `${row.phoneCode || ""}${row.mobileNumber || ""}`,
      );
      const matchingMobile = recipientMobileNumbers.find(
        (value) =>
          mobileDigits(value) === rowMobile ||
          mobileDigits(value).endsWith(row.mobileNumber),
      );
      const matchingEmail = recipientEmailAddresses.find(
        (value) =>
          value.toLowerCase() ===
          String(row.email || "")
            .trim()
            .toLowerCase(),
      );
      if (!matchingMobile && !matchingEmail) continue;
      recipients.push({
        userId: row.userId || null,
        fullName: row.name,
        customerId: row.customerId || "",
        mobileNumber: matchingMobile || "",
        email: matchingEmail || "",
      });
      if (matchingMobile) usedMobiles.add(matchingMobile);
      if (matchingEmail) usedEmails.add(matchingEmail);
    }

    recipientMobileNumbers.forEach((mobileNumber) => {
      if (!usedMobiles.has(mobileNumber)) {
        recipients.push({
          mobileNumber,
          email: "",
          fullName: "",
          customerId: "",
        });
      }
    });
    recipientEmailAddresses.forEach((email) => {
      if (!usedEmails.has(email)) {
        recipients.push({
          email,
          mobileNumber: "",
          fullName: "",
          customerId: "",
        });
      }
    });
    return recipients;
  };

  const dispatchSelectedNotifications = async () => {
    if (selectedChannels.includes("webPush")) {
      toast.error(
        "Web Push bulk delivery is not available yet. Remove Web Push to continue.",
      );
      return;
    }
    if (
      templateType === "automated" &&
      hasNonPopupChannel &&
      showTemplateImageUpload &&
      !image
    ) {
      toast.error("Upload an image for this approved image-header template.");
      return;
    }
    if (
      templateType === "automated" &&
      selectedTemplate?.isManualMetaTemplate &&
      selectedChannels.some((channel) => channel !== "whatsapp")
    ) {
      toast.error(
        "This manually created Meta template can currently be sent through WhatsApp only.",
      );
      return;
    }

    const recipients = buildNotificationRecipients();
    if (!recipients.length) {
      toast.error("Choose at least one recipient.");
      return;
    }

    setBulkSending(true);
    try {
      const formData = new FormData();
      formData.append(
        "payload",
        JSON.stringify({
          templateName: templateKey,
          values: {
            ...templateValues,
            ...(whatsappButtonEnabled && selectedChannels.includes("whatsapp")
              ? { BUTTON_SUFFIX: whatsappNavigation }
              : {}),
          },
          // values: { otp: "123456", validity: "5", ...templateValues },
          // values: {
          //   otp: "123456",
          //   validity: "5",
          //   BUTTON_SUFFIX: "123456",
          //   ...templateValues,
          // },
          whatsappTemplateName:
            selectedTemplate?.whatsapp?.whatsappTemplateName || templateKey,
          channels: selectedChannels,
          recipients,
          scheduledAt,
          pushAction:
            templateType === "automated" &&
              selectedChannels.includes("mobilePush") &&
              whatsappButtonEnabled
              ? {
                enabled: true,
                label: mobilePushActionLabel.trim(),
                navigationKey: whatsappNavigation,
              }
              : null,
          manualContent:
            templateType === "manual" && hasNonPopupChannel
              ? { variants: getManualVariants() }
              : null,
          manualTemplate: selectedTemplate?.isManualMetaTemplate
            ? selectedTemplate.whatsapp
            : null,
          mobilePopupContent: selectedChannels.includes("mobilePopup")
            ? mobilePopupContent
            : null,
        }),
      );
      if (templateType === "manual") {
        getManualVariants().forEach((variant) => {
          const variantImage = localizedManualImages[variant.languageCode];
          if (variantImage) {
            formData.append(`image_${variant.languageCode}`, variantImage);
          }
        });
      } else if (image) {
        formData.append("image", image);
      }
      if (selectedChannels.includes("mobilePopup") && mobilePopupImage) {
        formData.append("popupImage", mobilePopupImage);
      }

      console.log("Form Data: ", formData);

      const response = await fetch(GetbaseUrl_Url("notification-bulk/send"), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Unable to send notification.");
      }

      if (scheduledAt || result.data?.scheduledNotificationId || result.data?.scheduledNotificationIds?.length) {
        toast.success(result.message || "Notification scheduled successfully.");
        onClose();
        return;
      }

      const sent = Number(result.data?.sent || 0);
      const failed = Number(result.data?.failed || 0);

      if (sent)
        toast.success(
          `Notification sent to ${sent} recipient${sent === 1 ? "" : "s"}.`,
        );

      if (failed)
        toast.error(
          `${failed} recipient${failed === 1 ? " was" : "s were"} not delivered. Review the dispatch results.`,
        );

      if (!sent && result.message) toast.error(result.message);
      if (sent > 0) onClose();
    } catch (error) {
      toast.error(error.message || "Unable to send notification.");
    } finally {
      setBulkSending(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!recipientsCount) return toast.error("Choose at least one recipient");
    if (!selectedChannels.length)
      return toast.error("Choose at least one enabled channel");
    if (selectedChannels.includes("mobilePopup")) {
      if (
        !mobilePopupContent.title.trim() ||
        !mobilePopupContent.description.trim()
      ) {
        return toast.error(
          "Enter a title and description for the mobile popup.",
        );
      }
      if (
        mobilePopupContent.title.trim().length > 60 ||
        mobilePopupContent.description.trim().length > 1024 ||
        mobilePopupContent.buttonValue.trim().length > 100
      ) {
        return toast.error(
          "Mobile popup title, description, or button value is too long.",
        );
      }
      if (
        mobilePopupImage &&
        !["image/jpeg", "image/png"].includes(mobilePopupImage.type)
      ) {
        return toast.error("Mobile popup images must be JPG or PNG files.");
      }
      if (mobilePopupImage && mobilePopupImage.size > 5 * 1024 * 1024) {
        return toast.error("Mobile popup images must be 5 MB or smaller.");
      }
    }
    if (
      templateType === "automated" &&
      whatsappButtonEnabled &&
      !whatsappNavigation
    )
      return toast.error("Select a navigation for the button.");
    if (
      templateType === "automated" &&
      selectedChannels.includes("mobilePush") &&
      whatsappButtonEnabled &&
      !mobilePushActionLabel.trim()
    )
      return toast.error("Enter a label for the mobile push action button.");
    if (
      templateType === "automated" &&
      hasNonPopupChannel &&
      !templateKey
    )
      return toast.error("Choose a notification template");
    if (templateType === "manual" && hasNonPopupChannel) {
      const missingLanguage = getManualVariants().find(
        (variant) => !variant.title.trim() || !variant.message.trim(),
      );
      if (missingLanguage) {
        const language =
          appLanguages.find(
            (item) => item.lang_code === missingLanguage.languageCode,
          )?.name || missingLanguage.languageCode;
        return toast.error(`Enter a title and message for ${language}.`);
      }
      if (selectedChannels.includes("mobilePush")) {
        const invalidPushAction = getManualVariants().find(
          (variant) =>
            variant.pushButtonEnabled &&
            (!variant.pushNavigation || !variant.pushButtonLabel.trim()),
        );
        if (invalidPushAction) {
          const language =
            appLanguages.find(
              (item) => item.lang_code === invalidPushAction.languageCode,
            )?.name || invalidPushAction.languageCode;
          return toast.error(
            `Set a button label and navigation for ${language}.`,
          );
        }
        const longPushLabel = getManualVariants().find(
          (variant) =>
            variant.pushButtonEnabled &&
            variant.pushButtonLabel.trim().length > 25,
        );
        if (longPushLabel) {
          const language =
            appLanguages.find(
              (item) => item.lang_code === longPushLabel.languageCode,
            )?.name || longPushLabel.languageCode;
          return toast.error(
            `${language}: Mobile push button labels must be 25 characters or less.`,
          );
        }
      }
    }
    if (templateType === "manual") {
      if (selectedChannels.includes("whatsapp")) {
        await createManualMetaTemplate();
        return;
      }

      await dispatchSelectedNotifications();
      return;
    }

    if (selectedChannels.includes("whatsapp")) {
      const whatsappTemplateName =
        selectedTemplate?.whatsapp?.whatsappTemplateName || templateKey;
      if (!selectedTemplate?.whatsapp || !whatsappTemplateName) {
        return toast.error(
          "This selected template has no WhatsApp template configured.",
        );
      }

      setTemplateApprovalLoading(true);
      try {
        const result = await fetchMetaTemplateStatus(whatsappTemplateName);
        const status = String(
          result.approvalStatus || "NOT_FOUND",
        ).toUpperCase();
        setAutomatedTemplateMeta({
          templateName: whatsappTemplateName,
          approvalStatus: status,
          hasImageHeader: result.hasImageHeader === true,
        });
        if (status === "APPROVED") {
          if (result.hasImageHeader && !image) {
            return toast.error(
              "Upload an image for this approved image-header template.",
            );
          }
          await dispatchSelectedNotifications();
          return;
        }
        setTemplateApprovalName(whatsappTemplateName);
        setTemplateApprovalStatus(status);
        setTemplateApprovalOpen(true);
      } catch (error) {
        toast.error(
          error.message || "Unable to verify template approval with Meta.",
        );
      } finally {
        setTemplateApprovalLoading(false);
      }
      return;
    }

    await dispatchSelectedNotifications();
  };

  const renderNavigationPicker = (owner, selectedSlug, onSelect) => (
    <div className="relative max-w-xl">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={
          navigationDropdownOpen && navigationPickerLanguage === owner
        }
        onClick={() => {
          const isOpen =
            navigationDropdownOpen && navigationPickerLanguage === owner;
          setNavigationPickerLanguage(owner);
          setNavigationDropdownOpen(!isOpen);
        }}
        className={`${INPUT_CLASS} flex items-center justify-between text-left`}
      >
        <span className="truncate">
          {navigationOptions.find((option) => option.slug === selectedSlug)
            ?.name ||
            selectedSlug ||
            "Select navigation"}
        </span>
        <ChevronDown size={16} className="shrink-0" />
      </button>

      {navigationDropdownOpen && navigationPickerLanguage === owner && (
        <div className="absolute z-30 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg">
          <input
            type="search"
            role="combobox"
            aria-label="Search WhatsApp button navigation"
            aria-expanded="true"
            autoComplete="off"
            value={navigationSearch}
            onChange={(event) => {
              setNavigationSearch(event.target.value);
              setNavigationOptions([]);
              setNavigationPage(0);
              setNavigationError("");
              setNavigationLoading(true);
            }}
            placeholder="Search navigation"
            className="h-10 w-full border-b border-gray-200 px-3 text-sm outline-none"
          />
          <div
            role="listbox"
            aria-label="Navigation options"
            className="max-h-56 overflow-y-auto p-1"
          >
            {navigationOptions.map((option) => (
              <button
                key={option.slug}
                type="button"
                role="option"
                aria-selected={option.slug === selectedSlug}
                onClick={() => {
                  onSelect(option.slug);
                  setNavigationDropdownOpen(false);
                }}
                className="flex w-full items-center justify-between rounded px-3 py-2 text-left text-sm hover:bg-green-50"
              >
                <span>
                  {option.name}{" "}
                  <span className="text-gray-500">({option.slug})</span>
                </span>
                {option.slug === selectedSlug && (
                  <Check size={15} className="text-green-700" />
                )}
              </button>
            ))}

            {navigationLoading && (
              <p className="px-3 py-2 text-center text-xs text-gray-500">
                Loading navigations...
              </p>
            )}
            {!navigationLoading &&
              !navigationError &&
              !navigationOptions.length && (
                <p className="px-3 py-2 text-center text-xs text-gray-500">
                  No navigations found.
                </p>
              )}
            {navigationError && (
              <div className="px-3 py-2 text-center text-xs text-red-600">
                {navigationError}
                <button
                  type="button"
                  onClick={() =>
                    loadNavigationOptions(
                      navigationPage
                        ? navigationPage + (navigationOptions.length ? 1 : 0)
                        : 1,
                      navigationSearch,
                      navigationOptions.length > 0,
                    )
                  }
                  className="ml-2 underline"
                >
                  Retry
                </button>
              </div>
            )}
            {!navigationLoading && navigationPage < navigationTotalPages && (
              <button
                type="button"
                onClick={() =>
                  loadNavigationOptions(
                    navigationPage + 1,
                    navigationSearch,
                    true,
                  )
                }
                className="w-full border-t border-gray-100 px-3 py-2 text-xs text-green-700 hover:bg-green-50"
              >
                Load more
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const inputFile = (event) => handleExcel(event.target.files?.[0]);
  const uploadRowsProcessed =
    validRows.length > 0 && validRows.every((row) => row.importStatus);

  const downloadSampleExcel = () => {
    const worksheet = XLSX.utils.aoa_to_sheet([
      ["SI no", "Name", "phone_code", "mobile_number", "email"],
      [1, "Sample Customer", "+91", "9876543210", "customer@example.com"],
    ]);
    worksheet["!cols"] = [
      { wch: 10 },
      { wch: 24 },
      { wch: 14 },
      { wch: 18 },
      { wch: 30 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Customers");
    XLSX.writeFile(workbook, "notification-customers-sample.xlsx");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-6"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-composer-title"
      >
        <header className="flex items-center justify-between bg-green-800 px-5 py-4 text-white sm:px-7">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
              <Bell size={18} />
            </span>
            <div>
              <h2
                id="notification-composer-title"
                className="text-base font-semibold"
              >
                Send notification
              </h2>
              <p className="text-xs text-green-100">
                Compose a customer campaign
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/15 hover:text-white"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </header>

        <form
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="space-y-6 p-5 sm:p-7">
            <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
              <FieldLabel>User type</FieldLabel>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {[
                  { value: "existing", label: "Existing customers" },
                  { value: "new", label: "New customers" },
                  { value: "contacted", label: "Contacted Customer" },
                  { value: "subscribe", label: "Subscribed Customer" },
                ].map((option) => (
                  <label key={option.value} className={OPTION_CLASS}>
                    <input
                      type="radio"
                      name="userType"
                      value={option.value}
                      checked={userType === option.value}
                      onChange={() => setUserType(option.value)}
                      className="accent-green-600"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </section>

            {userType === "existing" ? (
              <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
                <FieldLabel>Customers</FieldLabel>
                <div className="space-y-3">
                  <label className={OPTION_CLASS}>
                    <input
                      type="checkbox"
                      checked={allCustomersSelected}
                      onChange={toggleAllCustomers}
                      disabled={customerLoading || !customers.length}
                      className="accent-green-600"
                    />
                    Select all matching customers
                  </label>
                  <div className="grid gap-3 md:grid-cols-2">
                    <ChoiceGroup
                      label="Account status"
                      allLabel="All"
                      values={accountStatuses}
                      choices={[
                        { value: "active", label: "Active" },
                        { value: "inactive", label: "Inactive" },
                      ]}
                      onToggle={handleAccountStatusToggle}
                    />
                    {!accountStatuses.includes("inactive") && (
                      <ChoiceGroup
                        label="Payment status"
                        allLabel="All"
                        values={paymentStatuses}
                        choices={[
                          { value: "paid", label: "Paid" },
                          { value: "unpaid", label: "Unpaid" },
                        ]}
                        onToggle={handlePaymentStatusToggle}
                      />
                    )}
                  </div>
                  {paymentStatuses.length > 0 && (
                    <div className="grid gap-3 md:grid-cols-2">
                      <ChoiceGroup
                        label="Feature"
                        allLabel="All features"
                        values={selectedFeatures}
                        choices={featureSettings.map((feature) => ({
                          value: feature.key,
                          label: feature.label,
                        }))}
                        onToggle={handleFeatureToggle}
                      />
                      {selectedFeatures.length > 0 && (
                        <ChoiceGroup
                          label="Feature activity"
                          allLabel="All"
                          values={featureActivityStatuses}
                          choices={[
                            { value: "active", label: "Active in feature" },
                            { value: "inactive", label: "Inactive in feature" },
                          ]}
                          onToggle={(value) =>
                            toggleChoice(
                              featureActivityStatuses,
                              setFeatureActivityStatuses,
                              value,
                            )
                          }
                        />
                      )}
                    </div>
                  )}
                  {paymentStatuses.length > 0 &&
                    selectedFeatures.some(
                      (feature) => FEATURE_TYPE_OPTIONS[feature],
                    ) && (
                      <div className="grid gap-3 md:grid-cols-2">
                        {selectedFeatures
                          .filter((feature) => FEATURE_TYPE_OPTIONS[feature])
                          .map((feature) => (
                            <label key={feature} className="block space-y-1.5">
                              <span className="text-xs font-medium text-gray-500">
                                {featureSettings.find(
                                  (item) => item.key === feature,
                                )?.label || feature}{" "}
                                type
                              </span>
                              <select
                                value={featureTypeFilters[feature] || "all"}
                                onChange={(event) =>
                                  handleFeatureTypeChange(
                                    feature,
                                    event.target.value,
                                  )
                                }
                                className={INPUT_CLASS}
                              >
                                <option value="all">All types</option>
                                {FEATURE_TYPE_OPTIONS[feature].map((option) => (
                                  <option
                                    key={option.value}
                                    value={option.value}
                                  >
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ))}
                      </div>
                    )}
                  {paymentStatuses.length > 0 &&
                    selectedFeatures.length > 0 && (
                      <p className="text-xs text-gray-500">
                        Activity and payment windows use each feature's User
                        Status Settings, calculated back from today.
                      </p>
                    )}
                  <div className="relative">
                    <Search
                      size={17}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      value={customerSearch}
                      onChange={(event) =>
                        setCustomerSearch(event.target.value)
                      }
                      placeholder="Search customer name, ID, or mobile"
                      className={`${INPUT_CLASS} pl-9`}
                    />
                  </div>
                  <div className="max-h-40 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
                    {customerLoading ? (
                      <div className="flex items-center justify-center gap-2 p-5 text-sm text-gray-500">
                        <Loader2 size={16} className="animate-spin" />
                        Searching customers
                      </div>
                    ) : customers.length ? (
                      customers.map((customer) => {
                        const selected = selectedCustomers.some(
                          (item) => item.id === customer.id,
                        );
                        return (
                          <label
                            key={customer.id}
                            className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-gray-50"
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleCustomer(customer)}
                              className="accent-green-600"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-gray-800">
                                {[customer.fullName, customer.lastName]
                                  .filter(Boolean)
                                  .join(" ") || "Unnamed customer"}
                              </span>
                              <span className="block text-xs text-gray-500">
                                {customer.customerId || "No customer ID"} ·{" "}
                                {formatPhoneNumber(customer) || "No mobile"}
                              </span>
                            </span>
                            {selected && (
                              <Check size={16} className="text-green-600" />
                            )}
                          </label>
                        );
                      })
                    ) : (
                      <p className="p-4 text-sm text-gray-500">
                        No matching customers
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">
                    {selectedCustomers.length} selected
                    {customerTotalCount > customers.length &&
                      ` · Showing the first ${customers.length} of ${customerTotalCount} matching customers (500 max per send)`}
                  </p>
                </div>
              </section>
            ) : isSimpleList ? (
              <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
                <FieldLabel>
                  {userType === "contacted"
                    ? "Contacted customers"
                    : "Subscribers"}
                </FieldLabel>
                <div className="space-y-3">
                  <label className={OPTION_CLASS}>
                    <input
                      type="checkbox"
                      checked={allCustomersSelected}
                      onChange={toggleAllCustomers}
                      disabled={!customers.length}
                      className="accent-green-600"
                    />
                    All
                  </label>
                  <div className="relative">
                    <Search
                      size={17}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      value={customerSearch}
                      onChange={(event) =>
                        setCustomerSearch(event.target.value)
                      }
                      placeholder="Search name, email, or mobile"
                      className={`${INPUT_CLASS} pl-9`}
                    />
                  </div>
                  <div className="max-h-40 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
                    {customerLoading ? (
                      <div className="flex items-center justify-center gap-2 p-5 text-sm text-gray-500">
                        <Loader2 size={16} className="animate-spin" />
                        Loading
                      </div>
                    ) : customers.length ? (
                      customers.map((customer) => {
                        const selected = selectedCustomers.some(
                          (item) => item.id === customer.id,
                        );
                        return (
                          <label
                            key={customer.id}
                            className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-gray-50"
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleCustomer(customer)}
                              className="accent-green-600"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-gray-800">
                                {[customer.fullName, customer.lastName]
                                  .filter(Boolean)
                                  .join(" ") || "Unnamed"}
                              </span>
                              <span className="block truncate text-xs text-gray-500">
                                {customer.email || "No email"}
                                {userType === "contacted" &&
                                  ` · ${formatPhoneNumber(customer)}`}
                              </span>
                            </span>
                            {selected && (
                              <Check size={16} className="text-green-600" />
                            )}
                          </label>
                        );
                      })
                    ) : (
                      <p className="p-4 text-sm text-gray-500">
                        No customers found
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">
                    {selectedCustomers.length} selected
                  </p>
                </div>
              </section>
            ) : (
              <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
                <FieldLabel>New customers</FieldLabel>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <FileSpreadsheet size={17} />
                    Upload customer Excel
                  </button>
                  <button
                    type="button"
                    onClick={downloadSampleExcel}
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <Download size={16} />
                    Download sample
                  </button>
                  <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-green-50 px-4 text-sm font-medium text-green-700 hover:bg-green-100">
                    <Upload size={16} />
                    Choose file
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={inputFile}
                    />
                  </label>
                  {parsing && (
                    <Loader2
                      size={17}
                      className="animate-spin text-green-600"
                    />
                  )}
                  {(validRows.length > 0 || invalidRows.length > 0) && (
                    <button
                      type="button"
                      onClick={() => setUploadOpen(true)}
                      className="text-sm text-green-700 underline"
                    >
                      {validRows.length} valid · {invalidRows.length} invalid
                    </button>
                  )}
                  <p className="w-full text-xs text-gray-500">
                    Required columns: SI no, Name, phone_code, mobile_number.
                    Email is optional. Save customers or send them to the
                    notification recipient fields.
                  </p>
                  <div className="grid w-full gap-3 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="notification-recipient-mobile"
                        className="text-sm font-medium text-gray-700"
                      >
                        Mobile numbers
                      </label>
                      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-gray-200 px-2 py-1.5 focus-within:border-green-500 focus-within:ring-2 focus-within:ring-green-100">
                        {recipientMobileNumbers.map((mobile) => (
                          <span
                            key={mobile}
                            className="inline-flex max-w-full items-center gap-1 rounded-md bg-green-50 px-2 py-1 text-xs text-green-800"
                          >
                            <span className="truncate">{mobile}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setRecipientMobileNumbers((current) =>
                                  current.filter((item) => item !== mobile),
                                )
                              }
                              aria-label={`Remove mobile ${mobile}`}
                              className="shrink-0 text-green-700 hover:text-red-600"
                            >
                              <X size={13} />
                            </button>
                          </span>
                        ))}
                        <input
                          id="notification-recipient-mobile"
                          type="tel"
                          inputMode="tel"
                          value={mobileDraft}
                          onChange={(event) =>
                            setMobileDraft(event.target.value)
                          }
                          onKeyDown={(event) =>
                            handleRecipientKeyDown("mobile", event)
                          }
                          placeholder="Enter 10-digit number, press Enter"
                          className="h-7 min-w-44 flex-1 border-0 bg-transparent px-1 text-sm outline-none placeholder:text-gray-400"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="notification-recipient-email"
                        className="text-sm font-medium text-gray-700"
                      >
                        Email addresses
                      </label>
                      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-gray-200 px-2 py-1.5 focus-within:border-green-500 focus-within:ring-2 focus-within:ring-green-100">
                        {recipientEmailAddresses.map((email) => (
                          <span
                            key={email}
                            className="inline-flex max-w-full items-center gap-1 rounded-md bg-green-50 px-2 py-1 text-xs text-green-800"
                          >
                            <span className="truncate">{email}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setRecipientEmailAddresses((current) =>
                                  current.filter((item) => item !== email),
                                )
                              }
                              aria-label={`Remove email ${email}`}
                              className="shrink-0 text-green-700 hover:text-red-600"
                            >
                              <X size={13} />
                            </button>
                          </span>
                        ))}
                        <input
                          id="notification-recipient-email"
                          type="email"
                          value={emailDraft}
                          onChange={(event) =>
                            setEmailDraft(event.target.value)
                          }
                          onKeyDown={(event) =>
                            handleRecipientKeyDown("email", event)
                          }
                          placeholder="Enter email address, press Enter"
                          className="h-7 min-w-44 flex-1 border-0 bg-transparent px-1 text-sm outline-none placeholder:text-gray-400"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
              <FieldLabel>Template type</FieldLabel>
              <div className="flex gap-5">
                {[
                  { value: "manual", label: "Manual" },
                  { value: "automated", label: "Automated template" },
                ].map((option) => (
                  <label key={option.value} className={OPTION_CLASS}>
                    <input
                      type="radio"
                      name="templateType"
                      value={option.value}
                      checked={templateType === option.value}
                      onChange={() => setTemplateType(option.value)}
                      className="accent-green-600"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </section>

            <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
              <FieldLabel>Channel</FieldLabel>
              <div className="flex flex-wrap gap-x-6 gap-y-3">
                {configLoading ? (
                  <span className="text-sm text-gray-500">
                    Loading available channels...
                  </span>
                ) : availableChannels.length ? (
                  availableChannels.map(({ key, label }) => (
                    <label key={key} className={OPTION_CLASS}>
                      <input
                        type="radio"
                        name="notification-channel"
                        value={key}
                        checked={selectedChannels[0] === key}
                        onChange={() => {
                          setSelectedChannels([key]);
                          setPreviewChannel(key);
                          if (!["whatsapp", "mobilePush"].includes(key)) {
                            setWhatsappButtonEnabled(false);
                            setWhatsappNavigation("");
                            setMobilePushActionLabel("");
                            setNavigationDropdownOpen(false);
                            setNavigationSearch("");
                          }
                        }}
                        className="accent-green-600"
                      />
                      {label}
                    </label>
                  ))
                ) : (
                  <span className="text-sm text-amber-700">
                    No notification channels are currently enabled.
                  </span>
                )}
              </div>
            </section>

            {templateType === "automated" &&
              selectedChannels.some((channel) =>
                ["whatsapp", "mobilePush"].includes(channel),
              ) && (
                <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
                  <FieldLabel>
                    {selectedChannels.includes("mobilePush")
                      ? "Mobile push action"
                      : "WhatsApp button"}
                  </FieldLabel>
                  <div className="space-y-3">
                    <label className={OPTION_CLASS}>
                      <input
                        type="checkbox"
                        checked={whatsappButtonEnabled}
                        onChange={(event) => {
                          setWhatsappButtonEnabled(event.target.checked);
                          if (!event.target.checked) {
                            setWhatsappNavigation("");
                            setNavigationDropdownOpen(false);
                          }
                        }}
                        className="accent-green-600"
                      />
                      {selectedChannels.includes("mobilePush")
                        ? "Add a button to the notification"
                        : "Add a navigation button"}
                    </label>

                    {whatsappButtonEnabled && (
                      <>
                        {selectedChannels.includes("mobilePush") && (
                          <>
                            <input
                              value={mobilePushActionLabel}
                              onChange={(event) =>
                                setMobilePushActionLabel(event.target.value)
                              }
                              maxLength={25}
                              placeholder="Button label (up to 25 characters)"
                              className={INPUT_CLASS}
                            />
                            <p className="text-xs text-amber-700">
                              Showing a visible action button also requires
                              mobile app support.
                            </p>
                          </>
                        )}
                        {renderNavigationPicker(
                          "automated",
                          whatsappNavigation,
                          setWhatsappNavigation,
                        )}
                        <p className="mt-1 text-xs text-gray-500">
                          {selectedChannels.includes("mobilePush")
                            ? "The button will pass this navigation key to the mobile app."
                            : "The selected route is used as the WhatsApp URL button parameter."}
                        </p>
                      </>
                    )}
                  </div>
                </section>
              )}

            {hasNonPopupChannel &&
              (templateType === "automated" ? (
                <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
                  <FieldLabel>Template</FieldLabel>
                  <div className="space-y-3">
                    <div className="relative">
                      <input
                        type="search"
                        role="combobox"
                        aria-label="Search notification templates"
                        aria-expanded={templateListOpen}
                        aria-controls="notification-template-options"
                        autoComplete="off"
                        value={templateSearch}
                        onChange={(event) =>
                          handleTemplateSearch(event.target.value)
                        }
                        onFocus={() => setTemplateListOpen(true)}
                        onBlur={() =>
                          setTimeout(() => setTemplateListOpen(false), 120)
                        }
                        placeholder={
                          configLoading
                            ? "Loading templates..."
                            : "Search templates"
                        }
                        className={INPUT_CLASS}
                        disabled={configLoading}
                      />
                      {templateListOpen && !configLoading && (
                        <div
                          id="notification-template-options"
                          role="listbox"
                          className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
                          onScroll={(event) => {
                            const { scrollTop, clientHeight, scrollHeight } =
                              event.currentTarget;
                            if (scrollTop + clientHeight >= scrollHeight - 24) {
                              setVisibleTemplateCount((count) =>
                                Math.min(
                                  count + 50,
                                  matchingTemplateEntries.length,
                                ),
                              );
                            }
                          }}
                        >
                          {visibleTemplateEntries.length ? (
                            visibleTemplateEntries.map(([key]) => (
                              <button
                                key={key}
                                type="button"
                                role="option"
                                aria-selected={templateKey === key}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => handleTemplateChange(key)}
                                className={`block w-full px-3 py-2 text-left text-sm hover:bg-green-50 ${templateKey === key ? "bg-green-50 font-medium text-green-800" : "text-gray-700"}`}
                              >
                                {key}
                              </button>
                            ))
                          ) : (
                            <p className="px-3 py-2 text-sm text-gray-500">
                              No matching templates
                            </p>
                          )}
                          {visibleTemplateEntries.length <
                            matchingTemplateEntries.length && (
                              <p className="px-3 py-2 text-center text-xs text-gray-500">
                                Scroll for more templates
                              </p>
                            )}
                        </div>
                      )}
                    </div>
                    {selectedTemplate && (
                      <>
                        <div className="flex flex-wrap gap-2 border-b border-gray-200">
                          {selectedChannels.map((channel) => (
                            <button
                              key={channel}
                              type="button"
                              onClick={() => setPreviewChannel(channel)}
                              className={`border-b-2 px-2 py-2 text-sm ${previewChannel === channel ? "border-green-600 font-semibold text-green-700" : "border-transparent text-gray-500"}`}
                            >
                              {CHANNELS.find((item) => item.key === channel)
                                ?.label || channel}
                            </button>
                          ))}
                        </div>
                        {preview ? (
                          <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
                            <p className="text-xs font-medium uppercase text-gray-500">
                              {preview.subject || ""}
                            </p>
                            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words font-sans text-sm text-gray-700">
                              {preview.message ||
                                "No message configured for this channel."}
                            </pre>
                          </div>
                        ) : (
                          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                            <AlertCircle
                              size={17}
                              className="mt-0.5 shrink-0"
                            />
                            This template has no content configured for{" "}
                            {CHANNELS.find(
                              (item) => item.key === previewChannel,
                            )?.label ||
                              previewChannel ||
                              "the selected channel"}
                            .
                          </div>
                        )}

                        {requiredVariables.length > 0 && (
                          <div className="grid gap-2 md:grid-cols-2">
                            {requiredVariables.map((name) => (
                              <input
                                key={name}
                                value={templateValues[name] || ""}
                                onChange={(e) =>
                                  setTemplateValues((cur) => ({
                                    ...cur,
                                    [name]: e.target.value,
                                  }))
                                }
                                placeholder={`Value for ${name}`}
                                className={INPUT_CLASS}
                              />
                            ))}
                          </div>
                        )}
                      </>
                    )}
                    {selectedChannels.includes("whatsapp") &&
                      selectedTemplate?.whatsapp && (
                        <p className="text-xs text-gray-500">
                          Meta template status:{" "}
                          {automatedTemplateMetaLoading
                            ? "Checking..."
                            : automatedTemplateMeta?.templateName ===
                              selectedWhatsAppTemplateName
                              ? automatedTemplateMeta.approvalStatus
                              : "Not checked"}
                        </p>
                      )}
                  </div>
                </section>
              ) : (
                <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
                  <FieldLabel>Manual template</FieldLabel>
                  <div className="space-y-3">
                    <div className="rounded-lg border border-gray-200 p-3">
                      <p className="mb-2 text-sm font-medium text-gray-700">
                        Languages ({selectedLanguageCodes.length})
                      </p>
                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        {appLanguages.map((language) => (
                          <label
                            key={language.lang_code}
                            className={`${OPTION_CLASS} ${language.lang_code === "en" ? "opacity-70" : ""
                              }`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedLanguageCodes.includes(
                                language.lang_code,
                              )}
                              onChange={() =>
                                toggleLanguage(language.lang_code)
                              }
                              disabled={language.lang_code === "en"}
                              className="accent-green-600"
                            />
                            {language.name}
                            {language.lang_code === "en" && " (default)"}
                          </label>
                        ))}
                      </div>
                    </div>
                    {selectedChannels.includes("whatsapp") && (
                      <select
                        value={manualTemplateCategory}
                        onChange={(event) =>
                          setManualTemplateCategory(event.target.value)
                        }
                        className={INPUT_CLASS}
                        aria-label="Meta template category"
                      >
                        <option value="UTILITY">Utility template</option>
                        <option value="MARKETING">Marketing template</option>
                      </select>
                    )}
                    <div className="space-y-4">
                      {selectedLanguageCodes.map((languageCode) => {
                        const language = appLanguages.find(
                          (item) => item.lang_code === languageCode,
                        );
                        const content = getLocalizedManualContent(languageCode);
                        return (
                          <div
                            key={languageCode}
                            className="space-y-2 rounded-lg border border-gray-200 p-3"
                          >
                            <p className="text-sm font-semibold text-gray-800">
                              {language?.name || languageCode} content
                            </p>
                            <input
                              value={content.title}
                              onChange={(event) =>
                                updateLocalizedManualContent(
                                  languageCode,
                                  "title",
                                  event.target.value,
                                )
                              }
                              maxLength={60}
                              placeholder={
                                selectedChannels.includes("mobilePopup")
                                  ? "Popup title"
                                  : "Notification title"
                              }
                              className={INPUT_CLASS}
                            />
                            <textarea
                              value={content.message}
                              onChange={(event) =>
                                updateLocalizedManualContent(
                                  languageCode,
                                  "message",
                                  event.target.value,
                                )
                              }
                              rows={5}
                              maxLength={1024}
                              placeholder="Write the message for this language (up to 1024 characters)"
                              className="w-full resize-y rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
                            />
                            {selectedChannels.includes("email") && (
                              <div className="space-y-2 rounded-lg border border-gray-200 p-3">
                                <p className="text-sm font-medium text-gray-700">
                                  Email HTML preview
                                </p>
                                <iframe
                                  title={`${language?.name || languageCode} email HTML preview`}
                                  sandbox=""
                                  srcDoc={buildEmailPreviewHtml(content.message)}
                                  className="h-72 w-full rounded border border-gray-200 bg-white"
                                />
                              </div>
                            )}
                            {selectedChannels.includes("whatsapp") && (
                              <div className="space-y-3 rounded-md bg-gray-50 p-3">
                                <div className="flex items-center justify-between gap-3">
                                  <p className="text-sm font-medium text-gray-700">
                                    WhatsApp buttons (
                                    {content.whatsappButtons.length}/2)
                                  </p>
                                  {content.whatsappButtons.length < 2 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        addLocalizedWhatsAppButton(languageCode)
                                      }
                                      className="rounded-md border border-green-200 px-3 py-1.5 text-sm font-medium text-green-700 hover:bg-green-50"
                                    >
                                      + Add button
                                    </button>
                                  )}
                                </div>
                                {content.whatsappButtons.map(
                                  (button, buttonIndex) => (
                                    <div
                                      key={`${languageCode}-whatsapp-${buttonIndex}`}
                                      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
                                    >
                                      <input
                                        value={button.label}
                                        onChange={(event) =>
                                          updateLocalizedWhatsAppButton(
                                            languageCode,
                                            buttonIndex,
                                            "label",
                                            event.target.value,
                                          )
                                        }
                                        maxLength={25}
                                        placeholder="Button label (up to 25 characters)"
                                        className={INPUT_CLASS}
                                        aria-label={`${language?.name || languageCode} WhatsApp button ${buttonIndex + 1} label`}
                                      />
                                      {renderNavigationPicker(
                                        `whatsapp-${languageCode}-${buttonIndex}`,
                                        button.navigation,
                                        (slug) =>
                                          updateLocalizedWhatsAppButton(
                                            languageCode,
                                            buttonIndex,
                                            "navigation",
                                            slug,
                                          ),
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          removeLocalizedWhatsAppButton(
                                            languageCode,
                                            buttonIndex,
                                          );
                                          if (
                                            navigationPickerLanguage ===
                                            `whatsapp-${languageCode}-${buttonIndex}`
                                          ) {
                                            setNavigationDropdownOpen(false);
                                          }
                                        }}
                                        aria-label={`Remove WhatsApp button ${buttonIndex + 1}`}
                                        className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-red-50 hover:text-red-600"
                                      >
                                        <X size={16} />
                                      </button>
                                    </div>
                                  ),
                                )}
                              </div>
                            )}
                            {selectedChannels.includes("mobilePush") && (
                              <div className="space-y-3 rounded-md bg-gray-50 p-3">
                                <label className={OPTION_CLASS}>
                                  <input
                                    type="checkbox"
                                    checked={content.pushButtonEnabled}
                                    onChange={(event) => {
                                      updateLocalizedManualContent(
                                        languageCode,
                                        "pushButtonEnabled",
                                        event.target.checked,
                                      );
                                      if (
                                        !event.target.checked &&
                                        navigationPickerLanguage ===
                                        `push-${languageCode}`
                                      ) {
                                        setNavigationDropdownOpen(false);
                                      }
                                    }}
                                    className="accent-green-600"
                                  />
                                  Add a mobile push button for{" "}
                                  {language?.name || languageCode}
                                </label>
                                {content.pushButtonEnabled && (
                                  <div className="flex gap-3">
                                    <div className="w-1/2">
                                      <input
                                        value={content.pushButtonLabel}
                                        onChange={(event) =>
                                          updateLocalizedManualContent(
                                            languageCode,
                                            "pushButtonLabel",
                                            event.target.value,
                                          )
                                        }
                                        maxLength={25}
                                        placeholder="Button label (up to 25 characters)"
                                        aria-label={`${language?.name || languageCode} mobile push button label`}
                                        className={INPUT_CLASS}
                                      />
                                    </div>
                                    <div className="w-1/2">
                                      {renderNavigationPicker(
                                        `push-${languageCode}`,
                                        content.pushNavigation,
                                        (slug) =>
                                          updateLocalizedManualContent(
                                            languageCode,
                                            "pushNavigation",
                                            slug,
                                          ),
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                            {selectedChannels.length > 0 && (
                              <div className="space-y-2 rounded-md bg-gray-50 p-3">
                                <label className="block text-xs font-medium text-gray-600">
                                  Image for {language?.name || languageCode}{" "}
                                  content (optional)
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png"
                                    onChange={(event) => {
                                      updateLocalizedManualImage(
                                        languageCode,
                                        event.target.files?.[0] || null,
                                      );
                                      event.target.value = "";
                                    }}
                                    className="mt-2 block max-w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-sm"
                                  />
                                </label>
                                {localizedManualImages[languageCode] && (
                                  <div className="flex items-center justify-between gap-3 text-xs text-gray-600">
                                    <span className="truncate">
                                      {localizedManualImages[languageCode].name}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateLocalizedManualImage(
                                          languageCode,
                                          null,
                                        )
                                      }
                                      className="inline-flex shrink-0 items-center gap-1 text-red-600"
                                    >
                                      <Trash2 size={14} />
                                      Remove
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-xs text-gray-500">
                      English is the default for customers without a state
                      language match. WhatsApp submits one Meta template per
                      selected language and sends after approval. Image headers
                      accept JPG or PNG up to 5 MB.
                    </p>
                    {submittedTemplateName && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
                        <span>
                          {submittedTemplateName}:{" "}
                          {submittedTemplateStatus || "PENDING"}
                        </span>
                        <button
                          type="button"
                          onClick={recheckSubmittedTemplate}
                          disabled={templateApprovalLoading}
                          className="inline-flex items-center gap-2 text-sm font-medium text-blue-800 hover:text-blue-950 disabled:opacity-60"
                        >
                          {templateApprovalLoading && (
                            <Loader2 size={15} className="animate-spin" />
                          )}
                          Check approval
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              ))}

            {selectedChannels.includes("mobilePopup") && (
              <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
                <FieldLabel>Mobile popup</FieldLabel>
                <div className="space-y-3 rounded-lg border border-gray-200 p-3">
                  {/* <p className="text-xs text-gray-500">
                    Mobile popup content is sent in English and is delivered
                    only to the selected recipients.
                  </p> */}
                  <input
                    value={mobilePopupContent.title}
                    onChange={(event) =>
                      setMobilePopupContent((current) => ({
                        ...current,
                        title: event.target.value,
                      }))
                    }
                    maxLength={60}
                    placeholder="Popup title"
                    className={INPUT_CLASS}
                  />
                  <textarea
                    value={mobilePopupContent.description}
                    onChange={(event) =>
                      setMobilePopupContent((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    rows={4}
                    maxLength={1024}
                    placeholder="Popup description"
                    className="w-full resize-y rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
                  />
                  <input
                    value={mobilePopupContent.buttonValue}
                    onChange={(event) =>
                      setMobilePopupContent((current) => ({
                        ...current,
                        buttonValue: event.target.value,
                      }))
                    }
                    maxLength={100}
                    placeholder="Button value (optional)"
                    className={INPUT_CLASS}
                  />
                  <div className="space-y-2 rounded-md bg-gray-50 p-3">
                    <label className="block text-xs font-medium text-gray-600">
                      Popup image (optional, JPG/PNG up to 5 MB)
                      <input
                        type="file"
                        accept="image/jpeg,image/png"
                        onChange={(event) => {
                          updateMobilePopupImage(event.target.files?.[0] || null);
                          event.target.value = "";
                        }}
                        className="mt-2 block max-w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-sm"
                      />
                    </label>
                    {mobilePopupImage && (
                      <div className="flex items-center justify-between gap-3 text-xs text-gray-600">
                        <span className="truncate">{mobilePopupImage.name}</span>
                        <button
                          type="button"
                          onClick={() => updateMobilePopupImage(null)}
                          className="inline-flex shrink-0 items-center gap-1 text-red-600"
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {hasNonPopupChannel &&
              showTemplateImageUpload &&
              templateType === "automated" && (
                <section className="grid gap-3 sm:grid-cols-[150px_1fr] sm:items-start">
                  <FieldLabel>Header image</FieldLabel>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={(event) =>
                        setImage(event.target.files?.[0] || null)
                      }
                      className="max-w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-sm"
                    />
                    {image && (
                      <button
                        type="button"
                        onClick={() => setImage(null)}
                        className="inline-flex items-center gap-1 text-sm text-red-600"
                      >
                        <Trash2 size={15} />
                        Remove
                      </button>
                    )}
                    <span className="w-full text-xs text-gray-500">
                      {image?.name ||
                        "Required only when this approved Meta template has an image header"}
                    </span>
                  </div>
                </section>
              )}

            <section className="rounded-xl border border-gray-200 bg-gray-50/80 p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <CalendarDays size={18} className="text-green-700" />
                    <h3 className="text-sm font-semibold text-gray-900">
                      Schedule delivery
                    </h3>
                    <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                      Optional
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    Leave the date and time empty to send immediately.
                  </p>
                </div>
                <span className="rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-600">
                  India Standard Time · IST
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="notification-schedule-date"
                    className="block text-xs font-medium text-gray-700"
                  >
                    Date
                  </label>
                  <div className="relative">
                    <CalendarDays
                      size={16}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      id="notification-schedule-date"
                      type="date"
                      aria-label="Schedule date"
                      value={scheduleDate}
                      onChange={(event) =>
                        updateSchedule(
                          event.target.value,
                          scheduleHour,
                          scheduleMinute,
                          schedulePeriod,
                        )
                      }
                      min={getISTDateInput()}
                      className={`${INPUT_CLASS} bg-white pl-10`}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="notification-schedule-hour"
                    className="flex items-center gap-1.5 text-xs font-medium text-gray-700"
                  >
                    <Clock3 size={14} className="text-gray-400" />
                    Time
                    <span className="font-normal text-gray-400">(12-hour)</span>
                  </label>
                  <div className="grid grid-cols-[1fr_1fr_1fr] gap-2">
                    <select
                      id="notification-schedule-hour"
                      aria-label="Schedule hour"
                      value={scheduleHour}
                      onChange={(event) =>
                        updateSchedule(
                          scheduleDate,
                          event.target.value,
                          scheduleMinute,
                          schedulePeriod,
                        )
                      }
                      className={`${INPUT_CLASS} bg-white`}
                    >
                      <option value="">Hour</option>
                      {Array.from({ length: 12 }, (_, index) => {
                        const hour = String(index + 1);
                        return (
                          <option key={hour} value={hour}>
                            {hour}
                          </option>
                        );
                      })}
                    </select>
                    <select
                      aria-label="Schedule minute"
                      value={scheduleMinute}
                      onChange={(event) =>
                        updateSchedule(
                          scheduleDate,
                          scheduleHour,
                          event.target.value,
                          schedulePeriod,
                        )
                      }
                      className={`${INPUT_CLASS} bg-white`}
                    >
                      <option value="">Minute</option>
                      {Array.from({ length: 60 }, (_, minute) => {
                        const value = String(minute).padStart(2, "0");
                        return (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        );
                      })}
                    </select>
                    <select
                      aria-label="Schedule AM or PM"
                      value={schedulePeriod}
                      onChange={(event) =>
                        updateSchedule(
                          scheduleDate,
                          scheduleHour,
                          scheduleMinute,
                          event.target.value,
                        )
                      }
                      className={`${INPUT_CLASS} bg-white`}
                    >
                      <option value="">AM/PM</option>
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                  </div>
                </div>
              </div>

              {scheduledAt && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-800">
                  <Check size={16} className="mt-0.5 shrink-0" />
                  <p>
                    Scheduled for{" "}
                    <span className="font-semibold">
                      {formatISTDateTime(scheduledAt)}
                    </span>{" "}
                    IST
                  </p>
                </div>
              )}
            </section>
          </div>

          <footer className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-white px-5 py-4 sm:px-7">
            <p className="text-sm text-gray-500">
              {recipientsCount} recipient{recipientsCount === 1 ? "" : "s"} ·{" "}
              {selectedChannels.length} channel
              {selectedChannels.length === 1 ? "" : "s"}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  templateApprovalLoading ||
                  manualTemplateSubmitting ||
                  bulkSending
                }
                className="h-10 rounded-lg bg-green-700 px-5 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {bulkSending
                  ? "Sending..."
                  : manualTemplateSubmitting
                    ? "Submitting to Meta..."
                    : templateType === "manual" &&
                      selectedChannels.includes("whatsapp")
                      ? "Submit for Meta approval"
                      : selectedChannels.includes("whatsapp")
                        ? "Check Meta & submit"
                        : "Submit"}
              </button>
            </div>
          </footer>
        </form>
      </section>

      {uploadOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-3 sm:p-6"
          onMouseDown={(event) =>
            event.target === event.currentTarget && setUploadOpen(false)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-title"
            className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <div>
                <h3 id="upload-title" className="font-semibold text-gray-900">
                  Upload customers
                </h3>
                <p className="mt-1 text-xs text-gray-500">
                  Save valid rows to AmigoUsers or add them as notification
                  recipients.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                aria-label="Close upload dialog"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100"
              >
                <X size={19} />
              </button>
            </header>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setUploadTab("valid")}
                  className={`rounded-md px-3 py-2 text-sm ${uploadTab === "valid" ? "bg-emerald-50 font-medium text-emerald-700" : "text-gray-600"}`}
                >
                  Valid ({validRows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setUploadTab("invalid")}
                  className={`rounded-md px-3 py-2 text-sm ${uploadTab === "invalid" ? "bg-red-50 font-medium text-red-700" : "text-gray-600"}`}
                >
                  Invalid ({invalidRows.length})
                </button>
              </div>
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-gray-300 px-3 text-sm text-gray-700 hover:bg-gray-50">
                <Upload size={15} />
                Replace file
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={inputFile}
                />
              </label>
            </div>
            <div className="min-h-40 flex-1 overflow-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="sticky top-0 bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">SI no</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Phone code</th>
                    <th className="px-4 py-3">Mobile number</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Validation</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(uploadTab === "valid" ? validRows : invalidRows).length ? (
                    (uploadTab === "valid" ? validRows : invalidRows).map(
                      (row) => (
                        <tr key={row.id}>
                          <td className="px-4 py-3">{row.siNo}</td>
                          <td className="px-4 py-3">{row.name || "-"}</td>
                          <td className="px-4 py-3">{row.phoneCode || "-"}</td>
                          <td className="px-4 py-3">
                            {formatPhoneNumber(row, "-")}
                          </td>
                          <td className="px-4 py-3">{row.email || "-"}</td>
                          <td className="px-4 py-3">
                            {row.importStatus === "created" ? (
                              <span className="text-xs font-medium text-emerald-700">
                                Saved to users
                              </span>
                            ) : row.importStatus === "skipped" ? (
                              <span
                                className="text-xs text-amber-700"
                                title={row.importMessage}
                              >
                                {row.importMessage || "Skipped"}
                              </span>
                            ) : row.errors.length ? (
                              <span className="text-xs text-red-600">
                                {row.errors.join("; ")}
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-emerald-700">
                                Valid
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                deleteUploadedRow(row, uploadTab === "valid")
                              }
                              className="text-gray-400 hover:text-red-600"
                              aria-label="Delete row"
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      ),
                    )
                  ) : (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-sm text-gray-500"
                      >
                        No {uploadTab} rows
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <footer className="flex flex-wrap justify-end gap-2 border-t border-gray-100 px-5 py-4">
              <button
                type="button"
                onClick={saveUploadedCustomers}
                disabled={
                  customerImportLoading ||
                  validRows.length === 0 ||
                  uploadRowsProcessed
                }
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {customerImportLoading && (
                  <Loader2 size={16} className="animate-spin" />
                )}
                {customerImportLoading
                  ? "Saving..."
                  : uploadRowsProcessed
                    ? "Customers saved"
                    : "Save customers"}
              </button>
              <button
                type="button"
                onClick={sendUploadedNotification}
                disabled={validRows.length === 0 || customerImportLoading}
                className="inline-flex h-10 items-center rounded-lg bg-green-700 px-5 text-sm font-medium text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Send notification
              </button>
            </footer>
          </section>
        </div>
      )}

      {templateApprovalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="meta-template-approval-title"
            className="w-full max-w-md rounded-xl bg-white shadow-2xl"
          >
            <div className="border-b border-gray-100 px-5 py-4">
              <h3
                id="meta-template-approval-title"
                className="font-semibold text-gray-900"
              >
                Template is not approved in Meta
              </h3>
              <p className="mt-1 break-all text-sm text-gray-600">
                {templateApprovalName}
              </p>
            </div>
            <div className="space-y-3 px-5 py-4">
              <p className="text-sm text-gray-600">
                Current Meta status: <strong>{templateApprovalStatus}</strong>.
                Meta must approve this template before WhatsApp can use it.
              </p>
              <p className="text-xs text-gray-500">
                The app can check the status or submit a new template for Meta
                review; it cannot approve a template on Meta’s behalf.
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 px-5 py-4">
              <button
                type="button"
                onClick={() => {
                  setManualTitle(
                    manualTitle || preview?.subject || templateApprovalName,
                  );
                  setManualMessage(manualMessage || preview?.message || "");
                  setManualTemplateCategory("UTILITY");
                  setTemplateType("manual");
                  setTemplateApprovalOpen(false);
                }}
                className="h-10 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Create manually
              </button>
              <button
                type="button"
                onClick={recheckMetaApproval}
                disabled={templateApprovalLoading}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-green-700 px-4 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-60"
              >
                {templateApprovalLoading && (
                  <Loader2 size={15} className="animate-spin" />
                )}
                Check approval
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

const FieldLabel = ({ children }) => (
  <span className="pt-2 text-sm font-medium text-gray-600">{children}</span>
);

const ChoiceGroup = ({ label, allLabel, values, choices, onToggle }) => (
  <fieldset className="space-y-2">
    <legend className="text-xs font-medium text-gray-500">{label}</legend>
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      <label className={OPTION_CLASS}>
        <input
          type="checkbox"
          checked={values.length === 0}
          onChange={() => onToggle("all")}
          className="accent-green-600"
        />
        {allLabel}
      </label>
      {choices.map((choice) => (
        <label key={choice.value} className={OPTION_CLASS}>
          <input
            type="checkbox"
            checked={values.includes(choice.value)}
            onChange={() => onToggle(choice.value)}
            className="accent-green-600"
          />
          {choice.label}
        </label>
      ))}
    </div>
  </fieldset>
);

export default NotificationComposerModal;
