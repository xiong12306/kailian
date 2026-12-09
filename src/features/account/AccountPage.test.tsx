import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../app/App";
import { saveProfile, wipeAll } from "../../db";
import type { Profile } from "../../domain/types";
import { ApiFailure } from "../../sync/api";
import type { SyncState } from "../../sync/auto";
import { useSyncState } from "../../sync/auto";
import { syncNow } from "../../sync/engine";
import { deleteAccount, login, logout, register, useSession } from "../../sync/session";
import AccountPage from "./AccountPage";

vi.mock("../../sync/session", () => ({
  useSession: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  deleteAccount: vi.fn(),
}));
vi.mock("../../sync/engine", () => ({ syncNow: vi.fn() }));
vi.mock("../../sync/auto", () => ({ useSyncState: vi.fn(), startAutoSync: vi.fn() }));

// jsdom has no modal dialogs; opening and closing is all the Sheet needs from them.
HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close = function () {
  this.removeAttribute("open");
};

const profile: Profile = {
  id: 1, name: "小李", sex: "male", birthYear: 1998, heightCm: 175, startWeightKg: 75, phase: "cut",
  trainDays: [1], sports: [], injuries: "", dietNotes: "", createdAt: 1,
};

const idle: SyncState = { status: "idle", lastSyncAt: Date.now(), error: null, pending: 0 };

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/account"]}>
      <Routes>
        <Route path="/account" element={<AccountPage />} />
        <Route path="/" element={<p>今天页</p>} />
        <Route path="/welcome" element={<p>欢迎页</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const field = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;
// Password inputs have no role; they are named by their Field the same way.
const password = (container: HTMLElement = document.body) =>
  within(container).getByLabelText("密码", { selector: "input" }) as HTMLInputElement;

function signedIn() {
  vi.mocked(useSession).mockReturnValue({ token: "t", username: "小李" });
}

beforeEach(async () => {
  vi.mocked(useSession).mockReset().mockReturnValue(null);
  vi.mocked(useSyncState).mockReset().mockReturnValue({ status: "off", lastSyncAt: null, error: null, pending: 0 });
  for (const f of [login, register, logout, deleteAccount, syncNow]) vi.mocked(f).mockReset().mockResolvedValue(undefined);
  await wipeAll();
});
afterEach(cleanup);

describe("AccountPage signed out", () => {
  it("starts on the login form and adds the invite code for registering", () => {
    renderPage();
    expect(screen.getByRole("radio", { name: "登录" })).toHaveAttribute("aria-checked", "true");
    expect(field("用户名")).toBeInTheDocument();
    expect(password()).toHaveAttribute("type", "password");
    expect(password()).toHaveAttribute("autocomplete", "current-password");
    expect(screen.queryByRole("textbox", { name: "邀请码" })).toBeNull();
    expect(screen.getByText("登录后，记录会自动同步到服务器，换手机也在。AI 的密钥只留在这台设备上。")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "注册" }));
    expect(field("邀请码")).toBeInTheDocument();
    expect(password()).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByRole("button", { name: "注册" })).toBeInTheDocument();
  });

  it("logs in with what was typed, then goes to /welcome without a profile", async () => {
    renderPage();
    fireEvent.change(field("用户名"), { target: { value: "xiaoli" } });
    fireEvent.change(password(), { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByText("欢迎页")).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith("xiaoli", "12345678");
    // login itself waits for the first sync.
    expect(syncNow).not.toHaveBeenCalled();
  });

  it("goes to the today page after login when there is a profile", async () => {
    await saveProfile(profile);
    renderPage();
    fireEvent.change(field("用户名"), { target: { value: "xiaoli" } });
    fireEvent.change(password(), { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByText("今天页")).toBeInTheDocument();
  });

  it("warns that this device's records may be replaced only when it has some", async () => {
    const warning = "登录到已有记录的账号后，这台设备上现在的记录会被账号里的替换。";
    renderPage();
    expect(screen.queryByText(warning)).toBeNull();
    cleanup();
    await saveProfile(profile);
    renderPage();
    expect(await screen.findByText(warning)).toBeInTheDocument();
  });

  it("registers with the invite code", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("radio", { name: "注册" }));
    fireEvent.change(field("用户名"), { target: { value: "xiaoli" } });
    fireEvent.change(password(), { target: { value: "12345678" } });
    fireEvent.change(field("邀请码"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "注册" }));
    await waitFor(() => expect(register).toHaveBeenCalledWith("xiaoli", "12345678", "abc"));
  });

  it("disables the button and says 请稍候 while the request is out", async () => {
    vi.mocked(login).mockReturnValue(new Promise(() => {}));
    renderPage();
    fireEvent.change(field("用户名"), { target: { value: "xiaoli" } });
    fireEvent.change(password(), { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByRole("button", { name: "请稍候" })).toBeDisabled();
  });

  it("shows the server's sentence when login fails", async () => {
    vi.mocked(login).mockRejectedValue(new ApiFailure(401, "用户名或密码不对"));
    renderPage();
    fireEvent.change(field("用户名"), { target: { value: "xiaoli" } });
    fireEvent.change(password(), { target: { value: "wrong-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("用户名或密码不对");
  });

  it("explains a failed connection in plain words", async () => {
    vi.mocked(login).mockRejectedValue(new TypeError("Failed to fetch"));
    renderPage();
    fireEvent.change(field("用户名"), { target: { value: "xiaoli" } });
    fireEvent.change(password(), { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("没连上服务器，检查一下网络");
  });
});

describe("AccountPage signed in", () => {
  it("shows the username and the sync status, and syncs on demand", async () => {
    signedIn();
    vi.mocked(useSyncState).mockReturnValue(idle);
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("小李");
    expect(screen.getByText(/已同步/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "立即同步" }));
    await waitFor(() => expect(syncNow).toHaveBeenCalledTimes(1));
  });

  it("shows the unsynced count", () => {
    signedIn();
    vi.mocked(useSyncState).mockReturnValue({ ...idle, pending: 3 });
    renderPage();
    expect(screen.getByText("还有 3 条没同步")).toBeInTheDocument();
  });

  it("shows why 立即同步 failed", async () => {
    signedIn();
    vi.mocked(useSyncState).mockReturnValue(idle);
    vi.mocked(syncNow).mockRejectedValue(new TypeError("Failed to fetch"));
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "立即同步" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("没连上服务器，检查一下网络");
  });

  it("logs out only after confirming, and shows a failure while staying signed in", async () => {
    signedIn();
    vi.mocked(useSyncState).mockReturnValue(idle);
    vi.mocked(logout).mockRejectedValue(new ApiFailure(500, "服务器出错了"));
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "退出登录" }));
    expect(logout).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("退出后这台设备上的记录会清空，云端的还在。");
    fireEvent.click(within(dialog).getByRole("button", { name: "退出登录" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("服务器出错了");
    expect(logout).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("小李");
  });

  it("deletes the account with the typed password", async () => {
    signedIn();
    vi.mocked(useSyncState).mockReturnValue(idle);
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "删除账号" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("账号和云端的全部记录会被删除，不能恢复。");
    fireEvent.change(password(dialog), { target: { value: "12345678" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "删除账号" }));
    await waitFor(() => expect(deleteAccount).toHaveBeenCalledWith("12345678"));
  });
});

describe("route gate", () => {
  it("lets /account through without a profile", async () => {
    window.location.hash = "#/account";
    render(<App />);
    expect(await screen.findByRole("radio", { name: "登录" })).toBeInTheDocument();
    expect(window.location.hash).toBe("#/account");
  });
});
