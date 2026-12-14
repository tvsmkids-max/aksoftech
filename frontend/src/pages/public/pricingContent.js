// Edit this file to change the Pricing page. No prices are shown until you add `price`.
export const CONTACT = {
  phone: "+91 88275 87252",
  phoneDigits: "918827587252",
  email: "01abhishekwani@gmail.com",
};

export const PLANS = [
  {
    id: "starter",
    name: "Starter",
    tagline: "For small schools getting started",
    price: "", // e.g. "₹ 4,999 / month". Empty = "Contact us for price"
    features: [
      "Student records and class lists",
      "Daily attendance for every class",
      "Daily and monthly reports",
      "Notices and holidays",
    ],
  },
  {
    id: "standard",
    name: "Standard",
    tagline: "For schools that run exams too",
    price: "",
    highlight: true,
    features: [
      "Everything in Starter",
      "Examinations, marks and result cards",
      "Separate class teacher logins",
      "Excel import and export",
      "Management view link for the principal",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    tagline: "For larger schools and groups",
    price: "",
    features: [
      "Everything in Standard",
      "Data sharing API with usage logs",
      "Several schools under one owner panel",
      "Priority support",
    ],
  },
];

export const STUDENT_RANGES = [
  { value: "under-300", label: "Under 300" },
  { value: "300-800", label: "300 – 800" },
  { value: "800-1500", label: "800 – 1,500" },
  { value: "over-1500", label: "Over 1,500" },
];
