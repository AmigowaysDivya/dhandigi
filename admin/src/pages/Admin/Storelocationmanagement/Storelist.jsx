import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Edit3, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";
import StoreModal from "./Storemodel";

function BusinessHoursBadge({ businessHours }) {
  if (!businessHours) return <span className="text-gray-400">—</span>;
  let hours = businessHours;
  try {
    if (typeof businessHours === "string") hours = JSON.parse(businessHours);
  } catch {
    return <span className="text-gray-400">—</span>;
  }
  if (!Array.isArray(hours) || hours.length === 0) return <span className="text-gray-400">—</span>;

  return (
    <div className="text-[11px] space-y-0.5 max-w-[200px]">
      {hours.slice(0, 2).map((h, i) => (
        <div key={i} className="text-gray-600 truncate">
          <span className="font-medium">{h.day}:</span> {h.slots?.[0]?.open} - {h.slots?.[0]?.close}
        </div>
      ))}
      {hours.length > 2 && (
        <span className="text-gray-400 text-[10px]">+{hours.length - 2} more days</span>
      )}
    </div>
  );
}

export default function StoreList() {
  const navigate = useNavigate();

  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });

  const [showModal, setShowModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedStore, setSelectedStore] = useState(null);

  const [visibleColumns, setVisibleColumns] = useState({
    image: true,
    name: true,
    locality: true,
    city: true,
    postal_code: true,
    contact: true,
    hours: true,
  });

  const fetchStores = useCallback(async () => {
    const token = localStorage.getItem("token");
    setLoading(true);
    try {
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(GetbaseUrl_Url("store-list"), {
        method: "POST",
        headers,
        body: JSON.stringify({ search, page, limit }),
      });
      const json = await res.json();
      if (json.data) {
        setStores(json.data);
        setTotalCount(json.pagination?.total ?? json.data.length);
        setTotalPages(json.pagination?.totalPages ?? Math.max(1, Math.ceil(json.data.length / limit)));
      }
    } catch {
      toast.error("Could not load stores.");
    } finally {
      setLoading(false);
    }
  }, [search, page, limit]);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  useEffect(() => {
    setPage(1);
  }, [search, limit]);

  const handleDelete = async (id, name) => {
    const confirmed = await confirmToggle({
      title: "Delete Store?",
      text: `Are you sure you want to delete "${name || "this store"}"? This action cannot be undone.`,
      confirmText: "Delete",
    });
    if (!confirmed) return;

    const token = localStorage.getItem("token");
    try {
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(GetbaseUrl_Url("store-delete"), {
        method: "POST",
        headers,
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        toast.success("Store deleted successfully.");
        fetchStores();
      } else {
        toast.error("Could not delete store.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  const openAdd = () => {
    setIsEdit(false);
    setSelectedStore(null);
    setShowModal(true);
  };

  const openEdit = (store) => {
    setIsEdit(true);
    setSelectedStore(store);
    setShowModal(true);
  };

  const handleClose = () => {
    setShowModal(false);
    setIsEdit(false);
    setSelectedStore(null);
  };

  const columns = [
    { key: "image", label: "Image" },
    { key: "name", label: "Store Name" },
    { key: "locality", label: "Locality" },
    { key: "city", label: "City" },
    { key: "postal_code", label: "PIN Code" },
    { key: "contact", label: "Contact" },
    { key: "hours", label: "Business Hours" },
  ];

  return (
    <>
      {/* Page Title & Add Button */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800">Stores</h2>
        <button
          onClick={openAdd}
          className="bg-green-800 hover:bg-green-900 text-white px-5 py-2.5 rounded-lg flex items-center gap-2 text-sm font-medium transition shadow-sm"
        >
          <Plus size={16} /> Add Store
        </button>
      </div>

      {/* Shared Toolbar */}
      <TableToolbar
        search={search}
        setSearch={setSearch}
        filters={[]}
        dateRange={dateRange}
        setDateRange={setDateRange}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");
          setDateRange({ from: null, to: null });
        }}
      />

      {/* Main Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3 text-left">SNo</th>
                {visibleColumns.image && <th className="px-4 py-3 text-left">Image</th>}
                {visibleColumns.name && <th className="px-4 py-3 text-left">Store Name</th>}
                {visibleColumns.locality && <th className="px-4 py-3 text-left">Locality</th>}
                {visibleColumns.city && <th className="px-4 py-3 text-left">City</th>}
                {visibleColumns.postal_code && <th className="px-4 py-3 text-left">PIN Code</th>}
                {visibleColumns.contact && <th className="px-4 py-3 text-left">Contact</th>}
                {visibleColumns.hours && <th className="px-4 py-3 text-left">Business Hours</th>}
                <th className="px-4 py-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-gray-400">
                    Loading stores...
                  </td>
                </tr>
              ) : stores.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-gray-400">
                    No stores found.
                  </td>
                </tr>
              ) : (
                stores.map((s, i) => (
                  <tr key={s.id} className="border-t border-gray-100 hover:bg-gray-50 transition">
                    <td className="px-4 py-3 text-gray-500">
                      {(page - 1) * limit + i + 1}
                    </td>

                    {visibleColumns.image && (
                      <td className="px-4 py-3">
                        {s.img ? (
                          <img
                            src={s.img}
                            alt={s.name}
                            className="h-10 w-14 rounded-md border border-gray-200 object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="h-10 w-14 rounded-md bg-gray-100 border border-gray-200 flex items-center justify-center text-[10px] text-gray-400">
                            No Img
                          </div>
                        )}
                      </td>
                    )}

                    {visibleColumns.name && (
                      <td className="px-4 py-3 font-semibold text-gray-800">
                        {s.name || "—"}
                      </td>
                    )}

                    {visibleColumns.locality && (
                      <td className="px-4 py-3 text-gray-600">{s.locality || "—"}</td>
                    )}

                    {visibleColumns.city && (
                      <td className="px-4 py-3 text-gray-600">{s.city || "—"}</td>
                    )}

                    {visibleColumns.postal_code && (
                      <td className="px-4 py-3 text-gray-600">{s.postal_code || "—"}</td>
                    )}

                    {visibleColumns.contact && (
                      <td className="px-4 py-3 text-xs text-gray-600">
                        <div>{formatPhoneNumber(s, "—")}</div>
                        {s.email && <div className="text-gray-400 truncate max-w-[140px]">{s.email}</div>}
                      </td>
                    )}

                    {visibleColumns.hours && (
                      <td className="px-4 py-3">
                        <BusinessHoursBadge businessHours={s.business_hours} />
                      </td>
                    )}

                    {/* Actions */}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          title="Edit Store"
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(s.id, s.name)}
                          title="Delete Store"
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

      <StoreModal
        open={showModal}
        onClose={handleClose}
        isEdit={isEdit}
        data={selectedStore}
        onSuccess={fetchStores}
      />
    </>
  );
}