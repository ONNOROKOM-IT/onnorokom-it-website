import { useState } from 'react';
import { BookOpen, CheckCircle2, Clock, Users, X } from 'lucide-react';
import { CourseItem, Language } from '../types/onnorokom';

interface CoursesPageProps {
  lang: Language;
  courses: CourseItem[];
  selectedCourseModal: CourseItem | null;
  onSelectCourseModal: (course: CourseItem | null) => void;
  onApplyCourse: (courseId: string) => void;
}

export function CoursesPage({
  lang,
  courses,
  selectedCourseModal,
  onSelectCourseModal,
  onApplyCourse,
}: CoursesPageProps) {
  const [filter, setFilter] = useState<'all' | CourseItem['category']>('all');

  const filtered =
    filter === 'all' ? courses : courses.filter((c) => c.category === filter);

  const tabs: { id: 'all' | CourseItem['category']; bn: string; en: string }[] = [
    { id: 'all', bn: 'সকল কোর্স', en: 'All Courses' },
    { id: 'office', bn: 'অফিস ও এক্সেল', en: 'Office & Excel' },
    { id: 'creative', bn: 'ভিডিও এডিটিং', en: 'Video Editing' },
    { id: 'marketing', bn: 'ডিজিটাল মার্কেটিং', en: 'Digital Marketing' },
    { id: 'ai', bn: 'এআই অ্যাডভান্স', en: 'AI Advance' },
  ];

  return (
    <section className="py-12 lg:py-16 bg-[#F8FAFC] dark:bg-slate-950 min-h-[70vh]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mb-1.5">
              {lang === 'bn' ? 'কোর্স ক্যাটালগ ও সিলেবাস' : 'Course Catalog & Syllabus'}
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-[#0B2447] dark:text-white">
              {lang === 'bn'
                ? 'সকল প্রশিক্ষণ কোর্স, মেয়াদ ও অফার ফি'
                : 'All Training Programs, Duration & Fees'}
            </h1>
          </div>

          <div
            role="tablist"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start"
          >
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={filter === t.id}
                onClick={() => setFilter(t.id)}
                className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === t.id
                    ? 'bg-white dark:bg-slate-900 text-[#0B2447] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {lang === 'bn' ? t.bn : t.en}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((course) => (
            <article
              key={course.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    <strong className="font-mono text-sky-700 dark:text-sky-400">
                      {course.code}
                    </strong>{' '}
                    · {lang === 'bn' ? course.categoryLabel.bn : course.categoryLabel.en}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {lang === 'bn' ? course.duration.bn : course.duration.en}
                  </span>
                </div>

                <h2 className="text-2xl font-bold text-[#0B2447] dark:text-white">
                  {lang === 'bn' ? course.title.bn : course.title.en}
                </h2>

                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang === 'bn' ? course.description.bn : course.description.en}
                </p>

                <div className="pt-2 space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-sky-600 shrink-0" />
                    <span>
                      {lang === 'bn' ? course.scheduleSummary.bn : course.scheduleSummary.en}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-600 shrink-0" />
                    <span className="tabular-nums">
                      {lang === 'bn'
                        ? `মোট আসন ${course.totalSeats}টি · খালি আছে ${course.availableSeats}টি`
                        : `Total ${course.totalSeats} seats · ${course.availableSeats} available`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'অফার কোর্স ফি (রেগুলার)' : 'Offer Fee (Regular)'}
                  </div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-2xl font-bold text-[#0B2447] dark:text-sky-400 tabular-nums">
                      ৳{course.offerFee.toLocaleString('en-US')}
                    </span>
                    <span className="text-sm text-slate-400 line-through tabular-nums">
                      ৳{course.regularFee.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectCourseModal(course)}
                    className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {lang === 'bn' ? 'বিস্তারিত সিলেবাস' : 'View Syllabus'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyCourse(course.id)}
                    className="px-4 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 rounded-lg transition-colors cursor-pointer"
                  >
                    {lang === 'bn' ? 'ভর্তি আবেদন' : 'Enroll Now'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Course Syllabus Detail Modal */}
      {selectedCourseModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px]"
          onClick={() => onSelectCourseModal(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 p-6 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs font-mono text-sky-700 dark:text-sky-400 mb-1">
                  {selectedCourseModal.code} ·{' '}
                  {lang === 'bn'
                    ? selectedCourseModal.duration.bn
                    : selectedCourseModal.duration.en}
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-[#0B2447] dark:text-white">
                  {lang === 'bn'
                    ? selectedCourseModal.title.bn
                    : selectedCourseModal.title.en}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSelectCourseModal(null)}
                aria-label="Close"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="p-4 rounded-lg bg-sky-50/70 dark:bg-slate-800/70 border border-sky-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'বিশেষ অফার ফি' : 'Special Offer Fee'}
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-[#0B2447] dark:text-sky-400 tabular-nums">
                      ৳{selectedCourseModal.offerFee.toLocaleString('en-US')}
                    </span>
                    <span className="text-sm text-slate-400 line-through tabular-nums">
                      ৳{selectedCourseModal.regularFee.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                  <strong>{lang === 'bn' ? 'যোগ্যতা: ' : 'Eligibility: '}</strong>
                  {lang === 'bn'
                    ? selectedCourseModal.eligibility.bn
                    : selectedCourseModal.eligibility.en}
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="text-base font-bold text-[#0B2447] dark:text-white">
                  {lang === 'bn' ? 'মডিউলভিত্তিক সিলেবাস' : 'Course Syllabus Modules'}
                </h4>
                <div className="space-y-3">
                  {selectedCourseModal.syllabusModules.map((mod) => (
                    <div
                      key={mod.moduleNo}
                      className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {lang === 'bn' ? `মডিউল ${mod.moduleNo}: ` : `Module ${mod.moduleNo}: `}
                        {lang === 'bn' ? mod.title.bn : mod.title.en}
                      </div>
                      <ul className="space-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                        {mod.topics.map((topic, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span aria-hidden="true" className="text-sky-600">•</span>
                            <span>{lang === 'bn' ? topic.bn : topic.en}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-base font-bold text-[#0B2447] dark:text-white">
                  {lang === 'bn' ? 'কোর্স শেষে যা শিখবেন' : 'Key Learning Outcomes'}
                </h4>
                <ul className="space-y-1.5">
                  {selectedCourseModal.outcomes.map((out, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                      <span>{lang === 'bn' ? out.bn : out.en}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => onSelectCourseModal(null)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedCourseModal.id;
                    onSelectCourseModal(null);
                    onApplyCourse(id);
                  }}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B2447] hover:bg-sky-700 dark:bg-sky-600 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'এই কোর্সে ভর্তি আবেদন করুন' : 'Apply for This Course'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
