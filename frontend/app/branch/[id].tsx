import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, Branch, Item, OperatingSchedule, SpecialOperatingDay } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/components/toast";
import { Button, Card, Empty, Loading, SectionHeader } from "@/src/components/ui";
import { StackHeader } from "@/src/components/header";
import { colors, radii, spacing, typography } from "@/src/theme";
import { FinancialPrivacyToggle, MoneyText } from "@/src/financial-privacy";
import {
  BranchStatusBadge,
  defaultOperatingSchedule,
  normalizeOperatingSchedule,
  OperatingScheduleEditor,
  scheduleSummary,
} from "@/src/branch-schedule";

const DEFAULT_COVER = "https://images.unsplash.com/photo-1775359422979-ef682002bc81";

export default function BranchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { restaurant, user } = useAuth();
  const toast = useToast();

  const [branch, setBranch] = useState<Branch | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [timezone, setTimezone] = useState("UTC");
  const [operatingSchedule, setOperatingSchedule] = useState<OperatingSchedule>(defaultOperatingSchedule());
  const [specialDays, setSpecialDays] = useState<SpecialOperatingDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [b, its] = await Promise.all([
        api.get<Branch>(`/branches/${id}`),
        api.get<Item[]>(`/items?branch_id=${id}`),
      ]);
      setBranch(b);
      setTimezone(b.timezone || "UTC");
      setOperatingSchedule(normalizeOperatingSchedule(b.operating_schedule));
      setSpecialDays(b.special_operating_days || []);
      setItems(its);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Load failed", "error");
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !branch) return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Loading…" />
      <Loading />
    </SafeAreaView>
  );

  const totalValue = items.reduce((s, i) => s + i.stock_value, 0);
  const lowCount = items.filter((i) => i.low_stock).length;
  const canEditSchedule = user?.role === "owner";
  const canViewFullSchedule = user?.role === "owner" || user?.role === "manager";

  const saveSchedule = async () => {
    if (!branch) return;
    setSavingSchedule(true);
    try {
      await api.patch<{ ok: boolean }>(`/branches/${branch.id}`, {
        timezone: timezone.trim() || "UTC",
        operating_schedule: operatingSchedule,
        special_operating_days: specialDays,
      });
      const updated = await api.get<Branch>(`/branches/${branch.id}`);
      setBranch(updated);
      setTimezone(updated.timezone || "UTC");
      setOperatingSchedule(normalizeOperatingSchedule(updated.operating_schedule));
      setSpecialDays(updated.special_operating_days || []);
      toast.show("Operating schedule saved", "success");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Schedule save failed", "error");
    } finally {
      setSavingSchedule(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title={branch.name} subtitle="Branch" right={<FinancialPrivacyToggle compact />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.hero}>
          <Image source={{ uri: branch.cover_image_url || DEFAULT_COVER }} style={StyleSheet.absoluteFillObject} />
          <View style={styles.heroOverlay} />
          <View style={styles.heroContent}>
            <View style={styles.codePill}><Text style={styles.codePillTxt}>{branch.code}</Text></View>
            <Text style={styles.heroTitle}>{branch.name}</Text>
            {branch.address ? (
              <Text style={styles.heroAddr}>
                <Ionicons name="location" size={12} color="#fff" /> {branch.address}
              </Text>
            ) : null}
            <View style={{ marginTop: 10 }}>
              <BranchStatusBadge status={branch.operating_status} />
            </View>
          </View>
        </View>

        <View style={{ padding: spacing.lg }}>
          <Card style={{ flexDirection: "row" }}>
            <View style={styles.stat}>
              <Text style={typography.tiny}>Value</Text>
              <MoneyText amount={totalValue} currency={restaurant?.currency} style={styles.statVal} />
            </View>
            <View style={styles.statDiv} />
            <View style={styles.stat}>
              <Text style={typography.tiny}>Items</Text>
              <Text style={styles.statVal}>{items.length}</Text>
            </View>
            <View style={styles.statDiv} />
            <View style={styles.stat}>
              <Text style={typography.tiny}>Low</Text>
              <Text style={[styles.statVal, lowCount > 0 && { color: colors.danger }]}>{lowCount}</Text>
            </View>
          </Card>

          <View style={{ height: spacing.lg }} />
          {canViewFullSchedule ? (
            <>
              <OperatingScheduleEditor
                schedule={operatingSchedule}
                specialDays={specialDays}
                timezone={timezone}
                editable={canEditSchedule}
                onScheduleChange={setOperatingSchedule}
                onSpecialDaysChange={setSpecialDays}
                onTimezoneChange={setTimezone}
              />
              {!canEditSchedule ? (
                <Text style={[typography.small, { marginTop: 8 }]}>Today: {scheduleSummary(operatingSchedule)}</Text>
              ) : (
                <View style={{ marginTop: spacing.md }}>
                  <Button title="Save operating schedule" icon="save-outline" onPress={saveSchedule} loading={savingSchedule} testID="save-branch-schedule" />
                </View>
              )}
            </>
          ) : (
            <Card>
              <Text style={typography.overline}>Today&apos;s Hours</Text>
              <View style={{ marginTop: 10 }}>
                <BranchStatusBadge status={branch.operating_status} />
              </View>
              <Text style={[typography.small, { marginTop: 10 }]}>{scheduleSummary(operatingSchedule)}</Text>
            </Card>
          )}

          <View style={{ height: spacing.lg }} />
          <SectionHeader
            title="Items"
            overline={`${items.length} products`}
            action={user?.role !== "staff" && (
              <TouchableOpacity onPress={() => router.push("/item/new")} testID="branch-add-item">
                <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 13 }}>Add</Text>
              </TouchableOpacity>
            )}
          />
          {items.length === 0 ? (
            <Empty icon="cube-outline" title="No items yet" description="Add items to start tracking stock in this branch." />
          ) : (
            <View style={{ gap: 8 }}>
              {items.map((i) => (
                <TouchableOpacity
                  key={i.id}
                  onPress={() => router.push(`/item/${i.id}`)}
                  style={styles.itemRow}
                  testID={`branch-item-${i.id}`}
                >
                  <View style={styles.itemThumb}><Ionicons name="cube" size={18} color={colors.primary} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={typography.body} numberOfLines={1}>{i.name}</Text>
                    <Text style={typography.tiny}>
                      {i.current_stock} {i.unit} • <MoneyText amount={i.selling_price} currency={restaurant?.currency} style={typography.tiny} />
                    </Text>
                  </View>
                  {i.low_stock && <View style={styles.lowDot} />}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  hero: { height: 180, marginHorizontal: spacing.lg, borderRadius: radii.xl, overflow: "hidden" },
  heroOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(15,20,20,0.45)" },
  heroContent: { flex: 1, justifyContent: "flex-end", padding: 18 },
  codePill: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: radii.pill, marginBottom: 8,
  },
  codePillTxt: { color: "#fff", fontWeight: "800", fontSize: 11, letterSpacing: 0.5 },
  heroTitle: { color: "#fff", fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },
  heroAddr: { color: "#EDEBE6", fontSize: 12, marginTop: 4 },
  stat: { flex: 1, alignItems: "center" },
  statVal: { fontSize: 18, fontWeight: "800", color: colors.text, marginTop: 4 },
  statDiv: { width: 1, height: 30, backgroundColor: colors.divider, alignSelf: "center" },
  itemRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.surface, padding: 12,
    borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
  },
  itemThumb: {
    width: 40, height: 40, borderRadius: 10,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  lowDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
});
