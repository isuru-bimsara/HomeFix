
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

import type { User } from "../types/auth";

const ACCESS_TOKEN_KEY = "homefix_access_token";
const REFRESH_TOKEN_KEY = "homefix_refresh_token";
const USER_KEY = "homefix_user";

// Native: Expo SecureStore
// Web: localStorage (see security note below)

async function setItem(key: string, value: string) {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
    }
    return;
  }

  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(key);
    }

    return null;
  }

  return SecureStore.getItemAsync(key);
}

async function removeItem(key: string) {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(key);
    }
    return;
  }

  await SecureStore.deleteItemAsync(key);
}

// Save complete authentication data
export async function saveAuthData(
  accessToken: string,
  refreshToken: string,
  user: User
) {
  await setItem(ACCESS_TOKEN_KEY, accessToken);
  await setItem(REFRESH_TOKEN_KEY, refreshToken);
  await setItem(USER_KEY, JSON.stringify(user));
}

// Update tokens after successful refresh
export async function updateStoredTokens(
  accessToken: string,
  refreshToken: string
) {
  await setItem(ACCESS_TOKEN_KEY, accessToken);
  await setItem(REFRESH_TOKEN_KEY, refreshToken);
}

// Get access token
export async function getAccessToken() {
  return getItem(ACCESS_TOKEN_KEY);
}

// Get refresh token
export async function getRefreshToken() {
  return getItem(REFRESH_TOKEN_KEY);
}

// Get stored user
export async function getStoredUser(): Promise<User | null> {
  const value = await getItem(USER_KEY);

  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value) as User;
  } catch {
    console.warn("Invalid stored user data");
    return null;
  }
}

// Clear all authentication data
export async function clearAuthData() {
  await Promise.all([
    removeItem(ACCESS_TOKEN_KEY),
    removeItem(REFRESH_TOKEN_KEY),
    removeItem(USER_KEY),
  ]);
}
