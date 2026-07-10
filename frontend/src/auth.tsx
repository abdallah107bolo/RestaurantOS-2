// Auth context: keeps token, user, restaurant in memory; persists token in secureStore.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, Restaurant, tokenStore, User } from "@/src/api";

interface AuthState {
  loading: boolean;
  user: User | null;
  restaurant: Restaurant | null;
  signIn: (email: string, password: string) => Promise<User>;
  signUp: (input: {
    restaurant_name: string;
    currency: string;
    full_name: string;
    email: string;
    password: string;
  }) => Promise<User>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthCtx = createContext<AuthState | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);

  const refresh = useCallback(async () => {
    const token = await tokenStore.get();
    if (!token) {
      setUser(null); setRestaurant(null); return;
    }
    try {
      const me = await api.get<{ user: User; restaurant: Restaurant }>("/auth/me");
      setUser(me.user);
      setRestaurant(me.restaurant);
    } catch {
      await tokenStore.clear();
      setUser(null); setRestaurant(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await api.post<{ token: string; user: User; restaurant: Restaurant }>(
      "/auth/login",
      { email, password },
    );
    await tokenStore.set(res.token);
    setUser(res.user);
    setRestaurant(res.restaurant);
    return res.user;
  }, []);

  const signUp = useCallback(
    async (input: { restaurant_name: string; currency: string; full_name: string; email: string; password: string }) => {
      const res = await api.post<{ token: string; user: User; restaurant: Restaurant }>(
        "/auth/register",
        input,
      );
      await tokenStore.set(res.token);
      setUser(res.user);
      setRestaurant(res.restaurant);
      return res.user;
    },
    [],
  );

  const signOut = useCallback(async () => {
    await tokenStore.clear();
    setUser(null);
    setRestaurant(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ loading, user, restaurant, signIn, signUp, signOut, refresh }),
    [loading, user, restaurant, signIn, signUp, signOut, refresh],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
};

export const useAuth = (): AuthState => {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
