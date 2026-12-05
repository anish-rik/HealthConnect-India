import { createContext, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient, type UserData } from "@/lib/apiClient";

interface AuthContextType {
  user: UserData | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  register: (data: Record<string, string>) => Promise<void>;
  login: (phone: string, password: string) => Promise<void>;
  loginAbha: (abhaId: string, password: string) => Promise<void>;
  sendLoginOtp: (identifier: string) => Promise<{ maskedPhone?: string; devOtp?: string }>;
  loginPhoneOtp: (identifier: string, otp: string) => Promise<void>;
  logout: () => void;
  updateProfile: (data: Partial<UserData>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();

  // Initialise from localStorage on mount
  useEffect(() => {
    const savedToken = localStorage.getItem("authToken");
    if (savedToken) {
      apiClient.setToken(savedToken);
      setToken(savedToken);

      apiClient.auth
        .getProfile()
        .then((res) => {
          if (res.data) setUser(res.data);
        })
        .catch(() => {
          // Clear both localStorage AND apiClient internal token
          localStorage.removeItem("authToken");
          apiClient.removeToken();
          setToken(null);
        })
        .finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, []);

  const register = async (data: Record<string, string>) => {
    const res = await apiClient.auth.register(data);
    const { token: newToken, user: newUser } = res.data!;
    apiClient.setToken(newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const login = async (phone: string, password: string) => {
    const res = await apiClient.auth.login({ phone, password });
    const { token: newToken, user: newUser } = res.data!;
    apiClient.setToken(newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const loginAbha = async (abhaId: string, password: string) => {
    const res = await apiClient.auth.loginAbha({ abhaId, password });
    const { token: newToken, user: newUser } = res.data!;
    apiClient.setToken(newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const sendLoginOtp = async (
    identifier: string,
  ): Promise<{ maskedPhone?: string; devOtp?: string }> => {
    const res = await apiClient.auth.sendOtp(identifier);
    return {
      maskedPhone: res.data?.maskedPhone,
      devOtp: res.data?.devOtp,
    };
  };

  const loginPhoneOtp = async (identifier: string, otp: string) => {
    const res = await apiClient.auth.verifyOtp(identifier, otp);
    const { token: newToken, user: newUser } = res.data!;
    apiClient.setToken(newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const logout = () => {
    apiClient.removeToken();
    setToken(null);
    setUser(null);
    // Clear all React Query cache so stale data doesn't appear after re-login
    queryClient.clear();
  };

  const updateProfile = async (data: Partial<UserData>) => {
    const res = await apiClient.auth.updateProfile(data);
    if (res.data) setUser(res.data);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token,
        register,
        login,
        loginAbha,
        sendLoginOtp,
        loginPhoneOtp,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
