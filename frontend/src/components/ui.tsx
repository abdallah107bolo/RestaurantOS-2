// Reusable UI primitives — buttons, cards, chips, empty states.
import React from "react";
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput,
  TextInputProps, TouchableOpacity, View, ViewProps,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radii, shadow, spacing, typography } from "@/src/theme";

// ------------ Card
export const Card: React.FC<ViewProps & { padding?: number }> = ({ style, padding = 16, children, ...rest }) => (
  <View style={[styles.card, { padding }, style]} {...rest}>
    {children}
  </View>
);

// ------------ Button
type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "accent";
export const Button: React.FC<{
  title: string;
  onPress: () => void;
  variant?: BtnVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  testID?: string;
  fullWidth?: boolean;
}> = ({ title, onPress, variant = "primary", disabled, loading, icon, testID, fullWidth = true }) => {
  const paletteMap: Record<BtnVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: colors.primary, fg: "#fff" },
    accent: { bg: colors.accent, fg: "#fff" },
    secondary: { bg: colors.secondary, fg: colors.primary },
    ghost: { bg: "transparent", fg: colors.primary, border: colors.border },
    danger: { bg: colors.danger, fg: "#fff" },
  };
  const p = paletteMap[variant];
  return (
    <TouchableOpacity
      testID={testID}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      style={[
        styles.btn,
        { backgroundColor: p.bg, borderWidth: p.border ? 1 : 0, borderColor: p.border },
        !fullWidth && { alignSelf: "flex-start", paddingHorizontal: 20 },
        (disabled || loading) && { opacity: 0.6 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={p.fg} style={{ marginRight: 8 }} />}
          <Text style={[styles.btnTxt, { color: p.fg }]}>{title}</Text>
        </>
      )}
    </TouchableOpacity>
  );
};

// ------------ Text input
export const Field: React.FC<
  TextInputProps & { label?: string; error?: string | null; icon?: keyof typeof Ionicons.glyphMap }
> = ({ label, error, style, icon, testID, ...rest }) => (
  <View style={{ marginBottom: spacing.md }}>
    {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
    <View style={[styles.fieldWrap, error ? { borderColor: colors.danger } : null]}>
      {icon ? <Ionicons name={icon} size={18} color={colors.textMuted} style={{ marginRight: 8 }} /> : null}
      <TextInput
        testID={testID}
        placeholderTextColor={colors.textSubtle}
        style={[styles.fieldInput, style]}
        {...rest}
      />
    </View>
    {error ? <Text style={styles.fieldErr}>{error}</Text> : null}
  </View>
);

// ------------ Chip (horizontal filter)
export const Chip: React.FC<{
  label: string; active?: boolean; onPress?: () => void; testID?: string;
}> = ({ label, active, onPress, testID }) => (
  <Pressable
    testID={testID}
    onPress={onPress}
    style={({ pressed }) => [
      styles.chip,
      active && { backgroundColor: colors.primary, borderColor: colors.primary },
      pressed && { opacity: 0.8 },
    ]}
  >
    <Text style={[styles.chipTxt, active && { color: "#fff" }]}>{label}</Text>
  </Pressable>
);

// ------------ Section header
export const SectionHeader: React.FC<{ title: string; action?: React.ReactNode; overline?: string }> = ({ title, action, overline }) => (
  <View style={styles.sectionHeader}>
    <View>
      {overline ? <Text style={typography.overline}>{overline}</Text> : null}
      <Text style={typography.h3}>{title}</Text>
    </View>
    {action}
  </View>
);

// ------------ Badge
export const Badge: React.FC<{ label: string; tone?: "danger" | "success" | "warning" | "muted" }> = ({ label, tone = "muted" }) => {
  const map = {
    danger: { bg: "#FDECEE", fg: colors.danger },
    success: { bg: "#E8F1EC", fg: "#4E8B72" },
    warning: { bg: "#FDEEDA", fg: "#B26E27" },
    muted: { bg: colors.secondary, fg: colors.primary },
  } as const;
  const p = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: p.bg }]}>
      <Text style={[styles.badgeTxt, { color: p.fg }]}>{label}</Text>
    </View>
  );
};

// ------------ Empty state
export const Empty: React.FC<{ icon?: keyof typeof Ionicons.glyphMap; title: string; description?: string; action?: React.ReactNode }> = ({ icon = "cube-outline", title, description, action }) => (
  <View style={styles.empty}>
    <View style={styles.emptyIconWrap}>
      <Ionicons name={icon} size={30} color={colors.primary} />
    </View>
    <Text style={[typography.h3, { marginTop: 12, textAlign: "center" }]}>{title}</Text>
    {description ? <Text style={[typography.small, { textAlign: "center", marginTop: 6, maxWidth: 260 }]}>{description}</Text> : null}
    {action ? <View style={{ marginTop: 16 }}>{action}</View> : null}
  </View>
);

// ------------ Loading centered
export const Loading: React.FC<{ label?: string }> = ({ label }) => (
  <View style={styles.loading}>
    <ActivityIndicator color={colors.primary} />
    {label ? <Text style={[typography.small, { marginTop: 8 }]}>{label}</Text> : null}
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  btn: {
    borderRadius: radii.lg,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  btnTxt: { fontSize: 15, fontWeight: "700", letterSpacing: 0.2 },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 6,
    letterSpacing: 0.2,
  },
  fieldWrap: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  fieldInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 },
  fieldErr: { color: colors.danger, fontSize: 12, marginTop: 4, fontWeight: "600" },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    flexShrink: 0,
  },
  chipTxt: { fontSize: 13, fontWeight: "700", color: colors.text },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    alignSelf: "flex-start",
  },
  badgeTxt: { fontSize: 11, fontWeight: "800", letterSpacing: 0.4, textTransform: "uppercase" },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
  },
  emptyIconWrap: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  loading: { padding: 32, alignItems: "center", justifyContent: "center" },
});
