import { lazy, Suspense, useEffect, useState } from 'react';
import {
  DEFAULT_CMS_CONFIG,
  INITIAL_BATCHES,
  INITIAL_COURSES,
  INITIAL_FAQS,
  INITIAL_NOTICES,
  INITIAL_REVIEWS,
  INITIAL_TEACHERS,
  INITIAL_WORKSHOPS,
  INSTITUTION_INFO,
} from './data/onnorokomData';
import { apiRequest } from './lib/api';
import { setRuntimeBranding } from './lib/brandingConfig';
import {
  BatchItem,
  ClassroomMediaItem,
  CmsConfig,
  CourseItem,
  CustomPageItem,
  ExternalWebsiteLink,
  FaqItem,
  GalleryLayoutConfig,
  Language,
  NoticeItem,
  OfficialBrandingConfig,
  PublicContactInfo,
  PublicPageId,
  PublishedBatchResultSummary,
  ReviewItem,
  SmartNotificationItem,
  TeacherProfile,
  WorkshopEventItem,
} from './types/onnorokom';
import { Navbar } from './components/Navbar';
import { UtilityBar } from './components/UtilityBar';
import { HomePage } from './components/HomePage';
import { CoursesPage } from './components/CoursesPage';
import { AdmissionPage } from './components/AdmissionPage';
import {
  BatchesAndNoticesPage,
  CertificateVerifyPage,
} from './components/AcademicServicesPage';
import {
  AboutAndContactPage,
  CareerAndWorkshopsPage,
  GalleryPage,
  LegalPage,
  SupportAndFaqPage,
} from './components/SecondaryPages';
import { SocialLinksLandingPage } from './components/SocialLinksLandingPage';
import { CmsDrawer } from './components/CmsDrawer';
import { PortalAuthPage, PortalUser } from './components/PortalAuthPage';
import type { PortalTab } from './components/PortalDashboard';
import { Footer } from './components/Footer';
import { useNotificationStream } from './hooks/useNotificationStream';

const PortalDashboard = lazy(() =>
  import('./components/PortalDashboard').then((m) => ({ default: m.PortalDashboard })),
);

interface PublicBootstrapPayload {
  cms: CmsConfig;
  systemSettings?: Record<string, unknown>;
  officialBranding?: OfficialBrandingConfig;
  faqs: FaqItem[];
  reviews: ReviewItem[];
  teachers: TeacherProfile[];
  courses: CourseItem[];
  batches: BatchItem[];
  notices: NoticeItem[];
  workshops: WorkshopEventItem[];
  publishedBatchResults?: PublishedBatchResultSummary[];
  externalLinks?: ExternalWebsiteLink[];
  classroomMedia?: ClassroomMediaItem[];
  customPages?: CustomPageItem[];
  contactInfo?: PublicContactInfo;
  galleryConfig?: GalleryLayoutConfig;
}

export default function App() {
  const [lang, setLang] = useState<Language>('bn');
  const [darkMode, setDarkMode] = useState(false);
  const [activePage, setActivePage] = useState<PublicPageId>('home');
  const [activeCustomPageSlug, setActiveCustomPageSlug] = useState<string>('');
  const [cmsOpen, setCmsOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [verifyInitialMode, setVerifyInitialMode] = useState<'cert' | 'id'>('cert');
  const [verifyInitialQuery, setVerifyInitialQuery] = useState<string>('');

  // Persistent session via HttpOnly cookie + optional Bearer token in JS memory (never localStorage)
  const [authToken, setAuthToken] = useState<string>('');
  const [authUser, setAuthUser] = useState<PortalUser | null>(null);

  const [cms, setCms] = useState<CmsConfig>(DEFAULT_CMS_CONFIG);
  const [courses, setCourses] = useState<CourseItem[]>(INITIAL_COURSES);
  const [batches, setBatches] = useState<BatchItem[]>(INITIAL_BATCHES);
  const [notices, setNotices] = useState<NoticeItem[]>(INITIAL_NOTICES);
  const [workshops, setWorkshops] = useState<WorkshopEventItem[]>(INITIAL_WORKSHOPS);
  const [teachers, setTeachers] = useState<TeacherProfile[]>(INITIAL_TEACHERS);
  const [faqs, setFaqs] = useState<FaqItem[]>(INITIAL_FAQS);
  const [reviews, setReviews] = useState<ReviewItem[]>(INITIAL_REVIEWS);
  const [publishedBatchResults, setPublishedBatchResults] = useState<PublishedBatchResultSummary[]>([]);
  const [externalLinks, setExternalLinks] = useState<ExternalWebsiteLink[]>([]);
  const [classroomMedia, setClassroomMedia] = useState<ClassroomMediaItem[]>([]);
  const [customPages, setCustomPages] = useState<CustomPageItem[]>([]);
  const [contactInfo, setContactInfo] = useState<PublicContactInfo>({
    publicPhone: INSTITUTION_INFO.publicPhone,
    email: INSTITUTION_INFO.email,
    whatsappUrl: INSTITUTION_INFO.whatsappUrl,
    facebookUrl: INSTITUTION_INFO.facebookUrl,
    tiktokUrl: INSTITUTION_INFO.tiktokUrl,
    addressBn: INSTITUTION_INFO.addressBn,
    addressEn: INSTITUTION_INFO.addressEn,
    officeHoursBn: 'শনি – বৃহঃ · সকাল ৯:০০ – রাত ৯:০০',
    officeHoursEn: 'Sat – Thu · 9:00 AM – 9:00 PM',
  });
  const [galleryConfig, setGalleryConfig] = useState<GalleryLayoutConfig>({
    layout: 'grid',
    showDates: true,
    showCaptions: true,
  });
  const [systemSettings, setSystemSettings] = useState<Record<string, unknown>>({});

  const [selectedCourseModal, setSelectedCourseModal] = useState<CourseItem | null>(
    null,
  );
  const [preselectedCourseId, setPreselectedCourseId] = useState<string>(
    INITIAL_COURSES[0].id,
  );
  const [portalTabRequest, setPortalTabRequest] = useState<{
    tab: PortalTab;
    nonce: number;
  } | null>(null);
  const [notifRefreshSignal, setNotifRefreshSignal] = useState<number>(0);

  const notifStreamEnabled = Boolean(
    authUser && (authUser.approvalStatus === 'approved' || authUser.role === 'super_admin'),
  );
  const {
    unreadCount,
    setUnreadCount,
    latestNotifications,
    refreshUnread,
    refreshPrefs,
  } = useNotificationStream({
    enabled: notifStreamEnabled,
    token: authToken,
    onNewNotification: () => {
      setNotifRefreshSignal((n) => n + 1);
    },
  });

  const roleHash = (role: PortalUser['role']) => {
    if (role === 'super_admin') return '#admin-dashboard';
    if (role === 'teacher') return '#teacher-dashboard';
    return '#student-dashboard';
  };

  const applyHashRoute = (rawHash: string) => {
    const hash = rawHash || '';
    const lower = hash.toLowerCase();
    const publicPages: PublicPageId[] = [
      'home',
      'courses',
      'admission',
      'batches',
      'verify',
      'about',
      'gallery',
      'career',
      'support',
      'legal',
      'social-links',
    ];
    if (lower.startsWith('#verify-id/')) {
      const token = decodeURIComponent(hash.slice('#verify-id/'.length));
      setVerifyInitialMode('id');
      setVerifyInitialQuery(token);
      setActivePage('verify');
    } else if (lower.startsWith('#verify-cert/')) {
      const token = decodeURIComponent(hash.slice('#verify-cert/'.length));
      setVerifyInitialMode('cert');
      setVerifyInitialQuery(token);
      setActivePage('verify');
    } else if (lower.startsWith('#page/')) {
      const slug = decodeURIComponent(lower.slice('#page/'.length)).trim();
      setActiveCustomPageSlug(slug);
      setActivePage('custom-page');
    } else if (lower === '#verify') {
      setActivePage('verify');
    } else if (lower === '#login') {
      setAuthInitialMode('login');
      setActivePage('portal');
    } else if (lower === '#register') {
      setAuthInitialMode('register');
      setActivePage('portal');
    } else if (lower === '#forgot-password') {
      setAuthInitialMode('forgot');
      setActivePage('portal');
    } else if (
      lower === '#portal' ||
      lower === '#admin-dashboard' ||
      lower === '#teacher-dashboard' ||
      lower === '#student-dashboard'
    ) {
      setActivePage('portal');
    } else {
      const slug = lower.startsWith('#') ? lower.slice(1) : lower;
      if (publicPages.includes(slug as PublicPageId)) {
        setActivePage(slug as PublicPageId);
      }
    }
  };

  const navigateTo = (page: PublicPageId) => {
    setActivePage(page);
    if (page === 'portal' && authUser) {
      window.history.replaceState(null, '', roleHash(authUser.role));
    } else if (page === 'portal') {
      const modeHash =
        authInitialMode === 'register'
          ? '#register'
          : authInitialMode === 'forgot'
            ? '#forgot-password'
            : '#login';
      window.history.replaceState(null, '', modeHash);
    } else if (page === 'custom-page' && activeCustomPageSlug) {
      window.history.replaceState(null, '', `#page/${activeCustomPageSlug}`);
    } else {
      window.history.replaceState(null, '', `#${page}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToCustomPage = (slug: string) => {
    const clean = slug.trim().toLowerCase();
    setActiveCustomPageSlug(clean);
    setActivePage('custom-page');
    window.history.replaceState(null, '', `#page/${clean}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadBootstrap = () => {
    apiRequest<PublicBootstrapPayload>('/api/public/bootstrap')
      .then((data) => {
        if (data.cms && data.cms.heroTitle) setCms(data.cms);
        if (data.systemSettings && typeof data.systemSettings === 'object') {
          setSystemSettings(data.systemSettings);
        }
        if (data.officialBranding) setRuntimeBranding(data.officialBranding);
        if (Array.isArray(data.courses) && data.courses.length > 0) setCourses(data.courses);
        if (Array.isArray(data.batches) && data.batches.length > 0) setBatches(data.batches);
        if (Array.isArray(data.notices) && data.notices.length > 0) setNotices(data.notices);
        if (Array.isArray(data.workshops) && data.workshops.length > 0) setWorkshops(data.workshops);
        if (Array.isArray(data.teachers) && data.teachers.length > 0) setTeachers(data.teachers);
        if (Array.isArray(data.faqs) && data.faqs.length > 0) setFaqs(data.faqs);
        if (data.contactInfo) setContactInfo(data.contactInfo);
        if (Array.isArray(data.reviews) && data.reviews.length > 0) setReviews(data.reviews);
        if (Array.isArray(data.publishedBatchResults)) {
          setPublishedBatchResults(data.publishedBatchResults);
        }
        if (Array.isArray(data.externalLinks)) {
          setExternalLinks(data.externalLinks);
        }
        if (Array.isArray(data.classroomMedia)) {
          setClassroomMedia(data.classroomMedia);
        }
        if (Array.isArray(data.customPages)) {
          setCustomPages(data.customPages);
        }
        if (data.galleryConfig) {
          setGalleryConfig(data.galleryConfig);
        }
      })
      .catch(() => {
        // Fallback to initial constants if server is restarting
      });
  };

  useEffect(() => {
    loadBootstrap();

    const hash = window.location.hash;
    const lower = hash.toLowerCase();
    applyHashRoute(hash);

    const onHashChange = () => applyHashRoute(window.location.hash);
    window.addEventListener('hashchange', onHashChange);

    apiRequest<{ authenticated: boolean; user: PortalUser | null }>('/api/auth/session')
      .then((res) => {
        if (res.authenticated && res.user) {
          setAuthUser(res.user);
          if (
            lower === '#admin-dashboard' ||
            lower === '#teacher-dashboard' ||
            lower === '#student-dashboard' ||
            lower === '#login' ||
            lower === '#register'
          ) {
            setActivePage('portal');
            window.history.replaceState(null, '', roleHash(res.user.role));
          }
        }
      })
      .catch(() => {});

    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    document.title = cms.seoTitle;
  }, [cms.seoTitle]);

  const handleUpdateCms = (nextCms: CmsConfig) => {
    setCms(nextCms);
  };

  const handleSaveCms = async (nextCms: CmsConfig) => {
    setCms(nextCms);
    await apiRequest('/api/admin/cms', {
      method: 'PUT',
      token: authToken || undefined,
      body: nextCms,
    });
  };

  const handleApplyCourse = (courseId: string) => {
    setPreselectedCourseId(courseId);
    navigateTo('admission');
  };

  const handleSelectCourseFromHome = (course: CourseItem) => {
    setSelectedCourseModal(course);
    navigateTo('courses');
  };

  const handleOpenAuth = (mode: 'login' | 'register' | 'forgot') => {
    setAuthInitialMode(mode);
    setActivePage('portal');
    const hashVal = mode === 'register' ? '#register' : mode === 'forgot' ? '#forgot-password' : '#login';
    window.history.replaceState(null, '', hashVal);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = (token: string, user: PortalUser) => {
    setAuthToken(token);
    setAuthUser(user);
    setActivePage('portal');
    window.history.replaceState(null, '', roleHash(user.role));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    apiRequest('/api/auth/logout', { method: 'POST', token: authToken || undefined }).catch(() => {});
    setAuthToken('');
    setAuthUser(null);
    setActivePage('home');
    window.history.replaceState(null, '', '#home');
  };

  const openPortalTab = (targetTab: PortalTab) => {
    setPortalTabRequest({ tab: targetTab, nonce: Date.now() });
    navigateTo('portal');
  };

  const handleSelectNavbarNotif = (item: SmartNotificationItem) => {
    const canSeeNotificationTab =
      authUser?.role === 'super_admin' || authUser?.role === 'teacher';
    const validTabs: PortalTab[] = [
      'overview',
      'notifications',
      'admissions',
      'courses',
      'routine',
      'users',
      'attendance',
      'finance',
      'exams_certs',
      'lms',
      'practice',
      'chat',
      'ai',
      'ops_admin',
      'dev_tracker',
    ];
    const requested = validTabs.includes(item.actionTab as PortalTab)
      ? (item.actionTab as PortalTab)
      : canSeeNotificationTab
        ? 'notifications'
        : 'chat';
    openPortalTab(requested);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar
        lang={lang}
        activePage={activePage}
        authUser={authUser}
        unreadNotifications={unreadCount}
        latestNotifications={latestNotifications}
        customPages={customPages}
        onNavigate={navigateTo}
        onNavigateCustomPage={navigateToCustomPage}
        onOpenAuth={handleOpenAuth}
        onOpenNotificationCenter={() => {
          const target =
            authUser?.role === 'super_admin' || authUser?.role === 'teacher'
              ? 'notifications'
              : 'chat';
          openPortalTab(target);
        }}
        onSelectNotification={handleSelectNavbarNotif}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        <UtilityBar
          lang={lang}
          onToggleLang={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
          onOpenCms={() => setCmsOpen(true)}
          onNavigate={navigateTo}
          isDraftPreview={cms.isDraftPreview}
          portalUserName={authUser ? authUser.fullName : null}
          isAdmin={authUser?.role === 'super_admin'}
        />

        {activePage === 'home' && (
          <HomePage
            lang={lang}
            cms={cms}
            courses={courses}
            notices={notices}
            workshops={workshops}
            teachers={teachers}
            reviews={reviews}
            contactInfo={contactInfo}
            externalLinks={systemSettings.enableExternalLinks === false ? [] : externalLinks}
            classroomMedia={systemSettings.enableClassroomGallery === false ? [] : classroomMedia}
            galleryConfig={galleryConfig}
            onNavigate={navigateTo}
            onSelectCourse={handleSelectCourseFromHome}
            onApplyCourse={handleApplyCourse}
          />
        )}

        {activePage === 'courses' && (
          <CoursesPage
            lang={lang}
            courses={courses}
            selectedCourseModal={selectedCourseModal}
            onSelectCourseModal={setSelectedCourseModal}
            onApplyCourse={handleApplyCourse}
          />
        )}

        {activePage === 'admission' && (
          <AdmissionPage
            lang={lang}
            courses={courses}
            batches={batches}
            preselectedCourseId={preselectedCourseId}
          />
        )}

        {activePage === 'batches' && (
          <BatchesAndNoticesPage
            lang={lang}
            batches={batches}
            notices={notices}
            publishedResults={publishedBatchResults}
            onApplyCourse={handleApplyCourse}
            onOpenPortal={() => navigateTo('portal')}
          />
        )}

        {activePage === 'verify' && (
          <CertificateVerifyPage
            lang={lang}
            initialVerifyMode={verifyInitialMode}
            initialVerifyQuery={verifyInitialQuery}
          />
        )}

        {activePage === 'about' && (
          <AboutAndContactPage
            lang={lang}
            teachers={teachers}
            classroomMedia={systemSettings.enableClassroomGallery === false ? [] : classroomMedia}
            contactInfo={contactInfo}
            onNavigate={navigateTo}
          />
        )}

        {activePage === 'gallery' && (
          <GalleryPage
            lang={lang}
            classroomMedia={systemSettings.enableClassroomGallery === false ? [] : classroomMedia}
            galleryConfig={galleryConfig}
          />
        )}

        {activePage === 'career' && (
          <CareerAndWorkshopsPage
            lang={lang}
            workshops={workshops}
            classroomMedia={systemSettings.enableClassroomGallery === false ? [] : classroomMedia}
            onNavigate={navigateTo}
          />
        )}

        {activePage === 'support' && (
          <SupportAndFaqPage lang={lang} faqs={faqs} />
        )}

        {activePage === 'legal' && <LegalPage lang={lang} />}

        {activePage === 'social-links' && (
          <SocialLinksLandingPage lang={lang} onNavigate={navigateTo} />
        )}

        {activePage === 'custom-page' && (() => {
          const matchedPage = customPages.find((p) => p.slug === activeCustomPageSlug);
          if (!matchedPage) {
            return (
              <section className="py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[60vh]">
                <div className="max-w-[780px] mx-auto px-4 text-center space-y-4">
                  <h1 className="text-2xl font-bold text-[#0B2447] dark:text-white">
                    {lang === 'bn' ? 'পেজটি পাওয়া যায়নি' : 'Page Not Found'}
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {lang === 'bn'
                      ? 'এই কাস্টম পেজটি প্রকাশ করা হয়নি অথবা আর্কাইভ করা হয়েছে।'
                      : 'This custom page is currently unpublished or archived.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateTo('home')}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg cursor-pointer"
                  >
                    {lang === 'bn' ? 'হোমে ফিরে যান' : 'Back to Home'}
                  </button>
                </div>
              </section>
            );
          }
          const bodyText = lang === 'bn' ? matchedPage.contentBn : matchedPage.contentEn || matchedPage.contentBn;
          const safeHref = /^(https?:\/\/|\/|#)/i.test(matchedPage.ctaUrl) ? matchedPage.ctaUrl : '';
          return (
            <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[70vh]">
              <div className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 space-y-5">
                  <div className="space-y-2 border-b border-slate-100 dark:border-slate-800 pb-5">
                    <h1 className="text-2xl sm:text-3xl font-bold text-[#0B2447] dark:text-white">
                      {lang === 'bn' ? matchedPage.titleBn : matchedPage.titleEn || matchedPage.titleBn}
                    </h1>
                    {(matchedPage.summaryBn || matchedPage.summaryEn) && (
                      <p className="text-sm sm:text-base text-sky-700 dark:text-sky-400 font-medium">
                        {lang === 'bn' ? matchedPage.summaryBn : matchedPage.summaryEn || matchedPage.summaryBn}
                      </p>
                    )}
                  </div>
                  <div className="space-y-4 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300">
                    {bodyText.split(/\n+/).map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </div>
                  {matchedPage.ctaLabel && safeHref && (
                    <div className="pt-4">
                      <a
                        href={safeHref}
                        target={safeHref.startsWith('http') ? '_blank' : undefined}
                        rel={safeHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B2447] hover:bg-sky-700 rounded-lg"
                      >
                        {matchedPage.ctaLabel}
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })()}

        {activePage === 'portal' && (
          authUser ? (
            <Suspense
              fallback={
                <div className="max-w-[1200px] mx-auto px-4 py-12 text-center text-sm text-slate-500">
                  {lang === 'bn' ? 'পোর্টাল ড্যাশবোর্ড লোড হচ্ছে...' : 'Loading ONNOROKOM IT Portal...'}
                </div>
              }
            >
              <PortalDashboard
                lang={lang}
                token={authToken}
                user={authUser}
                initialTabRequest={portalTabRequest}
                unreadNotifsExternal={unreadCount}
                notificationRefreshSignal={notifRefreshSignal}
                onUnreadNotifsChange={(cnt) => {
                  setUnreadCount(cnt);
                  void refreshUnread();
                }}
                onNotifPrefsUpdated={refreshPrefs}
                onUserUpdated={(updated) => setAuthUser(updated)}
                onLogout={handleLogout}
                onRefreshPublicData={loadBootstrap}
                onOpenCms={() => setCmsOpen(true)}
                externalLinks={systemSettings.enableExternalLinks === false ? [] : externalLinks}
                systemSettings={systemSettings}
              />
            </Suspense>
          ) : (
            <PortalAuthPage
              lang={lang}
              initialMode={authInitialMode}
              onAuthenticated={handleAuthenticated}
            />
          )
        )}
      </main>

      <Footer
        lang={lang}
        externalLinks={systemSettings.enableExternalLinks === false ? [] : externalLinks}
        customPages={customPages}
        contactInfo={contactInfo}
        onNavigate={navigateTo}
        onNavigateCustomPage={navigateToCustomPage}
      />

      <CmsDrawer
        open={cmsOpen}
        onClose={() => setCmsOpen(false)}
        lang={lang}
        cms={cms}
        isAdmin={authUser?.role === 'super_admin'}
        onUpdateCms={handleUpdateCms}
        onSaveCms={handleSaveCms}
      />
    </div>
  );
}
