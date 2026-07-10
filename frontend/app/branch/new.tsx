import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import { api } from "@/src/api";
import { useToast } from "@/src/components/toast";
import { Button, Field } from "@/src/components/ui";
import { StackHeader } from "@/src/components/header";
import { colors, spacing } from "@/src/theme";
import { defaultOperatingSchedule, OperatingScheduleEditor } from "@/src/branch-schedule";
import { OperatingSchedule, SpecialOperatingDay } from "@/src/api";

export default function NewBranch() {
  const toast = useToast();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [operatingSchedule, setOperatingSchedule] = useState<OperatingSchedule>(defaultOperatingSchedule());
  const [specialDays, setSpecialDays] = useState<SpecialOperatingDay[]>([]);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim()) return toast.show("Name required", "error");
    setSaving(true);
    try {
      await api.post("/branches", {
        name: name.trim(),
        address: address.trim() || null,
        phone: phone.trim() || null,
        timezone: timezone.trim() || "UTC",
        operating_schedule: operatingSchedule,
        special_operating_days: specialDays,
      });
      toast.show("Branch created", "success");
      router.back();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Failed", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <StackHeader title="New branch" subtitle="Branches" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
          <Field label="Branch name" placeholder="e.g. Victoria Island" value={name} onChangeText={setName} testID="branch-name-input" icon="business-outline" />
          <Field label="Address" placeholder="Optional" value={address} onChangeText={setAddress} testID="branch-address-input" icon="location-outline" />
          <Field label="Phone" placeholder="Optional" value={phone} onChangeText={setPhone} keyboardType="phone-pad" testID="branch-phone-input" icon="call-outline" />
          <OperatingScheduleEditor
            schedule={operatingSchedule}
            specialDays={specialDays}
            timezone={timezone}
            editable
            onScheduleChange={setOperatingSchedule}
            onSpecialDaysChange={setSpecialDays}
            onTimezoneChange={setTimezone}
          />
          <View style={{ height: spacing.md }} />
          <Button title="Create branch" onPress={submit} loading={saving} testID="submit-new-branch" />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
