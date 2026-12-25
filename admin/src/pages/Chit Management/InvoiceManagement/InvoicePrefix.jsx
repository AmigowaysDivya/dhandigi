import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";

import ChitOrderPrefixModal from "./InvoicePrefixModal";

const parseArray = (value) => {
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch (error) {
      return null;
    }
  }

  return value;
};

const getPrefixPreview = (item) => {
  const savedFormat = parseArray(item.orderFormat || item.order);

  const format = Array.isArray(savedFormat)
    ? [...savedFormat, "none", "none", "none", "none"].slice(0, 4)
    : ["prefix", "autoincrementnumber", "none", "none"];

  const savedSeparators = parseArray(
    item.orderSeparators || item.order_separators,
  );

  const separators = [0, 1, 2, 3].map((i) =>
    Array.isArray(savedSeparators) &&
    savedSeparators[i] &&
    savedSeparators[i] !== "NONE"
      ? savedSeparators[i]
      : "",
  );

  const today = new Date();
  const dateValue = `${String(today.getDate()).padStart(2, "0")}-${String(
    today.getMonth() + 1,
  ).padStart(2, "0")}-${today.getFullYear()}`;

  const values = {
    prefix: item.prefix || "",
    autoincrementnumber: String(item.startingNumber ?? "1"),
    "date-month-year": dateValue,
    suffix: item.suffix || "",
    none: "",
  };

  let result = "";

  format.forEach((component, index) => {
    const value = values[component];

    if (value) {
      result += value + separators[index];
    }
  });

  return result || "-";
};

export default function ChitOrderPrefix() {
  const navigate = useNavigate();

  // ========================================
  // TABLE DATA
  // ========================================

  const [prefixes, setPrefixes] = useState([]);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState("");

  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  // ========================================
  // COLUMN VISIBILITY
  // ========================================

  const [visibleColumns, setVisibleColumns] = useState({
    title: true,
    prefix: true,
    startingNumber: true,
    suffix: true,
    preview: true,
    createdAt: true,
  });

  // ========================================
  // MODAL
  // ========================================

  const [showModal, setShowModal] = useState(false);

  const [isEdit, setIsEdit] = useState(false);

  const [selectedPrefix, setSelectedPrefix] = useState(null);

  // ========================================
  // COLUMNS
  // ========================================

  const columns = [
    {
      key: "title",
      label: "Title",
    },
    {
      key: "prefix",
      label: "Prefix",
    },
    {
      key: "startingNumber",
      label: "Starting Number",
    },
    {
      key: "suffix",
      label: "Suffix",
    },
    {
      key: "preview",
      label: "Preview ",
    },
    {
      key: "createdAt",
      label: "Created Date",
    },
  ];

  // ========================================
  // SORT
  // ========================================

  const handleSort = (field) => {
    if (sortField !== field) {
      setSortField(field);
      setSortOrder("asc");
      return;
    }

    if (sortOrder === "asc") {
      setSortOrder("desc");
      return;
    }

    setSortField("");
    setSortOrder("");
  };

  // ========================================
  // FETCH PREFIXES
  // ========================================

  const fetchPrefixes = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();
      navigate("/login");

      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("chit-order-prefix/list"), {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          page,
          limit,
          search,

          fromDate: dateRange.from ? dateRange.from.toISOString() : null,

          toDate: dateRange.to ? dateRange.to.toISOString() : null,

          sortField,
          sortOrder,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to fetch chit order prefixes.",
        );
      }

      if (result.success) {
        setPrefixes(result.data || []);

        setTotalPages(result.pagination?.totalPages || 1);

        setTotalCount(result.pagination?.totalCount || 0);
      } else {
        toast.error(result.message || "Failed to fetch chit order prefixes.");
      }
    } catch (error) {
      console.error(error);

      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // DELETE
  // ========================================

  const handleDelete = async (id) => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();
      navigate("/login");

      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Chit Order Prefix?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(
        GetbaseUrl_Url(`chit-order-prefix/delete/${id}`),
        {
          method: "POST",

          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result = await response.json();

      if (result.success) {
        toast.success(
          result.message || "Chit order prefix deleted successfully.",
        );

        // If deleting the last item
        // from current page
        if (prefixes.length === 1 && page > 1) {
          setPage((prev) => prev - 1);
        } else {
          fetchPrefixes();
        }
      } else {
        toast.error(result.message || "Failed to delete chit order prefix.");
      }
    } catch (error) {
      console.error(error);

      toast.error("Something went wrong.");
    }
  };

  // ========================================
  // CLOSE MODAL
  // ========================================

  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedPrefix(null);
  };

  // ========================================
  // LOAD TABLE
  // ========================================

  useEffect(() => {
    fetchPrefixes();
  }, [page, limit, search, dateRange, sortField, sortOrder]);

  // ========================================
  // FORMAT DATE
  // ========================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ========================================
  // RETURN
  // ========================================

  return (
    <>
      {/* ======================================
          HEADER
      ======================================= */}

      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800">
          Invoice and Prefix Management
        </h2>

        <button
          type="button"
          onClick={() => {
            setIsEdit(false);
            setSelectedPrefix(null);
            setShowModal(true);
          }}
          className="flex
              items-center
              gap-2
              rounded-lg
              bg-green-800
              px-6
              py-2.5
              text-white
              transition
              hover:bg-green-900"
        >
          <Plus size={16} />
          Add New One
        </button>
      </div>

      {/* ======================================
          TOOLBAR
      ======================================= */}

      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search Title or Prefix..."
        filters={[]}
        onFilterChange={() => {}}
        dateRange={dateRange}
        setDateRange={(value) => {
          setDateRange(value);
          setPage(1);
        }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");

          setDateRange({
            from: null,
            to: null,
          });

          setSortField("");
          setSortOrder("");
          setPage(1);
        }}
      />

      {/* ======================================
          TABLE
      ======================================= */}

      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            {/* =================================
                HEADER
            ================================== */}

            <thead className="bg-gray-50">
              <tr>
                {/* SNO */}

                <th className="px-6 py-4 text-left">SNo</th>

                {/* TITLE */}

                {visibleColumns.title && (
                  <th
                    onClick={() => handleSort("title")}
                    className="
                      cursor-pointer
                      select-none
                      px-6
                      py-4
                      text-left
                    "
                  >
                    <div className="flex items-center gap-2">
                      Title
                      {sortField === "title" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {/* PREFIX */}

                {visibleColumns.prefix && (
                  <th
                    onClick={() => handleSort("prefix")}
                    className="
                      cursor-pointer
                      select-none
                      px-6
                      py-4
                      text-left
                    "
                  >
                    <div className="flex items-center gap-2">
                      Prefix
                      {sortField === "prefix" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {/* STARTING NUMBER */}

                {visibleColumns.startingNumber && (
                  <th
                    onClick={() => handleSort("startingNumber")}
                    className="
                      cursor-pointer
                      select-none
                      px-6
                      py-4
                      text-left
                    "
                  >
                    <div className="flex items-center gap-2">
                      Starting Number
                      {sortField === "startingNumber" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {/* SUFFIX */}

                {visibleColumns.suffix && (
                  <th
                    onClick={() => handleSort("suffix")}
                    className="
                      cursor-pointer
                      select-none
                      px-6
                      py-4
                      text-left
                    "
                  >
                    <div className="flex items-center gap-2">
                      Suffix
                      {sortField === "suffix" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {/* SEPARATOR */}

                {visibleColumns.preview && (
                  <th
                    onClick={() => handleSort("separator")}
                    className="
                      cursor-pointer
                      select-none
                      px-6
                      py-4
                      text-left
                    "
                  >
                    Preview
                  </th>
                )}

                {/* CREATED DATE */}

                {visibleColumns.createdAt && (
                  <th
                    onClick={() => handleSort("createdAt")}
                    className="
                      cursor-pointer
                      select-none
                      px-6
                      py-4
                      text-left
                    "
                  >
                    <div className="flex items-center gap-2">
                      Created Date
                      {sortField === "createdAt" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">⇅</span>
                      )}
                    </div>
                  </th>
                )}

                {/* ACTION */}

                <th className="px-6 py-4 text-left">Action</th>
              </tr>
            </thead>

            {/* =================================
                BODY
            ================================== */}

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center">
                    Loading...
                  </td>
                </tr>
              ) : prefixes.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="
                      py-10
                      text-center
                      text-gray-500
                    "
                  >
                    No Chit Order Prefix Found
                  </td>
                </tr>
              ) : (
                prefixes.map((prefix, index) => (
                  <tr key={prefix.id} className="border-t">
                    {/* SNO */}

                    <td className="px-6 py-4">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {/* TITLE */}

                    {visibleColumns.title && (
                      <td
                        className="
                          px-6
                          py-4
                          font-medium
                          text-gray-800
                        "
                      >
                        {prefix.title}
                      </td>
                    )}

                    {/* PREFIX */}

                    {visibleColumns.prefix && (
                      <td className="px-6 py-4">
                        <span
                          className="
                            rounded-full
                            bg-green-50
                            px-3
                            py-1
                            text-sm
                            font-semibold
                            text-green-700
                          "
                        >
                          {prefix.prefix}
                        </span>
                      </td>
                    )}

                    {/* STARTING NUMBER */}

                    {visibleColumns.startingNumber && (
                      <td className="px-6 py-4">{prefix.startingNumber}</td>
                    )}

                    {/* SUFFIX */}

                    {visibleColumns.suffix && (
                      <td className="px-6 py-4">
                        <span
                          className="
                            rounded-full
                            bg-gray-100
                            px-3
                            py-1
                            text-sm
                            font-semibold
                            text-gray-700
                          "
                        >
                          {prefix.suffix || "-"}
                        </span>
                      </td>
                    )}

                    {/* SEPARATOR */}

                    {visibleColumns.preview && (
                      <td className="px-6 py-4">
                        <span
                          className="
                            inline-flex
                            h-8
                            w-8
                            items-center
                            justify-center
                            rounded-lg
                            bg-gray-100
                            text-sm
                            font-semibold
                            text-gray-700
                          "
                        >
                          {getPrefixPreview(prefix)}
                        </span>
                      </td>
                    )}

                    {/* CREATED DATE */}

                    {visibleColumns.createdAt && (
                      <td className="px-6 py-4">
                        {formatDate(prefix.createdAt)}
                      </td>
                    )}

                    {/* ACTION */}

                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        {/* EDIT */}

                        <button
                          type="button"
                          onClick={() => {
                            setIsEdit(true);

                            setSelectedPrefix(prefix);

                            setShowModal(true);
                          }}
                          className="
                              rounded-lg
                              p-2
                              text-blue-600
                              transition
                              hover:bg-blue-100
                            "
                          title="Edit"
                        >
                          <Edit3 size={16} />
                        </button>

                        {/* DELETE */}

                        {/* <button
                            type="button"
                            onClick={() =>
                              handleDelete(
                                prefix.id
                              )
                            }
                            className="
                              rounded-lg
                              p-2
                              text-red-600
                              transition
                              hover:bg-red-100
                            "
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button> */}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* =================================
            PAGINATION
        ================================== */}

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(value) => {
            setLimit(value);
            setPage(1);
          }}
        />
      </div>

      {/* ======================================
          MODAL
      ======================================= */}

      <ChitOrderPrefixModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedPrefix}
        onSuccess={() => {
          fetchPrefixes();
        }}
      />
    </>
  );
}
