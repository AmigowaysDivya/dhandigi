import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3 } from "lucide-react";
import { toast } from "sonner";

import { GetbaseUrl_Url } from "../../../api/Urls";
import TablePagination from "../../../components/ui/TablePagination";
import InvestmentRestrictionSettingsModal from "./InvestmentRestrictionSettingsModal";

// ============================================================
// TYPE LABELS
// ============================================================

const TYPE_LABELS = {
  SAVE_GOLD: "Save Gold",
  SELL_GOLD: "Sell Gold",
  BUY_GOLD: "Buy Gold",
  PAWN_BOOKING: "Pawn Booking",
  OLD_GOLD_SELL: "Old Gold Sell",
  USER_KYC: "User KYC"
};

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function InvestmentRestrictionSettings() {
  const navigate = useNavigate();

  // ==========================================================
  // TABLE DATA
  // ==========================================================

  const [settings, setSettings] = useState([]);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(false);

  // ==========================================================
  // MODAL
  // ==========================================================

  const [showModal, setShowModal] = useState(false);

  const [selectedSetting, setSelectedSetting] = useState(null);

  // ==========================================================
  // FETCH SETTINGS
  // ==========================================================

  const fetchSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();
      navigate("/login");

      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        GetbaseUrl_Url("investment-restriction-settings/list"),
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({}),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to fetch investment restriction settings.",
        );
      }

      if (!result.success) {
        throw new Error(
          result.message || "Failed to fetch investment restriction settings.",
        );
      }

      const data = Array.isArray(result.data) ? result.data : [];

      setSettings(data);

      // ------------------------------------------------------
      // Since only 5 fixed records exist
      // ------------------------------------------------------

      setTotalCount(data.length);

      setTotalPages(Math.max(1, Math.ceil(data.length / limit)));
    } catch (error) {
      console.error("Failed to fetch investment restriction settings:", error);

      toast.error(
        error.message || "Failed to fetch investment restriction settings.",
      );
    } finally {
      setLoading(false);
    }
  };

  console.log("Settings data: ", settings);

  // ==========================================================
  // OPEN EDIT MODAL
  // ==========================================================

  const handleEdit = (setting) => {
    setSelectedSetting(setting);
    setShowModal(true);
  };

  // ==========================================================
  // CLOSE MODAL
  // ==========================================================

  const handleClose = () => {
    setShowModal(false);
    setSelectedSetting(null);
  };

  // ==========================================================
  // MODAL SUCCESS
  // ==========================================================

  const handleSuccess = async () => {
    handleClose();
    await fetchSettings();
  };

  const handleInitializeSettings = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(GetbaseUrl_Url("kyc-settings"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to initialize KYC settings.");
      }

      toast.success(result.message || "KYC settings initialized successfully.");

      await fetchSettings();
    } catch (error) {
      console.error("Initialize KYC settings error:", error);
      toast.error(error.message || "Failed to initialize KYC settings.");
    } finally {
      setLoading(false);
    }
  };

  // ==========================================================
  // LOAD TABLE
  // ==========================================================

  useEffect(() => {
    fetchSettings();
  }, []);

  // ==========================================================
  // FORMAT TYPE
  // ==========================================================

  const formatType = (type) => {
    return TYPE_LABELS[type] || type || "-";
  };

  // ==========================================================
  // FORMAT AMOUNT
  // ==========================================================

  const formatAmount = (amount) => {
    if (amount === null || amount === undefined || amount === "") {
      return "-";
    }

    const numericAmount = Number(amount);

    if (Number.isNaN(numericAmount)) {
      return "-";
    }

    return `₹${numericAmount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  // ==========================================================
  // PAGINATED DATA
  // ==========================================================

  const startIndex = (page - 1) * limit;

  const paginatedSettings = settings.slice(startIndex, startIndex + limit);

  // ==========================================================
  // RETURN
  // ==========================================================

  return (
    <>
      {/* ======================================================
          HEADER
      ======================================================= */}

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-3xl font-bold text-green-800">
            KYC Restriction Settings
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Manage KYC restriction settings for gold services.
          </p>
        </div>

        <button
          type="button"
          onClick={handleInitializeSettings}
          disabled={loading}
          className="inline-flex items-center justify-center rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Initializing..." : "Initialize KYC Settings"}
        </button>
      </div>

      {/* ======================================================
          TABLE
      ======================================================= */}

      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            {/* =================================================
                HEADER
            ================================================== */}

            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-4 text-left">SNo</th>

                <th className="px-6 py-4 text-left">Service Type</th>

                <th className="px-6 py-4 text-center">KYC</th>

                <th className="px-6 py-4 text-left">Minimum Amount</th>

                <th className="px-6 py-4 text-center">Aadhaar</th>

                <th className="px-6 py-4 text-center">PAN</th>

                <th className="px-6 py-4 text-center">Bank</th>

                <th className="px-6 py-4 text-left">Allowed States</th>

                <th className="px-6 py-4 text-left">Action</th>
              </tr>
            </thead>

            {/* =================================================
                BODY
            ================================================== */}

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center">
                    Loading...
                  </td>
                </tr>
              ) : paginatedSettings.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-gray-500">
                    No Investment Restriction Settings Found
                  </td>
                </tr>
              ) : (
                paginatedSettings.map((setting, index) => {
                  const kycActive = Number(setting.kycMandatory) === 1;

                  return (
                    <tr key={setting.id} className="border-t">
                      {/* ------------------------------------
                            SNO
                        ------------------------------------- */}

                      <td className="px-6 py-4">{startIndex + index + 1}</td>

                      {/* ------------------------------------
                            SERVICE TYPE
                        ------------------------------------- */}

                      <td className="px-6 py-4 font-medium text-gray-800">
                        {formatType(setting.type)}
                      </td>

                      {/* ------------------------------------
                            KYC
                        ------------------------------------- */}

                      <td className="px-6 py-4 text-center">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            kycActive
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {kycActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      {/* ------------------------------------
                            MINIMUM AMOUNT
                            SAVE GOLD + KYC ACTIVE ONLY
                        ------------------------------------- */}

                      <td className="px-6 py-4 font-medium">
                        {setting.type === "SAVE_GOLD" && kycActive
                          ? formatAmount(setting.minimumAmount)
                          : "-"}
                      </td>

                      {/* ------------------------------------
                            AADHAAR
                        ------------------------------------- */}

                      <td className="px-6 py-4 text-center">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            setting.aadhaarMandatory
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {setting.aadhaarMandatory ? "Yes" : "No"}
                        </span>
                      </td>

                      {/* ------------------------------------
                            PAN
                        ------------------------------------- */}

                      <td className="px-6 py-4 text-center">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            setting.panMandatory
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {setting.panMandatory ? "Yes" : "No"}
                        </span>
                      </td>

                      {/* ------------------------------------
                            BANK
                        ------------------------------------- */}

                      <td className="px-6 py-4 text-center">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            setting.bankMandatory
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {setting.bankMandatory ? "Yes" : "No"}
                        </span>
                      </td>

                      {/* ------------------------------------
                            ALLOWED STATES
                        ------------------------------------- */}

                      <td className="px-6 py-4">
                        {Array.isArray(setting.allowedStates) &&
                        setting.allowedStates.length > 0 ? (
                          <div className="flex max-w-xs flex-wrap gap-1.5">
                            {setting.allowedStates.slice(0, 3).map((state) => (
                              <span
                                key={state}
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
                                {state}
                              </span>
                            ))}

                            {setting.allowedStates.length > 3 && (
                              <span
                                className="
                                    rounded-full
                                    bg-gray-100
                                    px-2.5
                                    py-1
                                    text-xs
                                    font-medium
                                    text-gray-600
                                  "
                              >
                                +{setting.allowedStates.length - 3} more
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>

                      {/* ------------------------------------
                            ACTION
                        ------------------------------------- */}

                      <td className="px-6 py-4">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleEdit(setting)}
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
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* =====================================================
            PAGINATION
        ====================================================== */}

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

      {/* ======================================================
          EDIT MODAL
      ======================================================= */}

      <InvestmentRestrictionSettingsModal
        open={showModal}
        onClose={handleClose}
        data={selectedSetting}
        onSuccess={handleSuccess}
      />
    </>
  );
}
