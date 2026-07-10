import React, { useCallback, useMemo, useState } from "react";
import {
  RefreshControl, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radii, spacing, typography } from "@/src/theme";
import { Card, Chip, Empty, Loading, SectionHeader } from "@/src/components/ui";
import { FinancialPrivacyToggle, MoneyText } from "@/src/financial-privacy";

interface MoverRow { item_id: string; item_name: string; total_used: number; movement_count: number }
interface StockoutRow { item_id: string; name: string; unit: string; current_stock: number; avg_daily_use: number; days_until_stockout: number | null; reorder_level: number }
interface TrendRow { date: string; in: number; out: number }
interface BranchCmp { branch_id: string; name: string; code: string; total_value: number; item_count: number; low_stock_count: number }

type Window = 7 | 30 | 90;

export default function ReportsScreen() {
  const { restaurant, user } = useAuth();
  const [days, setDays] = useState<Window>(30);
  const [movers, setMovers] = useState<{ fastest_moving: MoverRow[]; slow_moving: MoverRow[] } | null>(null);
  const [stockout, setStockout] = useState<StockoutRow[]>([]);
  const [trend, setTrend] = useState<TrendRow[]>([]);
  const [branchCmp, setBranchCmp] = useState<BranchCmp[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (window: Window) => {
    try {
      const [m, s, t, b] = await Promise.all([
        api.get<{ fastest_moving: MoverRow[]; slow_moving: MoverRow[] }>(`/reports/movers?days=${window}`),
        api.get<StockoutRow[]>(`/reports/stockout-forecast?days_window=${window}`),
        api.get<TrendRow[]>(`/reports/trend?days=${window}`),
        user?.role === "owner" ? api.get<BranchCmp[]>("/reports/branch-comparison") : Promise.resolve([]),
      ]);
      setMovers(m); setStockout(s); setTrend(t); setBranchCmp(b);
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [user?.role]);

  useFocusEffect(useCallback(() => { load(days); }, [load, days]));

  const trendMax = useMemo(
    () => Math.max(1, ...trend.map((r) => Math.max(r.in, r.out))),
    [trend],
  );
  const branchTotalValue = useMemo(
    () => branchCmp.reduce((sum, b) => sum + b.total_value, 0),
    [branchCmp],
  );
  const totalBranchLowStock = useMemo(
    () => branchCmp.reduce((sum, b) => sum + b.low_stock_count, 0),
    [branchCmp],
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={typography.overline}>Reports</Text>
          <Text style={typography.h2}>Business pulse</Text>
        </View>
        <FinancialPrivacyToggle compact />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(days); }} />}
      >
        <View style={styles.windowRow}>
          <Chip label="7 days" active={days === 7} onPress={() => setDays(7)} testID="window-7" />
          <Chip label="30 days" active={days === 30} onPress={() => setDays(30)} testID="window-30" />
          <Chip label="90 days" active={days === 90} onPress={() => setDays(90)} testID="window-90" />
        </View>

        {loading ? (
          <Loading />
        ) : (
          <>
            {user?.role === "owner" && branchCmp.length > 0 && (
              <Card style={styles.insightCard}>
                <Text style={[typography.overline, { color: colors.accent }]}>Financial overview</Text>
                <View style={styles.insightGrid}>
                  <InsightMetric label="Branch value" value={<MoneyText amount={branchTotalValue} currency={restaurant?.currency} style={styles.insightValue} />} />
                  <InsightMetric label="Locations" value={<Text style={styles.insightValue}>{branchCmp.length}</Text>} />
                  <InsightMetric label="Low stock" value={<Text style={[styles.insightValue, totalBranchLowStock > 0 && { color: colors.danger }]}>{totalBranchLowStock}</Text>} />
                </View>
              </Card>
            )}

            {/* Trend chart */}
            <Card style={{ marginTop: 16 }}>
              <Text style={[typography.overline, { color: colors.accent }]}>Stock movement</Text>
              <Text style={[typography.h3, { marginTop: 2, marginBottom: 12 }]}>In vs Out — last {days} days</Text>
              {trend.length === 0 ? (
                <Empty
                  icon="analytics-outline"
                  title="No stock movements yet"
                  description="Record your first inventory movement to unlock live trends and business insights."
                />
              ) : (
                <View>
                  <View style={styles.trendChart}>
                    {trend.slice(-14).map((r) => (
                      <View key={r.date} style={styles.trendCol}>
                        <View style={{ height: 120, justifyContent: "flex-end", gap: 2 }}>
                          <View style={[styles.bar, { backgroundColor: colors.success, height: (r.in / trendMax) * 110 || 2 }]} />
                          <View style={[styles.bar, { backgroundColor: colors.danger, height: (r.out / trendMax) * 110 || 2 }]} />
                        </View>
                        <Text style={styles.trendLabel} numberOfLines={1}>{r.date.slice(5)}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={styles.legendRow}>
                    <View style={styles.legendItem}><View style={[styles.legendSwatch, { backgroundColor: colors.success }]} /><Text style={typography.small}>In</Text></View>
                    <View style={styles.legendItem}><View style={[styles.legendSwatch, { backgroundColor: colors.danger }]} /><Text style={typography.small}>Out</Text></View>
                  </View>
                </View>
              )}
            </Card>

            {/* Fastest movers */}
            <View style={{ marginTop: 24 }}>
              <SectionHeader title="Fastest moving" overline="Top consumers" />
              <Card padding={0}>
                {movers && movers.fastest_moving.length > 0 ? movers.fastest_moving.map((r, i) => (
                  <View key={r.item_id} style={[styles.row, i > 0 && styles.rowBorder]}>
                    <View style={styles.rankBadge}><Text style={styles.rankTxt}>{i + 1}</Text></View>
                    <Text style={[typography.body, { flex: 1 }]} numberOfLines={1}>{r.item_name}</Text>
                    <Text style={[typography.h4, { fontSize: 15 }]}>{r.total_used.toFixed(1)}</Text>
                  </View>
                )) : (
                  <View style={{ padding: 24 }}>
                    <Empty
                      icon="trending-up-outline"
                      title="No consumption data yet"
                      description={`Nothing used in the last ${days} days. Record a "used" movement to see your fastest movers.`}
                    />
                  </View>
                )}
              </Card>
            </View>

            {/* Days until stockout */}
            <View style={{ marginTop: 24 }}>
              <SectionHeader title="Days until stockout" overline="Reorder radar" />
              <Card padding={0}>
                {stockout.length > 0 ? stockout.slice(0, 8).map((r, i) => {
                  const urgent = r.days_until_stockout !== null && r.days_until_stockout < 7;
                  return (
                    <View key={r.item_id} style={[styles.row, i > 0 && styles.rowBorder]}>
                      <View style={{ flex: 1 }}>
                        <Text style={typography.body} numberOfLines={1}>{r.name}</Text>
                        <Text style={typography.tiny}>{r.current_stock} {r.unit} on hand • uses {r.avg_daily_use}/day</Text>
                      </View>
                      {r.days_until_stockout === null ? (
                        <View style={[styles.pill, { backgroundColor: colors.secondary }]}><Text style={styles.pillTxt}>No usage</Text></View>
                      ) : (
                        <View style={[styles.pill, urgent ? { backgroundColor: "#FDECEE" } : { backgroundColor: "#E8F1EC" }]}>
                          <Text style={[styles.pillTxt, { color: urgent ? colors.danger : "#4E8B72" }]}>
                            {r.days_until_stockout}d left
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                }) : (
                  <View style={{ padding: 24 }}>
                    <Empty
                      icon="hourglass-outline"
                      title="Nothing to forecast yet"
                      description="Add items and record usage to see days-until-stockout predictions."
                    />
                  </View>
                )}
              </Card>
            </View>

            {/* Branch comparison (owner only) */}
            {user?.role === "owner" && branchCmp.length > 0 && (
              <View style={{ marginTop: 24 }}>
                <SectionHeader title="Branch comparison" overline="Owner view" />
                <Card padding={0}>
                  {branchCmp.map((b, i) => (
                    <View key={b.branch_id} style={[styles.row, i > 0 && styles.rowBorder]}>
                      <View style={{ flex: 1 }}>
                        <Text style={typography.h4}>{b.name}</Text>
                        <Text style={typography.tiny}>{b.item_count} items • {b.low_stock_count} low</Text>
                      </View>
                      <MoneyText amount={b.total_value} currency={restaurant?.currency} style={[typography.h4, { fontSize: 15 }]} />
                    </View>
                  ))}
                </Card>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const InsightMetric: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <View style={styles.insightMetric}>
    <Text style={typography.tiny}>{label}</Text>
    {value}
  </View>
);

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg, paddingTop: 8, paddingBottom: 4, flexDirection: "row", alignItems: "center", gap: 12 },
  windowRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  insightCard: { marginTop: 16 },
  insightGrid: { flexDirection: "row", gap: 10, marginTop: 12 },
  insightMetric: { flex: 1, backgroundColor: colors.surfaceMuted, borderRadius: radii.md, padding: 12 },
  insightValue: { fontSize: 18, fontWeight: "800", color: colors.text, marginTop: 4 },
  trendChart: {
    flexDirection: "row", alignItems: "flex-end", gap: 6, minHeight: 140,
  },
  trendCol: { flex: 1, alignItems: "center" },
  bar: { width: "70%", borderRadius: 4, minHeight: 2 },
  trendLabel: { fontSize: 9, color: colors.textMuted, marginTop: 6, fontWeight: "600" },
  legendRow: { flexDirection: "row", gap: 16, marginTop: 12, justifyContent: "center" },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendSwatch: { width: 10, height: 10, borderRadius: 3 },

  row: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  rankBadge: {
    width: 28, height: 28, borderRadius: 8,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  rankTxt: { fontWeight: "800", color: colors.primary, fontSize: 13 },
  pill: {
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: radii.pill,
  },
  pillTxt: { fontSize: 11, fontWeight: "800", letterSpacing: 0.2 },
});
