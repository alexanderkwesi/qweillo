import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";

type User = { id: number; email: string; name: string; created_at?: string };

type AuthCtx = {
  user: User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, name: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);
const TOKEN_KEY = "pm_token";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (token) api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
    else delete api.defaults.headers.common["Authorization"];
  }, [token]);

  const refresh = async () => {
    if (!token) return;
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
    } catch (e: any) {
      if (e?.response?.status === 401) logout();
    }
  };

  useEffect(() => { refresh(); /* eslint-disable-next-line */ }, [token]);

  const store = (tok: string, u: User) => {
    localStorage.setItem(TOKEN_KEY, tok);
    setToken(tok);
    setUser(u);
  };

  const login = async (email: string, password: string) => {
    const { data } = await api.post("/auth/login", { email, password });
    store(data.access_token, data.user);
  };

  const signup = async (email: string, name: string, password: string) => {
    const { data } = await api.post("/auth/signup", { email, name, password });
    store(data.access_token, data.user);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  };

  return (
    <Ctx.Provider value={{ user, token, login, signup, logout, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be inside AuthProvider");
  return v;
}