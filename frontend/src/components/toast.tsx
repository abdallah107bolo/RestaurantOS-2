// Minimal in-app toast — no external deps. Sits above tabs via absolute positioning.
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radii, shadow } from "@/src/theme";

type Tone = "success" | "error" | "info";
interface ToastMsg { id: number; msg: string; tone: Tone }

const Ctx = createContext<{ show: (msg: string, tone?: Tone) => void }>({ show: () => {} });

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [msgs, setMsgs] = useState<ToastMsg[]>([]);
  const show = useCallback((msg: string, tone: Tone = "info") => {
    const id = Date.now() + Math.random();
    setMsgs((m) => [...m, { id, msg, tone }]);
    setTimeout(() => setMsgs((m) => m.filter((x) => x.id !== id)), 3200);
  }, []);

  return (
    <Ctx.Provider value={{ show }}>
      {children}
      <View pointerEvents="none" style={styles.stack}>
        {msgs.map((t) => <ToastItem key={t.id} msg={t} />)}
      </View>
    </Ctx.Provider>
  );
};

const ToastItem: React.FC<{ msg: ToastMsg }> = ({ msg }) => {
  const [op] = useState(new Animated.Value(0));
  useEffect(() => {
    Animated.timing(op, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [op]);
  const bg = msg.tone === "success" ? "#1f2f2f" : msg.tone === "error" ? colors.danger : colors.primary;
  const icon = msg.tone === "success" ? "checkmark-circle" : msg.tone === "error" ? "alert-circle" : "information-circle";
  return (
    <Animated.View style={[styles.toast, { backgroundColor: bg, opacity: op }]}>
      <Ionicons name={icon} size={18} color="#fff" style={{ marginRight: 8 }} />
      <Text style={styles.toastTxt} numberOfLines={2}>{msg.msg}</Text>
    </Animated.View>
  );
};

export const useToast = () => useContext(Ctx);

const styles = StyleSheet.create({
  stack: {
    position: "absolute", top: 60, left: 16, right: 16,
    alignItems: "center", zIndex: 9999,
  },
  toast: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 14, paddingVertical: 12,
    borderRadius: radii.lg, marginBottom: 8,
    maxWidth: 480, minWidth: 220,
    ...shadow.floating,
  },
  toastTxt: { color: "#fff", fontWeight: "600", flex: 1, fontSize: 14 },
});
