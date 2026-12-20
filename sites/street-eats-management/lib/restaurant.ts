// Everything that differs from one restaurant to another is set here.
// To use the app for a different restaurant, change these values.
export const restaurant = {
  name: "Street Eats",
  product: "Management",
  tagline: "Back-Office Suite",
  logo: "/logo.png",
  // The first branches, written once by scripts/setup-db.mjs. After that the
  // Owner and Admins add and rename them in the app.
  branches: [
    { id: "Lahore", name: "Lahore Hub" },
    { id: "Karachi", name: "Karachi Hub" },
  ],
  // The choices offered when adding a stock item.
  stock: {
    categories: ["Dry goods", "Meat & poultry", "Dairy", "Vegetables & fruit", "Spices", "Oil & ghee", "Drinks", "Packaging", "Cleaning", "Other"],
    units: ["kg", "g", "litre", "ml", "pieces", "dozen", "bags", "tins", "packets", "bottles", "crates"],
  },
  // The groups products are sold under.
  menu: {
    categories: ["Karahi & BBQ", "Biryani", "Rolls & Wraps", "Burgers", "Naan & Sides", "Chai & Drinks", "Desserts", "Other"],
  },
  accounting: {
    // What an expense can be for. "Wages" also asks who was paid.
    expenseCategories: ["Rent", "Wages", "Electricity", "Gas", "Water", "Internet & phone", "Repairs", "Supplies", "Transport", "Marketing", "Other"],
  },
  region: {
    // Controls how numbers and dates are written.
    locale: "en-PK",
    currency: { code: "PKR", symbol: "Rs." },
    timeZone: "Asia/Karachi",
    salesTaxName: "FBR / PRA Sales Tax",
    // Percent added on top of order prices. 0 means no tax line is shown. Set it to the rate you are told to charge.
    salesTaxRate: 0,
  },
  theme: {
    brand: "#17502d",
    brandActive: "#2f9c41",
    accent: "#ffc727",
  },
};
