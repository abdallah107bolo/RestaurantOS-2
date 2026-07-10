// Lightweight pulsing skeleton — no external deps.
import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View, ViewStyle } from "react-native";
import { colors, radii } from "@/src/theme";

export const Skeleton: React.FC<{
  width?: number | string;
  height?: number;
  radius?: number;
  style?: ViewStyle;
}> = ({ width = "100%", height = 16, radius = 8, style }) => {
  const anim = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);
  return (
    <Animated.View
      style={[
        styles.base,
        { width: width as number, height, borderRadius: radius, opacity: anim },
        style,
      ]}
    />
  );
};

export const SkeletonBlock: React.FC<{
  lines?: number;
  gap?: number;
  style?: ViewStyle;
}> = ({ lines = 3, gap = 8, style }) => (
  <View style={style}>
    {Array.from({ length: lines }).map((_, i) => (
      <View key={i} style={{ marginTop: i === 0 ? 0 : gap }}>
        <Skeleton height={12} width={i === lines - 1 ? "60%" : "100%"} />
      </View>
    ))}
  </View>
);

export const SkeletonCard: React.FC<{ height?: number }> = ({ height = 140 }) => (
  <View style={[styles.card, { height }]}>
    <Skeleton height={height - 32} radius={12} />
  </View>
);

const styles = StyleSheet.create({
  base: { backgroundColor: "#E2E8F0" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    overflow: "hidden",
  },
});
