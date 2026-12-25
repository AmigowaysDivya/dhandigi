import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2, Search, UserRound } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../api/Urls";

const PAGE_SIZE = 10;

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

const getUserName = (user) =>
  user?.fullName || user?.full_name || user?.name || "Customer";

const getCustomerId = (user) => user?.customerId || user?.customer_id || "";

const getPhone = (user) => formatPhoneNumber(user);

export default function CustomerSearchDropdown({
  value,
  onChange,
  selectedCustomer = null,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const [users, setUsers] = useState([]);

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const [loading, setLoading] = useState(false);

  const containerRef = useRef(null);
  const searchTimeoutRef = useRef(null);

  // ------------------------------------------------------------
  // SELECTED CUSTOMER
  // ------------------------------------------------------------

  const selectedUser =
    users.find((user) => String(user.id) === String(value)) ||
    (selectedCustomer && String(selectedCustomer.id) === String(value)
      ? selectedCustomer
      : null);

  // ------------------------------------------------------------
  // FETCH CUSTOMERS
  // ------------------------------------------------------------

  const fetchUsers = async ({
    pageNumber = 1,
    searchValue = "",
    append = false,
  } = {}) => {
    if (loading) return;

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("customer/list"), {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          page: pageNumber,
          limit: PAGE_SIZE,
          search: searchValue,
          sortField: "",
          sortOrder: "",
        }),
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();

        toast.error("Your session has expired. Please log in again.");

        window.location.href = "/login";
        return;
      }

      if (!response.ok || result?.success === false) {
        throw new Error(result?.message || "Failed to load customers");
      }

      const list = Array.isArray(result?.data)
        ? result.data
        : Array.isArray(result?.data?.customers)
          ? result.data.customers
          : Array.isArray(result?.data?.users)
            ? result.data.users
            : Array.isArray(result?.customers)
              ? result.customers
              : [];

      setUsers((prev) => {
        if (!append) {
          /*
           * Keep the currently selected customer in the list
           * if it is not part of the current search result.
           */
          if (
            selectedCustomer &&
            String(selectedCustomer.id) === String(value) &&
            !list.some(
              (user) => String(user.id) === String(selectedCustomer.id),
            )
          ) {
            return [selectedCustomer, ...list];
          }

          return list;
        }

        /*
         * Prevent duplicate customers while lazy loading.
         */
        const existingIds = new Set(prev.map((user) => String(user.id)));

        const newUsers = list.filter(
          (user) => !existingIds.has(String(user.id)),
        );

        return [...prev, ...newUsers];
      });

      setPage(pageNumber);

      /*
       * If fewer than PAGE_SIZE came back,
       * there is no next page.
       */
      setHasMore(list.length === PAGE_SIZE);
    } catch (error) {
      console.error("Customer dropdown error:", error);

      toast.error(error?.message || "Unable to load customers");
    } finally {
      setLoading(false);
    }
  };

  // ------------------------------------------------------------
  // OPEN DROPDOWN
  // ------------------------------------------------------------

  const handleOpen = () => {
    if (disabled) return;

    setOpen(true);

    if (users.length === 0) {
      fetchUsers({
        pageNumber: 1,
        searchValue: "",
        append: false,
      });
    }
  };

  // ------------------------------------------------------------
  // SEARCH
  // ------------------------------------------------------------

  const handleSearch = (e) => {
    const value = e.target.value;

    setSearch(value);

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = setTimeout(() => {
      fetchUsers({
        pageNumber: 1,
        searchValue: value.trim(),
        append: false,
      });
    }, 350);
  };

  // ------------------------------------------------------------
  // LOAD MORE
  // ------------------------------------------------------------

  const handleScroll = (e) => {
    const element = e.currentTarget;

    const nearBottom =
      element.scrollTop + element.clientHeight >= element.scrollHeight - 50;

    if (nearBottom && hasMore && !loading) {
      fetchUsers({
        pageNumber: page + 1,
        searchValue: search.trim(),
        append: true,
      });
    }
  };

  // ------------------------------------------------------------
  // SELECT CUSTOMER
  // ------------------------------------------------------------

  const handleSelect = (user) => {
    onChange(user);

    setOpen(false);

    /*
     * Clear search after selecting.
     */
    setSearch("");
  };

  // ------------------------------------------------------------
  // OUTSIDE CLICK
  // ------------------------------------------------------------

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // ------------------------------------------------------------
  // CLEANUP SEARCH TIMER
  // ------------------------------------------------------------

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, []);

  // ------------------------------------------------------------
  // UPDATE SELECTED CUSTOMER
  // ------------------------------------------------------------

  useEffect(() => {
    if (selectedCustomer && String(selectedCustomer.id) === String(value)) {
      setUsers((prev) => {
        const exists = prev.some(
          (user) => String(user.id) === String(selectedCustomer.id),
        );

        if (exists) {
          return prev;
        }

        return [selectedCustomer, ...prev];
      });
    }
  }, [selectedCustomer, value]);

  // ------------------------------------------------------------
  // RENDER
  // ------------------------------------------------------------

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Selected customer */}

      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className="
          flex
          h-11
          w-full
          items-center
          justify-between
          rounded-xl
          border
          border-gray-300
          bg-white
          px-3
          text-left
          outline-none
          transition
          hover:border-gray-400
          focus:border-green-500
          focus:ring-2
          focus:ring-green-100
          disabled:cursor-not-allowed
          disabled:bg-gray-100
        "
      >
        <div className="flex min-w-0 items-center gap-3">
          <UserRound size={18} className="shrink-0 text-gray-400" />

          {selectedUser ? (
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-gray-700">
                {getUserName(selectedUser)}
              </div>

              <div className="truncate text-xs text-gray-400">
                {getCustomerId(selectedUser) || getPhone(selectedUser)}
              </div>
            </div>
          ) : (
            <span className="text-sm text-gray-400">Select Customer</span>
          )}
        </div>

        <ChevronDown size={18} className="shrink-0 text-gray-400" />
      </button>

      {/* Dropdown */}

      {open && (
        <div
          className="
            absolute
            left-0
            right-0
            z-50
            mt-2
            overflow-hidden
            rounded-xl
            border
            border-gray-200
            bg-white
            shadow-xl
          "
        >
          {/* Search */}

          <div className="border-b border-gray-200 p-3">
            <div className="relative">
              <Search
                size={17}
                className="
                  absolute
                  left-3
                  top-1/2
                  -translate-y-1/2
                  text-gray-400
                "
              />

              <input
                type="text"
                value={search}
                onChange={handleSearch}
                placeholder="Search customer..."
                autoFocus
                className="
                  h-10
                  w-full
                  rounded-lg
                  border
                  border-gray-200
                  bg-gray-50
                  pl-9
                  pr-3
                  text-sm
                  outline-none
                  focus:border-green-500
                  focus:bg-white
                "
              />
            </div>
          </div>

          {/* Results */}

          <div onScroll={handleScroll} className="max-h-72 overflow-y-auto">
            {users.length === 0 && !loading ? (
              <div className="px-4 py-8 text-center text-sm text-gray-400">
                No customers found
              </div>
            ) : (
              users.map((user) => {
                const isSelected = String(user.id) === String(value);

                return (
                  <button
                    type="button"
                    key={user.id}
                    onClick={() => handleSelect(user)}
                    className={`
                      flex
                      w-full
                      items-center
                      gap-3
                      px-4
                      py-3
                      text-left
                      transition
                      ${isSelected ? "bg-green-50" : "hover:bg-gray-50"}
                    `}
                  >
                    <div
                      className="
                        flex
                        h-9
                        w-9
                        shrink-0
                        items-center
                        justify-center
                        rounded-full
                        bg-green-100
                        text-green-700
                      "
                    >
                      <UserRound size={17} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-gray-700">
                        {getUserName(user)}
                      </div>

                      <div className="truncate text-xs text-gray-400">
                        {getCustomerId(user) ? `${getCustomerId(user)} • ` : ""}
                        {getPhone(user)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}

            {loading && (
              <div className="flex items-center justify-center gap-2 px-4 py-4 text-sm text-gray-400">
                <Loader2 size={16} className="animate-spin" />
                Loading customers...
              </div>
            )}

            {!loading && users.length > 0 && !hasMore && (
              <div className="px-4 py-3 text-center text-xs text-gray-400">
                No more customers
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
