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

import CouponVoucherModal from "./CouponVoucherModal";

export default function CouponVoucher() {
  const navigate = useNavigate();

  // ========================================
  // TABLE DATA
  // ========================================

  const [couponVouchers, setCouponVouchers] = useState([]);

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
  // VISIBLE COLUMNS
  // ========================================

  const [visibleColumns, setVisibleColumns] = useState({
    title: true,
    price: true,
    description: true,
    image: true,
    status: true,
    createdAt: true,
  });

  // ========================================
  // MODAL
  // ========================================

  const [showModal, setShowModal] =
    useState(false);

  const [isEdit, setIsEdit] =
    useState(false);

  const [selectedCouponVoucher, setSelectedCouponVoucher] =
    useState(null);

  // ========================================
  // COLUMNS
  // ========================================

  const columns = [
    {
      key: "title",
      label: "Title",
    },
    {
      key: "price",
      label: "Price",
    },
    {
      key: "description",
      label: "Description",
    },
    {
      key: "image",
      label: "Image",
    },
    {
      key: "status",
      label: "Status",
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
  // FETCH COUPON VOUCHERS
  // ========================================

  const fetchCouponVouchers = async () => {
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
        GetbaseUrl_Url(
          "coupon-voucher/list"
        ),
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json",

            Authorization:
              `Bearer ${token}`,
          },

          body: JSON.stringify({
            page,
            limit,
            search,

            fromDate:
              dateRange.from?.toISOString() ||
              null,

            toDate:
              dateRange.to?.toISOString() ||
              null,

            sortField,
            sortOrder,
          }),
        }
      );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to fetch coupon vouchers."
        );
      }

      if (result.success) {
        setCouponVouchers(
          result.data || []
        );

        setTotalPages(
          result.pagination?.totalPages ||
            1
        );

        setTotalCount(
          result.pagination?.totalCount ||
            0
        );
      } else {
        toast.error(
          result.message ||
            "Failed to fetch coupon vouchers."
        );
      }
    } catch (error) {
      console.error(error);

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

    const confirmed =
      await confirmToggle({
        title: "Delete Coupon Voucher?",
        text: "This action cannot be undone.",
        confirmText: "Delete",
      });

    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(
        GetbaseUrl_Url(
          `coupon-voucher/delete/${id}`
        ),
        {
          method: "POST",

          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        }
      );

      const result =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            "Failed to delete coupon voucher."
        );
      }

      if (result.success) {
        toast.success(
          result.message ||
            "Coupon voucher deleted successfully."
        );

        if (
          couponVouchers.length === 1 &&
          page > 1
        ) {
          setPage((prev) => prev - 1);
        } else {
          fetchCouponVouchers();
        }
      } else {
        toast.error(
          result.message ||
            "Failed to delete coupon voucher."
        );
      }
    } catch (error) {
      console.error(error);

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

    setSelectedCouponVoucher(null);
  };

  // ========================================
  // LOAD TABLE
  // ========================================

  useEffect(() => {
    fetchCouponVouchers();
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
  // DESCRIPTION
  // ========================================

  const truncateDescription = (
    description
  ) => {
    if (!description) {
      return "-";
    }

    // Remove HTML tags from CKEditor
    const plainText =
      description.replace(
        /<[^>]*>/g,
        ""
      );

    if (plainText.length <= 60) {
      return plainText;
    }

    return `${plainText.substring(
      0,
      60
    )}...`;
  };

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
          Coupon Voucher
        </h2>

        <div className="relative flex gap-2">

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
            "
            onClick={() => {
              setIsEdit(false);

              setSelectedCouponVoucher(
                null
              );

              setShowModal(true);
            }}
          >
            <Plus size={18} />

            Add Coupon Voucher
          </button>

        </div>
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
        searchPlaceholder="Search Coupon Voucher..."
        filters={[]}
        onFilterChange={() => {}}
        dateRange={dateRange}
        setDateRange={(value) => {
          setDateRange(value);
          setPage(1);
        }}
        columns={columns}
        visibleColumns={
          visibleColumns
        }
        setVisibleColumns={
          setVisibleColumns
        }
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

            <thead className="bg-gray-50">

              <tr>

                {/* SNo */}

                <th className="px-6 py-4 text-left">
                  SNo
                </th>

                {/* Title */}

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

                      {sortField ===
                      "title" ? (
                        sortOrder ===
                        "asc" ? (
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

                {/* Price */}

                {visibleColumns.price && (
                  <th
                    onClick={() =>
                      handleSort("price")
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

                      Price

                      {sortField ===
                      "price" ? (
                        sortOrder ===
                        "asc" ? (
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

                {/* Description */}

                {visibleColumns.description && (
                  <th className="px-6 py-4 text-left">
                    Description
                  </th>
                )}

                {/* Image */}

                {visibleColumns.image && (
                  <th className="px-6 py-4 text-left">
                    Image
                  </th>
                )}

                {/* Status */}

                {visibleColumns.status && (
                  <th
                    onClick={() =>
                      handleSort("status")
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

                      Status

                      {sortField ===
                      "status" ? (
                        sortOrder ===
                        "asc" ? (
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

                {/* Created Date */}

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

                      {sortField ===
                      "createdAt" ? (
                        sortOrder ===
                        "asc" ? (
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

                {/* Action */}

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
                    colSpan={7}
                    className="py-10 text-center"
                  >
                    Loading...
                  </td>
                </tr>

              ) : couponVouchers.length ===
                0 ? (

                <tr>
                  <td
                    colSpan={7}
                    className="
                      py-10
                      text-center
                      text-gray-500
                    "
                  >
                    No Coupon Voucher Found
                  </td>
                </tr>

              ) : (

                couponVouchers.map(
                  (
                    couponVoucher,
                    index
                  ) => (

                    <tr
                      key={
                        couponVoucher.id
                      }
                      className="border-t"
                    >

                      {/* SNo */}

                      <td className="px-6 py-4">
                        {(page - 1) *
                          limit +
                          index +
                          1}
                      </td>

                      {/* Title */}

                      {visibleColumns.title && (
                        <td className="px-6 py-4 font-medium text-gray-800">
                          {
                            couponVoucher.title
                          }
                        </td>
                      )}

                      {/* Price */}

                      {visibleColumns.price && (
                        <td className="px-6 py-4 font-medium">
                          ₹
                          {Number(
                            couponVoucher.price ||
                              0
                          ).toFixed(2)}
                        </td>
                      )}

                      {/* Description */}

                      {visibleColumns.description && (
                        <td className="px-6 py-4">
                          <div
                            className="max-w-xs overflow-hidden"
                            title={
                              couponVoucher.description ||
                              ""
                            }
                          >
                            {truncateDescription(
                              couponVoucher.description
                            )}
                          </div>
                        </td>
                      )}

                      {/* Image */}

                      {visibleColumns.image && (
                        <td className="px-6 py-4">

                          {couponVoucher.image ? (

                            <img
                              src={
                                couponVoucher.image
                              }
                              alt={
                                couponVoucher.title
                              }
                              className="
                                h-12
                                w-12
                                rounded-lg
                                border
                                object-cover
                              "
                            />

                          ) : (

                            <span className="text-gray-400">
                              -
                            </span>

                          )}

                        </td>
                      )}

                      {/* Status */}

                      {visibleColumns.status && (
                        <td className="px-6 py-4">

                          {Number(
                            couponVoucher.status
                          ) === 0 ? (

                            <span
                              className="
                                rounded-full
                                bg-green-50
                                px-3
                                py-1
                                text-xs
                                font-medium
                                text-green-700
                              "
                            >
                              Publish
                            </span>

                          ) : (

                            <span
                              className="
                                rounded-full
                                bg-red-50
                                px-3
                                py-1
                                text-xs
                                font-medium
                                text-red-700
                              "
                            >
                              Unpublish
                            </span>

                          )}

                        </td>
                      )}

                      {/* Created Date */}

                      {visibleColumns.createdAt && (
                        <td className="px-6 py-4">
                          {formatDate(
                            couponVoucher.createdAt
                          )}
                        </td>
                      )}

                      {/* Actions */}

                      <td className="px-6 py-4">

                        <div className="flex gap-2">

                          {/* Edit */}

                          <button
                            type="button"
                            onClick={() => {
                              setIsEdit(true);

                              setSelectedCouponVoucher(
                                couponVoucher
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

                          {/* Delete */}

                          <button
                            type="button"
                            onClick={() =>
                              handleDelete(
                                couponVoucher.id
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

      <CouponVoucherModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedCouponVoucher}
        onSuccess={() => {
          fetchCouponVouchers();
        }}
      />

    </>
  );
}