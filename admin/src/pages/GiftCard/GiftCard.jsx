import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Edit3,
  Trash2,
  Plus,
  X,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import GiftCardModal from "./GiftCardModal";
import { usePermissions } from "../../utils/usePermissions";
export default function GiftCard() {
  const navigate = useNavigate();

  const { canAdd, canEdit, canDelete, isAdmin } = usePermissions(
    "Admin Management - Gift Card"
  );
  const allowAdd = isAdmin || canAdd;
  const allowEdit = isAdmin || canEdit;
  const allowDelete = isAdmin || canDelete;
  const showActions = allowEdit || allowDelete;

  // ========================================
  // TABLE DATA
  // ========================================

  const [giftCards, setGiftCards] = useState([]);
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
    title: true,
    description: true,
    images: true,
    amounts: true,
    defaultAmount: true,
    expiryDays: true,
    createdAt: true,
  });
  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedGiftCard, setSelectedGiftCard] =
    useState(null);

  const [showImageGallery, setShowImageGallery] =
    useState(false);

  const [selectedImages, setSelectedImages] =
    useState([]);

  const [selectedImageIndex, setSelectedImageIndex] =
    useState(0);


  const columns = [
    {
      key: "title",
      label: "Title",
    },
    {
      key: "description",
      label: "Description",
    },
    {
      key: "images",
      label: "Images",
    },
    {
      key: "amounts",
      label: "Amounts",
    },
    {
      key: "defaultAmount",
      label: "Default Amount",
    },
    {
      key: "expiryDays",
      label: "Expiry Days",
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
  // FETCH GIFT CARDS
  // ========================================

  const fetchGiftCards = async () => {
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
        GetbaseUrl_Url("gift-card/list"),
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
          "Failed to fetch gift cards."
        );
      }

      if (result.success) {
        setGiftCards(result.data || []);

        setTotalPages(
          result.pagination?.totalPages || 1
        );

        setTotalCount(
          result.pagination?.totalCount || 0
        );
      } else {
        toast.error(
          result.message ||
          "Failed to fetch gift cards."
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
     if (!allowDelete) {
    toast.error("You don't have permission to delete gift cards");
    return;
  }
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
      title: "Delete Gift Card?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(
        GetbaseUrl_Url(`gift-card/delete/${id}`),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (result.success) {
        toast.success(
          result.message ||
          "Gift card deleted successfully."
        );

        // If deleting the last item on a page
        if (giftCards.length === 1 && page > 1) {
          setPage((prev) => prev - 1);
        } else {
          fetchGiftCards();
        }
      } else {
        toast.error(
          result.message ||
          "Failed to delete gift card."
        );
      }
    } catch (error) {
      console.error(error);

      toast.error(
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
    setSelectedGiftCard(null);
  };

  // ========================================
  // LOAD TABLE
  // ========================================

  useEffect(() => {
    fetchGiftCards();
  }, [page, limit, search, dateRange, sortField, sortOrder]);

  // ========================================
  // FORMAT DATE
  // ========================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ========================================
  // DESCRIPTION
  // ========================================

  const truncateDescription = (description) => {
    if (!description) {
      return "-";
    }

    if (description.length <= 60) {
      return description;
    }

    return `${description.substring(0, 60)}...`;
  };

  // ========================================
  // IMAGE GALLERY
  // ========================================

  const handleImageGallery = (images) => {
    if (!Array.isArray(images) || images.length === 0) {
      return;
    }

    setSelectedImages(images);
    setSelectedImageIndex(0);
    setShowImageGallery(true);
  };

  const closeImageGallery = () => {
    setShowImageGallery(false);
    setSelectedImages([]);
    setSelectedImageIndex(0);
  };

  const showPreviousImage = () => {
    setSelectedImageIndex((prev) =>
      prev === 0
        ? selectedImages.length - 1
        : prev - 1
    );
  };

  const showNextImage = () => {
    setSelectedImageIndex((prev) =>
      prev === selectedImages.length - 1
        ? 0
        : prev + 1
    );
  };

  // ========================================
  // RETURN
  // ========================================

  return (
    <div className=" text-gray-900 dark:text-gray-100">
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
          Gift Card
        </h2>
        <div className="relative flex gap-2">
          {allowAdd && (
  <button
    type="button"
    className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
    onClick={() => {
      setIsEdit(false);
      setSelectedGiftCard(null);
      setShowModal(true);
    }}
  >
    <Plus size={18} />
    Add Gift Card
  </button>
)}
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
        searchPlaceholder="Search Gift Card Title..."
        filters={[]}
        onFilterChange={() => { }}
        dateRange={dateRange}
        setDateRange={(value) => {
          setDateRange(value);
          setPage(1);
        }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("")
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

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-slate-800 dark:text-slate-200">
              <tr>
                <th className="px-6 py-4 text-left">
                  SNo
                </th>

                {/* Title */}

                {visibleColumns.title && (
                  <th
                    onClick={() =>
                      handleSort("title")
                    }
                    className="cursor-pointer select-none px-6 py-4 text-left"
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

                {/* Description */}

                {visibleColumns.description && (
                  <th className="px-6 py-4 text-left">
                    Description
                  </th>
                )}

                {/* Images */}

                {visibleColumns.images && (
                  <th className="px-6 py-4 text-left">
                    Images
                  </th>
                )}

                {/* Amounts */}

                {visibleColumns.amounts && (
                  <th className="px-6 py-4 text-left">
                    Amounts
                  </th>
                )}

                {/* Default Amount */}

                {visibleColumns.defaultAmount && (
                  <th
                    onClick={() =>
                      handleSort("defaultAmount")
                    }
                    className=" cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Default Amount
                      {sortField ===
                        "defaultAmount" ? (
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

                {/* Expiry */}

                {visibleColumns.expiryDays && (
                  <th
                    onClick={() =>
                      handleSort("expiryDays")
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
                      Expiry Days
                      {sortField ===
                        "expiryDays" ? (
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

                {/* Action */}

               {showActions && (
  <th className="px-6 py-4 text-left">Action</th>
)}
              </tr>
            </thead>

            {/* =================================
                BODY
            ================================== */}

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center"
                  >
                    Loading...
                  </td>
                </tr>
              ) : giftCards.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-gray-500"
                  >
                    No Gift Card Found
                  </td>

                </tr>
              ) : (
                giftCards.map(
                  (giftCard, index) => (
                    <tr
                      key={giftCard.id}
                      className="border-t border-gray-100 dark:border-slate-700"
                    >
                      <td className="px-6 py-4">
                        {(page - 1) * limit + index + 1}
                      </td>

                      {/* Title */}
                      {visibleColumns.title && (
                        <td className="px-6 py-4 font-medium text-gray-800 dark:text-slate-100">
                          {giftCard.title}
                        </td>
                      )}

                      {/* Description */}
                      {visibleColumns.description && (
                        <td className="px-6 py-4">
                          <div
                            className="max-w-xs overflow-hidden"
                            title={
                              ""
                            }
                          >
                            {truncateDescription(giftCard.description)}
                          </div>
                        </td>
                      )}

                      {/* Images */}

                      {visibleColumns.images && (
                        <td className="px-6 py-4">
                          {Array.isArray(giftCard.images) &&
                            giftCard.images.length > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleImageGallery(
                                  giftCard.images
                                )
                              }
                              className="flex items-center"
                            >
                              {/* First 3 images */}

                              <div className="flex items-center">
                                {giftCard.images
                                  .slice(0, 3)
                                  .map((image, imageIndex) => (
                                    <img
                                      key={imageIndex}
                                      src={image}
                                      alt={`Gift card ${imageIndex + 1}`}
                                      className="
                  h-10
                  w-10
                  rounded-lg
                  border-2
                  border-white
                  object-cover
                  shadow-sm
                  -ml-2
                  first:ml-0
                "
                                    />
                                  ))}
                              </div>

                              {/* More count */}

                              {giftCard.images.length > 3 && (
                                <span
                                  className="ml-2 text-xs font-semibold text-gray-600"
                                >
                                  +{giftCard.images.length - 3}
                                </span>
                              )}
                            </button>
                          ) : (
                            <span className="text-gray-400">
                              -
                            </span>
                          )}
                        </td>
                      )}

                      {/* Amounts */}

                      {visibleColumns.amounts && (
                        <td className="px-6 py-4">
                          <div className="flex max-w-xs flex-wrap gap-1.5">
                            {Array.isArray(
                              giftCard.amounts
                            ) &&
                              giftCard.amounts.length >
                              0 ? (
                              giftCard.amounts.map(
                                (amount) => (
                                  <span
                                    key={amount}
                                    className="
                                      rounded-full
                                      bg-green-50
                                      px-2.5
                                      py-1
                                      text-xs
                                      font-medium
                                      text-green-700
                                    "
                                  >
                                    ₹{amount}
                                  </span>
                                )
                              )
                            ) : (
                              <span className="text-gray-400">
                                -
                              </span>
                            )}
                          </div>
                        </td>
                      )}

                      {/* Default Amount */}

                      {visibleColumns.defaultAmount && (
                        <td className="px-6 py-4 font-medium">
                          ₹{giftCard.defaultAmount}
                        </td>
                      )}

                      {/* Expiry Days */}

                      {visibleColumns.expiryDays && (
                        <td className="px-6 py-4">
                          {giftCard.expiryDays ===
                            0
                            ? "No Expiry"
                            : `${giftCard.expiryDays} Days`}
                        </td>
                      )}

                      {/* Created Date */}

                      {visibleColumns.createdAt && (
                        <td className="px-6 py-4">
                          {formatDate(
                            giftCard.createdAt
                          )}
                        </td>
                      )}

                      {/* Actions */}

                    {showActions && (
  <td className="px-6 py-4">
    <div className="flex gap-2">
      {allowEdit && (
        <button
          type="button"
          onClick={() => {
            setIsEdit(true);
            setSelectedGiftCard(giftCard);
            setShowModal(true);
          }}
          className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-100"
          title="Edit"
        >
          <Edit3 size={16} />
        </button>
      )}

      {allowDelete && (
        <button
          type="button"
          onClick={() => handleDelete(giftCard.id)}
          className="rounded-lg p-2 text-red-600 transition hover:bg-red-100"
          title="Delete"
        >
          <Trash2 size={16} />
        </button>
      )}
    </div>
  </td>
)}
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

      <GiftCardModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedGiftCard}
        onSuccess={() => {
          fetchGiftCards();
        }}
      />

      {/* ======================================
    IMAGE GALLERY
======================================= */}

      {showImageGallery && (
        <div
          className="
      fixed
      inset-0
      z-[60]
      flex
      items-center
      justify-center
      bg-black/80
      p-4
    "
          onClick={closeImageGallery}
        >
          <div
            className="
        relative
        flex
        max-h-[90vh]
        w-full
        max-w-5xl
        flex-col
        rounded-2xl
        bg-white
        p-4
        shadow-2xl
      "
            onClick={(e) =>
              e.stopPropagation()
            }
          >
            {/* Header */}

            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-800">
                  Gift Card Images
                </h3>

                <p className="text-xs text-gray-500">
                  {selectedImageIndex + 1} of{" "}
                  {selectedImages.length}
                </p>
              </div>

              <button
                type="button"
                onClick={closeImageGallery}
                className="
            rounded-full
            p-2
            text-gray-500
            transition
            hover:bg-gray-100
            hover:text-gray-800
          "
              >
                <X size={22} />
              </button>
            </div>

            {/* Main Image */}

            <div
              className="
          relative
          flex
          min-h-[400px]
          flex-1
          items-center
          justify-center
          overflow-hidden
          rounded-xl
          bg-gray-100
        "
            >
              <img
                src={
                  selectedImages[
                  selectedImageIndex
                  ]
                }
                alt={`Gift card ${selectedImageIndex + 1
                  }`}
                className="
            max-h-[60vh]
            max-w-full
            rounded-lg
            object-contain
          "
              />

              {/* Previous */}

              {selectedImages.length > 1 && (
                <button
                  type="button"
                  onClick={showPreviousImage}
                  className="
              absolute
              left-4
              top-1/2
              flex
              h-10
              w-10
              -translate-y-1/2
              items-center
              justify-center
              rounded-full
              bg-white/90
              text-gray-700
              shadow-md
              transition
              hover:bg-white
            "
                >
                  <ChevronLeft size={22} />
                </button>
              )}

              {/* Next */}

              {selectedImages.length > 1 && (
                <button
                  type="button"
                  onClick={showNextImage}
                  className="
              absolute
              right-4
              top-1/2
              flex
              h-10
              w-10
              -translate-y-1/2
              items-center
              justify-center
              rounded-full
              bg-white/90
              text-gray-700
              shadow-md
              transition
              hover:bg-white
            "
                >
                  <ChevronRight size={22} />
                </button>
              )}
            </div>

            {/* Thumbnails */}

            <div
              className="
          mt-4
          flex
          gap-2
          overflow-x-auto
          pb-1
        "
            >
              {selectedImages.map(
                (image, index) => (
                  <button
                    type="button"
                    key={index}
                    onClick={() =>
                      setSelectedImageIndex(
                        index
                      )
                    }
                    className={`
                shrink-0
                overflow-hidden
                rounded-lg
                border-2
                transition
                ${selectedImageIndex ===
                        index
                        ? "border-green-600"
                        : "border-transparent"
                      }
              `}
                  >
                    <img
                      src={image}
                      alt={`Thumbnail ${index + 1
                        }`}
                      className="
                  h-16
                  w-16
                  object-cover
                "
                    />
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}