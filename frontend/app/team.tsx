import { useCallback, useMemo, useState } from "react";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, Branch, User } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useToast } from "@/src/components/toast";
import { Button, Empty, Field, Loading } from "@/src/components/ui";
import { StackHeader } from "@/src/components/header";
import { colors, radii, spacing, typography } from "@/src/theme";

const ROLE_LABEL: Record<string, string> = { owner: "Owner", manager: "Manager", staff: "Staff" };
const ROLE_COLOR: Record<string, string> = { owner: colors.accent, manager: colors.primary, staff: colors.success };

export default function TeamScreen() {
  const { user: me } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"manager" | "staff">("staff");
  const [branchId, setBranchId] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [u, b] = await Promise.all([
        api.get<User[]>("/users"),
        api.get<Branch[]>("/branches"),
      ]);
      setUsers(u); setBranches(b);
      if (!branchId && b[0]) setBranchId(b[0].id);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Load failed", "error");
    } finally {
      setLoading(false);
    }
  }, [branchId, toast]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const branchMap = useMemo(() => Object.fromEntries(branches.map((b) => [b.id, b])), [branches]);

  const invite = async () => {
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      return toast.show("Fill all fields (6+ char pw)", "error");
    }
    setSaving(true);
    try {
      await api.post("/users", {
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        branch_id: branchId,
      });
      toast.show(`Invited ${fullName}`, "success");
      setModalOpen(false);
      setFullName(""); setEmail(""); setPassword(""); setRole("staff");
      await load();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Invite failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const removeUser = async (u: User) => {
    try {
      await api.del(`/users/${u.id}`);
      toast.show("Removed", "success");
      setUsers((list) => list.filter((x) => x.id !== u.id));
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Failed", "error");
    }
  };

  if (loading) return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Team" />
      <Loading />
    </SafeAreaView>
  );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader
        title="Team"
        subtitle="Manage users"
        right={
          <TouchableOpacity onPress={() => setModalOpen(true)} style={styles.addBtn} testID="invite-user-button">
            <Ionicons name="person-add" size={18} color="#fff" />
          </TouchableOpacity>
        }
      />

      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        {users.length === 0 ? (
          <Empty icon="people-outline" title="No team members yet" description="Invite managers and staff to help run branches." />
        ) : (
          <View style={{ gap: 10 }}>
            {users.map((u) => (
              <View key={u.id} style={styles.userRow} testID={`user-row-${u.id}`}>
                <View style={[styles.avatar, { backgroundColor: ROLE_COLOR[u.role] }]}>
                  <Text style={styles.avatarTxt}>{u.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={typography.h4} numberOfLines={1}>{u.full_name}</Text>
                  <Text style={typography.small} numberOfLines={1}>{u.email}</Text>
                  <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
                    <View style={[styles.rolePill, { backgroundColor: ROLE_COLOR[u.role] + "22" }]}>
                      <Text style={[styles.rolePillTxt, { color: ROLE_COLOR[u.role] }]}>{ROLE_LABEL[u.role]}</Text>
                    </View>
                    {u.branch_id && branchMap[u.branch_id] ? (
                      <View style={[styles.rolePill, { backgroundColor: colors.secondary }]}>
                        <Text style={[styles.rolePillTxt, { color: colors.primary }]}>{branchMap[u.branch_id].name}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                {me?.role === "owner" && u.id !== me.id && (
                  <TouchableOpacity onPress={() => removeUser(u)} style={styles.removeBtn} testID={`remove-user-${u.id}`}>
                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View style={styles.modalCard}>
              <View style={styles.modalHandle} />
              <Text style={[typography.h3, { marginBottom: 4 }]}>Invite team member</Text>
              <Text style={[typography.small, { marginBottom: 20 }]}>They&apos;ll be able to sign in with the email + password you set.</Text>

              <Field label="Full name" value={fullName} onChangeText={setFullName} testID="invite-fullname" />
              <Field label="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} testID="invite-email" />
              <Field label="Temporary password" secureTextEntry value={password} onChangeText={setPassword} testID="invite-password" />

              {me?.role === "owner" && (
                <>
                  <Text style={styles.label}>Role</Text>
                  <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
                    {(["manager", "staff"] as const).map((r) => (
                      <Pressable key={r} onPress={() => setRole(r)} style={[styles.chip, role === r && styles.chipOn]} testID={`invite-role-${r}`}>
                        <Text style={[styles.chipTxt, role === r && { color: "#fff" }]}>{ROLE_LABEL[r]}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}

              <Text style={styles.label}>Branch</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 20 }}>
                {branches.map((b) => (
                  <Pressable key={b.id} onPress={() => setBranchId(b.id)} style={[styles.chip, branchId === b.id && styles.chipOn]}>
                    <Text style={[styles.chipTxt, branchId === b.id && { color: "#fff" }]}>{b.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button title="Cancel" variant="ghost" onPress={() => setModalOpen(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button title="Invite" onPress={invite} loading={saving} testID="submit-invite" />
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  addBtn: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
  },
  userRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.surface, padding: 12,
    borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: "center", justifyContent: "center",
  },
  avatarTxt: { color: "#fff", fontWeight: "800", fontSize: 15, letterSpacing: 0.5 },
  rolePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.pill },
  rolePillTxt: { fontSize: 10, fontWeight: "800", letterSpacing: 0.4, textTransform: "uppercase" },
  removeBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: "#FDECEE",
    alignItems: "center", justifyContent: "center",
  },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modalCard: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 20, paddingTop: 12, paddingBottom: 32,
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border,
    alignSelf: "center", marginBottom: 16,
  },
  label: { fontSize: 13, fontWeight: "700", color: colors.text, marginBottom: 8 },
  chip: {
    paddingHorizontal: 14, height: 36, borderRadius: radii.pill,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
    alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTxt: { fontSize: 13, fontWeight: "700", color: colors.text },
});
