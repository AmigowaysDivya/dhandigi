import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";
import { Edit3, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../../api/Urls";
import { getNavigationOptions } from "../../../api/fetchNavigation";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";

import PopupModal from "./PopupManagementModal";


export default function Popup() {
  const navigate = useNavigate();

  // =====================================================
  // TABLE DATA
  // =====================================================

  const [popups, setPopups] = useState([]);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(false);
  const [navigationOptions, setNavigationOptions] = useState([]);

  const [search, setSearch] = useState("");


  // =====================================================
  // MODAL
  // =====================================================

  const [showModal, setShowModal] = useState(false);

  const [isEdit, setIsEdit] = useState(false);

  const [selectedPopup, setSelectedPopup] =
    useState(null);


  // =====================================================
  // VISIBLE COLUMNS
  // =====================================================

  const [visibleColumns, setVisibleColumns] = useState({
    title: true,
    description: true,
    image: true,
    navigation: true,
    buttonValue: true,
    background: true,
    textColor: true,
    buttonBg: true,
    buttonText: true,
    status: true,
    createdAt: true,
  });


  // =====================================================
  // TABLE COLUMNS
  // =====================================================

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
      key: "image",
      label: "Image",
    },
    {
      key: "navigation",
      label: "Navigation",
    },
    {
      key: "buttonValue",
      label: "Button Value",
    },
    {
      key: "background",
      label: "Background",
    },
    {
      key: "textColor",
      label: "Text Color",
    },
    {
      key: "buttonBg",
      label: "Button BG",
    },
    {
      key: "buttonText",
      label: "Button Text",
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


  // =====================================================
  // FETCH NAVIGATION OPTIONS
  // =====================================================

  useEffect(() => {
    const loadNavigationOptions = async () => {
      try {
        const options = await getNavigationOptions();
        setNavigationOptions(options);
      } catch (error) {
        console.error("Failed to load navigation options:", error);
      }
    };

    loadNavigationOptions();
  }, []);

  // =====================================================
  // FETCH POPUPS
  // =====================================================

  const fetchPopups = async () => {
    const token =
      localStorage.getItem("token");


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
        GetbaseUrl_Url("popup/list"),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",

            Authorization:
              `Bearer ${token}`,
          },

          body: JSON.stringify({
            page,
            limit,
            search,
          }),
        }
      );


      const result =
        await response.json();


      if (!response.ok) {
        throw new Error(
          result.message ||
          "Failed to fetch popups."
        );
      }


      if (result.success) {
        setPopups(result.data || []);

        setTotalPages(
          result.pagination?.totalPages || 1
        );

        setTotalCount(
          result.pagination?.total ||
          result.pagination?.totalCount ||
          0
        );
      } else {
        toast.error(
          result.message ||
          "Failed to fetch popups."
        );
      }

    } catch (error) {
      console.error(
        "Popup list error:",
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


  // =====================================================
  // DELETE
  // =====================================================

  const handleDelete = async (id) => {
    const token =
      localStorage.getItem("token");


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
        title: "Delete Popup?",
        text: "This popup will be moved to deleted status.",
        confirmText: "Delete",
      });


    if (!confirmed) {
      return;
    }


    try {
      const response = await fetch(
        GetbaseUrl_Url("popup/delete"),
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json",

            Authorization:
              `Bearer ${token}`,
          },

          body: JSON.stringify({
            id,
          }),
        }
      );


      const result =
        await response.json();


      if (result.success) {
        toast.success(
          result.message ||
          "Popup deleted successfully."
        );


        // If deleting the last item
        // from current page
        if (
          popups.length === 1 &&
          page > 1
        ) {
          setPage(
            (prev) => prev - 1
          );
        } else {
          fetchPopups();
        }

      } else {
        toast.error(
          result.message ||
          "Failed to delete popup."
        );
      }

    } catch (error) {
      console.error(
        "Popup delete error:",
        error
      );

      toast.error(
        error.message ||
        "Something went wrong."
      );
    }
  };


  // =====================================================
  // CLOSE MODAL
  // =====================================================

  const handleClose = () => {
    setShowModal(false);

    setIsEdit(false);

    setSelectedPopup(null);
  };


  // =====================================================
  // LOAD TABLE
  // =====================================================

  useEffect(() => {
    fetchPopups();
  }, [page, limit, search]);


  // =====================================================
  // DESCRIPTION
  // =====================================================

  const truncateDescription = (
    description
  ) => {
    if (!description) {
      return "-";
    }


    if (description.length <= 60) {
      return description;
    }


    return `${description.substring(0, 60)}...`;
  };


  // =====================================================
  // DATE
  // =====================================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };


  // =====================================================
  // COLOR PREVIEW
  // =====================================================

  const ColorPreview = ({ value }) => {
    if (!value) {
      return "-";
    }


    return (
      <div className="flex items-center gap-2">

        <span
          className="h-6 w-6 rounded border"
          style={{
            backgroundColor: value,
          }}
        />

        <span className="text-sm">
          {value}
        </span>

      </div>
    );
  };


  // =====================================================
  // RETURN
  // =====================================================

  return (
    <>

      {/* =================================================
          HEADER
      ================================================= */}

      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">

        <h2 className="text-3xl font-bold text-green-800">
          Popup Management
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
          "
          onClick={() => {
            setIsEdit(false);
            setSelectedPopup(null);
            setShowModal(true);
          }}
        >
          <Plus size={18} />

          Add Popup
        </button>

      </div>


      {/* =================================================
          TOOLBAR
      ================================================= */}

      <TableToolbar
        search={search}

        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}

        searchPlaceholder="Search Popup Title..."

        filters={[]}

        onFilterChange={() => { }}

        dateRange={{
          from: null,
          to: null,
        }}

        setDateRange={() => { }}

        columns={columns}

        visibleColumns={visibleColumns}

        setVisibleColumns={
          setVisibleColumns
        }

        onClear={() => {
          setSearch("");
          setPage(1);
        }}
      />


      {/* =================================================
          TABLE
      ================================================= */}

      <div className="mt-5 overflow-hidden rounded-xl border bg-white shadow-sm">

        <div className="overflow-x-auto">

          <table className="w-full">

            {/* =================================================
                HEADER
            ================================================= */}

            <thead className="bg-gray-50">

              <tr>

                <th className="px-6 py-4 text-left">
                  SNo
                </th>


                {visibleColumns.title && (
                  <th className="px-6 py-4 text-left">
                    Title
                  </th>
                )}


                {visibleColumns.description && (
                  <th className="px-6 py-4 text-left">
                    Description
                  </th>
                )}


                {visibleColumns.image && (
                  <th className="px-6 py-4 text-left">
                    Image
                  </th>
                )}


                {visibleColumns.navigation && (
                  <th className="px-6 py-4 text-left">
                    Navigation
                  </th>
                )}

                {visibleColumns.buttonValue && (
                  <th className="px-6 py-4 text-left">
                    Button Value
                  </th>
                )}


                {visibleColumns.background && (
                  <th className="px-6 py-4 text-left">
                    Background
                  </th>
                )}


                {visibleColumns.textColor && (
                  <th className="px-6 py-4 text-left">
                    Text Color
                  </th>
                )}


                {visibleColumns.buttonBg && (
                  <th className="px-6 py-4 text-left">
                    Button BG
                  </th>
                )}


                {visibleColumns.buttonText && (
                  <th className="px-6 py-4 text-left">
                    Button Text
                  </th>
                )}


                {visibleColumns.status && (
                  <th className="px-6 py-4 text-left">
                    Status
                  </th>
                )}


                {visibleColumns.createdAt && (
                  <th className="px-6 py-4 text-left">
                    Created Date
                  </th>
                )}


                <th className="px-6 py-4 text-left">
                  Action
                </th>

              </tr>

            </thead>


            {/* =================================================
                BODY
            ================================================= */}

            <tbody>

              {loading ? (

                <tr>

                  <td
                    colSpan={12}
                    className="py-10 text-center"
                  >
                    Loading...
                  </td>

                </tr>

              ) : popups.length === 0 ? (

                <tr>

                  <td
                    colSpan={12}
                    className="
                      py-10
                      text-center
                      text-gray-500
                    "
                  >
                    No Popup Found
                  </td>

                </tr>

              ) : (

                popups.map(
                  (popup, index) => (

                    <tr
                      key={popup.id}
                      className="border-t"
                    >

                      {/* SNo */}

                      <td className="px-6 py-4">

                        {(page - 1) *
                          limit +
                          index +
                          1}

                      </td>


                      {/* TITLE */}

                      {visibleColumns.title && (
                        <td className="px-6 py-4 font-medium text-gray-800">

                          {popup.title || "-"}

                        </td>
                      )}


                      {/* DESCRIPTION */}

                      {visibleColumns.description && (
                        <td className="px-6 py-4">

                          <div
                            className="max-w-xs overflow-hidden"
                            title={
                              popup.description ||
                              ""
                            }
                          >
                            {truncateDescription(
                              popup.description
                            )}
                          </div>

                        </td>
                      )}


                      {/* IMAGE */}

                      {visibleColumns.image && (
                        <td className="px-6 py-4">

                          {popup.image ? (

                            <img
                              src={popup.image}
                              alt={
                                popup.title ||
                                "Popup"
                              }
                              className="
                                h-16
                                w-24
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


                      {/* NAVIGATION */}

                      {visibleColumns.navigation && (
                        <td className="px-6 py-4">

                          {navigationOptions.find((opt) => opt.value === popup.navigation)?.label || popup.navigation || "-"}

                        </td>
                      )}


                      {visibleColumns.buttonValue && (
                        <td className="px-6 py-4">

                          {popup.buttonValue || "-"}

                        </td>
                      )}


                      {/* BACKGROUND */}

                      {visibleColumns.background && (
                        <td className="px-6 py-4">

                          <ColorPreview
                            value={
                              popup.background
                            }
                          />

                        </td>
                      )}


                      {/* TEXT COLOR */}

                      {visibleColumns.textColor && (
                        <td className="px-6 py-4">

                          <ColorPreview
                            value={
                              popup.textColor
                            }
                          />

                        </td>
                      )}


                      {/* BUTTON BG */}

                      {visibleColumns.buttonBg && (
                        <td className="px-6 py-4">

                          <ColorPreview
                            value={
                              popup.buttonBg
                            }
                          />

                        </td>
                      )}


                      {/* BUTTON TEXT */}

                      {visibleColumns.buttonText && (
                        <td className="px-6 py-4">

                          <ColorPreview
                            value={
                              popup.buttonText
                            }
                          />

                        </td>
                      )}


                      {/* STATUS */}

                      {visibleColumns.status && (
                        <td className="px-6 py-4">

                          {String(
                            popup.status
                          ) === "1" ? (

                            <span
                              className="
                                rounded-full
                                bg-green-100
                                px-3
                                py-1
                                text-xs
                                font-medium
                                text-green-700
                              "
                            >
                              Active
                            </span>

                          ) : (

                            <span
                              className="
                                rounded-full
                                bg-gray-100
                                px-3
                                py-1
                                text-xs
                                font-medium
                                text-gray-600
                              "
                            >
                              Inactive
                            </span>

                          )}

                        </td>
                      )}


                      {/* CREATED DATE */}

                      {visibleColumns.createdAt && (
                        <td className="px-6 py-4">

                          {formatDate(
                            popup.createdAt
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

                              setSelectedPopup(
                                popup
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
                                popup.id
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


        {/* =================================================
            PAGINATION
        ================================================= */}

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


      {/* =================================================
          POPUP MODAL
      ================================================= */}

      <PopupModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedPopup}
        navigationOptions={navigationOptions}

        onSuccess={() => {
          fetchPopups();
        }}
      />

    </>
  );
}