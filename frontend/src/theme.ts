// Central design tokens for the Restaurant Inventory app.
// Palette derived from design_guidelines.json: Organic + Swiss high-contrast.

// RestaurantOS — premium SaaS palette (Stripe / Notion / Linear inspired).
export const colors = {
  background: "#F8FAFC",
  surface: "#FFFFFF",
  surfaceMuted: "#F1F5F9",
  secondary: "#F1F5F9",
  border: "#E2E8F0",
  divider: "#EDF1F6",

  text: "#0F172A",
  textMuted: "#64748B",
  textSubtle: "#94A3B8",
  textInverse: "#FFFFFF",

  primary: "#0F172A",   // Deep Navy
  primarySoft: "#1E293B",
  accent: "#10B981",    // Emerald
  accentSoft: "#D1FAE5",
  success: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",

  shadow: "rgba(15, 23, 42, 0.06)",
} as const;

export const brand = {
  name: "RestaurantOS",
  tagline: "The Operating System for Modern Restaurants.",
  short: "RO",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

// System fonts render as SF Pro (iOS) / Roboto (Android) / native default (web),
// which match the Inter aesthetic closely without adding weight.
export const typography = {
  h1: { fontSize: 36, fontWeight: "800" as const, letterSpacing: -1.2, color: colors.text },
  h2: { fontSize: 26, fontWeight: "800" as const, letterSpacing: -0.7, color: colors.text },
  h3: { fontSize: 20, fontWeight: "700" as const, letterSpacing: -0.4, color: colors.text },
  h4: { fontSize: 16, fontWeight: "700" as const, letterSpacing: -0.2, color: colors.text },
  body: { fontSize: 15, fontWeight: "500" as const, color: colors.text },
  small: { fontSize: 13, fontWeight: "500" as const, color: colors.textMuted },
  tiny: { fontSize: 11, fontWeight: "600" as const, color: colors.textMuted },
  overline: { fontSize: 10, fontWeight: "700" as const, letterSpacing: 1.4, color: colors.textMuted, textTransform: "uppercase" as const },
  mono: { fontFamily: "Menlo", fontSize: 13, color: colors.text },
};

export const shadow = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  floating: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 6,
  },
};

export const currencySymbol = (code?: string | null): string => {
  const c = (code || "USD").toUpperCase();
  return { NGN: "₦", USD: "$", EUR: "€", GBP: "£", KES: "KSh", GHS: "₵", ZAR: "R", INR: "₹" }[c] || `${c} `;
};

export const formatMoney = (amount: number | null | undefined, code?: string | null): string => {
  const n = typeof amount === "number" ? amount : 0;
  const sym = currencySymbol(code);
  return `${sym}${n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

export const UNIT_OPTIONS = [
  "pieces", "kg", "g", "l", "ml", "carton", "bag", "bottle", "pack",
] as const;
