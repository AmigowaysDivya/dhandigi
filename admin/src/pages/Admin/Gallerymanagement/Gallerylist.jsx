import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Edit3,
  Trash2,
  ExternalLink,
  Video as VideoIcon,
  Image as ImageIcon,
  Link as LinkIcon,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import GalleryModal from "./Gallerymodel";

function formatFileSize(bytes) {
  if (!bytes) return "—";
  const num = Number(bytes);
  if (isNaN(num)) return "—";
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso) { return formatSystemDate(iso, "—"); }

export default function GalleryList() {
  const [galleries, setGalleries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedGallery, setSelectedGallery] = useState(null);

  const [visibleColumns, setVisibleColumns] = useState({
    media: true,
    type: true,
    sortOrder: true,
    fileSize: true,
    createdAt: true,
  });

  const fetchGalleries = useCallback(async () => {
    const token = localStorage.getItem("token");
    setLoading(true);
    try {
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(GetbaseUrl_Url("gallery-list"), {
        method: "POST",
        headers,
        body: JSON.stringify({ page, limit }),
      });
      const json = await res.json();
      console.log(json);
      if (json.data) {
        setGalleries(json.data);
        setTotalCount(json.pagination?.total ?? json.data.length);
        setTotalPages(
          json.pagination?.totalPages ??
            Math.max(1, Math.ceil(json.data.length / limit)),
        );
      }
    } catch {
      toast.error("Could not load gallery items.");
    } finally {
      setLoading(false);
    }
  }, [page, limit]);

  useEffect(() => {
    fetchGalleries();
  }, [fetchGalleries]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, limit]);

  const handleDelete = async (id) => {
    const confirmed = await confirmToggle({
      title: "Delete Gallery Item?",
      text: "This media item will be permanently removed.",
      confirmText: "Delete",
    });
    if (!confirmed) return;

    const token = localStorage.getItem("token");
    try {
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(GetbaseUrl_Url("delete-gallery"), {
        method: "POST",
        headers,
        body: JSON.stringify({ id }),
      });

      if (res.ok) {
        toast.success("Gallery item deleted.");
        fetchGalleries();
      } else {
        toast.error("Could not delete gallery item.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  const handleOpenMedia = (item) => {
    if (item.youtube_url) {
      window.open(item.youtube_url, "_blank", "noopener,noreferrer");
      return;
    }
    if (item.file_url) {
      window.open(item.file_url, "_blank", "noopener,noreferrer");
      return;
    }
    toast.error("Media URL unavailable.");
  };

  const openAdd = () => {
    setIsEdit(false);
    setSelectedGallery(null);
    setShowModal(true);
  };

  const openEdit = (item) => {
    setIsEdit(true);
    setSelectedGallery(item);
    setShowModal(true);
  };

  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedGallery(null);
  };

  const filters = [
    {
      key: "type",
      value: typeFilter,
      placeholder: "Media Type",
      options: [
        { label: "Image", value: "image" },
        { label: "Video", value: "video" },
        { label: "YouTube", value: "url" },
      ],
    },
  ];

  const columns = [
    { key: "media", label: "Media Preview" },
    { key: "type", label: "Type" },
    { key: "sortOrder", label: "Sort Order" },
    { key: "fileSize", label: "File Size" },
    { key: "createdAt", label: "Created" },
  ];

  // Client-side filter for toolbar compatibility
  const filteredGalleries = galleries.filter((g) => {
    if (typeFilter && g.type !== typeFilter) return false;
    if (search) {
      const matchUrl = g.youtube_url
        ?.toLowerCase()
        .includes(search.toLowerCase());
      const matchName = g.file_name
        ?.toLowerCase()
        .includes(search.toLowerCase());
      if (!matchUrl && !matchName) return false;
    }
    return true;
  });

  return (
    <>
      {/* Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800">Gallery</h2>
        <button
          onClick={openAdd}
          className="bg-green-800 hover:bg-green-900 text-white px-5 py-2.5 rounded-lg flex items-center gap-2 text-sm font-medium transition shadow-sm"
        >
          <Plus size={16} /> Add Media
        </button>
      </div>

      {/* Toolbar */}
      <TableToolbar
        search={search}
        setSearch={setSearch}
        filters={filters}
        onFilterChange={(key, val) => {
          if (key === "type") setTypeFilter(val);
        }}
        dateRange={dateRange}
        setDateRange={setDateRange}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");
          setTypeFilter("");
          setDateRange({ from: null, to: null });
        }}
      />

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3 text-left">SNo</th>
                {visibleColumns.media && (
                  <th className="px-4 py-3 text-left">Media</th>
                )}
                {visibleColumns.type && (
                  <th className="px-4 py-3 text-left">Type</th>
                )}
                {visibleColumns.sortOrder && (
                  <th className="px-4 py-3 text-left">Sort Order</th>
                )}
                {visibleColumns.fileSize && (
                  <th className="px-4 py-3 text-left">File Size</th>
                )}
                {visibleColumns.createdAt && (
                  <th className="px-4 py-3 text-left">Created</th>
                )}
                <th className="px-4 py-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-gray-400">
                    Loading media...
                  </td>
                </tr>
              ) : filteredGalleries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-gray-400">
                    No gallery items found.
                  </td>
                </tr>
              ) : (
                filteredGalleries.map((item, i) => (
                  <tr
                    key={item.id}
                    className="border-t border-gray-100 hover:bg-gray-50 transition"
                  >
                    <td className="px-4 py-3 text-gray-500">
                      {(page - 1) * limit + i + 1}
                    </td>

                    {/* Media column */}
                    {visibleColumns.media && (
                      <td className="px-4 py-3">
                        {item.type === "url" ? (
                          <div className="flex items-center gap-2">
                            <div className="h-10 w-14 rounded-md bg-red-50 text-red-600 border border-red-200 flex items-center justify-center flex-none">
                              <LinkIcon size={16} />
                            </div>
                            <span
                              className="text-xs text-gray-600 truncate max-w-[200px]"
                              title={item.youtube_url}
                            >
                              {item.youtube_url}
                            </span>
                          </div>
                        ) : item.type === "image" ? (
                          <img
                            src={item.file_url}
                            alt={item.file_name || "Gallery image"}
                            className="h-10 w-14 rounded-md border border-gray-200 object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="h-10 w-14 rounded-md bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center">
                            <VideoIcon size={16} />
                          </div>
                        )}
                      </td>
                    )}

                    {/* Type badge */}
                    {visibleColumns.type && (
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider ${
                            item.type === "image"
                              ? "bg-blue-100 text-blue-800"
                              : item.type === "video"
                                ? "bg-purple-100 text-purple-800"
                                : "bg-red-100 text-red-800"
                          }`}
                        >
                          {item.type}
                        </span>
                      </td>
                    )}

                    {visibleColumns.sortOrder && (
                      <td className="px-4 py-3 font-medium text-gray-700">
                        {item.sort_order ?? "—"}
                      </td>
                    )}

                    {visibleColumns.fileSize && (
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {formatFileSize(item.file_size)}
                      </td>
                    )}

                    {visibleColumns.createdAt && (
                      <td className="px-4 py-3 text-xs text-gray-400">
                        {formatDateTime(item.created_at)}
                      </td>
                    )}

                    {/* Actions */}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenMedia(item)}
                          title="Open Link"
                          className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 transition"
                        >
                          <ExternalLink size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          title="Edit"
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          title="Delete"
                          className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 transition"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </div>

      <GalleryModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedGallery}
        onSuccess={fetchGalleries}
      />
    </>
  );
}
