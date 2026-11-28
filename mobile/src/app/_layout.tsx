import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Slot, SplashScreen } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useFonts,
  Roboto_400Regular,
  Roboto_500Medium,
  Roboto_700Bold,
} from "@expo-google-fonts/roboto";
import {
  IBMPlexMono_400Regular,
  IBMPlexMono_600SemiBold,
} from "@expo-google-fonts/ibm-plex-mono";
import { AuthProvider } from "../context/AuthContext";
import { NotificationProvider } from "../context/NotificationContext";
import { ToastProvider } from "../components/ui/Toast";
import { AlertProvider } from "../components/ui/ConfirmDialog";
import { COLORS } from "../theme/tokens";

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnReconnect: true,
    },
  },
});

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  handleRecover = () => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.location.reload();
      return;
    }
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <View style={styles.errorWrap}>
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Unable to load portal</Text>
            <Text style={styles.errorBody}>
              {this.state.error.message || "An unexpected error interrupted startup."}
            </Text>
            <Pressable style={styles.retryBtn} onPress={this.handleRecover}>
              <Text style={styles.retryText}>Reload Portal</Text>
            </Pressable>
          </View>
        </View>
      );
    }
    return this.props.children;
  }
}

function RootSafeArea({ children }: { children: React.ReactNode }) {
  // ExpoRoot already wraps Web in SafeAreaProvider; nesting a second provider without
  // initialMetrics delays first paint with empty measurement divs.
  if (Platform.OS === "web") {
    return <View style={styles.flex}>{children}</View>;
  }
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      {children}
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Roboto_400Regular,
    Roboto_500Medium,
    Roboto_700Bold,
    IBMPlexMono_400Regular,
    IBMPlexMono_600SemiBold,
  });

  useEffect(() => {
    if (Platform.OS === "web" || fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const styleId = "ahununu-web-shell-fix";
      if (!document.getElementById(styleId)) {
        const styleEl = document.createElement("style");
        styleEl.id = styleId;
        styleEl.textContent =
          "html,body{height:100%;background-color:#F6F7F9;margin:0;}" +
          "#root{display:flex;flex:1;flex-direction:column;width:100%;height:100%;min-height:0;overflow:hidden;background-color:#F6F7F9;}";
        document.head.appendChild(styleEl);
      }
    }
  }, []);

  if (Platform.OS !== "web" && !fontsLoaded && !fontError) {
    return (
      <View style={styles.bootWrap}>
        <ActivityIndicator size="large" color={COLORS.brand} />
      </View>
    );
  }

  return (
    <RootErrorBoundary>
      <GestureHandlerRootView style={styles.flex}>
        <RootSafeArea>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <NotificationProvider>
                <ToastProvider>
                  <AlertProvider>
                    <StatusBar style="dark" />
                    <Slot />
                  </AlertProvider>
                </ToastProvider>
              </NotificationProvider>
            </AuthProvider>
          </QueryClientProvider>
        </RootSafeArea>
      </GestureHandlerRootView>
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minHeight: 0,
    ...(Platform.OS === "web"
      ? { width: "100%", height: "100%", overflow: "hidden" as const }
      : null),
  },
  bootWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.canvas,
  },
  errorWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.canvas,
    padding: 24,
  },
  errorCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 20,
    gap: 12,
  },
  errorTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.ink,
  },
  errorBody: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.inkBody,
  },
  retryBtn: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.brand,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  retryText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "600",
  },
});
