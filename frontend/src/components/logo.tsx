import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { colors } from "@/src/theme";

/**
 * RestaurantOS mark — a monogram "RO" tile with an emerald accent dot,
 * inspired by Stripe / Linear iconography.
 */
export const Logo: React.FC<{
  size?: number;
  variant?: "dark" | "light";
  style?: ViewStyle;
}> = ({ size = 44, variant = "dark", style }) => {
  const isDark = variant === "dark";
  const bg = isDark ? colors.primary : "#FFFFFF";
  const fg = isDark ? "#FFFFFF" : colors.primary;
  const dot = colors.accent;
  return (
    <View
      style={[
        styles.wrap,
        { width: size, height: size, borderRadius: size * 0.28, backgroundColor: bg },
        style,
      ]}
    >
      <Text style={[styles.txt, { color: fg, fontSize: size * 0.42 }]}>RO</Text>
      <View style={[styles.dot, { backgroundColor: dot, width: size * 0.18, height: size * 0.18, borderRadius: size * 0.09, bottom: size * 0.12, right: size * 0.12 }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", position: "relative" },
  txt: { fontWeight: "800", letterSpacing: 0.5 },
  dot: { position: "absolute" },
});
