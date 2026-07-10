import { useCallback, useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, Item, MovementType } from "@/src/api";
import { useToast } from "@/src/components/toast";
import { Button, Field, Loading } from "@/src/components/ui";
import { StackHeader } from "@/src/components/header";
import { colors, radii, spacing, typography } from "@/src/theme";
import { emitInventoryItem } from "@/src/inventory-sync";

const TYPES: { key: MovementType; label: string; icon: keyof typeof Ionicons.glyphMap; tone: "in" | "out" | "info" }[] = [
  { key: "received",         label: "Received",        icon: "arrow-down-circle", tone: "in" },
  { key: "used",             label: "Used",            icon: "flame",             tone: "out" },
  { key: "damaged",          label: "Damaged",         icon: "warning",           tone: "out" },
  { key: "wasted",           label: "Wasted",          icon: "trash",             tone: "out" },
  { key: "transferred_out",  label: "Transfer out",    icon: "log-out",           tone: "out" },
  { key: "adjustment",       label: "Adjustment",      icon: "options",           tone: "info" },
  { key: "closing",          label: "Closing count",   icon: "checkmark-done",    tone: "info" },
];

const COUNT_TYPES: MovementType[] = ["adjustment", "closing"];
const OUT_TYPES: MovementType[] = ["used", "damaged", "wasted", "transferred_out"];

export default function NewMovement() {
  const { itemId } = useLocalSearchParams<{ itemId?: string }>();
  const toast = useToast();

  const [items, setItems] = useState<Item[]>([]);
  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [type, setType] = useState<MovementType>("used");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const list = await api.get<Item[]>("/items");
      setItems(list);
      if (itemId) {
        const found = list.find((i) => i.id === itemId);
        if (found) setSelectedItem(found);
      }
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    if (!search.trim()) return items.slice(0, 20);
    const q = search.toLowerCase();
    return items.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 20);
  }, [items, search]);

  const submit = async () => {
    if (!selectedItem) return toast.show("Pick an item", "error");
    const qty = parseFloat(quantity);
    const isCount = COUNT_TYPES.includes(type);
    if (Number.isNaN(qty) || qty < 0 || (!isCount && qty <= 0)) {
      return toast.show(isCount ? "Count must be 0 or more" : "Quantity must be > 0", "error");
    }
    if (OUT_TYPES.includes(type) && qty > selectedItem.current_stock) {
      return toast.show("Stock cannot become negative", "error");
    }

    setSaving(true);
    try {
      await api.post("/movements", {
        item_id: selectedItem.id,
        type,
        quantity: qty,
        note: note.trim() || null,
      });
      const updated = await api.get<Item>(`/items/${selectedItem.id}`);
      emitInventoryItem(updated);
      toast.show("Stock updated successfully.", "success");
      router.back();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Failed", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Record movement" />
      <Loading />
    </SafeAreaView>
  );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Record movement" subtitle="Stock" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {/* Item picker */}
          {selectedItem ? (
            <TouchableOpacity onPress={() => setSelectedItem(null)} style={styles.selected} testID="selected-item">
              <View style={{ flex: 1 }}>
                <Text style={typography.overline}>Item</Text>
                <Text style={[typography.h3, { marginTop: 2 }]}>{selectedItem.name}</Text>
                <Text style={typography.small}>{selectedItem.current_stock} {selectedItem.unit} on hand</Text>
              </View>
              <Ionicons name="close-circle" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          ) : (
            <>
              <Text style={styles.label}>Pick an item</Text>
              <View style={styles.searchWrap}>
                <Ionicons name="search" size={18} color={colors.textMuted} />
                <TextInput
                  placeholder="Search items…"
                  placeholderTextColor={colors.textSubtle}
                  value={search}
                  onChangeText={setSearch}
                  style={styles.searchInput}
                  testID="movement-search"
                />
              </View>
              <View style={{ marginTop: 10, gap: 8 }}>
                {filtered.map((i) => (
                  <TouchableOpacity
                    key={i.id}
                    onPress={() => setSelectedItem(i)}
                    style={styles.itemPick}
                    testID={`pick-item-${i.id}`}
                  >
                    <View style={styles.itemThumb}><Ionicons name="cube" size={18} color={colors.primary} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={typography.body} numberOfLines={1}>{i.name}</Text>
                      <Text style={typography.tiny}>{i.current_stock} {i.unit}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                ))}
                {filtered.length === 0 && (
                  <Text style={[typography.small, { textAlign: "center", padding: 16 }]}>No items found.</Text>
                )}
              </View>
            </>
          )}

          {selectedItem && (
            <>
              <Text style={[styles.label, { marginTop: 20 }]}>Movement type</Text>
              <View style={styles.typeGrid}>
                {TYPES.map((t) => (
                  <Pressable
                    key={t.key}
                    onPress={() => setType(t.key)}
                    style={[styles.typeCell, type === t.key && styles.typeCellOn]}
                    testID={`type-${t.key}`}
                  >
                    <View style={[styles.typeIcon, {
                      backgroundColor: type === t.key ? "#fff" : (t.tone === "in" ? "#E8F1EC" : t.tone === "out" ? "#FDECEE" : colors.secondary),
                    }]}>
                      <Ionicons
                        name={t.icon}
                        size={18}
                        color={t.tone === "in" ? colors.success : t.tone === "out" ? colors.danger : colors.primary}
                      />
                    </View>
                    <Text style={[styles.typeLabel, type === t.key && { color: "#fff" }]}>{t.label}</Text>
                  </Pressable>
                ))}
              </View>

              <View style={{ marginTop: 20 }}>
                <Field
                  label={`${COUNT_TYPES.includes(type) ? "Physical count" : "Quantity"} (${selectedItem.unit})`}
                  keyboardType="decimal-pad"
                  value={quantity}
                  onChangeText={setQuantity}
                  placeholder="0"
                  testID="movement-quantity"
                />
                <Field
                  label="Note (optional)"
                  value={note}
                  onChangeText={setNote}
                  placeholder="e.g. Delivery from supplier"
                  testID="movement-note"
                />
              </View>

              <Button title="Save movement" icon="checkmark" onPress={submit} loading={saving} testID="submit-movement" />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "700", color: colors.text, marginBottom: 8 },
  searchWrap: {
    height: 46, flexDirection: "row", alignItems: "center",
    backgroundColor: colors.surface, borderRadius: radii.md,
    borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 },
  itemPick: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.surface, borderRadius: radii.md,
    borderWidth: 1, borderColor: colors.border, padding: 12,
  },
  itemThumb: {
    width: 40, height: 40, borderRadius: 10,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  selected: {
    flexDirection: "row", alignItems: "center", padding: 16, gap: 12,
    backgroundColor: colors.secondary, borderRadius: radii.lg,
    borderWidth: 1, borderColor: colors.border,
  },
  typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  typeCell: {
    width: "31%", minWidth: 100, padding: 12,
    borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, alignItems: "center", gap: 8,
  },
  typeCellOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  typeIcon: {
    width: 34, height: 34, borderRadius: 10,
    alignItems: "center", justifyContent: "center",
  },
  typeLabel: { fontSize: 12, fontWeight: "700", color: colors.text, textAlign: "center" },
});
