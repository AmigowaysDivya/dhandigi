
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import AdminLayout from "@/components/admin/AdminLayout.jsx";
import Dashboard from "@/pages/Dashboard.jsx";
import NotFound from "@/pages/NotFound.jsx";
import { useDateFormat } from "@/utils/commonfunctions";
import { useEffect } from "react";
import Login from "./pages/Login";
import ProtectedRoute from "./components/admin/ProductedRoute";
import useAndroidBackButton from './hooks/useAndroidBackButton.js';

// import Digigoldorder  from "./pages/Digigoldmanagement/DigigoldOrders"
import Digigoldplan from "./pages/Digigoldmanagement/DigigoldPlans";
import Neworder from "./pages/Digigoldmanagement/NewOrderPage";
import SellNewOrder from "./pages/Digigoldmanagement/SellOrder.jsx";
import Transactionverify from "./pages/TransactionVerify/TransactionVerify.jsx";
// // import Digigolddashboard    from "./pages/Digigoldmanagement/DigigoldDashboard"
import ManageMobileSlider from "./pages/ManageMobileSlider/ManageMobileSlider.jsx";
import MetalOtherCharges from "./pages/Admin/MetalOtherCharges/MetalOtherCharges.jsx";
import PaymentGateway from "./pages/PaymentGateway/PaymentGateway.jsx";
import SiteSettings from "./pages/Admin/SiteSettings/SiteSettings";
import PostPaymentAdjustment from "./pages/Admin/PostPaymentAdjustment/PostPayment.jsx";
import IntrestSetting from "./pages/Admin/BonusSetting/BonusSetting.jsx";
import SpinSettings from "./pages/Admin/SpinSetting/SpinSettings.jsx";
import ScratchSettings from "./pages/Admin/ScratchSetting/scratchsettings";
import MobileContent from "./pages/Admin/MobileContent/MobileContent.jsx";
import ReferralSetting from "./pages/Admin/ReferralSetting/ReferralSetting.jsx";
import Saveorder from "./pages/Digigoldmanagement/Saveorderlist.jsx";
import Siporder from "./pages/Digigoldmanagement/Siporderlist.jsx";
import Sellorder from "./pages/Digigoldmanagement/Sellorderlist.jsx";
import ContestManage from "./pages/ContestManagement/contestmanage.jsx";
import ContestNotifications from "./pages/ContestManagement/ContestNotifications.jsx";
import Puritymanagement from "./pages/Admin/Puritymanagment/Puritymanagment.jsx";
import Digispecial from "./pages/Digigoldmanagement/Digispecialbonus.jsx";
import BuyOrder from "./pages/Digigoldmanagement/Digipurcharseorder.jsx";
import ChangePassword from "./pages/Admin/ChangePassword/ChangePassword.jsx";
// import MobileContent from "./pages/Admin/MobileContent/MobileContent.jsx"
// import ChangePassword from "./pages/Admin/ChangePassword/ChangePassword.jsx";
// import InvestmentRestrictionSettings from "./pages/Admin/InvestmentRestriction/InvestmentRestriction.jsx";
import InvestmentRestrictionSettings from "./pages/Admin/InvestmentRestriction/InvestmentRestrictionSettings.jsx";
import GiftCard from "./pages/GiftCard/GiftCard.jsx";
import PartialPayment from "./pages/Admin/PartialPaymentSetting/PartialPaymentSettings.jsx";
import RedeemSettings from "./pages/Admin/RedeemSettings/RedeemSettings.jsx";
import PaymentAlertDueSettings from "./pages/Admin/PaymentAlertDueSettings/PaymentAlertDueSettings";
import WithdrawalSettings from "./pages/Admin/WithdrawalLimitSetting/WithdrawalLimitSettings.jsx";
import CouponCode from "./pages/CouponCode/CouponCode.jsx";
import ManageCms from "./pages/ManagePages/ManagePages.jsx";

import Reedemcash from "./pages/sellgoldpayment/Reedemcash.jsx";
import Pendinggoldpayment from "./pages/sellgoldpayment/Pendinggoldpayment.jsx";
import Paidgoldpayment from "./pages/sellgoldpayment/Paidgoldpayment.jsx";

import Navigation from "./pages/Admin/NavigationManagement/NavigationManagement.jsx";
import Builder from "./pages/MobileHomePageManagement/HomePageManagement.jsx";
import Deeplink from "./pages/Admin/DeeplinkManagement/DeeplinkManagement.jsx";
import EcomBuilder from "./pages/MobileHomePageManagement/EcommerceHomePage.jsx";
import ChitSchemeList from "./pages/Chit Management/ChitScheme/ChitSchemeList.jsx";
import ChitGiftList from "./pages/Chit Management/ChitGiftList/ChitGiftList.jsx";
import ChitOfferProduct from "./pages/Chit Management/ChitOfferProduct/ChitOfferProduct.jsx";
import CouponVoucher from "./pages/Chit Management/CouponVoucher/CouponVoucher.jsx";
import PosManagement from "./pages/Admin/POSManagement/PosManagement.jsx";
import SidebarMenuManager from "./pages/MobileHomePageManagement/MobileSidebarManagement.jsx";
import FooterMenu from "./pages/MobileHomePageManagement/MobileFooterManager.jsx";
import MenuManager from "./pages/MobileHomePageManagement/MobileMenuManager.jsx";
import Storelist from "./pages/Admin/Storelocationmanagement/Storelist.jsx";
import Gallerymanagement from "./pages/Admin/Gallerymanagement/Gallery.jsx";

import GalleryList from "./pages/Admin/Gallerymanagement/Gallerylist.jsx";
import ChitClosing from "./pages/Chit Management/ChitClosingOrders/ChitClosingOrders.jsx";
import ReviewList from "./pages/Admin/ReviewSetting/ReviewList.jsx";

import Welcome from "./pages/Welcome Page/Welcome.jsx";
import WebBuilder from "./pages/WebHomePageManagement/HomePageManagement.jsx";
import WebMenuManagement from "./pages/WebHomePageManagement/WebMenuManager.jsx";
import ChitNewOrder from "./pages/Chit Management/ChitNewOrder/ChitNewOrder.jsx";
import ChitOrderPrefix from "./pages/Chit Management/InvoiceManagement/InvoicePrefix.jsx";
import ManageWebSlider from "./pages/ManageWebSlider/ManageWebSlider.jsx";
import ChitList from "./pages/Chit Management/ChitNewOrder/ChitList.jsx";
import ChitView from "./pages/Chit Management/ChitNewOrder/ChitView.jsx";
import ChitDue from "./pages/Chit Management/ChitNewOrder/ChitDue.jsx";
import Popup from "./pages/Admin/PopupManagement/PopupManagement.jsx";
import PawnBrokingSettings from "./pages/PawnBrokingSettings/Settings.jsx";
import CreatePawnLoan from "./pages/PawnBrokingSettings/CreateLoan.jsx";
import CustomerTable from "./pages/Customer/CustomerTable.jsx";
import CustomerPage from "./pages/Customer/CustomerPage.jsx";
import UserStatusSettings from "./pages/Customer/UserStatusSettings .jsx";
import PawnLoanList from "./pages/PawnBrokingSettings/LoanList.jsx";
import CashForGoldSettings from "./pages/CashForGold/CashforgoldSettings.jsx";
import CashForGold from "./pages/CashForGold/Cashforgold.jsx";
import CashForGoldList from "./pages/CashForGold/Cashforgoldlist.jsx";
import CustomerViewPage from "./pages/Customer/CustomerViewPage.jsx";
import CustomerLedger from "./pages/Customer/Customerledger.jsx";
import Paydues from "./pages/Chit Management/ChitPayDues/ChitPayDues.jsx";
//  billing

import BillingPanelPage from "./components/admin/BillingPanelPage.jsx";

import NotificationLogPage from "./pages/Notification/NotificationLogPage.jsx";
import ReferralList from "./pages/Referralmanagement/ReferralList.jsx";

import TestAccount from "./pages/TestAccount/TestAccount.jsx";
import Signature from "./pages/Admin/SignatureSetting/Signature.jsx";
import CronManagement from "./pages/CronSettings/CronManagement.jsx";
import ChitDashboard from "./pages/Chit Management/ChitDashboard.jsx";
import DigigoldDashboard from "./pages/Digigoldmanagement/DigigoldDashboard.jsx";
import MyProfile from "./pages/Customer/MyProfile.jsx"
import ContactUsTable from "./pages/ContactUs/contactUs.jsx";
import WhatsappDynamicTemplatesPage from "./pages/Notification/WhatsappDynamicTemplatesPage.jsx";
import ScheduledNotifications from "./pages/Notification/ScheduledNotifications.jsx";
import BlogCategory from "./pages/Blogs/BlogCategory.jsx";
import BlogSettings from "./pages/Blogs/BlogSettings.jsx";
import Employee from "./pages/Employee/Employee.jsx";
import Roles from "./pages/Roles/Roles.jsx";   // was: import roles from ...
import SubscribersList from "./pages/EmailSubscriber/SubscribersList.jsx";
import TestAccountTransactions from "./pages/TestAccount/TestAccountTransactions";
import FaqCategory from "./pages/HelpAndSupport/Category/FaqCategory.jsx";
import FaqQuestionAnswer from "./pages/HelpAndSupport/QuestionAndAnswer/FaqQuestionAnswer.jsx";
import FaqContactUs from "./pages/HelpAndSupport/ContactUs/FaqContactUs.jsx";
import Ticket from "./pages/HelpAndSupport/Ticket/Ticket/Ticket.jsx";
import TicketCategory from "./pages/HelpAndSupport/Ticket/TicketCategory/TicketCategory.jsx";
import TicketList from "./pages/HelpAndSupport/Ticket/Ticket List/TicketList.jsx";
import ChatbotQuestionSettings from "./pages/HelpAndSupport/ChatBot/ChatbotQuestionSettings.jsx";
import Reports from "./pages/Customer/Reports.jsx";
import SaveOrderReport from "./pages/Customer/SaveOrderReport.jsx";
import SupportChat from "./pages/HelpAndSupport/Chat/SupportChat.jsx";
import OrderNotifications from "./pages/Admin/OrderNotifications/OrderNotifications.jsx";
import SaveGoldCustomerReport from "./pages/Customer/SaveGoldCustomerReport.jsx";
import SellOrderCustomerReport from "./pages/Customer/SellOrderCustomerReport.jsx";
import SellOrderReport from "./pages/Customer/SellOrderReport.jsx";
import BuyGoldOrderReport from "./pages/Customer/BuyGoldOrderReport.jsx";
import BuyGoldCustomerReport from "./pages/Customer/BuyGoldCustomerReport.jsx";
import SipGoldCustomerReport from "./pages/Customer/SipGoldCustomerReport.jsx";
import SipGoldOrderReport from "./pages/Customer/SipGoldOrderReport.jsx";
import ChitCustomerReport from "./pages/Customer/ChitCustomerReport.jsx";
import ChitCustomerDetail from "./pages/Customer/ChitCustomerDetail.jsx";
import ChitClosingList from "./pages/Customer/ChitClosingList.jsx";
import ChitClosingDetail from "./pages/Customer/ChitClosingDetail.jsx";
import ChitPayDueDetail from "./pages/Customer/ChitPayDueDetail.jsx";
import ChitPayDueReport from "./pages/Customer/ChitPayDueReport.jsx";
import RewardReportDetail from "./pages/Customer/RewardReportDetail.jsx";
import RewardReportList from "./pages/Customer/RewardReportList.jsx";
import CustomerBulkUploadPage from "./pages/BulkUpload/CustomerUpload.jsx";
import ChitBulkUploadPage from "./pages/BulkUpload/ChitBulkUploadPage.jsx";
import ChitTransactionBulkUploadPage from "./pages/BulkUpload/ChitTransactionBulkUploadPage.jsx";
import KycManagement from "./pages/Customer/Kycverification.jsx";

import PushNotificationContent from "./pages/Notification/PushNotificationContent.jsx";
const queryClient = new QueryClient();
const BackButtonHandler = () => {
  useAndroidBackButton();
  return null;
};

const App = () => {
  useDateFormat();

  useEffect(() => {
    const theme = localStorage.getItem("theme");
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Sonner position="top-center" richColors />
        <BrowserRouter>
        <BackButtonHandler /> 
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              element={
                <ProtectedRoute>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<Dashboard />} />
              <Route
                path="/manage-mobile-slider"
                element={<ManageMobileSlider />}
              />
              <Route
                path="/metal-other-charges"
                element={<MetalOtherCharges />}
              />
              <Route path="/interest-setting" element={<IntrestSetting />} />
              <Route path="/spin-setting" element={<SpinSettings />} />
              <Route path="/scratch-setting" element={< ScratchSettings />} />

              <Route path="/purity-management" element={<Puritymanagement />} />
              <Route path="/digi-special-bonus" element={<Digispecial />} />

              <Route path="/mobile-content" element={<MobileContent />} />
              <Route path="/referral-setting" element={<ReferralSetting />} />

              {/* <Route path="/digigold-order" element={<Digigoldorder />} />
               <Route path="/digigold-plan" element={<Digigoldplan  />} /> */}
              <Route path="/digigold-new-order" element={<Neworder />} />
              {/* <Route path="/digigold-dashboard" element={<Digigolddashboard />} /> */}
              <Route path="/change-password" element={<ChangePassword />} />
              <Route path="/payment-gateway" element={<PaymentGateway />} />
              <Route path="/site-settings" element={<SiteSettings />} />
              
              <Route path="/digigold-plan" element={<Digigoldplan />} />
              <Route
                path="/post-payment-adjustment"
                element={<PostPaymentAdjustment />}
              />
              <Route
                path="/partial-payment-settings"
                element={<PartialPayment />}
              />
              <Route path="/redeem-settings" element={<RedeemSettings />} />
              <Route
                path="/payment-alert-due"
                element={<PaymentAlertDueSettings />}
              />
              <Route path="/verify-transactions" element={<Transactionverify />} />
              <Route path="/digigold-saveorder" element={<Saveorder />} />
              <Route path="/digigold-siporder" element={<Siporder />} />
              <Route path="/digigold-sellorder" element={<Sellorder />} />
              <Route path="/digigold-buyorder" element={<BuyOrder />} />
              <Route path="/digigold-sell-create-order" element={<SellNewOrder />} />
              <Route path="/chit-paydues-list" element={<Paydues />} />

              <Route path="/order-notifications" element={<OrderNotifications />} />
              {/* <Route path="/investment-restriction" element={<InvestmentRestrictionSettings/>} /> */}
              <Route
                path="/kyc-restriction"
                element={<InvestmentRestrictionSettings />}
              />
              <Route path="/kyc-verify" element={<KycManagement />} />
              <Route path="/gift-card" element={<GiftCard />} />
              <Route
                path="/withdrawal-settings"
                element={<WithdrawalSettings />}
              />
              <Route path="/coupon-code" element={<CouponCode />} />
              <Route path="/manage-pages" element={<ManageCms />} />
              <Route path="/chit-scheme-list" element={<ChitSchemeList />} />
              <Route path="/redeem-by-cash" element={<Reedemcash />} />
              <Route
                path="/sellgold-payment-pending"
                element={<Pendinggoldpayment />}
              />
              <Route
                path="/sellgold-payment-paid"
                element={<Paidgoldpayment />}
              />
              <Route path="/navigation-management" element={<Navigation />} />
              <Route path="/deeplink-management" element={<Deeplink />} />
              <Route path="/contest-management" element={<ContestManage />} />
              <Route path="/contest-notifications" element={<ContestNotifications />} />
              <Route path="/mobile-builder" element={<Builder />} />
              <Route path="/ecommerce-builder" element={<EcomBuilder />} />
              <Route path="/chit-gift-list" element={<ChitGiftList />} />
              <Route
                path="/chit-offer-product"
                element={<ChitOfferProduct />}
              />
              <Route path="/coupon-voucher" element={<CouponVoucher />} />
              <Route path="/pos-management" element={<PosManagement />} />
              <Route path="/mobile-Menu-builder" element={<MenuManager />} />
              <Route path="/store-management" element={<Storelist />} />
              {/* <Route path="/gallery-management" element={<Gallerymanagement />} /> */}
              <Route path="/gallery-management" element={<GalleryList />} />
              <Route path="/review-management" element={<ReviewList />} />
              <Route path="/welcome-screen" element={<Welcome />} />
              <Route path="/web-builder" element={<WebBuilder />} />
              <Route path="/web-Menu-builder" element={<WebMenuManagement />} />
              <Route path="/manage-web-slider" element={<ManageWebSlider />} />
              <Route path="/chit-new-order" element={<ChitNewOrder />} />
              <Route path="/invoice-and-prefix" element={<ChitOrderPrefix />} />
              <Route path="/chit-list" element={<ChitList />} />
              <Route path="/chit-list/view/:id" element={<ChitView />} />
              <Route path="/chit-new-order/:id" element={<ChitNewOrder />} />
              <Route path="/chit-due" element={<ChitDue />} />
              <Route path="/chit-closing-request" element={<ChitClosing />} />
              <Route path="/popup-management" element={<Popup />} />
              <Route path="/my-profile" element={<MyProfile />} />
              <Route path="/roles-list" element={<Roles />} />
              <Route path="/employee-list" element={<Employee />} />
              <Route
                path="/pawn-broking-settings"
                element={<PawnBrokingSettings />}
              />
              <Route
                path="/pawn-broking-create-loan"
                element={<CreatePawnLoan />}
              />
              <Route path="/customers" element={<CustomerTable />} />
              <Route path="/customers/create" element={<CustomerPage />} />
              <Route path="/customers/edit/:id" element={<CustomerPage />} />
              <Route path="/customer-ledger" element={<CustomerLedger />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/reports/save-order" element={<SaveOrderReport />} />
              <Route path="/reports/sell-order" element={<SellOrderReport />} />
              <Route path="/reports/buy-order-report" element={<BuyGoldOrderReport />} />
              <Route path="/reports/sip-order" element={<SipGoldOrderReport />} />
              <Route path="reports/chit-create-order" element={<ChitCustomerReport />} />
              <Route path="/reports/chit-cancel-order" element={<ChitClosingList />} />
              <Route path="/reports/chit-pay-due-report" element={<ChitPayDueReport />} />
              <Route path="/reports/reward-report" element={<RewardReportList />} />
              <Route path="/save-order-report/customer/:userId" element={<SaveGoldCustomerReport />} />
              <Route path="/sell-order-report/customer/:userId" element={<SellOrderCustomerReport />} />
              <Route path="/buy-order-report/customer/:userId" element={<BuyGoldCustomerReport />} />
              <Route path="/sip-order-report/customer/:userId" element={<SipGoldCustomerReport />} />
              <Route path="/chit-order-report/customer/:userId" element={<ChitCustomerDetail />} />
              <Route path="/chit-closing-report/:id" element={<ChitClosingDetail />} />
              <Route path="/chit-pay-due-report/:id" element={<ChitPayDueDetail />} />
              <Route path="/reports/reward-report/:id" element={<RewardReportDetail />} />

              <Route
                path="/user-status-settings"
                element={<UserStatusSettings />}
              />
              <Route
                path="/pawn-broking-loan-list"
                element={<PawnLoanList />}
              />
              <Route
                path="/cash-for-gold-settings"
                element={<CashForGoldSettings />}
              />
              <Route path="/cash-for-gold-list" element={<CashForGoldList />} />
              <Route path="/cash-for-gold" element={<CashForGold />} />
              {/* <Route path="/pawn-broking-loan-list" element={<PawnLoanList/>}/> */}
              <Route
                path="/customers/view/:id"
                element={<CustomerViewPage />}
              />
              {/* Customer Bulk Upload Bulk Upload */}
              <Route path="/customer-bulk-upload" element={<CustomerBulkUploadPage/>} />
              {/* Chit Order Bulk Upload */}
              <Route path="/chit-order-upload" element={<ChitBulkUploadPage/>} />
              {/* Chit Transaction Bulk Upload */}
              <Route path="/chit-transaction-upload" element={<ChitTransactionBulkUploadPage/>} />

              {/* billing */}
              {/* <Route path="/billing-panel" element={<BillingPanelPage />} /> */}
              <Route path="/billing-panel/*" element={<BillingPanelPage />} />

              <Route
                path="/notification-logs"
                element={<NotificationLogPage />}
              />
              <Route path="/test-account" element={<TestAccount />} />
              <Route path="/signature-management" element={<Signature />} />

              <Route
                path="/notification-logs"
                element={<NotificationLogPage />}
              />
              <Route path="/referral-list" element={<ReferralList />} />
              <Route path="/cron-settings" element={<CronManagement />} />
              <Route path="/chit-dashboard" element={<ChitDashboard />} />
              <Route path="/digigold-dashboard" element={<DigigoldDashboard />} />
              <Route path="/contact-us" element={<ContactUsTable />} />
              <Route path="/whatsapp-dynamic-template" element={<WhatsappDynamicTemplatesPage />} />
              <Route path="/scheduled-notification" element={<ScheduledNotifications />} />
              <Route
                path="/push-notification-content"
                element={<PushNotificationContent />}
              />
              <Route path="/blog-category" element={<BlogCategory />} />
              <Route path="/blog-setting" element={<BlogSettings />} />
              <Route path="/subscriber-list" element={<SubscribersList />} />
              <Route path="/test-account/:id/transactions" element={<TestAccountTransactions />} />
              <Route path="/faq-category" element={<FaqCategory />} />
              <Route path="/faq-question-answer" element={<FaqQuestionAnswer />} />
              <Route path="/faq-contact-us" element={<FaqContactUs />} />
              <Route path="/ticket" element={<Ticket />} />
              <Route path="/ticket-category" element={<TicketCategory />} />
              <Route path="/ticket-list" element={<TicketList />} />
              <Route path="/chatbot-questions" element={<ChatbotQuestionSettings />} />
              <Route path="/support-chat" element={<SupportChat />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};


export default App;