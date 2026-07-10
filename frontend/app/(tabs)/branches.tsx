import { useCallback, useState } from "react";
import {
  FlatList, Image, RefreshControl, StyleSheet, Text,
  TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, Branch } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radii, shadow, spacing, typography } from "@/src/theme";
import { Empty } from "@/src/components/ui";
import { Skeleton } from "@/src/components/skeleton";
import { timeAgo } from "@/src/utils/format";
import { FinancialPrivacyToggle, MoneyText } from "@/src/financial-privacy";
import { BranchStatusBadge } from "@/src/branch-schedule";

export default function BranchesScreen() {
  const { user, restaurant } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setBranches(await api.get<Branch[]>("/branches"));
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={typography.overline}>Branches</Text>
          <Text style={typography.h2}>Your locations</Text>
          <Text style={[typography.small, { marginTop: 2 }]}>{branches.length} branch{branches.length === 1 ? "" : "es"} in {restaurant?.name || "your workspace"}</Text>
        </View>
        <FinancialPrivacyToggle compact style={{ marginRight: 8 }} />
        {user?.role === "owner" && (
          <TouchableOpacity style={styles.addBtn} onPress={() => router.push("/branch/new")} testID="add-branch-button" activeOpacity={0.85}>
            <Ionicons name="add" size={22} color="#fff" />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={{ padding: spacing.lg, gap: 12 }}>
          {[0, 1].map((k) => (
            <View key={k} style={styles.branchCard}>
              <Skeleton height={130} radius={0} />
              <View style={{ padding: 14 }}>
                <Skeleton width="60%" height={16} />
                <View style={{ height: 8 }} />
                <Skeleton width="40%" height={12} />
                <View style={{ height: 16 }} />
                <Skeleton width="100%" height={40} radius={8} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={branches}
          keyExtractor={(b) => b.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}
          ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} colors={[colors.accent]} />}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Empty
                icon="business-outline"
                title="No branches yet"
                description={user?.role === "owner"
                  ? "Add your first branch to organise inventory by location, assign managers, and compare performance."
                  : "You haven't been assigned to a branch. Ask your owner to add you."}
                action={
                  user?.role === "owner" && (
                    <TouchableOpacity onPress={() => router.push("/branch/new")} style={styles.primaryBtn} testID="empty-add-branch" activeOpacity={0.85}>
                      <Ionicons name="add" size={18} color="#fff" />
                      <Text style={styles.primaryBtnTxt}>Add first branch</Text>
                    </TouchableOpacity>
                  )
                }
              />
            </View>
          }
          renderItem={({ item }) => {
            const low = item.low_stock_count || 0;
            const health: "healthy" | "watch" | "critical" =
              low === 0 ? "healthy" : low < 3 ? "watch" : "critical";
            const itemCount = item.item_count ?? 0;
            const lowPct = itemCount > 0 ? Math.min(1, low / itemCount) : 0;
            const healthMeta = {
              healthy: { color: colors.success, bg: "#D1FAE5", label: "Healthy" },
              watch:   { color: colors.warning, bg: "#FEF3C7", label: "Watch" },
              critical: { color: colors.danger, bg: "#FEE2E2", label: "Critical" },
            }[health];
            return (
              <TouchableOpacity
                style={styles.branchCard}
                onPress={() => router.push(`/branch/${item.id}`)}
                testID={`branch-card-${item.id}`}
                activeOpacity={0.92}
              >
                <View style={styles.cover}>
                  {item.cover_image_url ? (
                    <Image source={{ uri: item.cover_image_url }} style={StyleSheet.absoluteFillObject} />
                  ) : (
                    <View style={styles.coverFallback}>
                      <Ionicons name="storefront" size={30} color={colors.primary} />
                    </View>
                  )}
                  <View style={styles.coverOverlay} />
                  <View style={styles.codePill}>
                    <Text style={styles.codePillTxt}>{item.code}</Text>
                  </View>
                  <View style={[styles.healthPill, { backgroundColor: healthMeta.bg }]}>
                    <View style={[styles.healthDot, { backgroundColor: healthMeta.color }]} />
                    <Text style={[styles.healthPillTxt, { color: healthMeta.color }]}>{healthMeta.label}</Text>
                  </View>
                </View>
                <View style={{ padding: 16 }}>
                  <Text style={typography.h3} numberOfLines={1}>{item.name}</Text>
                  {item.address ? (
                    <Text style={[typography.small, { marginTop: 4 }]} numberOfLines={1}>
                      <Ionicons name="location-outline" size={12} /> {item.address}
                    </Text>
                  ) : null}
                  <View style={{ marginTop: 10 }}>
                    <BranchStatusBadge status={item.operating_status} />
                  </View>

                  {/* Meta grid */}
                  <View style={styles.metaGrid}>
                    <MetaCell icon="person-circle-outline" label="Manager" value={item.manager_name || "Unassigned"} />
                    <MetaCell icon="people-outline" label="Staff" value={String(item.staff_count ?? 0)} />
                  </View>
                  <View style={styles.metaGrid}>
                    <MetaCell icon="cube-outline" label="Items" value={String(item.item_count ?? 0)} />
                    <MetaCell
                      icon="alert-circle-outline"
                      label="Low stock"
                      value={String(item.low_stock_count ?? 0)}
                      valueColor={low > 0 ? colors.danger : undefined}
                    />
                  </View>
                  <View style={styles.healthTrack}>
                    <View
                      style={[
                        styles.healthFill,
                        {
                          width: `${Math.max(0.08, 1 - lowPct) * 100}%`,
                          backgroundColor: healthMeta.color,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[typography.tiny, { marginTop: 6 }]}>
                    Today: {item.last_activity_at ? "activity recorded" : "quiet shift"} • {low} item{low === 1 ? "" : "s"} need attention
                  </Text>

                  <View style={styles.footerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={typography.tiny}>Inventory value</Text>
                      <MoneyText amount={item.total_value || 0} currency={restaurant?.currency} style={styles.footerVal} />
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={typography.tiny}>Last activity</Text>
                      <Text style={[typography.small, { fontWeight: "700", color: colors.text }]}>
                        {timeAgo(item.last_activity_at)}
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const MetaCell: React.FC<{
  icon: keyof typeof Ionicons.glyphMap;
  label: string; value: string; valueColor?: string;
}> = ({ icon, label, value, valueColor }) => (
  <View style={styles.metaCell}>
    <Ionicons name={icon} size={14} color={colors.textMuted} />
    <View style={{ flex: 1 }}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={[styles.metaValue, valueColor && { color: valueColor }]} numberOfLines={1}>{value}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: 8, paddingBottom: 14,
    flexDirection: "row", alignItems: "center",
  },
  addBtn: {
    height: 42, minWidth: 42, borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
    ...shadow.card,
  },
  primaryBtn: {
    height: 44, paddingHorizontal: 18,
    backgroundColor: colors.primary,
    borderRadius: 12, flexDirection: "row",
    alignItems: "center", justifyContent: "center",
    ...shadow.card,
  },
  primaryBtnTxt: { color: "#fff", fontWeight: "800", marginLeft: 6, fontSize: 14 },
  branchCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1, borderColor: colors.border,
    overflow: "hidden", ...shadow.card,
  },
  cover: {
    height: 140, position: "relative",
    backgroundColor: colors.secondary,
  },
  coverFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  coverOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(15,23,42,0.15)" },
  codePill: {
    position: "absolute", top: 12, left: 12,
    backgroundColor: "rgba(15,23,42,0.75)",
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: radii.pill,
  },
  codePillTxt: { color: "#fff", fontWeight: "800", fontSize: 11, letterSpacing: 0.5 },
  healthPill: {
    position: "absolute", top: 12, right: 12,
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: radii.pill,
  },
  healthDot: { width: 6, height: 6, borderRadius: 3 },
  healthPillTxt: { fontWeight: "800", fontSize: 10, letterSpacing: 0.5, textTransform: "uppercase" },

  metaGrid: {
    flexDirection: "row", gap: 12, marginTop: 14,
  },
  metaCell: {
    flex: 1, flexDirection: "row", gap: 8, alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    padding: 10, borderRadius: radii.md,
  },
  metaLabel: { fontSize: 10, fontWeight: "700", color: colors.textMuted, letterSpacing: 0.4, textTransform: "uppercase" },
  metaValue: { fontSize: 13, fontWeight: "800", color: colors.text, marginTop: 2 },
  healthTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: colors.surfaceMuted,
    overflow: "hidden",
    marginTop: 14,
  },
  healthFill: {
    height: "100%",
    borderRadius: 999,
  },

  footerRow: {
    flexDirection: "row", alignItems: "center",
    marginTop: 16, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: colors.divider,
  },
  footerVal: { fontSize: 18, fontWeight: "800", color: colors.text, marginTop: 2, letterSpacing: -0.4 },

  emptyWrap: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1, borderColor: colors.border,
  },
});
