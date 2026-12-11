import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../api/ownerApi", () => {
  const store = { t: "tok" };
  return {
    default: {
      me: vi.fn(),
      listOwners: vi.fn(),
      createOwner: vi.fn(),
      updateOwner: vi.fn(),
      resetOwnerPassword: vi.fn(),
      deleteOwner: vi.fn(),
    },
    ownerToken: { get: () => store.t, set: (v) => (store.t = v), clear: () => (store.t = "") },
  };
});

import ownerApi, { ownerToken } from "../../api/ownerApi";
import OwnerAccountsPage from "./OwnerAccountsPage";

const owner = (o) => ({ isActive: true, lastLogin: null, createdAt: "2026-01-01", ...o });
const ALICE = owner({ _id: "A", name: "Alice", username: "alice" });
const BOB = owner({ _id: "B", name: "Bob", username: "bob" });

const setOwners = (list) => ownerApi.listOwners.mockResolvedValue({ data: { data: list } });
const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/owner/owners"]}>
      <Routes>
        <Route path="/owner/owners" element={<OwnerAccountsPage />} />
        <Route path="/login" element={<div>login page</div>} />
      </Routes>
    </MemoryRouter>,
  );
const row = (u) => within(screen.getByTestId(`owner-${u}`));

beforeEach(() => {
  vi.clearAllMocks();
  ownerToken.set("tok");
  ownerApi.me.mockResolvedValue({ data: { data: { _id: "A" } } });
  setOwners([ALICE, BOB]);
});

describe("owner accounts", () => {
  it("lists owners with status and marks the signed-in one", async () => {
    renderPage();
    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(row("alice").getByText("You")).toBeInTheDocument();
    expect(row("bob").getByText("Active")).toBeInTheDocument();
  });

  it("creates an owner and only sends the typed password once matching", async () => {
    ownerApi.createOwner.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText("Bob");
    await userEvent.click(screen.getByRole("button", { name: "Add owner" }));
    const dlg = within(await screen.findByRole("dialog"));
    await userEvent.type(dlg.getByLabelText("Name"), "Cara");
    await userEvent.type(dlg.getByLabelText("Username"), "cara");
    await userEvent.type(dlg.getByLabelText("Password"), "Strong#Pass1");
    await userEvent.type(dlg.getByLabelText("Confirm password"), "different");
    expect(dlg.getByRole("button", { name: "Add owner" })).toBeDisabled();
    await userEvent.clear(dlg.getByLabelText("Confirm password"));
    await userEvent.type(dlg.getByLabelText("Confirm password"), "Strong#Pass1");
    await userEvent.click(dlg.getByRole("button", { name: "Add owner" }));
    await waitFor(() => expect(ownerApi.createOwner).toHaveBeenCalledWith({ name: "Cara", username: "cara", password: "Strong#Pass1" }));
    expect(await screen.findByText("Owner added")).toBeInTheDocument();
  });

  it("shows the server's error (e.g. weak password) and keeps the dialog open", async () => {
    ownerApi.createOwner.mockRejectedValue({ response: { data: { message: "Password must contain at least one number" } } });
    renderPage();
    await screen.findByText("Bob");
    await userEvent.click(screen.getByRole("button", { name: "Add owner" }));
    const dlg = within(await screen.findByRole("dialog"));
    await userEvent.type(dlg.getByLabelText("Name"), "Cara");
    await userEvent.type(dlg.getByLabelText("Username"), "cara");
    await userEvent.type(dlg.getByLabelText("Password"), "Password#x");
    await userEvent.type(dlg.getByLabelText("Confirm password"), "Password#x");
    await userEvent.click(dlg.getByRole("button", { name: "Add owner" }));
    expect(await dlg.findByText("Password must contain at least one number")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("edits name and username", async () => {
    ownerApi.updateOwner.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText("Bob");
    await userEvent.click(row("bob").getByRole("button", { name: "Edit" }));
    const dlg = within(await screen.findByRole("dialog"));
    await userEvent.clear(dlg.getByLabelText("Name"));
    await userEvent.type(dlg.getByLabelText("Name"), "Robert");
    await userEvent.click(dlg.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(ownerApi.updateOwner).toHaveBeenCalledWith("B", { name: "Robert", username: "bob" }));
  });

  it("resets another owner's password; your own row has no reset button", async () => {
    ownerApi.resetOwnerPassword.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText("Bob");
    expect(row("alice").queryByRole("button", { name: "Reset password" })).toBeNull();
    await userEvent.click(row("bob").getByRole("button", { name: "Reset password" }));
    const dlg = within(await screen.findByRole("dialog"));
    await userEvent.type(dlg.getByLabelText("New password"), "Another#Pass9");
    await userEvent.type(dlg.getByLabelText("Confirm new password"), "Another#Pass9");
    await userEvent.click(dlg.getByRole("button", { name: "Reset password" }));
    await waitFor(() => expect(ownerApi.resetOwnerPassword).toHaveBeenCalledWith("B", "Another#Pass9"));
    expect(await screen.findByText(/signed out/i)).toBeInTheDocument();
  });

  it("deactivating asks for confirmation first", async () => {
    ownerApi.updateOwner.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText("Bob");
    await userEvent.click(row("bob").getByRole("button", { name: "Deactivate" }));
    expect(ownerApi.updateOwner).not.toHaveBeenCalled();
    const dlg = within(await screen.findByRole("dialog"));
    await userEvent.click(dlg.getByRole("button", { name: "Deactivate" }));
    await waitFor(() => expect(ownerApi.updateOwner).toHaveBeenCalledWith("B", { isActive: false }));
  });

  it("delete needs the username typed back", async () => {
    ownerApi.deleteOwner.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText("Bob");
    await userEvent.click(row("bob").getByRole("button", { name: "Delete" }));
    const dlg = within(await screen.findByRole("dialog"));
    const confirm = dlg.getByRole("button", { name: "Delete owner" });
    expect(confirm).toBeDisabled();
    await userEvent.type(dlg.getByLabelText(/Type "bob"/), "bo");
    expect(confirm).toBeDisabled();
    await userEvent.type(dlg.getByLabelText(/Type "bob"/), "b");
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    await waitFor(() => expect(ownerApi.deleteOwner).toHaveBeenCalledWith("B", "bob"));
  });

  it("the last active owner cannot be deactivated or deleted from the screen", async () => {
    setOwners([ALICE, { ...BOB, isActive: false }]);
    renderPage();
    await screen.findByText("Bob");
    expect(row("alice").getByRole("button", { name: "Deactivate" })).toBeDisabled();
    expect(row("alice").getByRole("button", { name: "Delete" })).toBeDisabled();
    // an inactive owner can still be activated or deleted
    expect(row("bob").getByRole("button", { name: "Activate" })).toBeEnabled();
    expect(row("bob").getByRole("button", { name: "Delete" })).toBeEnabled();
  });

  it("deleting your own account signs you out to the login page", async () => {
    ownerApi.deleteOwner.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText("Bob");
    await userEvent.click(row("alice").getByRole("button", { name: "Delete" }));
    const dlg = within(await screen.findByRole("dialog"));
    expect(dlg.getByText(/your own account/i)).toBeInTheDocument();
    await userEvent.type(dlg.getByLabelText(/Type "alice"/), "alice");
    await userEvent.click(dlg.getByRole("button", { name: "Delete owner" }));
    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(ownerToken.get()).toBe("");
  });

  it("surfaces a server refusal for the last-owner rule", async () => {
    ownerApi.updateOwner.mockRejectedValue({ response: { data: { message: "You cannot deactivate the last active owner" } } });
    renderPage();
    await screen.findByText("Bob");
    await userEvent.click(row("bob").getByRole("button", { name: "Deactivate" }));
    const dlg = within(await screen.findByRole("dialog"));
    await userEvent.click(dlg.getByRole("button", { name: "Deactivate" }));
    expect(await dlg.findByText("You cannot deactivate the last active owner")).toBeInTheDocument();
  });
});
