import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, setAccessToken } from "../models/api";
import type { User } from "../models/types";

export function useAuth() {
  const qc = useQueryClient();

  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const data = await api<{ user: User; accessToken: string }>("/api/auth/refresh", { method: "POST" });
      setAccessToken(data.accessToken);
      return data.user;
    },
    retry: false,
    staleTime: 5 * 60 * 1000
  });

  const login = useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      api<{ user: User; accessToken: string }>("/api/auth/login", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: (data) => {
      setAccessToken(data.accessToken);
      qc.setQueryData(["me"], data.user);
    }
  });

  const register = useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      api<{ user: User }>("/api/auth/register", { method: "POST", body: JSON.stringify(input) })
  });

  const logout = useMutation({
    mutationFn: () => api<void>("/api/auth/logout", { method: "POST" }),
    onSuccess: () => {
      setAccessToken(null);
      qc.setQueryData(["me"], null);
      qc.clear();
    }
  });

  const forgot = useMutation({
    mutationFn: (email: string) =>
      api<{ message: string }>("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) })
  });

  const reset = useMutation({
    mutationFn: (input: { token: string; newPassword: string }) =>
      api<{ message: string }>("/api/auth/reset-password", { method: "POST", body: JSON.stringify(input) })
  });

  const resetWithCode = useMutation({
    mutationFn: (input: { email: string; code: string; newPassword: string }) =>
      api<{ message: string }>("/api/auth/reset-password-code", { method: "POST", body: JSON.stringify(input) })
  });

  const changePassword = useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      api<{ message: string }>("/api/auth/change-password", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => {
      setAccessToken(null);
      qc.setQueryData(["me"], null);
      qc.clear();
    }
  });

  return { user: me.data ?? null, loading: me.isLoading, login, register, logout, forgot, reset, resetWithCode, changePassword };
}
