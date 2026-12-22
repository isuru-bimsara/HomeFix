
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";

import { router } from "expo-router";

import {
  clearAuthData,
  getStoredUser,
  getAccessToken,
  getRefreshToken,
  saveAuthData,
} from "../lib/storage";

import {
  setAuthFailureHandler,
} from "../lib/api";

import type { User } from "../types/auth";

interface AuthContextType {
  user: User | null;
  loading: boolean;

  setAuth: (
    accessToken: string,
    refreshToken: string,
    user: User
  ) => Promise<void>;

  logout: () => Promise<void>;
}

const AuthContext =
  createContext<AuthContextType | undefined>(
    undefined
  );

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);

  const [loading, setLoading] = useState(true);

  const [initialized, setInitialized] = useState(false);

  // Prevent multiple logout redirects.
  const [loggingOut, setLoggingOut] = useState(false);

  // Load authentication when application starts.
  useEffect(() => {
    let mounted = true;

    async function loadStoredAuth() {
      try {
        const [
          storedUser,
          accessToken,
          refreshToken,
        ] = await Promise.all([
          getStoredUser(),
          getAccessToken(),
          getRefreshToken(),
        ]);

        if (
          storedUser &&
          accessToken &&
          refreshToken
        ) {
          if (mounted) {
            setUser(storedUser);
          }
        } else {
          await clearAuthData();

          if (mounted) {
            setUser(null);
          }
        }
      } catch (error) {
        console.error("Load auth error:", error);

        await clearAuthData();

        if (mounted) {
          setUser(null);
        }
      } finally {
        if (mounted) {
          setLoading(false);
          setInitialized(true);
        }
      }
    }

    loadStoredAuth();

    return () => {
      mounted = false;
    };
  }, []);

  // Logout function
  const logout = useCallback(async () => {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await clearAuthData();

      setUser(null);

      router.replace("/(auth)/login");
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      setLoggingOut(false);
    }
  }, [loggingOut]);

  // Register automatic logout handler.
  useEffect(() => {
    if (!initialized) return;

    setAuthFailureHandler(() => {
      void logout();
    });

    return () => {
      setAuthFailureHandler(null);
    };
  }, [initialized, logout]);

  // Save authentication after successful login.
  const setAuth = useCallback(
    async (
      accessToken: string,
      refreshToken: string,
      userData: User
    ) => {
      await saveAuthData(
        accessToken,
        refreshToken,
        userData
      );

      setUser(userData);
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        setAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
}
