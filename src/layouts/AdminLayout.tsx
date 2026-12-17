import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  Bell,
  Calendar,
  ChevronDown,
  ClipboardList,
  CreditCard,
  DollarSign,
  Droplet,
  FileText,
  HandHeart,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Shield,
  SlidersHorizontal,
  Tag,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { OfflineIndicator } from '../components/OfflineIndicator';
import { OrgLogo } from '../components/OrgLogo';
import { ToastContainer } from '../components/ToastContainer';
import { useApp } from '../contexts/AppContext';
import { logoutCurrentUser } from '../services/authService';
import { AdminPermissionKey } from '../types';
import { toBengaliNumber } from '../utils/logic';

interface NavItemConfig {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  show: boolean;
  exact?: boolean;
}

interface NavCategoryConfig {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItemConfig[];
}

export const AdminLayout: React.FC = () => {
  const {
    firebaseUser,
    currentMemberProfile,
    effectiveRoleNameBn,
    hasPermission,
    isAdmin,
    isSuperAdmin,
    unreadNotificationsCount,
    contactSettings,
    addToast,
  } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    dashboard: true,
    members: true,
    blood: true,
    finance: false,
    events: false,
    system: false,
  });
  const location = useLocation();
  const navigate = useNavigate();

  const canAny = (...perms: AdminPermissionKey[]) => isSuperAdmin || perms.some((p) => hasPermission(p));

  const categories: NavCategoryConfig[] = useMemo(
    () => [
      {
        id: 'dashboard',
        label: 'ড্যাশবোর্ড',
        icon: LayoutDashboard,
        items: [{ to: '/admin', label: 'ড্যাশবোর্ড সংক্ষিপ্তসার', icon: LayoutDashboard, show: true, exact: true }],
      },
      {
        id: 'members',
        label: 'সদস্য ব্যবস্থাপনা',
        icon: Users,
        items: [
          { to: '/admin/members', label: 'সদস্য তালিকা ও সম্পাদনা', icon: Users, show: canAny('members.view', 'members.edit') },
          { to: '/admin/designations', label: 'পদবি ব্যবস্থাপনা', icon: Tag, show: canAny('designations.manage') },
          { to: '/admin/applications', label: 'সদস্যপদ আবেদন', icon: UserCheck, show: canAny('applications.view', 'applications.review') },
          { to: '/admin/registered-users', label: 'নতুন নিবন্ধিত ব্যবহারকারী', icon: UserPlus, show: canAny('applications.view', 'applications.review', 'members.view', 'members.edit') },
          { to: '/admin/id-cards', label: 'ডিজিটাল আইডি কার্ড', icon: BadgeCheck, show: canAny('id_cards.view', 'id_cards.manage') },
        ].filter((item) => item.show),
      },
      {
        id: 'blood',
        label: 'সহায়তা ব্যবস্থাপনা',
        icon: HandHeart,
        items: [
          { to: '/admin/assistance', label: 'মানবিক সহায়তার আবেদন', icon: HandHeart, show: canAny('assistance.manage') },
          { to: '/admin/blood', label: 'রক্তদান অনুরোধ অনুমোদন', icon: Droplet, show: canAny('blood.manage') },
          { to: '/admin/requests', label: 'আবেদন ট্র্যাকিং হাব', icon: ClipboardList, show: canAny('assistance.manage', 'blood.manage') },
        ].filter((item) => item.show),
      },
      {
        id: 'finance',
        label: 'অর্থ ও অনুদান',
        icon: DollarSign,
        items: [
          { to: '/admin/donations', label: 'অনুদান যাচাই (ব্যক্তিগত)', icon: DollarSign, show: canAny('donations.view', 'donations.verify') },
          { to: '/admin/expenses', label: 'ব্যয় ও তহবিল ব্যবস্থাপনা', icon: Receipt, show: canAny('expenses.manage') },
          { to: '/admin/payments', label: 'পেমেন্ট মাধ্যম ও হিসাব', icon: CreditCard, show: canAny('payment_accounts.manage') },
          { to: '/admin/reports', label: 'আর্থিক ও কার্যক্রম রিপোর্ট', icon: BarChart3, show: canAny('reports.view') },
        ].filter((item) => item.show),
      },
      {
        id: 'events',
        label: 'ইভেন্ট ও প্রচার',
        icon: Calendar,
        items: [
          { to: '/admin/events', label: 'ইভেন্ট ও প্রস্তাবনা', icon: Calendar, show: canAny('events.create', 'events.edit', 'events.delete') },
          { to: '/admin/notices', label: 'নোটিশ ও ঘোষণা', icon: Bell, show: canAny('notices.manage') },
          { to: '/admin/banners', label: 'হোমপেজ ব্যানার ব্যবস্থাপনা', icon: SlidersHorizontal, show: canAny('banner.manage', 'gallery.manage') },
          { to: '/admin/gallery', label: 'মিডিয়া গ্যালারি', icon: ImageIcon, show: canAny('gallery.manage') },
        ].filter((item) => item.show),
      },
      {
        id: 'system',
        label: 'যোগাযোগ ও সেটিংস',
        icon: Settings,
        items: [
          { to: '/admin/roles', label: 'এডমিন রোল ও অনুমতি', icon: Shield, show: canAny('roles.manage') },
          { to: '/admin/audit-logs', label: 'অপরিবর্তনীয় অডিট লগ', icon: Activity, show: canAny('audit_logs.view') },
          { to: '/admin/settings', label: 'সংস্থা ও সিস্টেম সেটিংস', icon: Settings, show: canAny('settings.manage') },
        ].filter((item) => item.show),
      },
    ].filter((cat) => cat.items.length > 0),
    [isSuperAdmin, hasPermission]
  );

  useEffect(() => {
    const activeCat = categories.find((cat) =>
      cat.items.some((item) =>
        item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to)
      )
    );
    if (activeCat) {
      setOpenCategories((prev) => ({ ...prev, [activeCat.id]: true }));
    }
  }, [location.pathname, categories]);

  const toggleCategory = (id: string) => {
    setOpenCategories((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!firebaseUser || !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 mx-auto flex items-center justify-center">
            <Shield className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">প্রশাসনিক প্রবেশাধিকার সংরক্ষিত</h1>
          <p className="text-sm text-slate-600">
            এই প্যানেলে প্রবেশ করতে অনুমোদিত ও সক্রিয় এডমিন অ্যাকাউন্ট দিয়ে সাইন-ইন করতে হবে। আপনার প্রশাসনিক দায়িত্ব সাময়িক স্থগিত বা বাতিল হলে এখানে প্রবেশ করা যাবে না।
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to="/"
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              হোমপেজে ফিরুন
            </Link>
            <Link
              to="/login"
              className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800"
            >
              সাইন ইন করুন
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await logoutCurrentUser();
    addToast({ type: 'info', title: 'এডমিন সেশন থেকে সাইন আউট সম্পন্ন হয়েছে' });
    navigate('/');
  };

  const renderCategoryList = (onItemClick?: () => void) => (
    <nav className="flex-1 overflow-y-auto p-3 space-y-2" aria-label="প্রশাসনিক সাইডবার নেভিগেশন">
      {categories.map((cat) => {
        const CatIcon = cat.icon;
        const isOpen = Boolean(openCategories[cat.id]);
        const hasActiveChild = cat.items.some((item) =>
          item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to)
        );
        return (
          <div key={cat.id} className="space-y-1">
            <button
              type="button"
              onClick={() => toggleCategory(cat.id)}
              aria-expanded={isOpen}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                hasActiveChild
                  ? 'bg-slate-800 text-emerald-400'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <CatIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">{cat.label}</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {isOpen && (
              <div className="space-y-0.5 pl-2 border-l border-slate-800 ml-3">
                {cat.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.exact}
                      onClick={onItemClick}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition ${
                          isActive
                            ? 'bg-emerald-700 text-white'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <ToastContainer />
      <OfflineIndicator />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-72 bg-slate-900 text-slate-200 flex-col shrink-0 border-r border-slate-800 no-print">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <OrgLogo
            logoUrl={contactSettings.logoUrl}
            logoUpdatedAt={contactSettings.logoUpdatedAt}
            alt="সাউদাস"
            className="w-9 h-9 rounded-xl object-cover"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">সাউদাস এডমিন প্যানেল</p>
            <p className="text-xs text-emerald-400 truncate">{effectiveRoleNameBn}</p>
          </div>
        </div>

        {renderCategoryList()}

        <div className="p-4 border-t border-slate-800 space-y-2">
          <Link
            to="/"
            className="flex items-center justify-center gap-2 w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>মূল ওয়েবসাইটে ফিরুন</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full py-2 rounded-xl border border-slate-700 hover:bg-red-950/50 text-xs font-semibold text-red-300 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>সাইন আউট</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 text-slate-200 flex flex-col h-full z-10">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <OrgLogo
                  logoUrl={contactSettings.logoUrl}
                  logoUpdatedAt={contactSettings.logoUpdatedAt}
                  alt="সাউদাস"
                  className="w-8 h-8 rounded-lg object-cover shrink-0"
                />
                <span className="font-bold text-white text-sm truncate">সাউদাস এডমিন মেনু</span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                aria-label="মেনু বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderCategoryList(() => setSidebarOpen(false))}
            <div className="p-4 border-t border-slate-800 space-y-2">
              <Link
                to="/"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center justify-center gap-2 w-full py-2 rounded-xl bg-slate-800 text-xs font-semibold text-white"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>মূল ওয়েবসাইটে ফিরুন</span>
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Main Admin Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              aria-label="এডমিন মেনু খুলুন"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">
                {currentMemberProfile?.name || firebaseUser.email}
              </p>
              <p className="text-xs text-slate-500 truncate">{effectiveRoleNameBn}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/notifications"
              className="relative p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 transition"
              aria-label="নোটিফিকেশন"
              title="নোটিফিকেশন"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {toBengaliNumber(unreadNotificationsCount)}
                </span>
              )}
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>সদস্য পোর্টাল</span>
            </Link>
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-xs font-semibold text-white"
            >
              <span>পাবলিক সাইট</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <ErrorBoundary resetKey={location.pathname} inline>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
};
