import {
  BatchItem,
  CertificateRecord,
  CmsConfig,
  CourseItem,
  FaqItem,
  NoticeItem,
  OfficialBrandingConfig,
  ReviewItem,
  TeacherProfile,
  WorkshopEventItem,
} from '../types/onnorokom';

export const ASSETS = {
  logo: '/assets/aistudio/logo.png_9f035d7f.jpeg',
  classroom: '/assets/aistudio/dbba0fe8-6d48-413e-a8ee-46e98d41e1bb_7c931d48.png',
};

export const INSTITUTION_INFO = {
  nameBn: 'অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টার',
  nameEn: 'ONNOROKOM IT',
  shortNameBn: 'অন্যরকম আইটি',
  ceoName: 'MUHAMMAD HIRA',
  ceoTitle: 'CEO – ONNOROKOM IT',
  ceoSignatureLine: 'MUHAMMAD HIRA · CEO – ONNOROKOM IT',
  publicPhone: '01861-298104',
  publicPhoneRaw: '8801861298104',
  email: 'onnorokomit104@gmail.com',
  whatsappUrl: 'https://wa.me/8801861298104',
  facebookUrl: 'https://www.facebook.com/share/1F4GRGmEpo/',
  tiktokUrl: 'https://www.tiktok.com/@onnorokomit?_r=1&_t=ZS-9BcLdTNtEuK',
  addressBn:
    '৩য় তলা, আহাদ ম্যানশন, বিশ্বনাথ নিউ মার্কেট, বিশ্বনাথ, সিলেট (প্রবাসী চত্বরের সামনে, আল-বুরাক মার্কেটের বিপরীতে)',
  addressEn: '3rd Floor, Ahad Mansion, Bishwanath New Market, Bishwanath, Sylhet.',
};

export const DEFAULT_OFFICIAL_BRANDING: OfficialBrandingConfig = {
  institutionNameBn: 'অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টার',
  institutionNameEn: 'ONNOROKOM IT',
  address: '3rd Floor, Ahad Mansion, Bishwanath New Market, Bishwanath, Sylhet.',
  mobile: '01861-298104',
  email: 'onnorokomit104@gmail.com',
  websiteUrl: '',
  headerSubtext: 'Practical Computer, Excel, Video Editing, Digital Marketing & AI Training Center',
  footerNote: 'Official Document · Scan QR or visit portal to verify authenticity.',
  ceoSignature: {
    nameText: 'MUHAMMAD HIRA',
    titleText: 'CEO – ONNOROKOM IT',
    signatureImageDataUrl: '',
    fontFamily: 'Mistral, "Dancing Script", "Great Vibes", "Brush Script MT", cursive',
    fontSize: 24,
    position: 'right',
    color: '#0B2447',
    visible: true,
    showSeal: true,
    sealText: 'OFFICIAL SEAL · ONNOROKOM IT · BISHWANATH, SYLHET',
    sealImageDataUrl: '',
  },
  socialLinks: {
    whatsappUrl: 'https://wa.me/8801861298104',
    facebookUrl: 'https://www.facebook.com/share/1F4GRGmEpo/',
    tiktokUrl: 'https://www.tiktok.com/@onnorokomit?_r=1&_t=ZS-9BcLdTNtEuK',
    websiteUrl: '',
    enableWhatsappQr: true,
    enableFacebookQr: true,
    enableTiktokQr: true,
    enableWebsiteQr: true,
    enableCombinedLanding: true,
    showSocialQrOnIdBack: true,
    showSocialQrOnDocuments: true,
  },
  idCardLayout: {
    layoutStyle: 'classic-navy',
    showLogo: true,
    showPhoto: true,
    showVerificationQr: true,
    showSocialQrBack: true,
    backInstructions:
      '1. Carry this card during all classes, lab practice & exams.\n2. Non-transferable official property of ONNOROKOM IT.\n3. If found, please return to 3rd Floor, Ahad Mansion, Bishwanath, Sylhet.',
    emergencyNote: 'Emergency / Office Helpline: 01861-298104 | Email: onnorokomit104@gmail.com',
  },
  watermark: {
    enabled: true,
    logoImageDataUrl: '',
    opacity: 0.08,
    sizeScale: 1,
    position: 'center',
  },
  documentControls: {
    certificate: { signatureEnabled: true, sealEnabled: true, socialQrEnabled: true, watermarkEnabled: true },
    idCard: { signatureEnabled: true, sealEnabled: true, socialQrEnabled: true, watermarkEnabled: true },
    admissionForm: { signatureEnabled: true, sealEnabled: true, socialQrEnabled: false, watermarkEnabled: true },
    admissionAgreement: { signatureEnabled: true, sealEnabled: true, socialQrEnabled: false, watermarkEnabled: true },
    paymentReceipt: { signatureEnabled: true, sealEnabled: true, socialQrEnabled: true, watermarkEnabled: true },
    examResult: { signatureEnabled: true, sealEnabled: true, socialQrEnabled: true, watermarkEnabled: true },
    attendanceReport: { signatureEnabled: true, sealEnabled: true, socialQrEnabled: false, watermarkEnabled: true },
    classRoutine: { signatureEnabled: true, sealEnabled: false, socialQrEnabled: true, watermarkEnabled: true },
    studentDocument: { signatureEnabled: true, sealEnabled: true, socialQrEnabled: true, watermarkEnabled: true },
    assignmentReport: { signatureEnabled: true, sealEnabled: true, socialQrEnabled: false, watermarkEnabled: true },
  },
};

export const DEFAULT_CMS_CONFIG: CmsConfig = {
  showAnnouncement: true,
  announcementText: {
    bn: 'নতুন ব্যাচে ভর্তি চলছে — সকল কোর্সে বিশেষ ছাড়: Basic Computer ও Excel Master Class মাত্র ৳২,০০০!',
    en: 'Admissions Open for New Batches — Special Offer: Basic Computer & Excel Master Class at ৳2,000!',
  },
  heroTitle: {
    bn: 'দক্ষতা অর্জনের নির্ভরযোগ্য ঠিকানা — অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টার',
    en: 'Practical Computer & Digital Skills Training — ONNOROKOM IT',
  },
  heroSubtitle: {
    bn: 'বিশ্বনাথ, সিলেটে হাতে-কলমে কম্পিউটার, এক্সেল, ভিডিও এডিটিং, ডিজিটাল মার্কেটিং ও এআই প্রশিক্ষণ। অভিজ্ঞ মেন্টরের তত্ত্বাবধানে প্রতিটি শিক্ষার্থীর জন্য আলাদা কম্পিউটারে প্র্যাকটিক্যাল ক্লাস।',
    en: 'Hands-on training in Basic Computer, Excel Master Class, Video Editing, Digital Marketing, and AI Advance in Bishwanath, Sylhet with dedicated workstation practice.',
  },
  seoTitle: 'অন্যরকম আইটি কম্পিউটার ট্রেনিং সেন্টার | ONNOROKOM IT',
  seoDescription:
    'বিশ্বনাথ, সিলেটে অবস্থিত আধুনিক কম্পিউটার ও আইটি প্রশিক্ষণ কেন্দ্র।',
  sectionOrder: [
    'hero',
    'stats',
    'courses',
    'whyUs',
    'ceoAndLab',
    'gallery',
    'notices',
    'reviews',
    'contact',
  ],
  hiddenSections: [],
  isDraftPreview: false,
};

export const INITIAL_COURSES: CourseItem[] = [
  {
    id: 'basic-computer',
    code: 'OIT-101',
    title: { bn: 'বেসিক কম্পিউটার (Basic Computer)', en: 'Basic Computer' },
    category: 'office',
    categoryLabel: { bn: 'অফিস অ্যাপ্লিকেশন', en: 'Office Fundamentals' },
    duration: { bn: '২ মাস', en: '2 Months' },
    regularFee: 3000,
    offerFee: 2000,
    scheduleSummary: { bn: 'সপ্তাহে ৩ দিন · ১.৫ ঘণ্টা প্র্যাকটিক্যাল', en: '3 days/week · 1.5h Practical' },
    totalSeats: 20,
    availableSeats: 6,
    eligibility: {
      bn: 'ন্যূনতম অষ্টম শ্রেণি বা সমমান; পূর্ব অভিজ্ঞতার প্রয়োজন নেই।',
      en: 'Minimum Grade 8 or equivalent; no prior computer experience required.',
    },
    description: {
      bn: 'দৈনন্দিন অফিসিয়াল কাজ, বাংলা ও ইংরেজি টাইপিং, এমএস ওয়ার্ড, এক্সেল, পাওয়ারপয়েন্ট ও নিরাপদ ইন্টারনেট ব্যবহারের সম্পূর্ণ ভিত্তি কোর্স।',
      en: 'Complete foundation in computer operation, Bengali & English typing, MS Word, Excel basics, PowerPoint, and safe internet productivity.',
    },
    syllabusModules: [
      {
        moduleNo: '০১',
        title: { bn: 'কম্পিউটার পরিচিতি ও টাইপিং মাস্টারি', en: 'Hardware, OS & Typing Mastery' },
        topics: [
          { bn: 'উইন্ডোজ অপারেটিং সিস্টেম ও ফাইল ম্যানেজমেন্ট', en: 'Windows OS & File Management' },
          { bn: 'বাংলা (অভ্র/বিজয়) ও ইংরেজি দ্রুত টাইপিং অনুশীলন', en: 'Bengali & English Speed Typing' },
        ],
      },
      {
        moduleNo: '০২',
        title: { bn: 'মাইক্রোসফট ওয়ার্ড ও ডকুমেন্ট ডিজাইন', en: 'Microsoft Word & Formatting' },
        topics: [
          { bn: 'আবেদনপত্র, সিভি, প্রশ্নপত্র ও অফিসিয়াল নথি তৈরি', en: 'Letters, CV, & Office Documents' },
          { bn: 'প্রিন্টিং সেটআপ, পিডিএফ কনভার্সন ও পেজ লেআউট', en: 'Print Setup, PDF & Page Layout' },
        ],
      },
      {
        moduleNo: '০৩',
        title: { bn: 'এক্সেল, পাওয়ারপয়েন্ট ও ইন্টারনেট', en: 'Excel Basics, PowerPoint & Web' },
        topics: [
          { bn: 'প্রাথমিক হিসাব-নিকাশ ও প্রেজেন্টেশন স্লাইড', en: 'Basic Spreadsheets & Slides' },
          { bn: 'ইমেইল আদান-প্রদান, গুগল ড্রাইভ ও অনলাইন ফর্ম পূরণ', en: 'Email, Google Drive & Online Forms' },
        ],
      },
    ],
    outcomes: [
      { bn: 'সরকারি ও বেসরকারি অফিসিয়াল কম্পিউটার কাজের পূর্ণ দক্ষতা', en: 'Job-ready office computer skills' },
      { bn: 'নিজেই সিভি, ফর্ম ও প্রেজেন্টেশন তৈরি করার সক্ষমতা', en: 'Independent document & slide creation' },
    ],
  },
  {
    id: 'excel-master-class',
    code: 'OIT-102',
    title: { bn: 'এক্সেল মাস্টার ক্লাস (Excel Master Class)', en: 'Excel Master Class' },
    category: 'office',
    categoryLabel: { bn: 'ডাটা ও অফিস', en: 'Data & Office' },
    duration: { bn: '২ মাস', en: '2 Months' },
    regularFee: 3000,
    offerFee: 2000,
    scheduleSummary: { bn: 'সপ্তাহে ৩ দিন · প্রজেক্ট ভিত্তিক ক্লাস', en: '3 days/week · Project-based' },
    totalSeats: 18,
    availableSeats: 5,
    eligibility: {
      bn: 'কম্পিউটারের প্রাথমিক ধারণা থাকলে সহজেই অংশগ্রহণ করা যাবে।',
      en: 'Basic familiarity with Windows and keyboard operation.',
    },
    description: {
      bn: 'অফিস অ্যাকাউন্টিং, ইনভেন্টরি শিট, সেলারি শিট, অ্যাডভান্স ফর্মুলা (VLOOKUP/XLOOKUP), পিভট টেবিল এবং ডায়নামিক ড্যাশবোর্ড তৈরির প্র্যাকটিক্যাল কোর্স।',
      en: 'Master accounting sheets, payroll, VLOOKUP/XLOOKUP, Pivot Tables, data validation, and automated business dashboards.',
    },
    syllabusModules: [
      {
        moduleNo: '০১',
        title: { bn: 'লজিক্যাল ও লুকআপ ফাংশন', en: 'Logical & Lookup Formulas' },
        topics: [
          { bn: 'IF, SUMIFS, COUNTIFS, VLOOKUP ও XLOOKUP ব্যবহার', en: 'IF, SUMIFS, COUNTIFS, VLOOKUP & XLOOKUP' },
          { bn: 'ডাটা ক্লিনিং ও কন্ডিশনাল ফরম্যাটিং', en: 'Data Cleaning & Conditional Formatting' },
        ],
      },
      {
        moduleNo: '০২',
        title: { bn: 'পিভট টেবিল ও বিজনেস ড্যাশবোর্ড', en: 'Pivot Tables & Dashboards' },
        topics: [
          { bn: 'সেলস, স্টক ও মাসিক হিসাবের অটোমেটেড রিপোর্ট', en: 'Sales, Inventory & Monthly Reports' },
          { bn: 'চার্ট, স্লাইসার ও প্রিন্ট-রেডি ইনভয়েস সিস্টেম', en: 'Charts, Slicers & Automated Invoices' },
        ],
      },
    ],
    outcomes: [
      { bn: 'কর্পোরেট ও ব্যবসায়িক ডাটা রিপোর্ট দ্রুত তৈরি করার দক্ষতা', en: 'Build dynamic corporate spreadsheets' },
      { bn: 'রিয়েল-ওয়ার্ল্ড অ্যাকাউন্টিং ও ইনভেন্টরি টেমপ্লেট', en: 'Ready-to-use accounting & inventory workflows' },
    ],
  },
  {
    id: 'video-editing',
    code: 'OIT-201',
    title: { bn: 'ভিডিও এডিটিং (Video Editing)', en: 'Video Editing' },
    category: 'creative',
    categoryLabel: { bn: 'ক্রিয়েটিভ মিডিয়া', en: 'Creative Media' },
    duration: { bn: '২ মাস', en: '2 Months' },
    regularFee: 5000,
    offerFee: 4000,
    scheduleSummary: { bn: 'সপ্তাহে ৩ দিন · ল্যাব প্রজেক্ট', en: '3 days/week · Lab Projects' },
    totalSeats: 15,
    availableSeats: 4,
    eligibility: {
      bn: 'কম্পিউটারের মৌলিক ধারণা ও সৃজনশীল কাজের আগ্রহ।',
      en: 'Basic computer literacy and interest in visual storytelling.',
    },
    description: {
      bn: 'ইউটিউব, ফেসবুক রিলস, টিকটক, ডকুমেন্টারি ও বিজ্ঞাপন ভিডিওর জন্য প্রফেশনাল কাটিং, কালার গ্রেডিং, সাউন্ড ডিজাইন ও মোশন টাইটেলিং প্রশিক্ষণ।',
      en: 'Professional timeline editing, color grading, audio mixing, subtitles, and motion titles for YouTube, Reels, TikTok, and commercial ads.',
    },
    syllabusModules: [
      {
        moduleNo: '০১',
        title: { bn: 'এডিটিং ওয়ার্কফ্লো ও স্টোরিটেলিং', en: 'Timeline Workflow & Storytelling' },
        topics: [
          { bn: 'প্রফেশনাল সফটওয়্যার ইন্টারফেস ও মাল্টি-ট্র্যাক কাটিং', en: 'Pro Timeline & Multi-Track Editing' },
          { bn: 'ট্রানজিশন, কী-ফ্রেম অ্যানিমেশন ও স্পিড র‍্যাম্পিং', en: 'Transitions, Keyframes & Speed Ramping' },
        ],
      },
      {
        moduleNo: '০২',
        title: { bn: 'কালার গ্রেডিং, অডিও ও এক্সপোর্ট', en: 'Color Grading, Audio & Export' },
        topics: [
          { bn: 'নয়েজ রিমুভাল, ব্যাকগ্রাউন্ড মিউজিক ও ভয়েস ব্যালেন্সিং', en: 'Audio Cleanup & Voice Mixing' },
          { bn: 'বাংলা সাবটাইটেল, রিলস ফরম্যাটিং ও 4K রেন্ডার সেটিংস', en: 'Subtitles, Vertical Reels & 4K Export' },
        ],
      },
    ],
    outcomes: [
      { bn: 'ক্লায়েন্ট ও কন্টেন্ট ক্রিয়েটরদের জন্য কমার্শিয়াল ভিডিও তৈরি', en: 'Deliver commercial-grade video edits' },
      { bn: 'ফ্রিল্যান্সিং মার্কেটপ্লেসের জন্য পোর্টফোলিও প্রজেক্ট', en: 'Complete freelance portfolio reel' },
    ],
  },
  {
    id: 'digital-marketing',
    code: 'OIT-301',
    title: { bn: 'ডিজিটাল মার্কেটিং (Digital Marketing)', en: 'Digital Marketing' },
    category: 'marketing',
    categoryLabel: { bn: 'গ্রোথ ও মার্কেটিং', en: 'Growth & Marketing' },
    duration: { bn: '৩ মাস', en: '3 Months' },
    regularFee: 8000,
    offerFee: 7000,
    scheduleSummary: { bn: 'সপ্তাহে ৩ দিন · লাইভ ক্যাম্পেইন ল্যাব', en: '3 days/week · Live Campaign Lab' },
    totalSeats: 16,
    availableSeats: 5,
    eligibility: {
      bn: 'বেসিক কম্পিউটার ও ইন্টারনেট ব্যবহারে অভ্যস্ত শিক্ষার্থী বা উদ্যোক্তা।',
      en: 'Basic computer and social media familiarity.',
    },
    description: {
      bn: 'ফেসবুক ও ইনস্টাগ্রাম পেইড অ্যাডস, মেটা বিজনেস স্যুট, কন্টেন্ট স্ট্র্যাটেজি, এসইও, গুগল অ্যাডস এবং ফ্রিল্যান্সিং ও ই-কমার্স গ্রোথের পূর্ণাঙ্গ বাস্তব প্রশিক্ষণ।',
      en: 'Practical mastery in Meta Ads Manager, audience targeting, SEO, Google Ads, content strategy, and e-commerce conversion campaigns.',
    },
    syllabusModules: [
      {
        moduleNo: '০১',
        title: { bn: 'সোশ্যাল মিডিয়া ও মেটা অ্যাডস মাস্টারি', en: 'Social Media & Meta Ads Manager' },
        topics: [
          { bn: 'বিজনেস ম্যানেজার, পিক্সেল সেটআপ ও টার্গেটেড অ্যাড ক্যাম্পেইন', en: 'Business Manager, Pixel & Paid Ads' },
          { bn: 'কনভার্সন ট্র্যাকিং, রিটার্গেটিং ও বাজেট অপ্টিমাইজেশন', en: 'Retargeting & Ad Budget Scaling' },
        ],
      },
      {
        moduleNo: '০২',
        title: { bn: 'এসইও, গুগল অ্যাডস ও ফ্রিল্যান্সিং', en: 'SEO, Google Ads & Freelancing' },
        topics: [
          { bn: 'কিওয়ার্ড রিসার্চ, অন-পেজ এসইও ও গুগল বিজনেস প্রোফাইল', en: 'Keyword Research, On-Page SEO & GBP' },
          { bn: 'ক্লায়েন্ট রিপোর্টিং ও মার্কেটপ্লেস প্রোফাইল প্রস্তুতি', en: 'Client Analytics & Freelance Readiness' },
        ],
      },
    ],
    outcomes: [
      { bn: 'নিজস্ব ব্যবসা বা ক্লায়েন্টের জন্য লাভজনক অ্যাড ক্যাম্পেইন পরিচালনা', en: 'Run ROI-positive ad campaigns' },
      { bn: 'ডিজিটাল মার্কেটিং এজেন্সি ও ফ্রিল্যান্স ক্যারিয়ারের প্রস্তুতি', en: 'Agency and remote job readiness' },
    ],
  },
  {
    id: 'ai-advance',
    code: 'OIT-401',
    title: { bn: 'এআই অ্যাডভান্স (AI Advance)', en: 'AI Advance' },
    category: 'ai',
    categoryLabel: { bn: 'আধুনিক এআই টুলস', en: 'Applied AI Tools' },
    duration: { bn: '১ মাস', en: '1 Month' },
    regularFee: 4000,
    offerFee: 3000,
    scheduleSummary: { bn: 'সপ্তাহে ৩ দিন · প্র্যাকটিক্যাল ওয়ার্কশপ', en: '3 days/week · Hands-on Lab' },
    totalSeats: 16,
    availableSeats: 4,
    eligibility: {
      bn: 'বেসিক কম্পিউটার ও ইন্টারনেট সম্পর্কে সাধারণ ধারণা।',
      en: 'Basic computer and internet navigation skills.',
    },
    description: {
      bn: 'প্রম্পট ইঞ্জিনিয়ারিং, চ্যাটজিপিটি ও জেমিনি ব্যবহার করে দ্রুত অফিসিয়াল কাজ, কন্টেন্ট রাইটিং, ইমেজ ও প্রেজেন্টেশন তৈরি এবং কাজের গতি বহুগুণ বাড়ানোর আধুনিক কোর্স।',
      en: 'Practical prompt engineering, Gemini & AI workflows for rapid document drafting, research, visual creation, and office productivity.',
    },
    syllabusModules: [
      {
        moduleNo: '০১',
        title: { bn: 'প্রম্পট ইঞ্জিনিয়ারিং ও ডকুমেন্ট অটোমেশন', en: 'Prompt Engineering & Productivity' },
        topics: [
          { bn: 'সঠিক প্রম্পট কাঠামো ও বাংলা-ইংরেজি প্রফেশনাল লেখালেখি', en: 'Structured Prompting in Bengali & English' },
          { bn: 'এক্সেল ফর্মুলা, ইমেইল ও রিপোর্ট তৈরিতে এআই ব্যবহার', en: 'AI for Spreadsheets, Emails & Summaries' },
        ],
      },
      {
        moduleNo: '০২',
        title: { bn: 'ক্রিয়েটিভ এআই ও দায়িত্বশীল ব্যবহার', en: 'Creative AI & Safe Verification' },
        topics: [
          { bn: 'এআই ভিজ্যুয়াল, ভয়েস ও মার্কেটিং কপি জেনারেশন', en: 'Visual Generation & Campaign Copy' },
          { bn: 'ফ্যাক্ট-চেকিং, প্রাইভেসি নিরাপত্তা ও রিয়েল-ওয়ার্ল্ড প্রজেক্ট', en: 'Fact-Checking, Privacy & Capstone' },
        ],
      },
    ],
    outcomes: [
      { bn: 'দৈনন্দিন অফিস ও ফ্রিল্যান্স কাজে ২-৩ গুণ সময় সাশ্রয়', en: 'Multiply daily work speed safely' },
      { bn: 'আধুনিক এআই টুলস ব্যবহারে বাস্তবসম্মত দক্ষতা', en: 'Confident hands-on AI workflow skills' },
    ],
  },
];

export const INITIAL_BATCHES: BatchItem[] = [
  {
    id: 'b-101',
    batchCode: 'BC-2605',
    courseId: 'basic-computer',
    courseTitle: { bn: 'বেসিক কম্পিউটার', en: 'Basic Computer' },
    instructor: 'MUHAMMAD HIRA',
    days: { bn: 'শনি · সোম · বুধ', en: 'Sat · Mon · Wed' },
    timeSlot: '১০:০০ AM – ১১:৩০ AM',
    room: 'Lab 01',
    seatsLeft: 6,
    status: 'upcoming',
  },
  {
    id: 'b-102',
    batchCode: 'EX-2605',
    courseId: 'excel-master-class',
    courseTitle: { bn: 'এক্সেল মাস্টার ক্লাস', en: 'Excel Master Class' },
    instructor: 'আশরাফুল ইসলাম',
    days: { bn: 'রবি · মঙ্গল · বৃহস্পতি', en: 'Sun · Tue · Thu' },
    timeSlot: '১১:৩০ AM – ০১:০০ PM',
    room: 'Lab 01',
    seatsLeft: 5,
    status: 'upcoming',
  },
  {
    id: 'b-201',
    batchCode: 'VE-2604',
    courseId: 'video-editing',
    courseTitle: { bn: 'ভিডিও এডিটিং', en: 'Video Editing' },
    instructor: 'তানভীর আহমেদ',
    days: { bn: 'শনি · সোম · বুধ', en: 'Sat · Mon · Wed' },
    timeSlot: '০২:৩০ PM – ০৪:০০ PM',
    room: 'Lab 01',
    seatsLeft: 4,
    status: 'running',
  },
  {
    id: 'b-301',
    batchCode: 'DM-2605',
    courseId: 'digital-marketing',
    courseTitle: { bn: 'ডিজিটাল মার্কেটিং', en: 'Digital Marketing' },
    instructor: 'MUHAMMAD HIRA',
    days: { bn: 'রবি · মঙ্গল · বৃহস্পতি', en: 'Sun · Tue · Thu' },
    timeSlot: '০৪:০০ PM – ০৫:৩০ PM',
    room: 'Lab 01',
    seatsLeft: 5,
    status: 'upcoming',
  },
  {
    id: 'b-401',
    batchCode: 'AI-2605',
    courseId: 'ai-advance',
    courseTitle: { bn: 'এআই অ্যাডভান্স', en: 'AI Advance' },
    instructor: 'MUHAMMAD HIRA',
    days: { bn: 'শনি · সোম · বুধ', en: 'Sat · Mon · Wed' },
    timeSlot: '০৫:৩০ PM – ০৭:০০ PM',
    room: 'Lab 01',
    seatsLeft: 4,
    status: 'upcoming',
  },
];

export const INITIAL_NOTICES: NoticeItem[] = [
  {
    id: 'n-1',
    date: '২০২৬-১১-২২',
    category: { bn: 'ভর্তি বিজ্ঞপ্তি', en: 'Admission' },
    title: {
      bn: 'ডিসেম্বর ২০২৬ সেশনের সকল কোর্সে বিশেষ ফি ছাড় শুরু হয়েছে',
      en: 'Special Fee Waiver Open for December 2026 Batches',
    },
    summary: {
      bn: 'আগামী ব্যাচে নির্ধারিত আসনে ভর্তি হলে Basic Computer ও Excel Master Class মাত্র ৳২,০০০ টাকায় করার সুযোগ।',
      en: 'Enroll in upcoming batches to avail Basic Computer and Excel Master Class at ৳2,000 offer fee.',
    },
    isUrgent: true,
  },
  {
    id: 'n-2',
    date: '২০২৬-১১-১৮',
    category: { bn: 'পরীক্ষা ও সনদ', en: 'Exams & Certificates' },
    title: {
      bn: 'অক্টোবর ব্যাচের ব্যবহারিক মূল্যায়ন ও সনদ বিতরণ সূচি',
      en: 'October Batch Practical Exam & Certificate Schedule',
    },
    summary: {
      bn: 'উত্তীর্ণ শিক্ষার্থীরা অফিস চলাকালীন সময়ে বিশ্বনাথ ক্যাম্পাস থেকে মূল সনদ সংগ্রহ এবং অনলাইনে যাচাই করতে পারবেন।',
      en: 'Graduates can collect printed certificates from the Bishwanath campus and verify serials online.',
    },
  },
  {
    id: 'n-3',
    date: '২০২৬-১১-১২',
    category: { bn: 'ফ্রি সেমিনার', en: 'Workshop' },
    title: {
      bn: 'ক্যারিয়ার ও এআই প্রোডাক্টিভিটি ওয়ার্কশপ — শুক্রবার বিকাল ৩টায়',
      en: 'Career & AI Productivity Workshop — Friday 3:00 PM',
    },
    summary: {
      bn: 'নতুন শিক্ষার্থীদের জন্য ফ্রি ক্যারিয়ার গাইডলাইন ও ল্যাব পরিদর্শন সেশন। আসন নিশ্চিত করতে রেজিস্ট্রেশন করুন।',
      en: 'Free career briefing and lab tour for prospective students. Register to reserve your seat.',
    },
  },
];

export const INITIAL_WORKSHOPS: WorkshopEventItem[] = [
  {
    id: 'w-1',
    date: '২০২৬-১২-০৪',
    time: '০৩:০০ PM – ০৫:০০ PM',
    title: {
      bn: 'AI Advance ও স্মার্ট অফিস ওয়ার্কফ্লো ফ্রি ওয়ার্কশপ',
      en: 'Free Workshop: AI Advance & Smart Office Workflows',
    },
    mode: { bn: 'সরাসরি ল্যাব · বিশ্বনাথ ক্যাম্পাস', en: 'On-Campus Lab · Bishwanath' },
    seats: 20,
    feeLabel: { bn: 'সম্পূর্ণ ফ্রি', en: 'Free Entry' },
  },
  {
    id: 'w-2',
    date: '২০২৬-১২-১১',
    time: '০৩:৩০ PM – ০৫:৩০ PM',
    title: {
      bn: 'ফ্রিল্যান্সিং, ভিডিও এডিটিং ও ডিজিটাল মার্কেটিং রোডম্যাপ সেমিনার',
      en: 'Freelancing, Video Editing & Digital Marketing Roadmap',
    },
    mode: { bn: 'সরাসরি ল্যাব · বিশ্বনাথ ক্যাম্পাস', en: 'On-Campus Lab · Bishwanath' },
    seats: 20,
    feeLabel: { bn: 'সম্পূর্ণ ফ্রি', en: 'Free Entry' },
  },
];

export const INITIAL_TEACHERS: TeacherProfile[] = [
  {
    id: 't-ceo',
    name: 'MUHAMMAD HIRA',
    role: { bn: 'প্রতিষ্ঠাতা ও প্রধান নির্বাহী (CEO)', en: 'Founder & CEO' },
    specialization: {
      bn: 'এআই অ্যাডভান্স, ডিজিটাল মার্কেটিং ও আইটি ক্যারিয়ার মেন্টরশিপ',
      en: 'AI Advance, Digital Marketing & IT Career Mentorship',
    },
    experience: {
      bn: 'হাতে-কলমে আইটি প্রশিক্ষণ ও ডিজিটাল উদ্যোক্তা উন্নয়নে নিবেদিত নেতৃত্ব',
      en: 'Leading practical digital literacy and career-focused training in Sylhet',
    },
    isCeo: true,
  },
  {
    id: 't-2',
    name: 'আশরাফুল ইসলাম',
    role: { bn: 'সিনিয়র ইনস্ট্রাক্টর (অফিস ও ডাটা)', en: 'Senior Instructor (Office & Excel)' },
    specialization: {
      bn: 'এক্সেল মাস্টার ক্লাস, অ্যাকাউন্টিং শিট ও অফিস অ্যাপ্লিকেশন',
      en: 'Excel Master Class, Business Reporting & Office Suites',
    },
    experience: {
      bn: 'প্রজেক্ট-ভিত্তিক স্প্রেডশিট ও অফিস অটোমেশন প্রশিক্ষণ',
      en: 'Project-based spreadsheet modeling and office productivity training',
    },
  },
  {
    id: 't-3',
    name: 'তানভীর আহমেদ',
    role: { bn: 'ইনস্ট্রাক্টর (ক্রিয়েটিভ মিডিয়া)', en: 'Instructor (Creative Media)' },
    specialization: {
      bn: 'ভিডিও এডিটিং, কালার গ্রেডিং ও কন্টেন্ট প্রোডাকশন',
      en: 'Video Editing, Color Grading & Content Production',
    },
    experience: {
      bn: 'সোশ্যাল মিডিয়া, কমার্শিয়াল ভিডিও ও স্টুডিও এডিটিং ওয়ার্কফ্লো',
      en: 'Commercial video editing and social media content workflows',
    },
  },
];

export const INITIAL_REVIEWS: ReviewItem[] = [
  {
    id: 'r-1',
    name: 'নাজমুল হাসান',
    course: 'এক্সেল মাস্টার ক্লাস',
    batch: 'ব্যাচ ২০২৬',
    quote: {
      bn: 'আগে অফিসের মাসিক রিপোর্ট ও হিসাব মেলাতে অনেক সময় লাগত। এখান থেকে VLOOKUP আর পিভট টেবিল হাতে-কলমে শেখার পর এখন মিনিটের মধ্যেই ড্যাশবোর্ড তৈরি করতে পারি।',
      en: 'Before joining, preparing monthly office reports took hours. After hands-on VLOOKUP and Pivot Table practice here, I build clean reports in minutes.',
    },
    outcome: { bn: 'একটি স্থানীয় ব্যবসায়িক প্রতিষ্ঠানে অ্যাকাউন্টস অ্যাসিস্ট্যান্ট হিসেবে কর্মরত', en: 'Working as Accounts Assistant' },
  },
  {
    id: 'r-2',
    name: 'সাদিয়া আক্তার',
    course: 'বেসিক কম্পিউটার ও এআই অ্যাডভান্স',
    batch: 'ব্যাচ ২০২৬',
    quote: {
      bn: 'প্রতিটি শিক্ষার্থীর জন্য আলাদা কম্পিউটার এবং মেন্টরদের ধৈর্যশীল গাইডেন্স আমাকে একদম শূন্য থেকে আত্মবিশ্বাসী করে তুলেছে।',
      en: 'Having an individual workstation and patient mentor guidance helped me go from complete beginner to confident daily user.',
    },
    outcome: { bn: 'নিরাপদ ও নির্ভুলভাবে অফিসিয়াল ডকুমেন্ট ও প্রেজেন্টেশন পরিচালনায় দক্ষ', en: 'Confident in office documentation & AI tools' },
  },
  {
    id: 'r-3',
    name: 'মাহমুদুল হক',
    course: 'ডিজিটাল মার্কেটিং',
    batch: 'ব্যাচ ২০২৫',
    quote: {
      bn: 'থিওরির বদলে সরাসরি প্র্যাকটিক্যাল অ্যাড সেটআপ শেখানো হয় বলে কোর্স শেষের আগেই নিজের অনলাইন পেজের প্রচার শুরু করতে পেরেছি।',
      en: 'Because classes focus on real ad setup rather than dry theory, I launched campaigns for my own online business before finishing the course.',
    },
    outcome: { bn: 'বিশ্বনাথে নিজস্ব অনলাইন ই-কমার্স উদ্যোগ পরিচালনা করছেন', en: 'Running a local e-commerce venture in Bishwanath' },
  },
];

export const INITIAL_FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    question: {
      bn: 'ভর্তির জন্য কি আগে থেকে কম্পিউটার জানা জরুরি?',
      en: 'Do I need prior computer knowledge before enrolling?',
    },
    answer: {
      bn: 'না। আমাদের Basic Computer এবং AI Advance কোর্সগুলো একদম শূন্য থেকে শুরু করা হয়, তাই নতুন শিক্ষার্থীরাও সহজেই শিখতে পারেন।',
      en: 'No. Our Basic Computer and introductory tracks start from absolute fundamentals so beginners learn comfortably.',
    },
  },
  {
    id: 'faq-2',
    question: {
      bn: 'প্রতিটি শিক্ষার্থীর জন্য কি আলাদা কম্পিউটার থাকে?',
      en: 'Does every student get an individual computer during class?',
    },
    answer: {
      bn: 'হ্যাঁ, ক্লাসরুমে প্রতিটি শিক্ষার্থীর জন্য নিজস্ব ডেস্কটপ কম্পিউটার রয়েছে এবং প্রতিটি ক্লাসই হাতে-কলমে অনুশীলনভিত্তিক।',
      en: 'Yes, our lab provides dedicated workstations so every trainee practices hands-on during class.',
    },
  },
  {
    id: 'faq-3',
    question: {
      bn: 'কোর্স শেষে সনদ (Certificate) কীভাবে পাওয়া ও যাচাই করা যায়?',
      en: 'How are certificates issued and verified after completion?',
    },
    answer: {
      bn: 'কোর্স, উপস্থিতি ও মূল্যায়ন সম্পন্ন হলে সিইও স্বাক্ষরিত এবং ইউনিক সিরিয়াল নম্বরযুক্ত অফিশিয়াল সনদ প্রদান করা হয়, যা এই ওয়েবসাইটের “সনদ যাচাই” অংশ থেকে যাচাই করা যায়।',
      en: 'Upon passing assessments, students receive an official certificate signed by the CEO with a unique serial ID verifiable online right here.',
    },
  },
  {
    id: 'faq-4',
    question: {
      bn: 'ছেলে ও মেয়ে শিক্ষার্থীদের জন্য কি পৃথক বসার বা ব্যাচ ব্যবস্থা আছে?',
      en: 'Are there comfortable seating and batch options for female students?',
    },
    answer: {
      bn: 'হ্যাঁ, আমাদের ক্যাম্পাসে নিরাপদ, শৃঙ্খলাপূর্ণ পরিবেশে মেয়ে শিক্ষার্থীদের জন্য সুবিধাজনক ব্যাচ ও আরামদায়ক বসার ব্যবস্থা রয়েছে।',
      en: 'Yes, we maintain a disciplined, welcoming campus environment with dedicated seating and convenient daytime batch slots.',
    },
  },
];

export const SAMPLE_CERTIFICATES: CertificateRecord[] = [
  {
    serial: 'OIT-CERT-2026-001',
    studentName: 'MD. TARIQUL ISLAM',
    studentId: 'OIT-STU-26014',
    courseTitle: 'Excel Master Class (2 Months)',
    duration: '2 Months',
    issueDate: '2026-10-28',
    grade: 'A+ (94%)',
    status: 'Valid',
  },
  {
    serial: 'OIT-CERT-2025-099',
    studentName: 'SAMPLE REVOKED RECORD',
    studentId: 'OIT-STU-25088',
    courseTitle: 'Basic Computer (2 Months)',
    duration: '2 Months',
    issueDate: '2025-08-15',
    grade: 'Withheld',
    status: 'Revoked',
    revokeReason: 'প্রশাসনিক যাচাইয়ের ভিত্তিতে স্থগিত / Revoked by Administration',
  },
];

export const CAREER_TRACKS = [
  {
    id: 'office-admin',
    title: { bn: 'কর্পোরেট ও অফিস অ্যাডমিনিস্ট্রেশন', en: 'Corporate & Office Administration' },
    courses: { bn: 'Basic Computer + Excel Master Class', en: 'Basic Computer + Excel Master Class' },
    roles: {
      bn: 'অফিস এক্সিকিউটিভ, ডাটা এন্ট্রি অপারেটর, অ্যাকাউন্টস অ্যাসিস্ট্যান্ট',
      en: 'Office Executive, Data Specialist, Accounts Assistant',
    },
  },
  {
    id: 'creative-freelance',
    title: { bn: 'ডিজিটাল মিডিয়া ও ফ্রিল্যান্সিং', en: 'Digital Media & Freelancing' },
    courses: { bn: 'Video Editing + Digital Marketing', en: 'Video Editing + Digital Marketing' },
    roles: {
      bn: 'ভিডিও এডিটর, সোশ্যাল মিডিয়া ম্যানেজার, মেটা অ্যাডস স্পেশালিস্ট',
      en: 'Video Editor, Social Media Manager, Meta Ads Specialist',
    },
  },
  {
    id: 'ai-productivity',
    title: { bn: 'আধুনিক এআই-সক্ষম ক্যারিয়ার', en: 'Modern AI-Assisted Workflows' },
    courses: { bn: 'AI Advance', en: 'AI Advance' },
    roles: {
      bn: 'এআই কন্টেন্ট স্পেশালিস্ট, ভার্চুয়াল অ্যাসিস্ট্যান্ট, উদ্যোক্তা',
      en: 'AI Content Specialist, Virtual Assistant, Digital Entrepreneur',
    },
  },
];

export const INITIAL_DEMO_APPLICATIONS = [
  {
    applicationId: 'OIT-2026-1042',
    studentName: 'ফাহিম আহমেদ',
    guardianName: 'আব্দুল করিম',
    dob: '2004-05-14',
    phone: '01712345678',
    whatsapp: '01712345678',
    address: 'বিশ্বনাথ, সিলেট',
    education: 'এইচএসসি',
    emergencyContact: '01811223344',
    courseId: 'excel-master-class',
    courseTitle: 'এক্সেল মাস্টার ক্লাস (Excel Master Class)',
    preferredBatch: 'EX-2605 (রবি · মঙ্গল · বৃহস্পতি)',
    preferredStartDate: '2026-12-01',
    status: 'Approved' as const,
    submittedAt: '2026-11-20',
  },
];
