// Route gate: while auth is resolving show the RestaurantOS splash, then redirect.
import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/src/auth";
import { brand, colors, typography } from "@/src/theme";
import { Logo } from "@/src/components/logo";

export default function Index() {
  const { loading, user } = useAuth();
  if (loading) {
    return (
      <View style={styles.splash} testID="splash-loading">
        <Logo size={88} />
        <Text style={[typography.h2, { marginTop: 20 }]}>{brand.name}</Text>
        <Text style={[typography.small, { marginTop: 6, textAlign: "center", paddingHorizontal: 40 }]}>
          {brand.tagline}
        </Text>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
      </View>
    );
  }
  if (!user) return <Redirect href="/(auth)/login" />;
  return <Redirect href={user.role === "staff" ? "/(tabs)/staff" : "/(tabs)/dashboard"} />;
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" },
});
