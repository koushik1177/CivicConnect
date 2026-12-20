import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import LoginPage from "@/app/auth/login/page";
import RegisterPage from "@/app/auth/register/page";
import api from "@/lib/api";

vi.mock("@/lib/api", () => ({
  default: {
    post: vi.fn(),
  },
  getCookieValue: vi.fn(() => null),
}));

describe("LoginPage & RegisterPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits login credentials and handles error feedback", async () => {
    (api.post as any).mockRejectedValueOnce({
      response: { data: { message: "Invalid email or password." } },
    });

    render(<LoginPage />);
    fireEvent.change(screen.getByPlaceholderText("Email Address"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Password"), {
      target: { value: "Password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText("Invalid email or password.")).toBeInTheDocument();
    });
  });

  it("enforces password policy on RegisterPage before calling API", async () => {
    render(<RegisterPage />);
    fireEvent.change(screen.getByPlaceholderText("Full Name"), {
      target: { value: "Bob Citizen" },
    });
    fireEvent.change(screen.getByPlaceholderText("Email Address"), {
      target: { value: "bob@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Password \(8\+ chars/i), {
      target: { value: "weak" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Password must be at least 8 characters/i)
      ).toBeInTheDocument();
    });
    expect(api.post).not.toHaveBeenCalled();
  });

  it("shows pending approval notice when registering a department request", async () => {
    (api.post as any).mockResolvedValueOnce({
      data: {
        pendingApproval: true,
        message: "Department account request submitted. An administrator must approve it.",
      },
    });

    render(<RegisterPage />);
    fireEvent.click(screen.getByRole("button", { name: /department/i }));
    fireEvent.change(screen.getByPlaceholderText("Full Name"), {
      target: { value: "Dept Officer" },
    });
    fireEvent.change(screen.getByPlaceholderText("Email Address"), {
      target: { value: "dept@city.gov" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Password \(8\+ chars/i), {
      target: { value: "Password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Department account request submitted/i)
      ).toBeInTheDocument();
    });
  });
});
