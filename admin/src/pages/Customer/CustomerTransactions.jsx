import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Search,
  ReceiptText,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "react-hot-toast";

const TRANSACTION_API =
  "https://dhandigi.dhandigigold.com/api/web-transaction-list";

const CustomerTransactions = ({ userId }) => {
  const [transactions, setTransactions] = useState([]);
  const [filterOptions, setFilterOptions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState("");
  const [selectedFilter, setSelectedFilter] = useState("");

  const fetchTransactions = async () => {
    try {
      setLoading(true);

      const payload = {
        user_id: userId,
        page,
        limit,
        search,
        type: selectedFilter,
      };

      const response = await fetch(TRANSACTION_API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!result.status) {
        toast.error(result.message || "Failed to fetch transactions");
        return;
      }

      const transactionData = result.data || {};

      setTransactions(transactionData.transactions || []);

      setFilterOptions(transactionData.filter_options || []);

      setTotalPages(transactionData.pagination?.total_pages || 1);

      setTotal(transactionData.pagination?.total || 0);
    } catch (error) {
      console.error("Transaction API error:", error);
      toast.error("Failed to load transactions");
    } finally {
      setLoading(false);
    }
  };

  console.log("Transactions: ", transactions);

  useEffect(() => {
    if (userId) {
      fetchTransactions();
    }
  }, [userId, page, selectedFilter]);

  const handleSearch = (e) => {
    if (e.key === "Enter") {
      setPage(1);
      fetchTransactions();
    }
  };

  const getStatusClass = (transaction) => {
    const color = transaction.status_color;

    if (color === "green") {
      return "bg-green-100 text-green-700";
    }

    if (color === "red") {
      return "bg-red-100 text-red-700";
    }

    if (color === "orange") {
      return "bg-orange-100 text-orange-700";
    }

    return "bg-gray-100 text-gray-600";
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-gray-800">Transactions</h2>
          <p className="mt-1 text-xs text-gray-500">
            Total transactions: {total}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          {/* Search */}
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearch}
              placeholder="Search transaction..."
              className="h-9 w-full rounded-lg border border-gray-200 pl-9 pr-3 text-xs outline-none focus:border-green-500 sm:w-56"
            />
          </div>

          {/* Filter */}
          <select
            value={selectedFilter}
            onChange={(e) => {
              setSelectedFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-gray-200 px-3 text-xs outline-none focus:border-green-500"
          >
            {filterOptions.length > 0 ? (
              filterOptions.map((option) => (
                <option key={option.key || "all"} value={option.key}>
                  {option.label}
                </option>
              ))
            ) : (
              <option value="">All Transactions</option>
            )}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] text-left">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <th className="w-10 px-4 py-3 text-center text-[11px] font-semibold text-gray-500">
                #
              </th>
              <th className="px-4 py-3 text-[11px] font-semibold text-gray-500">
                Date
              </th>
              <th className="px-4 py-3 text-[11px] font-semibold text-gray-500">
                Transaction
              </th>
              <th className="px-4 py-3 text-[11px] font-semibold text-gray-500">
                Order No
              </th>
              <th className="px-4 py-3 text-[11px] font-semibold text-gray-500">
                Amount
              </th>
              <th className="px-4 py-3 text-[11px] font-semibold text-gray-500">
                Weight
              </th>
              <th className="px-4 py-3 text-[11px] font-semibold text-gray-500">
                Payment Method
              </th>
              <th className="px-4 py-3 text-[11px] font-semibold text-gray-500">
                Status
              </th>
              <th className="px-4 py-3 text-center text-[11px] font-semibold text-gray-500">
                Details
              </th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="py-14 text-center">
                  <Loader2
                    size={24}
                    className="mx-auto animate-spin text-green-600"
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    Loading transactions...
                  </p>
                </td>
              </tr>
            ) : transactions.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-14 text-center">
                  <ReceiptText size={34} className="mx-auto text-gray-300" />
                  <p className="mt-2 text-sm font-medium text-gray-500">
                    No transactions found
                  </p>
                </td>
              </tr>
            ) : (
              transactions.map((transaction, index) => {
                const isExpanded = expandedId === transaction.id;

                return (
                  <>
                    <tr
                      key={transaction.id}
                      className="border-b border-gray-100 hover:bg-gray-50"
                    >
                      <td className="px-4 py-3 text-center text-xs text-gray-500">
                        {(page - 1) * limit + index + 1}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                        {transaction.date || "-"}
                      </td>

                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-gray-800">
                          {transaction.title || "-"}
                        </p>
                        <p className="mt-1 text-[11px] text-gray-400">
                          {transaction.category || "-"}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-xs text-gray-600">
                        {transaction.order_no || "-"}
                      </td>

                      <td
                        className={`whitespace-nowrap px-4 py-3 text-xs font-semibold ${
                          transaction.amount_sign === "+"
                            ? "text-green-600"
                            : "text-red-600"
                        }`}
                      >
                        {transaction.display_amount ||
                          `${transaction.amount_sign || ""} ₹${
                            transaction.amount || "0"
                          }`}
                      </td>

                      <td className="px-4 py-3 text-xs text-gray-600">
                        {transaction.weight ? `${transaction.weight} g` : "-"}
                      </td>

                      <td className="px-4 py-3 text-xs text-gray-600">
                        {transaction.payment_method || "-"}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${getStatusClass(
                            transaction,
                          )}`}
                        >
                          {transaction.status_label ||
                            transaction.status ||
                            "-"}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : transaction.id)
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-100"
                        >
                          {isExpanded ? (
                            <ChevronUp size={15} />
                          ) : (
                            <ChevronDown size={15} />
                          )}
                        </button>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr
                        key={`${transaction.id}-details`}
                        className="border-b border-gray-200 bg-gray-50"
                      >
                        <td colSpan={9} className="px-6 py-4">
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <TransactionDetail
                              label="Transaction ID"
                              value={transaction.txn_id}
                            />

                            <TransactionDetail
                              label="Transaction Type"
                              value={transaction.txn_type}
                            />

                            <TransactionDetail
                              label="Metal Type"
                              value={transaction.metal_type}
                            />

                            <TransactionDetail
                              label="Carat"
                              value={transaction.carat_type}
                            />

                            <TransactionDetail
                              label="Purity"
                              value={transaction.purity}
                            />

                            <TransactionDetail
                              label="Gold Rate"
                              value={
                                transaction.gold_rate
                                  ? `₹${transaction.gold_rate}`
                                  : "-"
                              }
                            />

                            <TransactionDetail
                              label="Gold Value"
                              value={
                                transaction.gold_value
                                  ? `₹${transaction.gold_value}`
                                  : "-"
                              }
                            />

                            <TransactionDetail
                              label="GST Amount"
                              value={
                                transaction.gst_amount
                                  ? `₹${transaction.gst_amount}`
                                  : "-"
                              }
                            />

                            <TransactionDetail
                              label="Total Amount"
                              value={
                                transaction.total_amount
                                  ? `₹${transaction.total_amount}`
                                  : "-"
                              }
                            />

                            <TransactionDetail
                              label="Balance After"
                              value={
                                transaction.balance_after
                                  ? `₹${transaction.balance_after}`
                                  : "-"
                              }
                            />

                            <TransactionDetail
                              label="Plan Name"
                              value={transaction.plan_name}
                            />

                            <TransactionDetail
                              label="Sub Label"
                              value={transaction.sub_label}
                            />

                            <TransactionDetail
                              label="Interest Rate"
                              value={transaction.interest_rate}
                            />

                            <TransactionDetail
                              label="Interest Base"
                              value={transaction.interest_base}
                            />

                            <TransactionDetail
                              label="Interest Period"
                              value={transaction.interest_period}
                            />
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {!loading && transactions.length > 0 && (
        <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3">
          <p className="text-xs text-gray-500">
            Page {page} of {totalPages}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((prev) => prev - 1)}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 text-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={15} />
            </button>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((prev) => prev + 1)}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 text-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const TransactionDetail = ({ label, value }) => {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
        {label}
      </p>
      <p className="mt-1 break-words text-xs font-medium text-gray-700">
        {value || "-"}
      </p>
    </div>
  );
};

export default CustomerTransactions;
