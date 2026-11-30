import { useState } from 'react';
import { Bell, LayoutDashboard, LogIn, LogOut, Menu, UserPlus, X } from 'lucide-react';
import { ASSETS } from '../data/onnorokomData';
import { CustomPageItem, Language, PublicPageId, SmartNotificationItem } from '../types/onnorokom';
import { PortalUser } from './PortalAuthPage';

interface NavbarProps {
  lang: Language;
  activePage: PublicPageId;
  authUser: PortalUser | null;
  unreadNotifications?: number;
  latestNotifications?: SmartNotificationItem[];
  customPages?: CustomPageItem[];
  onNavigate: (page: PublicPageId) => void;
  onNavigateCustomPage?: (slug: string) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenNotificationCenter?: () => void;
  onSelectNotification?: (item: SmartNotificationItem) => void;
  onLogout: () => void;
}

export function Navbar({
  lang,
  activePage,
  authUser,
  unreadNotifications = 0,
  latestNotifications = [],
  customPages = [],
  onNavigate,
  onNavigateCustomPage,
  onOpenAuth,
  onOpenNotificationCenter,
  onSelectNotification,
  onLogout,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const navItems: { id: PublicPageId; bn: string; en: string }[] = [
    { id: 'home', bn: 'হোম', en: 'Home' },
    { id: 'courses', bn: 'কোর্সসমূহ', en: 'Courses' },
    { id: 'batches', bn: 'ব্যাচ ও নোটিশ', en: 'Batches & Notices' },
    { id: 'verify', bn: 'সনদ যাচাই', en: 'Verify Cert' },
    { id: 'about', bn: 'যোগাযোগ', en: 'Contact' },
  ];

  const handleNav = (id: PublicPageId) => {
    onNavigate(id);
    setMobileMenuOpen(false);
    setBellOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthAction = (mode: 'login' | 'register') => {
    onOpenAuth(mode);
    setMobileMenuOpen(false);
    setBellOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const canUseBell = Boolean(
    authUser && (authUser.approvalStatus === 'approved' || authUser.role === 'super_admin'),
  );

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Logo + Single-Line Brand Title */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded-md py-1"
        >
          <img
            src={ASSETS.logo}
            alt="ONNOROKOM IT Official Logo"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-md object-contain bg-white border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <span className="text-base sm:text-lg font-bold tracking-tight text-[#0B2447] dark:text-white whitespace-nowrap shrink-0">
            {lang === 'bn' ? 'অন্যরকম আইটি' : 'ONNOROKOM IT'}
          </span>
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label={lang === 'bn' ? 'প্রধান নেভিগেশন' : 'Primary Navigation'}
          className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          {navItems.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                  isActive
                    ? 'border-sky-600 text-[#0B2447] dark:text-sky-400 font-semibold'
                    : 'border-transparent hover:text-[#0B2447] dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {lang === 'bn' ? item.bn : item.en}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Visible Auth (Login / Register or Bell + Dashboard / Logout) + Admission + Mobile Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          {!authUser ? (
            <>
              <button
                type="button"
                onClick={() => handleAuthAction('login')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-[#0B2447] dark:text-sky-300 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>{lang === 'bn' ? 'লগইন' : 'Login'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleAuthAction('register')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'bn' ? 'নিবন্ধন' : 'Register'}</span>
              </button>
            </>
          ) : (
            <>
              {canUseBell && (
                <div className="relative">
                  <button
                    type="button"
                    aria-label={lang === 'bn' ? 'নোটিফিকেশন দেখুন' : 'View Notifications'}
                    onClick={() => setBellOpen((prev) => !prev)}
                    className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 text-[#0B2447] dark:text-sky-300 cursor-pointer"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadNotifications > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center font-mono">
                        {unreadNotifications > 99 ? '99+' : unreadNotifications}
                      </span>
                    )}
                  </button>

                  {bellOpen && (
                    <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-3 space-y-2 z-50">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-xs font-bold text-[#0B2447] dark:text-white">
                          {lang === 'bn' ? 'সাম্প্রতিক নোটিফিকেশন' : 'Recent Notifications'}
                        </span>
                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                          {unreadNotifications} {lang === 'bn' ? 'অপঠিত' : 'unread'}
                        </span>
                      </div>

                      {latestNotifications.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">
                          {lang === 'bn' ? 'কোনো নতুন নোটিফিকেশন নেই।' : 'No recent notifications.'}
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-64 overflow-y-auto">
                          {latestNotifications.slice(0, 5).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setBellOpen(false);
                                if (onSelectNotification) {
                                  onSelectNotification(item);
                                } else if (onOpenNotificationCenter) {
                                  onOpenNotificationCenter();
                                } else {
                                  handleNav('portal');
                                }
                              }}
                              className={`w-full text-left p-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                                item.isRead
                                  ? 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                                  : 'border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/30 hover:bg-sky-100/70'
                              }`}
                            >
                              <div className="font-semibold text-[#0B2447] dark:text-white truncate">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {[item.studentName, item.batchCode, item.priority].filter(Boolean).join(' · ')}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setBellOpen(false);
                          if (onOpenNotificationCenter) {
                            onOpenNotificationCenter();
                          } else {
                            handleNav('portal');
                          }
                        }}
                        className="w-full py-2 text-xs font-semibold text-center rounded-lg bg-[#0B2447] hover:bg-sky-700 text-white cursor-pointer"
                      >
                        {lang === 'bn' ? 'নোটিফিকেশন সেন্টার খুলুন →' : 'Open Notification Center →'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => handleNav('portal')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer"
              >
                <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setBellOpen(false);
                  onLogout();
                }}
                aria-label={lang === 'bn' ? 'লগআউট' : 'Logout'}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-2 text-xs sm:text-sm font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'bn' ? 'লগআউট' : 'Logout'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => handleNav('admission')}
            className="hidden md:inline-flex items-center justify-center px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
          >
            {lang === 'bn' ? 'অনলাইন ভর্তি' : 'Admission'}
          </button>

          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-label={
              mobileMenuOpen
                ? lang === 'bn'
                  ? 'মেনু বন্ধ করুন'
                  : 'Close menu'
                : lang === 'bn'
                  ? 'মেনু খুলুন'
                  : 'Open menu'
            }
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 space-y-2">
          <nav
            aria-label={lang === 'bn' ? 'মোবাইল নেভিগেশন' : 'Mobile Navigation'}
            className="flex flex-col space-y-1"
          >
            {navItems.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`text-left px-3 py-2.5 text-base font-medium rounded-lg transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {lang === 'bn' ? item.bn : item.en}
                </button>
              );
            })}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleNav('gallery')}
                className="text-left px-3 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
              >
                {lang === 'bn' ? 'গ্যালারি' : 'Gallery'}
              </button>
              <button
                type="button"
                onClick={() => handleNav('career')}
                className="text-left px-3 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
              >
                {lang === 'bn' ? 'ক্যারিয়ার' : 'Career'}
              </button>
              <button
                type="button"
                onClick={() => handleNav('support')}
                className="text-left px-3 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
              >
                {lang === 'bn' ? 'সাপোর্ট ও FAQ' : 'Support & FAQ'}
              </button>
              <button
                type="button"
                onClick={() => handleNav('legal')}
                className="text-left px-3 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
              >
                {lang === 'bn' ? 'নীতিমালা' : 'Privacy & Terms'}
              </button>
              {customPages
                .filter((p) => p.showInNav && p.isPublished && !p.isArchived)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      if (onNavigateCustomPage) {
                        onNavigateCustomPage(p.slug);
                      } else {
                        window.location.hash = `#page/${p.slug}`;
                      }
                    }}
                    className="text-left px-3 py-2 text-sm text-sky-700 dark:text-sky-300 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                  >
                    {lang === 'bn' ? p.titleBn : p.titleEn || p.titleBn}
                  </button>
                ))}
            </div>
          </nav>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            {!authUser ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleAuthAction('login')}
                  className="py-2.5 px-3 text-sm font-semibold text-[#0B2447] dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'লগইন (Login)' : 'Login'}
                </button>
                <button
                  type="button"
                  onClick={() => handleAuthAction('register')}
                  className="py-2.5 px-3 text-sm font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'নিবন্ধন (Register)' : 'Register'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleNav('portal')}
                  className="py-2.5 px-3 text-sm font-semibold text-white bg-sky-700 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="py-2.5 px-3 text-sm font-semibold text-red-700 border border-red-200 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'লগআউট' : 'Logout'}
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => handleNav('admission')}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 rounded-lg transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'অনলাইন ভর্তি আবেদন' : 'Apply Online'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
