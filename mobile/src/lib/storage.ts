import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

const TOKEN_KEY = "ahununu_token";
const BIOMETRIC_ENABLED_KEY = "ahununu_biometric_enabled";
const API_OVERRIDE_KEY = "ahununu_api_url_override";

/**
 * In-memory token mirror so synchronous callers (e.g., URL builders)
 * never need to await SecureStore on every render.
 */
let memoryToken: string | null = null;

function getWebStorage(): Storage | null {
  try {
    return typeof globalThis !== "undefined" && "localStorage" in globalThis
      ? (globalThis.localStorage as Storage)
      : null;
  } catch {
    return null;
  }
}

export function getCachedToken(): string | null {
  return memoryToken;
}

export async function hydrateToken(): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      const token = getWebStorage()?.getItem(TOKEN_KEY) ?? null;
      memoryToken = token;
      return token;
    }
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    memoryToken = token;
    return token;
  } catch {
    return memoryToken;
  }
}

export async function persistToken(token: string | null): Promise<void> {
  memoryToken = token;
  try {
    if (Platform.OS === "web") {
      const storage = getWebStorage();
      if (token) {
        storage?.setItem(TOKEN_KEY, token);
      } else {
        storage?.removeItem(TOKEN_KEY);
      }
      return;
    }
    if (token) {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    }
  } catch {
    // Fallback to memoryToken only if SecureStore is unavailable (e.g., unit tests)
  }
}

export async function getBiometricEnabled(): Promise<boolean> {
  try {
    if (Platform.OS === "web") {
      return getWebStorage()?.getItem(BIOMETRIC_ENABLED_KEY) === "true";
    }
    const val = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
    return val === "true";
  } catch {
    return false;
  }
}

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  try {
    if (Platform.OS === "web") {
      const storage = getWebStorage();
      if (enabled) {
        storage?.setItem(BIOMETRIC_ENABLED_KEY, "true");
      } else {
        storage?.removeItem(BIOMETRIC_ENABLED_KEY);
      }
      return;
    }
    if (enabled) {
      await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, "true");
    } else {
      await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
    }
  } catch {
    // ignore
  }
}

export async function getApiOverrideUrl(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(API_OVERRIDE_KEY);
  } catch {
    return null;
  }
}

export async function setApiOverrideUrl(url: string | null): Promise<void> {
  try {
    if (url && url.trim()) {
      await AsyncStorage.setItem(API_OVERRIDE_KEY, url.trim());
    } else {
      await AsyncStorage.removeItem(API_OVERRIDE_KEY);
    }
  } catch {
    // ignore
  }
}
