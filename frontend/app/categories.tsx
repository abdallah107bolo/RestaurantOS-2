import { useCallback, useState } from "react";
import {
  KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, Category } from "@/src/api";
import { useToast } from "@/src/components/toast";
import { Button, Empty, Field, Loading } from "@/src/components/ui";
import { StackHeader } from "@/src/components/header";
import { colors, radii, spacing, typography } from "@/src/theme";

export default function CategoriesScreen() {
  const toast = useToast();
  const [cats, setCats] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setCats(await api.get<Category[]>("/categories"));
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const add = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const c = await api.post<Category>("/categories", { name: name.trim() });
      setCats((list) => [...list, c].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const del = async (id: string) => {
    try {
      await api.del(`/categories/${id}`);
      setCats((list) => list.filter((c) => c.id !== id));
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Failed", "error");
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Categories" subtitle="Organise" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
          <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <Field
                label="New category"
                placeholder="e.g. Beverages"
                value={name}
                onChangeText={setName}
                testID="new-category-input"
              />
            </View>
            <View style={{ marginBottom: 12 }}>
              <Button title="Add" onPress={add} loading={saving} fullWidth={false} testID="add-category-button" />
            </View>
          </View>

          {loading ? <Loading /> : cats.length === 0 ? (
            <Empty icon="pricetags-outline" title="No categories yet" description="Add categories to keep your inventory tidy." />
          ) : (
            <View style={{ gap: 8 }}>
              {cats.map((c) => (
                <View key={c.id} style={styles.row} testID={`category-${c.id}`}>
                  <View style={[styles.dot, { backgroundColor: c.color || colors.accent }]} />
                  <Text style={[typography.body, { flex: 1 }]}>{c.name}</Text>
                  <TouchableOpacity onPress={() => del(c.id)} style={styles.delBtn} testID={`delete-category-${c.id}`}>
                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.surface, padding: 14,
    borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  delBtn: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: "#FDECEE",
    alignItems: "center", justifyContent: "center",
  },
});
