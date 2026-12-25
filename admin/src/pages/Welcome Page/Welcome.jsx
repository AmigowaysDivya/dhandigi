import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Edit3,
  Trash2,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../api/Urls";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

import WelcomeModal from "./WelcomeModal";

export default function Welcome() {
  const navigate = useNavigate();

  // ========================================
  // TABLE DATA
  // ========================================

  const [welcomeData, setWelcomeData] = useState([]);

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
  // COLUMNS
  // ========================================

  const [visibleColumns, setVisibleColumns] = useState({
    title: true,
    subTitle: true,
    image: true,
    sortOrder: true,
    createdAt: true,
    updatedAt: true,
  });

  const columns = [
    {
      key: "title",
      label: "Title",
    },
    {
      key: "subTitle",
      label: "Sub Title",
    },
    {
      key: "image",
      label: "Image",
    },
    {
      key: "sortOrder",
      label: "Sort Order",
    },
    {
      key: "createdAt",
      label: "Created Date",
    },
    {
      key: "updatedAt",
      label: "Updated Date",
    },
  ];

  // ========================================
  // MODAL
  // ========================================

  const [showModal, setShowModal] = useState(false);

  const [isEdit, setIsEdit] = useState(false);

  const [selectedWelcome, setSelectedWelcome] =
    useState(null);

  // ========================================
  // IMAGE GALLERY
  // ========================================

  const [showImageGallery, setShowImageGallery] =
    useState(false);

  const [selectedImage, setSelectedImage] =
    useState(null);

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
  // FETCH WELCOME DATA
  // ========================================

  const fetchWelcomeData = async () => {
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
        GetbaseUrl_Url("app-welcome-list"),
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
          "Failed to fetch welcome screens."
        );
      }

      if (result.success) {
        setWelcomeData(result.data || []);

        setTotalPages(
          result.pagination?.totalPages || 1
        );

        setTotalCount(
          result.pagination?.totalCount || 0
        );
      } else {
        toast.error(
          result.message ||
          "Failed to fetch welcome screens."
        );
      }
    } catch (error) {
      console.error(
        "Fetch welcome screen error:",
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
      title: "Delete Welcome Screen?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(
        GetbaseUrl_Url("app-welcome-delete"),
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
          "Failed to delete welcome screen."
        );
      }

      if (result.success) {
        toast.success(
          result.message ||
          "Welcome screen deleted successfully."
        );

        if (
          welcomeData.length === 1 &&
          page > 1
        ) {
          setPage((prev) => prev - 1);
        } else {
          fetchWelcomeData();
        }
      } else {
        toast.error(
          result.message ||
          "Failed to delete welcome screen."
        );
      }
    } catch (error) {
      console.error(
        "Delete welcome screen error:",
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
    setSelectedWelcome(null);
  };

  // ========================================
  // LOAD TABLE
  // ========================================

  useEffect(() => {
    fetchWelcomeData();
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
  // TRUNCATE TEXT
  // ========================================

  const truncateText = (text, length = 60) => {
    if (!text) {
      return "-";
    }

    if (text.length <= length) {
      return text;
    }

    return `${text.substring(0, length)}...`;
  };

  // ========================================
  // IMAGE GALLERY
  // ========================================

  const handleImageGallery = (image) => {
    if (!image) {
      return;
    }

    setSelectedImage(image);
    setShowImageGallery(true);
  };

  const closeImageGallery = () => {
    setShowImageGallery(false);
    setSelectedImage(null);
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
          Welcome Screen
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
              setSelectedWelcome(null);
              setShowModal(true);
            }}
          >
            <Plus size={18} />

            Add Welcome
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

        searchPlaceholder="Search Welcome Screen..."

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

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">

        <div className="overflow-x-auto">

          <table className="w-full text-gray-900 dark:text-gray-100">

            {/* =================================
                HEADER
            ================================== */}

            <thead className="bg-gray-50 dark:bg-gray-800">

              <tr>

                <th className="px-6 py-4 text-left text-gray-700 dark:text-gray-200">
                  SNo
                </th>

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

                {/* SUB TITLE */}

                {visibleColumns.subTitle && (
                  <th className="px-6 py-4 text-left">
                    Sub Title
                  </th>
                )}

                {/* IMAGE */}

                {visibleColumns.image && (
                  <th className="px-6 py-4 text-left">
                    Image
                  </th>
                )}

                {/* SORT ORDER */}

                {visibleColumns.sortOrder && (
                  <th
                    onClick={() =>
                      handleSort("sortOrder")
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

                      Sort Order

                      {sortField === "sortOrder" ? (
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

                {/* CREATED */}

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

                {/* UPDATED */}

                {visibleColumns.updatedAt && (
                  <th className="px-6 py-4 text-left">
                    Updated Date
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
                    colSpan={8}
                    className="py-10 text-center"
                  >
                    Loading...
                  </td>
                </tr>
              ) : welcomeData.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="
                      py-10
                      text-center
                      text-gray-500
                    "
                  >
                    No Welcome Screen Found
                  </td>
                </tr>
              ) : (
                welcomeData.map(
                  (welcome, index) => (
                    <tr
                      key={welcome.id}
                      className="border-t"
                    >

                      {/* SNO */}

                      <td className="px-6 py-4">
                        {(page - 1) *
                          limit +
                          index +
                          1}
                      </td>

                      {/* TITLE */}

                      {visibleColumns.title && (
                        <td className="
                          px-6
                          py-4
                        ">
                          {welcome.title || "-"}
                        </td>
                      )}

                      {/* SUB TITLE */}

                      {visibleColumns.subTitle && (
                        <td className="px-6 py-4">

                          <div
                            className="max-w-xs overflow-hidden"
                            title={
                              welcome.subTitle ||
                              ""
                            }
                          >
                            {truncateText(
                              welcome.subTitle
                            )}
                          </div>

                        </td>
                      )}

                      {/* IMAGE */}

                      {visibleColumns.image && (
                        <td className="px-6 py-4">

                          {welcome.image ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleImageGallery(
                                  welcome.image
                                )
                              }
                              className="
                                rounded-lg
                                border
                                p-1
                                transition
                                hover:shadow-md
                              "
                            >
                              <img
                                src={
                                  welcome.image
                                }
                                alt={
                                  welcome.title ||
                                  "Welcome"
                                }
                                className="
                                  h-14
                                  w-20
                                  rounded-md
                                  object-cover
                                "
                              />
                            </button>
                          ) : (
                            <span className="text-gray-400">
                              -
                            </span>
                          )}

                        </td>
                      )}

                      {/* SORT ORDER */}

                      {visibleColumns.sortOrder && (
                        <td className="px-6 py-4">
                          {welcome.sortOrder ??
                            "-"}
                        </td>
                      )}

                      {/* CREATED */}

                      {visibleColumns.createdAt && (
                        <td className="px-6 py-4">
                          {formatDate(
                            welcome.createdAt
                          )}
                        </td>
                      )}

                      {/* UPDATED */}

                      {visibleColumns.updatedAt && (
                        <td className="px-6 py-4">
                          {formatDate(
                            welcome.updatedAt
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
                              setSelectedWelcome(
                                welcome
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
                                welcome.id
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

      <WelcomeModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedWelcome}
        onSuccess={() => {
          fetchWelcomeData();
        }}
      />

      {/* ======================================
          IMAGE VIEWER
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

            {/* HEADER */}

            <div className="
              mb-4
              flex
              items-center
              justify-between
            ">

              <h3 className="
                text-lg
                font-semibold
                text-gray-800
              ">
                Welcome Screen Image
              </h3>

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

            {/* IMAGE */}

            <div className="
              flex
              min-h-[400px]
              items-center
              justify-center
              overflow-hidden
              rounded-xl
              bg-gray-100
            ">

              <img
                src={selectedImage}
                alt="Welcome screen"
                className="
                  max-h-[70vh]
                  max-w-full
                  rounded-lg
                  object-contain
                "
              />

            </div>

          </div>

        </div>
      )}

    </>
  );
}