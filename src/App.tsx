import React, { lazy, Suspense, useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { RouteFallbackSkeleton } from './components/SkeletonCard';
import { SeoHead } from './components/SeoHead';
import { useApp } from './contexts/AppContext';
import { MainLayout } from './layouts/MainLayout';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { HomePage } from './pages/public/HomePage';

const AdminLayout = lazy(() =>
  import('./layouts/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);

// Public Pages (lazy)
const AboutPage = lazy(() =>
  import('./pages/public/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const BloodPage = lazy(() =>
  import('./pages/public/BloodPage').then((m) => ({ default: m.BloodPage }))
);
const ContactPage = lazy(() =>
  import('./pages/public/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const DonatePage = lazy(() =>
  import('./pages/public/DonatePage').then((m) => ({ default: m.DonatePage }))
);
const EventDetailsPage = lazy(() =>
  import('./pages/public/EventDetailsPage').then((m) => ({ default: m.EventDetailsPage }))
);
const EventsPage = lazy(() =>
  import('./pages/public/EventsPage').then((m) => ({ default: m.EventsPage }))
);
const GalleryPage = lazy(() =>
  import('./pages/public/GalleryPage').then((m) => ({ default: m.GalleryPage }))
);
const MembersPage = lazy(() =>
  import('./pages/public/MembersPage').then((m) => ({ default: m.MembersPage }))
);
const MissionPage = lazy(() =>
  import('./pages/public/MissionPage').then((m) => ({ default: m.MissionPage }))
);
const NoticesPage = lazy(() =>
  import('./pages/public/NoticesPage').then((m) => ({ default: m.NoticesPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/public/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/public/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const VerifyIdCardPage = lazy(() =>
  import('./pages/public/VerifyIdCardPage').then((m) => ({ default: m.VerifyIdCardPage }))
);

// Auth Pages (lazy)
const ApplicationStatusPage = lazy(() =>
  import('./pages/auth/ApplicationStatusPage').then((m) => ({ default: m.ApplicationStatusPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);

// Member Portal Pages (lazy)
const ApplicationDetailsPage = lazy(() =>
  import('./pages/member/ApplicationDetailsPage').then((m) => ({
    default: m.ApplicationDetailsPage,
  }))
);
const AssistanceApplicationPage = lazy(() =>
  import('./pages/member/AssistanceApplicationPage').then((m) => ({
    default: m.AssistanceApplicationPage,
  }))
);
const MemberDashboardPage = lazy(() =>
  import('./pages/member/MemberDashboardPage').then((m) => ({ default: m.MemberDashboardPage }))
);
const MemberIdCardPage = lazy(() =>
  import('./pages/member/MemberIdCardPage').then((m) => ({ default: m.MemberIdCardPage }))
);
const MessengerPage = lazy(() =>
  import('./pages/member/MessengerPage').then((m) => ({ default: m.MessengerPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/member/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/member/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const ProposeEventPage = lazy(() =>
  import('./pages/member/ProposeEventPage').then((m) => ({ default: m.ProposeEventPage }))
);
const SubmitBloodRequestPage = lazy(() =>
  import('./pages/member/SubmitBloodRequestPage').then((m) => ({
    default: m.SubmitBloodRequestPage,
  }))
);

// Admin Panel Pages (lazy)
const AdminApplicationsHubPage = lazy(() =>
  import('./pages/admin/AdminApplicationsHubPage').then((m) => ({
    default: m.AdminApplicationsHubPage,
  }))
);
const AdminApplicationsPage = lazy(() =>
  import('./pages/admin/AdminApplicationsPage').then((m) => ({
    default: m.AdminApplicationsPage,
  }))
);
const AdminAssistancePage = lazy(() =>
  import('./pages/admin/AdminAssistancePage').then((m) => ({ default: m.AdminAssistancePage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('./pages/admin/AdminAuditLogsPage').then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminBannersPage = lazy(() =>
  import('./pages/admin/AdminBannersPage').then((m) => ({ default: m.AdminBannersPage }))
);
const AdminBloodRequestsPage = lazy(() =>
  import('./pages/admin/AdminBloodRequestsPage').then((m) => ({
    default: m.AdminBloodRequestsPage,
  }))
);
const AdminDesignationsPage = lazy(() =>
  import('./pages/admin/AdminDesignationsPage').then((m) => ({
    default: m.AdminDesignationsPage,
  }))
);
const AdminDonationsPage = lazy(() =>
  import('./pages/admin/AdminDonationsPage').then((m) => ({ default: m.AdminDonationsPage }))
);
const AdminEventsPage = lazy(() =>
  import('./pages/admin/AdminEventsPage').then((m) => ({ default: m.AdminEventsPage }))
);
const AdminExpensesPage = lazy(() =>
  import('./pages/admin/AdminExpensesPage').then((m) => ({ default: m.AdminExpensesPage }))
);
const AdminGalleryPage = lazy(() =>
  import('./pages/admin/AdminGalleryPage').then((m) => ({ default: m.AdminGalleryPage }))
);
const AdminIdCardsPage = lazy(() =>
  import('./pages/admin/AdminIdCardsPage').then((m) => ({ default: m.AdminIdCardsPage }))
);
const AdminMembersPage = lazy(() =>
  import('./pages/admin/AdminMembersPage').then((m) => ({ default: m.AdminMembersPage }))
);
const AdminNoticesPage = lazy(() =>
  import('./pages/admin/AdminNoticesPage').then((m) => ({ default: m.AdminNoticesPage }))
);
const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminPaymentSettingsPage = lazy(() =>
  import('./pages/admin/AdminPaymentSettingsPage').then((m) => ({
    default: m.AdminPaymentSettingsPage,
  }))
);
const AdminRegisteredUsersPage = lazy(() =>
  import('./pages/admin/AdminRegisteredUsersPage').then((m) => ({
    default: m.AdminRegisteredUsersPage,
  }))
);
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminRolePermissionsPage = lazy(() =>
  import('./pages/admin/AdminRolePermissionsPage').then((m) => ({
    default: m.AdminRolePermissionsPage,
  }))
);
const AdminSystemSettingsPage = lazy(() =>
  import('./pages/admin/AdminSystemSettingsPage').then((m) => ({
    default: m.AdminSystemSettingsPage,
  }))
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function RequireAdminPermission({
  anyOf,
  children,
}: {
  anyOf: import('./types').AdminPermissionKey[];
  children: React.ReactElement;
}) {
  const { hasPermission, isSuperAdmin } = useApp();
  const allowed = isSuperAdmin || anyOf.some((p) => hasPermission(p));
  if (!allowed) {
    return (
      <div className="bg-white border border-red-200 rounded-2xl p-8 text-center space-y-3 max-w-lg mx-auto my-8">
        <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">প্রবেশাধিকার সংরক্ষিত</h1>
        <p className="text-xs sm:text-sm text-slate-600">
          আপনার বর্তমান প্রশাসনিক দায়িত্বে এই মডিউলটি ব্যবহার করার অনুমতি নেই। প্রয়োজনে সুপার অ্যাডমিনের সাথে যোগাযোগ করুন।
        </p>
        <div className="pt-2">
          <Link
            to="/admin"
            className="inline-flex items-center px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
          >
            এডমিন ড্যাশবোর্ডে ফিরুন
          </Link>
        </div>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <SeoHead />
      <Suspense fallback={<RouteFallbackSkeleton />}>
        <Routes>
          {/* Public, Auth & Member Routes with MainLayout */}
          <Route element={<MainLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/mission" element={<MissionPage />} />
            <Route path="/members" element={<MembersPage />} />
            <Route path="/blood" element={<BloodPage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:id" element={<EventDetailsPage />} />
            <Route path="/donate" element={<DonatePage />} />
            <Route path="/gallery" element={<GalleryPage />} />
            <Route path="/notices" element={<NoticesPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/verify-card" element={<VerifyIdCardPage />} />
            <Route path="/verify-card/:token" element={<VerifyIdCardPage />} />

            {/* Auth */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/auth/action" element={<ResetPasswordPage />} />
            <Route path="/auth/action/*" element={<ResetPasswordPage />} />
            <Route path="/__/auth/action" element={<ResetPasswordPage />} />
            <Route path="/application-status" element={<ApplicationStatusPage />} />

            {/* Member Portal */}
            <Route path="/dashboard" element={<MemberDashboardPage />} />
            <Route path="/id-card" element={<MemberIdCardPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/messenger" element={<MessengerPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/submit-blood-request" element={<SubmitBloodRequestPage />} />
            <Route path="/propose-event" element={<ProposeEventPage />} />
            <Route path="/assistance" element={<AssistanceApplicationPage />} />
            <Route path="/my-applications/:appType/:id" element={<ApplicationDetailsPage />} />
          </Route>

          {/* Role & Permission-Protected Admin Panel Routes */}
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route
              path="members"
              element={
                <RequireAdminPermission anyOf={['members.view', 'members.edit']}>
                  <AdminMembersPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="designations"
              element={
                <RequireAdminPermission anyOf={['designations.manage']}>
                  <AdminDesignationsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="id-cards"
              element={
                <RequireAdminPermission anyOf={['id_cards.view', 'id_cards.manage']}>
                  <AdminIdCardsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="applications"
              element={
                <RequireAdminPermission anyOf={['applications.view', 'applications.review']}>
                  <AdminApplicationsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="registered-users"
              element={
                <RequireAdminPermission
                  anyOf={['applications.view', 'applications.review', 'members.view', 'members.edit']}
                >
                  <AdminRegisteredUsersPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="donations"
              element={
                <RequireAdminPermission anyOf={['donations.view', 'donations.verify']}>
                  <AdminDonationsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="expenses"
              element={
                <RequireAdminPermission anyOf={['expenses.manage']}>
                  <AdminExpensesPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="payments"
              element={
                <RequireAdminPermission anyOf={['payment_accounts.manage']}>
                  <AdminPaymentSettingsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="blood"
              element={
                <RequireAdminPermission anyOf={['blood.manage']}>
                  <AdminBloodRequestsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="events"
              element={
                <RequireAdminPermission anyOf={['events.create', 'events.edit', 'events.delete']}>
                  <AdminEventsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="notices"
              element={
                <RequireAdminPermission anyOf={['notices.manage']}>
                  <AdminNoticesPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="gallery"
              element={
                <RequireAdminPermission anyOf={['gallery.manage']}>
                  <AdminGalleryPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="banners"
              element={
                <RequireAdminPermission anyOf={['banner.manage', 'gallery.manage']}>
                  <AdminBannersPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="assistance"
              element={
                <RequireAdminPermission anyOf={['assistance.manage']}>
                  <AdminAssistancePage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="requests"
              element={
                <RequireAdminPermission anyOf={['assistance.manage', 'blood.manage']}>
                  <AdminApplicationsHubPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="reports"
              element={
                <RequireAdminPermission anyOf={['reports.view']}>
                  <AdminReportsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="roles"
              element={
                <RequireAdminPermission anyOf={['roles.manage']}>
                  <AdminRolePermissionsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="audit-logs"
              element={
                <RequireAdminPermission anyOf={['audit_logs.view']}>
                  <AdminAuditLogsPage />
                </RequireAdminPermission>
              }
            />
            <Route
              path="settings"
              element={
                <RequireAdminPermission anyOf={['settings.manage']}>
                  <AdminSystemSettingsPage />
                </RequireAdminPermission>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}

