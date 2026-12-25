import { formatSystemDate } from "@/utils/commonfunctions";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";
import useOrderWebPush from "../../Useorderwebpush/Useorderwebpush";
import { useNavigate } from "react-router-dom";

// Update TYPE_LABELS
const TYPE_LABELS = {
  SAVE:             "Save order",
  SIP_JOIN:         "SIP joined",
  SIP_INSTALLMENT:  "SIP installment",
  SELL:             "Sell request",
  BUY:              "Buy order",
  CHIT_JOIN:        "Chit joined",
  KYC_UPDATED:      "KYC Uploaded",   // ← add
  test:             "Test",
};

const STATUS_TEXT = {
  enabled: { label: "Enabled on this browser", color: "text-[#086656]" },
  disabled: { label: "Not enabled on this browser", color: "text-amber-600" },
  denied: { label: "Blocked in browser settings", color: "text-red-600" },
  unsupported: { label: "Not supported by this browser", color: "text-gray-500" },
  off: { label: "Off", color: "text-gray-500" },
};

const formatTime = (value) =>
  formatSystemDate(value, "-");

export default function OrderNotifications() {
  const navigate = useNavigate();
  const { status, enable, disable, sendTest } = useOrderWebPush();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadHistory = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const token = localStorage.getItem("token");

      const response = await fetch(GetbaseUrl_Url("admin-webpush-history"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (data.success) setRows(data.data || []);
      else if (!silent) toast.error(data.message || "Failed to load notifications");
    } catch (error) {
      console.error("Failed to load notification history:", error);
      if (!silent) toast.error("Failed to load notifications");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const handleRowClick = (row) => {
    if (row.type === "KYC_UPDATED") {
      navigate("/customers");
    }
  };

  const NAVIGATION_MAP = {
  SAVE:            "/digigold-saveorder",
  SIP_JOIN:        "/digigold-siporder",
  SIP_INSTALLMENT: "/digigold-siporder",
  SELL:            "/digigold-sellorder",
  BUY:             "/digigold-buyorder",
  CHIT_JOIN:       "/chit-list",
  KYC_UPDATED:     "/customers",
};


  useEffect(() => {
    loadHistory();
    const timer = setInterval(() => loadHistory(true), 30000);
    return () => clearInterval(timer);
  }, [loadHistory]);

  const info = STATUS_TEXT[status] || STATUS_TEXT.off;

  return (
    <div className="w-full">
      <div className="mb-4">
        <h1 className="text-[26px] font-bold text-teal-700 mb-5">
          Order Notifications
          <p className="mt-1 text-sm text-gray-500">
            Browser alerts for new Save, SIP, Sell, Buy and Chit orders.
          </p>
        </h1>
      </div>

      {/* Push status card */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-6">
        <div className="px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <label className="text-sm font-semibold text-gray-800">
              Browser notifications
            </label>
            <p className={`text-sm font-medium mt-1 ${info.color}`}>{info.label}</p>
            {status === "denied" && (
              <p className="text-xs text-gray-500 mt-1">
                Allow notifications for this site in the browser's site settings.
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            {status === "enabled" ? (
              <>
                <button
                  type="button"
                  onClick={sendTest}
                  className="px-4 h-10 rounded-lg border border-[#086656] text-[#086656] text-sm font-semibold hover:bg-[#086656]/5 transition-colors"
                >
                  Send Test
                </button>
                <button
                  type="button"
                  onClick={disable}
                  className="px-4 h-10 rounded-lg border border-red-200 text-red-500 text-sm font-semibold hover:bg-red-50 transition-colors"
                >
                  Turn Off
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={enable}
                disabled={status === "unsupported" || status === "denied"}
                className="px-6 h-10 rounded-lg bg-[#086656] hover:bg-[#075548] disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors"
              >
                Enable Notifications
              </button>
            )}
          </div>
        </div>
      </div>

      {/* History table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <label className="text-sm font-semibold text-gray-800">
              Recent notifications
            </label>
            <p className="text-xs text-gray-500 mt-1">Last 100 sent.</p>
          </div>
          <button
            type="button"
            onClick={() => loadHistory()}
            disabled={loading}
            className="px-3 h-9 rounded-lg border border-[#086656] text-[#086656] text-sm font-semibold hover:bg-[#086656]/5 disabled:opacity-50 transition-colors"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                <th className="px-6 py-3 whitespace-nowrap">Time</th>
                <th className="px-6 py-3">Type</th>
                <th className="px-6 py-3">Title</th>
                <th className="px-6 py-3">Message</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-gray-400 italic">
                    {loading ? "Loading..." : "No notifications yet."}
                  </td>
                </tr>
              )}

  
{rows.map((row) => {
  const targetPath = NAVIGATION_MAP[row.type];
  return (
    <tr
      key={row.id}
      onClick={() => targetPath && navigate(targetPath)}
      className={`border-t border-gray-100 hover:bg-gray-50/60 transition-colors ${
        targetPath ? "cursor-pointer" : ""
      }`}
    >
      <td className="px-6 py-3 whitespace-nowrap text-gray-600">
        {formatTime(row.createdAt)}
      </td>
      <td className="px-6 py-3 whitespace-nowrap text-gray-700">
        {TYPE_LABELS[row.type] || row.type || "-"}
      </td>
      <td className="px-6 py-3 font-medium text-gray-800">
        {row.title || "-"}
      </td>
      <td className="px-6 py-3 text-gray-600">{row.body || "-"}</td>
      <td className="px-6 py-3">
        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
          row.status === "success"
            ? "bg-green-50 text-[#086656]"
            : "bg-red-50 text-red-600"
        }`}>
          {row.status === "success" ? "Delivered" : "Failed"}
        </span>
      </td>
    </tr>
  );
})}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}