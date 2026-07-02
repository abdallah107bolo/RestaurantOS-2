import React from "react";
import { Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { BranchOperatingStatus, OperatingSchedule, SpecialOperatingDay, Weekday } from "@/src/api";
import { Button, Card } from "@/src/components/ui";
import { colors, radii, spacing, typography } from "@/src/theme";

export const WEEKDAYS: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

const DAY_LABELS: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

export const defaultOperatingSchedule = (): OperatingSchedule => WEEKDAYS.reduce((acc, day) => {
  acc[day] = { open: true, opens_at: "08:00", closes_at: "22:00" };
  return acc;
}, {} as OperatingSchedule);

export const normalizeOperatingSchedule = (schedule?: Partial<OperatingSchedule> | null): OperatingSchedule => {
  const base = defaultOperatingSchedule();
  if (!schedule) return base;
  WEEKDAYS.forEach((day) => {
    const value = schedule[day];
    if (value) {
      base[day] = {
        open: value.open,
        opens_at: value.opens_at || "08:00",
        closes_at: value.closes_at || "22:00",
      };
    }
  });
  return base;
};

export const scheduleSummary = (schedule?: Partial<OperatingSchedule> | null) => {
  const normalized = normalizeOperatingSchedule(schedule);
  const today = WEEKDAYS[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];
  const hours = normalized[today];
  return hours.open ? `Today ${hours.opens_at} - ${hours.closes_at}` : "Closed today";
};

export const BranchStatusBadge: React.FC<{ status?: BranchOperatingStatus | null }> = ({ status }) => {
  const tone = status?.status === "open_now" ? "success"
    : status?.status === "closing_soon" || status?.status === "opens_soon" ? "warning"
      : "muted";
  const palette = {
    success: { bg: colors.accentSoft, fg: colors.success },
    warning: { bg: "#FEF3C7", fg: colors.warning },
    muted: { bg: colors.secondary, fg: colors.textMuted },
  }[tone];
  return (
    <View style={[styles.statusBadge, { backgroundColor: palette.bg }]}>
      <View style={[styles.statusDot, { backgroundColor: palette.fg }]} />
      <Text style={[styles.statusBadgeText, { color: palette.fg }]}>{status?.label || "Schedule not set"}</Text>
    </View>
  );
};

export const OperatingScheduleEditor: React.FC<{
  schedule: OperatingSchedule;
  specialDays: SpecialOperatingDay[];
  timezone: string;
  editable: boolean;
  onScheduleChange?: (schedule: OperatingSchedule) => void;
  onSpecialDaysChange?: (days: SpecialOperatingDay[]) => void;
  onTimezoneChange?: (timezone: string) => void;
}> = ({ schedule, specialDays, timezone, editable, onScheduleChange, onSpecialDaysChange, onTimezoneChange }) => {
  const updateDay = (day: Weekday, patch: Partial<OperatingSchedule[Weekday]>) => {
    onScheduleChange?.({ ...schedule, [day]: { ...schedule[day], ...patch } });
  };

  const updateSpecial = (index: number, patch: Partial<SpecialOperatingDay>) => {
    onSpecialDaysChange?.(specialDays.map((day, i) => i === index ? { ...day, ...patch } : day));
  };

  const addSpecialDay = () => {
    onSpecialDaysChange?.([
      ...specialDays,
      { id: `${Date.now()}`, date: new Date().toISOString().slice(0, 10), label: "", open: false, opens_at: "08:00", closes_at: "22:00" },
    ]);
  };

  return (
    <Card>
      <View style={styles.headerRow}>
        <View>
          <Text style={typography.overline}>Operating Schedule</Text>
          <Text style={[typography.small, { marginTop: 3 }]}>Branch hours for reminders and operational intelligence.</Text>
        </View>
      </View>

      <Text style={styles.label}>Time zone</Text>
      <TextInput
        value={timezone}
        editable={editable}
        onChangeText={onTimezoneChange}
        placeholder="UTC"
        placeholderTextColor={colors.textSubtle}
        style={[styles.input, !editable && styles.disabledInput]}
      />

      <View style={{ marginTop: spacing.lg, gap: 10 }}>
        {WEEKDAYS.map((day) => {
          const item = schedule[day];
          return (
            <View key={day} style={styles.dayRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dayName}>{DAY_LABELS[day]}</Text>
                <Text style={typography.tiny}>{item.open ? `${item.opens_at} - ${item.closes_at}` : "Closed"}</Text>
              </View>
              <Pressable
                disabled={!editable}
                onPress={() => updateDay(day, { open: !item.open })}
                style={[styles.toggle, item.open && styles.toggleOn, !editable && { opacity: 0.65 }]}
              >
                <Text style={[styles.toggleText, item.open && { color: "#fff" }]}>{item.open ? "Open" : "Closed"}</Text>
              </Pressable>
              {item.open ? (
                <View style={styles.timePair}>
                  <TextInput editable={editable} value={item.opens_at} onChangeText={(text) => updateDay(day, { opens_at: text })} style={[styles.timeInput, !editable && styles.disabledInput]} />
                  <Text style={styles.arrow}>to</Text>
                  <TextInput editable={editable} value={item.closes_at} onChangeText={(text) => updateDay(day, { closes_at: text })} style={[styles.timeInput, !editable && styles.disabledInput]} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      <View style={styles.specialHeader}>
        <View>
          <Text style={typography.overline}>Special Operating Days</Text>
          <Text style={[typography.small, { marginTop: 3 }]}>Holiday, event, or maintenance overrides.</Text>
        </View>
        {editable ? <Button title="Add" icon="add" onPress={addSpecialDay} fullWidth={false} variant="ghost" /> : null}
      </View>

      {specialDays.length === 0 ? (
        <Text style={[typography.small, { marginTop: 10 }]}>No special days configured.</Text>
      ) : (
        <View style={{ marginTop: 10, gap: 10 }}>
          {specialDays.map((day, index) => (
            <View key={day.id || `${day.date}-${index}`} style={styles.specialRow}>
              <TextInput editable={editable} value={day.date} onChangeText={(text) => updateSpecial(index, { date: text })} style={[styles.specialInput, !editable && styles.disabledInput]} placeholder="YYYY-MM-DD" />
              <TextInput editable={editable} value={day.label || ""} onChangeText={(text) => updateSpecial(index, { label: text })} style={[styles.specialInput, !editable && styles.disabledInput]} placeholder="Label" />
              <Pressable disabled={!editable} onPress={() => updateSpecial(index, { open: !day.open })} style={[styles.toggle, day.open && styles.toggleOn, !editable && { opacity: 0.65 }]}>
                <Text style={[styles.toggleText, day.open && { color: "#fff" }]}>{day.open ? "Open" : "Closed"}</Text>
              </Pressable>
              {day.open ? (
                <View style={styles.timePair}>
                  <TextInput editable={editable} value={day.opens_at || ""} onChangeText={(text) => updateSpecial(index, { opens_at: text })} style={[styles.timeInput, !editable && styles.disabledInput]} />
                  <Text style={styles.arrow}>to</Text>
                  <TextInput editable={editable} value={day.closes_at || ""} onChangeText={(text) => updateSpecial(index, { closes_at: text })} style={[styles.timeInput, !editable && styles.disabledInput]} />
                </View>
              ) : null}
              {editable ? (
                <TouchableOpacity onPress={() => onSpecialDaysChange?.(specialDays.filter((_, i) => i !== index))} style={styles.removeBtn}>
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                </TouchableOpacity>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  label: { color: colors.text, fontSize: 13, fontWeight: "800", marginTop: spacing.lg, marginBottom: 6 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  disabledInput: { backgroundColor: colors.surfaceMuted, color: colors.textMuted },
  dayRow: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 12,
    backgroundColor: colors.surface,
    gap: 10,
  },
  dayName: { color: colors.text, fontSize: 15, fontWeight: "900" },
  toggle: {
    alignSelf: "flex-start",
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.surfaceMuted,
  },
  toggleOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleText: { color: colors.textMuted, fontSize: 12, fontWeight: "900" },
  timePair: { flexDirection: "row", alignItems: "center", gap: 8 },
  timeInput: {
    width: 76,
    minHeight: 38,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 10,
    color: colors.text,
    backgroundColor: colors.surface,
    fontWeight: "800",
  },
  arrow: { color: colors.textMuted, fontSize: 12, fontWeight: "800" },
  specialHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: spacing.xl },
  specialRow: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 12,
    backgroundColor: colors.surface,
    gap: 10,
  },
  specialInput: {
    minHeight: 38,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 10,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  removeBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
  },
  statusBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusBadgeText: { fontSize: 11, fontWeight: "900", textTransform: "uppercase", letterSpacing: 0.4 },
});
