import { describe, it, expect, beforeEach, vi } from "vitest";
import { useAuthStore } from "@/stores/authStore";
import api from "@/lib/api";

vi.mock("@/lib/api", () => ({
  default: {
    post: vi.fn().mockResolvedValue({ data: { success: true } }),
    get: vi.fn(),
    patch: vi.fn(),
  },
  getCookieValue: vi.fn(() => null),
}));

describe("authStore", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ user: null });
  });

  it("stores normalized user metadata without storing JWT in localStorage", () => {
    useAuthStore.getState().login(
      {
        id: "u1",
        name: "Alice",
        email: "alice@example.com",
        role: "citizen",
      },
      "should-not-be-stored"
    );

    expect(useAuthStore.getState().user?.name).toBe("Alice");
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toContain("alice@example.com");
  });

  it("calls /auth/logout and clears user state on logout", async () => {
    useAuthStore.getState().login({
      id: "u1",
      name: "Alice",
      email: "alice@example.com",
      role: "citizen",
    });

    await useAuthStore.getState().logout();
    expect(api.post).toHaveBeenCalledWith("/auth/logout");
    expect(useAuthStore.getState().user).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
  });
});
