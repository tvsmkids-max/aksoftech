import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { SnackbarProvider } from "notistack";

const schoolLogin = vi.fn();
vi.mock("../../hooks/useAuth", () => ({
  default: () => ({ login: schoolLogin, isAuthenticated: false, isLoading: false, error: null, clearError: () => {}, user: null }),
}));
vi.mock("../../hooks/usePlatformBrand", () => ({ default: () => ({ brand: { logo: null, productName: "AK" }, loading: false }) }));
vi.mock("../../api/authApi", () => ({ default: { getLoginOptions: vi.fn() } }));
vi.mock("../../api/ownerApi", () => {
  const store = { t: "" };
  return {
    default: { loginOptions: vi.fn(), login: vi.fn() },
    ownerToken: { get: () => store.t, set: (v) => (store.t = v), clear: () => (store.t = "") },
  };
});

import authApi from "../../api/authApi";
import ownerApi, { ownerToken } from "../../api/ownerApi";
import LoginPage from "./LoginPage";

const SCHOOL_OPTIONS = [
  { _id: "u-admin", displayName: "Principal (Admin)", role: "admin" },
  { _id: "u-class", displayName: "Class VI-A", role: "class" },
];
const OWNERS = [
  { name: "Alice", username: "alice" },
  { name: "Bob", username: "bob" },
];

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;
const renderAt = (url) =>
  render(
    <SnackbarProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </SnackbarProvider>,
  );

const codeField = () => screen.getByLabelText("School code");

beforeEach(() => {
  vi.clearAllMocks();
  ownerToken.clear();
  authApi.getLoginOptions.mockResolvedValue({ data: { data: SCHOOL_OPTIONS } });
  ownerApi.loginOptions.mockResolvedValue({ data: { data: OWNERS } });
});

describe("school sign-in is unchanged", () => {
  it("loads school accounts for TVSM and signs an admin in with the school login", async () => {
    schoolLogin.mockResolvedValue();
    renderAt("/login");
    await screen.findByText("Principal (Admin)");
    expect(authApi.getLoginOptions).toHaveBeenCalledWith("TVSM");
    expect(ownerApi.loginOptions).not.toHaveBeenCalled();

    await userEvent.type(screen.getByPlaceholderText("Enter your password"), "Secret#123");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(schoolLogin).toHaveBeenCalledWith({ schoolCode: "TVSM", userId: "u-admin", password: "Secret#123" }));
    expect(ownerApi.login).not.toHaveBeenCalled();
    expect(ownerToken.get()).toBe("");
  });

  it("remembers a school code but never the owner code", async () => {
    renderAt("/login");
    await screen.findByText("Principal (Admin)");
    expect(localStorage.getItem("sams_school_code")).toBe("TVSM");
  });

  it("?school=TVSM pre-fills the code (old /owner/login redirect target)", async () => {
    renderAt("/login?school=TVSM");
    await screen.findByText("Principal (Admin)");
    expect(codeField()).toHaveValue("TVSM");
  });
});

describe("AKSOFTECH owner sign-in", () => {
  it("lists active owners for the code and never asks the school API", async () => {
    renderAt("/login?school=AKSOFTECH");
    await screen.findByText("Alice (alice)");
    expect(ownerApi.loginOptions).toHaveBeenCalledWith("AKSOFTECH");
    expect(authApi.getLoginOptions).not.toHaveBeenCalled();
    expect(screen.getByText("Platform owner sign-in")).toBeInTheDocument();
    expect(localStorage.getItem("sams_school_code")).toBeNull();
  });

  it("typing the code (any case) switches to owner accounts and signs in to /owner", async () => {
    ownerApi.login.mockResolvedValue({ data: { data: { token: "owner-jwt" } } });
    renderAt("/login");
    await screen.findByText("Principal (Admin)");

    await userEvent.clear(codeField());
    await userEvent.type(codeField(), "aksoftech");
    await screen.findByText("Alice (alice)", {}, { timeout: 3000 });

    await userEvent.type(screen.getByPlaceholderText("Enter your password"), "Owner#Pass1");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(ownerApi.login).toHaveBeenCalledWith({ username: "alice", password: "Owner#Pass1" }));
    expect(ownerToken.get()).toBe("owner-jwt");
    expect(schoolLogin).not.toHaveBeenCalled(); // an owner is never signed in as a school user
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/owner"));
  });

  it("a wrong owner password shows the server message and stores no token", async () => {
    ownerApi.login.mockRejectedValue({ response: { data: { message: "Invalid username or password" } } });
    renderAt("/login?school=AKSOFTECH");
    await screen.findByText("Alice (alice)");
    await userEvent.type(screen.getByPlaceholderText("Enter your password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await screen.findByText("Invalid username or password");
    expect(ownerToken.get()).toBe("");
    expect(screen.queryByTestId("where")).toBeNull();
  });
});
