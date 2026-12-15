import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Droplet,
  Heart,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Phone,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { OfflineIndicator } from '../components/OfflineIndicator';
import { OrgLogo } from '../components/OrgLogo';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { ToastContainer } from '../components/ToastContainer';
import { useApp } from '../contexts/AppContext';
import { logoutCurrentUser } from '../services/authService';
import { getSafeFooterSocialLinks, toBengaliNumber } from '../utils/logic';

const PRIMARY_NAV = [
  { to: '/', label: 'হোম', exact: true },
  { to: '/blood', label: 'রক্তদান' },
  { to: '/members', label: 'সদস্যবৃন্দ' },
  { to: '/events', label: 'কর্মসূচি' },
  { to: '/donate', label: 'অনুদান' },
];

const SECONDARY_LINKS = [
  { to: '/about', label: 'আমাদের সম্পর্কে' },
  { to: '/mission', label: 'লক্ষ্য ও উদ্দেশ্য' },
  { to: '/gallery', label: 'মিডিয়া গ্যালারি' },
  { to: '/notices', label: 'নোটিশ বোর্ড' },
  { to: '/assistance', label: 'মানবিক সহায়তার আবেদন' },
  { to: '/contact', label: 'যোগাযোগ' },
];

export const MainLayout: React.FC = () => {
  const {
    firebaseUser,
    membershipLoading,
    isAdmin,
    isApprovedMember,
    unreadNotificationsCount,
    contactSettings,
    addToast,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { facebookUrl: safeFacebookUrl, youtubeUrl: safeYoutubeUrl } =
    getSafeFooterSocialLinks(contactSettings);

  const handleLogout = async () => {
    await logoutCurrentUser();
    setMobileMenuOpen(false);
    addToast({ type: 'info', title: 'সাইন আউট সম্পন্ন হয়েছে' });
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <ToastContainer />
      <OfflineIndicator />

      {/* Clean Single-Row 3-Zone Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand Zone */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <OrgLogo
              logoUrl={contactSettings.logoUrl}
              logoUpdatedAt={contactSettings.logoUpdatedAt}
              alt="সাউদাস লোগো"
              className="w-9 h-9 rounded-xl shadow-xs object-cover"
            />
            <div>
              <div className="text-base font-bold text-slate-900 leading-none">সাউদাস</div>
              <div className="text-[11px] text-emerald-700 font-medium leading-tight">
                সামাজিক উন্নয়ন দাতব্য সংস্থা
              </div>
            </div>
          </Link>

          {/* Desktop Primary Nav (5 concise items) */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="প্রধান মেনু">
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Utility Zone */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>

            {firebaseUser ? (
              <>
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

                {!membershipLoading && isApprovedMember && (
                  <Link
                    to="/messenger"
                    className="hidden sm:inline-flex p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 transition"
                    aria-label="মেসেঞ্জার"
                    title="সদস্য মেসেঞ্জার"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </Link>
                )}

                {isAdmin && (
                  <Link
                    to="/admin"
                    className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap transition"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>এডমিন প্যানেল</span>
                  </Link>
                )}

                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>পোর্টাল</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/register"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs sm:text-sm font-semibold whitespace-nowrap transition"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>সদস্য আবেদন</span>
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition"
                >
                  <LogIn className="w-4 h-4" />
                  <span>সাইন ইন</span>
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
              aria-label="অতিরিক্ত মেনু খুলুন"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Slide-Down Secondary & Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 shadow-lg">
            <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1 lg:hidden">
                <p className="text-xs font-bold text-slate-400 px-2 pb-1">মূল মেনু</p>
                {PRIMARY_NAV.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.exact}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `block px-3 py-2 rounded-lg text-sm font-semibold ${
                        isActive ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700 hover:bg-slate-50'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>

              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-400 px-2 pb-1">সংস্থা ও তথ্য</p>
                {SECONDARY_LINKS.slice(0, 3).map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `block px-3 py-2 rounded-lg text-sm font-medium ${
                        isActive ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700 hover:bg-slate-50'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>

              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-400 px-2 pb-1">সেবা ও সহায়তা</p>
                {SECONDARY_LINKS.slice(3).map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `block px-3 py-2 rounded-lg text-sm font-medium ${
                        isActive ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700 hover:bg-slate-50'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}

                <div className="pt-2 flex flex-wrap items-center gap-2">
                  <PWAInstallButton />
                  {firebaseUser && (
                    <>
                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={() => setMobileMenuOpen(false)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                          <span>এডমিন প্যানেল</span>
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>লগআউট</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Route Outlet */}
      <main className="flex-1 pb-20 md:pb-0">
        <ErrorBoundary resetKey={location.pathname} inline>
          <Outlet />
        </ErrorBoundary>
      </main>

      {/* Quiet, Structured Footer */}
      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 pb-20 md:pb-8 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <OrgLogo
                logoUrl={contactSettings.logoUrl}
                logoUpdatedAt={contactSettings.logoUpdatedAt}
                alt="সাউদাস"
                className="w-9 h-9 rounded-xl object-cover"
                eager={false}
              />
              <div>
                <h2 className="text-base font-bold text-white">{contactSettings.orgNameBn}</h2>
                <p className="text-xs text-emerald-400">{contactSettings.orgNameEn}</p>
              </div>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed max-w-md">
              মানবকল্যাণ, জরুরি রক্তদান, শিক্ষা সহায়তা, চিকিৎসা ও দুর্যোগ মোকাবেলায় নিয়োজিত একটি অরাজনৈতিক ও অলাভজনক সামাজিক স্বেচ্ছাসেবী সংগঠন।
            </p>
            <div className="text-xs text-slate-400 space-y-1 pt-1">
              <p>কেন্দ্রীয় কার্যালয়: {contactSettings.centralOfficeAddress}</p>
              <p className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span>জরুরি হটলাইন: {toBengaliNumber(contactSettings.hotlineNumber)}</span>
              </p>
              <p>ইমেইল: {contactSettings.email}</p>
            </div>
            {(safeFacebookUrl || safeYoutubeUrl) && (
              <div
                className="flex flex-wrap items-center gap-2.5 pt-2"
                aria-label="সোশ্যাল মিডিয়া লিংক"
              >
                {safeFacebookUrl && (
                  <a
                    href={safeFacebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="footer-social-facebook"
                    aria-label="SAUDAS ফেসবুক পেজ"
                    title="SAUDAS ফেসবুক পেজ"
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-[#1877F2] text-slate-200 hover:text-white border border-slate-700 hover:border-[#1877F2] text-xs font-semibold transition"
                  >
                    <svg
                      className="w-4 h-4 shrink-0"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                    </svg>
                    <span>Facebook</span>
                  </a>
                )}
                {safeYoutubeUrl && (
                  <a
                    href={safeYoutubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="footer-social-youtube"
                    aria-label="SAUDAS ইউটিউব চ্যানেল"
                    title="SAUDAS ইউটিউব চ্যানেল"
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-[#FF0000] text-slate-200 hover:text-white border border-slate-700 hover:border-[#FF0000] text-xs font-semibold transition"
                  >
                    <svg
                      className="w-4 h-4 shrink-0"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                    </svg>
                    <span>YouTube</span>
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-white">গুরুত্বপূর্ণ লিংক</h3>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><Link to="/about" className="hover:text-white transition">আমাদের সম্পর্কে</Link></li>
              <li><Link to="/mission" className="hover:text-white transition">লক্ষ্য ও উদ্দেশ্য</Link></li>
              <li><Link to="/blood" className="hover:text-white transition">জরুরি রক্তদান</Link></li>
              <li><Link to="/events" className="hover:text-white transition">কার্যক্রম ও ইভেন্ট</Link></li>
              <li><Link to="/gallery" className="hover:text-white transition">মিডিয়া গ্যালারি</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-white">নীতিমালা ও সহায়তা</h3>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><Link to="/donate" className="hover:text-white transition">অনুদান ও তহবিল সহায়তা</Link></li>
              <li><Link to="/assistance" className="hover:text-white transition">মানবিক সহায়তার আবেদন</Link></li>
              <li><Link to="/register" className="hover:text-white transition">নতুন সদস্য আবেদন</Link></li>
              <li><Link to="/privacy" className="hover:text-white transition">গোপনীয়তা নীতিমালা</Link></li>
              <li><Link to="/terms" className="hover:text-white transition">ব্যবহারের শর্তাবলি</Link></li>
            </ul>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© ২০২৬ {contactSettings.orgNameBn}। সর্বস্বত্ব সংরক্ষিত।</p>
          <p className="flex items-center gap-1 text-slate-400">
            <Heart className="w-3.5 h-3.5 text-emerald-500" />
            <span>মানবতার সেবায় ঐক্যবদ্ধ আমরা</span>
          </p>
        </div>
      </footer>

      {/* Mobile Fixed 5-Tab Bottom Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 grid grid-cols-5 h-16 no-print"
        aria-label="মোবাইল ন্যাভিগেশন"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
              isActive ? 'text-emerald-700' : 'text-slate-500'
            }`
          }
        >
          <Home className="w-5 h-5" />
          <span>হোম</span>
        </NavLink>
        <NavLink
          to="/members"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
              isActive ? 'text-emerald-700' : 'text-slate-500'
            }`
          }
        >
          <Users className="w-5 h-5" />
          <span>সদস্য</span>
        </NavLink>
        <NavLink
          to="/blood"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
              isActive ? 'text-red-600' : 'text-slate-500'
            }`
          }
        >
          <Droplet className="w-5 h-5" />
          <span>রক্তদান</span>
        </NavLink>
        <NavLink
          to="/events"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
              isActive ? 'text-emerald-700' : 'text-slate-500'
            }`
          }
        >
          <Calendar className="w-5 h-5" />
          <span>কর্মসূচি</span>
        </NavLink>
        <NavLink
          to={firebaseUser ? '/dashboard' : '/login'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
              isActive ? 'text-emerald-700' : 'text-slate-500'
            }`
          }
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>{firebaseUser ? 'পোর্টাল' : 'সাইন ইন'}</span>
        </NavLink>
      </nav>
    </div>
  );
};
