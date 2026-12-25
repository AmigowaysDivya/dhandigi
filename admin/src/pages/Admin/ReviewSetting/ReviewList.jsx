import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  Star,
} from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url, baseUrl } from "../../../api/Urls";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";

import ReviewForm from "./ReviewForm";


// ======================================================
// HELPERS
// ======================================================

function formatDateTime(date) { return formatSystemDate(date, "—"); }

function getImageUrl(url) {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;  // ✅ returns as-is
  }
  return `${baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}


function renderStars(rating) {
  const value = Number(rating) || 0;

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={13}
          className={
            star <= value
              ? "fill-yellow-400 text-yellow-400"
              : "text-gray-300"
          }
        />
      ))}
    </div>
  );
}


// ======================================================
// COMPONENT
// ======================================================

export default function ReviewList() {
  const [reviews, setReviews] = useState([]);

  const [loading, setLoading] = useState(false);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [visibleColumns, setVisibleColumns] = useState({
    reviewer: true,
    rating: true,
    position: true,
    address: true,
    content: true,
    status: true,
    createdAt: true,
  });

  // ----------------------------------------------------
  // FORM STATE
  // ----------------------------------------------------

  const [showForm, setShowForm] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedReview, setSelectedReview] = useState(null);


  // ====================================================
  // FETCH REVIEWS
  // ====================================================

  const fetchReviews = useCallback(async () => {
    setLoading(true);

    try {
      const token = localStorage.getItem("token");

      const headers = {
        "Content-Type": "application/json",
      };

      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const response = await fetch(
        GetbaseUrl_Url("review-list"),
        {
          method: "POST",
          headers,
          body: JSON.stringify({}),
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json?.message || "Failed to fetch reviews"
        );
      }

      const data = Array.isArray(json.data)
        ? json.data
        : [];

      setReviews(data);
      setTotalCount(data.length);

      setTotalPages(
        Math.max(1, Math.ceil(data.length / limit))
      );
    } catch (error) {
      console.error("Review list error:", error);

      toast.error(
        error.message || "Could not load reviews."
      );

      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, [limit]);


  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);


  // ====================================================
  // RESET PAGE WHEN FILTER CHANGES
  // ====================================================

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, limit]);


  // ====================================================
  // FILTER
  // ====================================================

  const filteredReviews = reviews.filter((review) => {
    // Status filter
    if (statusFilter !== "") {
      const status =
        review.status === true ||
        review.status === "true" ||
        review.status === 1 ||
        review.status === "1";

      if (
        statusFilter === "published" &&
        !status
      ) {
        return false;
      }

      if (
        statusFilter === "unpublished" &&
        status
      ) {
        return false;
      }
    }

    // Search
    if (search.trim()) {
      const keyword = search
        .trim()
        .toLowerCase();

      const matches =
        review.review_title
          ?.toLowerCase()
          .includes(keyword) ||

        review.name
          ?.toLowerCase()
          .includes(keyword) ||

        review.reviewer_position
          ?.toLowerCase()
          .includes(keyword) ||

        review.reviewer_address
          ?.toLowerCase()
          .includes(keyword) ||

        review.review_content
          ?.toLowerCase()
          .includes(keyword);

      if (!matches) {
        return false;
      }
    }

    return true;
  });


  // ====================================================
  // PAGINATION
  // ====================================================

  const paginatedReviews = filteredReviews.slice(
    (page - 1) * limit,
    page * limit
  );

  const filteredTotalPages = Math.max(
    1,
    Math.ceil(filteredReviews.length / limit)
  );


  // ====================================================
  // ADD
  // ====================================================

  const openAdd = () => {
    setIsEdit(false);
    setSelectedReview(null);
    setShowForm(true);
  };


  // ====================================================
  // EDIT
  // ====================================================

  const openEdit = (review) => {
    setIsEdit(true);
    setSelectedReview(review);
    setShowForm(true);
  };


  // ====================================================
  // CLOSE FORM
  // ====================================================

  const handleCloseForm = () => {
    setShowForm(false);
    setIsEdit(false);
    setSelectedReview(null);
  };


  // ====================================================
  // DELETE
  // ====================================================

  const handleDelete = async (id) => {
    const confirmed = await confirmToggle({
      title: "Delete Review?",
      text: "This review will be permanently removed.",
      confirmText: "Delete",
    });

    if (!confirmed) return;

    try {
      const token = localStorage.getItem("token");

      const headers = {
        "Content-Type": "application/json",
      };

      if (token) {
        headers["Authorization"] =
          `Bearer ${token}`;
      }

      const response = await fetch(
        GetbaseUrl_Url("review-delete"),
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            id,
          }),
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json?.message ||
          "Failed to delete review"
        );
      }

      toast.success(
        "Review deleted successfully."
      );

      fetchReviews();
    } catch (error) {
      console.error(
        "Delete review error:",
        error
      );

      toast.error(
        error.message ||
        "Could not delete review."
      );
    }
  };


  // ====================================================
  // STATUS
  // ====================================================

  const handleStatusChange = async (
    id,
    currentStatus
  ) => {
    const newStatus = !currentStatus;

    try {
      const token =
        localStorage.getItem("token");

      const headers = {
        "Content-Type": "application/json",
      };

      if (token) {
        headers["Authorization"] =
          `Bearer ${token}`;
      }

      const response = await fetch(
        GetbaseUrl_Url("review-status"),
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            id,
            status: newStatus,
          }),
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json?.message ||
          "Failed to update review status"
        );
      }

      toast.success(
        newStatus
          ? "Review published successfully."
          : "Review unpublished successfully."
      );

      fetchReviews();
    } catch (error) {
      console.error(
        "Status update error:",
        error
      );

      toast.error(
        error.message ||
        "Could not update review status."
      );
    }
  };


  // ====================================================
  // FILTERS
  // ====================================================

  const filters = [
    {
      key: "status",
      value: statusFilter,
      placeholder: "Status",
      options: [
        {
          label: "Published",
          value: "published",
        },
        {
          label: "Unpublished",
          value: "unpublished",
        },
      ],
    },
  ];


  // ====================================================
  // COLUMNS
  // ====================================================

  const columns = [
    {
      key: "reviewer",
      label: "Reviewer",
    },
    {
      key: "rating",
      label: "Rating",
    },
    {
      key: "position",
      label: "Position",
    },
    {
      key: "address",
      label: "Address",
    },
    {
      key: "content",
      label: "Review",
    },
    {
      key: "status",
      label: "Status",
    },
    {
      key: "createdAt",
      label: "Created",
    },
  ];


  // ====================================================
  // FORM PAGE
  // ====================================================

  if (showForm) {
    return (
      <ReviewForm
        isEdit={isEdit}
        data={selectedReview}
        onClose={handleCloseForm}
        onSuccess={fetchReviews}
      />
    );
  }


  // ====================================================
  // UI
  // ====================================================

  return (
    <>

      {/* HEADER */}

      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">

        <h2 className="text-3xl font-bold text-green-800">
          Reviews
        </h2>

        <button
          type="button"
          onClick={openAdd}
          className="
            bg-green-800
            hover:bg-green-900
            text-white
            px-5
            py-2.5
            rounded-lg
            flex
            items-center
            gap-2
            text-sm
            font-medium
            transition
            shadow-sm
          "
        >
          <Plus size={16} />
          Add Review
        </button>

      </div>


      {/* TOOLBAR */}

      <TableToolbar
        search={search}
        setSearch={setSearch}
        filters={filters}
        onFilterChange={(key, value) => {
          if (key === "status") {
            setStatusFilter(value);
          }
        }}
        dateRange={dateRange}
        setDateRange={setDateRange}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");
          setStatusFilter("");
          setDateRange({
            from: null,
            to: null,
          });
        }}
      />


      {/* TABLE */}

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">

        <div className="overflow-x-auto">

          <table className="w-full text-sm">

            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">

              <tr>

                <th className="px-4 py-3 text-left">
                  SNo
                </th>

                {visibleColumns.reviewer && (
                  <th className="px-4 py-3 text-left">
                    Reviewer
                  </th>
                )}

                {visibleColumns.rating && (
                  <th className="px-4 py-3 text-left">
                    Rating
                  </th>
                )}

                {visibleColumns.position && (
                  <th className="px-4 py-3 text-left">
                    Position
                  </th>
                )}

                {visibleColumns.address && (
                  <th className="px-4 py-3 text-left">
                    Address
                  </th>
                )}

                {visibleColumns.content && (
                  <th className="px-4 py-3 text-left">
                    Review
                  </th>
                )}

                {visibleColumns.status && (
                  <th className="px-4 py-3 text-left">
                    Status
                  </th>
                )}

                {visibleColumns.createdAt && (
                  <th className="px-4 py-3 text-left">
                    Created
                  </th>
                )}

                <th className="px-4 py-3 text-center">
                  Action
                </th>

              </tr>

            </thead>


            <tbody>

              {loading ? (

                <tr>

                  <td
                    colSpan={9}
                    className="text-center py-10 text-gray-400"
                  >
                    Loading reviews...
                  </td>

                </tr>

              ) : paginatedReviews.length === 0 ? (

                <tr>

                  <td
                    colSpan={9}
                    className="text-center py-10 text-gray-400"
                  >
                    No reviews found.
                  </td>

                </tr>

              ) : (

                paginatedReviews.map(
                  (review, index) => {

                    const isPublished =
                      review.status === true ||
                      review.status === "true" ||
                      review.status === 1 ||
                      review.status === "1";

                    return (
                      <tr
                        key={review.id}
                        className="
                          border-t
                          border-gray-100
                          hover:bg-gray-50
                          transition
                        "
                      >

                        {/* SNO */}

                        <td className="px-4 py-3 text-gray-500">
                          {(page - 1) * limit +
                            index +
                            1}
                        </td>


                        {/* REVIEWER */}

                        {visibleColumns.reviewer && (
                          <td className="px-4 py-3">

                            <div className="flex items-center gap-3">

                              {review.user_image_url ? (

                                <img
                                  src={getImageUrl(
                                    review.user_image_url
                                  )}
                                  alt={review.name || "Reviewer"}
                                  className="
                                    h-10
                                    w-10
                                    rounded-full
                                    object-cover
                                    border
                                    border-gray-200
                                  "
                                />

                              ) : (

                                <div
                                  className="
                                    h-10
                                    w-10
                                    rounded-full
                                    bg-green-100
                                    text-green-800
                                    flex
                                    items-center
                                    justify-center
                                    font-semibold
                                  "
                                >
                                  {review.name
                                    ?.charAt(0)
                                    ?.toUpperCase() ||
                                    "R"}
                                </div>

                              )}

                              <div className="min-w-0">

                                <div className="font-semibold text-gray-800 truncate max-w-[180px]">
                                  {review.name || "—"}
                                </div>

                                <div className="text-xs text-gray-400 truncate max-w-[180px]">
                                  {review.review_title || "—"}
                                </div>

                              </div>

                            </div>

                          </td>
                        )}


                        {/* RATING */}

                        {visibleColumns.rating && (
                          <td className="px-4 py-3">
                            {renderStars(
                              review.rating
                            )}
                          </td>
                        )}


                        {/* POSITION */}

                        {visibleColumns.position && (
                          <td className="px-4 py-3 text-gray-600">
                            {review.reviewer_position ||
                              "—"}
                          </td>
                        )}


                        {/* ADDRESS */}

                        {visibleColumns.address && (
                          <td className="px-4 py-3 text-gray-500 text-xs">
                            <span
                              className="block max-w-[180px] truncate"
                              title={
                                review.reviewer_address ||
                                ""
                              }
                            >
                              {review.reviewer_address ||
                                "—"}
                            </span>
                          </td>
                        )}


                        {/* CONTENT */}

                        {visibleColumns.content && (
                          <td className="px-4 py-3">

                            <span
                              className="
                                block
                                max-w-[280px]
                                truncate
                                text-gray-600
                              "
                              title={
                                review.review_content ||
                                ""
                              }
                            >
                              {review.review_content ||
                                "—"}
                            </span>

                          </td>
                        )}


                        {/* STATUS */}

                        {visibleColumns.status && (
                          <td className="px-4 py-3">

                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(
                                  review.id,
                                  isPublished
                                )
                              }
                              className={`
                                px-2.5
                                py-1
                                rounded-full
                                text-xs
                                font-semibold
                                transition
                                ${
                                  isPublished
                                    ? "bg-green-100 text-green-800 hover:bg-green-200"
                                    : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                                }
                              `}
                            >
                              {isPublished
                                ? "Published"
                                : "Unpublished"}
                            </button>

                          </td>
                        )}


                        {/* CREATED */}

                        {visibleColumns.createdAt && (
                          <td className="px-4 py-3 text-xs text-gray-400 whitespace-nowrap">
                            {formatDateTime(
                              review.created_at
                            )}
                          </td>
                        )}


                        {/* ACTION */}

                        <td className="px-4 py-3">

                          <div className="flex items-center justify-center gap-1.5">

                            <button
                              type="button"
                              onClick={() =>
                                handleStatusChange(
                                  review.id,
                                  isPublished
                                )
                              }
                              title={
                                isPublished
                                  ? "Unpublish"
                                  : "Publish"
                              }
                              className="
                                p-1.5
                                rounded-lg
                                hover:bg-gray-100
                                text-gray-600
                                transition
                              "
                            >
                              {isPublished ? (
                                <EyeOff size={15} />
                              ) : (
                                <Eye size={15} />
                              )}
                            </button>


                            <button
                              type="button"
                              onClick={() =>
                                openEdit(review)
                              }
                              title="Edit"
                              className="
                                p-1.5
                                rounded-lg
                                hover:bg-blue-50
                                text-blue-600
                                transition
                              "
                            >
                              <Edit3 size={15} />
                            </button>


                            <button
                              type="button"
                              onClick={() =>
                                handleDelete(
                                  review.id
                                )
                              }
                              title="Delete"
                              className="
                                p-1.5
                                rounded-lg
                                hover:bg-red-50
                                text-red-500
                                transition
                              "
                            >
                              <Trash2 size={15} />
                            </button>

                          </div>

                        </td>

                      </tr>
                    );
                  }
                )

              )}

            </tbody>

          </table>

        </div>


        {/* PAGINATION */}

        <TablePagination
          page={page}
          totalPages={filteredTotalPages}
          totalCount={filteredReviews.length}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />

      </div>

    </>
  );
}