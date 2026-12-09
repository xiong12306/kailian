import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { getProfile, useProfile } from "../../db";
import { toDay } from "../../domain/dates";
import type { Session } from "../../../server/protocol";
import { useSyncState } from "../../sync/auto";
import { syncNow } from "../../sync/engine";
import { deleteAccount, login, logout, register, useSession } from "../../sync/session";
import { Button, ErrorNote, Field, List, Page, Row, Segmented, Sheet, TextInput } from "../../ui";

/** fetch rejects with a TypeError when the server cannot be reached; its own message means nothing to people. */
function explain(e: unknown): unknown {
  return e instanceof TypeError ? new Error("没连上服务器，检查一下网络") : e;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "14:05" today, "12月8日 14:05" before. */
function formatTime(at: number): string {
  const d = new Date(at);
  const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return toDay(d) === toDay(new Date()) ? clock : `${d.getMonth() + 1}月${d.getDate()}日 ${clock}`;
}

export default function AccountPage() {
  const session = useSession();
  const navigate = useNavigate();
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<unknown>(null);

  const sync = async () => {
    setSyncing(true);
    setSyncError(null);
    try {
      await syncNow();
    } catch (e) {
      setSyncError(explain(e));
    } finally {
      setSyncing(false);
    }
  };

  // Where to go depends on whether the account has a profile; login has already pulled it.
  const arrive = async () => {
    navigate((await getProfile()) ? "/" : "/welcome", { replace: true });
  };

  if (session === undefined) return null;
  if (session === null) return <SignIn onSignedIn={arrive} />;
  return <Account session={session} syncing={syncing} syncError={syncError} onSync={sync} />;
}

function SignIn({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const profile = useProfile();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const label = mode === "login" ? "登录" : "注册";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") await login(username.trim(), password);
      else await register(username.trim(), password, invite.trim());
    } catch (err) {
      setError(explain(err));
      setBusy(false);
      return;
    }
    await onSignedIn();
  };

  return (
    <Page title="账号" back="/me">
      <form className="flex flex-col gap-5" onSubmit={submit}>
        <Segmented
          label="登录或注册"
          value={mode}
          onChange={(m) => {
            setError(null);
            setMode(m);
          }}
          options={[
            { value: "login", label: "登录" },
            { value: "register", label: "注册" },
          ]}
        />
        <Field label="用户名">
          <TextInput value={username} onChange={setUsername} autoComplete="username" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        </Field>
        <Field label="密码">
          <TextInput
            value={password}
            onChange={setPassword}
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </Field>
        {mode === "register" && (
          <Field label="邀请码">
            <TextInput value={invite} onChange={setInvite} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </Field>
        )}
        <Button type="submit" size="lg" block disabled={busy}>
          {busy ? "请稍候" : label}
        </Button>
        {error !== null && <ErrorNote error={error} title={`${label}失败`} />}
        <p className="text-[13px] leading-relaxed text-soft">登录后，记录会自动同步到服务器，换手机也在。AI 的密钥只留在这台设备上。</p>
        {profile && <p className="text-[13px] leading-relaxed text-soft">登录到已有记录的账号后，这台设备上现在的记录会被账号里的替换。</p>}
      </form>
    </Page>
  );
}

interface AccountProps {
  session: Session;
  /** 立即同步 is running. */
  syncing: boolean;
  /** Why that sync failed; automatic syncs report through useSyncState. */
  syncError: unknown;
  onSync: () => void;
}

function Account({ session, syncing, syncError, onSync }: AccountProps) {
  const state = useSyncState();
  const [sheet, setSheet] = useState<"logout" | "delete" | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const open = (which: "logout" | "delete") => {
    setError(null);
    setPassword("");
    setSheet(which);
  };
  const close = () => {
    if (!busy) setSheet(null);
  };

  // On success the session is gone and the page turns into the sign-in form.
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  };

  const failure = syncError ?? state.error;
  let status: string | null = null;
  if (syncing || state.status === "syncing") status = "同步中…";
  else if (state.pending > 0) status = `还有 ${state.pending} 条没同步`;
  else if (state.lastSyncAt !== null) status = `已同步 · ${formatTime(state.lastSyncAt)}`;

  return (
    <Page title={session.username} back="/me">
      <section className="flex flex-col gap-3">
        {failure !== null && !syncing ? (
          <ErrorNote error={failure} title="同步失败" />
        ) : (
          status !== null && (
            <p className="text-[15px] text-soft" role="status">
              {status}
            </p>
          )
        )}
        <List>
          <Row title="立即同步" onClick={syncing ? undefined : onSync} />
          <Row title="退出登录" onClick={() => open("logout")} />
          <Row title={<span className="text-bad">删除账号</span>} onClick={() => open("delete")} />
        </List>
      </section>

      <Sheet open={sheet === "logout"} onClose={close} title="退出登录">
        <p className="text-[15px] leading-relaxed text-soft">退出后这台设备上的记录会清空，云端的还在。</p>
        <div className="mt-6 flex flex-col gap-2">
          <Button variant="danger" size="lg" block disabled={busy} onClick={() => run(logout)}>
            {busy ? "请稍候" : "退出登录"}
          </Button>
          <Button variant="ghost" size="lg" block className="border-transparent" disabled={busy} onClick={close}>
            取消
          </Button>
          {error !== null && <ErrorNote error={error} title="退出失败" />}
        </div>
      </Sheet>

      <Sheet open={sheet === "delete"} onClose={close} title="删除账号">
        <p className="text-[15px] leading-relaxed text-soft">账号和云端的全部记录会被删除，不能恢复。</p>
        <div className="mt-5">
          <Field label="密码">
            <TextInput value={password} onChange={setPassword} type="password" autoComplete="current-password" />
          </Field>
        </div>
        <div className="mt-6 flex flex-col gap-2">
          <Button variant="danger" size="lg" block disabled={busy || password === ""} onClick={() => run(() => deleteAccount(password))}>
            {busy ? "请稍候" : "删除账号"}
          </Button>
          <Button variant="ghost" size="lg" block className="border-transparent" disabled={busy} onClick={close}>
            取消
          </Button>
          {error !== null && <ErrorNote error={error} title="删除失败" />}
        </div>
      </Sheet>
    </Page>
  );
}
