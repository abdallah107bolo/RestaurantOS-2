import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { api, AuditLog } from "@/src/api";
import { Empty, Loading } from "@/src/components/ui";
import { StackHeader } from "@/src/components/header";
import { colors, radii, spacing, typography } from "@/src/theme";

export default function AuditLogScreen() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLogs(await api.get<AuditLog[]>("/audit-logs?limit=200"));
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="Audit log" subtitle="Every action" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        {loading ? <Loading /> : logs.length === 0 ? (
          <Empty icon="document-text-outline" title="No activity yet" description="Every add, edit and movement is recorded here." />
        ) : (
          <View style={{ gap: 10 }}>
            {logs.map((l) => (
              <View key={l.id} style={styles.row} testID={`log-${l.id}`}>
                <View style={styles.icon}><Ionicons name={iconFor(l.action)} size={16} color={colors.primary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={typography.body} numberOfLines={2}>{describe(l)}</Text>
                  <Text style={typography.tiny}>{l.user_name} • {new Date(l.created_at).toLocaleString()}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function iconFor(action: string): keyof typeof Ionicons.glyphMap {
  if (action.startsWith("movement.")) return "swap-horizontal";
  if (action.startsWith("item")) return "cube";
  if (action.startsWith("branch")) return "business";
  if (action.startsWith("user")) return "person-add";
  return "pulse";
}
function describe(l: AuditLog): string {
  const m = l.meta as Record<string, unknown>;
  const name = (m.name as string) || (m.item_name as string) || "";
  const qty = m.quantity as number | undefined;
  if (l.action.startsWith("movement.")) {
    const t = l.action.split(".")[1].replace("_", " ");
    return `${t}: ${name}${qty !== undefined ? ` (${qty})` : ""}`;
  }
  if (l.action === "item.create") return `Added item “${name}”`;
  if (l.action === "item.update") return `Updated item ${name ? `“${name}”` : ""}`;
  if (l.action === "branch.create") return `Created branch “${name}”`;
  if (l.action === "branch.delete") return `Deleted a branch`;
  if (l.action === "user.invite") return `Invited a ${(m.role as string) || "team member"}`;
  return l.action;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.surface, padding: 12,
    borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
  },
  icon: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
});
