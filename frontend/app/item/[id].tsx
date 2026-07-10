import { useCallback, useState } from "react";
import {
  ActivityIndicator, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, Item, Movement } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/components/toast";
import { Badge, Button, Card, Empty } from "@/src/components/ui";
import { StackHeader } from "@/src/components/header";
import { colors, radii, spacing, typography } from "@/src/theme";
import { FinancialPrivacyToggle, MoneyText } from "@/src/financial-privacy";
import { STATUS_TONE, stockStatus } from "@/src/utils/inventory";
import { emitInventoryItem } from "@/src/inventory-sync";

const MV_LABEL: Record<string, string> = {
  opening: "Opening stock",
  received: "Received",
  transferred_in: "Transferred in",
  transferred_out: "Transferred out",
  used: "Used",
  damaged: "Damaged",
  wasted: "Wasted",
  closing: "Closing count",
  adjustment: "Adjustment",
};

const MV_ICON: Record<string, keyof typeof import("@expo/vector-icons").Ionicons.glyphMap> = {
  received: "arrow-down-circle",
  transferred_in: "log-in",
  transferred_out: "log-out",
  used: "flame",
  damaged: "warning",
  wasted: "trash",
  closing: "checkmark-done",
  opening: "leaf",
  adjustment: "options",
};

export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { restaurant, user } = useAuth();
  const toast = useToast();

  const [item, setItem] = useState<Item | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [it, mv] = await Promise.all([
        api.get<Item>(`/items/${id}`),
        api.get<Movement[]>(`/movements?item_id=${id}&limit=50`),
      ]);
      setItem(it); setMovements(mv);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Load failed", "error");
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const discontinue = async () => {
    if (!item) return;
    try {
      const updated = await api.patch<Item>(`/items/${item.id}`, { archived: true });
      emitInventoryItem(updated);
      toast.show("Item discontinued", "success");
      router.back();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Discontinue failed", "error");
    }
  };

  if (loading || !item) {
    return (
      <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
        <StackHeader title="Loading…" />
        <View style={{ padding: 32 }}><ActivityIndicator color={colors.primary} /></View>
      </SafeAreaView>
    );
  }

  const canEdit = user?.role === "owner" || (user?.role === "manager" && user.branch_id === item.branch_id);
  const margin = item.selling_price > 0 && item.cost_price > 0
    ? Math.round(((item.selling_price - item.cost_price) / item.selling_price) * 100)
    : 0;
  const status = stockStatus(item.current_stock, item.reorder_level);
  const statusTone = STATUS_TONE[status];

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader
        title={item.name}
        subtitle="Item"
        right={canEdit ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <FinancialPrivacyToggle compact />
            <TouchableOpacity onPress={() => router.push(`/item/edit/${item.id}`)} style={styles.editBtn} testID="edit-item-button">
              <Ionicons name="create-outline" size={18} color={colors.primary} />
            </TouchableOpacity>
          </View>
        ) : (
          <FinancialPrivacyToggle compact />
        )}
      />

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100 }}>
        {/* Hero stock */}
        <Card style={{ padding: 22 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={typography.overline}>Current stock</Text>
            {(item.low_stock || status === "out") && <Badge label={statusTone.label} tone="danger" />}
          </View>
          <Text style={styles.stockValue} testID="item-current-stock">
            {item.current_stock} <Text style={styles.stockUnit}>{item.unit}</Text>
          </Text>
          <Text style={typography.small}>
            Reorder at {item.reorder_level} {item.unit} • Opening {item.opening_stock} {item.unit}
          </Text>
          <View style={styles.pricingRow}>
            <View style={styles.pricingCell}>
              <Text style={typography.tiny}>Cost</Text>
              <MoneyText amount={item.cost_price} currency={restaurant?.currency} style={styles.pricingVal} />
            </View>
            <View style={styles.pricingDivider} />
            <View style={styles.pricingCell}>
              <Text style={typography.tiny}>Selling</Text>
              <MoneyText amount={item.selling_price} currency={restaurant?.currency} style={styles.pricingVal} />
            </View>
            <View style={styles.pricingDivider} />
            <View style={styles.pricingCell}>
              <Text style={typography.tiny}>Margin</Text>
              <Text style={[styles.pricingVal, { color: margin > 0 ? colors.success : colors.textMuted }]}>{margin}%</Text>
            </View>
          </View>
          <View style={styles.pricingRow}>
            <View style={styles.pricingCell}>
              <Text style={typography.tiny}>Stock value</Text>
              <MoneyText amount={item.stock_value} currency={restaurant?.currency} style={styles.pricingVal} />
            </View>
            <View style={styles.pricingDivider} />
            <View style={styles.pricingCell}>
              <Text style={typography.tiny}>Supplier</Text>
              <Text style={styles.pricingVal} numberOfLines={1}>{item.supplier || "—"}</Text>
            </View>
          </View>
        </Card>

        <View style={{ height: spacing.lg }} />

        <Button
          title="Record stock movement"
          icon="swap-horizontal"
          onPress={() => router.push({ pathname: "/movement/new", params: { itemId: item.id } })}
          testID="record-movement-button"
        />

        <View style={{ marginTop: spacing.xl }}>
          <Text style={[typography.overline, { marginBottom: 8 }]}>History</Text>
          {movements.length === 0 ? (
            <Card>
              <Empty icon="time-outline" title="No movements yet" description="Movements you record will appear here." />
            </Card>
          ) : (
            <Card padding={0}>
              {movements.map((m, i) => (
                <View key={m.id} style={[styles.mvRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }]}>
                  <View style={styles.mvIcon}>
                    <Ionicons name={MV_ICON[m.type] || "swap-horizontal"} size={16} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={typography.body}>{MV_LABEL[m.type] || m.type}</Text>
                    <Text style={typography.tiny}>{m.user_name} • {formatTime(m.created_at)}</Text>
                    {m.note ? <Text style={[typography.tiny, { fontStyle: "italic" }]}>“{m.note}”</Text> : null}
                  </View>
                  <Text style={[typography.h4, { fontSize: 15 }]}>
                    {m.type === "opening" || m.type === "received" || m.type === "transferred_in" ? "+" : m.type === "adjustment" || m.type === "closing" ? "" : "−"}
                    {m.quantity}
                  </Text>
                </View>
              ))}
            </Card>
          )}
        </View>

        {canEdit && (
          <TouchableOpacity onPress={discontinue} style={styles.archiveBtn} testID="archive-item-button">
            <Ionicons name="archive-outline" size={16} color={colors.danger} />
            <Text style={styles.archiveTxt}>Discontinue Item</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

const styles = StyleSheet.create({
  editBtn: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  stockValue: { fontSize: 44, fontWeight: "900", letterSpacing: -1.5, color: colors.text, marginTop: 6 },
  stockUnit: { fontSize: 18, color: colors.textMuted, fontWeight: "600" },
  pricingRow: {
    flexDirection: "row", alignItems: "center",
    marginTop: 16, paddingTop: 16,
    borderTopWidth: 1, borderTopColor: colors.divider,
  },
  pricingCell: { flex: 1 },
  pricingDivider: { width: 1, height: 30, backgroundColor: colors.divider },
  pricingVal: { fontSize: 15, fontWeight: "800", color: colors.text, marginTop: 4 },
  mvRow: {
    flexDirection: "row", alignItems: "center",
    padding: 14, gap: 12,
  },
  mvIcon: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  archiveBtn: {
    marginTop: 24, alignSelf: "center",
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: radii.pill, backgroundColor: "#FDECEE",
  },
  archiveTxt: { color: colors.danger, fontWeight: "800", fontSize: 13 },
});
