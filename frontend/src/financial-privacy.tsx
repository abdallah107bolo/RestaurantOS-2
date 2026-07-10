import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { StyleProp, StyleSheet, Text, TextStyle, TouchableOpacity, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { colors, formatMoney } from "@/src/theme";
import { storage } from "@/src/utils/storage";

const STORAGE_KEY = "restaurantos.financial_values_visible.v1";
const MASK = "••••••";

interface FinancialPrivacyState {
  visible: boolean;
  toggle: () => void;
}

const FinancialPrivacyCtx = createContext<FinancialPrivacyState | null>(null);

export const FinancialPrivacyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let mounted = true;
    storage.getItem<boolean>(STORAGE_KEY, false).then((saved) => {
      if (mounted) setVisible(saved === true);
    });
    return () => { mounted = false; };
  }, []);

  const toggle = () => {
    setVisible((current) => {
      const next = !current;
      storage.setItem(STORAGE_KEY, next);
      return next;
    });
  };

  const value = useMemo(() => ({ visible, toggle }), [visible]);
  return <FinancialPrivacyCtx.Provider value={value}>{children}</FinancialPrivacyCtx.Provider>;
};

export const useFinancialPrivacy = (): FinancialPrivacyState => {
  const ctx = useContext(FinancialPrivacyCtx);
  if (!ctx) throw new Error("useFinancialPrivacy must be used inside FinancialPrivacyProvider");
  return ctx;
};

export const MoneyText: React.FC<{
  amount: number | null | undefined;
  currency?: string | null;
  style?: StyleProp<TextStyle>;
  mask?: string;
  testID?: string;
}> = ({ amount, currency, style, mask = MASK, testID }) => {
  const { visible } = useFinancialPrivacy();
  return (
    <Text style={style} testID={testID}>
      {visible ? formatMoney(amount, currency) : mask}
    </Text>
  );
};

export const FinancialPrivacyToggle: React.FC<{
  compact?: boolean;
  light?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ compact, light, style }) => {
  const { visible, toggle } = useFinancialPrivacy();
  const color = light ? "#fff" : colors.text;
  const bg = light ? "rgba(255,255,255,0.12)" : colors.surface;
  const border = light ? "rgba(255,255,255,0.18)" : colors.border;

  return (
    <TouchableOpacity
      onPress={toggle}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={visible ? "Hide financial values" : "Show financial values"}
      style={[styles.toggle, { backgroundColor: bg, borderColor: border }, compact && styles.compact, style]}
      testID="financial-privacy-toggle"
    >
      <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={compact ? 16 : 18} color={color} />
      {!compact ? <Text style={[styles.toggleTxt, { color }]}>{visible ? "Hide" : "Show"}</Text> : null}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  toggle: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  compact: {
    width: 38,
    paddingHorizontal: 0,
  },
  toggleTxt: { fontSize: 12, fontWeight: "800" },
});
