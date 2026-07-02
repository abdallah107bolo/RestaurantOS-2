import { useState } from "react";
import {
  ImageBackground, KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "@/src/auth";
import { Button, Field } from "@/src/components/ui";
import { Logo } from "@/src/components/logo";
import { useToast } from "@/src/components/toast";
import { brand, colors, typography } from "@/src/theme";

// Premium restaurant kitchen image (dark, cinematic).
const HERO_URL =
  "https://images.unsplash.com/photo-1600891964092-4316c288032e?auto=format&fit=crop&w=1200&q=80";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) return toast.show("Enter email and password", "error");
    setLoading(true);
    try {
      const user = await signIn(email.trim().toLowerCase(), password);
      router.replace(user.role === "staff" ? "/(tabs)/staff" : "/(tabs)/dashboard");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Login failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ImageBackground source={{ uri: HERO_URL }} style={styles.hero} imageStyle={styles.heroImg}>
        <View style={styles.heroOverlay} />
        <SafeAreaView edges={["top"]} style={{ paddingHorizontal: 24, paddingTop: 8 }}>
          <View style={styles.brandRow}>
            <Logo size={40} />
            <View style={{ marginLeft: 12 }}>
              <Text style={styles.brandName}>{brand.name}</Text>
              <Text style={styles.brandSub}>Enterprise · v1.0</Text>
            </View>
          </View>
          <Text style={styles.heroEyebrow}>Welcome to</Text>
          <Text style={styles.heroTitle}>{brand.tagline}</Text>
          <View style={styles.badgeRow}>
            <View style={styles.badge}><Ionicons name="shield-checkmark" size={12} color={colors.accent} /><Text style={styles.badgeTxt}>Secure</Text></View>
            <View style={styles.badge}><Ionicons name="cloud-outline" size={12} color={colors.accent} /><Text style={styles.badgeTxt}>Cloud sync</Text></View>
            <View style={styles.badge}><Ionicons name="sparkles" size={12} color={colors.accent} /><Text style={styles.badgeTxt}>AI-powered</Text></View>
          </View>
        </SafeAreaView>
      </ImageBackground>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.formWrap}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.formCard}>
            <Text style={[typography.overline, { color: colors.accent }]}>Welcome back</Text>
            <Text style={[typography.h2, { marginTop: 4, marginBottom: 20 }]}>Sign in to your workspace</Text>

            <Field
              label="Work email"
              icon="mail-outline"
              placeholder="you@restaurant.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              testID="login-email-input"
            />
            <Field
              label="Password"
              icon="lock-closed-outline"
              placeholder="••••••••"
              secureTextEntry={!showPw}
              value={password}
              onChangeText={setPassword}
              testID="login-password-input"
            />
            <TouchableOpacity onPress={() => setShowPw((v) => !v)} style={styles.showPw} testID="toggle-password-visibility">
              <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={16} color={colors.textMuted} />
              <Text style={styles.showPwTxt}>{showPw ? "Hide" : "Show"} password</Text>
            </TouchableOpacity>

            <View style={{ marginTop: 12 }}>
              <Button title="Sign in" onPress={submit} loading={loading} testID="login-submit-button" />
            </View>

            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerTxt}>OR</Text>
              <View style={styles.dividerLine} />
            </View>

            <Link href="/(auth)/register" asChild>
              <TouchableOpacity style={styles.linkRow} testID="go-to-register">
                <Text style={typography.body}>New to {brand.name}? </Text>
                <Text style={[typography.body, { color: colors.accent, fontWeight: "800" }]}>Start free</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 300, justifyContent: "flex-start" },
  heroImg: { resizeMode: "cover" },
  heroOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(10,15,25,0.62)" },
  brandRow: { flexDirection: "row", alignItems: "center", marginTop: 8 },
  brandName: { color: "#fff", fontWeight: "800", fontSize: 17, letterSpacing: -0.2 },
  brandSub: { color: "rgba(255,255,255,0.6)", fontSize: 10, fontWeight: "700", letterSpacing: 1, marginTop: 2, textTransform: "uppercase" },
  heroEyebrow: { color: colors.accent, fontSize: 11, fontWeight: "800", letterSpacing: 2, textTransform: "uppercase", marginTop: 32 },
  heroTitle: { color: "#fff", fontSize: 28, fontWeight: "800", marginTop: 8, letterSpacing: -0.8, lineHeight: 34 },
  badgeRow: { flexDirection: "row", gap: 8, marginTop: 16, flexWrap: "wrap" },
  badge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
  },
  badgeTxt: { color: "#fff", fontSize: 11, fontWeight: "700", letterSpacing: 0.2 },
  formWrap: { flex: 1, marginTop: -32 },
  formCard: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 32, borderTopRightRadius: 32,
    padding: 24, paddingTop: 32,
    minHeight: 400,
  },
  showPw: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  showPwTxt: { color: colors.textMuted, marginLeft: 6, fontWeight: "600", fontSize: 12 },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerTxt: { marginHorizontal: 12, color: colors.textMuted, fontWeight: "700", fontSize: 11, letterSpacing: 1 },
  linkRow: { flexDirection: "row", justifyContent: "center", alignItems: "center" },
});
