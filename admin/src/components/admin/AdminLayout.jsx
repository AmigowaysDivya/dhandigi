
// import { useState } from "react";
// import { Outlet, Navigate, useLocation, useNavigate } from "react-router-dom";
// import { Coins, Receipt, CalendarCheck } from "lucide-react";
// import AdminSidebar from "./AdminSidebar.jsx";
// import TopNav from "./TopNav.jsx";
// import { useSessionGuard } from "../../hooks/useSessionGuard.ts";

// const getStoredUser = () => {
//   try {
//     return JSON.parse(localStorage.getItem("user") || "{}");
//   } catch {
//     return {};
//   }
// };

// // Pages every logged-in employee may open, even if not ticked in the role.
// // Add routes like "/profile" here if employees need them.
// const ALWAYS_ALLOWED = [];

// // Billing-app pages that belong to the HRMS tab (used for employee permissions)
// const HRMS_PATHS = [
//   "/billing-panel/admin/kas-employee",
//   "/billing-panel/admin/attendance/attendance-settings",
//   "/billing-panel/admin/attendance-dashboard",
//   "/billing-panel/admin/attendance/payroll",
//   "/billing-panel/admin/manage-employees/shifts-schedule",
//   "/billing-panel/admin/employee-branch-attendance/employee-punchin-logs",
//   "/billing-panel/admin/leaves",
//   "/billing-panel/admin/leave-settings",
//   "/billing-panel/admin/leave-permission-report",
//   "/billing-panel/admin/policy-management",
//   "/billing-panel/admin/trainingMaterial",
//   "/billing-panel/admin/incentives",
//   "/billing-panel/admin/employee-day-location",
//   "/billing-panel/admin/location-tracking",
//   "/billing-panel/admin/employee-location-report",
// ];

// const MODULES = [
//   { key: "digigold", label: "DigiGold", icon: Coins, home: "/" },
//   {
//     key: "billing",
//     label: "Billing",
//     icon: Receipt,
//     home: "/billing-panel/admin",
//   },
//   {
//     key: "hrms",
//     label: "HRMS",
//     icon: CalendarCheck,
//     home: "/billing-panel/admin/attendance-dashboard",
//   },
// ];

// const isBillingPath = (path = "") =>
//   path === "/billing-panel" || path.startsWith("/billing-panel/");

// // Which tab a menu path belongs to
// const panelOfPath = (path = "") => {
//   if (!isBillingPath(path)) return "digigold";
//   return HRMS_PATHS.includes(path) ? "hrms" : "billing";
// };

// export default function AdminLayout() {
//   const [collapsed, setCollapsed] = useState(false);
//   const [mobileOpen, setMobileOpen] = useState(false);
//   const location = useLocation();
//   const navigate = useNavigate();
//   useSessionGuard();

//   const user = getStoredUser();
//   const isEmployee = user.user_type === "employee";
//   const allowed = (user.sidebar || []).filter((p) => p && p !== "#");
//   const isSupportChatPage = location.pathname === "/support-chat";

//   // HRMS and Billing share the billing app; "?panel=hrms" tells them apart
//   const panelParam = new URLSearchParams(location.search).get("panel");
//   const activeModule = isBillingPath(location.pathname)
//     ? panelParam === "hrms"
//       ? "hrms"
//       : "billing"
//     : "digigold";

//   if (isEmployee) {
//     const path = location.pathname;

//     const matches = (p) =>
//       p === "/" ? path === "/" : path === p || path.startsWith(p + "/");

//     const ok = [...allowed, ...ALWAYS_ALLOWED].some(matches);

//     if (!ok) {
//       const first = allowed[0];
//       if (first && first !== path) {
//         return <Navigate to={first} replace />;
//       }
//       return (
//         <div className="p-6 text-sm">
//           You do not have access to any page. Contact an administrator.
//         </div>
//       );
//     }
//   }

//   // Employees only see the tabs they have permission for
//   const visibleModules = isEmployee
//     ? MODULES.filter((m) => allowed.some((p) => panelOfPath(p) === m.key))
//     : MODULES;

//   const goTo = (key, path) =>
//     navigate(key === "hrms" ? `${path}?panel=hrms` : path);

//   const switchModule = ({ key, home }) => {
//     if (key === activeModule) return;
//     setMobileOpen(false);
//     if (!isEmployee || allowed.includes(home)) return goTo(key, home);
//     goTo(key, allowed.find((p) => panelOfPath(p) === key));
//   };

//   // Top strip (used by the Billing / HRMS panels)
//   const tabsBar = visibleModules.length > 1 && (
//     <nav className="shrink-0 flex items-center gap-1.5 border-b border-sidebar-border bg-background px-3 py-1.5">
//       {visibleModules.map((m) => {
//         const Icon = m.icon;
//         const active = activeModule === m.key;
//         return (
//           <button
//             key={m.key}
//             type="button"
//             onClick={() => switchModule(m)}
//             className={`flex items-center gap-2 rounded-md border px-5 py-1.5 text-xs font-semibold transition-colors ${active
//               ? "bg-primary/10 text-primary border-primary/30"
//               : "bg-secondary text-muted-foreground border-border hover:text-foreground"
//               }`}
//           >
//             <Icon className="w-4 h-4" />
//             {m.label}
//           </button>
//         );
//       })}
//     </nav>
//   );

//   // Tabs inside the DigiGold sidebar (below the logo, above the filter box)
//   const sidebarTabs =
//     visibleModules.length > 1
//       ? (collapsed) => (
//         <div className={collapsed ? "flex flex-col gap-1.5" : "flex gap-1.5"}>
//           {visibleModules.map((m) => {
//             const Icon = m.icon;
//             const active = activeModule === m.key;
//             return (
//               <button
//                 key={m.key}
//                 type="button"
//                 title={m.label}
//                 onClick={() => switchModule(m)}
//                 className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border py-1.5 text-[11px] font-semibold transition-colors ${active
//                   ? "bg-primary/10 text-primary border-primary/30"
//                   : "bg-secondary text-muted-foreground border-border hover:text-foreground"
//                   }`}
//               >
//                 <Icon className="w-3.5 h-3.5 shrink-0" />
//                 {!collapsed && m.label}
//               </button>
//             );
//           })}
//         </div>
//       )
//       : undefined;

//   return (
//     <div
//       className={`h-dvh bg-background flex overflow-clip ${activeModule === "digigold" ? "" : "flex-col"
//         }`}
//     >
//       {activeModule === "digigold" ? (
//         /* DIGIGOLD PANEL */
//         <div className="min-w-0 min-h-0 flex-1 flex overflow-clip">
//           {/* 1. MOBILE OVERLAY */}
//           {mobileOpen && (
//             <div
//               className="fixed inset-0 bg-black/50 z-40 md:hidden transition-opacity"
//               onClick={() => setMobileOpen(false)}
//             />
//           )}

//           {/* 2. SIDEBAR */}
//           <div
//             className={`
//               fixed inset-y-0 left-0 z-50 h-full transition-transform duration-300 transform
//               md:relative md:translate-x-0
//               ${mobileOpen ? "translate-x-0" : "-translate-x-full"}
//             `}
//           >
//             <AdminSidebar
//               collapsed={collapsed}
//               setCollapsed={setCollapsed}
//               setMobileOpen={setMobileOpen}
//               tabs={sidebarTabs}
//             />
//           </div>

//           {/* 3. MAIN CONTENT AREA */}
//           <div className="flex-1 flex flex-col min-w-0 h-full overflow-clip">
//             <TopNav setMobileOpen={setMobileOpen} />

//             <main
//               className={`min-h-0 flex-1 ${isSupportChatPage ? "overflow-hidden" : "overflow-y-auto p-4 md:p-6"
//                 }`}
//             >
//               <Outlet />
//             </main>
//           </div>
//         </div>
//       ) : (
//         /* BILLING or HRMS PANEL: the billing app only */
//         <>
//           {tabsBar}
//           <main className="min-w-0 min-h-0 flex-1 overflow-hidden">
//             <Outlet />
//           </main>
//         </>
//       )}
//     </div>
//   );
// }



import { useState } from "react";
import { Outlet, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Coins, Receipt, CalendarCheck } from "lucide-react";
import AdminSidebar from "./AdminSidebar.jsx";
import TopNav from "./TopNav.jsx";
import { useSessionGuard } from "../../hooks/useSessionGuard.ts";

const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    return {};
  }
};

// Pages every logged-in employee may open, even if not ticked in the role.
const ALWAYS_ALLOWED = [];

// Billing-app pages that belong to the HRMS tab (used for employee permissions)
const HRMS_PATHS = [
  "/billing-panel/admin/kas-employee",
  "/billing-panel/admin/attendance/attendance-settings",
  "/billing-panel/admin/attendance-dashboard",
  "/billing-panel/admin/attendance/payroll",
  "/billing-panel/admin/manage-employees/shifts-schedule",
  "/billing-panel/admin/employee-branch-attendance/employee-punchin-logs",
  "/billing-panel/admin/leaves",
  "/billing-panel/admin/leave-settings",
  "/billing-panel/admin/leave-permission-report",
  "/billing-panel/admin/policy-management",
  "/billing-panel/admin/trainingMaterial",
  "/billing-panel/admin/incentives",
  "/billing-panel/admin/employee-day-location",
  "/billing-panel/admin/location-tracking",
  "/billing-panel/admin/employee-location-report",
];

const MODULES = [
  { key: "digigold", label: "DigiGold", icon: Coins, home: "/" },
  {
    key: "billing",
    label: "Billing",
    icon: Receipt,
    home: "/billing-panel/admin",
  },
  {
    key: "hrms",
    label: "HRMS",
    icon: CalendarCheck,
    home: "/billing-panel/admin/attendance-dashboard",
  },
];

const isBillingPath = (path = "") =>
  path === "/billing-panel" || path.startsWith("/billing-panel/");

// Which tab a menu path belongs to
const panelOfPath = (path = "") => {
  if (!isBillingPath(path)) return "digigold";
  return HRMS_PATHS.includes(path) ? "hrms" : "billing";
};

export default function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useSessionGuard();

  const user = getStoredUser();
  const isEmployee = user.user_type === "employee";
  const allowed = (user.sidebar || []).filter((p) => p && p !== "#");
  const isSupportChatPage = location.pathname === "/support-chat";

  // HRMS and Billing share the billing app; "?panel=hrms" tells them apart
  const panelParam = new URLSearchParams(location.search).get("panel");
  const activeModule = isBillingPath(location.pathname)
    ? panelParam === "hrms"
      ? "hrms"
      : "billing"
    : "digigold";

  if (isEmployee) {
    const path = location.pathname;

    const matches = (p) =>
      p === "/" ? path === "/" : path === p || path.startsWith(p + "/");

    const isBillingEmployee =
      user.id?.startsWith("billing:") || Boolean(user.permissions);

    const ok =
      (isBillingEmployee && isBillingPath(path)) ||
      [...allowed, ...ALWAYS_ALLOWED].some(matches);

    if (!ok) {
      const first = allowed[0];
      if (first && first !== path) {
        return <Navigate to={first} replace />;
      }
      return (
        <div className="p-6 text-sm">
          You do not have access to any page. Contact an administrator.
        </div>
      );
    }
  }

  // Employees only see the tabs they have permission for
  const visibleModules = isEmployee
    ? MODULES.filter((m) => allowed.some((p) => panelOfPath(p) === m.key))
    : MODULES;

  const goTo = (key, path) =>
    navigate(key === "hrms" ? `${path}?panel=hrms` : path);

  const switchModule = ({ key, home }) => {
    if (key === activeModule) return;
    setMobileOpen(false);
    if (!isEmployee || allowed.includes(home)) return goTo(key, home);
    goTo(key, allowed.find((p) => panelOfPath(p) === key));
  };

  // Tabs inside the sidebar (below the logo, above the filter box)
  const sidebarTabs =
    visibleModules.length > 1
      ? (collapsed) => (
        <div className={collapsed ? "flex flex-col gap-1.5" : "flex gap-1.5"}>
          {visibleModules.map((m) => {
            const Icon = m.icon;
            const active = activeModule === m.key;
            return (
              <button
                key={m.key}
                type="button"
                title={m.label}
                onClick={() => switchModule(m)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border py-1.5 text-[11px] font-semibold transition-colors ${active
                  ? "bg-primary/10 text-primary border-primary/30"
                  : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                  }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {!collapsed && m.label}
              </button>
            );
          })}
        </div>
      )
      : undefined;

  return (
    <div className="h-dvh bg-background flex overflow-clip">
      {/* 1. MOBILE OVERLAY */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden transition-opacity"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* 2. SIDEBAR (always visible, including on /billing-panel/*) */}
      <div
        className={`
          fixed inset-y-0 left-0 z-50 h-full transition-transform duration-300 transform
          md:relative md:translate-x-0
          ${mobileOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        <AdminSidebar
          collapsed={collapsed}
          setCollapsed={setCollapsed}
          setMobileOpen={setMobileOpen}
          tabs={sidebarTabs}
        />
      </div>

      {/* 3. MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-clip">
        <TopNav setMobileOpen={setMobileOpen} />

        <main
          className={`min-h-0 flex-1 ${activeModule !== "digigold" || isSupportChatPage
            ? "overflow-hidden"
            : "overflow-y-auto p-4 md:p-6"
            }`}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}