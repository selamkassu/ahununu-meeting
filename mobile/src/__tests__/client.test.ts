/// <reference types="jest" />

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

import { Platform } from "react-native";
import {
  ApiError,
  api,
  buildAuthenticatedUrl,
  getApiBaseUrl,
  setRuntimeApiBaseUrl,
  setToken,
  setUnauthorizedHandler,
} from "../api/client";

describe("api client", () => {
  const originalEnv = process.env.EXPO_PUBLIC_API_URL;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    setRuntimeApiBaseUrl(null);
    setUnauthorizedHandler(null);
    await setToken(null);
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_API_URL = originalEnv;
    globalThis.fetch = originalFetch;
  });

  it("derives platform default API URL and normalizes /api suffix", () => {
    const expectedHost = Platform.OS === "android" ? "10.0.2.2:4010" : "localhost:4010";
    expect(getApiBaseUrl()).toBe(`http://${expectedHost}/api`);

    process.env.EXPO_PUBLIC_API_URL = "http://192.168.1.40:4010/";
    expect(getApiBaseUrl()).toBe("http://192.168.1.40:4010/api");

    setRuntimeApiBaseUrl("https://portal.ahununulogistics.com/api/");
    expect(getApiBaseUrl()).toBe("https://portal.ahununulogistics.com/api");
  });

  it("appends bearer token query param in buildAuthenticatedUrl", async () => {
    setRuntimeApiBaseUrl("http://localhost:4010");
    await setToken("jwt-abc-123");
    expect(buildAuthenticatedUrl("/meetings/documents/doc1/download")).toBe(
      "http://localhost:4010/api/meetings/documents/doc1/download?token=jwt-abc-123"
    );
  });

  it("sends JSON headers for objects and omits Content-Type for FormData", async () => {
    const fetchMock = jest.fn(async (_url: any, _init?: any) => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await setToken("token-xyz");
    await api.post("/auth/login", { email: "a@b.com", password: "secret" });

    const [, jsonOpts] = fetchMock.mock.calls[0] as [any, any];
    expect(jsonOpts.headers["Content-Type"]).toBe("application/json");
    expect(jsonOpts.headers["Authorization"]).toBe("Bearer token-xyz");

    const fd = new FormData();
    fd.append("title", "Attachment");
    await api.post("/meetings/m1/documents", fd);

    const [, fdOpts] = fetchMock.mock.calls[1] as [any, any];
    expect(fdOpts.headers["Content-Type"]).toBeUndefined();
    expect(fdOpts.headers["Authorization"]).toBe("Bearer token-xyz");
  });

  it("formats Zod fieldErrors into ApiError and invokes unauthorizedHandler on 401", async () => {
    const onUnauthorized = jest.fn();
    setUnauthorizedHandler(onUnauthorized);
    await setToken("expired-token");

    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({
        error: "Validation failed",
        details: { fieldErrors: { email: ["Invalid work email"] } },
      }),
    })) as unknown as typeof fetch;

    await expect(api.get("/auth/me")).rejects.toThrow(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    try {
      await api.post("/auth/login", { email: "bad", password: "123" });
    } catch (err: any) {
      expect(err).toBeInstanceOf(ApiError);
      expect(err.message).toContain("email: Invalid work email");
    }
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});
