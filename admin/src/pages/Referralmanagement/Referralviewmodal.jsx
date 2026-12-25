import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";


// import { useEffect, useState } from "react";
// import { useNavigate } from "react-router-dom";
// import { X } from "lucide-react";
// import { toast } from "sonner";
// import { GetbaseUrl_Url } from "../../api/Urls";

// const money = (v) =>
//   new Intl.NumberFormat("en-IN", {
//     style: "currency",
//     currency: "INR",
//     maximumFractionDigits: 2,
//   }).format(Number(v) || 0);

// const fmtDate = (v) =>
//   v
//     ? new Date(v).toLocaleDateString("en-GB", {
//         day: "2-digit",
//         month: "short",
//         year: "numeric",
//       })
//     : "-";

// const th =
//   "px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500 dark:text-slate-400";
// const thR = `${th} !text-right`;
// const td = "px-4 py-3 text-sm text-slate-700 dark:text-slate-300";
// const tdR = `${td} text-right`;

// // Feature badge renderer (Registration, Digi Gold/Silver, Chit, E-Commerce)
// const renderFeatureBadge = (feature = "register") => {
//   const map = {
//     register: {
//       label: "Registration",
//       cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800",
//     },
//     save: {
//       label: "Digi Gold / Silver",
//       cls: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
//     },
//     chit: {
//       label: "Chit Scheme",
//       cls: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800",
//     },
//     buy: {
//       label: "E-Commerce",
//       cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
//     },
//   };

//   const c = map[feature?.toLowerCase()] || {
//     label: feature || "Registration",
//     cls: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
//   };

//   return (
//     <span
//       key={c.label}
//       className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${c.cls}`}
//     >
//       {c.label}
//     </span>
//   );
// };

// export default function ReferralViewModal({
//   customer,
//   initialLevel = 1,
//   onClose,
// }) {
//   const navigate = useNavigate();
//   const [tab, setTab] = useState(initialLevel);
//   const [loading, setLoading] = useState(true);
//   const [levels, setLevels] = useState([]); // [{ level, rows: [...] }]

//   useEffect(() => {
//     let cancelled = false;

//     const load = async () => {
//       const token = localStorage.getItem("token");
//       if (!token) {
//         toast.error("Your session has expired. Please log in again.");
//         localStorage.clear();
//         navigate("/login");
//         return;
//       }
//       setLoading(true);
//       try {
//         const res = await fetch(GetbaseUrl_Url("referee-details"), {
//           method: "POST",
//           headers: {
//             "Content-Type": "application/json",
//             Authorization: `Bearer ${token}`,
//           },
//           body: JSON.stringify({ customerId: customer.id }),
//         });
//         const data = await res.json();
//         if (cancelled) return;
//         if (data.success) {
//           const list = data.data.levels || [];
//           setLevels(list);
//           // if the clicked level is missing, fall back to the first available one
//           setTab((t) =>
//             list.some((l) => l.level === t) ? t : (list[0]?.level ?? t),
//           );
//         } else {
//           toast.error(data.message || "Failed to load referral details");
//         }
//       } catch (err) {
//         console.error("Referral details error:", err);
//         if (!cancelled) toast.error("Failed to load referral details");
//       } finally {
//         if (!cancelled) setLoading(false);
//       }
//     };

//     load();
//     return () => {
//       cancelled = true;
//     };
//   }, [customer.id]);

//   // Close on Esc
//   useEffect(() => {
//     const onKey = (e) => e.key === "Escape" && onClose();
//     document.addEventListener("keydown", onKey);
//     return () => document.removeEventListener("keydown", onKey);
//   }, [onClose]);

//   const rows = levels.find((l) => l.level === tab)?.rows || [];

//   // Total bonus earned from this specific level
//   const totalLevelBonus = rows.reduce(
//     (n, r) => n + (Number(r.bonusReceived ?? r.bonusAmount ?? r.totalAmount) || 0),
//     0
//   );

//   return (
//     <div
//       className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
//       onClick={onClose}
//     >
//       <div
//         className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-[#151722]"
//         onClick={(e) => e.stopPropagation()}
//       >
//         {/* Header */}
//         <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-700">
//           <div>
//             <h3 className="text-xl font-bold text-green-800 dark:text-emerald-400">
//               Referral Details
//             </h3>
//             <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
//               {customer.fullName || "-"} · {customer.custId || "-"} ·{" "}
//               {customer.mobile || "-"}
//             </p>
//           </div>
//           <button
//             onClick={onClose}
//             className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
//             title="Close"
//           >
//             <X size={18} />
//           </button>
//         </div>

//         {/* Customer overall amount summary */}
//         <div className="grid grid-cols-3 gap-3 px-6 pt-4">
//           <div className="rounded-lg bg-slate-50 p-3 dark:bg-[#1c1f2b]">
//             <p className="text-xs text-slate-500 dark:text-slate-400">
//               Total Bonus Earned
//             </p>
//             <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
//               {money(customer.totalAmount)}
//             </p>
//           </div>
//           <div className="rounded-lg bg-slate-50 p-3 dark:bg-[#1c1f2b]">
//             <p className="text-xs text-slate-500 dark:text-slate-400">
//               Used Amount
//             </p>
//             <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
//               {money(customer.usedAmount)}
//             </p>
//           </div>
//           <div className="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/30">
//             <p className="text-xs text-emerald-700 dark:text-emerald-400">
//               Balance Amount
//             </p>
//             <p className="text-base font-semibold text-emerald-700 dark:text-emerald-400">
//               {money(customer.balanceAmount)}
//             </p>
//           </div>
//         </div>

//         {/* Level tabs */}
//         <div className="flex gap-1 overflow-x-auto px-6 pt-4">
//           {levels.map((l) => (
//             <button
//               key={l.level}
//               onClick={() => setTab(l.level)}
//               className={`whitespace-nowrap rounded-t-lg border-b-2 px-4 py-2 text-sm font-medium transition ${
//                 tab === l.level
//                   ? "border-green-700 text-green-800 dark:border-emerald-400 dark:text-emerald-400 font-semibold"
//                   : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
//               }`}
//             >
//               Level {l.level} ({l.rows.length})
//             </button>
//           ))}
//         </div>

//         {/* Body */}
//         <div className="flex-1 overflow-auto border-t border-slate-200 dark:border-slate-700">
//           {loading ? (
//             <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
//               Loading...
//             </p>
//           ) : rows.length === 0 ? (
//             <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
//               No referees found under Level {tab}
//             </p>
//           ) : (
//             <table className="w-full">
//               <thead className="sticky top-0 bg-gray-50 dark:bg-[#1c1f2b]">
//                 <tr>
//                   <th className={th}>S.No</th>
//                   <th className={th}>Cust ID</th>
//                   <th className={th}>Full Name</th>
//                   <th className={th}>Mobile Number</th>
//                   <th className={th}>Referred By</th>
//                   <th className={th}>Joined On</th>
//                   <th className={th}>Bonus Feature</th>
//                   <th className={thR}>Bonus Received</th>
//                 </tr>
//               </thead>
//               <tbody>
//                 {rows.map((u, i) => {
//                   const bonusVal =
//                     u.bonusReceived ?? u.bonusAmount ?? u.totalAmount ?? 0;
//                   const featureList = Array.isArray(u.features)
//                     ? u.features
//                     : [u.feature || u.orderType || "register"];

//                   return (
//                     <tr
//                       key={u.id || i}
//                       className="border-t border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#1c1f2b]"
//                     >
//                       <td className={td}>{i + 1}</td>
//                       <td className={`${td} font-medium`}>{u.custId || "-"}</td>
//                       <td className={td}>{u.fullName || "-"}</td>
//                       <td className={`${td} whitespace-nowrap`}>
//                         {u.mobile || "-"}
//                       </td>
//                       <td className={td}>{u.referredBy || "-"}</td>
//                       <td className={`${td} whitespace-nowrap`}>
//                         {fmtDate(u.joinedOn || u.created)}
//                       </td>
//                       {/* Features Badges: Registration, Digi Gold, Chit, etc. */}
//                       <td className={td}>
//                         <div className="flex flex-wrap gap-1">
//                           {featureList.map((f, idx) => (
//                             <span key={idx}>{renderFeatureBadge(f)}</span>
//                           ))}
//                         </div>
//                       </td>
//                       {/* Exact Bonus Received from this friend */}
//                       <td
//                         className={`${tdR} font-bold text-emerald-600 dark:text-emerald-400`}
//                       >
//                         {money(bonusVal)}
//                       </td>
//                     </tr>
//                   );
//                 })}
//               </tbody>
//               <tfoot className="border-t-2 border-slate-200 bg-gray-50 dark:border-slate-700 dark:bg-[#1c1f2b]">
//                 <tr>
//                   <td colSpan={7} className={`${td} font-semibold`}>
//                     Level {tab} Total Bonus Received
//                   </td>
//                   <td
//                     className={`${tdR} font-bold text-emerald-600 dark:text-emerald-400`}
//                   >
//                     {money(totalLevelBonus)}
//                   </td>
//                 </tr>
//               </tfoot>
//             </table>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// }


import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";

const money = (v) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(v) || 0);

const fmtDate = (v) =>
  formatSystemDate(v, "-");

const th =
  "px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500 dark:text-slate-400";
const thR = `${th} !text-right`;
const td = "px-4 py-3 text-sm text-slate-700 dark:text-slate-300";
const tdR = `${td} text-right`;

// Distinct styling for each individual feature
const renderFeatureBadge = (featureKey, featureLabel) => {
  const key = String(featureKey || "").toLowerCase();

  const styles = {
    register:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800",
    digi_gold:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
    digi_silver:
      "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600",
    ecommerce:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
    buy:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
    chit:
      "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800",
  };

  const badgeClass =
    styles[key] ||
    "bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700";

  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeClass}`}
    >
      {featureLabel || "Registration"}
    </span>
  );
};

export default function ReferralViewModal({
  customer,
  initialLevel = 1,
  onClose,
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState(initialLevel);
  const [loading, setLoading] = useState(true);
  const [levels, setLevels] = useState([]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Your session has expired. Please log in again.");
        localStorage.clear();
        navigate("/login");
        return;
      }

      setLoading(true);
      try {
        const res = await fetch(GetbaseUrl_Url("referee-details"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ customerId: customer.id }),
        });

        const data = await res.json();
        if (cancelled) return;

        if (data.success) {
          const list = data.data?.levels || [];
          setLevels(list);

          // Keep selected tab if it exists, otherwise fall back to first level
          setTab((currentTab) =>
            list.some((l) => l.level === currentTab)
              ? currentTab
              : (list[0]?.level ?? 1)
          );
        } else {
          toast.error(data.message || "Failed to load referral details");
        }
      } catch (err) {
        console.error("Referral details error:", err);
        if (!cancelled) toast.error("Failed to load referral details");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (customer?.id) {
      load();
    }

    return () => {
      cancelled = true;
    };
  }, [customer?.id, navigate]);

  // Close on Escape key
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const activeLevelData = levels.find((l) => l.level === tab);
  const rows = activeLevelData?.rows || [];
  const totalLevelBonus = activeLevelData?.totalBonus ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-[#151722]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-700">
          <div>
            <h3 className="text-xl font-bold text-green-800 dark:text-emerald-400">
              Referral Details
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {customer.fullName || "-"} · {customer.custId || "-"} ·{" "}
              {formatPhoneNumber(customer, "-")}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Customer Amount Summary */}
        <div className="grid grid-cols-3 gap-3 px-6 pt-4">
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-[#1c1f2b]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total Bonus Earned
            </p>
            <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
              {money(customer.totalAmount)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-[#1c1f2b]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Used Amount
            </p>
            <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
              {money(customer.usedAmount)}
            </p>
          </div>
          <div className="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/30">
            <p className="text-xs text-emerald-700 dark:text-emerald-400">
              Balance Amount
            </p>
            <p className="text-base font-semibold text-emerald-700 dark:text-emerald-400">
              {money(customer.balanceAmount)}
            </p>
          </div>
        </div>

        {/* Level Tabs: Shows referee count e.g. "Level 1 (1)", "Level 2 (1)" */}
        <div className="flex gap-1 overflow-x-auto px-6 pt-4">
          {levels.map((l) => (
            <button
              key={l.level}
              onClick={() => setTab(l.level)}
              className={`whitespace-nowrap rounded-t-lg border-b-2 px-4 py-2 text-sm font-medium transition ${
                tab === l.level
                  ? "border-green-700 font-semibold text-green-800 dark:border-emerald-400 dark:text-emerald-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              Level {l.level} ({l.totalReferees ?? l.rows?.length ?? 0})
            </button>
          ))}
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-auto border-t border-slate-200 dark:border-slate-700">
          {loading ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading...
            </p>
          ) : rows.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No referees found under Level {tab}
            </p>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0 bg-gray-50 dark:bg-[#1c1f2b]">
                <tr>
                  <th className={th}>S.No</th>
                  <th className={th}>Cust ID</th>
                  <th className={th}>Full Name</th>
                  <th className={th}>Mobile Number</th>
                  <th className={th}>Referred By</th>
                  <th className={th}>Joined On</th>
                  <th className={th}>Bonus Feature</th>
                  <th className={thR}>Bonus Received</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr
                    key={row.txnId ? `txn-${row.txnId}` : `user-${row.id}-${i}`}
                    className="border-t border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                  >
                    <td className={td}>{i + 1}</td>
                    <td className={`${td} font-medium`}>{row.custId || "-"}</td>
                    <td className={td}>{row.fullName || "-"}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {formatPhoneNumber(row, "-")}
                    </td>
                    <td className={td}>{row.referredBy || "-"}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {fmtDate(row.joinedOn)}
                    </td>
                    <td className={td}>
                      {renderFeatureBadge(row.featureKey, row.feature)}
                    </td>
                    <td
                      className={`${tdR} font-bold text-slate-800 dark:text-slate-100`}
                    >
                      {money(row.bonusReceived)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-gray-50 dark:border-slate-700 dark:bg-[#1c1f2b]">
                <tr>
                  <td colSpan={7} className={`${td} font-semibold`}>
                    Level {tab} Total Bonus Received
                  </td>
                  <td
                    className={`${tdR} font-bold text-slate-900 dark:text-white`}
                  >
                    {money(totalLevelBonus)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}