import { formatPhoneNumber } from "@/utils/commonfunctions";

import React, { useEffect, useState } from "react";
import {
  Bell,
  Check,
  CircleAlert,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserRound,
  X,
  CreditCard,
} from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../api/Urls";

import CustomerSearchDropdown from "./CustomerSearchDropdown";
import ToggleSwitch from "../../components/ui/ToggleSwitch";

// ============================================================
// DEFAULT FORM
// ============================================================

const defaultForm = {
  user_id: "",

  // Account status
  is_active: true,

  // Notification channels
  sms: false,
  email: false,
  whatsapp: false,
  mobile_push: false,
  web_push: false,

  // Static credentials
  static_otp: "",
  static_mpin: "",

  // Permissions
  save_order: false,
  buy_order: false,
  sell_order: false,
  chit_order: false,
  transaction: false,

  // Separate payment gateway permissions
  payment_gateway_permissions: {
    digigold: {
      phonepe: false,
      ccavenue: false,
      razorpay: false,
    },
    chit: {
      phonepe: false,
      ccavenue: false,
      razorpay: false,
    },
    buy_order: {
      phonepe: false,
      ccavenue: false,
      razorpay: false,
    },
  },

  // IP restriction
  ip_address: [],
};

// ============================================================
// HELPERS
// ============================================================

const getHeaders = () => {
  const token = localStorage.getItem("token");

  return {
    "Content-Type": "application/json",
    ...(token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : {}),
  };
};

const toBoolean = (value) => {
  return value === true || value === 1 || value === "1" || value === "true";
};

const getUserName = (user) => {
  return user?.fullName || user?.full_name || user?.name || "Customer";
};

const getCustomerId = (user) => {
  return user?.customerId || user?.customer_id || "";
};

const getPhoneNumber = (user) => {
  return formatPhoneNumber(user);
};

// ============================================================
// TOGGLE CARD
// ============================================================

function SettingToggleCard({
  icon: Icon,
  title,
  description,
  checked,
  onChange,
  disabled = false,
}) {
  return (
    <div
      className={`
        flex
        min-h-[76px]
        items-center
        justify-between
        gap-4
        rounded-xl
        border
        px-4
        py-3
        transition-all
        duration-200

        ${
          checked
            ? "border-green-200 bg-green-50/60"
            : "border-gray-200 bg-white hover:border-gray-300"
        }

        ${disabled ? "opacity-60" : ""}
      `}
    >
      {/* LEFT */}

      <div className="flex min-w-0 items-center gap-3">
        <div
          className={`
            flex
            h-9
            w-9
            shrink-0
            items-center
            justify-center
            rounded-lg

            ${
              checked
                ? "bg-green-100 text-green-600"
                : "bg-gray-100 text-gray-500"
            }
          `}
        >
          <Icon size={17} />
        </div>

        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-700">{title}</p>

          <p className="mt-0.5 text-xs leading-4 text-gray-400">
            {description}
          </p>
        </div>
      </div>

      {/* RIGHT */}

      <div
        className={`
          flex
          shrink-0
          items-center
          gap-2

          ${disabled ? "pointer-events-none" : ""}
        `}
      >
        <span
          className={`
            hidden
            text-[11px]
            font-semibold
            sm:inline

            ${checked ? "text-green-600" : "text-gray-400"}
          `}
        >
          {checked ? "Enabled" : "Disabled"}
        </span>

        <ToggleSwitch checked={checked} onChange={onChange} />
      </div>
    </div>
  );
}

// ============================================================
// SECTION HEADER
// ============================================================

function SectionHeader({ icon: Icon, title, description }) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <div
        className="
          mt-0.5
          flex
          h-8
          w-8
          shrink-0
          items-center
          justify-center
          rounded-lg
          bg-green-50
          text-green-600
        "
      >
        <Icon size={16} />
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-800">{title}</h3>

        <p className="mt-0.5 text-xs text-gray-400">{description}</p>
      </div>
    </div>
  );
}

// ============================================================
// COMPONENT
// ============================================================

export default function TestAccountModal({
  open,
  accountId,
  onClose,
  onSuccess,
}) {
  const [form, setForm] = useState({
    ...defaultForm,
  });

  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const [loading, setLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);

  // ============================================================
  // RESET
  // ============================================================

  const resetForm = () => {
    setForm({
      ...defaultForm,
    });

    setSelectedCustomer(null);
  };

  // ============================================================
  // FETCH TEST ACCOUNT
  // ============================================================

  const fetchTestAccount = async () => {
    if (!accountId) {
      resetForm();
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("test-account/get"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          id: Number(accountId),
        }),
      });

      const result = await response.json();

      // --------------------------------------------
      // UNAUTHORIZED
      // --------------------------------------------

      if (response.status === 401) {
        localStorage.clear();

        toast.error("Your session has expired. Please log in again.");

        window.location.href = "/login";

        return;
      }

      // --------------------------------------------
      // ERROR
      // --------------------------------------------

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to fetch test account.");
      }

      // --------------------------------------------
      // ACCOUNT
      // --------------------------------------------

      const account = result?.data?.account || result?.data || {};

      console.log("Account: ", account);

      const user = account?.user || account?.customer || {};

      // --------------------------------------------
      // CUSTOMER
      // --------------------------------------------

      setSelectedCustomer(user);

      const gatewayPermissions =
        account?.payment_gateway_permissions ??
        account?.paymentGatewayPermissions ??
        {};

      const defaultGatewayPermissions = {
        digigold: {
          standard: {
            phonepe: false,
            ccavenue: false,
            razorpay: false,
          },
          sip: {
            phonepe: false,
            ccavenue: false,
            razorpay: false,
          },
        },
        chit: {
          phonepe: false,
          ccavenue: false,
          razorpay: false,
        },
        buy_order: {
          phonepe: false,
          ccavenue: false,
          razorpay: false,
        },
      };

      const normalizedGatewayPermissions = {
        digigold: {
          standard: {},
          sip: {},
        },
        chit: {},
        buy_order: {},
      };

      for (const gateway of Object.keys(
        defaultGatewayPermissions.digigold.standard,
      )) {
        normalizedGatewayPermissions.digigold.standard[gateway] = toBoolean(
          gatewayPermissions?.digigold?.standard?.[gateway],
        );

        normalizedGatewayPermissions.digigold.sip[gateway] = toBoolean(
          gatewayPermissions?.digigold?.sip?.[gateway],
        );
      }

      for (const module of ["chit", "buy_order"]) {
        for (const gateway of Object.keys(defaultGatewayPermissions[module])) {
          normalizedGatewayPermissions[module][gateway] = toBoolean(
            gatewayPermissions?.[module]?.[gateway],
          );
        }
      }

      const rawIpAddress = account?.ipAddress ?? account?.ip_address ?? [];

      const normalizedIpAddresses = Array.isArray(rawIpAddress)
        ? rawIpAddress
        : typeof rawIpAddress === "string"
          ? rawIpAddress
              .split(",")
              .map((ip) => ip.trim())
              .filter(Boolean)
          : [];

      // --------------------------------------------
      // FORM
      // --------------------------------------------

      setForm({
        user_id: account?.userId ?? account?.user_id ?? user?.id ?? "",

        is_active: toBoolean(account?.isActive ?? account?.is_active ?? true),

        // Notifications
        sms: toBoolean(account?.sms),

        email: toBoolean(account?.email),

        whatsapp: toBoolean(account?.whatsapp),

        mobile_push: toBoolean(account?.mobilePush ?? account?.mobile_push),

        web_push: toBoolean(account?.webPush ?? account?.web_push),

        // Credentials
        static_otp: account?.staticOtp ?? account?.static_otp ?? "",

        static_mpin: account?.staticMpin ?? account?.static_mpin ?? "",

        // Permissions
        save_order: toBoolean(account?.saveOrder ?? account?.save_order),

        buy_order: toBoolean(account?.buyOrder ?? account?.buy_order),

        sell_order: toBoolean(account?.sellOrder ?? account?.sell_order),

        chit_order: toBoolean(account?.chitOrder ?? account?.chit_order),

        transaction: toBoolean(account?.transaction),

        // IP
        ip_address: normalizedIpAddresses,
        payment_gateway_permissions: normalizedGatewayPermissions,
      });
    } catch (error) {
      console.error("Fetch test account error:", error);

      toast.error(error?.message || "Failed to fetch test account.");
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // LOAD EDIT DATA
  // ============================================================

  useEffect(() => {
    if (!open) {
      return;
    }

    if (accountId) {
      fetchTestAccount();
    } else {
      resetForm();
    }
  }, [open, accountId]);

  // ============================================================
  // FORM CHANGE
  // ============================================================

  const updateField = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const updateGatewayPermission = (
    module,
    gateway,
    value,
    orderType = null,
  ) => {
    setForm((previous) => {
      const currentPermissions = previous.payment_gateway_permissions;

      if (module === "digigold" && orderType) {
        return {
          ...previous,
          payment_gateway_permissions: {
            ...currentPermissions,
            digigold: {
              ...currentPermissions.digigold,
              [orderType]: {
                ...currentPermissions.digigold[orderType],
                [gateway]: value,
              },
            },
          },
        };
      }

      return {
        ...previous,
        payment_gateway_permissions: {
          ...currentPermissions,
          [module]: {
            ...currentPermissions[module],
            [gateway]: value,
          },
        },
      };
    });
  };

  // ============================================================
  // CUSTOMER CHANGE
  // ============================================================

  const handleCustomerChange = (customer) => {
    if (!customer) {
      updateField("user_id", "");

      setSelectedCustomer(null);

      return;
    }

    updateField("user_id", customer.id);

    setSelectedCustomer(customer);
  };

  // ============================================================
  // VALIDATION
  // ============================================================

  const validateForm = () => {
    // Customer
    if (!form.user_id) {
      toast.error("Please select a customer.");

      return false;
    }

    // OTP
    if (form.static_otp && !/^\d{4}$/.test(form.static_otp)) {
      toast.error("Static OTP must contain exactly 4 digits.");

      return false;
    }

    // MPIN
    if (form.static_mpin && !/^\d{4}$/.test(form.static_mpin)) {
      toast.error("Static MPIN must contain exactly 4 digits.");

      return false;
    }

    return true;
  };

  // ============================================================
  // SUBMIT
  // ============================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validateForm()) {
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      localStorage.clear();

      toast.error("Your session has expired. Please log in again.");

      window.location.href = "/login";

      return;
    }

    setSubmitLoading(true);

    try {
      const payload = {
        id: accountId || undefined,
        user_id: form.user_id,
        is_active: form.is_active,

        sms: form.sms,
        email: form.email,
        whatsapp: form.whatsapp,
        mobile_push: form.mobile_push,
        web_push: form.web_push,

        static_otp: form.static_otp,
        static_mpin: form.static_mpin,

        save_order: form.save_order,
        buy_order: form.buy_order,
        sell_order: form.sell_order,
        chit_order: form.chit_order,
        transaction: form.transaction,

        payment_gateway_permissions: form.payment_gateway_permissions,

        ip_address: form.ip_address,
      };

      const response = await fetch(GetbaseUrl_Url("test-account/save"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      // --------------------------------------------
      // UNAUTHORIZED
      // --------------------------------------------

      if (response.status === 401) {
        localStorage.clear();

        toast.error("Your session has expired. Please log in again.");

        window.location.href = "/login";

        return;
      }

      // --------------------------------------------
      // ERROR
      // --------------------------------------------

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to save test account.");
      }

      // --------------------------------------------
      // SUCCESS
      // --------------------------------------------

      toast.success(
        result?.message ||
          (accountId
            ? "Test account updated successfully."
            : "Test account created successfully."),
      );

      if (onSuccess) {
        onSuccess(result?.data);
      }

      if (onClose) {
        onClose();
      }
    } catch (error) {
      console.error("Save test account error:", error);

      toast.error(error?.message || "Failed to save test account.");
    } finally {
      setSubmitLoading(false);
    }
  };

  // ============================================================
  // CLOSE
  // ============================================================

  const handleClose = () => {
    if (submitLoading) {
      return;
    }

    resetForm();

    if (onClose) {
      onClose();
    }
  };

  // ============================================================
  // ESCAPE
  // ============================================================

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !submitLoading) {
        handleClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, submitLoading]);

  // ============================================================
  // DON'T RENDER
  // ============================================================

  if (!open) {
    return null;
  }

  // ============================================================
  // LABELS
  // ============================================================

  const pageTitle = accountId ? "Edit Test Account" : "Add Test Account";

  const submitLabel = accountId ? "Update" : "Save";

  // ============================================================
  // UI
  // ============================================================

  return (
    <div
      className="
        fixed
        inset-0
        z-[100]
        flex
        items-center
        justify-center
        bg-black/50
        p-4
        backdrop-blur-sm
      "
      onClick={handleClose}
    >
      <div
        className="
          max-h-[95vh]
          w-full
          max-w-4xl
          overflow-y-auto
          rounded-2xl
          bg-white
          text-gray-900
          shadow-2xl
          dark:bg-slate-900
          dark:text-slate-100
        "
        onClick={(event) => event.stopPropagation()}
      >
        <form
          id="test-account-form"
          onSubmit={handleSubmit}
          className="space-y-6 p-8"
        >
          {/* ==================================================
              HEADER
          ================================================== */}

          <div
            className="
              flex
              items-center
              justify-between
              border-b
              border-gray-200
              pb-6
              dark:border-slate-700
            "
          >
            <div>
              <h3
                className="
                  text-2xl
                  font-bold
                  text-gray-900
                  dark:text-white
                "
              >
                {pageTitle}
              </h3>

              <p className="mt-1 text-sm text-gray-400">
                Configure testing access for a customer
              </p>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitLoading}
              className="
                rounded-xl
                p-2
                transition
                hover:bg-gray-100
                dark:hover:bg-slate-800
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >
              <X
                size={24}
                className="
                  text-gray-500
                  dark:text-slate-400
                "
              />
            </button>
          </div>

          {/* ==================================================
              LOADING
          ================================================== */}

          {loading ? (
            <div
              className="
                flex
                min-h-[420px]
                items-center
                justify-center
              "
            >
              <div
                className="
                  flex
                  flex-col
                  items-center
                  gap-3
                  text-sm
                  text-gray-500
                "
              >
                <Loader2
                  size={28}
                  className="
                    animate-spin
                    text-green-600
                  "
                />

                <span>Loading test account...</span>
              </div>
            </div>
          ) : (
            <>
              {/* ==================================================
                  CUSTOMER
              ================================================== */}

              <div>
                <SectionHeader
                  icon={UserRound}
                  title="Customer"
                  description="Select the customer account used for testing"
                />

                <CustomerSearchDropdown
                  value={form.user_id}
                  onChange={handleCustomerChange}
                  disabled={submitLoading}
                />

                {selectedCustomer && (
                  <div
                    className="
                      mt-3
                      flex
                      items-center
                      gap-2
                      rounded-xl
                      border
                      border-green-100
                      bg-green-50
                      px-4
                      py-3
                    "
                  >
                    <div
                      className="
                        flex
                        h-7
                        w-7
                        shrink-0
                        items-center
                        justify-center
                        rounded-full
                        bg-green-100
                      "
                    >
                      <Check size={15} className="text-green-600" />
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-700">
                        {getUserName(selectedCustomer)}
                      </p>

                      <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-gray-400">
                        {getCustomerId(selectedCustomer) && (
                          <span>ID: {getCustomerId(selectedCustomer)}</span>
                        )}

                        {getPhoneNumber(selectedCustomer) && (
                          <span>{getPhoneNumber(selectedCustomer)}</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ==================================================
                  ACCOUNT STATUS
              ================================================== */}

              <div>
                <SectionHeader
                  icon={ShieldCheck}
                  title="Account Status"
                  description="Enable or disable this test account"
                />

                <SettingToggleCard
                  icon={ShieldCheck}
                  title="Active"
                  description="Allow this customer to use test credentials"
                  checked={form.is_active}
                  disabled={submitLoading}
                  onChange={(value) => updateField("is_active", value)}
                />
              </div>

              {/* ==================================================
                  NOTIFICATION CHANNELS
              ================================================== */}

              <div>
                <SectionHeader
                  icon={Bell}
                  title="Notification Channels"
                  description="Select notification channels available for testing"
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <SettingToggleCard
                    icon={Bell}
                    title="SMS"
                    description="Allow SMS notifications"
                    checked={form.sms}
                    disabled={submitLoading}
                    onChange={(value) => updateField("sms", value)}
                  />

                  <SettingToggleCard
                    icon={Bell}
                    title="Email"
                    description="Allow email notifications"
                    checked={form.email}
                    disabled={submitLoading}
                    onChange={(value) => updateField("email", value)}
                  />

                  <SettingToggleCard
                    icon={Bell}
                    title="WhatsApp"
                    description="Allow WhatsApp notifications"
                    checked={form.whatsapp}
                    disabled={submitLoading}
                    onChange={(value) => updateField("whatsapp", value)}
                  />

                  <SettingToggleCard
                    icon={Bell}
                    title="Mobile Push"
                    description="Allow mobile push notifications"
                    checked={form.mobile_push}
                    disabled={submitLoading}
                    onChange={(value) => updateField("mobile_push", value)}
                  />

                  <SettingToggleCard
                    icon={Bell}
                    title="Web Push"
                    description="Allow web push notifications"
                    checked={form.web_push}
                    disabled={submitLoading}
                    onChange={(value) => updateField("web_push", value)}
                  />
                </div>
              </div>

              {/* ==================================================
                  STATIC CREDENTIALS
              ================================================== */}

              <div>
                <SectionHeader
                  icon={KeyRound}
                  title="Static Credentials"
                  description="Credentials used instead of real OTP and MPIN for testing"
                />

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {/* OTP */}

                  <div>
                    <label
                      className="
                        mb-2
                        block
                        text-sm
                        font-medium
                        text-gray-700
                        dark:text-slate-200
                      "
                    >
                      Static OTP
                    </label>

                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={form.static_otp}
                      disabled={submitLoading}
                      onChange={(event) => {
                        const value = event.target.value.replace(/\D/g, "");

                        updateField("static_otp", value.slice(0, 4));
                      }}
                      placeholder="Enter 4 digit OTP"
                      className="
                        w-full
                        rounded-xl
                        border
                        border-gray-200
                        bg-white
                        px-4
                        py-3
                        text-gray-900
                        placeholder:text-gray-400
                        outline-none
                        transition
                        focus:ring-2
                        dark:border-slate-600
                        dark:bg-slate-800
                        dark:text-slate-100
                        dark:placeholder:text-slate-500
                        disabled:cursor-not-allowed
                        disabled:bg-gray-50
                      "
                    />

                    <p className="mt-1.5 text-xs text-gray-400">
                      Must contain exactly 4 digits
                    </p>
                  </div>

                  {/* MPIN */}

                  <div>
                    <label
                      className="
                        mb-2
                        block
                        text-sm
                        font-medium
                        text-gray-700
                        dark:text-slate-200
                      "
                    >
                      Static MPIN
                    </label>

                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={form.static_mpin}
                      disabled={submitLoading}
                      onChange={(event) => {
                        const value = event.target.value.replace(/\D/g, "");

                        updateField("static_mpin", value.slice(0, 4));
                      }}
                      placeholder="Enter 4 digit MPIN"
                      className="
                        w-full
                        rounded-xl
                        border
                        border-gray-200
                        bg-white
                        px-4
                        py-3
                        text-gray-900
                        placeholder:text-gray-400
                        outline-none
                        transition
                        focus:ring-2
                        dark:border-slate-600
                        dark:bg-slate-800
                        dark:text-slate-100
                        dark:placeholder:text-slate-500
                        disabled:cursor-not-allowed
                        disabled:bg-gray-50
                      "
                    />

                    <p className="mt-1.5 text-xs text-gray-400">
                      Must contain exactly 4 digits
                    </p>
                  </div>
                </div>
              </div>

              {/* ==================================================
                  ACCESS PERMISSIONS
              ================================================== */}

              <div>
                <SectionHeader
                  icon={ShieldCheck}
                  title="Access Permissions"
                  description="Select the modules available to this test account"
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* <SettingToggleCard
                    icon={ShieldCheck}
                    title="Save Order"
                    description="Allow save order testing"
                    checked={form.save_order}
                    disabled={submitLoading}
                    onChange={(value) => updateField("save_order", value)}
                  /> */}

                  {/* <SettingToggleCard
                    icon={ShieldCheck}
                    title="Buy Order"
                    description="Allow buy order testing"
                    checked={form.buy_order}
                    disabled={submitLoading}
                    onChange={(value) => updateField("buy_order", value)}
                  /> */}

                  {/* <SettingToggleCard
                    icon={ShieldCheck}
                    title="Sell Order"
                    description="Allow sell order testing"
                    checked={form.sell_order}
                    disabled={submitLoading}
                    onChange={(value) => updateField("sell_order", value)}
                  /> */}

                  {/* <SettingToggleCard
                    icon={ShieldCheck}
                    title="Chit Order"
                    description="Allow chit order testing"
                    checked={form.chit_order}
                    disabled={submitLoading}
                    onChange={(value) => updateField("chit_order", value)}
                  /> */}

                  <SettingToggleCard
                    icon={ShieldCheck}
                    title="Transaction"
                    description="Allow transaction testing"
                    checked={form.transaction}
                    disabled={submitLoading}
                    onChange={(value) => updateField("transaction", value)}
                  />
                </div>
              </div>

              {/* PAYMENT GATEWAY PERMISSIONS */}
              
              <div>
                <SectionHeader
                  icon={CreditCard}
                  title="Payment Gateway Permissions"
                  description="Configure payment gateways separately for each module and order type"
                />

                {[
                  { key: "digigold", title: "Digigold" },
                  { key: "chit", title: "Chit" },
                  { key: "buy_order", title: "Buy Order" },
                ].map((module) => {
                  const gateways = [
                    { key: "phonepe", title: "PhonePe" },
                    { key: "ccavenue", title: "CCAvenue" },
                    { key: "razorpay", title: "Razorpay" },
                  ];

                  const renderGatewayToggles = (orderType = null) => (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {gateways.map((gateway) => (
                        <SettingToggleCard
                          key={`${module.key}-${orderType || "default"}-${gateway.key}`}
                          icon={CreditCard}
                          title={gateway.title}
                          description={`Allow ${gateway.title} for ${module.title}${
                            orderType ? ` ${orderType.toUpperCase()}` : ""
                          }`}
                          checked={
                            form.payment_gateway_permissions?.[module.key]?.[
                              orderType || gateway.key
                            ]?.[orderType ? gateway.key : undefined] ??
                            (orderType
                              ? false
                              : form.payment_gateway_permissions?.[
                                  module.key
                                ]?.[gateway.key]) ??
                            false
                          }
                          disabled={submitLoading}
                          onChange={(value) =>
                            updateGatewayPermission(
                              module.key,
                              gateway.key,
                              value,
                              orderType,
                            )
                          }
                        />
                      ))}
                    </div>
                  );

                  return (
                    <div
                      key={module.key}
                      className="mb-5 rounded-xl border border-gray-200 p-4 dark:border-slate-700"
                    >
                      <h4 className="mb-4 text-sm font-semibold text-gray-800 dark:text-white">
                        {module.title}
                      </h4>

                      {module.key === "digigold" ? (
                        <div className="space-y-5">
                          {/* STANDARD */}
                          <div className="rounded-lg bg-gray-50 p-3 dark:bg-slate-800/60">
                            <h5 className="mb-3 text-sm font-medium text-gray-700 dark:text-slate-200">
                              Standard
                            </h5>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              {gateways.map((gateway) => (
                                <SettingToggleCard
                                  key={`standard-${gateway.key}`}
                                  icon={CreditCard}
                                  title={gateway.title}
                                  description={`Allow ${gateway.title} for Digigold Standard`}
                                  checked={
                                    form.payment_gateway_permissions?.digigold
                                      ?.standard?.[gateway.key] ?? false
                                  }
                                  disabled={submitLoading}
                                  onChange={(value) =>
                                    updateGatewayPermission(
                                      "digigold",
                                      gateway.key,
                                      value,
                                      "standard",
                                    )
                                  }
                                />
                              ))}
                            </div>
                          </div>

                          {/* SIP */}
                          <div className="rounded-lg bg-gray-50 p-3 dark:bg-slate-800/60">
                            <h5 className="mb-3 text-sm font-medium text-gray-700 dark:text-slate-200">
                              SIP
                            </h5>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              {gateways.map((gateway) => (
                                <SettingToggleCard
                                  key={`sip-${gateway.key}`}
                                  icon={CreditCard}
                                  title={gateway.title}
                                  description={`Allow ${gateway.title} for Digigold SIP`}
                                  checked={
                                    form.payment_gateway_permissions?.digigold
                                      ?.sip?.[gateway.key] ?? false
                                  }
                                  disabled={submitLoading}
                                  onChange={(value) =>
                                    updateGatewayPermission(
                                      "digigold",
                                      gateway.key,
                                      value,
                                      "sip",
                                    )
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : (
                        renderGatewayToggles()
                      )}
                    </div>
                  );
                })}
              </div>

              {/* ==================================================
                  IP RESTRICTION
              ================================================== */}

              <div>
                <SectionHeader
                  icon={ShieldCheck}
                  title="IP Restriction"
                  description="Optionally restrict this test account to specific IP addresses"
                />

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-slate-200">
                    IP Addresses
                  </label>

                  <div className="w-full rounded-xl border border-gray-200 bg-white p-3 dark:border-slate-600 dark:bg-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      {form.ip_address.map((ip) => (
                        <span
                          key={ip}
                          className="flex items-center gap-2 rounded-md bg-green-100 px-3 py-1.5 text-sm text-green-800"
                        >
                          {ip}

                          <button
                            type="button"
                            disabled={submitLoading}
                            aria-label={`Remove IP address ${ip}`}
                            onClick={() =>
                              updateField(
                                "ip_address",
                                form.ip_address.filter((item) => item !== ip),
                              )
                            }
                            className="font-bold text-red-500 disabled:opacity-50"
                          >
                            ×
                          </button>
                        </span>
                      ))}

                      <input
                        type="text"
                        placeholder="Type IP address and press Enter"
                        disabled={submitLoading}
                        className="min-w-[220px] flex-1 border-0 bg-transparent py-1 text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-slate-100"
                        onKeyDown={(event) => {
                          if (event.key !== "Enter") return;

                          event.preventDefault();

                          const input = event.currentTarget;
                          const ip = input.value.trim();

                          if (!ip) return;

                          const isValidIp =
                            /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(
                              ip,
                            );

                          if (!isValidIp) {
                            toast.error("Enter a valid IPv4 address.");
                            return;
                          }

                          if (form.ip_address.includes(ip)) {
                            toast.error("IP address already added.");
                            return;
                          }

                          updateField("ip_address", [...form.ip_address, ip]);
                          input.value = "";
                        }}
                      />
                    </div>
                  </div>

                  <p className="mt-2 text-xs text-gray-400">
                    Type an IP address and press Enter to add another. Click ×
                    to remove an address.
                  </p>
                </div>

                <div className="mt-3 flex items-start gap-2 text-xs text-gray-400">
                  <CircleAlert size={14} className="mt-0.5 shrink-0" />

                  <span>
                    Leave empty to allow the test account from any IP address.
                  </span>
                </div>
              </div>
            </>
          )}

          {/* ==================================================
              FOOTER
          ================================================== */}

          <div
            className="
              flex
              justify-end
              gap-3
              border-t
              border-gray-200
              pt-6
              dark:border-slate-700
            "
          >
            <button
              type="button"
              onClick={handleClose}
              disabled={submitLoading}
              className="
                rounded-xl
                border
                border-gray-300
                px-8
                py-3
                font-medium
                text-gray-700
                transition
                hover:bg-gray-50
                disabled:cursor-not-allowed
                disabled:opacity-50
                dark:border-slate-600
                dark:text-slate-200
                dark:hover:bg-slate-800
              "
            >
              Cancel
            </button>

            <button
              type="submit"
              form="test-account-form"
              disabled={loading || submitLoading || !form.user_id}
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
                shadow-sm
                transition
                hover:bg-green-800
                disabled:cursor-not-allowed
                disabled:bg-green-400
              "
            >
              {submitLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />

                  {accountId ? "Updating..." : "Saving..."}
                </>
              ) : (
                <>
                  <Check size={18} />

                  {submitLabel}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
