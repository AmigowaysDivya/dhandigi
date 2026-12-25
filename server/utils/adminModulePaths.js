// server/utils/adminModulePaths.js  (ADMIN backend)
// Maps a billing role's moduleName -> the admin sidebar path it unlocks.
// Keep in sync with AdminSidebar navItems and billing's adminModules.js.

const G = (group, items) =>
  Object.fromEntries(items.map(([label, path]) => [`${group} - ${label}`, path]));

// "Billing Management" children keep their plain labels (same names billing already uses)
const B = (items) => Object.fromEntries(items);

const MODULE_PATHS = {
  "Home Dashboard": "/",
  Chat: "/billing-panel/admin/chat",

  ...G("Admin Management", [
    ["Change Password", "/change-password"],
    ["Site Settings", "/site-settings"],
    ["Post Payment Adjustment", "/post-payment-adjustment"],
    ["Payment Gateway", "/payment-gateway"],
    ["Verify Transactions", "/verify-transactions"],
    ["Interest Setting", "/interest-setting"],
    ["Metal's Other Charges", "/metal-other-charges"],
    ["Purity Management", "/purity-management"],
    ["Referral Setting", "/referral-setting"],
    ["Partial Payment Setting", "/partial-payment-settings"],
    ["Redeem Setting", "/redeem-settings"],
    ["Payment Due Alert Settings", "/payment-alert-due"],
    ["Set Withdrawal Limit", "/withdrawal-settings"],
    ["KYC Restriction", "/kyc-restriction"],
    ["Bank Account Management", "/pos-management"],
    ["Review Management", "/review-management"],
    ["Invoice and Prefix Management", "/invoice-and-prefix"],
    ["Test Account Management", "/test-account"],
    ["Signature Management", "/signature-management"],
  ]),
  ...G("Customer Management", [
    ["Customers", "/customers"],
    ["User Status settings", "/user-status-settings"],
  ]),
  ...G("Reports", [["Customer Ledger", "/customer-ledger"]]),
  ...G("Employee Management", [
    ["Roles", "/roles-list"],
    ["Employee", "/employee-list"],
    ["Employee Master", "/billing-panel/admin/kas-employee"],
  ]),
  ...G("HRMS & Payroll Management", [
    ["Attendance Sheet", "/billing-panel/admin/attendance/attendance-settings"],
    ["Attendance Overview & Details", "/billing-panel/admin/attendance-dashboard"],
    ["Generate Payroll", "/billing-panel/admin/attendance/payroll"],
    ["Shifts & Schedule", "/billing-panel/admin/manage-employees/shifts-schedule"],
    ["Punchin Logs", "/billing-panel/admin/employee-branch-attendance/employee-punchin-logs"],
    ["Applied Leave", "/billing-panel/admin/leaves"],
    ["Leave Settings", "/billing-panel/admin/leave-settings"],
    ["Form Q Report", "/billing-panel/admin/leave-permission-report"],
    ["Policy", "/billing-panel/admin/policy-management"],
    ["Training Material", "/billing-panel/admin/trainingMaterial"],
    ["Incentives", "/billing-panel/admin/incentives"],
    ["Collection Staff Location", "/billing-panel/admin/employee-day-location"],
    ["Location Tracking", "/billing-panel/admin/location-tracking"],
    ["Travel Allowance Report", "/billing-panel/admin/employee-location-report"],
  ]),
  ...G("Digigold Management", [
    ["DigiGold Dashboard", "/digigold-dashboard"],
    ["Plan Management", "/digigold-plan"],
    ["Save/Sip Create Order", "/digigold-new-order"],
    ["Sell create Order", "/digigold-sell-create-order"],
    ["Save Order", "/digigold-saveorder"],
    ["Sip Order", "/digigold-siporder"],
    ["Sell Order", "/digigold-sellorder"],
    ["Buy Order", "/digigold-buyorder"],
    ["Special Bonus Setting", "/digi-special-bonus"],
  ]),
  ...G("Notification Management", [
    ["Notifications", "/notification-logs"],
    ["Whatsapp Dynamic Template", "/whatsapp-dynamic-template"],
    ["Scheduled Notification", "/scheduled-notification"],
  ]),
  ...G("Referral Management", [["Referral List", "/referral-list"]]),
  ...G("Offer Management", [
    ["Gift Card", "/gift-card"],
    ["Coupon Code", "/coupon-code"],
    ["Spin Setting", "/spin-setting"],
    ["Scratch", "/scratch-setting"],
    ["Contests", "/contest-management"],
    ["Contests Notifications", "/contest-notifications"],
  ]),
  ...G("Builder Management", [
    ["Mobile Slider", "/manage-mobile-slider"],
    ["Website Slider", "/manage-web-slider"],
    ["Mobile Builder", "/mobile-builder"],
    ["Ecommerce Builder", "/ecommerce-builder"],
    ["Website Builder", "/web-builder"],
    ["App Menu Management", "/mobile-menu-builder"],
    ["Website Menu Management", "/web-menu-builder"],
    ["Welcome Screen", "/welcome-screen"],
    ["Manage Static Pages", "/manage-pages"],
    ["Navigation Management", "/navigation-management"],
    ["Mobile Content", "/mobile-content"],
    ["Store Management", "/store-management"],
    ["Gallery Management", "/gallery-management"],
    ["Popup Management", "/popup-management"],
  ]),
  ...G("Blog Management", [
    ["Blog Category", "/blog-category"],
    ["Blog Settings", "/blog-setting"],
  ]),
  ...G("Chit Management", [
    ["Chit Dashboard", "/chit-dashboard"],
    ["Chit List", "/chit-list"],
    ["Pay Due", "/chit-due"],
    ["Scheme List", "/chit-scheme-list"],
    ["Gift List", "/chit-gift-list"],
    ["Offer Product", "/chit-offer-product"],
    ["Closing Request", "/chit-closing-request"],
  ]),
  ...G("Cash for Gold", [
    ["Cash for Gold Settings", "/cash-for-gold-settings"],
    ["Cash for Gold list", "/cash-for-gold-list"],
    ["Cash for Gold", "/cash-for-gold"],
  ]),
  ...G("Pawn Broking", [
    ["Settings", "/pawn-broking-settings"],
    ["Loan List", "/pawn-broking-loan-list"],
    ["Create Loan", "/pawn-broking-create-loan"],
  ]),
  ...G("Cron Management", [["Cron Jobs", "/cron-settings"]]),
  ...G("Help and Support", [
    ["Contact Us", "/contact-us"],
    ["Email Subscriber", "/subscriber-list"],
    ["FAQ Category", "/faq-category"],
    ["FAQ Question & Answer", "/faq-question-answer"],
    ["FAQ Contact", "/faq-contact-us"],
    ["Ticket Category", "/ticket-category"],
    ["Ticket", "/ticket"],
    ["Ticket List", "/ticket-list"],
    ["Chat Bot Question & Answer", "/chatbot-questions"],
  ]),

  // Billing Management children: plain labels, same as billing's own modules
  ...B([
    ["Dashboard", "/billing-panel/admin"],
    ["Site Settings", "/billing-panel/admin/admin-sitesettings"],
    ["Rate Entry Form", "/billing-panel/admin/rate-entry/rate-entry-settings"],
    ["Rate Entry View", "/billing-panel/admin/rate-entry"],
    ["Rate Entry History", "/billing-panel/admin/rate-entry/rate-entry-history"],
    ["Rate Report View", "/billing-panel/admin/rate-analysing-report"],
    ["Customer Ledger", "/billing-panel/admin/customers/customers-list"],
    ["Supplier Ledger", "/billing-panel/admin/vendorlist"],
    ["Other Charges Ledger", "/billing-panel/admin/other-charges"],
    ["Purchase - Weight Based", "/billing-panel/admin/jewel-purchase-entry/weight-based-list"],
    ["Purchase - Rate Based", "/billing-panel/admin/jewel-purchase-entry/rate-based-list"],
    ["Supplier Payment", "/billing-panel/admin/jewel-purchase-entry/purchase-payment-list"],
    ["Supplier Outstanding", "/billing-panel/admin/jewel-purchase-entry/payment-supplier-report"],
    ["Supplier Receipt", "/billing-panel/admin/supplier-receipt"],
    ["Purchase Returns", "/billing-panel/admin/jewel-purchase-return"],
    ["Weight Based Tagging", "/billing-panel/admin/tagging"],
    ["Rate Based Tagging", "/billing-panel/admin/tagging/rate-based-list"],
    ["Branch Stock Issue", "/billing-panel/admin/branch-stock-issues"],
    ["Branch Stock Received", "/billing-panel/admin/branch-stock-received"],
    ["Sales Bill (Invoice)", "/billing-panel/admin/sales/sales-bill-invoice"],
    ["Sales Bill List", "/billing-panel/admin/sales"],
    ["Sales Return List", "/billing-panel/admin/sales-return"],
    ["Customer Receipts", "/billing-panel/admin/customer-receipt"],
    ["Reports", "/billing-panel/admin/reports"],
    ["Category List", "/billing-panel/admin/jewel-category"],
    ["Product Group", "/billing-panel/admin/products-jewel"],
    ["Product List", "/billing-panel/admin/products-jewel/products-list"],
    ["Product Model", "/billing-panel/admin/products-jewel/productmodel-list"],
    ["Company Lists", "/billing-panel/admin/company-list"],
  ]),
};

const hasAny = (p = {}) => Object.values(p).some((v) => v === 1);

// accessModules (from billing role) -> { sidebar: [paths], permissions: {moduleName: perms} }
function buildSidebar(accessModules = []) {
  const granted = accessModules.filter((m) => hasAny(m.permissions));
  const paths = new Set();
  const permissions = {};
  for (const m of granted) {
    permissions[m.moduleName] = m.permissions;
    if (MODULE_PATHS[m.moduleName]) paths.add(MODULE_PATHS[m.moduleName]);
  }
  return { sidebar: [...paths], permissions };
}

module.exports = { MODULE_PATHS, buildSidebar, hasAny };