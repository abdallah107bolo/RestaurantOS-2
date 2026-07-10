import { useCallback, useMemo, useState } from "react";
import {
  KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, StaffItem, StaffSubmission, StaffSubmissionType } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/components/toast";
import { Button, Empty, Field, Loading } from "@/src/components/ui";
import { colors, radii, spacing, typography } from "@/src/theme";

const FLOW_META: Record<StaffSubmissionType, {
  title: string;
  label: string;
  quantityLabel: string;
  notePlaceholder: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = {
  stock_request: {
    title: "Request stock",
    label: "Requested quantity",
    quantityLabel: "Quantity needed",
    notePlaceholder: "e.g. Prep station needs more before dinner rush",
    icon: "add-circle-outline",
  },
  stock_count: {
    title: "Stock count",
    label: "Actual count",
    quantityLabel: "Actual counted quantity",
    notePlaceholder: "Optional opening or closing count note",
    icon: "calculator-outline",
  },
  sold_used: {
    title: "Record sold/used",
    label: "Quantity sold/used",
    quantityLabel: "Quantity sold/used",
    notePlaceholder: "e.g. Sold during lunch service or used for prep",
    icon: "restaurant-outline",
  },
  waste_report: {
    title: "Report waste",
    label: "Waste quantity",
    quantityLabel: "Wasted or damaged quantity",
    notePlaceholder: "e.g. Dropped case, expired batch, damaged delivery",
    icon: "trash-outline",
  },
};

const REASONS: Record<StaffSubmissionType, string[]> = {
  stock_request: ["Low prep stock", "Rush demand", "Manager request"],
  stock_count: ["Opening count", "Closing count"],
  sold_used: ["Sold during service", "Used in prep", "Staff meal"],
  waste_report: ["Damaged", "Expired", "Spillage"],
};

export default function StaffScreen() {
  const { signOut } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState<StaffSubmissionType>("stock_request");
  const [items, setItems] = useState<StaffItem[]>([]);
  const [submissions, setSubmissions] = useState<StaffSubmission[]>([]);
  const [selectedItem, setSelectedItem] = useState<StaffItem | null>(null);
  const [search, setSearch] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [it, mine] = await Promise.all([
        api.get<StaffItem[]>("/items"),
        api.get<StaffSubmission[]>("/staff-submissions/mine"),
      ]);
      setItems(it);
      setSubmissions(mine);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Unable to load staff workspace", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!search.trim()) return items.slice(0, 20);
    const q = search.toLowerCase();
    return items.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 20);
  }, [items, search]);

  const submit = async () => {
    if (!selectedItem) return toast.show("Pick an item", "error");
    const qty = parseFloat(quantity);
    if (!qty || qty <= 0) return toast.show("Quantity must be greater than 0", "error");

    setSaving(true);
    try {
      const created = await api.post<StaffSubmission>("/staff-submissions", {
        item_id: selectedItem.id,
        type: mode,
        quantity: qty,
        reason: reason.trim() || null,
        note: note.trim() || null,
      });
      setSubmissions((list) => [created, ...list]);
      setSelectedItem(null);
      setSearch("");
      setQuantity("");
      setReason("");
      setNote("");
      toast.show("Submitted for manager approval", "success");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Submission failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const meta = FLOW_META[mode];

  if (loading) {
    return (
      <SafeAreaView edges={["top"]} style={styles.safe}>
        <Loading label="Loading staff workspace..." />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={styles.wrap}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.accent]} />}
        >
          <View style={styles.header}>
            <View style={styles.iconWrap}>
              <Ionicons name="clipboard-outline" size={28} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={typography.overline}>Staff workspace</Text>
              <Text style={typography.h2}>Submissions</Text>
              <Text style={[typography.small, styles.copy]}>Send stock activity to your manager for approval.</Text>
            </View>
          </View>

          <View style={styles.modeRow}>
            {(Object.keys(FLOW_META) as StaffSubmissionType[]).map((key) => (
              <Pressable
                key={key}
                onPress={() => { setMode(key); setReason(""); setQuantity(""); setNote(""); }}
                style={[styles.modeBtn, mode === key && styles.modeBtnOn]}
                testID={`staff-mode-${key}`}
              >
                <Ionicons name={FLOW_META[key].icon} size={16} color={mode === key ? "#fff" : colors.primary} />
                <Text style={[styles.modeTxt, mode === key && { color: "#fff" }]}>{FLOW_META[key].title}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.panel}>
            <Text style={[typography.h3, { marginBottom: 12 }]}>{meta.title}</Text>

            {selectedItem ? (
              <TouchableOpacity onPress={() => setSelectedItem(null)} style={styles.selected} activeOpacity={0.85}>
                <View style={{ flex: 1 }}>
                  <Text style={typography.overline}>Selected item</Text>
                  <Text style={[typography.h4, { marginTop: 2 }]}>{selectedItem.name}</Text>
                  <Text style={typography.small}>
                    {selectedItem.current_stock} {selectedItem.unit} on hand
                    {selectedItem.branch_name ? ` - ${selectedItem.branch_name}` : ""}
                  </Text>
                </View>
                {selectedItem.low_stock ? <StatusPill label="Low stock" danger /> : <StatusPill label="In stock" />}
              </TouchableOpacity>
            ) : (
              <>
                <Text style={styles.label}>Pick an item</Text>
                <View style={styles.searchWrap}>
                  <Ionicons name="search" size={18} color={colors.textMuted} />
                  <TextInput
                    placeholder="Search operational inventory..."
                    placeholderTextColor={colors.textSubtle}
                    value={search}
                    onChangeText={setSearch}
                    style={styles.searchInput}
                    testID="staff-item-search"
                  />
                </View>
                <View style={{ marginTop: 10, gap: 8 }}>
                  {filtered.map((item) => (
                    <TouchableOpacity key={item.id} onPress={() => setSelectedItem(item)} style={styles.itemRow} activeOpacity={0.85}>
                      <View style={styles.itemIcon}><Ionicons name="cube-outline" size={18} color={colors.primary} /></View>
                      <View style={{ flex: 1 }}>
                        <Text style={typography.body} numberOfLines={1}>{item.name}</Text>
                        <Text style={typography.tiny}>
                          {item.current_stock} {item.unit}{item.branch_name ? ` - ${item.branch_name}` : ""}
                        </Text>
                      </View>
                      {item.low_stock ? <StatusPill label="Low" danger /> : null}
                    </TouchableOpacity>
                  ))}
                  {filtered.length === 0 ? <Text style={[typography.small, { textAlign: "center", padding: 16 }]}>No items found.</Text> : null}
                </View>
              </>
            )}

            {selectedItem ? (
              <View style={{ marginTop: 18 }}>
                <Field
                  label={`${meta.quantityLabel} (${selectedItem.unit})`}
                  keyboardType="decimal-pad"
                  value={quantity}
                  onChangeText={setQuantity}
                  placeholder="0"
                  testID="staff-submission-quantity"
                />

                <Text style={styles.label}>Reason</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
                  {REASONS[mode].map((r) => (
                    <Pressable key={r} onPress={() => setReason(r)} style={[styles.reasonChip, reason === r && styles.reasonChipOn]}>
                      <Text style={[styles.reasonTxt, reason === r && { color: "#fff" }]}>{r}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <Field label="Custom reason" value={reason} onChangeText={setReason} placeholder="Type or choose a reason" />
                <Field label="Note" value={note} onChangeText={setNote} placeholder={meta.notePlaceholder} multiline />
                <Button title="Submit for approval" icon="paper-plane" onPress={submit} loading={saving} testID="submit-staff-submission" />
              </View>
            ) : null}
          </View>

          <View style={styles.notice}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.accent} />
            <Text style={[typography.small, { flex: 1 }]}>Submissions stay pending until a manager reviews them. Inventory is not updated here.</Text>
          </View>

          <View style={{ marginTop: spacing.xl }}>
            <Text style={[typography.overline, { marginBottom: 8 }]}>Recent submissions</Text>
            {submissions.length === 0 ? (
              <View style={styles.emptyBox}>
                <Empty icon="file-tray-outline" title="No submissions yet" description="Requests, counts, sold/used records, and waste reports you submit will appear here." />
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {submissions.slice(0, 6).map((s) => (
                  <View key={s.id} style={styles.submissionRow}>
                    <View style={styles.itemIcon}><Ionicons name={FLOW_META[s.type].icon} size={17} color={colors.primary} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={typography.body} numberOfLines={1}>{s.item_name}</Text>
                      <Text style={typography.tiny}>{FLOW_META[s.type].label}: {s.quantity} {s.unit} - system {s.system_quantity}</Text>
                    </View>
                    <StatusPill label={s.status} />
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={styles.tasks}>
            <Ionicons name="checkbox-outline" size={20} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={typography.h4}>Assigned tasks</Text>
              <Text style={[typography.small, { marginTop: 4 }]}>Task data is not connected yet. Shift tasks will appear here when the manager workflow is added.</Text>
            </View>
          </View>

          <TouchableOpacity onPress={signOut} style={styles.signOutBtn} testID="staff-signout-button" activeOpacity={0.85}>
            <Ionicons name="log-out-outline" size={18} color={colors.danger} />
            <Text style={styles.signOutTxt}>Sign out</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const StatusPill: React.FC<{ label: string; danger?: boolean }> = ({ label, danger }) => (
  <View style={[styles.statusPill, danger && { backgroundColor: "#FEE2E2" }]}>
    <Text style={[styles.statusTxt, danger && { color: colors.danger }]}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  wrap: { padding: spacing.lg, paddingBottom: 40 },
  header: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: spacing.xl },
  iconWrap: {
    width: 64, height: 64, borderRadius: 18,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  copy: { marginTop: 6, maxWidth: 300 },
  modeRow: { flexDirection: "row", gap: 8, marginBottom: spacing.lg },
  modeBtn: {
    flex: 1, minHeight: 58, borderRadius: radii.lg,
    borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center", justifyContent: "center",
    paddingHorizontal: 8, gap: 4,
  },
  modeBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  modeTxt: { fontSize: 10, fontWeight: "800", color: colors.text, textAlign: "center" },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  label: { fontSize: 13, fontWeight: "700", color: colors.text, marginBottom: 8 },
  searchWrap: {
    height: 46, flexDirection: "row", alignItems: "center",
    backgroundColor: colors.surfaceMuted, borderRadius: radii.md,
    borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 },
  selected: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.secondary,
    borderRadius: radii.lg,
    borderWidth: 1, borderColor: colors.border,
    padding: 14,
  },
  itemRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1, borderColor: colors.border,
    padding: 12,
  },
  itemIcon: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  reasonChip: {
    paddingHorizontal: 12, height: 34, borderRadius: radii.pill,
    borderWidth: 1, borderColor: colors.border,
    alignItems: "center", justifyContent: "center",
    backgroundColor: colors.surface,
  },
  reasonChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  reasonTxt: { fontSize: 12, fontWeight: "700", color: colors.text },
  notice: {
    marginTop: spacing.lg,
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: colors.accentSoft,
    borderColor: "#A7F3D0",
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 14,
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  submissionRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  statusPill: {
    backgroundColor: colors.secondary,
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  statusTxt: { fontSize: 10, fontWeight: "800", color: colors.primary, textTransform: "uppercase" },
  tasks: {
    marginTop: spacing.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  signOutBtn: {
    marginTop: spacing.xl,
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingHorizontal: 18, paddingVertical: 12, gap: 8,
    borderWidth: 1, borderColor: "#FECACA",
    borderRadius: radii.lg,
    backgroundColor: "#FEE2E2",
  },
  signOutTxt: { color: colors.danger, fontWeight: "800", fontSize: 15 },
});
