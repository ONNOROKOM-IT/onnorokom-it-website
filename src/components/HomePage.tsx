import { ArrowRight, ExternalLink, MapPin, MessageCircle, Phone } from 'lucide-react';
import {
  ASSETS,
  INSTITUTION_INFO,
} from '../data/onnorokomData';
import {
  ClassroomMediaItem,
  CmsConfig,
  CourseItem,
  ExternalWebsiteLink,
  GalleryLayoutConfig,
  HomeSectionId,
  Language,
  NoticeItem,
  PublicContactInfo,
  PublicPageId,
  ReviewItem,
  TeacherProfile,
  WorkshopEventItem,
} from '../types/onnorokom';
import { ExternalLinksSection, filterLinksByLocation } from './ExternalLinksSection';
import { MediaGalleryLightbox } from './MediaGalleryLightbox';
import { ResilientImage } from './ResilientImage';

interface HomePageProps {
  lang: Language;
  cms: CmsConfig;
  courses: CourseItem[];
  notices: NoticeItem[];
  workshops: WorkshopEventItem[];
  teachers: TeacherProfile[];
  reviews: ReviewItem[];
  contactInfo?: PublicContactInfo;
  externalLinks?: ExternalWebsiteLink[];
  classroomMedia?: ClassroomMediaItem[];
  galleryConfig?: GalleryLayoutConfig;
  onNavigate: (page: PublicPageId) => void;
  onSelectCourse: (course: CourseItem) => void;
  onApplyCourse: (courseId: string) => void;
}

export function HomePage({
  lang,
  cms,
  courses,
  notices,
  workshops,
  teachers,
  reviews,
  contactInfo,
  externalLinks = [],
  classroomMedia = [],
  galleryConfig,
  onNavigate,
  onSelectCourse,
  onApplyCourse,
}: HomePageProps) {
  const isVisible = (id: HomeSectionId) => !cms.hiddenSections.includes(id);

  const ceo = teachers.find((t) => t.isCeo) || teachers[0];
  const publishedMedia = classroomMedia.filter(
    (m) => m.isPublished && m.isEnabled !== false && !m.isArchived,
  );
  const homepageSectionMedia = publishedMedia.filter(
    (m) => !m.targetSections?.length || m.targetSections.includes('homepage'),
  );
  const homepageGalleryPool = [
    ...homepageSectionMedia.filter((m) => m.isFeaturedHome),
    ...homepageSectionMedia.filter((m) => !m.isFeaturedHome),
  ];
  const primaryClassroomPhoto =
    homepageGalleryPool.find(
      (m) => m.mediaType === 'image' && m.category !== 'Promotional',
    )?.fileUrl || ASSETS.classroom;

  const renderSection = (sectionId: HomeSectionId) => {
    if (!isVisible(sectionId)) return null;

    switch (sectionId) {
      case 'hero':
        return (
          <section
            key="hero"
            className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800"
          >
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-between py-1">
                  <div>
                    <div className="flex items-center gap-3 mb-5">
                      <img
                        src={ASSETS.logo}
                        alt="ONNOROKOM IT Official Logo"
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                        <div className="font-semibold text-[#0B2447] dark:text-sky-400">
                          {INSTITUTION_INFO.nameBn}
                        </div>
                        <div>
                          {lang === 'bn'
                            ? 'বিশ্বনাথ নিউ মার্কেট, বিশ্বনাথ, সিলেট'
                            : 'Bishwanath New Market, Bishwanath, Sylhet'}
                        </div>
                      </div>
                    </div>

                    <h1 className="text-[clamp(2rem,3.6vw,3.15rem)] leading-[1.18] font-bold tracking-tight text-[#0B2447] dark:text-white [text-wrap:balance] mb-5">
                      {lang === 'bn' ? cms.heroTitle.bn : cms.heroTitle.en}
                    </h1>

                    <p className="text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300 max-w-[58ch] mb-8">
                      {lang === 'bn' ? cms.heroSubtitle.bn : cms.heroSubtitle.en}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('admission')}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm sm:text-base font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                    >
                      <span>{lang === 'bn' ? 'অনলাইন ভর্তি আবেদন' : 'Apply for Admission'}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('courses')}
                      className="inline-flex items-center px-5 py-3 text-sm sm:text-base font-medium text-[#0B2447] dark:text-sky-300 bg-sky-50 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-slate-700 border border-sky-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer"
                    >
                      {lang === 'bn' ? 'সকল কোর্স ও ফি দেখুন' : 'Explore Courses & Fees'}
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="h-full min-h-[260px] sm:min-h-[340px] lg:min-h-[400px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                    <ResilientImage
                      src={primaryClassroomPhoto}
                      alt={
                        lang === 'bn'
                          ? 'অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টারের আধুনিক ক্লাসরুমে শিক্ষার্থীদের প্র্যাকটিক্যাল ক্লাস'
                          : 'Students practicing hands-on in ONNOROKOM IT computer lab'
                      }
                      fallbackTitle="ONNOROKOM IT Computer Lab"
                      className="w-full h-full lg:h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case 'stats':
        return (
          <section
            key="stats"
            className="bg-sky-50/70 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 py-10"
          >
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 gap-8">
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-[#0B2447] dark:text-white tabular-nums">
                  {lang === 'bn' ? '৫টি' : '5'}
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-400">
                  {lang === 'bn' ? 'চাকরি ও ফ্রিল্যান্সিং কোর্স' : 'Career-Focused Courses'}
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-[#0B2447] dark:text-white tabular-nums">
                  ১০০%
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-400">
                  {lang === 'bn' ? 'প্রতিটি শিক্ষার্থীর জন্য আলাদা পিসি' : '1-to-1 Computer Workstation'}
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-[#0B2447] dark:text-white tabular-nums">
                  ৳২,০০০+
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-400">
                  {lang === 'bn' ? 'সাশ্রয়ী অফার কোর্স ফি শুরু' : 'Special Offer Fee Starting'}
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-[#0B2447] dark:text-white tabular-nums">
                  QR + ID
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-400">
                  {lang === 'bn' ? 'অনলাইন সনদ যাচাই ব্যবস্থা' : 'Online Certificate Verification'}
                </div>
              </div>
            </div>
          </section>
        );

      case 'courses':
        return (
          <section
            key="courses"
            className="py-16 lg:py-20 bg-[#F8FAFC] dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800"
          >
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                <div>
                  <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
                    {lang === 'bn' ? 'প্রশিক্ষণ কোর্সসমূহ' : 'Training Courses'}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2447] dark:text-white">
                    {lang === 'bn'
                      ? 'আমাদের চলমান ৫টি বিশেষায়িত কোর্স'
                      : '5 Practical Courses with Special Offer Fees'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline underline-offset-4 cursor-pointer self-start sm:self-auto"
                >
                  {lang === 'bn' ? 'সবগুলো ও সিলেবাস দেখুন →' : 'View All & Syllabus →'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {courses.map((course, idx) => (
                  <article
                    key={course.id}
                    className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5 ${
                      idx === 0 ? 'lg:col-span-2' : ''
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-medium text-sky-700 dark:text-sky-400">
                          {course.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'bn' ? course.categoryLabel.bn : course.categoryLabel.en}</span>
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'bn' ? course.duration.bn : course.duration.en}</span>
                      </div>

                      <h3 className="text-xl font-bold text-[#0B2447] dark:text-white">
                        {lang === 'bn' ? course.title.bn : course.title.en}
                      </h3>

                      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {lang === 'bn' ? course.description.bn : course.description.en}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-xl font-bold text-[#0B2447] dark:text-sky-400 tabular-nums">
                            ৳{course.offerFee.toLocaleString('en-US')}
                          </span>
                          <span className="text-sm text-slate-400 line-through tabular-nums">
                            ৳{course.regularFee.toLocaleString('en-US')}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {lang === 'bn'
                            ? `ফাঁকা আসন: ${course.availableSeats}টি`
                            : `Seats left: ${course.availableSeats}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectCourse(course)}
                          className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {lang === 'bn' ? 'সিলেবাস' : 'Syllabus'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplyCourse(course.id)}
                          className="px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {lang === 'bn' ? 'ভর্তি হোন' : 'Enroll'}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );

      case 'whyUs':
        return (
          <section
            key="whyUs"
            className="py-16 lg:py-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800"
          >
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl mb-10">
                <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
                  {lang === 'bn' ? 'আমাদের বিশেষত্ব' : 'Why Choose Us'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2447] dark:text-white">
                  {lang === 'bn'
                    ? 'কেন অন্যরকম আইটি বিশ্বনাথের সেরা পছন্দ'
                    : 'Why Trainees Trust ONNOROKOM IT'}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {[
                  {
                    num: '০১',
                    bnTitle: '১০০% হাতে-কলমে প্রশিক্ষণ',
                    enTitle: '100% Practical Classes',
                    bnDesc: 'মুখস্থ থিওরির বদলে প্রতিটি ক্লাসে সরাসরি কম্পিউটার প্রজেক্ট ও অনুশীলন।',
                    enDesc: 'Every class is conducted on real workstations with practical tasks.',
                  },
                  {
                    num: '০২',
                    bnTitle: 'সীমিত আসনের ব্যাচ',
                    enTitle: 'Focused Small Batches',
                    bnDesc: 'প্রতিটি শিক্ষার্থীর ব্যক্তিগত অগ্রগতি পর্যবেক্ষণের জন্য নির্ধারিত আসন সংখ্যা।',
                    enDesc: 'Limited seats per batch ensuring personal instructor attention.',
                  },
                  {
                    num: '০৩',
                    bnTitle: 'বিশ্বনাথের সহজ লোকেশন',
                    enTitle: 'Central Bishwanath Campus',
                    bnDesc: 'প্রবাসী চত্বরের সামনে, বিশ্বনাথ নিউ মার্কেটের ৩য় তলায় নিরাপদ ও আধুনিক ল্যাব।',
                    enDesc: 'Convenient 3rd Floor, Ahad Mansion, Bishwanath New Market campus.',
                  },
                  {
                    num: '০৪',
                    bnTitle: 'যাচাইযোগ্য অফিশিয়াল সনদ',
                    enTitle: 'Verifiable Certification',
                    bnDesc: 'কোর্স ও পরীক্ষা শেষে সিইও স্বাক্ষরিত কিউআর-কোডযুক্ত অনলাইন যাচাইযোগ্য সনদ।',
                    enDesc: 'Official QR-verifiable certificates signed by CEO MUHAMMAD HIRA.',
                  },
                ].map((item) => (
                  <div
                    key={item.num}
                    className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 space-y-2.5"
                  >
                    <div className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400">
                      {item.num}.
                    </div>
                    <h3 className="text-lg font-bold text-[#0B2447] dark:text-white">
                      {lang === 'bn' ? item.bnTitle : item.enTitle}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {lang === 'bn' ? item.bnDesc : item.enDesc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case 'ceoAndLab':
        return (
          <section
            key="ceoAndLab"
            className="py-16 lg:py-20 bg-[#F8FAFC] dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800"
          >
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <p className="text-sm font-semibold text-sky-700 dark:text-sky-400">
                  {lang === 'bn' ? 'নেতৃত্ব ও মেন্টরশিপ' : 'Leadership & Faculty'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0B2447] dark:text-white">
                  {ceo.name}
                </h2>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  {lang === 'bn' ? ceo.role.bn : ceo.role.en} · {INSTITUTION_INFO.nameEn}
                </p>
                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang === 'bn'
                    ? '“আমাদের লক্ষ্য বিশ্বনাথ ও সিলেটের প্রতিটি শিক্ষার্থীকে বাস্তব কর্মমুখী আইটি দক্ষতায় স্বনির্ভর করে তোলা—যাতে তারা অফিসিয়াল চাকরি, ব্যবসা কিংবা ফ্রিল্যান্সিংয়ে আত্মবিশ্বাসের সাথে এগিয়ে যেতে পারে।”'
                    : '“Our mission is to empower learners in Bishwanath and Sylhet with practical IT, marketing, and AI capabilities for local careers and global freelancing.”'}
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('about')}
                    className="px-4 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 rounded-lg transition-colors cursor-pointer"
                  >
                    {lang === 'bn' ? 'সিইও ও শিক্ষক পরিচিতি' : 'CEO & Faculty Profile'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('verify')}
                    className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-sky-400 rounded-lg transition-colors cursor-pointer"
                  >
                    {lang === 'bn' ? 'সনদ যাচাই করুন' : 'Verify Certificate'}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <div className="aspect-[16/10] w-full overflow-hidden">
                    <ResilientImage
                      src={primaryClassroomPhoto}
                      alt="ONNOROKOM IT Computer Lab"
                      fallbackTitle="ONNOROKOM IT Classroom"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800">
                    <span>
                      {lang === 'bn'
                        ? 'আসল ক্লাসরুম ও প্র্যাকটিক্যাল ল্যাব · বিশ্বনাথ ক্যাম্পাস'
                        : 'Authentic Classroom & Computer Lab · Bishwanath Campus'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('gallery')}
                      className="font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'গ্যালারি' : 'Gallery'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case 'gallery':
        return (
          <section
            key="gallery"
            className="py-16 lg:py-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800"
          >
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
                    {lang === 'bn' ? 'ক্যাম্পাস গ্যালারি' : 'Campus Gallery'}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#0B2447] dark:text-white">
                    {lang === 'bn' ? 'আমাদের ক্লাসরুম ও ব্র্যান্ড পরিচয়' : 'Authentic Lab & Brand Identity'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('gallery')}
                  className="text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer self-start sm:self-auto"
                >
                  {lang === 'bn' ? 'সম্পূর্ণ গ্যালারি দেখুন →' : 'Open Full Gallery →'}
                </button>
              </div>

              <MediaGalleryLightbox
                items={homepageGalleryPool}
                lang={lang}
                layoutConfig={galleryConfig}
                showFilterBar
                maxItems={9}
                emptyFallback="brand_pair"
              />
            </div>
          </section>
        );

      case 'notices':
        return (
          <section
            key="notices"
            className="py-16 lg:py-20 bg-[#F8FAFC] dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800"
          >
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-7 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-[#0B2447] dark:text-white">
                    {lang === 'bn' ? 'সাম্প্রতিক নোটিশ বোর্ড' : 'Latest Notices'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('batches')}
                    className="text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'সব নোটিশ ও রুটিন' : 'All Notices & Routine'}
                  </button>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
                  {notices.map((notice) => (
                    <div key={notice.id} className="p-5 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">{notice.date}</span>
                        <span aria-hidden="true">·</span>
                        <span className={notice.isUrgent ? 'text-sky-700 dark:text-sky-400 font-semibold' : ''}>
                          {lang === 'bn' ? notice.category.bn : notice.category.en}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {lang === 'bn' ? notice.title.bn : notice.title.en}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {lang === 'bn' ? notice.summary.bn : notice.summary.en}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-[#0B2447] dark:text-white">
                    {lang === 'bn' ? 'আসন্ন ওয়ার্কশপ' : 'Upcoming Workshops'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('career')}
                    className="text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'বিস্তারিত' : 'Details'}
                  </button>
                </div>

                <div className="space-y-4">
                  {workshops.map((ws) => (
                    <div
                      key={ws.id}
                      className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">
                          {ws.date} · {ws.time}
                        </span>
                        <span className="font-semibold text-sky-700 dark:text-sky-400">
                          {lang === 'bn' ? ws.feeLabel.bn : ws.feeLabel.en}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {lang === 'bn' ? ws.title.bn : ws.title.en}
                      </h3>
                      <div className="flex items-center justify-between pt-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{lang === 'bn' ? ws.mode.bn : ws.mode.en}</span>
                        <button
                          type="button"
                          onClick={() => onNavigate('career')}
                          className="font-medium text-[#0B2447] dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          {lang === 'bn' ? 'সিট বুক করুন →' : 'Register →'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        );

      case 'reviews':
        return (
          <section
            key="reviews"
            className="py-16 lg:py-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800"
          >
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl mb-10">
                <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
                  {lang === 'bn' ? 'শিক্ষার্থীদের মতামত ও সাফল্য' : 'Student Feedback & Stories'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0B2447] dark:text-white">
                  {lang === 'bn'
                    ? 'আমাদের প্রাক্তন ও বর্তমান শিক্ষার্থীরা যা বলছেন'
                    : 'Stories from ONNOROKOM IT Trainees'}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {reviews.map((rev) => (
                  <blockquote
                    key={rev.id}
                    className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 flex flex-col justify-between gap-5"
                  >
                    <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      “{lang === 'bn' ? rev.quote.bn : rev.quote.en}”
                    </p>
                    <footer className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1">
                      <div className="text-sm font-bold text-[#0B2447] dark:text-white">
                        {rev.name}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {rev.course} · {rev.batch}
                      </div>
                      <div className="text-sky-700 dark:text-sky-400 font-medium">
                        {lang === 'bn' ? rev.outcome.bn : rev.outcome.en}
                      </div>
                    </footer>
                  </blockquote>
                ))}
              </div>
            </div>
          </section>
        );

      case 'contact':
        return (
          <section
            key="contact"
            className="py-16 bg-[#0B2447] text-white"
          >
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-3">
                <h2 className="text-2xl sm:text-3xl font-bold">
                  {lang === 'bn'
                    ? 'সরাসরি ক্যাম্পাসে আসুন অথবা হোয়াটসঅ্যাপে কথা বলুন'
                    : 'Visit Our Bishwanath Campus or Message on WhatsApp'}
                </h2>
                <p className="text-sky-100 text-sm sm:text-base flex items-start gap-2">
                  <MapPin className="w-4 h-4 shrink-0 mt-1 text-sky-300" />
                  <span>
                    {lang === 'bn'
                      ? contactInfo?.addressBn || INSTITUTION_INFO.addressBn
                      : contactInfo?.addressEn || INSTITUTION_INFO.addressEn}
                  </span>
                </p>
                <p className="text-sky-100 text-sm flex items-center gap-2 font-mono tabular-nums">
                  <Phone className="w-4 h-4 shrink-0 text-sky-300" />
                  <span>
                    {contactInfo?.publicPhone || INSTITUTION_INFO.publicPhone} ·{' '}
                    {contactInfo?.email || INSTITUTION_INFO.email}
                  </span>
                </p>
              </div>

              <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
                <a
                  href={contactInfo?.whatsappUrl || INSTITUTION_INFO.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'হোয়াটসঅ্যাপে বার্তা দিন' : 'Chat on WhatsApp'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('admission')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium bg-white text-[#0B2447] hover:bg-sky-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'অনলাইন ভর্তি ফর্ম' : 'Online Admission'}</span>
                </button>
              </div>
            </div>
          </section>
        );
    }
  };

  return (
    <div>
      {cms.showAnnouncement && (
        <div className="bg-[#0B2447] text-white text-xs sm:text-sm py-2.5 px-4 text-center">
          <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-center gap-2">
            <span>
              {lang === 'bn' ? cms.announcementText.bn : cms.announcementText.en}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('admission')}
              className="underline underline-offset-4 font-semibold text-sky-300 hover:text-white cursor-pointer"
            >
              {lang === 'bn' ? 'এখনই আবেদন করুন' : 'Apply Now'}
            </button>
          </div>
        </div>
      )}

      {cms.sectionOrder.map((sec) => (
        <div key={sec}>
          {renderSection(sec)}
          {sec === 'courses' && filterLinksByLocation(externalLinks, ['homepage', 'useful_links']).length > 0 && (
            <section className="py-14 bg-sky-50/60 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800">
              <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
                <ExternalLinksSection
                  links={externalLinks}
                  locations={['homepage', 'useful_links']}
                  lang={lang}
                  eyebrowBn="অনলাইন প্র্যাকটিস ও লার্নিং টুলস"
                  eyebrowEn="Practice Portals & Learning Resources"
                  headingBn="শিক্ষার্থীদের হাতের কাজ ও টাইপিং অনুশীলনের ওয়েবসাইট"
                  headingEn="Dedicated Practice & Learning Websites"
                />
              </div>
            </section>
          )}
        </div>
      ))}
    </div>
  );
}
