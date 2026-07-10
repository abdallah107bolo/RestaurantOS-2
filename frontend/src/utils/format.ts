// Small formatting utilities.

export function titleCase(input?: string | null): string {
  if (!input) return "";
  return input
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (word.length === 0) return "";
      return word[0].toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function firstName(fullName?: string | null): string {
  if (!fullName) return "there";
  const first = fullName.trim().split(/\s+/)[0] || "";
  return titleCase(first);
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

export function friendlyDate(d: Date = new Date()): string {
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return "no activity yet";
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function timeOnly(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

// Categorise a single AI insight bullet into a typed card.
export type InsightCategory = "inventory" | "risk" | "cost" | "growth";

export interface CategorisedInsight {
  category: InsightCategory;
  text: string;
}

export function categoriseInsight(line: string): InsightCategory {
  const l = line.toLowerCase();
  if (/(waste|wast|damag|risk|spoil|expir|unusual|anomal|alert|critical)/.test(l)) return "risk";
  if (/(cost|save|expense|margin|profit|cheaper|reduce)/.test(l)) return "cost";
  if (/(increase|grew|growth|up |trend|forecast|demand|momentum|surge|spike)/.test(l)) return "growth";
  return "inventory";
}

export function parseInsights(text: string): CategorisedInsight[] {
  return text
    .split(/\n+/)
    .map((l) => l.replace(/^[•\-*\d.\s]+/, "").trim())
    .filter((l) => l.length > 4)
    .slice(0, 6)
    .map((line) => ({ category: categoriseInsight(line), text: line }));
}
