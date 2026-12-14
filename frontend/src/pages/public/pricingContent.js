// Edit this file to change the Pricing page text and prices.
export const CONTACT = {
  phone: "+91 88275 87252",
  phoneDigits: "918827587252",
  email: "01abhishekwani@gmail.com",
};

export const PLAN = {
  name: "AKSOFTECH School Suite",
  tagline: "Everything your school needs in one plan",
  prices: [
    { label: "Per student", amount: "₹10", note: "per student, per year" },
    { label: "Registration & setup", amount: "₹1,000", note: "one time only" },
    { label: "Renewal", amount: "₹499", note: "per year" },
  ],
  features: [
    "Student records, classes and sections",
    "Daily attendance for every class",
    "Daily and monthly reports",
    "Examinations, marks and result cards",
    "Separate login for every class teacher",
    "Management view link for the principal",
    "Class / section shift and promotions",
    "Notices and holidays",
    "Excel import and export",
    "Data sharing API with usage logs",
  ],
};

export const FEATURE_GRID = [
  { icon: "attendance", title: "Attendance", text: "Teachers mark attendance in a few taps from a phone." },
  { icon: "exams", title: "Exams & results", text: "Enter marks, publish results and print result cards." },
  { icon: "reports", title: "Reports", text: "Daily and monthly reports, ready when you need them." },
  { icon: "students", title: "Students & classes", text: "Keep every student, class and section in order." },
  { icon: "management", title: "Principal view", text: "A private link so management can see attendance and results." },
  { icon: "phone", title: "Works on phones", text: "Install it on a phone like an app. No store needed." },
];

export const STEPS = [
  { title: "Request a demo", text: "Fill the short form below, or message us on WhatsApp." },
  { title: "We set up your school", text: "We create your school, classes and teacher logins." },
  { title: "Start using it", text: "Teachers mark attendance and enter marks from day one." },
];

export const FAQ = [
  {
    q: "What do I pay?",
    a: "₹10 per student per year, a one-time registration and setup charge of ₹1,000, and a renewal of ₹499 every year.",
  },
  {
    q: "Is my school's data kept separate from other schools?",
    a: "Yes. Every school has its own school code and its own data. Teachers and admins of one school cannot see another school.",
  },
  {
    q: "Can teachers use it on their phones?",
    a: "Yes. It opens in the phone browser and can be installed on the home screen like an app.",
  },
  {
    q: "Can I move my existing student list in?",
    a: "Yes. You can import students from an Excel file and export your data back to Excel at any time.",
  },
  {
    q: "How do I get a demo or help?",
    a: "Send a demo request below, message us on WhatsApp, call or email. We will get back to you.",
  },
];

export const STUDENT_RANGES = [
  { value: "under-300", label: "Under 300" },
  { value: "300-800", label: "300 – 800" },
  { value: "800-1500", label: "800 – 1,500" },
  { value: "over-1500", label: "Over 1,500" },
];
