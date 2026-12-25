
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  ChevronRight,
  FileBarChart,
  Coins,
  TrendingUp,
  Wallet,
  ReceiptText,
  FileSignature,
  ChartNoAxesCombined,
  Users,
  CalendarDays,
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarClock,
  PiggyBank,
  FileX,
  Gift,
  ArrowUpRight,
  ShoppingCart,
  Zap,
  CalendarSync,
} from "lucide-react";

// --------------------------------------------------
// REPORT DATA
// --------------------------------------------------

const reportGroups = [
{
  id: "save-gold",
  title: "Save & Sell Order Reports",
  icon: Wallet,
  reports: [
    {
      label: "Save Order Report",
      path: "/reports/save-order",
      icon: PiggyBank,
    },
    {
      label: "Sell Order Report",
      path: "/reports/sell-order",
      icon: TrendingUp,
    },
    {
      label: "Buy Order Report",
      path: "/reports/buy-order-report",
      icon: ShoppingCart,
    },
    {
      label: "SIP Report",
      path: "/reports/sip-order",
      icon: CalendarSync,
    },
  ],
},
{
  id: "sell-gold",
  title: "Chit Reports",
  icon: ChartNoAxesCombined,
  reports: [
    {
      label: "Chit Create Order Report",
      path: "/reports/chit-create-order",
      icon: FileSignature,
    },
    {
      label: "Chit Closing Report",
      path: "/reports/chit-cancel-order",
      icon: FileX,
    },
    {
      label: "Chit PayDue Report",
      path: "/reports/chit-pay-due-report",
      icon: CalendarClock,
    },
    {
      label: "Rewards Report",
      path: "/reports/reward-report",
      icon: Gift,
    },
  ],
},
];

// --------------------------------------------------
// MAIN REPORTS PAGE
// --------------------------------------------------

export default function Reports() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");

  // Search reports dynamically
  const filteredGroups = useMemo(() => {
    const value = search.trim().toLowerCase();

    if (!value) return reportGroups;

    return reportGroups
      .map((group) => ({
        ...group,
        reports: group.reports.filter(
          (report) =>
            report.label.toLowerCase().includes(value) ||
            group.title.toLowerCase().includes(value)
        ),
      }))
      .filter((group) => group.reports.length > 0);
  }, [search]);

  const totalReports = reportGroups.reduce(
    (total, group) => total + group.reports.length,
    0
  );

  const handleReportClick = (path) => {
    navigate(path);
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 p-4 text-slate-800 dark:bg-[#151722] dark:text-slate-100 sm:p-6 lg:p-8">

      <div className="mx-auto w-full max-w-[1600px]">

        {/* HEADER */}
        <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">

          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-100 text-green-800 dark:bg-emerald-900/30 dark:text-emerald-400">
                <FileBarChart size={21} />
              </div>

              <div>
                <h2 className="text-2xl font-bold text-green-800 dark:text-emerald-400 sm:text-3xl">
                  Reports
                </h2>

                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                  View and manage your gold & silver reports
                </p>
              </div>
            </div>
          </div>

          {/* BACK BUTTON */}
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-green-700 hover:bg-green-50 hover:text-green-800 dark:border-slate-600 dark:bg-[#1c1f2b] dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:bg-emerald-900/20"
          >
            <ArrowLeft size={17} />
            Back
          </button>

        </div>

        {/* SEARCH */}
        <div className="mb-7">

          <div className="relative">
            <Search
              size={19}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reports..."
              className="h-12 w-full rounded-lg border border-slate-300 bg-white pl-11 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-green-700 focus:ring-2 focus:ring-green-100 dark:border-slate-600 dark:bg-[#1c1f2b] dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-900/30"
            />
          </div>

        </div>

        {/* REPORT SUMMARY */}
        {/* <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2">

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b]">

            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Save Gold Reports
              </p>

              <p className="mt-1 text-2xl font-bold text-green-800 dark:text-emerald-400">
                {reportGroups[0].reports.length}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-100 text-green-800 dark:bg-emerald-900/30 dark:text-emerald-400">
              <ArrowDownToLine size={22} />
            </div>

          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b]">

            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Sell Gold Reports
              </p>

              <p className="mt-1 text-2xl font-bold text-green-800 dark:text-emerald-400">
                {reportGroups[1].reports.length}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-100 text-green-800 dark:bg-emerald-900/30 dark:text-emerald-400">
              <ArrowUpFromLine size={22} />
            </div>

          </div>

        </div> */}

        {/* REPORT GROUPS */}
        <div className="grid grid-cols-1 gap-x-8 gap-y-8 lg:grid-cols-2">

          {filteredGroups.map((group) => {
            const GroupIcon = group.icon;

            return (
              <section
                key={group.id}
                className="min-w-0"
              >

                {/* GROUP HEADING */}
                <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">

                  <div className="flex items-center gap-2.5">

                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-100 text-green-800 dark:bg-emerald-900/30 dark:text-emerald-400">
                      <GroupIcon size={17} />
                    </div>

                    <h3 className="text-base font-bold text-green-800 dark:text-emerald-400">
                      {group.title}
                    </h3>

                  </div>

                  <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800 dark:bg-emerald-900/30 dark:text-emerald-400">
                    {group.reports.length} Reports
                  </span>

                </div>

                {/* REPORT ITEMS */}
                <div className="divide-y divide-slate-100 dark:divide-slate-700/70">

                  {group.reports.map((report, index) => {
                    const ReportIcon = report.icon;

                    return (
                      <button
                        key={report.path}
                        type="button"
                        onClick={() => handleReportClick(report.path)}
                        className="group flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left transition hover:bg-green-50 dark:hover:bg-emerald-900/10 sm:px-3"
                      >

                        {/* NUMBER */}
                        <span className="w-5 shrink-0 text-sm text-slate-400">
                          {index + 1}.
                        </span>

                        {/* ICON */}
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition group-hover:bg-green-100 group-hover:text-green-800 dark:bg-[#252938] dark:text-slate-400 dark:group-hover:bg-emerald-900/30 dark:group-hover:text-emerald-400">
                          <ReportIcon size={16} />
                        </span>

                        {/* REPORT NAME */}
                        <span className="min-w-0 flex-1 text-sm font-medium text-slate-700 transition group-hover:text-green-800 dark:text-slate-300 dark:group-hover:text-emerald-400">
                          {report.label}
                        </span>

                        {/* ARROW */}
                        <ChevronRight
                          size={18}
                          className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-green-800 dark:group-hover:text-emerald-400"
                        />

                      </button>
                    );
                  })}

                </div>

              </section>
            );
          })}

        </div>

        {/* EMPTY SEARCH RESULT */}
        {filteredGroups.length === 0 && (
          <div className="flex min-h-[250px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-[#1c1f2b]">

            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-[#252938]">
              <Search size={25} />
            </div>

            <h3 className="text-base font-semibold text-slate-700 dark:text-slate-200">
              No Reports Found
            </h3>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              No reports match "{search}"
            </p>

            <button
              type="button"
              onClick={() => setSearch("")}
              className="mt-4 text-sm font-semibold text-green-800 hover:underline dark:text-emerald-400"
            >
              Clear Search
            </button>

          </div>
        )}

        {/* FOOTER */}
        <div className="mt-8 border-t border-slate-200 pt-4 dark:border-slate-700">
          <p className="text-center text-xs text-slate-400">
            Total {totalReports} available reports
          </p>
        </div>

      </div>
    </div>
  );
}
