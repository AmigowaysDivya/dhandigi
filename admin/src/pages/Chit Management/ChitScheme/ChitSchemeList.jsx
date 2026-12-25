import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";

import { Edit3, Trash2, Plus, ImageIcon } from "lucide-react";

import { toast } from "sonner";

import { useNavigate } from "react-router-dom";

import { GetbaseUrl_Url } from "../../../api/Urls";

import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";

import ChitPlanModal from "./ChitPlanModal";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import { getDeviceDiagnosticsInfo } from "../../../utils/deviceInfo";

export default function ChitSchemeList() {
  const navigate = useNavigate();

  const [chitPlans, setChitPlans] = useState([]);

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
  // MODAL
  // ========================================

  const [showModal, setShowModal] = useState(false);

  const [isEdit, setIsEdit] = useState(false);

  const [selectedPlan, setSelectedPlan] = useState(null);

  // ========================================
  // DROPDOWN OPTIONS
  // ========================================

  const [giftOptions, setGiftOptions] = useState([]);

  const [giftVoucherOptions, setGiftVoucherOptions] = useState([]);

  const [offerProductOptions, setOfferProductOptions] = useState([]);

  // ========================================
  // VISIBLE COLUMNS
  // ========================================

  const [visibleColumns, setVisibleColumns] = useState({
    planType: true,
    planName: true,
    image: true,
    metalType: true,
    purity: true,
    planFrequency: true,
    pastDueCountLimit: true,
    advanceDueCountLimit: true,
    giftEnabled: true,
    giftVoucherEnabled: true,
    offerEnabled: true,
    status: true,
    createdAt: true,
  });

  const [metalType, setMetalType] = useState("");

  const [purity, setPurity] = useState("");

  const [status, setStatus] = useState("");

  const filters = [
    {
      key: "metalType",
      label: "Metal Type",
      value: metalType,
      placeholder: "Select Metal Type",
      options: [
        {
          label: "All",
          value: "",
        },
        {
          label: "Gold",
          value: "gold",
        },
        {
          label: "Silver",
          value: "silver",
        },
      ],
    },
    {
      key: "purity",
      label: "Purity",
      value: purity,
      placeholder: "Select Purity",
      options: [
        { label: "All", value: "" },
        { label: "14K", value: "14k" },
        { label: "18K", value: "18k" },
        { label: "22K", value: "22k" },
        { label: "24K", value: "24k" },
      ],
    },
    {
      key: "status",
      label: "Status",
      value: status,
      placeholder: "Select Satatus",
      options: [
        {
          label: "All",
          value: "",
        },
        {
          label: "Publish",
          value: "0",
        },
        {
          label: "Unpublish",
          value: "1",
        },
      ],
    },
  ];

  // ========================================
  // COLUMNS
  // ========================================

  const columns = [
    {
      key: "planType",
      label: "Plan Type",
    },

    {
      key: "planName",
      label: "Plan Name",
    },

    {
      key: "image",
      label: "Image",
    },

    {
      key: "metalType",
      label: "Metal Type",
    },

    {
      key: "purity",
      label: "Purity",
    },

    {
      key: "planFrequency",
      label: "Plan Frequency",
    },

    {
      key: "pastDueCountLimit",
      label: "Past Due Limit",
    },

    {
      key: "advanceDueCountLimit",
      label: "Advance Due Limit",
    },

    {
      key: "giftEnabled",
      label: "Gift",
    },

    {
      key: "giftVoucherEnabled",
      label: "Gift Voucher",
    },

    {
      key: "offerEnabled",
      label: "Offer",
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

  const getValidISODate = (date) => {
    if (!date) {
      return null;
    }

    const parsedDate = date instanceof Date ? date : new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return null;
    }

    return parsedDate.toISOString();
  };

  const fetchGifts = async () => {
    try {
      const response = await fetch("https://dhanbill.dhandigigold.com/api/?url=get-all-gifts", {
        method: "POST",
      });

      const result = await response.json();

      console.log("Fetch gift Result:", result);

      if (!response.ok || !result.success) {
        toast.error("Failed to fetch gifts.");
        return;
      }

      const options = (result.data || []).map((gift) => ({
        value: gift.gift_id,
        label: `${gift.gift_id} - ${gift.Name}`,
      }));

      setGiftOptions(options);
    } catch (error) {
      console.error("Failed to fetch gifts:", error);
      toast.error("Failed to fetch gifts.");
    }
  };

  const fetchGiftVouchers = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      return;
    }

    try {
      const response = await fetch(GetbaseUrl_Url("coupon-code/list"), {
        method: "POST",

        headers: {
          "Content-Type": "application/json",

          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          page: 1,
          limit: 1000,
          search: "",
          couponType: "chit_scheme",
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to fetch coupon codes.");
      }

      const options = (result.data || []).map((coupon) => ({
        value: coupon.id,
        label: coupon.couponLabel, // ✅ correct field
      }));

      setGiftVoucherOptions(options);
    } catch (error) {
      console.error("Failed to fetch coupon codes:", error);

      toast.error("Failed to fetch gift vouchers.");
    }
  };

  const fetchOffers = async () => {
    try {
      const response = await fetch(
        "https://dhanbill.dhandigigold.com/api/?url=get-all-offers",
        {
          method: "POST",
        },
      );

      const result = await response.json();

      console.log("Fetch offers Result:", result);

      if (!response.ok || !result.success) {
        toast.error("Failed to fetch offers.");
        return;
      }

      const options = (result.data || []).map((offer) => ({
        value: offer.pro_id,
        label: `${offer.pro_id} - ${offer.Name}`,
      }));

      setOfferProductOptions(options);
    } catch (error) {
      console.error("Failed to fetch offers:", error);

      toast.error("Failed to fetch offers.");
    }
  };

  // ========================================
  // FETCH CHIT PLANS
  // ========================================

  const fetchChitPlans = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();
      navigate("/login");

      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url("chit-plan/list"), {
        method: "POST",

        headers: {
          "Content-Type": "application/json",

          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          page,
          limit,
          search,

          fromDate: getValidISODate(dateRange.from),

          toDate: getValidISODate(dateRange.to),

          metalType,
          purity,
          status,

          sortField,
          sortOrder,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to fetch chit plans.");
      }

      if (result.success) {
        setChitPlans(result.data || []);

        setTotalPages(result.pagination?.totalPages || 1);

        setTotalCount(result.pagination?.totalCount || 0);
      } else {
        toast.error(result.message || "Failed to fetch chit plans.");
      }
    } catch (error) {
      console.error(error);

      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  console.log("Chit Plans: ", chitPlans);

  // ========================================
  // DELETE
  // ========================================

  const handleDelete = async (id) => {
    const confirmed = await confirmToggle({
      title: "Delete Chit Plan?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });

    if (!confirmed) {
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();
      navigate("/login");

      return;
    }

    try {
      const response = await fetch(GetbaseUrl_Url("chit-plan/delete"), {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          id,
          device_diagnostics_info: getDeviceDiagnosticsInfo()
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to delete chit plan.");
      }

      if (result.success) {
        toast.success(result.message || "Chit plan deleted successfully.");

        fetchChitPlans();
      } else {
        toast.error(result.message || "Failed to delete chit plan.");
      }
    } catch (error) {
      console.error(error);

      toast.error(error.message || "Something went wrong.");
    }
  };

  useEffect(() => {
    fetchGifts();
    fetchGiftVouchers();
    fetchOffers();
  }, []);

  // ========================================
  // LOAD TABLE
  // ========================================

  useEffect(() => {
    fetchChitPlans();
  }, [
    page,
    limit,
    search,
    dateRange,
    metalType,
    purity,
    status,
    sortField,
    sortOrder,
  ]);

  // ========================================
  // FORMAT DATE
  // ========================================

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  // ========================================
  // FREQUENCY LABEL
  // ========================================

  const getFrequencyLabel = (frequencies) => {
    if (!Array.isArray(frequencies)) {
      return "-";
    }

    return frequencies
      .map((item) => {
        switch (item) {
          case "daily":
            return "Daily";

          case "weekly":
            return "Weekly";

          case "monthly":
            return "Monthly";

          case "flexible":
            return "Flexible";

          case "onetime":
            return "OneTime";

          default:
            return item;
        }
      })
      .join(", ");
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
        <h2 className="text-3xl font-bold text-green-800">Chit Scheme List</h2>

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
            setSelectedPlan(null);
            setShowModal(true);
          }}
        >
          <Plus size={18} />
          Add Chit Scheme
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
        searchPlaceholder="Search Plan Type / Plan Name..."
        filters={filters}
        onFilterChange={(key, value) => {
          if (key === "metalType") {
            setMetalType(value);
            setPurity(""); // reset purity when metal changes
          }
          if (key === "purity") setPurity(value);
          if (key === "status") setStatus(value);
          setPage(1);
        }}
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

          setMetalType("");
          setPurity("");
          setStatus("");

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
                <th className="px-6 py-4 text-left text-base font-semibold">
                  SNo
                </th>

                {visibleColumns.planType && (
                  <th
                    className="cursor-pointer select-none px-6 py-4 text-left font-semibold"
                    onClick={() => handleSort("planType")}
                  >
                    Plan Type
                  </th>
                )}

                {visibleColumns.planName && (
                  <th
                    className="cursor-pointer select-none px-6 py-4 text-left"
                    onClick={() => handleSort("planName")}
                  >
                    Plan Name
                  </th>
                )}

                {visibleColumns.image && (
                  <th className="px-6 py-4 text-left">Image</th>
                )}

                {visibleColumns.metalType && (
                  <th className="px-6 py-4 text-left">Metal Type</th>
                )}

                {visibleColumns.purity && (
                  <th className="px-6 py-4 text-left">Purity</th>
                )}

                {visibleColumns.planFrequency && (
                  <th className="px-6 py-4 text-left">Plan Frequency</th>
                )}

                {visibleColumns.pastDueCountLimit && (
                  <th className="px-6 py-4 text-left">Past Due Limit</th>
                )}

                {visibleColumns.advanceDueCountLimit && (
                  <th className="px-6 py-4 text-left">Advance Due Limit</th>
                )}

                {visibleColumns.giftEnabled && (
                  <th className="px-6 py-4 text-left">Gift</th>
                )}

                {visibleColumns.giftVoucherEnabled && (
                  <th className="px-6 py-4 text-left">Gift Voucher</th>
                )}

                {visibleColumns.offerEnabled && (
                  <th className="px-6 py-4 text-left">Offer</th>
                )}

                {visibleColumns.status && (
                  <th className="px-6 py-4 text-left">Status</th>
                )}

                {visibleColumns.createdAt && (
                  <th className="px-6 py-4 text-left">Created Date</th>
                )}

                <th className="px-6 py-4 text-left">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={14} className="py-10 text-center">
                    Loading...
                  </td>
                </tr>
              ) : chitPlans.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-10 text-center text-gray-500">
                    No Chit Plan Found
                  </td>
                </tr>
              ) : (
                chitPlans.map((plan, index) => (
                  <tr key={plan.id} className="border-t">
                    {/* SNo */}

                    <td className="px-6 py-4">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {/* PLAN TYPE */}

                    {visibleColumns.planType && (
                      <td className="px-6 py-4 font-medium text-gray-800">
                        {plan.planType}
                      </td>
                    )}

                    {/* PLAN NAME */}

                    {visibleColumns.planName && (
                      <td className="px-6 py-4 font-medium text-gray-800">
                        {plan.planName}
                      </td>
                    )}

                    {visibleColumns.image && (
                      <td className="px-6 py-4">
                        {plan.image ? (
                          <img
                            src={plan.image}
                            alt={plan.planName || "Chit Plan"}
                            className="
                              h-14
                              w-14
                              rounded-lg
                              border
                              object-cover
                            "
                          />
                        ) : (
                          <div
                            className="
                              flex
                              h-14
                              w-14
                              items-center
                              justify-center
                              rounded-lg
                              border
                              bg-gray-50
                            "
                          >
                            <ImageIcon size={20} className="text-gray-400" />
                          </div>
                        )}
                      </td>
                    )}

                    {/* METAL */}

                    {visibleColumns.metalType && (
                      <td className="px-6 py-4 capitalize">{plan.metalType}</td>
                    )}

                    {/* PURITY */}

                    {visibleColumns.purity && (
                      <td className="px-6 py-4 uppercase">
                        {plan.purity || "-"}
                      </td>
                    )}

                    {/* FREQUENCY */}

                    {visibleColumns.planFrequency && (
                      <td className="px-6 py-4">
                        <div className="flex max-w-xs flex-wrap gap-1.5">
                          {Array.isArray(plan.planFrequency) &&
                          plan.planFrequency.length > 0
                            ? plan.planFrequency.map((frequency) => (
                                <span
                                  key={frequency}
                                  className="
                                      rounded-full
                                      bg-green-50
                                      px-2.5
                                      py-1
                                      text-xs
                                      font-medium
                                      capitalize
                                      text-green-700
                                    "
                                >
                                  {frequency}
                                </span>
                              ))
                            : "-"}
                        </div>
                      </td>
                    )}

                    {/* PAST DUE */}

                    {visibleColumns.pastDueCountLimit && (
                      <td className="px-6 py-4">{plan.pastDueCountLimit}</td>
                    )}

                    {/* ADVANCE DUE */}

                    {visibleColumns.advanceDueCountLimit && (
                      <td className="px-6 py-4">{plan.advanceDueCountLimit}</td>
                    )}

                    {/* GIFT */}

                    {visibleColumns.giftEnabled && (
                      <td className="px-6 py-4">
                        <span
                          className={`
                              rounded-full
                              px-2.5
                              py-1
                              text-xs
                              font-medium
                              ${
                                plan.giftEnabled
                                  ? "bg-green-100 text-green-700"
                                  : "bg-gray-100 text-gray-500"
                              }
                            `}
                        >
                          {plan.giftEnabled ? "Yes" : "No"}
                        </span>
                      </td>
                    )}

                    {/* GIFT VOUCHER */}

                    {visibleColumns.giftVoucherEnabled && (
                      <td className="px-6 py-4">
                        <span
                          className={`
                              rounded-full
                              px-2.5
                              py-1
                              text-xs
                              font-medium
                              ${
                                plan.giftVoucherEnabled
                                  ? "bg-green-100 text-green-700"
                                  : "bg-gray-100 text-gray-500"
                              }
                            `}
                        >
                          {plan.giftVoucherEnabled ? "Yes" : "No"}
                        </span>
                      </td>
                    )}

                    {/* OFFER */}

                    {visibleColumns.offerEnabled && (
                      <td className="px-6 py-4">
                        <span
                          className={`
                              rounded-full
                              px-2.5
                              py-1
                              text-xs
                              font-medium
                              ${
                                plan.offerEnabled
                                  ? "bg-green-100 text-green-700"
                                  : "bg-gray-100 text-gray-500"
                              }
                            `}
                        >
                          {plan.offerEnabled ? "Yes" : "No"}
                        </span>
                      </td>
                    )}

                    {/* STATUS */}

                    {visibleColumns.status && (
                      <td className="px-6 py-4">
                        <span
                          className={`
                              rounded-full
                              px-2.5
                              py-1
                              text-base
                              ${
                                Number(plan.status) === 0
                                  ? "bg-green-100 text-green-700"
                                  : "bg-red-100 text-red-700"
                              }
                            `}
                        >
                          {Number(plan.status) === 0 ? "Publish" : "Unpublish"}
                        </span>
                      </td>
                    )}

                    {/* CREATED DATE */}

                    {visibleColumns.createdAt && (
                      <td className="px-6 py-4">
                        {formatDate(plan.createdAt)}
                      </td>
                    )}

                    {/* ACTION */}

                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsEdit(true);

                            setSelectedPlan(plan);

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

                        <button
                          type="button"
                          onClick={() => handleDelete(plan.id)}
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

      {/* ======================================
          MODAL
      ======================================= */}

      <ChitPlanModal
        open={showModal}
        onClose={() => {
          setShowModal(false);
          setIsEdit(false);
          setSelectedPlan(null);
        }}
        isEdit={isEdit}
        data={selectedPlan}
        onSuccess={() => {
          fetchChitPlans();
        }}
        giftOptions={giftOptions}
        giftVoucherOptions={giftVoucherOptions}
        offerProductOptions={offerProductOptions}
      />
    </>
  );
}
