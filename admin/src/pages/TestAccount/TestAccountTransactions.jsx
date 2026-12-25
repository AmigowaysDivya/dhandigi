import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Loader2,
  RefreshCw,
  Coins,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../api/Urls";

const TestAccountTransactions = () => {
  const navigate = useNavigate();
  const { id } = useParams();

  const [transactions, setTransactions] = useState([]);
  const [accountInfo, setAccountInfo] = useState({
    testAccountId: null,
    userId: null,
    total: 0,
  });
  const [loading, setLoading] = useState(false);

  const getHeaders = () => {
    const token = localStorage.getItem("token");

    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const handleUnauthorized = () => {
    localStorage.clear();
    toast.error("Your session has expired. Please log in again.");
    navigate("/login");
  };

  const fetchTransactions = useCallback(async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      handleUnauthorized();
      return;
    }

    if (!id || !Number.isInteger(Number(id)) || Number(id) <= 0) {
      toast.error("Invalid test account ID.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        GetbaseUrl_Url("test-account/transactions"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            testAccountId: Number(id),
          }),
        },
      );

      const result = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Failed to fetch transactions.");
      }

      const data = result?.data ?? {};
      const records = data?.records ?? [];

      setTransactions(Array.isArray(records) ? records : []);

      setAccountInfo({
        testAccountId: data?.testAccountId ?? Number(id),
        userId: data?.userId ?? null,
        total: Number(data?.total ?? records.length),
      });
    } catch (error) {
      console.error("Fetch test account transactions error:", error);
      toast.error(error?.message || "Failed to fetch transactions.");
      setTransactions([]);
      setAccountInfo({
        testAccountId: Number(id),
        userId: null,
        total: 0,
      });
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const formatAmount = (value) => {
    if (value === null || value === undefined || value === "") {
      return "-";
    }

    const number = Number(value);

    return Number.isFinite(number)
      ? number.toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : String(value);
  };

  const formatDate = (value) => { return formatSystemDate(value, "-"); };

  const formatLabel = (value) => {
    if (!value) return "-";

    return String(value)
      .replace(/_/g, " ")
      .replace(/\b\w/g, (character) => character.toUpperCase());
  };

  const getCreditTypeStyle = (creditType) => {
    if (String(creditType).toLowerCase() === "credit") {
      return "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400";
    }

    if (String(creditType).toLowerCase() === "debit") {
      return "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400";
    }

    return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
  };

  const getStatusStyle = (status) => {
    return String(status).toLowerCase() === "success"
      ? "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400"
      : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 dark:bg-gray-950 sm:p-6 lg:p-8">
      {/* HEADER */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/test-account")}
            className="rounded-lg border border-gray-200 bg-white p-2 text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            title="Back to Test Accounts"
          >
            <ArrowLeft size={18} />
          </button>

          <div>
            <h2 className="text-2xl font-bold text-green-800 dark:text-green-400">
              Test Account Transactions
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Transaction history for Test Account #{id}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchTransactions}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg bg-green-800 px-4 py-2.5 text-white transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <RefreshCw size={16} />
          )}
          Refresh
        </button>
      </div>

      {/* SUMMARY */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <p className="text-sm text-gray-500">Test Account ID</p>
          <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
            {accountInfo.testAccountId ?? "-"}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <p className="text-sm text-gray-500">Customer User ID</p>
          <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
            {accountInfo.userId ?? "-"}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <p className="text-sm text-gray-500">Total Transactions</p>
          <p className="mt-2 text-2xl font-bold text-green-800 dark:text-green-400">
            {accountInfo.total}
          </p>
        </div>
      </div>

      {/* TRANSACTIONS TABLE */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <div className="border-b border-gray-200 px-5 py-4 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <Coins size={19} className="text-green-700" />
            <h3 className="font-semibold text-gray-900 dark:text-white">
              Transaction History
            </h3>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Gold and silver ledger entries associated with this customer.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                {[
                  "S.No",
                  "Transaction",
                  "Metal",
                  "Credit / Debit",
                  "Amount",
                  "Gold Grams",
                  "Gold Rate",
                  "Balance After",
                  "Order Type",
                  "Status",
                  "Date",
                  "Notes",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="whitespace-nowrap px-5 py-4 text-left text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td colSpan={13} className="px-6 py-16 text-center">
                    <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
                      <Loader2 size={18} className="animate-spin" />
                      Loading transactions...
                    </div>
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={13}
                    className="px-6 py-16 text-center text-sm text-gray-500"
                  >
                    No transactions found for this test account.
                  </td>
                </tr>
              ) : (
                transactions.map((transaction, index) => (
                  <tr
                    key={transaction.id ?? index}
                    className="transition hover:bg-gray-50 dark:hover:bg-gray-800/50"
                  >
                    <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-500">
                      {index + 1}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <p className="font-semibold text-gray-900 dark:text-white">
                        {formatLabel(transaction.txnType)}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Ledger ID: {transaction.id ?? "-"}
                      </p>
                      {transaction.transactionId && (
                        <p className="mt-1 text-xs text-gray-500">
                          Txn ID: {transaction.transactionId}
                        </p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm">
                      {formatLabel(transaction.metalType)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${getCreditTypeStyle(
                          transaction.creditType,
                        )}`}
                      >
                        {String(transaction.creditType).toLowerCase() ===
                        "debit" ? (
                          <ArrowUpRight size={13} />
                        ) : (
                          <ArrowDownLeft size={13} />
                        )}
                        {formatLabel(transaction.creditType)}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm font-semibold text-gray-900 dark:text-white">
                      ₹{formatAmount(transaction.amount)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-700 dark:text-gray-300">
                      {transaction.goldGrams ?? "-"}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-700 dark:text-gray-300">
                      {transaction.goldRate
                        ? `₹${formatAmount(transaction.goldRate)}`
                        : "-"}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-700 dark:text-gray-300">
                      ₹{formatAmount(transaction.balanceAfter)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-700 dark:text-gray-300">
                      {formatLabel(transaction.orderType)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusStyle(
                          transaction.status,
                        )}`}
                      >
                        {formatLabel(transaction.status)}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-gray-600 dark:text-gray-300">
                      {formatDate(transaction.createdAt)}
                    </td>

                    <td className="min-w-[240px] px-5 py-4 text-sm text-gray-600 dark:text-gray-300">
                      {transaction.notes || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && transactions.length > 0 && (
          <div className="border-t border-gray-200 px-5 py-3 text-sm text-gray-500 dark:border-gray-700">
            Showing {transactions.length} transaction
            {transactions.length !== 1 ? "s" : ""}
          </div>
        )}
      </div>
    </div>
  );
};

export default TestAccountTransactions;
