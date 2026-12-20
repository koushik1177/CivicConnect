import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import AIValidation from "@/components/report/AIValidation";
import IssueCard from "@/components/events/IssueCard";
import ReportIssue from "@/app/dashboard/report/page";
import VerifyIssues from "@/app/admin/verify/page";
import api from "@/lib/api";

vi.mock("@/lib/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
  getCookieValue: vi.fn(() => "csrf-123"),
}));

vi.mock("@/components/report/MapComponent", () => ({
  default: () => <div data-testid="mock-map">Map Component</div>,
}));

describe("Core CivicConnect components", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders AIValidation upload prompt", () => {
    render(
      <AIValidation
        category="roads"
        onValidationSuccess={vi.fn()}
        onValidationFail={vi.fn()}
      />
    );
    expect(screen.getByText("Upload Image Proof")).toBeInTheDocument();
  });

  it("renders IssueCard with title, category, and triggers support callback", () => {
    const onSupport = vi.fn();
    render(
      <IssueCard
        issue={{
          _id: "507f1f77bcf86cd799439011",
          title: "Broken Streetlight",
          description: "Light is out near central park",
          category: "electricity",
          location: { lat: 17.385, lng: 78.4867, address: "Central Park" },
          status: "pending",
          votes: 4,
          priority: "high",
          createdAt: "2026-12-01T00:00:00.000Z",
        }}
        onSupport={onSupport}
      />
    );
    expect(screen.getByText("Broken Streetlight")).toBeInTheDocument();
    const supportBtn = screen.getByRole("button");
    fireEvent.click(supportBtn);
    expect(onSupport).toHaveBeenCalled();
  });

  it("renders ReportIssue step 1 with map and category selector", () => {
    render(<ReportIssue />);
    expect(screen.getByText("Smart Issue Reporting")).toBeInTheDocument();
    expect(screen.getByTestId("mock-map")).toBeInTheDocument();
    expect(screen.getByText("Identify & Upload")).toBeInTheDocument();
  });

  it("renders VerifyIssues and allows admin approval with AI override", async () => {
    (api.get as any).mockResolvedValueOnce({
      data: {
        issues: [
          {
            _id: "507f1f77bcf86cd799439012",
            title: "Water Leak on 5th Ave",
            description: "Pipe burst",
            category: "water",
            priority: "high",
            status: "pending",
            location: { address: "5th Ave" },
            aiAnalysis: {
              uncertain: true,
              confidence: 0.42,
              explanation: "Low light image",
              suggestedCategory: "water",
              suggestedPriority: "medium",
            },
          },
        ],
      },
    });
    (api.post as any).mockResolvedValueOnce({ data: { success: true } });
    (api.get as any).mockResolvedValueOnce({ data: { issues: [] } });

    render(<VerifyIssues />);

    await waitFor(() => {
      expect(screen.getByText("Water Leak on 5th Ave")).toBeInTheDocument();
    });

    expect(screen.getByText(/AI Uncertain/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Approve & Save Review/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/admin/approve",
        expect.objectContaining({ issueId: "507f1f77bcf86cd799439012" })
      );
    });
  });
});
