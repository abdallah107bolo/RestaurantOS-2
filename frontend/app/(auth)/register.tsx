import { useState } from "react";
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet,
  Text, TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "@/src/auth";
import { Button, Field } from "@/src/components/ui";
import { useToast } from "@/src/components/toast";
import { colors, radii, typography } from "@/src/theme";

const CURRENCIES = [
  { code: "USD", name: "US Dollar", sym: "$" },
  { code: "NGN", name: "Nigerian Naira", sym: "₦" },
  { code: "EUR", name: "Euro", sym: "€" },
  { code: "GBP", name: "British Pound", sym: "£" },
  { code: "KES", name: "Kenyan Shilling", sym: "KSh" },
  { code: "GHS", name: "Ghanaian Cedi", sym: "₵" },
  { code: "ZAR", name: "South African Rand", sym: "R" },
  { code: "INR", name: "Indian Rupee", sym: "₹" },
];

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const toast = useToast();

  const [restaurantName, setRestaurantName] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!restaurantName.trim() || !fullName.trim() || !email.trim() || !password) {
      toast.show("Please fill every field", "error");
      return;
    }
    if (password.length < 6) {
      toast.show("Password must be at least 6 characters", "error");
      return;
    }
    setLoading(true);
    try {
      const user = await signUp({
        restaurant_name: restaurantName.trim(),
        currency,
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      toast.show("Welcome aboard! Let's set up your inventory.", "success");
      router.replace(user.role === "staff" ? "/(tabs)/staff" : "/(tabs)/dashboard");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Registration failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="register-back">
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>

          <Text style={[typography.overline, { color: colors.accent, marginTop: 8 }]}>Start free · No card required</Text>
          <Text style={[typography.h1, { marginTop: 4 }]}>Launch your{"\n"}restaurant OS</Text>
          <Text style={[typography.small, { marginTop: 12, lineHeight: 20 }]}>
            One workspace for inventory, branches, staff and AI-powered insights.
            You&apos;ll be the Owner and can add branches, managers and staff any time.
          </Text>

          <View style={{ height: 24 }} />

          <Field
            label="Restaurant name"
            placeholder="e.g. Lagos Kitchen"
            value={restaurantName}
            onChangeText={setRestaurantName}
            icon="restaurant-outline"
            testID="register-restaurant-name-input"
          />

          <Text style={styles.fieldLabel}>Currency</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingRight: 24 }}
            style={{ marginBottom: 16 }}
          >
            {CURRENCIES.map((c) => (
              <Pressable
                key={c.code}
                onPress={() => setCurrency(c.code)}
                style={[
                  styles.currencyChip,
                  currency === c.code && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                testID={`currency-${c.code}`}
              >
                <Text style={[styles.currencySym, currency === c.code && { color: "#fff" }]}>{c.sym}</Text>
                <Text style={[styles.currencyCode, currency === c.code && { color: "#fff" }]}>{c.code}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <Field
            label="Your full name"
            placeholder="Chef Ada"
            value={fullName}
            onChangeText={setFullName}
            icon="person-outline"
            testID="register-fullname-input"
          />
          <Field
            label="Email"
            placeholder="you@restaurant.com"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            icon="mail-outline"
            testID="register-email-input"
          />
          <Field
            label="Password"
            placeholder="Min. 6 characters"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            icon="lock-closed-outline"
            testID="register-password-input"
          />

          <Button title="Create account" onPress={submit} loading={loading} testID="register-submit-button" />

          <Link href="/(auth)/login" asChild>
            <TouchableOpacity style={styles.linkRow} testID="go-to-login">
              <Text style={typography.body}>Already have an account? </Text>
              <Text style={[typography.body, { color: colors.accent, fontWeight: "800" }]}>Sign in</Text>
            </TouchableOpacity>
          </Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
  fieldLabel: { fontSize: 13, fontWeight: "700", color: colors.text, marginBottom: 8, letterSpacing: 0.2 },
  currencyChip: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    minWidth: 80,
  },
  currencySym: { fontSize: 15, fontWeight: "800", color: colors.text, marginRight: 6 },
  currencyCode: { fontSize: 12, fontWeight: "700", color: colors.textMuted, letterSpacing: 0.4 },
  linkRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 24 },
});
