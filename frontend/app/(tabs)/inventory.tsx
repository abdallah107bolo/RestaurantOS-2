import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList, Image, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, Branch, Category, Item } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radii, shadow, spacing, typography } from "@/src/theme";
import { Chip, Empty } from "@/src/components/ui";
import { Skeleton } from "@/src/components/skeleton";
import { iconForCategory, STATUS_TONE, stockStatus } from "@/src/utils/inventory";
import { FinancialPrivacyToggle, MoneyText } from "@/src/financial-privacy";
import { subscribeInventoryItems } from "@/src/inventory-sync";

type FilterKey = "all" | "low" | string;

export default function InventoryScreen() {
  const { restaurant } = useAuth();
  const params = useLocalSearchParams<{ filter?: string }>();

  const [items, setItems] = useState<Item[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>((params.filter as FilterKey) || "all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [it, br, ca] = await Promise.all([
        api.get<Item[]>("/items"),
        api.get<Branch[]>("/branches"),
        api.get<Category[]>("/categories"),
      ]);
      setItems(it); setBranches(br); setCats(ca);
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => subscribeInventoryItems((updated) => {
    setItems((current) => {
      if (updated.archived) return current.filter((item) => item.id !== updated.id);
      const index = current.findIndex((item) => item.id === updated.id);
      if (index === -1) return [updated, ...current];
      const next = current.slice();
      next[index] = updated;
      return next;
    });
  }), []);

  const filtered = useMemo(() => {
    let list = items;
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((i) => i.name.toLowerCase().includes(q));
    }
    if (filter === "low") list = list.filter((i) => i.low_stock);
    else if (filter !== "all") list = list.filter((i) => i.category_id === filter);
    return list;
  }, [items, query, filter]);

  const branchMap = useMemo(() => Object.fromEntries(branches.map((b) => [b.id, b])), [branches]);
  const catMap = useMemo(() => Object.fromEntries(cats.map((c) => [c.id, c])), [cats]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Sticky header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={{ flex: 1 }}>
            <Text style={typography.overline}>Inventory</Text>
            <Text style={typography.h2}>All items</Text>
            <Text style={[typography.small, { marginTop: 2 }]}>{items.length} items across {branches.length} branch{branches.length === 1 ? "" : "es"}</Text>
          </View>
          <FinancialPrivacyToggle compact style={{ marginRight: 8 }} />
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => router.push("/item/new")}
            testID="add-item-button"
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={22} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            testID="inventory-search-input"
            placeholder="Search items…"
            placeholderTextColor={colors.textSubtle}
            value={query}
            onChangeText={setQuery}
            style={styles.searchInput}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery("")} testID="clear-search">
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <Chip label="All" active={filter === "all"} onPress={() => setFilter("all")} testID="chip-all" />
          <Chip label="Low stock" active={filter === "low"} onPress={() => setFilter("low")} testID="chip-low" />
          {cats.map((c) => (
            <Chip
              key={c.id}
              label={c.name}
              active={filter === c.id}
              onPress={() => setFilter(c.id)}
              testID={`chip-${c.id}`}
            />
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={{ padding: spacing.lg, gap: 10 }}>
          {[0, 1, 2, 3, 4].map((k) => (
            <View key={k} style={[styles.itemRow, { paddingVertical: 14 }]}>
              <Skeleton width={52} height={52} radius={12} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Skeleton width="70%" height={14} />
                <View style={{ height: 8 }} />
                <Skeleton width="40%" height={12} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} colors={[colors.accent]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Empty
                icon={items.length === 0 ? "cube-outline" : "search-outline"}
                title={items.length === 0 ? "Your inventory is a blank slate" : "No matches"}
                description={items.length === 0
                  ? "Add your first inventory item to start tracking stock, spot waste, and unlock AI-powered insights."
                  : "Try a different search or filter."}
                action={
                  items.length === 0 && (
                    <TouchableOpacity
                      onPress={() => router.push("/item/new")}
                      style={styles.primaryBtn}
                      testID="empty-add-item"
                      activeOpacity={0.85}
                    >
                      <Ionicons name="add" size={18} color="#fff" />
                      <Text style={styles.primaryBtnTxt}>Add first item</Text>
                    </TouchableOpacity>
                  )
                }
              />
            </View>
          }
          renderItem={({ item }) => {
            const status = stockStatus(item.current_stock, item.reorder_level);
            const tone = STATUS_TONE[status];
            const cat = item.category_id ? catMap[item.category_id] : null;
            return (
              <Pressable
                onPress={() => router.push(`/item/${item.id}`)}
                style={({ pressed }) => [styles.itemRow, pressed && { transform: [{ scale: 0.995 }], opacity: 0.95 }]}
                testID={`item-row-${item.id}`}
              >
                <View style={[styles.itemThumb, { backgroundColor: tone.bg }]}>
                  {item.image_url ? (
                    <Image source={{ uri: item.image_url }} style={StyleSheet.absoluteFillObject} />
                  ) : (
                    <Ionicons name={iconForCategory(cat?.name)} size={22} color={tone.color} />
                  )}
                  <View style={[styles.statusDot, { backgroundColor: tone.color }]} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={[typography.h4, { flex: 1 }]} numberOfLines={1}>{item.name}</Text>
                    <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
                      <Text style={[styles.statusPillTxt, { color: tone.color }]}>{tone.label}</Text>
                    </View>
                  </View>
                  <Text style={[typography.small, { marginTop: 2 }]} numberOfLines={1}>
                    {branchMap[item.branch_id]?.name || "Branch"} ·{" "}
                    <MoneyText amount={item.selling_price} currency={restaurant?.currency} style={typography.small} />
                  </Text>
                  <ProgressBar current={item.current_stock} reorder={item.reorder_level} status={status} />
                </View>
                <View style={{ alignItems: "flex-end", minWidth: 60 }}>
                  <Text style={[typography.h4, { fontSize: 16 }]}>{item.current_stock}</Text>
                  <Text style={typography.tiny}>{item.unit}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const ProgressBar: React.FC<{ current: number; reorder: number; status: "healthy" | "low" | "critical" | "out" }> = ({ current, reorder, status }) => {
  const cap = Math.max(current, reorder * 2, 1);
  const pct = status === "out" ? 0 : Math.max(0.05, Math.min(1, current / cap));
  const color = status === "critical" || status === "out" ? colors.danger : status === "low" ? colors.warning : colors.success;
  return (
    <View style={styles.pbTrack}>
      <View style={[styles.pbFill, { width: `${pct * 100}%`, backgroundColor: color }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    backgroundColor: colors.background,
  },
  headerTop: {
    flexDirection: "row", alignItems: "flex-start", paddingTop: 8, paddingBottom: 14,
  },
  addBtn: {
    height: 42, minWidth: 42, borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center", flexDirection: "row",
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
  searchWrap: {
    height: 46, flexDirection: "row", alignItems: "center",
    backgroundColor: colors.surface, borderRadius: radii.md,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 },
  chipRow: { gap: 8, paddingVertical: 12, paddingRight: 8 },

  itemRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.surface, borderRadius: radii.lg,
    borderWidth: 1, borderColor: colors.border, padding: 12,
  },
  itemThumb: {
    width: 52, height: 52, borderRadius: 14,
    alignItems: "center", justifyContent: "center",
    overflow: "hidden", position: "relative",
  },
  statusDot: {
    position: "absolute", top: -3, right: -3,
    width: 12, height: 12, borderRadius: 6,
    borderWidth: 2, borderColor: colors.surface,
  },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.pill },
  statusPillTxt: { fontSize: 10, fontWeight: "800", letterSpacing: 0.3, textTransform: "uppercase" },

  pbTrack: {
    height: 4, borderRadius: 2, backgroundColor: colors.divider,
    marginTop: 8, overflow: "hidden",
  },
  pbFill: { height: 4, borderRadius: 2 },

  emptyWrap: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1, borderColor: colors.border,
    marginTop: 8,
  },
});
