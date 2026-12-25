import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Edit3,
  Trash2,
  Plus,
} from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import SignatureModal from "./SignatureModal";

export default function Signature() {
  const navigate = useNavigate();

  // ========================================
  // TABLE DATA
  // ========================================

  const [signatures, setSignatures] = useState([]);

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

  const [visibleColumns, setVisibleColumns] = useState({
    name: true,
    title: true,
    image: true,
    createdAt: true,
  });

  // ========================================
  // MODAL
  // ========================================

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedSignature, setSelectedSignature] =
    useState(null);

  // ========================================
  // COLUMNS
  // ========================================

  const columns = [
    {
      key: "name",
      label: "Name",
    },
    {
      key: "title",
      label: "Title",
    },
    {
      key: "image",
      label: "Image",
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
  // FETCH SIGNATURES
  // ========================================

  const fetchSignatures = async () => {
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
        GetbaseUrl_Url("signature/list"),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            page,
            limit,
            search,

            fromDate:
              dateRange.from?.toISOString() || null,

            toDate:
              dateRange.to?.toISOString() || null,

            sortField,
            sortOrder,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to fetch signatures."
        );
      }

      if (
        result.success ||
        result.text === "Success"
      ) {
        setSignatures(result.data || []);

        setTotalPages(
          result.pagination?.totalPages || 1
        );

        setTotalCount(
          result.pagination?.totalCount ??
            result.pagination?.total ??
            0
        );
      } else {
        toast.error(
          result.message ||
            "Failed to fetch signatures."
        );
      }
    } catch (error) {
      console.error(
        "Fetch signatures error:",
        error
      );

      toast.error(
        error.message ||
          "Something went wrong."
      );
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
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }

    const confirmed = await confirmToggle({
      title: "Delete Signature?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(
        GetbaseUrl_Url("signature/delete"),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            id,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to delete signature."
        );
      }

      if (
        result.success ||
        result.text === "Success"
      ) {
        toast.success(
          result.message ||
            "Signature deleted successfully."
        );

        if (
          signatures.length === 1 &&
          page > 1
        ) {
          setPage((prev) => prev - 1);
        } else {
          fetchSignatures();
        }
      } else {
        toast.error(
          result.message ||
            "Failed to delete signature."
        );
      }
    } catch (error) {
      console.error(
        "Delete signature error:",
        error
      );

      toast.error(
        error.message ||
          "Something went wrong."
      );
    }
  };

  // ========================================
  // CLOSE MODAL
  // ========================================

  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedSignature(null);
  };

  // ========================================
  // LOAD TABLE
  // ========================================

  useEffect(() => {
    fetchSignatures();
  }, [
    page,
    limit,
    search,
    dateRange,
    sortField,
    sortOrder,
  ]);

  // ========================================
  // FORMAT DATE
  // ========================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ========================================
  // RETURN
  // ========================================

  return (
    <div className=" text-gray-900 dark:text-gray-100 ">

      {/* ======================================
          HEADER
      ======================================= */}

      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">

        <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
          Signature
        </h2>

        <button
          type="button"
          className="
            flex
            items-center
            gap-2
            rounded-lg
            bg-green-800
            px-6
            py-2.5
            text-white
            transition
            hover:bg-green-900
            dark:bg-emerald-600
            dark:hover:bg-emerald-500
          "
          onClick={() => {
            setIsEdit(false);
            setSelectedSignature(null);
            setShowModal(true);
          }}
        >
          <Plus size={18} />
          Add Signature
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
        searchPlaceholder="Search Signature Name or Title..."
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

      <div className="
        overflow-hidden
        rounded-xl
        border
        border-gray-200
        bg-white
        shadow-sm
        dark:border-slate-700
        dark:bg-slate-900
      ">

        <div className="overflow-x-auto">

          <table className="w-full">

            <thead className="
              bg-gray-50
              dark:bg-slate-800
              dark:text-slate-200
            ">

              <tr>

                <th className="px-6 py-4 text-left">
                  SNo
                </th>

                {/* NAME */}

                {visibleColumns.name && (
                  <th
                    onClick={() =>
                      handleSort("name")
                    }
                    className="
                      cursor-pointer
                      select-none
                      px-6
                      py-4
                      text-left
                    "
                  >
                    <div className="flex items-center gap-2">
                      Name

                      {sortField === "name" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">
                          ⇅
                        </span>
                      )}
                    </div>
                  </th>
                )}

                {/* TITLE */}

                {visibleColumns.title && (
                  <th
                    onClick={() =>
                      handleSort("title")
                    }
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
                        <span className="text-gray-400">
                          ⇅
                        </span>
                      )}
                    </div>
                  </th>
                )}

                {/* IMAGE */}

                {visibleColumns.image && (
                  <th className="px-6 py-4 text-left">
                    Image
                  </th>
                )}

                {/* CREATED DATE */}

                {visibleColumns.createdAt && (
                  <th
                    onClick={() =>
                      handleSort("createdAt")
                    }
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
                        <span className="text-gray-400">
                          ⇅
                        </span>
                      )}
                    </div>
                  </th>
                )}

                {/* ACTION */}

                <th className="px-6 py-4 text-left">
                  Action
                </th>

              </tr>

            </thead>

            {/* =================================
                BODY
            ================================== */}

            <tbody>

              {loading ? (

                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center"
                  >
                    Loading...
                  </td>
                </tr>

              ) : signatures.length === 0 ? (

                <tr>
                  <td
                    colSpan={6}
                    className="
                      py-10
                      text-center
                      text-gray-500
                    "
                  >
                    No Signature Found
                  </td>
                </tr>

              ) : (

                signatures.map(
                  (signature, index) => (

                    <tr
                      key={signature.id}
                      className="
                        border-t
                        border-gray-100
                        dark:border-slate-700
                      "
                    >

                      {/* SNO */}

                      <td className="px-6 py-4">
                        {(page - 1) *
                          limit +
                          index +
                          1}
                      </td>

                      {/* NAME */}

                      {visibleColumns.name && (
                        <td className="
                          px-6
                          py-4
                          font-medium
                          text-gray-800
                          dark:text-slate-100
                        ">
                          {signature.name || "-"}
                        </td>
                      )}

                      {/* TITLE */}

                      {visibleColumns.title && (
                        <td className="px-6 py-4">
                          {signature.title || "-"}
                        </td>
                      )}

                      {/* IMAGE */}

                      {visibleColumns.image && (
                        <td className="px-6 py-4">

                          {signature.image ? (

                            <div className="
                              flex
                              h-16
                              w-28
                              items-center
                              justify-center
                              overflow-hidden
                              rounded-lg
                              border
                              border-gray-200
                              bg-gray-50
                              dark:border-slate-600
                              dark:bg-slate-800
                            ">

                              <img
                                src={signature.image}
                                alt={
                                  signature.name ||
                                  "Signature"
                                }
                                className="
                                  max-h-full
                                  max-w-full
                                  object-contain
                                "
                              />

                            </div>

                          ) : (

                            <span className="text-gray-400">
                              -
                            </span>

                          )}

                        </td>
                      )}

                      {/* CREATED DATE */}

                      {visibleColumns.createdAt && (
                        <td className="px-6 py-4">
                          {formatDate(
                            signature.createdAt
                          )}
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
                              setSelectedSignature(
                                signature
                              );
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

                          <button
                            type="button"
                            onClick={() =>
                              handleDelete(
                                signature.id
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
                          </button>

                        </div>

                      </td>

                    </tr>

                  )
                )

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

      <SignatureModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedSignature}
        onSuccess={() => {
          fetchSignatures();
        }}
      />

    </div>
  );
}