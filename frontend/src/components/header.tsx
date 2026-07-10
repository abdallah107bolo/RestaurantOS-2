// Reusable screen header with back button.
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, typography } from "@/src/theme";

export const StackHeader: React.FC<{
  title: string; subtitle?: string; right?: React.ReactNode; testID?: string;
}> = ({ title, subtitle, right, testID }) => (
  <View style={styles.wrap} testID={testID}>
    <TouchableOpacity onPress={() => router.back()} style={styles.back} testID="header-back">
      <Ionicons name="chevron-back" size={22} color={colors.text} />
    </TouchableOpacity>
    <View style={{ flex: 1, marginLeft: 8 }}>
      {subtitle ? <Text style={typography.overline}>{subtitle}</Text> : null}
      <Text style={[typography.h3, { fontSize: 18 }]} numberOfLines={1}>{title}</Text>
    </View>
    {right}
  </View>
);

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: 8, paddingBottom: 12,
  },
  back: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center",
  },
});
