import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../../api/noticeApi", () => ({
  default: {
    active: vi.fn().mockResolvedValue({
      data: { data: [{ _id: "n1", title: "Holiday on Friday", message: "School closed", updatedAt: "2026-01-01" }] },
    }),
  },
}));
vi.mock("../../../hooks/useThemeMode", () => ({ default: () => ({ isDark: false }) }));
import TeacherNotices from "./TeacherNotices";

const wrap = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TeacherNotices />
    </QueryClientProvider>,
  );

describe("TeacherNotices", () => {
  beforeEach(() => sessionStorage.clear());

  it("shows a notice and hides it after the teacher closes it", async () => {
    wrap();
    expect(await screen.findByText("Holiday on Friday")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Close notice"));
    await waitFor(() => expect(screen.queryByText("Holiday on Friday")).toBeNull());
  });

  it("stays closed on the next render in the same login", async () => {
    sessionStorage.setItem("sams_closed_notices", JSON.stringify(["n1:2026-01-01"]));
    wrap();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("Holiday on Friday")).toBeNull();
  });
});
