
import axios, {
  AxiosError,
  InternalAxiosRequestConfig,
} from "axios";

import {
  getAccessToken,
  getRefreshToken,
  updateStoredTokens,
  clearAuthData,
} from "./storage";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

if (!API_URL) {
  throw new Error("EXPO_PUBLIC_API_URL is not defined.");
}

// Main API instance
const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Separate instance for refresh requests.
// This avoids triggering the main API response interceptor.
const refreshApi = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

type RetryConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
};

// Shared refresh promise prevents multiple refresh requests.
let refreshPromise: Promise<string> | null = null;

// AuthContext registers this callback.
let onAuthFailure: (() => void) | null = null;

export function setAuthFailureHandler(
  handler: (() => void) | null
) {
  onAuthFailure = handler;
}

// Refresh access token
async function refreshAccessToken(): Promise<string> {
  const refreshToken = await getRefreshToken();

  if (!refreshToken) {
    throw new Error("Refresh token not found.");
  }

  const response = await refreshApi.post(
    "/api/auth/refresh",
    {
      refreshToken,
    }
  );

  const newAccessToken = response.data.accessToken;
  const newRefreshToken = response.data.refreshToken;

  if (
    typeof newAccessToken !== "string" ||
    !newAccessToken ||
    typeof newRefreshToken !== "string" ||
    !newRefreshToken
  ) {
    throw new Error("Invalid refresh response.");
  }

  // Save both rotated tokens.
  await updateStoredTokens(
    newAccessToken,
    newRefreshToken
  );

  return newAccessToken;
}

// REQUEST INTERCEPTOR
api.interceptors.request.use(
  async (config) => {
    const token = await getAccessToken();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// RESPONSE INTERCEPTOR
api.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest = error.config as
      | RetryConfig
      | undefined;

    if (!originalRequest) {
      return Promise.reject(error);
    }

    const status = error.response?.status;

    // Only handle 401 Unauthorized.
    if (status !== 401) {
      return Promise.reject(error);
    }

    // Never retry an already retried request.
    if (originalRequest._retry) {
      return Promise.reject(error);
    }

    const requestUrl = originalRequest.url ?? "";

    // Do not refresh for authentication endpoints
    // such as login, register or refresh.
    const isAuthEndpoint =
      /\/auth\/(login|register|refresh)(\/|$|\?)/i.test(
        requestUrl
      );

    if (isAuthEndpoint) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      // Reuse an ongoing refresh request.
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }

      const newAccessToken = await refreshPromise;

      // Retry the original request with new token.
      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      return api(originalRequest);

    } catch (refreshError) {
      // Refresh failed. End the current session.
      await clearAuthData();

      // Notify AuthContext to update user state
      // and redirect to login.
      if (onAuthFailure) {
        onAuthFailure();
      }

      return Promise.reject(refreshError);
    }
  }
);

export default api;
