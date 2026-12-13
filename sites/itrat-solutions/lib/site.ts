// Contact details and plan prices in one place. Text in [brackets] is a
// placeholder to replace before going live. Prices are whole rupees. The words
// for each plan are in dictionaries/.

export const EMAIL = "info@itrat.solutions";
export const WHATSAPP = "[WhatsApp number]";
export const PHONE = "[phone number]";
export const ADDRESS = "[business address, city], Pakistan";

export const mailto = (subject: string) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`;

export type PlanId = "first-step" | "couples-journey" | "personal-roadmap";

export const PLANS: { id: PlanId; price: number; featured: boolean }[] = [
  { id: "first-step", price: 5000, featured: false },
  { id: "couples-journey", price: 36000, featured: true },
  { id: "personal-roadmap", price: 18000, featured: false },
];

export const formatPrice = (rupees: number) => `Rs ${rupees.toLocaleString("en-US")}`;
