import { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api } from "@/src/api";
import { Empty } from "@/src/components/ui";
import { Skeleton } from "@/src/components/skeleton";
import { StackHeader } from "@/src/components/header";
import { colors, radii, shadow, spacing, typography } from "@/src/theme";
import { timeOnly } from "@/src/utils/format";

interface Notif {
  id: string; type: string; title: string; message: string;
  branch_id: string; created_at: string;
}

const TYPE_META: Record<string, { icon: keyof typeof Ionicons.glyphMap; bg: string; fg: string; label: string }> = {
  approval:  { icon: "checkmark-done-circle", bg: "#EDE9FE", fg: "#5B21B6", label: "Approval" },
  low_stock: { icon: "alert-circle", bg: "#FEE2E2", fg: "#B91C1C", label: "Low stock" },
  transfer:  { icon: "swap-horizontal", bg: "#DBEAFE", fg: "#1D4ED8", label: "Transfer" },
  ai:        { icon: "sparkles", bg: "#DCFCE7", fg: "#166534", label: "AI" },
  task:      { icon: "checkbox", bg: "#FEF3C7", fg: "#B45309", label: "Task" },
  info:      { icon: "information-circle", bg: "#DBEAFE", fg: "#1D4ED8", label: "Info" },
  success:   { icon: "checkmark-circle", bg: "#D1FAE5", fg: "#166534", label: "Success" },
};

function bucketOf(iso: string): "Today" | "Yesterday" | "Earlier" {
  const d = new Date(iso); const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startYesterday = new Date(startToday.getTime() - 24 * 3600_000);
  if (d >= startToday) return "Today";
  if (d >= startYesterday) return "Yesterday";
  return "Earlier";
}

export default function NotificationsScreen() {
  const [items, setItems] = useState<Notif[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try { setItems(await api.get<Notif[]>("/notifications")); }
    finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const grouped = useMemo(() => {
    const g: Record<string, Notif[]> = { Today: [], Yesterday: [], Earlier: [] };
    items.forEach((n) => g[bucketOf(n.created_at)].push(n));
    return g;
  }, [items]);
  const counts = useMemo(() => ({
    approvals: items.filter((n) => n.type === "approval").length,
    lowStock: items.filter((n) => n.type === "low_stock").length,
    transfers: items.filter((n) => n.type === "transfer").length,
    ai: items.filter((n) => n.type === "ai").length,
  }), [items]);

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Notification center" subtitle="Approvals & alerts" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
        <View style={styles.summaryGrid}>
          <SummaryTile icon="checkmark-done-circle-outline" label="Approvals" value={counts.approvals} />
          <SummaryTile icon="alert-circle-outline" label="Low stock" value={counts.lowStock} danger={counts.lowStock > 0} />
          <SummaryTile icon="swap-horizontal" label="Transfers" value={counts.transfers} />
          <SummaryTile icon="sparkles-outline" label="AI" value={counts.ai} />
        </View>

        {loading ? (
          <View style={{ gap: 10 }}>
            {[0, 1, 2].map((k) => (
              <View key={k} style={styles.row}>
                <Skeleton width={40} height={40} radius={12} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Skeleton width="60%" height={14} />
                  <View style={{ height: 6 }} />
                  <Skeleton width="80%" height={12} />
                </View>
              </View>
            ))}
          </View>
        ) : items.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Empty
              icon="notifications-off-outline"
              title="You're all caught up"
              description="Low-stock alerts and business notifications will land here as they happen."
              action={
                <TouchableOpacity onPress={() => router.push("/(tabs)/inventory")} style={styles.primaryBtn} activeOpacity={0.85}>
                  <Ionicons name="cube-outline" size={18} color="#fff" />
                  <Text style={styles.primaryBtnTxt}>Review inventory</Text>
                </TouchableOpacity>
              }
            />
          </View>
        ) : (
          <>
            {(["Today", "Yesterday", "Earlier"] as const).map((bucket) => {
              const list = grouped[bucket];
              if (list.length === 0) return null;
              return (
                <View key={bucket} style={{ marginBottom: spacing.lg }}>
                  <Text style={[typography.overline, { marginBottom: 8 }]}>{bucket}</Text>
                  <View style={{ gap: 10 }}>
                    {list.map((n) => {
                      const meta = TYPE_META[n.type] || TYPE_META.info;
                      return (
                        <TouchableOpacity
                          key={n.id}
                          onPress={() => router.push(`/item/${n.id}`)}
                          style={styles.row}
                          testID={`notif-${n.id}`}
                          activeOpacity={0.85}
                        >
                          <View style={[styles.icon, { backgroundColor: meta.bg }]}>
                            <Ionicons name={meta.icon} size={18} color={meta.fg} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                              <Text style={[typography.h4, { flex: 1 }]} numberOfLines={1}>{n.title}</Text>
                              <View style={[styles.typePill, { backgroundColor: meta.bg }]}>
                                <Text style={[styles.typePillTxt, { color: meta.fg }]}>{meta.label}</Text>
                              </View>
                              <Text style={typography.tiny}>{timeOnly(n.created_at)}</Text>
                            </View>
                            <Text style={[typography.small, { marginTop: 2 }]} numberOfLines={2}>{n.message}</Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const SummaryTile: React.FC<{
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  danger?: boolean;
}> = ({ icon, label, value, danger }) => (
  <View style={styles.summaryTile}>
    <Ionicons name={icon} size={16} color={danger ? colors.danger : colors.primary} />
    <Text style={styles.summaryValue}>{value}</Text>
    <Text style={styles.summaryLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  summaryGrid: { flexDirection: "row", gap: 8, marginBottom: spacing.lg },
  summaryTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    alignItems: "center",
  },
  summaryValue: { fontSize: 16, fontWeight: "800", color: colors.text, marginTop: 4 },
  summaryLabel: { fontSize: 9, fontWeight: "800", color: colors.textMuted, marginTop: 2, textTransform: "uppercase" },
  row: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.surface, padding: 14,
    borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border,
  },
  icon: {
    width: 40, height: 40, borderRadius: 12,
    alignItems: "center", justifyContent: "center",
  },
  typePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  typePillTxt: { fontSize: 9, fontWeight: "800", textTransform: "uppercase" },
  emptyWrap: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1, borderColor: colors.border,
  },
  primaryBtn: {
    height: 44, paddingHorizontal: 18,
    backgroundColor: colors.primary,
    borderRadius: 12, flexDirection: "row",
    alignItems: "center", justifyContent: "center",
    ...shadow.card,
  },
  primaryBtnTxt: { color: "#fff", fontWeight: "800", marginLeft: 6, fontSize: 14 },
});
