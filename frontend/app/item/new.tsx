import { useCallback, useState } from "react";
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import { api, Branch, Category, Item } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/components/toast";
import { Button, Field } from "@/src/components/ui";
import { StackHeader } from "@/src/components/header";
import { colors, radii, spacing, UNIT_OPTIONS } from "@/src/theme";
import { emitInventoryItem } from "@/src/inventory-sync";

export default function NewItem() {
  const { user, restaurant } = useAuth();
  const toast = useToast();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [cats, setCats] = useState<Category[]>([]);

  const [name, setName] = useState("");
  const [branchId, setBranchId] = useState<string>("");
  const [catId, setCatId] = useState<string | null>(null);
  const [unit, setUnit] = useState<string>("pieces");
  const [cost, setCost] = useState("");
  const [sell, setSell] = useState("");
  const [supplier, setSupplier] = useState("");
  const [reorder, setReorder] = useState("");
  const [opening, setOpening] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [b, c] = await Promise.all([
      api.get<Branch[]>("/branches"),
      api.get<Category[]>("/categories"),
    ]);
    setBranches(b); setCats(c);
    if (user?.role !== "owner" && user?.branch_id) setBranchId(user.branch_id);
    else if (b.length > 0) setBranchId(b[0].id);
  }, [user]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const submit = async () => {
    if (!name.trim()) return toast.show("Name required", "error");
    if (!branchId) return toast.show("Pick a branch", "error");
    setSaving(true);
    try {
      const item = await api.post<Item>("/items", {
        name: name.trim(),
        branch_id: branchId,
        category_id: catId,
        unit,
        cost_price: parseFloat(cost) || 0,
        selling_price: parseFloat(sell) || 0,
        supplier: supplier.trim() || null,
        reorder_level: parseFloat(reorder) || 0,
        opening_stock: parseFloat(opening) || 0,
      });
      emitInventoryItem(item);
      toast.show("Item added", "success");
      router.back();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Failed to add", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Add item" subtitle="Inventory" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Field
            label="Item name"
            placeholder="e.g. Tomatoes"
            value={name}
            onChangeText={setName}
            testID="item-name-input"
          />

          {branches.length > 1 && user?.role === "owner" && (
            <>
              <Text style={styles.label}>Branch</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
                {branches.map((b) => (
                  <Pressable
                    key={b.id} onPress={() => setBranchId(b.id)}
                    style={[styles.chip, branchId === b.id && styles.chipOn]}
                    testID={`branch-chip-${b.id}`}
                  >
                    <Text style={[styles.chipTxt, branchId === b.id && { color: "#fff" }]}>{b.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}

          <Text style={styles.label}>Unit</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
            {UNIT_OPTIONS.map((u) => (
              <Pressable key={u} onPress={() => setUnit(u)} style={[styles.chip, unit === u && styles.chipOn]} testID={`unit-${u}`}>
                <Text style={[styles.chipTxt, unit === u && { color: "#fff" }]}>{u}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {cats.length > 0 && (
            <>
              <Text style={styles.label}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
                <Pressable onPress={() => setCatId(null)} style={[styles.chip, catId === null && styles.chipOn]} testID="cat-none">
                  <Text style={[styles.chipTxt, catId === null && { color: "#fff" }]}>None</Text>
                </Pressable>
                {cats.map((c) => (
                  <Pressable key={c.id} onPress={() => setCatId(c.id)} style={[styles.chip, catId === c.id && styles.chipOn]} testID={`cat-${c.id}`}>
                    <Text style={[styles.chipTxt, catId === c.id && { color: "#fff" }]}>{c.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}

          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label={`Cost price (${restaurant?.currency})`} keyboardType="decimal-pad" value={cost} onChangeText={setCost} placeholder="0" testID="item-cost-input" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={`Selling (${restaurant?.currency})`} keyboardType="decimal-pad" value={sell} onChangeText={setSell} placeholder="0" testID="item-sell-input" />
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label="Opening stock" keyboardType="decimal-pad" value={opening} onChangeText={setOpening} placeholder="0" testID="item-opening-input" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Reorder at" keyboardType="decimal-pad" value={reorder} onChangeText={setReorder} placeholder="0" testID="item-reorder-input" />
            </View>
          </View>

          <Field label="Supplier (optional)" value={supplier} onChangeText={setSupplier} placeholder="Vendor name" testID="item-supplier-input" />

          <View style={{ height: spacing.md }} />
          <Button title="Add item" onPress={submit} loading={saving} testID="submit-new-item" />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "700", color: colors.text, marginBottom: 8, letterSpacing: 0.2 },
  chip: {
    paddingHorizontal: 14, height: 36, borderRadius: radii.pill,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
    alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTxt: { fontSize: 13, fontWeight: "700", color: colors.text },
});
