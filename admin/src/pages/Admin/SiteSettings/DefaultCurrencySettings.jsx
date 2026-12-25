import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { Search, RefreshCw, CheckCircle2, ChevronDown } from "lucide-react";

const PAGE_LIMIT = 20;
const SEARCH_DEBOUNCE_MS = 400;

export default function DefaultCurrencySettings() {
  const [currencies, setCurrencies] = useState([]);
  const [selectedCurrency, setSelectedCurrency] = useState(""); // code
  const [selectedItem, setSelectedItem] = useState(null); // full object, kept even if not in loaded pages
  const [currentDefault, setCurrentDefault] = useState(null);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false); // first page / new search
  const [loadingMore, setLoadingMore] = useState(false); // next pages
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);

  const containerRef = useRef(null);
  const listRef = useRef(null);
  const searchInputRef = useRef(null);
  const requestIdRef = useRef(0); // ignore stale responses
  const debounceRef = useRef(null);

  const getHeaders = () => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  });

  // Fetch a page of currencies (page 1 replaces the list, later pages append)
  const fetchCurrencies = useCallback(async (searchValue = "", pageNo = 1) => {
    const requestId = ++requestIdRef.current;
    const isFirstPage = pageNo === 1;

    try {
      isFirstPage ? setLoading(true) : setLoadingMore(true);

      const response = await fetch(GetbaseUrl_Url("admin/currency-all"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          search: searchValue,
          page: pageNo,
          limit: PAGE_LIMIT,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to fetch currencies");
      }

      // A newer request has been fired, drop this response
      if (requestId !== requestIdRef.current) return;

      const items = result?.data?.currencies || [];
      const pagination = result?.data?.pagination;

      setCurrencies((prev) => {
        if (isFirstPage) return items;
        const existing = new Set(prev.map((c) => c.code));
        return [...prev, ...items.filter((c) => !existing.has(c.code))];
      });

      // Use server pagination info if present, otherwise infer from page size
      const totalPages = pagination?.totalPages ?? pagination?.total_pages;
      setHasMore(
        totalPages ? pageNo < totalPages : items.length === PAGE_LIMIT,
      );
      setPage(pageNo);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      console.error("Currency fetch error:", error);
      toast.error(error.message || "Failed to fetch currencies");
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  // Fetch configured default currency
  const fetchDefaultCurrency = async () => {
    try {
      const response = await fetch(GetbaseUrl_Url("admin/currency-config"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({}),
      });

      const result = await response.json();

      console.log("currency response result: ", result);

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to fetch currency configuration",
        );
      }

      const list = result?.data?.currencies || [];

      console.log("Currency list: ", list);

      const defaultCurrency = list.find(
        (item) => item.is_default === "1" || item.isDefault === "1",
      );

      console.log("Default currency: ", defaultCurrency);

      if (defaultCurrency) {
        const code = defaultCurrency.currencyCode || defaultCurrency.code;

        setCurrentDefault(defaultCurrency);
        setSelectedCurrency(code || "");
        setSelectedItem({
          code,
          name: defaultCurrency.name,
          rate_to_inr: defaultCurrency.rate_to_inr,
        });
      }
    } catch (error) {
      console.error("Default currency error:", error);
      toast.error(error.message || "Failed to fetch default currency");
    }
  };

  useEffect(() => {
    fetchCurrencies("", 1);
    fetchDefaultCurrency();

    return () => clearTimeout(debounceRef.current);
  }, [fetchCurrencies]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Focus the search box when the dropdown opens
  useEffect(() => {
    if (open) searchInputRef.current?.focus();
  }, [open]);

  // Debounced server-side search
  const handleSearch = (value) => {
    setSearch(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      listRef.current?.scrollTo({ top: 0 });
      fetchCurrencies(value, 1);
    }, SEARCH_DEBOUNCE_MS);
  };

  console.log("Default currency: ", currentDefault);

  // Lazy load next page when scrolled near the bottom
  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    const nearBottom = scrollTop + clientHeight >= scrollHeight - 40;

    if (nearBottom && hasMore && !loading && !loadingMore) {
      fetchCurrencies(search, page + 1);
    }
  };

  const handleSelect = (currency) => {
    setSelectedCurrency(currency.code);
    setSelectedItem(currency);
    setOpen(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedCurrency) {
      toast.error("Please select a default currency");
      return;
    }

    const currentCode = currentDefault?.currencyCode || currentDefault?.code;

    if (selectedCurrency === currentCode) {
      toast.info("This currency is already the default");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(
        GetbaseUrl_Url("admin/currency-default/update"),
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            currency_code: selectedItem.code,
            currency_name: selectedItem.name,
            currency_symbol: selectedItem.symbol || selectedItem.code,
            rate_to_inr: selectedItem.rate_to_inr,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to update default currency");
      }

      toast.success(result.message || "Default currency updated successfully");

      await fetchDefaultCurrency();
    } catch (error) {
      console.error("Default currency update error:", error);
      toast.error(error.message || "Failed to update default currency");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      {/* Heading */}
      <div className="mb-6">
        <h3 className="text-2xl font-semibold text-slate-800 dark:text-white">
          Default Currency Settings
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure the default currency used across the application.
        </p>
      </div>

      {/* Current default */}
      <div className="mb-6 rounded-lg border border-primary-200 bg-primary-50 p-4 dark:border-primary-900 dark:bg-primary-950/30">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white text-lg font-semibold text-primary-700 dark:bg-slate-800 dark:text-primary-300">
            {currentDefault?.symbol || currentDefault?.currencyCode || "—"}
          </div>

          <div>
            <p className="text-sm text-primary-700 dark:text-primary-300">
              Current Default Currency
            </p>
            <p className="font-semibold text-slate-800 dark:text-white">
              {currentDefault?.name || "Default currency has not been set"}
              {currentDefault?.currencyCode
                ? ` (${currentDefault.currencyCode})`
                : ""}
            </p>
          </div>

          {currentDefault && (
            <CheckCircle2 className="ml-auto text-primary-600" size={22} />
          )}
        </div>
      </div>

      {/* Currency selection form */}
      <form onSubmit={handleSubmit}>
        <div className="max-w-xl">
          <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
            Select Default Currency
          </label>

          {/* Searchable, lazy-loaded dropdown */}
          <div className="relative" ref={containerRef}>
            <button
              type="button"
              onClick={() => setOpen((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-left text-sm text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <span className={selectedItem ? "" : "text-slate-400"}>
                {selectedItem
                  ? `${selectedItem.code} - ${selectedItem.name}`
                  : "Select currency"}
              </span>
              <ChevronDown
                size={17}
                className={`text-slate-400 transition-transform ${
                  open ? "rotate-180" : ""
                }`}
              />
            </button>

            {open && (
              <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
                {/* Search */}
                <div className="relative border-b border-slate-200 p-2 dark:border-slate-700">
                  <Search
                    size={16}
                    className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                      if (e.key === "Escape") setOpen(false);
                    }}
                    placeholder="Search currency code or name..."
                    className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                {/* Options list (scroll to load more) */}
                <ul
                  ref={listRef}
                  onScroll={handleScroll}
                  className="max-h-64 overflow-y-auto py-1"
                >
                  {loading && (
                    <li className="px-3 py-3 text-center text-xs text-slate-500">
                      Loading currencies...
                    </li>
                  )}

                  {!loading && currencies.length === 0 && (
                    <li className="px-3 py-3 text-center text-xs text-slate-500">
                      No currencies found.
                    </li>
                  )}

                  {!loading &&
                    currencies.map((currency) => {
                      const isSelected = currency.code === selectedCurrency;
                      return (
                        <li
                          key={currency.code}
                          onClick={() => handleSelect(currency)}
                          className={`cursor-pointer px-3 py-2 text-sm transition hover:bg-primary-50 dark:hover:bg-slate-700 ${
                            isSelected
                              ? "bg-primary-50 font-medium text-primary-700 dark:bg-slate-700 dark:text-primary-300"
                              : "text-slate-800 dark:text-white"
                          }`}
                        >
                          {currency.code} - {currency.name} | 1 INR ={" "}
                          {currency.rate_to_inr} {currency.code}
                        </li>
                      );
                    })}

                  {loadingMore && (
                    <li className="flex items-center justify-center gap-2 px-3 py-3 text-xs text-slate-500">
                      <RefreshCw size={13} className="animate-spin" />
                      Loading more...
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>

          {selectedItem && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Selected Currency
              </p>
              <p className="mt-1 font-semibold text-slate-800 dark:text-white">
                {selectedItem.name} ({selectedItem.code})
              </p>
              {selectedItem.rate_to_inr !== undefined && (
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  1 INR = {selectedItem.rate_to_inr} {selectedItem.code}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Update button */}
        <div className="mt-8 flex justify-end border-t border-slate-200 pt-6 dark:border-slate-700">
          <button
            type="submit"
            disabled={
              saving ||
              !selectedCurrency ||
              selectedCurrency ===
                (currentDefault?.currencyCode || currentDefault?.code)
            }
            className="rounded-lg bg-green-600 px-8 py-2.5 text-sm font-medium text-white transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <span className="flex items-center gap-2">
                <RefreshCw size={15} className="animate-spin" />
                Updating...
              </span>
            ) : (
              "Update"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}