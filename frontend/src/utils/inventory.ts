// Map free-form category names to representative icons.
import { Ionicons } from "@expo/vector-icons";

const CATEGORY_ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  beverage: "wine-outline",
  drink: "wine-outline",
  bar: "wine-outline",
  meat: "restaurant-outline",
  poultry: "restaurant-outline",
  fish: "fish-outline",
  seafood: "fish-outline",
  vegetable: "leaf-outline",
  produce: "leaf-outline",
  fruit: "nutrition-outline",
  grain: "layers-outline",
  rice: "layers-outline",
  bakery: "cafe-outline",
  bread: "cafe-outline",
  dairy: "water-outline",
  cheese: "water-outline",
  spice: "flame-outline",
  oil: "flask-outline",
  cleaning: "sparkles-outline",
  packaging: "cube-outline",
  frozen: "snow-outline",
  dessert: "ice-cream-outline",
  sauce: "beaker-outline",
};

export function iconForCategory(name?: string | null): keyof typeof Ionicons.glyphMap {
  if (!name) return "cube-outline";
  const key = name.toLowerCase();
  for (const k of Object.keys(CATEGORY_ICON_MAP)) {
    if (key.includes(k)) return CATEGORY_ICON_MAP[k];
  }
  return "cube-outline";
}

// Traffic-light stock status.
export type StockStatus = "healthy" | "low" | "critical" | "out";
export function stockStatus(current: number, reorder: number): StockStatus {
  if (current <= 0) return "out";
  if (reorder <= 0) return "healthy";
  if (current <= reorder * 0.5) return "critical";
  if (current <= reorder) return "low";
  return "healthy";
}

export const STATUS_TONE = {
  healthy:  { color: "#10B981", bg: "#D1FAE5", label: "Healthy" },
  low:      { color: "#F59E0B", bg: "#FEF3C7", label: "Running low" },
  critical: { color: "#EF4444", bg: "#FEE2E2", label: "Critical" },
  out:      { color: "#991B1B", bg: "#FEE2E2", label: "Out of Stock" },
} as const;
