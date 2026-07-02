import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

import { api, Branch, User } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radii, shadow, spacing, typography } from "@/src/theme";
import { Card } from "@/src/components/ui";
import { Logo } from "@/src/components/logo";
import { titleCase } from "@/src/utils/format";

export default function MoreScreen() {
  const { user, restaurant, signOut } = useAuth();
  const isStaff = user?.role === "staff";
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staffCount, setStaffCount] = useState<number>(0);
  const [createdAt, setCreatedAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [br, me] = await Promise.all([
        api.get<Branch[]>("/branches"),
        api.get<{ user: User; restaurant: { created_at?: string } }>("/auth/me"),
      ]);
      setBranches(br);
      setCreatedAt(me.restaurant?.created_at || null);
      if (!isStaff) {
        try {
          const users = await api.get<User[]>("/users");
          setStaffCount(users.length);
        } catch { setStaffCount(0); }
      }
    } catch { /* silent */ }
  }, [isStaff]);

  useEffect(() => { load(); }, [load]);

  const businessDate = createdAt
    ? new Date(createdAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })
    : "—";

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
        {/* Business hero card */}
        <View style={styles.hero}>
          <LinearGradient
            colors={["#0F172A", "#1E293B"]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.heroTop}>
            <Logo size={56} variant="light" />
            <View style={styles.planPill}>
              <View style={styles.livePulse} />
              <Text style={styles.planTxt}>Enterprise</Text>
            </View>
          </View>
          <Text style={styles.bizName} numberOfLines={2}>{restaurant?.name || "Your restaurant"}</Text>
          <Text style={styles.bizMeta}>{restaurant?.currency} · Owned by {titleCase(user?.full_name || "")}</Text>

          {!isStaff && (
            <View style={styles.heroGrid}>
              <HeroStat label="Branches" value={String(branches.length)} icon="business-outline" />
              <View style={styles.heroDivider} />
              <HeroStat label="Team" value={String(staffCount)} icon="people-outline" />
              <View style={styles.heroDivider} />
              <HeroStat label="Currency" value={restaurant?.currency || "—"} icon="cash-outline" />
            </View>
          )}
        </View>

        {/* Business profile card */}
        <Card style={{ marginTop: spacing.lg, padding: 18 }}>
          <Text style={[typography.overline, { color: colors.accent }]}>Business profile</Text>
          <View style={styles.profileGrid}>
            <ProfileRow icon="person-outline" label="Owner" value={titleCase(user?.full_name || "")} />
            <ProfileRow icon="mail-outline" label="Email" value={user?.email || "—"} />
            <ProfileRow icon="shield-checkmark-outline" label="Role" value={titleCase(user?.role || "")} />
            <ProfileRow icon="calendar-outline" label="Business created" value={businessDate} />
            <ProfileRow icon="server-outline" label="App version" value="v1.0 Enterprise" />
          </View>
        </Card>

        <View style={{ height: spacing.lg }} />

        {!isStaff && (
          <>
            <MenuRow icon="people-outline" label="Team" description="Managers, staff and permissions" onPress={() => router.push("/team")} testID="menu-team" />
            <MenuRow icon="pricetags-outline" label="Categories" description="Organise your inventory" onPress={() => router.push("/categories")} testID="menu-categories" />
            <MenuRow icon="document-text-outline" label="Audit log" description="Every action, every branch" onPress={() => router.push("/audit-log")} testID="menu-audit" />
          </>
        )}
        <MenuRow icon="notifications-outline" label="Notifications" description="Low-stock and business alerts" onPress={() => router.push("/notifications")} testID="menu-notifications" />

        <View style={{ height: spacing.xl }} />

        <TouchableOpacity onPress={signOut} style={styles.signOutBtn} testID="signout-button" activeOpacity={0.85}>
          <Ionicons name="log-out-outline" size={18} color={colors.danger} />
          <Text style={styles.signOutTxt}>Sign out</Text>
        </TouchableOpacity>

        <Text style={styles.buildTxt}>RestaurantOS · The Operating System for Modern Restaurants.</Text>
        <Text style={[styles.buildTxt, { marginTop: 2, color: colors.textSubtle }]}>v1.0 Enterprise · Made with care.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const HeroStat: React.FC<{
  label: string; value: string; icon: keyof typeof Ionicons.glyphMap;
}> = ({ label, value, icon }) => (
  <View style={styles.heroStat}>
    <View style={styles.heroStatIcon}><Ionicons name={icon} size={12} color="#94A3B8" /></View>
    <Text style={styles.heroStatLabel}>{label}</Text>
    <Text style={styles.heroStatValue} numberOfLines={1}>{value}</Text>
  </View>
);

const ProfileRow: React.FC<{
  icon: keyof typeof Ionicons.glyphMap; label: string; value: string;
}> = ({ icon, label, value }) => (
  <View style={styles.profileRow}>
    <View style={styles.profileIcon}><Ionicons name={icon} size={14} color={colors.primary} /></View>
    <View style={{ flex: 1 }}>
      <Text style={styles.profileLabel}>{label}</Text>
      <Text style={styles.profileValue} numberOfLines={1}>{value}</Text>
    </View>
  </View>
);

const MenuRow: React.FC<{
  icon: keyof typeof Ionicons.glyphMap; label: string;
  description: string; onPress: () => void; testID?: string;
}> = ({ icon, label, description, onPress, testID }) => (
  <TouchableOpacity onPress={onPress} style={styles.menuRow} testID={testID} activeOpacity={0.85}>
    <View style={styles.menuIcon}><Ionicons name={icon} size={18} color={colors.primary} /></View>
    <View style={{ flex: 1 }}>
      <Text style={typography.h4}>{label}</Text>
      <Text style={typography.small} numberOfLines={1}>{description}</Text>
    </View>
    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  hero: {
    borderRadius: 24, overflow: "hidden",
    padding: 20, ...shadow.card,
  },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  planPill: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "rgba(16,185,129,0.15)",
    borderColor: "rgba(16,185,129,0.4)",
    borderWidth: 1,
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 999,
  },
  livePulse: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  planTxt: { color: "#fff", fontSize: 10, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" },
  bizName: { color: "#fff", fontSize: 24, fontWeight: "800", letterSpacing: -0.6, marginTop: 22 },
  bizMeta: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: "600", marginTop: 4 },
  heroGrid: {
    flexDirection: "row", alignItems: "center",
    marginTop: 20, paddingTop: 16,
    borderTopColor: "rgba(255,255,255,0.08)", borderTopWidth: 1,
  },
  heroStat: { flex: 1, alignItems: "flex-start" },
  heroStatIcon: {
    width: 22, height: 22, borderRadius: 6,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center", justifyContent: "center",
  },
  heroStatLabel: { color: "#94A3B8", fontSize: 9, fontWeight: "700", letterSpacing: 1, marginTop: 6, textTransform: "uppercase" },
  heroStatValue: { color: "#fff", fontSize: 16, fontWeight: "800", marginTop: 2 },
  heroDivider: { width: 1, height: 36, backgroundColor: "rgba(255,255,255,0.08)" },

  profileGrid: { marginTop: 8, gap: 4 },
  profileRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider,
  },
  profileIcon: {
    width: 30, height: 30, borderRadius: 8,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center", justifyContent: "center",
  },
  profileLabel: { fontSize: 10, fontWeight: "700", color: colors.textMuted, letterSpacing: 0.8, textTransform: "uppercase" },
  profileValue: { fontSize: 14, fontWeight: "700", color: colors.text, marginTop: 2 },

  menuRow: {
    flexDirection: "row", alignItems: "center", gap: 14,
    backgroundColor: colors.surface, padding: 16,
    borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border,
    marginBottom: 10, ...shadow.card,
  },
  menuIcon: {
    width: 42, height: 42, borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center", justifyContent: "center",
  },
  signOutBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    padding: 14, gap: 8,
    borderWidth: 1, borderColor: "#FECACA", borderRadius: radii.lg,
    backgroundColor: "#FEE2E2",
  },
  signOutTxt: { color: colors.danger, fontWeight: "800", fontSize: 15 },
  buildTxt: { textAlign: "center", marginTop: 24, color: colors.textMuted, fontSize: 11, fontWeight: "600" },
});
