import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import DashboardLayout from "./layouts/DashboardLayout.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import CreateBroadcastPage from "./pages/CreateBroadcastPage.jsx";
import BroadcastListPage from "./pages/BroadcastListPage.jsx";
import BroadcastDetailPage from "./pages/BroadcastDetailPage.jsx";
import ApprovalsPage from "./pages/ApprovalsPage.jsx";
import RuleListPage from "./pages/RuleListPage.jsx";
import CreateRulePage from "./pages/CreateRulePage.jsx";
import RuleDetailPage from "./pages/RuleDetailPage.jsx";
import AisensyListPage from "./pages/AisensyListPage.jsx";
import AisensyDetailPage from "./pages/AisensyDetailPage.jsx";
import WhatsAppTemplatesPage from "./pages/WhatsAppTemplatesPage.jsx";
import CreateWhatsAppPage from "./pages/CreateWhatsAppPage.jsx";
import ZohoListPage from "./pages/ZohoListPage.jsx";
import ZohoDetailPage from "./pages/ZohoDetailPage.jsx";
import CreateEmailPage from "./pages/CreateEmailPage.jsx";
import CalendarPage from "./pages/CalendarPage.jsx";
import BillingPage from "./pages/BillingPage.jsx";
import { EnumsProvider } from "./context/EnumsContext.jsx";

export default function App() {
    return (
        <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
                <Route
                    element={
                        <EnumsProvider>
                            <DashboardLayout />
                        </EnumsProvider>
                    }
                >
                    <Route index element={<DashboardPage />} />
                    <Route path="calendar" element={<CalendarPage />} />
                    <Route path="broadcasts" element={<BroadcastListPage />} />
                    <Route path="broadcasts/new" element={<CreateBroadcastPage />} />
                    <Route path="broadcasts/:id" element={<BroadcastDetailPage />} />
                    <Route path="broadcasts/:id/edit" element={<CreateBroadcastPage />} />
                    <Route path="whatsapp" element={<AisensyListPage />} />
                    <Route path="whatsapp/templates" element={<WhatsAppTemplatesPage />} />
                    <Route path="whatsapp/new" element={<CreateWhatsAppPage />} />
                    <Route path="whatsapp/:campaignId" element={<AisensyDetailPage />} />
                    <Route path="email" element={<ZohoListPage />} />
                    <Route path="email/new" element={<CreateEmailPage />} />
                    <Route path="email/:campaignId" element={<ZohoDetailPage />} />
                    <Route path="billing" element={<BillingPage />} />
                    <Route path="rules" element={<RuleListPage />} />
                    <Route path="rules/new" element={<CreateRulePage />} />
                    <Route path="rules/:id" element={<RuleDetailPage />} />
                    <Route path="rules/:id/edit" element={<CreateRulePage />} />
                    <Route element={<ProtectedRoute roles={["superAdmin"]} />}>
                        <Route path="approvals" element={<ApprovalsPage />} />
                    </Route>
                </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}
