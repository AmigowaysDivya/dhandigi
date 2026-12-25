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
  Image as ImageIcon,
  Video as VideoIcon,
  Link as LinkIcon,
} from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";

import GalleryModal from "./GalleryModal";

export default function Gallery() {
  const navigate = useNavigate();

  // ========================================
  // TABLE DATA
  // ========================================

  const [gallery, setGallery] = useState([]);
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
    type: true,
    preview: true,
    fileName: true,
    mimeType: true,
    fileSize: true,
    sortOrder: true,
    createdAt: true,
  });

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedGallery, setSelectedGallery] = useState(null);

  const [showPreview, setShowPreview] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);

  // ========================================
  // COLUMNS
  // ========================================

  const columns = [
    {
      key: "type",
      label: "Type",
    },
    {
      key: "preview",
      label: "Preview",
    },
    {
      key: "fileName",
      label: "File Name",
    },
    {
      key: "mimeType",
      label: "Mime Type",
    },
    {
      key: "fileSize",
      label: "File Size",
    },
    {
      key: "sortOrder",
      label: "Sort Order",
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
  // SESSION CHECK
  // ========================================

  const checkSession = () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return false;
    }

    return true;
  };

  // ========================================
  // FETCH GALLERY
  // ========================================

  const fetchGallery = async () => {
    if (!checkSession()) return;

    const token = localStorage.getItem("token");

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("gallery-list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          page,
          limit,
          search,
          fromDate: dateRange.from?.toISOString() || null,
          toDate: dateRange.to?.toISOString() || null,
          sortField,
          sortOrder,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to fetch gallery.");
      }

      if (result.success) {
        setGallery(result.data || []);

        setTotalPages(result.pagination?.totalPages || 1);

        setTotalCount(
          result.pagination?.totalCount || result.pagination?.total || 0,
        );
      } else {
        toast.error(result.message || "Failed to fetch gallery.");
      }
    } catch (error) {
      console.error("Fetch gallery error:", error);
      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  console.log("Gallery: ", gallery);

  // ========================================
  // DELETE
  // ========================================

  const handleDelete = async (id) => {
    if (!checkSession()) return;

    const token = localStorage.getItem("token");

    const confirmed = await confirmToggle({
      title: "Delete Gallery Item?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) return;

    try {
      const response = await fetch(GetbaseUrl_Url("delete-gallery"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to delete gallery item.");
      }

      if (result.success) {
        toast.success(result.message || "Gallery item deleted successfully.");

        if (gallery.length === 1 && page > 1) {
          setPage((prev) => prev - 1);
        } else {
          fetchGallery();
        }
      } else {
        toast.error(result.message || "Failed to delete gallery item.");
      }
    } catch (error) {
      console.error("Delete gallery error:", error);

      toast.error(error.message || "Something went wrong.");
    }
  };

  // ========================================
  // OPEN EDIT MODAL
  // ========================================

  const handleEdit = async (item) => {
    if (!checkSession()) return;

    const token = localStorage.getItem("token");

    try {
      const response = await fetch(GetbaseUrl_Url("gallery-by-id"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: item.id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to fetch gallery item.");
      }

      if (result.success) {
        setSelectedGallery(result.data);
        setIsEdit(true);
        setShowModal(true);
      } else {
        toast.error(result.message || "Failed to fetch gallery item.");
      }
    } catch (error) {
      console.error("Get gallery by id error:", error);

      toast.error(error.message || "Something went wrong.");
    }
  };

  // ========================================
  // PREVIEW
  // ========================================

  const handlePreview = (item) => {
    setPreviewItem(item);
    setShowPreview(true);
  };

  const closePreview = () => {
    setShowPreview(false);
    setPreviewItem(null);
  };

  // ========================================
  // CLOSE MODAL
  // ========================================

  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedGallery(null);
  };

  // ========================================
  // LOAD DATA
  // ========================================

  useEffect(() => {
    fetchGallery();
  }, [page, limit, search, dateRange, sortField, sortOrder]);

  // ========================================
  // FORMAT DATE
  // ========================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ========================================
  // FORMAT FILE SIZE
  // ========================================

  const formatFileSize = (size) => {
    if (!size) return "-";

    const bytes = Number(size);

    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(2)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // ========================================
  // TYPE BADGE
  // ========================================

  const renderTypeBadge = (type) => {
    if (type === "image") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">
          <ImageIcon size={13} />
          Image
        </span>
      );
    }

    if (type === "video") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-700">
          <VideoIcon size={13} />
          Video
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700">
        <LinkIcon size={13} />
        YouTube
      </span>
    );
  };

  // ========================================
  // PREVIEW URL
  // ========================================

  const getPreviewUrl = (item) => {
    if (!item) return "";

    if (item.type === "url") {
      return item.youtube_url || "";
    }

    return item.file_url || "";
  };

  // ========================================
  // RETURN
  // ========================================

  return (
    <div className="p-6 text-gray-900 dark:text-gray-100 lg:p-8">
      {/* HEADER */}

      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
          Gallery
        </h2>

        <button
          type="button"
          onClick={() => {
            setIsEdit(false);
            setSelectedGallery(null);
            setShowModal(true);
          }}
          className="flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Plus size={18} />
          Add Gallery
        </button>
      </div>

      {/* TOOLBAR */}

      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search Gallery..."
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

      {/* TABLE */}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-slate-800 dark:text-slate-200">
              <tr>
                <th className="px-6 py-4 text-left">SNo</th>

                {/* TYPE */}

                {visibleColumns.type && (
                  <th
                    onClick={() => handleSort("type")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Type
                      {sortField === "type" ? (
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

                {/* PREVIEW */}

                {visibleColumns.preview && (
                  <th className="px-6 py-4 text-left">Preview</th>
                )}

                {/* FILE NAME */}

                {visibleColumns.fileName && (
                  <th className="px-6 py-4 text-left">File Name</th>
                )}

                {/* MIME TYPE */}

                {visibleColumns.mimeType && (
                  <th className="px-6 py-4 text-left">Mime Type</th>
                )}

                {/* FILE SIZE */}

                {visibleColumns.fileSize && (
                  <th className="px-6 py-4 text-left">File Size</th>
                )}

                {/* SORT ORDER */}

                {visibleColumns.sortOrder && (
                  <th
                    onClick={() => handleSort("sort_order")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Sort Order
                      {sortField === "sort_order" ? (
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

                {/* CREATED DATE */}

                {visibleColumns.createdAt && (
                  <th
                    onClick={() => handleSort("created_at")}
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Created Date
                      {sortField === "created_at" ? (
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

                <th className="px-6 py-4 text-left">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center">
                    Loading...
                  </td>
                </tr>
              ) : gallery.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-gray-500">
                    No Gallery Found
                  </td>
                </tr>
              ) : (
                gallery.map((item, index) => (
                  <tr
                    key={item.id}
                    className="border-t border-gray-100 dark:border-slate-700"
                  >
                    <td className="px-6 py-4">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {/* TYPE */}

                    {visibleColumns.type && (
                      <td className="px-6 py-4">
                        {renderTypeBadge(item.type)}
                      </td>
                    )}

                    {/* PREVIEW */}

                    {visibleColumns.preview && (
                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() => handlePreview(item)}
                          className="group relative"
                        >
                          {item.type === "image" && item.file_name ? (
                            <img
                              src={item.file_name}
                              alt={item.file_name || "Gallery"}
                              className="h-14 w-20 rounded-lg border border-gray-200 object-cover transition group-hover:scale-105"
                            />
                          ) : item.type === "video" ? (
                            <div className="flex h-14 w-20 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
                              <VideoIcon size={22} />
                            </div>
                          ) : (
                            <div className="flex h-14 w-20 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                              <LinkIcon size={22} />
                            </div>
                          )}
                        </button>
                      </td>
                    )}

                    {/* FILE NAME */}

                    {visibleColumns.fileName && (
                      <td className="max-w-[220px] px-6 py-4">
                        <div
                          className="truncate"
                          title={item.file_name || item.youtube_url}
                        >
                          {item.file_name || item.youtube_url || "-"}
                        </div>
                      </td>
                    )}

                    {/* MIME TYPE */}

                    {visibleColumns.mimeType && (
                      <td className="px-6 py-4">{item.mime_type || "-"}</td>
                    )}

                    {/* FILE SIZE */}

                    {visibleColumns.fileSize && (
                      <td className="px-6 py-4">
                        {formatFileSize(item.file_size)}
                      </td>
                    )}

                    {/* SORT ORDER */}

                    {visibleColumns.sortOrder && (
                      <td className="px-6 py-4">{item.sort_order ?? "-"}</td>
                    )}

                    {/* CREATED DATE */}

                    {visibleColumns.createdAt && (
                      <td className="px-6 py-4">
                        {formatDate(item.created_at)}
                      </td>
                    )}

                    {/* ACTIONS */}

                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-100"
                          title="Edit"
                        >
                          <Edit3 size={16} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="rounded-lg p-2 text-red-600 transition hover:bg-red-100"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}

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

      {/* MODAL */}

      <GalleryModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedGallery}
        onSuccess={() => {
          fetchGallery();
        }}
      />

      {/* PREVIEW MODAL */}

      {showPreview && previewItem && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={closePreview}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-4xl rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-800">
                  Gallery Preview
                </h3>

                <p className="text-xs text-gray-500">
                  {previewItem.file_name ||
                    previewItem.youtube_url ||
                    "Media Preview"}
                </p>
              </div>

              <button
                type="button"
                onClick={closePreview}
                className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
              >
                <X size={22} />
              </button>
            </div>

            <div className="flex min-h-[400px] items-center justify-center overflow-hidden rounded-xl bg-gray-100">
              {previewItem.type === "image" && previewItem.file_name && (
                <img
                  src={previewItem.file_name}
                  alt="Gallery Preview"
                  className="max-h-[70vh] max-w-full rounded-lg object-contain"
                />
              )}

              {previewItem.type === "video" && previewItem.file_name && (
                <video
                  src={previewItem.file_name}
                  controls
                  className="max-h-[70vh] max-w-full rounded-lg"
                />
              )}

              {previewItem.type === "url" && (
                <div className="w-full">
                  <div className="mb-3 text-center text-sm text-gray-500">
                    YouTube URL
                  </div>

                  <a
                    href={previewItem.youtube_url}
                    target="_blank"
                    rel="noreferrer"
                    className="block break-all text-center text-blue-600 underline"
                  >
                    {previewItem.youtube_url}
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
