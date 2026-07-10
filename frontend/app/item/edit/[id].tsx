// Simple edit item screen — reuses same form fields.
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";

import { api, Category, Item } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/components/toast";
import { Button, Field, Loading } from "@/src/components/ui";
import { StackHeader } from "@/src/components/header";
import { colors, radii, spacing, UNIT_OPTIONS } from "@/src/theme";
import { emitInventoryItem } from "@/src/inventory-sync";

export default function EditItem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { restaurant } = useAuth();
  const toast = useToast();
  const [item, setItem] = useState<Item | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [catId, setCatId] = useState<string | null>(null);
  const [unit, setUnit] = useState("pieces");
  const [cost, setCost] = useState("");
  const [sell, setSell] = useState("");
  const [supplier, setSupplier] = useState("");
  const [reorder, setReorder] = useState("");

  useEffect(() => {
    (async () => {
      if (!id) return;
      const [it, c] = await Promise.all([
        api.get<Item>(`/items/${id}`),
        api.get<Category[]>("/categories"),
      ]);
      setItem(it); setCats(c);
      setName(it.name); setCatId(it.category_id); setUnit(it.unit);
      setCost(String(it.cost_price)); setSell(String(it.selling_price));
      setSupplier(it.supplier || ""); setReorder(String(it.reorder_level));
    })();
  }, [id]);

  const submit = async () => {
    if (!item) return;
    if (!name.trim()) return toast.show("Name required", "error");
    setSaving(true);
    try {
      const updated = await api.patch<Item>(`/items/${item.id}`, {
        name: name.trim(),
        category_id: catId,
        unit,
        cost_price: parseFloat(cost) || 0,
        selling_price: parseFloat(sell) || 0,
        supplier: supplier.trim() || null,
        reorder_level: parseFloat(reorder) || 0,
      });
      emitInventoryItem(updated);
      toast.show("Updated", "success");
      router.back();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!item) return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Edit item" />
      <Loading />
    </SafeAreaView>
  );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Edit item" subtitle={item.name} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Field label="Name" value={name} onChangeText={setName} testID="edit-name" />

          <Text style={styles.label}>Unit</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
            {UNIT_OPTIONS.map((u) => (
              <Pressable key={u} onPress={() => setUnit(u)} style={[styles.chip, unit === u && styles.chipOn]}>
                <Text style={[styles.chipTxt, unit === u && { color: "#fff" }]}>{u}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {cats.length > 0 && (
            <>
              <Text style={styles.label}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
                <Pressable onPress={() => setCatId(null)} style={[styles.chip, catId === null && styles.chipOn]}>
                  <Text style={[styles.chipTxt, catId === null && { color: "#fff" }]}>None</Text>
                </Pressable>
                {cats.map((c) => (
                  <Pressable key={c.id} onPress={() => setCatId(c.id)} style={[styles.chip, catId === c.id && styles.chipOn]}>
                    <Text style={[styles.chipTxt, catId === c.id && { color: "#fff" }]}>{c.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}

          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label={`Cost (${restaurant?.currency})`} keyboardType="decimal-pad" value={cost} onChangeText={setCost} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={`Selling (${restaurant?.currency})`} keyboardType="decimal-pad" value={sell} onChangeText={setSell} />
            </View>
          </View>

          <Field label="Reorder level" keyboardType="decimal-pad" value={reorder} onChangeText={setReorder} />
          <Field label="Supplier" value={supplier} onChangeText={setSupplier} />

          <Button title="Save changes" onPress={submit} loading={saving} testID="submit-edit-item" />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "700", color: colors.text, marginBottom: 8 },
  chip: {
    paddingHorizontal: 14, height: 36, borderRadius: radii.pill,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
    alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTxt: { fontSize: 13, fontWeight: "700", color: colors.text },
});
