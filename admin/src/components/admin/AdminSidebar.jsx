// import { useState, useRef, useEffect } from "react";
// import { useLocation, Link } from "react-router-dom";
// import {
//   LayoutDashboard,
//   ChevronLeft,
//   ChevronRight,
//   Shield,
//   LogOut,
//   Settings,
//   UserCog,
//   CalendarCheck,
//   Coins,
//   PiggyBank,
//   Receipt,
//   Landmark,
//   HandCoins,
//   Bell,
//   BadgePercent,
//   UserPlus,
//   BarChart3,
//   Newspaper,
//   LayoutPanelLeft,
//   HelpCircle,
//   List,
//   Files,
//   FileUp,
//   Users,
//   Settings2,
//   CalendarClock,
//   MapPin,
//   Fingerprint,
//   ClipboardList,
//   CalendarMinus,
//   ScrollText,
//   GraduationCap,
//   Award,
//   MessageCircle,
//   X,
//   ChevronDown,
//   Search,
// } from "lucide-react";
// import logo from "./assets/favicon.png";

// import { GetbaseUrl_Url } from "../../api/Urls";
// import { getDeviceDiagnosticsInfo } from "../../utils/deviceInfo";

// export const navItems = [
//   // 1. Dashboard
//   { label: "Dashboard", icon: LayoutDashboard, path: "/" },

//   // 2. Admin Management (Cron Jobs now lives here)
//   {
//     label: "Admin Management",
//     icon: Settings,
//     path: "#",
//     children: [
//       { label: "Change Password", path: "/change-password" },
//       { label: "Site Settings", path: "/site-settings" },
//       { label: "Post Payment Adjustment", path: "/post-payment-adjustment" },
//       { label: "Payment Gateway", path: "/payment-gateway" },
//       { label: "Verify Transactions", path: "/verify-transactions" },
//       { label: "Interest Setting", path: "/interest-setting" },
//       { label: "Metal's Other Charges", path: "/metal-other-charges" },
//       { label: "Purity Management", path: "/purity-management" },
//       { label: "Referral Setting", path: "/referral-setting" },
//       { label: "Partial Payment Setting", path: "/partial-payment-settings" },
//       { label: "Redeem Setting", path: "/redeem-settings" },
//       { label: "Payment Due Alert Settings", path: "/payment-alert-due" },
//       { label: "Set Withdrawal Limit", path: "/withdrawal-settings" },
//       { label: "KYC Restriction", path: "/kyc-restriction" },
//       { label: "Bank Account Management", path: "/pos-management" },
//       { label: "Review Management", path: "/review-management" },
//       { label: "Invoice and Prefix Management", path: "/invoice-and-prefix" },
//       { label: "Test Account Management", path: "/test-account" },
//       { label: "Signature Management", path: "/signature-management" },
//       { label: "Cron Jobs", path: "/cron-settings" },
//     ],
//   },

//   // 3. Customer Management
//   {
//     label: "Customer Management",
//     icon: Users,
//     path: "#",
//     children: [
//       { label: "Customers", path: "/customers" },
//       { label: "Kyc verification", path: "/kyc-verify" },
//       { label: "User Status settings", path: "/user-status-settings" },
//       { label: "Customer Ledger", path: "/customer-ledger" },
//       { label: "Reports", path: "/reports" },
//     ],
//   },

//   // Bulk Upload
//   {
//     label: "Bulk Upload",
//     icon: Files,
//     path: "#",
//     children: [
//       {
//         label: "Customer Bulk Upload",
//         path: "/customer-bulk-upload",
//         icon: FileUp,
//       },
//       {
//         label: "Chit Order Bulk Upload",
//         path: "/chit-order-upload",
//         icon: FileUp,
//       },
//       {
//         label: "Chit Transactions Bulk Upload ",
//         path: "/chit-transaction-upload",
//         icon: FileUp,
//       },
//     ],
//   },

//   // 4. Digigold Management
//   {
//     label: "Digigold Management",
//     icon: Coins,
//     path: "#",
//     children: [
//       { label: "DigiGold Dashboard", path: "/digigold-dashboard" },
//       { label: "Plan Management", path: "/digigold-plan" },
//       { label: "Save/Sip Create Order", path: "/digigold-new-order" },
//       { label: "Sell Create Order", path: "/digigold-sell-create-order" },
//       { label: "Save Order", path: "/digigold-saveorder" },
//       { label: "Sip Order", path: "/digigold-siporder" },
//       { label: "Sell Order", path: "/digigold-sellorder" },
//       { label: "Buy Order", path: "/digigold-buyorder" },
//       { label: "Special Bonus Setting", path: "/digi-special-bonus" },
//     ],
//   },

//   // 5. Chit Management
//   {
//     label: "Chit Management",
//     icon: PiggyBank,
//     path: "#",
//     children: [
//       { label: "Chit Dashboard", path: "/chit-dashboard" },
//       { label: "Chit List", path: "/chit-list" },
//       { label: "Pay Due", path: "/chit-due" },
//       { label: "Scheme List", path: "/chit-scheme-list" },
//       { label: "Gift List", path: "/chit-gift-list" },
//       { label: "Offer Product", path: "/chit-offer-product" },
//       { label: "Closing Request", path: "/chit-closing-request" },
//     ],
//   },

//   // 6. Billing Management
//   {
//     label: "Billing Management",
//     icon: Receipt,
//     path: "#",
//     children: [
//       { label: "Dashboard", path: "/billing-panel/admin" },
//       {
//         label: "Site Settings",
//         path: "/billing-panel/admin/admin-sitesettings",
//       },
//       {
//         label: "Metal Rates",
//         path: "/billing-panel/admin/app-rate-entry",
//       },
//       {
//         label: "Rate Entry Form",
//         path: "/billing-panel/admin/rate-entry/rate-entry-settings",
//       },
//       { label: "Rate Entry View", path: "/billing-panel/admin/rate-entry" },
//       {
//         label: "Rate Entry History",
//         path: "/billing-panel/admin/rate-entry/rate-entry-history",
//       },
//       {
//         label: "Rate Report View",
//         path: "/billing-panel/admin/rate-analysing-report",
//       },
//       {
//         icon: Settings2,
//         label: "Attendance Sheet",
//         path: "/billing-panel/admin/attendance/attendance-settings",
//       },
//       {
//         label: "Employee Master",
//         icon: List,
//         path: "/billing-panel/admin/kas-employee",
//       },
//       {
//         label: "Attendance Overview & Details",
//         path: "/billing-panel/admin/attendance-dashboard",
//       },
//       {
//         label: "Generate Payroll",
//         path: "/billing-panel/admin/attendance/payroll",
//       },
//       {
//         label: "Shifts & Schedule",
//         path: "/billing-panel/admin/manage-employees/shifts-schedule",
//       },
//       {
//         label: "Punchin Logs",
//         path: "/billing-panel/admin/employee-branch-attendance/employee-punchin-logs",
//       },
//       { label: "Applied Leave", path: "/billing-panel/admin/leaves" },
//       { label: "Leave Settings", path: "/billing-panel/admin/leave-settings" },
//       {
//         label: "Form Q Report",
//         path: "/billing-panel/admin/leave-permission-report",
//       },
//       { label: "Policy", path: "/billing-panel/admin/policy-management" },
//       {
//         label: "Training Material",
//         path: "/billing-panel/admin/trainingMaterial",
//       },
//       { label: "Incentives", path: "/billing-panel/admin/incentives" },
//       {
//         label: "Collection Staff Location",
//         path: "/billing-panel/admin/employee-day-location",
//       },
//       {
//         label: "Location Tracking",
//         path: "/billing-panel/admin/location-tracking",
//       },
//       {
//         label: "Travel Allowance Report",
//         path: "/billing-panel/admin/employee-location-report",
//       },
//       {
//         label: "Customer Ledger",
//         path: "/billing-panel/admin/customers/customers-list",
//       },
//       { label: "Supplier Ledger", path: "/billing-panel/admin/vendorlist" },
//       {
//         label: "Other Charges Ledger",
//         path: "/billing-panel/admin/other-charges",
//       },
//       {
//         label: "Purchase - Weight Based",
//         path: "/billing-panel/admin/jewel-purchase-entry/weight-based-list",
//       },
//       {
//         label: "Purchase - Rate Based",
//         path: "/billing-panel/admin/jewel-purchase-entry/rate-based-list",
//       },
//       {
//         label: "Supplier Payment",
//         path: "/billing-panel/admin/jewel-purchase-entry/purchase-payment-list",
//       },
//       {
//         label: "Supplier Outstanding",
//         path: "/billing-panel/admin/jewel-purchase-entry/payment-supplier-report",
//       },
//       {
//         label: "Supplier Receipt",
//         path: "/billing-panel/admin/supplier-receipt",
//       },
//       {
//         label: "Purchase Returns",
//         path: "/billing-panel/admin/jewel-purchase-return",
//       },
//       { label: "Weight Based Tagging", path: "/billing-panel/admin/tagging" },
//       {
//         label: "Rate Based Tagging",
//         path: "/billing-panel/admin/tagging/rate-based-list",
//       },
//       {
//         label: "Branch Stock Issue",
//         path: "/billing-panel/admin/branch-stock-issues",
//       },
//       {
//         label: "Branch Stock Received",
//         path: "/billing-panel/admin/branch-stock-received",
//       },
//       {
//         label: "Sales Bill (Invoice)",
//         path: "/billing-panel/admin/sales/sales-bill-invoice",
//       },
//       { label: "Sales Bill List", path: "/billing-panel/admin/sales" },
//       { label: "Sales Return List", path: "/billing-panel/admin/sales-return" },
//       {
//         label: "Customer Receipts",
//         path: "/billing-panel/admin/customer-receipt",
//       },
//       { label: "Reports", path: "/billing-panel/admin/reports" },
//       { label: "Category List", path: "/billing-panel/admin/jewel-category" },
//       { label: "Product Group", path: "/billing-panel/admin/products-jewel" },
//       {
//         label: "Product List",
//         path: "/billing-panel/admin/products-jewel/products-list",
//       },
//       {
//         label: "Product Model",
//         path: "/billing-panel/admin/products-jewel/productmodel-list",
//       },
//       { label: "Packing Group", path: "/billing-panel/admin/packing-group" },
//       { label: "Packing Item", path: "/billing-panel/admin/packing-item" },
//       { label: "Company Lists", path: "/billing-panel/admin/company-list" },
//     ],
//   },

//   // 7. Pawn Broking
//   {
//     label: "Pawn Broking",
//     icon: Landmark,
//     path: "#",
//     children: [
//       { label: "Settings", path: "/pawn-broking-settings" },
//       { label: "Loan List", path: "/pawn-broking-loan-list" },
//       { label: "Create Loan", path: "/pawn-broking-create-loan" },
//     ],
//   },

//   // 8. Cash for Gold
//   {
//     label: "Cash for Gold",
//     icon: HandCoins,
//     path: "#",
//     children: [
//       { label: "Cash for Gold Settings", path: "/cash-for-gold-settings" },
//       { label: "Cash for Gold List", path: "/cash-for-gold-list" },
//       { label: "Cash for Gold", path: "/cash-for-gold" },
//     ],
//   },

//   // 9. Notification Management
//   {
//     label: "Notification Management",
//     icon: Bell,
//     path: "#",
//     children: [
//       { label: "Notifications", path: "/notification-logs" },
//       {
//         label: "Whatsapp Dynamic Template",
//         path: "/whatsapp-dynamic-template",
//       },
//       { label: "Scheduled Notification", path: "/scheduled-notification" },
//       {
//         label: "Notification Settings",
//         path: "/billing-panel/admin/notification-settings",
//       },
//       {
//         label: "Notification List",
//         path: "/billing-panel/admin/notification-list",
//       },
//       {
//         label: "Notification Variables",
//         path: "/billing-panel/admin/notification-variable",
//       },
//       { label: "Templates", path: "/billing-panel/admin/templates" },
//       {
//         label: "Push Notification Content",
//         path: "/push-notification-content",
//       },
//     ],
//   },

//   // 10. Offer Management
//   {
//     label: "Offer Management",
//     icon: BadgePercent,
//     path: "#",
//     children: [
//       { label: "Gift Card", path: "/gift-card" },
//       { label: "Coupon Code", path: "/coupon-code" },
//       { label: "Spin Setting", path: "/spin-setting" },
//       { label: "Scratch", path: "/scratch-setting" },
//       { label: "Contests", path: "/contest-management" },
//       { label: "Contests Notifications", path: "/contest-notifications" },
//     ],
//   },

//   // 11. Referral Management
//   {
//     label: "Referral Management",
//     icon: UserPlus,
//     path: "#",
//     children: [{ label: "Referral List", path: "/referral-list" }],
//   },

//   // 12. Reports
//   {
//     label: "Reports",
//     icon: BarChart3,
//     path: "#",
//     children: [
//       { label: "Customer Ledger", path: "/customer-ledger" },
//       { label: "Reports", path: "/reports" },
//     ],
//   },

//   // 13. Blog Management
//   {
//     label: "Blog Management",
//     icon: Newspaper,
//     path: "#",
//     children: [
//       { label: "Blog Category", path: "/blog-category" },
//       { label: "Blogs", path: "/blog-setting" },
//     ],
//   },

//   // 14. Builder Management
//   {
//     label: "Builder Management",
//     icon: LayoutPanelLeft,
//     path: "#",
//     children: [
//       { label: "Mobile Slider", path: "/manage-mobile-slider" },
//       { label: "Website Slider", path: "/manage-web-slider" },
//       { label: "Mobile Builder", path: "/mobile-builder" },
//       { label: "Ecommerce Builder", path: "/ecommerce-builder" },
//       { label: "Website Builder", path: "/web-builder" },
//       { label: "App Menu Management", path: "/mobile-menu-builder" },
//       { label: "Website Menu Management", path: "/web-menu-builder" },
//       { label: "Welcome Screen", path: "/welcome-screen" },
//       { label: "Manage Static Pages", path: "/manage-pages" },
//       { label: "Navigation Management", path: "/navigation-management" },
//       { label: "Mobile Content", path: "/mobile-content" },
//       { label: "Store Management", path: "/store-management" },
//       { label: "Gallery Management", path: "/gallery-management" },
//       { label: "Popup Management", path: "/popup-management" },
//     ],
//   },

//   // 15. Help and Support
//   {
//     label: "Help and Support",
//     icon: HelpCircle,
//     path: "#",
//     children: [
//       { label: "Customer Support", path: "/support-chat" },
//       { label: "Contact Us", path: "/contact-us" },
//       { label: "Email Subscriber", path: "/subscriber-list" },
//       { label: "FAQ Category", path: "/faq-category" },
//       { label: "FAQ Question & Answer", path: "/faq-question-answer" },
//       { label: "FAQ Contact", path: "/faq-contact-us" },
//       { label: "Ticket Category", path: "/ticket-category" },
//       { label: "Ticket", path: "/ticket" },
//       { label: "Ticket List", path: "/ticket-list" },
//       { label: "Chat Bot Question & Answer", path: "/chatbot-questions" },
//     ],
//   },
// ];

// // Billing pages live in the separate Billing panel (switch is in AdminLayout)
// const isBillingPath = (path = "") =>
//   path === "/billing-panel" || path.startsWith("/billing-panel/");

// const getDigigoldNav = (items) =>
//   items
//     .map((item) => {
//       if (!item.children) return isBillingPath(item.path) ? null : item;
//       const children = item.children.filter((c) => !isBillingPath(c.path));
//       return children.length ? { ...item, children } : null;
//     })
//     .filter(Boolean);

// const getOpenMenus = (pathname) => {
//   const menus = {};
//   for (const item of navItems) {
//     if (
//       item.children?.some(
//         (child) =>
//           child.path && child.path !== "#" && pathname.startsWith(child.path),
//       )
//     ) {
//       menus[item.label] = true;
//     }
//   }
//   return menus;
// };

// // Highlight matching text
// function Highlight({ text, query }) {
//   const q = query ? query.trim() : "";
//   if (!q) return <>{text}</>;
//   const idx = text.toLowerCase().indexOf(q.toLowerCase());
//   if (idx === -1) return <>{text}</>;
//   return (
//     <>
//       {text.slice(0, idx)}
//       <mark className="bg-primary/20 text-primary rounded-sm px-0.5">
//         {text.slice(idx, idx + q.length)}
//       </mark>
//       {text.slice(idx + q.length)}
//     </>
//   );
// }

// const getStoredUser = () => {
//   try {
//     return JSON.parse(localStorage.getItem("user") || "{}");
//   } catch {
//     return {};
//   }
// };

// const getAllowedPaths = () => {
//   const u = getStoredUser();
//   return u.user_type === "employee" ? new Set(u.sidebar || []) : null;
// };

// export default function AdminSidebar({
//   collapsed,
//   setCollapsed,
//   setMobileOpen,
//   tabs,
// }) {
//   const location = useLocation();
//   const [openMenus, setOpenMenus] = useState(() =>
//     getOpenMenus(location.pathname),
//   );
//   const [query, setQuery] = useState("");
//   const [searchOpen, setSearchOpen] = useState(false);
//   const [companyName, setCompanyName] = useState("Admin Dashboard");
//   const [adminLogo, setAdminLogo] = useState("");
//   const inputRef = useRef(null);
//   const prevPath = useRef(location.pathname);

//   const isSearching = query.trim().length > 0;

//   useEffect(() => {
//     if (prevPath.current !== location.pathname) {
//       prevPath.current = location.pathname;
//       setQuery("");
//       setSearchOpen(false);
//       setOpenMenus(getOpenMenus(location.pathname));
//     }
//   }, [location.pathname]);

//   const openSearch = () => {
//     setSearchOpen(true);
//     setTimeout(() => inputRef.current?.focus(), 50);
//   };

//   const closeSearch = () => {
//     setSearchOpen(false);
//     setQuery("");
//   };

//   const handleCollapse = () => {
//     if (!collapsed) closeSearch();
//     setCollapsed(!collapsed);
//   };

//   const toggleMenu = (label) =>
//     setOpenMenus((prev) => ({ ...prev, [label]: !prev[label] }));

//   const closeMobile = () => setMobileOpen?.(false);

//   const stored = getStoredUser();
//   const userName = stored.name || "Admin";
//   const userEmail = stored.email || "";

//   useEffect(() => {
//     const fetchAdminSettings = async () => {
//       try {
//         const token = localStorage.getItem("token");

//         const response = await fetch(
//           GetbaseUrl_Url("site-settings/admin-settings/view"),
//           {
//             method: "POST",
//             headers: {
//               "Content-Type": "application/json",
//               ...(token ? { Authorization: `Bearer ${token}` } : {}),
//             },
//           },
//         );

//         const result = await response.json();

//         console.log("side bar result: ", result);

//         if (result.success && result.data?.companyName) {
//           setCompanyName(result.data.companyName);
//           setAdminLogo(result.data.adminLogo || "");
//         }
//       } catch (error) {
//         console.error("Failed to fetch admin settings:", error);
//       }
//     };

//     fetchAdminSettings();
//   }, []);

//   console.log("Company name: ", companyName);

//   const handleLogout = async () => {
//     try {
//       const token = localStorage.getItem("token");
//       let userId = null;

//       if (token) {
//         try {
//           const payload = JSON.parse(atob(token.split(".")[1]));
//           userId = payload.id;
//         } catch (error) {
//           console.error("Unable to decode token:", error);
//         }
//       }

//       const deviceDiagnosticsInfo = getDeviceDiagnosticsInfo();

//       if (userId && getStoredUser().user_type !== "employee") {
//         await fetch(GetbaseUrl_Url("activity/logout"), {
//           method: "POST",
//           headers: {
//             "Content-Type": "application/json",
//             ...(token ? { Authorization: `Bearer ${token}` } : {}),
//           },
//           body: JSON.stringify({
//             user_id: Number(userId),
//             source: "ADMIN_PANEL",
//             device_diagnostics_info: deviceDiagnosticsInfo,
//           }),
//         });
//       }
//     } catch (error) {
//       console.error("Logout activity error:", error);
//     } finally {
//       localStorage.clear();
//       window.location.href = "/login";
//     }
//   };

//   const q = query.toLowerCase().trim();
//   const allowed = getAllowedPaths();

//   const baseNav = allowed
//     ? navItems
//       .map((item) =>
//         item.children
//           ? {
//             ...item,
//             children: item.children.filter((c) => allowed.has(c.path)),
//           }
//           : item,
//       )
//       .filter((item) =>
//         item.children ? item.children.length > 0 : allowed.has(item.path),
//       )
//     : navItems;

//   const moduleNav = getDigigoldNav(baseNav);

//   const filteredNav = moduleNav
//     .map((item) => {
//       if (!item.children) {
//         const matches = !isSearching || item.label.toLowerCase().includes(q);
//         return matches ? { ...item, matchedChildren: null } : null;
//       }
//       const groupMatches = item.label.toLowerCase().includes(q);
//       const matchedChildren = isSearching
//         ? groupMatches
//           ? item.children
//           : item.children.filter((c) => c.label.toLowerCase().includes(q))
//         : item.children;

//       if (isSearching && matchedChildren.length === 0) return null;

//       return { ...item, matchedChildren };
//     })
//     .filter(Boolean);

//   const effectiveOpen = (label) => {
//     if (!isSearching) return !!openMenus[label];
//     return filteredNav.some((item) => item.label === label);
//   };

//   return (
//     <aside
//       className={`
//         ${collapsed ? "w-[72px]" : "w-[260px]"}
//         h-full bg-sidebar border-r border-sidebar-border
//         transition-all duration-300 shrink-0 flex flex-col relative
//       `}
//     >
//       {/* ── Logo ── */}
//       <div className="h-16 flex items-center justify-between px-4 border-b border-sidebar-border shrink-0">
//         <a
//           href="https://dhandigi.dhandigigold.com/"
//           target="_blank"
//           rel="noopener noreferrer"
//           className="flex items-center gap-3 overflow-hidden"
//           title="Open dashboard in new tab"
//         >
//           <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-primary/20 shrink-0">
//             <img
//               src={adminLogo || "/favicon.png"}
//               alt="Admin Logo"
//               className="w-5 h-5 object-contain"
//             />
//           </div>
//           {!collapsed && (
//             <div className="overflow-hidden whitespace-nowrap">
//               <h1 className="text-sm font-bold text-foreground tracking-tight">
//                 {companyName}
//               </h1>
//               <p className="text-[10px] text-muted-foreground font-medium">
//                 Admin Dashboard
//               </p>
//             </div>
//           )}
//         </a>
//         <button
//           onClick={closeMobile}
//           className="md:hidden p-2 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
//         >
//           <X className="w-5 h-5" />
//         </button>
//       </div>

//       {/* ── Module tabs (DigiGold / Billing / HRMS) ── */}
//       {tabs && <div className="px-3 pt-3 shrink-0">{tabs(collapsed)}</div>}

//       {/* ── Search ── */}
//       <div className="px-3 pt-3 pb-1 shrink-0">
//         {collapsed ? (
//           <button
//             onClick={() => {
//               setCollapsed(false);
//               openSearch();
//             }}
//             className="w-full flex items-center justify-center p-2 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
//             title="Search"
//           >
//             <Search className="w-[18px] h-[18px]" />
//           </button>
//         ) : (
//           <div className={searchOpen ? "block" : "hidden"}>
//             <div className="flex items-center gap-2 bg-secondary rounded-md px-3 py-2 border border-border focus-within:border-primary transition-colors">
//               <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
//               <input
//                 ref={inputRef}
//                 type="text"
//                 value={query}
//                 onChange={(e) => setQuery(e.target.value)}
//                 onKeyDown={(e) => {
//                   if (e.key === "Escape") query ? setQuery("") : closeSearch();
//                 }}
//                 placeholder="Filter menu..."
//                 className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none min-w-0"
//               />
//               <button
//                 onMouseDown={(e) => {
//                   e.preventDefault();
//                   if (query) {
//                     setQuery("");
//                     inputRef.current?.focus();
//                   } else closeSearch();
//                 }}
//                 className="text-muted-foreground hover:text-foreground transition-colors"
//               >
//                 <X className="w-3 h-3" />
//               </button>
//             </div>
//           </div>
//         )}

//         {!collapsed && !searchOpen && (
//           <button
//             onClick={openSearch}
//             className="w-full flex items-center gap-2 bg-secondary hover:bg-secondary/80 border border-border rounded-md px-3 py-2 transition-colors group"
//           >
//             <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
//             <span className="text-xs text-muted-foreground">
//               Filter menu...
//             </span>
//           </button>
//         )}
//       </div>

//       {/* ── Nav ── */}
//       <nav className="flex-1 py-2 px-3 space-y-1 overflow-y-auto scrollbar-hide">
//         {isSearching && filteredNav.length === 0 && (
//           <p className="text-xs text-muted-foreground text-center py-6">
//             No results for &ldquo;{query}&rdquo;
//           </p>
//         )}

//         {filteredNav.map((item) => {
//           const hasChildren = !!item.children;
//           const isOpen = effectiveOpen(item.label);
//           const isActive = location.pathname === item.path;
//           const children = item.matchedChildren ?? item.children;
//           const ItemIcon = item.icon;

//           if (hasChildren && children) {
//             return (
//               <div key={item.label} className="space-y-0.5">
//                 <button
//                   onClick={() =>
//                     !collapsed && !isSearching && toggleMenu(item.label)
//                   }
//                   className={`
//                     w-full flex items-center justify-between p-2 rounded-md transition-colors
//                     ${collapsed ? "justify-center" : "px-3"}
//                     ${isOpen
//                       ? "bg-secondary/50 text-foreground"
//                       : "text-muted-foreground hover:bg-secondary hover:text-foreground"
//                     }
//                   `}
//                   title={collapsed ? item.label : undefined}
//                 >
//                   <div className="flex items-center gap-3">
//                     {ItemIcon && (
//                       <ItemIcon className="w-[18px] h-[18px] shrink-0" />
//                     )}
//                     {!collapsed && (
//                       <span className="text-sm font-medium">
//                         <Highlight
//                           text={item.label}
//                           query={isSearching ? query : ""}
//                         />
//                       </span>
//                     )}
//                   </div>
//                   {!collapsed && !isSearching && (
//                     <ChevronDown
//                       className={`w-4 h-4 transition-transform duration-200 ${isOpen ? "rotate-180" : ""
//                         }`}
//                     />
//                   )}
//                 </button>

//                 {!collapsed && isOpen && (
//                   <div className="ml-6 mt-1 space-y-0.5 border-l border-border pl-2">
//                     {children.map((child) => (
//                       <Link
//                         key={child.path || child.label}
//                         to={child.path || "#"}
//                         onClick={closeMobile}
//                         className={`
//                           block py-2 px-3 text-xs rounded-md transition-colors
//                           ${location.pathname === child.path
//                             ? "bg-primary/10 text-primary font-medium"
//                             : "text-muted-foreground hover:text-foreground hover:bg-secondary"
//                           }
//                         `}
//                       >
//                         <Highlight
//                           text={child.label}
//                           query={isSearching ? query : ""}
//                         />
//                       </Link>
//                     ))}
//                   </div>
//                 )}
//               </div>
//             );
//           }

//           return (
//             <Link
//               key={item.path}
//               to={item.path || "#"}
//               onClick={closeMobile}
//               className={`sidebar-link ${isActive ? "active" : ""}`}
//               title={collapsed ? item.label : undefined}
//             >
//               {ItemIcon && <ItemIcon className="w-[18px] h-[18px] shrink-0" />}
//               {!collapsed && (
//                 <span className="truncate">
//                   <Highlight
//                     text={item.label}
//                     query={isSearching ? query : ""}
//                   />
//                 </span>
//               )}
//             </Link>
//           );
//         })}
//       </nav>

//       {/* ── Footer ── */}
//       <div className="p-3 border-t border-sidebar-border space-y-1 shrink-0 bg-sidebar">
//         {!collapsed && (
//           <div className="flex items-center gap-3 px-3 py-2 mb-2">
//             <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
//               <Shield className="w-4 h-4 text-primary" />
//             </div>
//             <div className="min-w-0">
//               <p className="text-xs font-semibold text-foreground truncate capitalize">
//                 {userName}
//               </p>
//               <p className="text-[10px] text-muted-foreground truncate">
//                 {userEmail}
//               </p>
//             </div>
//           </div>
//         )}
//         <button
//           className="sidebar-link w-full flex items-center gap-3 p-2 rounded-md text-destructive hover:bg-destructive/10 transition-colors"
//           onClick={handleLogout}
//         >
//           <LogOut className="w-[18px] h-[18px] shrink-0" />
//           {!collapsed && <span className="text-sm font-medium">Logout</span>}
//         </button>
//       </div>

//       <button
//         onClick={handleCollapse}
//         className="hidden md:flex absolute -right-3 top-20 w-6 h-6 rounded-full bg-secondary border border-border items-center justify-center text-muted-foreground hover:text-foreground transition-colors z-50"
//       >
//         {collapsed ? (
//           <ChevronRight className="w-3 h-3" />
//         ) : (
//           <ChevronLeft className="w-3 h-3" />
//         )}
//       </button>
//     </aside>
//   );
// }




import { useState, useRef, useEffect } from "react";
import { useLocation, Link } from "react-router-dom";
import {
  LayoutDashboard,
  ChevronLeft,
  ChevronRight,
  Shield,
  LogOut,
  Settings,
  UserCog,
  CalendarCheck,
  Coins,
  PiggyBank,
  Receipt,
  Landmark,
  HandCoins,
  Bell,
  BadgePercent,
  UserPlus,
  BarChart3,
  Newspaper,
  LayoutPanelLeft,
  HelpCircle,
  List,
  Files,
  FileUp,
  Users,
  Settings2,
  CalendarClock,
  MapPin,
  Fingerprint,
  ClipboardList,
  CalendarMinus,
  ScrollText,
  GraduationCap,
  Award,
  MessageCircle,
  X,
  ChevronDown,
  Search,
  FileSpreadsheet,
  BookOpen,
  ShoppingCart,
  PackagePlus,
  Tag,
  Warehouse,
  BarChart,
  FolderKanban,
  RefreshCw,
  Boxes,
  FileText,
  Building2,
  Scale,
} from "lucide-react";
import logo from "./assets/favicon.png";

import { GetbaseUrl_Url } from "../../api/Urls";
import { getDeviceDiagnosticsInfo } from "../../utils/deviceInfo";

// Full Billing "Product Based" sidebar (exact match to Billing MenuContext.tsx)
export const billingNavItems = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/billing-panel/admin" },
  {
    label: "Site Settings",
    icon: Settings,
    path: "/billing-panel/admin/admin-sitesettings",
  },
  {
    label: "Login Settings",
    icon: LayoutDashboard,
    path: "/billing-panel/admin/LoginAccessSettings",
  },
  {
    label: "Accounts",
    icon: Receipt,
    path: "#",
    children: [
      { label: "Ledger", path: "/billing-panel/admin/accounts/ledger" },
      { label: "Parent Group", path: "/billing-panel/admin/accounts/parent-group" },
      { label: "Group", path: "/billing-panel/admin/accounts/group" },
      { label: "Type", path: "/billing-panel/admin/accounts/type" },
      { label: "Contra Entry", path: "/billing-panel/admin/accounts/contra-entry" },
      {
        label: "Reciept Voucher",
        path: "/billing-panel/admin/accounts/accounts-receipts",
      },
      { label: "Payment Voucher", path: "/billing-panel/admin/accounts/payments" },
      {
        label: "Income & Expenditure",
        path: "/billing-panel/admin/accounts/cashbook-report",
      },
      { label: "Journal Entry", path: "/billing-panel/admin/accounts/journal-entry" },
    ],
  },
  {
    label: "Rate Entry Management",
    icon: FileSpreadsheet,
    path: "#",
    children: [
      { label: "Metal Rates", path: "/billing-panel/admin/app-rate-entry" },
      {
        label: "Rate Entry Form",
        path: "/billing-panel/admin/rate-entry/rate-entry-settings",
      },
      { label: "Rate Entry View", path: "/billing-panel/admin/rate-entry" },
      {
        label: "Rate Entry History",
        path: "/billing-panel/admin/rate-entry/rate-entry-history",
      },
      {
        label: "Tax Settings",
        path: "/billing-panel/admin/rate-entry/tax-rate-settings",
      },
      {
        label: "Rate Analysing Report",
        path: "/billing-panel/admin/rate-analysing-report",
      },
    ],
  },
  {
    label: "Ledger Management",
    icon: BookOpen,
    path: "#",
    children: [
      {
        label: "Customer Ledger",
        path: "/billing-panel/admin/customers/customers-list",
      },
      { label: "Supplier Ledger", path: "/billing-panel/admin/vendorlist" },
      {
        label: "Other Charges Ledger",
        path: "/billing-panel/admin/other-charges",
      },
    ],
  },
  {
    label: "Purchase Management",
    icon: ShoppingCart,
    path: "#",
    children: [
      {
        label: "Purchase - Weight Based",
        path: "/billing-panel/admin/jewel-purchase-entry/weight-based-list",
      },
      {
        label: "Purchase - Rate Based",
        path: "/billing-panel/admin/jewel-purchase-entry/rate-based-list",
      },
      {
        label: "Supplier Payment",
        path: "/billing-panel/admin/jewel-purchase-entry/purchase-payment-list",
      },
      {
        label: "Supplier Outstanding",
        path: "/billing-panel/admin/jewel-purchase-entry/payment-supplier-report",
      },
      {
        label: "Supplier Receipt",
        path: "/billing-panel/admin/supplier-receipt",
      },
      {
        label: "Purchase Return Weight Based",
        path: "/billing-panel/admin/jewel-purchase-return/purchase-return-settings",
      },
      {
        label: "Purchase Return RateItem Based",
        path: "/billing-panel/admin/purchase-return-rate-item",
      },
      {
        label: "Purchase Return Weight List",
        path: "/billing-panel/admin/jewel-purchase-return",
      },
      {
        label: "Purchase Return Rate Item List",
        path: "/billing-panel/admin/purchase-return-rateItem-list",
      },
    ],
  },
  {
    label: "Purchase Settings",
    icon: PackagePlus,
    path: "#",
    children: [
      {
        label: "Beaten Purchase",
        path: "/billing-panel/admin/beaten-purchase/beaten-purchase-form",
      },
      {
        label: "Beaten Purchase List",
        path: "/billing-panel/admin/beaten-purchase",
      },
      { label: "Melting", path: "/billing-panel/admin/melting-settings" },
      {
        label: "Melting List",
        path: "/billing-panel/admin/melting-settings/melting-list",
      },
    ],
  },
  {
    label: "Tagging Management",
    icon: Tag,
    path: "#",
    children: [
      { label: "Weight Based Tagging", path: "/billing-panel/admin/tagging" },
      {
        label: "Rate Based Tagging",
        path: "/billing-panel/admin/tagging/rate-based-list",
      },
      {
        label: "Lot Pending Report",
        path: "/billing-panel/admin/lot-pending-report",
      },
    ],
  },
  {
    label: "Stock Management",
    icon: Warehouse,
    path: "#",
    children: [
      {
        label: "Branch Stock Issue",
        path: "/billing-panel/admin/branch-stock-issues",
      },
      {
        label: "Branch Stock Received",
        path: "/billing-panel/admin/branch-stock-received",
      },
      {
        label: "Branch Stock Report",
        permissionKey: "Report - Branch Stock Report(Wt)",
        path: "/billing-panel/admin/branch-stock-issues/stock-report-page",
      },
      {
        label: "Stock Pending Report",
        path: "/billing-panel/admin/stock-pending-report",
      },
      {
        label: "Stock Location",
        path: "/billing-panel/admin/branch-stock-received/stock-location",
      },
    ],
  },
  {
    label: "Sales Management",
    icon: BarChart,
    path: "#",
    children: [
      {
        label: "Estimation Settings",
        path: "/billing-panel/admin/quotation/quotation-settings",
      },
      { label: "Estimation List", path: "/billing-panel/admin/quotation" },
      {
        label: "Sales Bill (Invoice)",
        path: "/billing-panel/admin/sales/sales-bill-invoice",
      },
      { label: "Sales Bill List", path: "/billing-panel/admin/sales" },
      {
        label: "Sales Return Settings",
        path: "/billing-panel/admin/sales-return/sales-return-settings",
      },
      {
        label: "Sales Return List",
        path: "/billing-panel/admin/sales-return",
      },
      {
        label: "Customer Receipts",
        path: "/billing-panel/admin/customer-receipt",
      },
      { label: "Payment", path: "/billing-panel/admin/sales-payments" },
      { label: "Sale GST", path: "/billing-panel/admin/sales-gst-report" },
      {
        label: "Chit Slip List",
        path: "/billing-panel/admin/chit-slip-generation-list",
      },
    ],
  },
  {
    label: "Sales Settings",
    icon: Settings2,
    path: "#",
    children: [
      {
        label: "Terms & Conditions",
        path: "/billing-panel/admin/sales/terms-conditions",
      },
      {
        label: "Terms & Conditions List",
        path: "/billing-panel/admin/sales/terms-conditions-list",
      },
      { label: "Discount", path: "/billing-panel/admin/sales/discount" },
      {
        label: "Melting Config",
        path: "/billing-panel/admin/sales/melting-config",
      },
      {
        label: "Customer Points",
        path: "/billing-panel/admin/customer-receipt/customer-points",
      },
    ],
  },
  {
    label: "Advance Amount",
    icon: FolderKanban,
    path: "#",
    children: [
      { label: "Cash Advance Amount", path: "/billing-panel/admin/advance-cash" },
      {
        label: "Beaten Advance Amount",
        path: "/billing-panel/admin/advance-metal",
      },
    ],
  },
  { label: "Reports", icon: BarChart3, path: "/billing-panel/admin/reports" },
  {
    label: "Bulk Upload",
    icon: RefreshCw,
    path: "#",
    children: [
      { label: "Customer Bulk Upload", path: "/billing-panel/admin/bulk-upload" },
      {
        label: "Product Bulk Upload",
        path: "/billing-panel/admin/bulk-upload/jewel-product",
      },
      {
        label: "Vendor Bulk Upload",
        path: "/billing-panel/admin/bulk-upload/vendor",
      },
      {
        label: "Product Group Bulk Upload",
        path: "/billing-panel/admin/bulk-upload/product-group",
      },
      {
        label: "Product Model Bulk Upload",
        path: "/billing-panel/admin/bulk-upload/product-model",
      },
      {
        label: "Tagging Bulk Upload",
        path: "/billing-panel/admin/bulk-upload/tagging",
      },
      {
        label: "Stock Bulk Upload",
        path: "/billing-panel/admin/bulk-upload/stock",
      },
      {
        label: "Advance Amt Upload",
        path: "/billing-panel/admin/bulk-upload/advance-entries",
      },
    ],
  },
  {
    label: "Reorder Management",
    icon: RefreshCw,
    path: "#",
    children: [
      {
        label: "Reorder Weight Range Fixing",
        path: "/billing-panel/admin/reports/reorder-weight-map",
      },
      {
        label: "Reorder Quantity Mapping For Store",
        path: "/billing-panel/admin/reorder-quantity-product",
      },
      {
        label: "Reorder Value range Fixing (Rate Item)",
        path: "/billing-panel/admin/reorder-rateitem",
      },
      {
        label: "Reorder Qty Mapping For Store (Rate Item)",
        path: "/billing-panel/admin/reorder-rateitem-quantity",
      },
    ],
  },
  {
    label: "Inventory",
    icon: Boxes,
    path: "#",
    children: [
      { label: "Category List", path: "/billing-panel/admin/jewel-category" },
      { label: "Product Group", path: "/billing-panel/admin/products-jewel" },
      {
        label: "Product List",
        path: "/billing-panel/admin/products-jewel/products-list",
      },
      {
        label: "Product Model",
        path: "/billing-panel/admin/products-jewel/productmodel-list",
      },
    ],
  },
  {
    label: "Masters",
    icon: FileText,
    path: "#",
    children: [
      { label: "Packing Group", path: "/billing-panel/admin/packing-group" },
      { label: "Packing Item", path: "/billing-panel/admin/packing-item" },
      {
        label: "Manage",
        path: "/billing-panel/admin/manage-data/manage-data-settings",
      },
      { label: "Manage List", path: "/billing-panel/admin/manage-data" },
      {
        label: "Weight Management",
        path: "/billing-panel/admin/weight-management",
      },
      { label: "Department", path: "/billing-panel/admin/department" },
      {
        label: "Sub Department",
        path: "/billing-panel/admin/department-designation",
      },
      { label: "Designation", path: "/billing-panel/admin/designation" },
      {
        label: "Salary Structure",
        path: "/billing-panel/admin/salary-structure",
      },
      { label: "Sale Discount", path: "/billing-panel/admin/sale-discount" },
      {
        label: "Master Data Options",
        path: "/billing-panel/admin/master-data-options",
      },
    ],
  },
  {
    label: "Company",
    icon: Building2,
    path: "#",
    children: [
      { label: "Company Lists", path: "/billing-panel/admin/company-list" },
      { label: "Employee", path: "/billing-panel/admin/employees" },
    ],
  },
  {
    label: "Weighing Scale & Compliance",
    icon: Scale,
    path: "#",
    children: [
      {
        label: "Scale List",
        path: "/billing-panel/admin/weighing-scale-compliance",
      },
      {
        label: "Add Scale",
        path: "/billing-panel/admin/weighing-scale-compliance/scale-settings",
      },
    ],
  },
  {
    label: "Notifications",
    icon: Bell,
    path: "#",
    children: [
      {
        label: "Notification Settings",
        path: "/billing-panel/admin/notification-settings",
      },
      {
        label: "Notification List",
        path: "/billing-panel/admin/notification-list",
      },
      {
        label: "Notification Variables",
        path: "/billing-panel/admin/notification-variable",
      },
    ],
  },
  {
    label: "Templates",
    icon: FileText,
    path: "#",
    children: [
      { label: "Templates", path: "/billing-panel/admin/templates" },
    ],
  },
];

export const navItems = [
  // 1. Dashboard
  { label: "Dashboard", icon: LayoutDashboard, path: "/" },

  // 2. Admin Management (Cron Jobs now lives here)
  {
    label: "Admin Management",
    icon: Settings,
    path: "#",
    children: [
      { label: "Change Password", path: "/change-password" },
      { label: "Site Settings", path: "/site-settings" },
      { label: "Post Payment Adjustment", path: "/post-payment-adjustment" },
      { label: "Payment Gateway", path: "/payment-gateway" },
      { label: "Verify Transactions", path: "/verify-transactions" },
      { label: "Interest Setting", path: "/interest-setting" },
      { label: "Metal's Other Charges", path: "/metal-other-charges" },
      { label: "Purity Management", path: "/purity-management" },
      { label: "Referral Setting", path: "/referral-setting" },
      { label: "Partial Payment Setting", path: "/partial-payment-settings" },
      { label: "Redeem Setting", path: "/redeem-settings" },
      { label: "Payment Due Alert Settings", path: "/payment-alert-due" },
      { label: "Set Withdrawal Limit", path: "/withdrawal-settings" },
      { label: "KYC Restriction", path: "/kyc-restriction" },
      { label: "Bank Account Management", path: "/pos-management" },
      { label: "Review Management", path: "/review-management" },
      { label: "Invoice and Prefix Management", path: "/invoice-and-prefix" },
      { label: "Test Account Management", path: "/test-account" },
      { label: "Signature Management", path: "/signature-management" },
      { label: "Cron Jobs", path: "/cron-settings" },
    ],
  },

  // 3. Customer Management
  {
    label: "Customer Management",
    icon: Users,
    path: "#",
    children: [
      { label: "Customers", path: "/customers" },
      { label: "Kyc verification", path: "/kyc-verify" },
      { label: "User Status settings", path: "/user-status-settings" },
      { label: "Customer Ledger", path: "/customer-ledger" },
      { label: "Reports", path: "/reports" },
    ],
  },

  // Bulk Upload
  {
    label: "Bulk Upload",
    icon: Files,
    path: "#",
    children: [
      {
        label: "Customer Bulk Upload",
        path: "/customer-bulk-upload",
        icon: FileUp,
      },
      {
        label: "Chit Order Bulk Upload",
        path: "/chit-order-upload",
        icon: FileUp,
      },
      {
        label: "Chit Transactions Bulk Upload ",
        path: "/chit-transaction-upload",
        icon: FileUp,
      },
    ],
  },

  // 4. Digigold Management
  {
    label: "Digigold Management",
    icon: Coins,
    path: "#",
    children: [
      { label: "DigiGold Dashboard", path: "/digigold-dashboard" },
      { label: "Plan Management", path: "/digigold-plan" },
      { label: "Save/Sip Create Order", path: "/digigold-new-order" },
      { label: "Sell Create Order", path: "/digigold-sell-create-order" },
      { label: "Save Order", path: "/digigold-saveorder" },
      { label: "Sip Order", path: "/digigold-siporder" },
      { label: "Sell Order", path: "/digigold-sellorder" },
      { label: "Buy Order", path: "/digigold-buyorder" },
      { label: "Special Bonus Setting", path: "/digi-special-bonus" },
    ],
  },

  // 5. Chit Management
  {
    label: "Chit Management",
    icon: PiggyBank,
    path: "#",
    children: [
      { label: "Chit Dashboard", path: "/chit-dashboard" },
      { label: "Chit List", path: "/chit-list" },
      { label: "Pay Due", path: "/chit-due" },
      { label: "Scheme List", path: "/chit-scheme-list" },
      { label: "Gift List", path: "/chit-gift-list" },
      { label: "Offer Product", path: "/chit-offer-product" },
      { label: "Closing Request", path: "/chit-closing-request" },
    ],
  },

  // 6. Billing Management (kept in navItems for backwards compatibility / role pickers)
  {
    label: "Billing Management",
    icon: Receipt,
    path: "#",
    children: billingNavItems.flatMap((item) =>
      item.children
        ? item.children
        : [{ label: item.label, path: item.path }]
    ),
  },

  // 7. Pawn Broking
  {
    label: "Pawn Broking",
    icon: Landmark,
    path: "#",
    children: [
      { label: "Settings", path: "/pawn-broking-settings" },
      { label: "Loan List", path: "/pawn-broking-loan-list" },
      { label: "Create Loan", path: "/pawn-broking-create-loan" },
    ],
  },

  // 8. Cash for Gold
  {
    label: "Cash for Gold",
    icon: HandCoins,
    path: "#",
    children: [
      { label: "Cash for Gold Settings", path: "/cash-for-gold-settings" },
      { label: "Cash for Gold List", path: "/cash-for-gold-list" },
      { label: "Cash for Gold", path: "/cash-for-gold" },
    ],
  },

  // 9. Notification Management
  {
    label: "Notification Management",
    icon: Bell,
    path: "#",
    children: [
      { label: "Notifications", path: "/notification-logs" },
      {
        label: "Whatsapp Dynamic Template",
        path: "/whatsapp-dynamic-template",
      },
      { label: "Scheduled Notification", path: "/scheduled-notification" },
      {
        label: "Notification Settings",
        path: "/billing-panel/admin/notification-settings",
      },
      {
        label: "Notification List",
        path: "/billing-panel/admin/notification-list",
      },
      {
        label: "Notification Variables",
        path: "/billing-panel/admin/notification-variable",
      },
      { label: "Templates", path: "/billing-panel/admin/templates" },
      {
        label: "Push Notification Content",
        path: "/push-notification-content",
      },
    ],
  },

  // 10. Offer Management
  {
    label: "Offer Management",
    icon: BadgePercent,
    path: "#",
    children: [
      { label: "Gift Card", path: "/gift-card" },
      { label: "Coupon Code", path: "/coupon-code" },
      { label: "Spin Setting", path: "/spin-setting" },
      { label: "Scratch", path: "/scratch-setting" },
      { label: "Contests", path: "/contest-management" },
      { label: "Contests Notifications", path: "/contest-notifications" },
    ],
  },

  // 11. Referral Management
  {
    label: "Referral Management",
    icon: UserPlus,
    path: "#",
    children: [{ label: "Referral List", path: "/referral-list" }],
  },

  // 12. Reports
  {
    label: "Reports",
    icon: BarChart3,
    path: "#",
    children: [
      { label: "Customer Ledger", path: "/customer-ledger" },
      { label: "Reports", path: "/reports" },
    ],
  },

  // 13. Blog Management
  {
    label: "Blog Management",
    icon: Newspaper,
    path: "#",
    children: [
      { label: "Blog Category", path: "/blog-category" },
      { label: "Blogs", path: "/blog-setting" },
    ],
  },

  // 14. Builder Management
  {
    label: "Builder Management",
    icon: LayoutPanelLeft,
    path: "#",
    children: [
      { label: "Mobile Slider", path: "/manage-mobile-slider" },
      { label: "Website Slider", path: "/manage-web-slider" },
      { label: "Mobile Builder", path: "/mobile-builder" },
      { label: "Ecommerce Builder", path: "/ecommerce-builder" },
      { label: "Website Builder", path: "/web-builder" },
      { label: "App Menu Management", path: "/mobile-menu-builder" },
      { label: "Website Menu Management", path: "/web-menu-builder" },
      { label: "Welcome Screen", path: "/welcome-screen" },
      { label: "Manage Static Pages", path: "/manage-pages" },
      { label: "Navigation Management", path: "/navigation-management" },
      { label: "Mobile Content", path: "/mobile-content" },
      { label: "Store Management", path: "/store-management" },
      { label: "Gallery Management", path: "/gallery-management" },
      { label: "Popup Management", path: "/popup-management" },
      { label: "Deeplink Management", path: "/deeplink-management" },
    ],
  },

  // 15. Help and Support
  {
    label: "Help and Support",
    icon: HelpCircle,
    path: "#",
    children: [
      { label: "Customer Support", path: "/support-chat" },
      { label: "Contact Us", path: "/contact-us" },
      { label: "Email Subscriber", path: "/subscriber-list" },
      { label: "FAQ Category", path: "/faq-category" },
      { label: "FAQ Question & Answer", path: "/faq-question-answer" },
      { label: "FAQ Contact", path: "/faq-contact-us" },
      { label: "Ticket Category", path: "/ticket-category" },
      { label: "Ticket", path: "/ticket" },
      { label: "Ticket List", path: "/ticket-list" },
      { label: "Chat Bot Question & Answer", path: "/chatbot-questions" },
    ],
  },
];

const isBillingPath = (path = "") =>
  path === "/billing-panel" || path.startsWith("/billing-panel/");

const getDigigoldNav = (items) =>
  items
    .map((item) => {
      if (!item.children) return isBillingPath(item.path) ? null : item;
      const children = item.children.filter((c) => !isBillingPath(c.path));
      return children.length ? { ...item, children } : null;
    })
    .filter(Boolean);

const getOpenMenus = (pathname, items) => {
  const menus = {};
  for (const item of items) {
    if (
      item.children?.some(
        (child) =>
          child.path && child.path !== "#" && pathname.startsWith(child.path)
      )
    ) {
      menus[item.label] = true;
    }
  }
  return menus;
};

// Highlight matching text
function Highlight({ text, query }) {
  const q = query ? query.trim() : "";
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-primary/20 text-primary rounded-sm px-0.5">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    return {};
  }
};

const canViewBillingItem = (item, user) => {
  if (user.user_type !== "employee") return true;
  if (user.permissions) {
    const key = item.permissionKey || item.label;
    if (user.permissions[key]) {
      return user.permissions[key].view === 1;
    }
  }
  const allowed = new Set(user.sidebar || []);
  return allowed.has(item.path);
};

export default function AdminSidebar({
  collapsed,
  setCollapsed,
  setMobileOpen,
  tabs,
}) {
  const location = useLocation();
  const stored = getStoredUser();
  // const isBillingMode =
  //   isBillingPath(location.pathname) || stored.id?.startsWith("billing:");

  const isBillingMode =
    isBillingPath(location.pathname) ||
    String(stored.id || "").startsWith("billing:");

  const [openMenus, setOpenMenus] = useState(() =>
    getOpenMenus(
      location.pathname,
      isBillingMode ? billingNavItems : navItems
    )
  );
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [companyName, setCompanyName] = useState("Admin Dashboard");
  const [adminLogo, setAdminLogo] = useState("");
  const inputRef = useRef(null);
  const prevPath = useRef(location.pathname);

  const isSearching = query.trim().length > 0;

  useEffect(() => {
    if (prevPath.current !== location.pathname) {
      prevPath.current = location.pathname;
      setQuery("");
      setSearchOpen(false);
      setOpenMenus(
        getOpenMenus(
          location.pathname,
          isBillingMode ? billingNavItems : navItems
        )
      );
    }
  }, [location.pathname, isBillingMode]);

  const openSearch = () => {
    setSearchOpen(true);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery("");
  };

  const handleCollapse = () => {
    if (!collapsed) closeSearch();
    setCollapsed(!collapsed);
  };

  const toggleMenu = (label) =>
    setOpenMenus((prev) => ({ ...prev, [label]: !prev[label] }));

  const closeMobile = () => setMobileOpen?.(false);

  const userName = stored.name || "Admin";
  const userEmail = stored.email || "";

  useEffect(() => {
    const fetchAdminSettings = async () => {
      try {
        const token = localStorage.getItem("token");

        const response = await fetch(
          GetbaseUrl_Url("site-settings/admin-settings/view"),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          }
        );

        const result = await response.json();

        if (result.success && result.data?.companyName) {
          setCompanyName(result.data.companyName);
          setAdminLogo(result.data.adminLogo || "");
        }
      } catch (error) {
        console.error("Failed to fetch admin settings:", error);
      }
    };

    fetchAdminSettings();
  }, []);

  const handleLogout = async () => {
    try {
      const token = localStorage.getItem("token");
      let userId = null;

      if (token) {
        try {
          const payload = JSON.parse(atob(token.split(".")[1]));
          userId = payload.id;
        } catch (error) {
          console.error("Unable to decode token:", error);
        }
      }

      const deviceDiagnosticsInfo = getDeviceDiagnosticsInfo();

      if (userId && getStoredUser().user_type !== "employee") {
        await fetch(GetbaseUrl_Url("activity/logout"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            user_id: Number(userId),
            source: "ADMIN_PANEL",
            device_diagnostics_info: deviceDiagnosticsInfo,
          }),
        });
      }
    } catch (error) {
      console.error("Logout activity error:", error);
    } finally {
      localStorage.clear();
      window.location.href = "/login";
    }
  };

  const q = query.toLowerCase().trim();
  const allowed =
    stored.user_type === "employee" ? new Set(stored.sidebar || []) : null;

  const activeBaseItems = isBillingMode
    ? billingNavItems
    : getDigigoldNav(navItems);

  const moduleNav =
    stored.user_type === "employee"
      ? activeBaseItems
        .map((item) => {
          if (!item.children) {
            return isBillingMode
              ? canViewBillingItem(item, stored)
                ? item
                : null
              : allowed?.has(item.path)
                ? item
                : null;
          }
          const children = item.children.filter((c) =>
            isBillingMode
              ? canViewBillingItem(c, stored)
              : allowed?.has(c.path)
          );
          return children.length ? { ...item, children } : null;
        })
        .filter(Boolean)
      : activeBaseItems;

  const filteredNav = moduleNav
    .map((item) => {
      if (!item.children) {
        const matches = !isSearching || item.label.toLowerCase().includes(q);
        return matches ? { ...item, matchedChildren: null } : null;
      }
      const groupMatches = item.label.toLowerCase().includes(q);
      const matchedChildren = isSearching
        ? groupMatches
          ? item.children
          : item.children.filter((c) => c.label.toLowerCase().includes(q))
        : item.children;

      if (isSearching && matchedChildren.length === 0) return null;

      return { ...item, matchedChildren };
    })
    .filter(Boolean);

  const effectiveOpen = (label) => {
    if (!isSearching) return !!openMenus[label];
    return filteredNav.some((item) => item.label === label);
  };

  return (
    <aside
      className={`
        ${collapsed ? "w-[72px]" : "w-[260px]"}
        h-full bg-sidebar border-r border-sidebar-border
        transition-all duration-300 shrink-0 flex flex-col relative
      `}
    >
      {/* ── Logo ── */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-sidebar-border shrink-0">
        <a
          href="https://dhandigi.dhandigigold.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 overflow-hidden"
          title="Open dashboard in new tab"
        >
          <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-primary/20 shrink-0">
            {/* <img
              src={adminLogo || logo || "/favicon.png"}
              alt="Admin Logo"
              className="w-5 h-5 object-contain"
            /> */}

            <img src={adminLogo || "/favicon.png"} alt="Admin Logo" className="w-5 h-5 object-contain" />
          </div>
          {!collapsed && (
            <div className="overflow-hidden whitespace-nowrap">
              <h1 className="text-sm font-bold text-foreground tracking-tight">
                {companyName}
              </h1>
              <p className="text-[10px] text-muted-foreground font-medium">
                Admin Dashboard
              </p>
            </div>
          )}
        </a>
        <button
          onClick={closeMobile}
          className="md:hidden p-2 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* ── Module tabs (DigiGold / Billing / HRMS) ── */}
      {tabs && <div className="px-3 pt-3 shrink-0">{tabs(collapsed)}</div>}

      {/* ── Search ── */}
      <div className="px-3 pt-3 pb-1 shrink-0">
        {collapsed ? (
          <button
            onClick={() => {
              setCollapsed(false);
              openSearch();
            }}
            className="w-full flex items-center justify-center p-2 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            title="Search"
          >
            <Search className="w-[18px] h-[18px]" />
          </button>
        ) : (
          <div className={searchOpen ? "block" : "hidden"}>
            <div className="flex items-center gap-2 bg-secondary rounded-md px-3 py-2 border border-border focus-within:border-primary transition-colors">
              <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") query ? setQuery("") : closeSearch();
                }}
                placeholder="Filter menu..."
                className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none min-w-0"
              />
              <button
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (query) {
                    setQuery("");
                    inputRef.current?.focus();
                  } else closeSearch();
                }}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        {!collapsed && !searchOpen && (
          <button
            onClick={openSearch}
            className="w-full flex items-center gap-2 bg-secondary hover:bg-secondary/80 border border-border rounded-md px-3 py-2 transition-colors group"
          >
            <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span className="text-xs text-muted-foreground">
              Filter menu...
            </span>
          </button>
        )}
      </div>

      {/* ── Nav ── */}
      <nav className="flex-1 py-2 px-3 space-y-1 overflow-y-auto scrollbar-hide">
        {isSearching && filteredNav.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-6">
            No results for &ldquo;{query}&rdquo;
          </p>
        )}

        {filteredNav.map((item) => {
          const hasChildren = !!item.children;
          const isOpen = effectiveOpen(item.label);
          const isActive = location.pathname === item.path;
          const children = item.matchedChildren ?? item.children;
          const ItemIcon = item.icon;

          if (hasChildren && children) {
            return (
              <div key={item.label} className="space-y-0.5">
                <button
                  onClick={() =>
                    !collapsed && !isSearching && toggleMenu(item.label)
                  }
                  className={`
                    w-full flex items-center justify-between p-2 rounded-md transition-colors
                    ${collapsed ? "justify-center" : "px-3"}
                    ${isOpen
                      ? "bg-secondary/50 text-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }
                  `}
                  title={collapsed ? item.label : undefined}
                >
                  <div className="flex items-center gap-3">
                    {ItemIcon && (
                      <ItemIcon className="w-[18px] h-[18px] shrink-0" />
                    )}
                    {!collapsed && (
                      <span className="text-sm font-medium">
                        <Highlight
                          text={item.label}
                          query={isSearching ? query : ""}
                        />
                      </span>
                    )}
                  </div>
                  {!collapsed && !isSearching && (
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${isOpen ? "rotate-180" : ""
                        }`}
                    />
                  )}
                </button>

                {!collapsed && isOpen && (
                  <div className="ml-6 mt-1 space-y-0.5 border-l border-border pl-2">
                    {children.map((child) => (
                      <Link
                        key={child.path || child.label}
                        to={child.path || "#"}
                        onClick={closeMobile}
                        className={`
                          block py-2 px-3 text-xs rounded-md transition-colors
                          ${location.pathname === child.path
                            ? "bg-primary/10 text-primary font-medium"
                            : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                          }
                        `}
                      >
                        <Highlight
                          text={child.label}
                          query={isSearching ? query : ""}
                        />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          }

          return (
            <Link
              key={item.path}
              to={item.path || "#"}
              onClick={closeMobile}
              className={`sidebar-link ${isActive ? "active" : ""}`}
              title={collapsed ? item.label : undefined}
            >
              {ItemIcon && <ItemIcon className="w-[18px] h-[18px] shrink-0" />}
              {!collapsed && (
                <span className="truncate">
                  <Highlight
                    text={item.label}
                    query={isSearching ? query : ""}
                  />
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* ── Footer ── */}
      <div className="p-3 border-t border-sidebar-border space-y-1 shrink-0 bg-sidebar">
        {!collapsed && (
          <div className="flex items-center gap-3 px-3 py-2 mb-2">
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
              <Shield className="w-4 h-4 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground truncate capitalize">
                {userName}
              </p>
              <p className="text-[10px] text-muted-foreground truncate">
                {userEmail}
              </p>
            </div>
          </div>
        )}
        <button
          className="sidebar-link w-full flex items-center gap-3 p-2 rounded-md text-destructive hover:bg-destructive/10 transition-colors"
          onClick={handleLogout}
        >
          <LogOut className="w-[18px] h-[18px] shrink-0" />
          {!collapsed && <span className="text-sm font-medium">Logout</span>}
        </button>
      </div>

      <button
        onClick={handleCollapse}
        className="hidden md:flex absolute -right-3 top-20 w-6 h-6 rounded-full bg-secondary border border-border items-center justify-center text-muted-foreground hover:text-foreground transition-colors z-50"
      >
        {collapsed ? (
          <ChevronRight className="w-3 h-3" />
        ) : (
          <ChevronLeft className="w-3 h-3" />
        )}
      </button>
    </aside>
  );
}