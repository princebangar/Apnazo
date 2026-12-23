import { Suspense, lazy } from "react"
import { Routes, Route } from "react-router-dom"
import ProtectedRoute from "@food/components/ProtectedRoute"
import Loader from "@food/components/Loader"
import BrandSplash from "@/shared/components/BrandSplash"
import { lazyWithPreload } from "@/shared/utils/lazyPreload"
import RestaurantLayout from "@food/components/restaurant/RestaurantLayout"

// The panel's pages: each loads on its own, and all of them load in the background once the panel is open
// (PANEL_PAGES, see RestaurantLayout), so a click in the sidebar or the top bar opens its page with no wait.
const panelPage = (name, factory) => lazyWithPreload(`panel:${name}`, factory)
const AllOrdersPage = panelPage("AllOrdersPage", () => import("@food/pages/restaurant/AllOrdersPage"))
const Dashboard = panelPage("Dashboard", () => import("@food/pages/restaurant/Dashboard"))
const OrdersMain = panelPage("OrdersMain", () => import("@food/pages/restaurant/OrdersMain"))
const RestaurantNotifications = panelPage("RestaurantNotifications", () => import("@food/pages/restaurant/Notifications"))
const RestaurantOnboarding = panelPage("RestaurantOnboarding", () => import("@food/pages/restaurant/Onboarding"))
const CouponListPage = panelPage("CouponListPage", () => import("@food/pages/restaurant/CouponListPage"))
const FreebieOffersPage = panelPage("FreebieOffersPage", () => import("@food/pages/restaurant/FreebieOffersPage"))
const BogoOffersPage = panelPage("BogoOffersPage", () => import("@food/pages/restaurant/BogoOffersPage"))
const CombosPage = panelPage("CombosPage", () => import("@food/pages/restaurant/CombosPage"))
const AddCouponPage = panelPage("AddCouponPage", () => import("@food/pages/restaurant/AddCouponPage"))
const EditCouponPage = panelPage("EditCouponPage", () => import("@food/pages/restaurant/EditCouponPage"))
const MenuCategoriesPage = panelPage("MenuCategoriesPage", () => import("@food/pages/restaurant/MenuCategoriesPage"))
const DeliverySettings = panelPage("DeliverySettings", () => import("@food/pages/restaurant/DeliverySettings"))
const GstSettings = panelPage("GstSettings", () => import("@food/pages/restaurant/GstSettings"))
const DeliveryRadius = panelPage("DeliveryRadius", () => import("@food/pages/restaurant/DeliveryRadius"))
const RushHour = panelPage("RushHour", () => import("@food/pages/restaurant/RushHour"))
const OutletTimings = panelPage("OutletTimings", () => import("@food/pages/restaurant/OutletTimings"))
const DaySlots = panelPage("DaySlots", () => import("@food/pages/restaurant/DaySlots"))
const OutletInfo = panelPage("OutletInfo", () => import("@food/pages/restaurant/OutletInfo"))
const RatingsReviews = panelPage("RatingsReviews", () => import("@food/pages/restaurant/RatingsReviews"))
const EditOwner = panelPage("EditOwner", () => import("@food/pages/restaurant/EditOwner"))
const EditCuisines = panelPage("EditCuisines", () => import("@food/pages/restaurant/EditCuisines"))
const EditRestaurantAddress = panelPage("EditRestaurantAddress", () => import("@food/pages/restaurant/EditRestaurantAddress"))
const Inventory = panelPage("Inventory", () => import("@food/pages/restaurant/Inventory"))
const StockManager = panelPage("StockManager", () => import("@food/pages/shared/StockManager"))
const Feedback = panelPage("Feedback", () => import("@food/pages/restaurant/Feedback"))
const ShareFeedback = panelPage("ShareFeedback", () => import("@food/pages/restaurant/ShareFeedback"))
const DishRatings = panelPage("DishRatings", () => import("@food/pages/restaurant/DishRatings"))
const RestaurantSupport = panelPage("RestaurantSupport", () => import("@food/pages/restaurant/RestaurantSupport"))
const FssaiDetails = panelPage("FssaiDetails", () => import("@food/pages/restaurant/FssaiDetails"))
const FssaiUpdate = panelPage("FssaiUpdate", () => import("@food/pages/restaurant/FssaiUpdate"))
const Hyperpure = panelPage("Hyperpure", () => import("@food/pages/restaurant/Hyperpure"))
const ItemDetailsPage = panelPage("ItemDetailsPage", () => import("@food/pages/restaurant/ItemDetailsPage"))
const HubFinance = panelPage("HubFinance", () => import("@food/pages/restaurant/HubFinance"))
const Earnings = panelPage("Earnings", () => import("@food/pages/restaurant/Earnings"))
const Documents = panelPage("Documents", () => import("@food/pages/restaurant/Documents"))
const FinanceDetailsPage = panelPage("FinanceDetailsPage", () => import("@food/pages/restaurant/FinanceDetailsPage"))
const WithdrawalHistoryPage = panelPage("WithdrawalHistoryPage", () => import("@food/pages/restaurant/WithdrawalHistoryPage"))
const PhoneNumbersPage = panelPage("PhoneNumbersPage", () => import("@food/pages/restaurant/PhoneNumbersPage"))
const DownloadReport = panelPage("DownloadReport", () => import("@food/pages/restaurant/DownloadReport"))
const ManageOutlets = panelPage("ManageOutlets", () => import("@food/pages/restaurant/ManageOutlets"))
const UpdateBankDetails = panelPage("UpdateBankDetails", () => import("@food/pages/restaurant/UpdateBankDetails"))
const ZoneSetup = panelPage("ZoneSetup", () => import("@food/pages/restaurant/ZoneSetup"))
const DiningReservations = panelPage("DiningReservations", () => import("@food/pages/restaurant/DiningReservations"))
const RestaurantStatus = panelPage("RestaurantStatus", () => import("@food/pages/restaurant/RestaurantStatus"))
const ExploreMore = panelPage("ExploreMore", () => import("@food/pages/restaurant/ExploreMore"))
const Analytics = panelPage("Analytics", () => import("@food/pages/restaurant/Analytics"))

const Welcome = lazy(() => import("@food/pages/restaurant/auth/Welcome"))
const RestaurantAuth = lazyWithPreload("restaurant-auth", () => import("@food/pages/restaurant/auth/RestaurantAuth"))
const authPage = (page) => <Suspense fallback={<BrandSplash partner />}><RestaurantAuth page={page} /></Suspense>
const ForgotPassword = lazy(() => import("@food/pages/restaurant/auth/ForgotPassword"))
const VerificationPending = lazy(() => import("@food/pages/restaurant/auth/VerificationPending"))

/** Preload keys, the pages used most first. */
export const PANEL_PAGES = ["OrdersMain", "Dashboard", "RestaurantNotifications", "AllOrdersPage", "Inventory", "StockManager", "Earnings", "HubFinance", "CouponListPage", "Analytics", "OutletInfo", "RestaurantSupport", "RatingsReviews", "RestaurantOnboarding", "FreebieOffersPage", "BogoOffersPage", "CombosPage", "AddCouponPage", "EditCouponPage", "MenuCategoriesPage", "DeliverySettings", "GstSettings", "DeliveryRadius", "RushHour", "OutletTimings", "DaySlots", "EditOwner", "EditCuisines", "EditRestaurantAddress", "Feedback", "ShareFeedback", "DishRatings", "FssaiDetails", "FssaiUpdate", "Hyperpure", "ItemDetailsPage", "Documents", "FinanceDetailsPage", "WithdrawalHistoryPage", "PhoneNumbersPage", "DownloadReport", "ManageOutlets", "UpdateBankDetails", "ZoneSetup", "DiningReservations", "RestaurantStatus", "ExploreMore"].map((n) => `panel:${n}`)

export default function RestaurantRouter() {
  return (
    <Suspense fallback={<Loader />}>
      <Routes>
        {/* Auth Routes */}
        <Route path="welcome" element={<Welcome />} />
        <Route path="login" element={authPage("login")} />
        <Route path="otp" element={authPage("otp")} />
        <Route path="signup" element={authPage("signup")} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="pending-verification" element={<VerificationPending />} />
        <Route path="onboarding" element={<RestaurantOnboarding />} />

        {/* Protected Routes — wrapped in the desktop shell (sidebar at lg+) */}
        <Route element={<RestaurantLayout preload={PANEL_PAGES} />}>
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><OrdersMain /></ProtectedRoute>} path="" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><Dashboard /></ProtectedRoute>} path="dashboard" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><RestaurantNotifications /></ProtectedRoute>} path="notifications" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><AllOrdersPage /></ProtectedRoute>} path="orders/all" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><CouponListPage /></ProtectedRoute>} path="coupon" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><FreebieOffersPage /></ProtectedRoute>} path="free-item-offers" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><BogoOffersPage /></ProtectedRoute>} path="bogo-offers" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><CombosPage /></ProtectedRoute>} path="combos" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><AddCouponPage /></ProtectedRoute>} path="coupon/new" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><EditCouponPage /></ProtectedRoute>} path="coupon/:id/edit" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><DeliverySettings /></ProtectedRoute>} path="delivery-settings" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><GstSettings /></ProtectedRoute>} path="gst-settings" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><DeliveryRadius /></ProtectedRoute>} path="delivery-radius" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><RushHour /></ProtectedRoute>} path="rush-hour" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><MenuCategoriesPage /></ProtectedRoute>} path="menu-categories" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><RestaurantStatus /></ProtectedRoute>} path="status" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><ExploreMore /></ProtectedRoute>} path="explore" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><Analytics /></ProtectedRoute>} path="analytics" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><OutletTimings /></ProtectedRoute>} path="outlet-timings" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><DaySlots /></ProtectedRoute>} path="outlet-timings/:day" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><OutletInfo /></ProtectedRoute>} path="outlet-info" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><RatingsReviews /></ProtectedRoute>} path="ratings-reviews" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><EditOwner /></ProtectedRoute>} path="edit-owner" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><EditCuisines /></ProtectedRoute>} path="edit-cuisines" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><EditRestaurantAddress /></ProtectedRoute>} path="edit-address" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><Inventory /></ProtectedRoute>} path="inventory" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><StockManager scope="restaurant" /></ProtectedRoute>} path="stock" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><Feedback /></ProtectedRoute>} path="feedback" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><ShareFeedback /></ProtectedRoute>} path="share-feedback" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><DishRatings /></ProtectedRoute>} path="dish-ratings" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><RestaurantSupport /></ProtectedRoute>} path="help-centre/support" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><FssaiDetails /></ProtectedRoute>} path="fssai" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><FssaiUpdate /></ProtectedRoute>} path="fssai/update" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><Hyperpure /></ProtectedRoute>} path="hyperpure" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><ItemDetailsPage /></ProtectedRoute>} path="hub-menu/item/:id" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><HubFinance /></ProtectedRoute>} path="hub-finance" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><Earnings /></ProtectedRoute>} path="earnings" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><Documents /></ProtectedRoute>} path="documents" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><WithdrawalHistoryPage /></ProtectedRoute>} path="withdrawal-history" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><FinanceDetailsPage /></ProtectedRoute>} path="finance-details" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><PhoneNumbersPage /></ProtectedRoute>} path="phone" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><DownloadReport /></ProtectedRoute>} path="download-report" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><ManageOutlets /></ProtectedRoute>} path="manage-outlets" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><UpdateBankDetails /></ProtectedRoute>} path="update-bank-details" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><DiningReservations /></ProtectedRoute>} path="reservations" />
        <Route element={<ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><ZoneSetup /></ProtectedRoute>} path="zone-setup" />
        </Route>
      </Routes>
    </Suspense>
  )
}
