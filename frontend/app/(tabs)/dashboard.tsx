import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert, Animated, Image, RefreshControl, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, DashboardSummary, StaffSubmission } from "@/src/api";
import { useAuth } from "@/src/auth";
import { brand, colors, radii, shadow, spacing, typography } from "@/src/theme";
import { Card, Empty, SectionHeader } from "@/src/components/ui";
import { Logo } from "@/src/components/logo";
import { Skeleton, SkeletonCard } from "@/src/components/skeleton";
import { CategorisedInsight, InsightCategory, firstName, friendlyDate, parseInsights, timeAgo } from "@/src/utils/format";
import { FinancialPrivacyToggle, MoneyText } from "@/src/financial-privacy";

const CATEGORY_META: Record<InsightCategory, {
  label: string; icon: keyof typeof Ionicons.glyphMap; bg: string; fg: string; ring: string;
}> = {
  inventory: { label: "Inventory recommendation", icon: "cube-outline",     bg: "#E0F2FE", fg: "#0369A1", ring: "#7DD3FC" },
  risk:      { label: "Risk alert",                icon: "warning-outline",  bg: "#FEE2E2", fg: "#B91C1C", ring: "#FCA5A5" },
  cost:      { label: "Cost saving",               icon: "trending-down",    bg: "#DCFCE7", fg: "#166534", ring: "#86EFAC" },
  growth:    { label: "Business insight",          icon: "trending-up",      bg: "#EDE9FE", fg: "#5B21B6", ring: "#C4B5FD" },
};

export default function DashboardScreen() {
  const { user, restaurant, signOut } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [pendingSubmissions, setPendingSubmissions] = useState<StaffSubmission[]>([]);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [aiInsights, setAiInsights] = useState<CategorisedInsight[] | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollView>(null);
  const [approvalQueueY, setApprovalQueueY] = useState(0);

  const load = useCallback(async () => {
    try {
      const canReviewSubmissions = user?.role === "owner" || user?.role === "manager";
      const [s, pending] = await Promise.all([
        api.get<DashboardSummary>("/dashboard/summary"),
        canReviewSubmissions
          ? api.get<StaffSubmission[]>("/staff-submissions?status=pending")
          : Promise.resolve([]),
      ]);
      setSummary(s);
      setPendingSubmissions(pending);
      Animated.timing(fade, { toValue: 1, duration: 320, useNativeDriver: true }).start();
    } catch (e) {
      console.warn("dashboard load", e);
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [fade, user?.role]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { load(); }, [load]);

  const reviewSubmission = useCallback(async (submission: StaffSubmission, action: "approve" | "reject") => {
    const reviewKey = `${submission.id}:${action}`;
    setReviewing(reviewKey);
    try {
      const note = reviewNotes[submission.id]?.trim() || null;
      await api.patch<StaffSubmission>(`/staff-submissions/${submission.id}/review`, { action, note });
      setPendingSubmissions((list) => list.filter((item) => item.id !== submission.id));
      setReviewNotes((notes) => {
        const next = { ...notes };
        delete next[submission.id];
        return next;
      });
      await load();
    } catch (e) {
      console.warn("submission review", e);
      Alert.alert("Review failed", e instanceof Error ? e.message : "Unable to review this submission.");
    } finally {
      setReviewing(null);
    }
  }, [load, reviewNotes]);

  const generateInsights = async () => {
    setAiLoading(true);
    try {
      const r = await api.post<{ text: string }>("/ai/insights", {});
      setAiInsights(parseInsights(r.text));
    } catch {
      setAiInsights([{ category: "risk", text: "AI is momentarily unavailable. Try again in a moment." }]);
    } finally {
      setAiLoading(false);
    }
  };

  const currency = restaurant?.currency;
  const isOwner = user?.role === "owner";
  const isManager = user?.role === "manager";
  const isStaff = user?.role === "staff";
  const weekly = summary?.weekly_change_pct ?? null;
  const weeklyTone: "up" | "down" | "flat" = weekly === null ? "flat" : weekly > 0 ? "up" : weekly < 0 ? "down" : "flat";
  const trendMax = useMemo(
    () => Math.max(1, ...(summary?.trend_7d.map((r) => Math.max(r.in, r.out)) || [])),
    [summary],
  );
  const ownerName = firstName(user?.full_name);
  const dayGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  }, []);
  const todayActions = useMemo(() => {
    if (!summary) return [];
    const actions: TodayAction[] = [];
    if (pendingSubmissions.length > 0) {
      actions.push({
        key: "approvals",
        title: `Approve ${pendingSubmissions.length} staff ${pendingSubmissions.length === 1 ? "request" : "requests"}`,
        button: "Review",
        onPress: () => scrollRef.current?.scrollTo({ y: Math.max(approvalQueueY - 16, 0), animated: true }),
      });
    }
    const lowStockItem = summary.low_stock_items[0];
    if (lowStockItem) {
      actions.push({
        key: "low-stock",
        title: `${lowStockItem.name} is running low`,
        button: "View Item",
        onPress: () => router.push(`/item/${lowStockItem.id}`),
      });
    }
    if (summary.today_movements_count === 0 && summary.recent_activity.length === 0) {
      actions.push({
        key: "branch-reminder",
        title: "No stock activity recorded today",
        button: "Open",
        onPress: () => router.push("/(tabs)/inventory"),
      });
    }
    return actions.slice(0, 3);
  }, [approvalQueueY, pendingSubmissions.length, summary]);
  const todayMessage = todayActions.length === 0
    ? "Everything is running smoothly today."
    : `${todayActions.length} operational ${todayActions.length === 1 ? "task needs" : "tasks need"} your attention today.`;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: 48 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={colors.primary}
            colors={[colors.accent]}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Logo size={36} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.brandLine}>{brand.name}</Text>
            <Text style={typography.small} numberOfLines={1}>{restaurant?.name || "Workspace"}</Text>
          </View>
          <TouchableOpacity onPress={() => router.push("/notifications")} style={styles.iconBtn} testID="open-notifications">
            <Ionicons name="notifications-outline" size={18} color={colors.text} />
            {summary && summary.low_stock_count > 0 ? (
              <View style={styles.notifDot}>
                <Text style={styles.notifDotTxt}>{summary.low_stock_count}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
          <TouchableOpacity onPress={signOut} style={styles.iconBtn} testID="logout-button">
            <Ionicons name="log-out-outline" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* Greeting */}
        <View style={styles.greeting}>
          <Text style={[typography.overline, { color: colors.accent }]}>Executive dashboard</Text>
          <Text style={[typography.h1, { marginTop: 4 }]}>
            Welcome back, {firstName(user?.full_name)}.
          </Text>
          <Text style={[typography.small, { marginTop: 6 }]}>
            {friendlyDate()} · Here&apos;s the pulse of your operation.
          </Text>
        </View>

        {loading ? (
          <DashboardSkeleton />
        ) : summary ? (
          <Animated.View style={{ opacity: fade }}>
            <TodayHero
              greeting={`${dayGreeting}, ${ownerName}.`}
              message={todayMessage}
              actions={todayActions}
            />

            {isOwner && (
              <BusinessSnapshot
                inventoryValue={summary.total_inventory_value}
                wasteCost={summary.wastage_summary.total_cost}
                weekly={weekly}
                weeklyTone={weeklyTone}
                currency={currency}
              />
            )}

            {/* Quick actions */}
            <View style={styles.quickRow}>
              {!isStaff && (
                <>
                  <QuickAction icon="add" label="Add item" onPress={() => router.push("/item/new")} testID="quick-add-item" />
                  <QuickAction icon="swap-horizontal" label="Movement" onPress={() => router.push("/movement/new")} testID="quick-add-movement" tone="accent" />
                </>
              )}
              {isOwner && (
                <>
                  <QuickAction icon="business" label="Branch" onPress={() => router.push("/branch/new")} testID="quick-add-branch" />
                  <QuickAction icon="people" label="Team" onPress={() => router.push("/team")} testID="quick-open-team" />
                </>
              )}
            </View>

            <RoleCommandCenter
              role={user?.role}
              lowStock={summary.low_stock_count}
              branchCount={summary.branch_summary.length}
              movementCount={summary.today_movements_count}
            />

            {(isOwner || isManager) && (
              <View onLayout={(event) => setApprovalQueueY(event.nativeEvent.layout.y)}>
                <PendingStaffSubmissions
                  submissions={pendingSubmissions}
                  notes={reviewNotes}
                  reviewing={reviewing}
                  onNoteChange={(id, note) => setReviewNotes((current) => ({ ...current, [id]: note }))}
                  onReview={reviewSubmission}
                />
              </View>
            )}

            {/* RestaurantOS AI */}
            {isOwner && (
            <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl }}>
              <View style={styles.aiCard}>
                <View style={styles.aiHeader}>
                  <View style={styles.aiIcon}>
                    <Ionicons name="sparkles" size={14} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.aiTitle}>RestaurantOS AI</Text>
                    <Text style={styles.aiSub}>Powered by Claude · Real-time analysis</Text>
                  </View>
                  <TouchableOpacity onPress={generateInsights} disabled={aiLoading} testID="generate-insights" style={styles.aiCta}>
                    <Text style={styles.aiCtaTxt}>{aiInsights ? "Refresh" : "Generate"}</Text>
                    <Ionicons name="arrow-forward" size={11} color="#fff" />
                  </TouchableOpacity>
                </View>

                {aiLoading ? (
                  <View style={{ marginTop: 14, gap: 8 }}>
                    <Skeleton height={54} radius={12} />
                    <Skeleton height={54} radius={12} />
                    <Skeleton height={54} radius={12} />
                  </View>
                ) : aiInsights ? (
                  <View style={styles.insightList} testID="ai-insights-text">
                    {aiInsights.map((ins, idx) => {
                      const meta = CATEGORY_META[ins.category];
                      return (
                        <TouchableOpacity
                          key={idx}
                          activeOpacity={0.85}
                          style={[styles.insightCard, { backgroundColor: meta.bg, borderColor: meta.ring }]}
                          testID={`insight-${ins.category}-${idx}`}
                        >
                          <View style={[styles.insightIcon, { backgroundColor: "#fff" }]}>
                            <Ionicons name={meta.icon} size={14} color={meta.fg} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.insightLabel, { color: meta.fg }]}>{meta.label}</Text>
                            <Text style={styles.insightText}>{ins.text}</Text>
                          </View>
                          <Ionicons name="chevron-forward" size={14} color={meta.fg} />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.aiPreview}>
                    <PreviewInsight category="inventory" text="Chicken stock will run out in 2 days." />
                    <PreviewInsight category="growth" text="Rice consumption increased by 18% this week." />
                    <PreviewInsight category="risk" text="Branch Kano has unusually high wastage." />
                    <PreviewInsight category="cost" text="Consider reordering cooking oil tomorrow." />
                    <Text style={[typography.tiny, { marginTop: 10 }]}>Tap Generate for a live analysis of your data.</Text>
                  </View>
                )}
              </View>
            </View>
            )}

            {/* 7-day trend chart */}
            <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl }}>
              <SectionHeader title="Inventory trends" overline="Last 7 days" />
              <Card>
                {summary.trend_7d.length === 0 ? (
                  <View style={{ paddingVertical: 8 }}>
                    <Empty
                      icon="analytics-outline"
                      title="No trend data yet"
                      description="Record a stock movement to unlock inventory trends and business insights."
                    />
                  </View>
                ) : (
                  <View>
                    <View style={styles.trendLegend}>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendSwatch, { backgroundColor: colors.accent }]} />
                        <Text style={typography.small}>Stock in</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendSwatch, { backgroundColor: colors.text }]} />
                        <Text style={typography.small}>Stock out</Text>
                      </View>
                    </View>
                    <View style={styles.trendChart}>
                      {summary.trend_7d.slice(-7).map((r) => (
                        <View key={r.date} style={styles.trendCol}>
                          <View style={{ height: 120, justifyContent: "flex-end", gap: 3 }}>
                            <View style={[styles.bar, { backgroundColor: colors.accent, height: Math.max(2, (r.in / trendMax) * 110) }]} />
                            <View style={[styles.bar, { backgroundColor: colors.text, height: Math.max(2, (r.out / trendMax) * 110) }]} />
                          </View>
                          <Text style={styles.trendLabel}>{r.date.slice(-5)}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </Card>
            </View>

            {/* Low stock alerts */}
            <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl }}>
              <SectionHeader
                title="Low stock alerts"
                overline={`${summary.low_stock_count} items`}
                action={
                  summary.low_stock_count > 0 ? (
                    <TouchableOpacity onPress={() => router.push("/(tabs)/inventory?filter=low")} testID="view-all-low-stock">
                      <Text style={styles.linkTxt}>View all</Text>
                    </TouchableOpacity>
                  ) : undefined
                }
              />
              {summary.low_stock_items.length === 0 ? (
                <View style={styles.goodCard}>
                  <View style={styles.goodIcon}><Ionicons name="checkmark" size={14} color="#fff" /></View>
                  <Text style={[typography.body, { marginLeft: 12, flex: 1 }]}>
                    All stocked up. Great work.
                  </Text>
                </View>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 16 }}>
                  {summary.low_stock_items.map((i) => (
                    <TouchableOpacity
                      key={i.id}
                      style={styles.alertCard}
                      onPress={() => router.push(`/item/${i.id}`)}
                      testID={`low-stock-${i.id}`}
                      activeOpacity={0.85}
                    >
                      <View style={styles.alertIcon}>
                        <Ionicons name="alert-circle" size={16} color={colors.danger} />
                      </View>
                      <Text style={[typography.h4, { marginTop: 10 }]} numberOfLines={1}>{i.name}</Text>
                      <Text style={typography.small}>
                        {i.current_stock} {i.unit} left
                      </Text>
                      <Text style={[typography.tiny, { marginTop: 4 }]}>
                        Reorder at {i.reorder_level}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>

            {/* Fast movers + Slow movers */}
            <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl }}>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <MoverCard title="Fast moving" subtitle="Last 7 days" data={summary.fast_moving} icon="trending-up" tone="accent" />
                <MoverCard title="Slow moving" subtitle="Last 7 days" data={summary.slow_moving} icon="trending-down" tone="muted" />
              </View>
            </View>

            {/* Wastage summary */}
            <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl }}>
              <SectionHeader title="Wastage summary" overline="Last 7 days" />
              <Card>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <View style={styles.wasteStat}>
                    <Text style={typography.tiny}>Quantity lost</Text>
                    <Text style={styles.wasteStatValue}>{summary.wastage_summary.total_quantity.toFixed(1)}</Text>
                  </View>
                  {isOwner && (
                    <View style={styles.wasteStat}>
                      <Text style={typography.tiny}>Cost of waste</Text>
                      <MoneyText amount={summary.wastage_summary.total_cost} currency={currency} style={[styles.wasteStatValue, { color: colors.danger }]} />
                    </View>
                  )}
                </View>
                {summary.wastage_summary.top_items.length > 0 ? (
                  <View style={{ marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.divider, gap: 10 }}>
                    <Text style={typography.overline}>Top waste items</Text>
                    {summary.wastage_summary.top_items.map((w) => (
                      <View key={`${w.item_id}-${w.type}`} style={styles.wasteRow}>
                        <View style={[styles.wasteDot, { backgroundColor: w.type === "wasted" ? colors.danger : colors.warning }]} />
                        <Text style={[typography.body, { flex: 1 }]} numberOfLines={1}>{w.item_name}</Text>
                        <Text style={typography.tiny}>{w.type}</Text>
                        <Text style={[typography.h4, { fontSize: 13 }]}>{w.quantity}</Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={[typography.small, { marginTop: 12 }]}>
                    No waste recorded in the last 7 days. Keep it up.
                  </Text>
                )}
              </Card>
            </View>

            {/* Branch performance */}
            {isOwner && summary.branch_performance.length > 0 && (
              <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl }}>
                <SectionHeader title="Branch performance" overline="Value & activity" />
                <Card padding={0}>
                  {summary.branch_performance.map((b, i) => (
                    <TouchableOpacity
                      key={b.branch_id}
                      onPress={() => router.push(`/branch/${b.branch_id}`)}
                      style={[styles.perfRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }]}
                      testID={`perf-${b.branch_id}`}
                      activeOpacity={0.85}
                    >
                      <View style={styles.perfRank}>
                        <Text style={styles.perfRankTxt}>{i + 1}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={typography.h4} numberOfLines={1}>{b.name}</Text>
                        <Text style={typography.tiny}>
                          {b.movements_7d} moves · {b.low_stock} low stock
                        </Text>
                      </View>
                      <MoneyText amount={b.value} currency={currency} style={[typography.h4, { fontSize: 15 }]} />
                    </TouchableOpacity>
                  ))}
                </Card>
              </View>
            )}

            {/* Branch summary — richer cards */}
            {(isOwner || isManager) && summary.branch_summary.length > 0 && (
              <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl }}>
                <SectionHeader
                  title={isManager ? "Branch operations" : "Branches"}
                  overline={isManager ? "Assigned visibility" : "Overview"}
                  action={
                    <TouchableOpacity onPress={() => router.push("/(tabs)/branches")} testID="view-all-branches">
                      <Text style={styles.linkTxt}>All</Text>
                    </TouchableOpacity>
                  }
                />
                <View style={{ gap: 10 }}>
                  {summary.branch_summary.map((b) => {
                    const health: "healthy" | "watch" | "critical" =
                      b.low_stock_count === 0 ? "healthy" : b.low_stock_count < 3 ? "watch" : "critical";
                    const healthColor = health === "healthy" ? colors.success : health === "watch" ? colors.warning : colors.danger;
                    return (
                      <TouchableOpacity
                        key={b.id}
                        onPress={() => router.push(`/branch/${b.id}`)}
                        style={styles.branchRow}
                        testID={`branch-row-${b.id}`}
                        activeOpacity={0.85}
                      >
                        <View style={styles.branchThumb}>
                          {b.cover_image_url ? (
                            <Image source={{ uri: b.cover_image_url }} style={StyleSheet.absoluteFillObject} />
                          ) : (
                            <Ionicons name="storefront" size={22} color={colors.primary} />
                          )}
                          <View style={[styles.healthDot, { backgroundColor: healthColor }]} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={typography.h4} numberOfLines={1}>{b.name}</Text>
                          <Text style={typography.tiny} numberOfLines={1}>
                            {b.code} · {b.item_count} items · {b.staff_count || 0} staff
                          </Text>
                          <Text style={[typography.tiny, { marginTop: 2 }]} numberOfLines={1}>
                            <Ionicons name="time-outline" size={10} /> {timeAgo(b.last_activity_at)}
                          </Text>
                        </View>
                        <View style={{ alignItems: "flex-end" }}>
                          {isOwner ? (
                            <MoneyText amount={b.total_value} currency={currency} style={[typography.h4, { fontSize: 15 }]} />
                          ) : null}
                          {b.low_stock_count > 0 ? (
                            <Text style={{ color: colors.danger, fontWeight: "700", fontSize: 11, marginTop: isOwner ? 2 : 0 }}>
                              {b.low_stock_count} low
                            </Text>
                          ) : (
                            <Text style={{ color: colors.success, fontWeight: "700", fontSize: 11, marginTop: isOwner ? 2 : 0 }}>
                              Healthy
                            </Text>
                          )}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Today's activity */}
            <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl }}>
              <SectionHeader
                title="Today's activity"
                overline="Live audit stream"
                action={
                  <TouchableOpacity onPress={() => router.push("/audit-log")} testID="view-all-audit">
                    <Text style={styles.linkTxt}>See all</Text>
                  </TouchableOpacity>
                }
              />
              {summary.recent_activity.length === 0 ? (
                <View style={styles.emptyCardWrap}>
                  <Empty
                    icon="pulse-outline"
                    title="No activity yet"
                    description="Once you or your team log stock movements they'll appear here."
                  />
                </View>
              ) : (
                <Card padding={0}>
                  {summary.recent_activity.slice(0, 6).map((a, idx) => (
                    <View key={a.id} style={[styles.activityRow, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }]}>
                      <View style={styles.activityIcon}>
                        <Ionicons name={activityIcon(a.action)} size={14} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={typography.body} numberOfLines={2}>{humanAction(a)}</Text>
                        <Text style={typography.tiny}>{a.user_name} · {timeAgo(a.created_at)}</Text>
                      </View>
                    </View>
                  ))}
                </Card>
              )}
            </View>
          </Animated.View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

type TodayAction = {
  key: string;
  title: string;
  button: string;
  onPress: () => void;
};

const TodayHero: React.FC<{ greeting: string; message: string; actions: TodayAction[] }> = ({ greeting, message, actions }) => (
  <View style={styles.todayHero}>
    <Text style={styles.todayLabel}>Today</Text>
    <Text style={styles.todayGreeting}>{greeting}</Text>
    <Text style={styles.todayMessage}>{message}</Text>
    <View style={styles.nextActionsBlock}>
      <Text style={styles.nextActionsTitle}>Next Actions</Text>
      {actions.length === 0 ? (
        <View style={styles.goodActionCard}>
          <Text style={styles.goodActionTitle}>Everything looks good today.</Text>
          <Text style={styles.goodActionCopy}>No action required.</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {actions.map((action) => (
            <TouchableOpacity key={action.key} onPress={action.onPress} activeOpacity={0.86} style={styles.nextActionCard}>
              <Text style={styles.nextActionText}>{action.title}</Text>
              <View style={styles.nextActionButton}>
                <Text style={styles.nextActionButtonText}>{action.button}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  </View>
);

const BusinessSnapshot: React.FC<{
  inventoryValue: number;
  wasteCost: number;
  weekly: number | null;
  weeklyTone: "up" | "down" | "flat";
  currency?: string;
}> = ({ inventoryValue, wasteCost, weekly, weeklyTone, currency }) => (
  <View style={styles.snapshotWrap}>
    <View style={styles.snapshotHeader}>
      <View>
        <Text style={typography.overline}>Business Snapshot</Text>
        <Text style={[typography.small, { marginTop: 3 }]}>Financial values are kept secondary.</Text>
      </View>
      <FinancialPrivacyToggle compact />
    </View>
    <View style={styles.snapshotGrid}>
      <SnapshotMetric label="Inventory Value">
        <MoneyText amount={inventoryValue} currency={currency} style={styles.snapshotValue} testID="dashboard-total-value" />
      </SnapshotMetric>
      <SnapshotMetric label="Waste Cost">
        <MoneyText amount={wasteCost} currency={currency} style={[styles.snapshotValue, wasteCost > 0 && { color: colors.danger }]} />
      </SnapshotMetric>
      <SnapshotMetric label="Weekly Trend">
        <View style={styles.snapshotTrend}>
          <Ionicons
            name={weeklyTone === "up" ? "arrow-up" : weeklyTone === "down" ? "arrow-down" : "remove"}
            size={12}
            color={weeklyTone === "up" ? colors.accent : weeklyTone === "down" ? colors.danger : colors.textMuted}
          />
          <Text style={[styles.snapshotValue, { fontSize: 16 }]}>
            {weekly === null ? "Flat" : `${weekly > 0 ? "+" : ""}${weekly}%`}
          </Text>
        </View>
      </SnapshotMetric>
    </View>
  </View>
);

const SnapshotMetric: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <View style={styles.snapshotMetric}>
    <Text style={styles.snapshotLabel}>{label}</Text>
    {children}
  </View>
);

const RoleCommandCenter: React.FC<{
  role?: string;
  lowStock: number;
  branchCount: number;
  movementCount: number;
}> = ({ role, lowStock, branchCount, movementCount }) => {
  const owner = role === "owner";
  const manager = role === "manager";
  if (!owner && !manager) return null;
  const cards = owner ? [
    { icon: "analytics-outline" as const, label: "Executive KPIs", value: `${branchCount} branches`, tone: colors.primary },
    { icon: "sparkles-outline" as const, label: "AI recommendations", value: "Ready", tone: colors.accent },
    { icon: "document-text-outline" as const, label: "Audit controls", value: "Live", tone: colors.warning },
  ] : [
    { icon: "clipboard-outline" as const, label: "Approvals", value: "Queue ready", tone: colors.primary },
    { icon: "swap-horizontal" as const, label: "Transfers", value: `${movementCount} today`, tone: colors.accent },
    { icon: "alert-circle-outline" as const, label: "Low stock", value: `${lowStock} alerts`, tone: lowStock > 0 ? colors.danger : colors.success },
  ];
  return (
    <View style={styles.commandWrap}>
      <SectionHeader title={owner ? "Executive command" : "Manager operations"} overline={owner ? "Financial overview" : "Branch workflow"} />
      <View style={styles.commandGrid}>
        {cards.map((card) => (
          <View key={card.label} style={styles.commandCard}>
            <View style={[styles.commandIcon, { backgroundColor: card.tone + "18" }]}>
              <Ionicons name={card.icon} size={16} color={card.tone} />
            </View>
            <Text style={styles.commandLabel}>{card.label}</Text>
            <Text style={styles.commandValue}>{card.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const PendingStaffSubmissions: React.FC<{
  submissions: StaffSubmission[];
  notes: Record<string, string>;
  reviewing: string | null;
  onNoteChange: (id: string, note: string) => void;
  onReview: (submission: StaffSubmission, action: "approve" | "reject") => void;
}> = ({ submissions, notes, reviewing, onNoteChange, onReview }) => (
  <View style={styles.submissionQueue}>
    <SectionHeader title="Staff submissions" overline={`${submissions.length} pending`} />
    <Card padding={0}>
      {submissions.length === 0 ? (
        <View style={{ padding: 16 }}>
          <Empty
            icon="checkmark-done-outline"
            title="No pending submissions"
            description="Stock requests, counts, sold/used records, and waste reports from staff will appear here."
          />
        </View>
      ) : (
        submissions.slice(0, 5).map((submission, index) => (
          <View
            key={submission.id}
            style={[styles.submissionQueueRow, index > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }]}
          >
            <View style={styles.submissionQueueTop}>
              <View style={styles.submissionQueueIcon}>
                <Ionicons name={submissionIcon(submission.type)} size={14} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={typography.body} numberOfLines={1}>{submission.item_name}</Text>
                <Text style={typography.tiny} numberOfLines={1}>
                  {submissionTypeLabel(submission.type)} by {submission.submitted_by_name} - {timeAgo(submission.created_at)}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={[typography.h4, { fontSize: 13 }]}>{submission.quantity} {submission.unit}</Text>
                <Text style={typography.tiny}>system {submission.system_quantity}</Text>
                <Text style={styles.submissionStatus}>{submission.status}</Text>
              </View>
            </View>

            {submission.reason || submission.note ? (
              <View style={styles.submissionNoteBox}>
                {submission.reason ? <Text style={styles.submissionMeta}>Reason: {submission.reason}</Text> : null}
                {submission.note ? <Text style={styles.submissionMeta}>Note: {submission.note}</Text> : null}
              </View>
            ) : null}

            <TextInput
              value={notes[submission.id] || ""}
              onChangeText={(text) => onNoteChange(submission.id, text)}
              placeholder="Manager note..."
              placeholderTextColor={colors.textSubtle}
              style={styles.reviewInput}
              testID={`review-note-${submission.id}`}
            />

            <View style={styles.reviewActions}>
              <TouchableOpacity
                onPress={() => onReview(submission, "reject")}
                disabled={reviewing !== null}
                style={[styles.reviewBtn, styles.rejectBtn, reviewing === `${submission.id}:reject` && { opacity: 0.65 }]}
                testID={`reject-submission-${submission.id}`}
                activeOpacity={0.85}
              >
                <Ionicons name="close" size={14} color={colors.danger} />
                <Text style={[styles.reviewBtnTxt, { color: colors.danger }]}>
                  {reviewing === `${submission.id}:reject` ? "Rejecting" : "Reject"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onReview(submission, "approve")}
                disabled={reviewing !== null}
                style={[styles.reviewBtn, styles.approveBtn, reviewing === `${submission.id}:approve` && { opacity: 0.65 }]}
                testID={`approve-submission-${submission.id}`}
                activeOpacity={0.85}
              >
                <Ionicons name="checkmark" size={14} color="#fff" />
                <Text style={[styles.reviewBtnTxt, { color: "#fff" }]}>
                  {reviewing === `${submission.id}:approve` ? "Approving" : "Approve"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}
    </Card>
  </View>
);

const QuickAction: React.FC<{
  icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void;
  testID?: string; tone?: "primary" | "accent";
}> = ({ icon, label, onPress, testID, tone = "primary" }) => (
  <TouchableOpacity onPress={onPress} style={styles.quickAction} testID={testID} activeOpacity={0.8}>
    <View style={[styles.quickIcon, tone === "accent" && { backgroundColor: colors.accent }]}>
      <Ionicons name={icon} size={18} color="#fff" />
    </View>
    <Text style={styles.quickLabel}>{label}</Text>
  </TouchableOpacity>
);

const PreviewInsight: React.FC<{ category: InsightCategory; text: string }> = ({ category, text }) => {
  const meta = CATEGORY_META[category];
  return (
    <View style={[styles.insightCard, { backgroundColor: meta.bg, borderColor: meta.ring }]}>
      <View style={[styles.insightIcon, { backgroundColor: "#fff" }]}>
        <Ionicons name={meta.icon} size={14} color={meta.fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.insightLabel, { color: meta.fg }]}>{meta.label}</Text>
        <Text style={styles.insightText}>{text}</Text>
      </View>
    </View>
  );
};

const MoverCard: React.FC<{
  title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap;
  data: { name: string; total: number }[]; tone: "accent" | "muted";
}> = ({ title, subtitle, icon, data, tone }) => (
  <View style={styles.moverCard}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={[styles.moverIcon, tone === "accent" ? { backgroundColor: colors.accentSoft } : { backgroundColor: colors.secondary }]}>
        <Ionicons name={icon} size={12} color={tone === "accent" ? colors.accent : colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[typography.h4, { fontSize: 13 }]}>{title}</Text>
        <Text style={typography.tiny}>{subtitle}</Text>
      </View>
    </View>
    <View style={{ marginTop: 12, gap: 6 }}>
      {data.length === 0 ? (
        <Text style={[typography.small, { fontSize: 12 }]}>Not enough data yet.</Text>
      ) : (
        data.slice(0, 3).map((r) => (
          <View key={r.name} style={styles.moverRow}>
            <Text style={[typography.small, { flex: 1, fontSize: 12 }]} numberOfLines={1}>{r.name}</Text>
            <Text style={[typography.h4, { fontSize: 12 }]}>{r.total.toFixed(1)}</Text>
          </View>
        ))
      )}
    </View>
  </View>
);

const DashboardSkeleton: React.FC = () => (
  <View style={{ paddingHorizontal: spacing.lg, gap: 20 }}>
    <View style={{ borderRadius: 24, backgroundColor: colors.primary, padding: 22, opacity: 0.9 }}>
      <Skeleton height={12} width="45%" radius={4} />
      <View style={{ height: 12 }} />
      <Skeleton height={38} width="70%" radius={8} />
      <View style={{ height: 22 }} />
      <Skeleton height={70} radius={14} />
    </View>
    <View style={{ flexDirection: "row", gap: 10 }}>
      {[0, 1, 2, 3].map((k) => (
        <View key={k} style={{ flex: 1, alignItems: "center", gap: 8 }}>
          <Skeleton height={52} width={52} radius={16} />
          <Skeleton height={10} width={40} />
        </View>
      ))}
    </View>
    <SkeletonCard height={190} />
    <SkeletonCard height={200} />
  </View>
);

function activityIcon(action: string): keyof typeof Ionicons.glyphMap {
  if (action.startsWith("staff_submission.")) return "clipboard";
  if (action.startsWith("movement.")) return "swap-horizontal";
  if (action.startsWith("item")) return "cube";
  if (action.startsWith("branch")) return "business";
  if (action.startsWith("user")) return "person-add";
  return "pulse";
}

function submissionIcon(type: StaffSubmission["type"]): keyof typeof Ionicons.glyphMap {
  if (type === "stock_count") return "calculator";
  if (type === "sold_used") return "restaurant";
  if (type === "waste_report") return "trash";
  return "add-circle";
}

function submissionTypeLabel(type: StaffSubmission["type"]): string {
  if (type === "stock_count") return "Stock count";
  if (type === "sold_used") return "Record sold/used";
  if (type === "waste_report") return "Waste report";
  return "Stock request";
}
function humanAction(a: { action: string; meta: Record<string, unknown> }): string {
  const name = (a.meta as { name?: string; item_name?: string }).name || (a.meta as { item_name?: string }).item_name;
  const qty = (a.meta as { quantity?: number }).quantity;
  if (a.action.startsWith("movement.")) {
    const t = a.action.split(".")[1];
    return `${t.replace("_", " ")}: ${name || "item"}${qty !== undefined ? ` (${qty})` : ""}`;
  }
  if (a.action === "staff_submission.approve") return `Approved staff submission: ${name || "item"}`;
  if (a.action === "staff_submission.reject") return `Rejected staff submission: ${name || "item"}`;
  if (a.action === "item.create") return `Added item: ${name}`;
  if (a.action === "item.update") return `Updated item: ${name || ""}`;
  if (a.action === "branch.create") return `Created branch: ${name}`;
  if (a.action === "user.invite") return `Invited team member`;
  return a.action;
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: 8,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandLine: { fontSize: 15, fontWeight: "800", color: colors.text, letterSpacing: -0.2 },
  iconBtn: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border,
    alignItems: "center", justifyContent: "center",
  },
  notifDot: {
    position: "absolute", top: -4, right: -4,
    minWidth: 18, height: 18, paddingHorizontal: 4,
    borderRadius: 9, backgroundColor: colors.danger,
    alignItems: "center", justifyContent: "center",
    borderWidth: 2, borderColor: colors.background,
  },
  notifDotTxt: { color: "#fff", fontSize: 9, fontWeight: "800" },

  greeting: { paddingHorizontal: spacing.lg, marginTop: 12, marginBottom: 20 },

  todayHero: {
    marginHorizontal: spacing.lg,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 22,
    ...shadow.card,
  },
  todayLabel: { color: colors.accent, fontSize: 11, fontWeight: "900", letterSpacing: 1.2, textTransform: "uppercase" },
  todayGreeting: { color: colors.text, fontSize: 18, fontWeight: "800", marginTop: 14 },
  todayMessage: { color: colors.text, fontSize: 30, fontWeight: "900", letterSpacing: -0.7, lineHeight: 36, marginTop: 10 },
  nextActionsBlock: { marginTop: 26 },
  nextActionsTitle: { color: colors.textMuted, fontSize: 11, fontWeight: "900", letterSpacing: 1, textTransform: "uppercase", marginBottom: 10 },
  nextActionCard: {
    minHeight: 58,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  nextActionText: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "800", lineHeight: 20 },
  nextActionButton: {
    minWidth: 76,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  nextActionButtonText: { color: "#fff", fontSize: 12, fontWeight: "900" },
  goodActionCard: {
    borderRadius: radii.lg,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: "#A7F3D0",
    padding: 14,
  },
  goodActionTitle: { color: colors.text, fontSize: 15, fontWeight: "900" },
  goodActionCopy: { color: colors.textMuted, fontSize: 13, fontWeight: "600", marginTop: 4 },

  snapshotWrap: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    ...shadow.card,
  },
  snapshotHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  snapshotGrid: { flexDirection: "row", gap: 10, marginTop: 14 },
  snapshotMetric: {
    flex: 1,
    minHeight: 70,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
    padding: 12,
    justifyContent: "center",
  },
  snapshotLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 },
  snapshotValue: { color: colors.text, fontSize: 15, fontWeight: "900" },
  snapshotTrend: { flexDirection: "row", alignItems: "center", gap: 5 },

  quickRow: {
    flexDirection: "row",
    paddingHorizontal: spacing.lg,
    marginTop: spacing.lg,
    gap: 10,
  },
  quickAction: { flex: 1, alignItems: "center" },
  quickIcon: {
    width: 52, height: 52, borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
    ...shadow.card,
  },
  quickLabel: { fontSize: 12, fontWeight: "700", color: colors.text, marginTop: 8, letterSpacing: -0.1 },
  commandWrap: { paddingHorizontal: spacing.lg, marginTop: spacing.xl },
  commandGrid: { flexDirection: "row", gap: 10 },
  commandCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    ...shadow.card,
  },
  commandIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  commandLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", marginTop: 10 },
  commandValue: { color: colors.text, fontSize: 14, fontWeight: "800", marginTop: 4 },
  submissionQueue: { paddingHorizontal: spacing.lg, marginTop: spacing.xl },
  submissionQueueRow: {
    padding: 14,
    gap: 10,
  },
  submissionQueueTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  submissionQueueIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  submissionNoteBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: 10,
    gap: 4,
  },
  submissionMeta: { color: colors.textMuted, fontSize: 12, fontWeight: "600", lineHeight: 17 },
  submissionStatus: { color: colors.warning, fontSize: 10, fontWeight: "800", textTransform: "uppercase", marginTop: 2 },
  reviewInput: {
    minHeight: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  reviewActions: { flexDirection: "row", gap: 10 },
  reviewBtn: {
    flex: 1,
    height: 38,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  rejectBtn: { backgroundColor: "#FEE2E2", borderWidth: 1, borderColor: "#FECACA" },
  approveBtn: { backgroundColor: colors.accent },
  reviewBtnTxt: { fontSize: 12, fontWeight: "800" },

  aiCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  aiHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  aiIcon: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: "center", justifyContent: "center",
  },
  aiTitle: { color: colors.text, fontWeight: "800", fontSize: 15, letterSpacing: -0.2 },
  aiSub: { color: colors.textMuted, fontSize: 11, fontWeight: "600", marginTop: 2 },
  aiCta: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999,
  },
  aiCtaTxt: { color: "#fff", fontSize: 11, fontWeight: "800", letterSpacing: 0.2 },
  aiPreview: { marginTop: 14, gap: 8 },

  insightList: { marginTop: 14, gap: 8 },
  insightCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    padding: 12, borderRadius: 14, borderWidth: 1,
  },
  insightIcon: {
    width: 30, height: 30, borderRadius: 10,
    alignItems: "center", justifyContent: "center",
  },
  insightLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" },
  insightText: { fontSize: 13, fontWeight: "600", color: colors.text, marginTop: 2, lineHeight: 18 },

  linkTxt: { color: colors.accent, fontWeight: "800", fontSize: 13 },

  trendChart: { flexDirection: "row", alignItems: "flex-end", gap: 8, minHeight: 140, marginTop: 8 },
  trendCol: { flex: 1, alignItems: "center" },
  bar: { width: "60%", borderRadius: 4, minHeight: 2 },
  trendLabel: { fontSize: 10, color: colors.textMuted, marginTop: 8, fontWeight: "600" },
  trendLegend: { flexDirection: "row", gap: 16, marginBottom: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendSwatch: { width: 8, height: 8, borderRadius: 2 },

  goodCard: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: colors.accentSoft,
    padding: 14, borderRadius: radii.lg,
    borderWidth: 1, borderColor: "#A7F3D0",
  },
  goodIcon: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.accent,
    alignItems: "center", justifyContent: "center",
  },
  alertCard: {
    width: 180, padding: 14, borderRadius: radii.lg,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  alertIcon: {
    width: 30, height: 30, borderRadius: 10,
    backgroundColor: "#FEE2E2", alignItems: "center", justifyContent: "center",
  },

  moverCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1, borderColor: colors.border,
    padding: 14,
    ...shadow.card,
  },
  moverIcon: {
    width: 26, height: 26, borderRadius: 8,
    alignItems: "center", justifyContent: "center",
  },
  moverRow: { flexDirection: "row", alignItems: "center", gap: 8 },

  wasteStat: { flex: 1, backgroundColor: colors.surfaceMuted, padding: 12, borderRadius: radii.md },
  wasteStatValue: { fontSize: 20, fontWeight: "800", color: colors.text, marginTop: 4, letterSpacing: -0.4 },
  wasteRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  wasteDot: { width: 8, height: 8, borderRadius: 4 },

  perfRow: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  perfRank: {
    width: 28, height: 28, borderRadius: 8,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  perfRankTxt: { fontWeight: "800", color: colors.primary, fontSize: 12 },

  branchRow: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: colors.surface, borderRadius: radii.lg,
    borderWidth: 1, borderColor: colors.border, padding: 12, gap: 12,
  },
  branchThumb: {
    width: 48, height: 48, borderRadius: 12,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
    overflow: "hidden", position: "relative",
  },
  healthDot: {
    position: "absolute", top: -3, right: -3,
    width: 12, height: 12, borderRadius: 6,
    borderWidth: 2, borderColor: colors.surface,
  },

  activityRow: {
    flexDirection: "row",
    padding: 14, gap: 12, alignItems: "center",
  },
  activityIcon: {
    width: 30, height: 30, borderRadius: 10,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  emptyCardWrap: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1, borderColor: colors.border,
  },
});
