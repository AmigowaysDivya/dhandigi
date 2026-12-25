import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Gem,
  IndianRupee,
  MapPin,
  Phone,
  Receipt,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";

export default function ChitView() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [chit, setChit] = useState(null);
  const [loading, setLoading] = useState(true);

  // ============================================================
  // FETCH CHIT DETAILS
  // ============================================================

  const fetchChitDetails = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        GetbaseUrl_Url(`chit-scheme/view/${id}`),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      // --------------------------------------------------------
      // SESSION EXPIRED
      // --------------------------------------------------------

      if (response.status === 401) {
        localStorage.clear();

        toast.error(
          "Your session has expired. Please log in again."
        );

        navigate("/login");

        return;
      }

      // --------------------------------------------------------
      // API ERROR
      // --------------------------------------------------------

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
          "Failed to fetch chit order details."
        );
      }

      setChit(result.data);
    } catch (error) {
      console.error(
        "Fetch Chit Details Error:",
        error
      );

      toast.error(
        error.message ||
        "Failed to fetch chit order details."
      );
    } finally {
      setLoading(false);
    }
  };

  console.log("Chit result: ", chit);

  // ============================================================
  // LOAD
  // ============================================================

  useEffect(() => {
    if (!id) {
      toast.error("Invalid chit order ID.");
      navigate("/chit-list");
      return;
    }

    fetchChitDetails();
  }, [id]);

  // ============================================================
  // FORMAT DATE
  // ============================================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ============================================================
  // FORMAT TIME
  // ============================================================

  const formatTime = (time) => {
    if (!time) {
      return "-";
    }

    const parsedTime = new Date(time);

    if (Number.isNaN(parsedTime.getTime())) {
      return "-";
    }

    return parsedTime.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  // ============================================================
  // FORMAT MONEY
  // ============================================================

  const formatMoney = (amount) => {
    if (
      amount === null ||
      amount === undefined ||
      amount === ""
    ) {
      return "₹0";
    }

    const number = Number(amount);

    if (Number.isNaN(number)) {
      return "₹0";
    }

    return `₹${number.toLocaleString("en-IN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })}`;
  };

  // ============================================================
  // FORMAT WEIGHT
  // ============================================================

  const formatWeight = (weight) => {
    if (
      weight === null ||
      weight === undefined ||
      weight === ""
    ) {
      return "-";
    }

    const number = Number(weight);

    if (Number.isNaN(number)) {
      return "-";
    }

    return `${number.toFixed(3)} g`;
  };

  // ============================================================
  // TRANSACTIONS
  // ============================================================

  const transactions = useMemo(() => {
    if (!Array.isArray(chit?.transactions)) {
      return [];
    }

    return chit.transactions;
  }, [chit]);

  // ============================================================
  // TOTAL TRANSACTION AMOUNT
  // ============================================================

  const transactionTotal = useMemo(() => {
    return transactions.reduce(
      (total, transaction) => {
        return (
          total +
          Number(transaction?.amount || 0)
        );
      },
      0
    );
  }, [transactions]);

  // ============================================================
  // BALANCE
  // ============================================================

  const balanceAmount = useMemo(() => {
    const totalPayable = Number(
      chit?.total_payable || 0
    );

    const paidAmount = Number(
      chit?.paid_amount || 0
    );

    return Math.max(
      totalPayable - paidAmount,
      0
    );
  }, [chit]);

  // ============================================================
  // PAYMENT TYPE LABEL
  // ============================================================

  const formatPaymentType = (type) => {
    if (!type) {
      return "-";
    }

    return String(type)
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) =>
        char.toUpperCase()
      );
  };

  // ============================================================
  // BACK
  // ============================================================

  const handleBack = () => {
    navigate("/chit-list");
  };

  // ============================================================
  // DOWNLOAD TRANSACTION
  // ============================================================

  const handleDownloadTransaction = (
    transaction
  ) => {
    /*
      Your current API does not provide a
      transaction receipt/download API.

      Therefore we don't call a fake endpoint here.

      You can connect your download API later.
    */

    toast.info(
      `Transaction #${transaction?.id} download will be available once the receipt API is connected.`
    );
  };

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <div className="chit-dark-surface min-h-screen bg-gray-50">

        <div className="mx-auto max-w-7xl">

          <div className="mb-6">
            <div className="h-8 w-64 animate-pulse rounded bg-gray-200" />
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">

              {Array.from({ length: 9 }).map(
                (_, index) => (
                  <div
                    key={index}
                    className="space-y-2"
                  >
                    <div className="h-4 w-24 animate-pulse rounded bg-gray-200" />

                    <div className="h-6 w-40 animate-pulse rounded bg-gray-200" />
                  </div>
                )
              )}

            </div>

          </div>

        </div>

      </div>
    );
  }

  // ============================================================
  // NO DATA
  // ============================================================

  if (!chit) {
    return (
      <div className="chit-dark-surface min-h-screen bg-gray-50">

        <div className="mx-auto max-w-7xl">

          <div className="rounded-xl border bg-white p-10 text-center shadow-sm">

            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
              <FileText
                size={26}
                className="text-red-600"
              />
            </div>

            <h2 className="text-lg font-semibold text-gray-800">
              Chit Order Not Found
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              We couldn't find the requested chit
              order.
            </p>

            <button
              type="button"
              onClick={handleBack}
              className="
                mt-5
                inline-flex
                items-center
                gap-2
                rounded-lg
                bg-green-800
                px-5
                py-2.5
                text-sm
                font-medium
                text-white
                transition
                hover:bg-green-900
              "
            >
              <ArrowLeft size={17} />
              Back to Chit List
            </button>

          </div>

        </div>

      </div>
    );
  }

  // ============================================================
  // RETURN
  // ============================================================

  return (
    <div className="chit-dark-surface min-h-screen bg-gray-50">

      <div className="mx-auto max-w-7xl">

        {/* ======================================================
            PAGE HEADER
        ======================================================= */}

        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          <div className="flex items-center gap-3">

            <button
              type="button"
              onClick={handleBack}
              className="
                flex
                h-10
                w-10
                items-center
                justify-center
                rounded-lg
                border
                border-gray-200
                bg-white
                text-gray-600
                shadow-sm
                transition
                hover:border-green-200
                hover:bg-green-50
                hover:text-green-800
              "
              title="Back"
            >
              <ArrowLeft size={19} />
            </button>

            <div>

              <h2 className="text-2xl font-bold text-green-800 lg:text-3xl">
                Chit Order Details
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                View customer, scheme, payment and
                transaction details
              </p>

            </div>

          </div>

          {/* PASSBOOK BADGE */}

          <div
            className="
              inline-flex
              items-center
              gap-2
              self-start
              rounded-lg
              border
              border-green-100
              bg-green-50
              px-4
              py-2.5
              text-sm
              font-semibold
              text-green-800
              sm:self-auto
            "
          >
            <Receipt size={17} />

            {chit.passbook_number || "-"}
          </div>

        </div>

        {/* ======================================================
            CUSTOMER DETAILS
        ======================================================= */}

        <SectionCard
          icon={User}
          title="Customer Details"
        >

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">

            <InfoItem
              icon={User}
              label="Customer Name"
              value={
                chit.customer?.name || "-"
              }
            />

            <InfoItem
              icon={FileText}
              label="Customer ID"
              value={
                chit.customer?.customer_id ||
                "-"
              }
            />

            <InfoItem
              icon={Phone}
              label="Mobile Number"
              value={
                formatPhoneNumber(chit.customer, "-")
              }
            />

            <InfoItem
              icon={Users}
              label="Sales Person"
              value={
                chit.sales_person || "-"
              }
            />

            <InfoItem
              icon={MapPin}
              label="Address"
              value={
                chit.customer?.address
                  ?.address || "-"
              }
              fullWidth
            />

          </div>

        </SectionCard>

        {/* ======================================================
            SCHEME DETAILS
        ======================================================= */}

        <SectionCard
          icon={Gem}
          title="Scheme Details"
          className="mt-6"
        >

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">

            <InfoItem
              label="Scheme Name"
              value={
                chit.scheme?.plan_name || "-"
              }
            />

            <InfoItem
              label="Plan Type"
              value={
                chit.scheme?.plan_type
                  ? formatPaymentType(
                    chit.scheme.plan_type
                  )
                  : "-"
              }
            />

            <InfoItem
              label="Metal Type"
              value={
                chit.scheme?.metal_type
                  ? formatPaymentType(
                    chit.scheme.metal_type
                  )
                  : "-"
              }
            />

            <InfoItem
              label="Purity"
              value={
                chit.scheme?.purity || "-"
              }
            />

            <InfoItem
              label="Weight"
              value={formatWeight(chit.weight)}
            />

            <InfoItem
              label="Today's Rate"
              value={formatMoney(
                chit.today_rate
              )}
            />

            <InfoItem
              label="Joining Date"
              value={formatDate(chit.date)}
            />

            <InfoItem
              label="Joining Time"
              value={formatTime(chit.time)}
            />

          </div>

        </SectionCard>

        {/* ======================================================
            PAYMENT SUMMARY
        ======================================================= */}

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">

          {/* TOTAL PAYABLE */}

          <SummaryCard
            icon={IndianRupee}
            title="Total Payable"
            value={formatMoney(
              chit.total_payable
            )}
          />

          {/* PAID */}

          <SummaryCard
            icon={CheckCircle2}
            title="Paid Amount"
            value={formatMoney(
              chit.paid_amount
            )}
          />

          {/* BALANCE */}

          <SummaryCard
            icon={Wallet}
            title="Balance Amount"
            value={formatMoney(
              balanceAmount
            )}
          />

        </div>

        {/* ======================================================
            PAYMENT DETAILS
        ======================================================= */}

        <SectionCard
          icon={CreditCard}
          title="Payment Details"
          className="mt-6"
        >

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">

            <InfoItem
              label="Payment Method"
              value={
                chit.payment_method_label ||
                "-"
              }
            />

            <InfoItem
              label="Payment Amount"
              value={formatMoney(
                chit.amount
              )}
            />

            <InfoItem
              label="Payment Entries"
              value={`${Array.isArray(chit.payment_mode)
                ? chit.payment_mode.length
                : 0
                }`}
            />

          </div>

          {/* PAYMENT MODE BREAKDOWN */}

          {Array.isArray(
            chit.payment_mode
          ) &&
            chit.payment_mode.length > 0 && (
              <div className="mt-5">

                <div className="mb-3 text-sm font-semibold text-gray-700">
                  Payment Breakdown
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">

                  {chit.payment_mode.map(
                    (payment, index) => (
                      <div
                        key={index}
                        className="
                          rounded-lg
                          border
                          border-gray-200
                          bg-gray-50
                          p-4
                        "
                      >

                        <div className="flex items-center justify-between">

                          <span
                            className="
                              inline-flex
                              rounded-full
                              bg-green-50
                              px-3
                              py-1
                              text-xs
                              font-semibold
                              capitalize
                              text-green-700
                            "
                          >
                            {payment?.type ||
                              "-"}
                          </span>

                          <span className="font-semibold text-gray-800">
                            {formatMoney(
                              payment?.amount
                            )}
                          </span>

                        </div>

                        {payment?.bank_name && (
                          <div className="mt-3 text-xs text-gray-500">
                            Bank:{" "}
                            <span className="font-medium text-gray-700">
                              {
                                payment.bank_name
                              }
                            </span>
                          </div>
                        )}

                        {payment?.bank_account && (
                          <div className="mt-1 text-xs text-gray-500">
                            Account:{" "}
                            <span className="font-medium text-gray-700">
                              {
                                payment.bank_account
                              }
                            </span>
                          </div>
                        )}

                        {payment?.transaction_id && (
                          <div className="mt-1 text-xs text-gray-500">
                            Transaction ID:{" "}
                            <span className="font-medium text-gray-700">
                              {
                                payment.transaction_id
                              }
                            </span>
                          </div>
                        )}

                        {payment?.notes && (
                          <div className="mt-1 text-xs text-gray-500">
                            Notes:{" "}
                            <span className="font-medium text-gray-700">
                              {payment.notes}
                            </span>
                          </div>
                        )}

                      </div>
                    )
                  )}

                </div>

              </div>
            )}

        </SectionCard>

        {/* ======================================================
            TRANSACTIONS
        ======================================================= */}

        <SectionCard
          icon={Receipt}
          title="Transactions"
          className="mt-6"
          headerRight={
            <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
              {transactions.length}{" "}
              {transactions.length === 1
                ? "Transaction"
                : "Transactions"}
            </span>
          }
        >

          <div className="overflow-x-auto">

            <table className="w-full min-w-[900px]">

              <thead>

                <tr className="border-b border-gray-200 bg-gray-50">

                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                    S.No
                  </th>

                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Paid Date
                  </th>

                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Time
                  </th>

                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Amount
                  </th>

                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Payment Type
                  </th>

                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Collected By
                  </th>

                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Sales Person
                  </th>

                  <th className="whitespace-nowrap px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Action
                  </th>

                </tr>

              </thead>

              <tbody>

                {transactions.length === 0 ? (

                  <tr>

                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center"
                    >

                      <div className="flex flex-col items-center">

                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100">
                          <Receipt
                            size={22}
                            className="text-gray-400"
                          />
                        </div>

                        <p className="text-sm font-medium text-gray-600">
                          No transactions found
                        </p>

                        <p className="mt-1 text-xs text-gray-400">
                          There are no payment
                          transactions for this chit
                          order.
                        </p>

                      </div>

                    </td>

                  </tr>

                ) : (

                  transactions.map(
                    (transaction, index) => (

                      <tr
                        key={
                          transaction?.id ||
                          index
                        }
                        className="
                          border-b
                          border-gray-100
                          transition
                          hover:bg-gray-50
                        "
                      >

                        {/* S.NO */}

                        <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-700">
                          {index + 1}
                        </td>

                        {/* DATE */}

                        <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-700">
                          {formatDate(
                            transaction?.paid_date
                          )}
                        </td>

                        {/* TIME */}

                        <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-700">
                          {formatTime(
                            transaction?.time
                          )}
                        </td>

                        {/* AMOUNT */}

                        <td className="whitespace-nowrap px-4 py-4 text-right text-sm font-semibold text-gray-800">
                          {formatMoney(
                            transaction?.amount
                          )}
                        </td>

                        {/* PAYMENT TYPE */}

                        <td className="whitespace-nowrap px-4 py-4">

                          <span
                            className="
                              inline-flex
                              rounded-full
                              bg-green-50
                              px-3
                              py-1
                              text-xs
                              font-semibold
                              capitalize
                              text-green-700
                            "
                          >
                            {formatPaymentType(
                              transaction?.payment_type
                            )}
                          </span>

                        </td>

                        {/* COLLECTED BY */}

                        <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-700">
                          {transaction?.collected_by ||
                            "-"}
                        </td>

                        {/* SALES PERSON */}

                        <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-700">
                          {transaction?.sales_person ||
                            "-"}
                        </td>

                        {/* ACTION */}

                        <td className="px-4 py-4 text-center">

                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadTransaction(
                                transaction
                              )
                            }
                            className="
                              inline-flex
                              h-9
                              w-9
                              items-center
                              justify-center
                              rounded-lg
                              border
                              border-gray-200
                              bg-white
                              text-green-700
                              transition
                              hover:border-green-200
                              hover:bg-green-50
                            "
                            title="Download Transaction"
                          >
                            <Download
                              size={16}
                            />
                          </button>

                        </td>

                      </tr>

                    )
                  )

                )}

              </tbody>

              {/* TOTAL */}

              {transactions.length > 0 && (
                <tfoot>

                  <tr className="bg-gray-50">

                    <td
                      colSpan={3}
                      className="px-4 py-4 text-right text-sm font-semibold text-gray-700"
                    >
                      Total
                    </td>

                    <td className="px-4 py-4 text-right text-sm font-bold text-green-800">
                      {formatMoney(
                        transactionTotal
                      )}
                    </td>

                    <td
                      colSpan={4}
                    />

                  </tr>

                </tfoot>
              )}

            </table>

          </div>

        </SectionCard>

        {/* ======================================================
            FOOTER ACTIONS
        ======================================================= */}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">

          <button
            type="button"
            onClick={handleBack}
            className="
              inline-flex
              items-center
              justify-center
              gap-2
              rounded-lg
              border
              border-gray-300
              bg-white
              px-6
              py-2.5
              text-sm
              font-medium
              text-gray-700
              transition
              hover:bg-gray-50
            "
          >
            <X size={17} />
            Close
          </button>

        </div>

      </div>

    </div>
  );
}

// ============================================================
// SECTION CARD
// ============================================================

function SectionCard({
  icon: Icon,
  title,
  children,
  className = "",
  headerRight = null,
}) {
  return (
    <div
      className={`
        overflow-hidden
        rounded-xl
        border
        border-gray-200
        bg-white
        shadow-sm
        ${className}
      `}
    >

      {/* HEADER */}

      <div
        className="
          flex
          items-center
          justify-between
          border-b
          border-gray-100
          px-5
          py-4
        "
      >

        <div className="flex items-center gap-3">

          <div
            className="
              flex
              h-9
              w-9
              items-center
              justify-center
              rounded-lg
              bg-green-50
              text-green-700
            "
          >
            {Icon && <Icon size={18} />}
          </div>

          <h3 className="text-base font-semibold text-gray-800">
            {title}
          </h3>

        </div>

        {headerRight}

      </div>

      {/* CONTENT */}

      <div className="p-5">
        {children}
      </div>

    </div>
  );
}

// ============================================================
// INFO ITEM
// ============================================================

function InfoItem({
  icon: Icon,
  label,
  value,
  fullWidth = false,
}) {
  return (
    <div
      className={
        fullWidth
          ? "md:col-span-2 xl:col-span-4"
          : ""
      }
    >

      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-gray-500">

        {Icon && (
          <Icon
            size={14}
            className="text-gray-400"
          />
        )}

        <span>{label}</span>

      </div>

      <div
        className="
          min-h-[42px]
          rounded-lg
          border
          border-gray-200
          bg-gray-50
          px-3
          py-2.5
          text-sm
          font-medium
          text-gray-800
        "
      >
        {value || "-"}
      </div>

    </div>
  );
}

// ============================================================
// SUMMARY CARD
// ============================================================

function SummaryCard({
  icon: Icon,
  title,
  value,
}) {
  return (
    <div
      className="
        rounded-xl
        border
        border-gray-200
        bg-white
        p-5
        shadow-sm
      "
    >

      <div className="flex items-center justify-between">

        <div>

          <p className="text-sm font-medium text-gray-500">
            {title}
          </p>

          <p className="mt-2 text-2xl font-bold text-gray-800">
            {value}
          </p>

        </div>

        <div
          className="
            flex
            h-11
            w-11
            items-center
            justify-center
            rounded-xl
            bg-green-50
            text-green-700
          "
        >
          <Icon size={21} />
        </div>

      </div>

    </div>
  );
}