import { useRef, useState } from "react";
import { exportAll, importAll, saveSettings, useSettings, wipeAll } from "../../db";
import { chat } from "../../domain/ai";
import { today } from "../../domain/dates";
import type { Settings } from "../../domain/types";
import { useSession } from "../../sync/session";
import { Button, ErrorNote, Field, List, Page, Row, Segmented, Sheet, TextInput, useToast } from "../../ui";

export default function SettingsPage() {
  const settings = useSettings();
  if (!settings) return null;
  return (
    <Page title="设置" back="/me">
      <div className="flex flex-col gap-10">
        <ThemeSection settings={settings} />
        <AiSection settings={settings} />
        <DataSection />
      </div>
    </Page>
  );
}

function ThemeSection({ settings }: { settings: Settings }) {
  const [error, setError] = useState<unknown>(null);
  return (
    <section className="flex flex-col gap-3">
      <Field label="外观">
        <Segmented
          label="外观"
          value={settings.theme}
          onChange={(theme) => {
            setError(null);
            saveSettings({ ...settings, theme }).catch(setError);
          }}
          options={[
            { value: "dark", label: "深色" },
            { value: "light", label: "浅色" },
          ]}
        />
      </Field>
      {error !== null && <ErrorNote error={error} title="保存失败" />}
    </section>
  );
}

function AiSection({ settings }: { settings: Settings }) {
  const toast = useToast();
  const [draft, setDraft] = useState({ aiBaseUrl: settings.aiBaseUrl, aiKey: settings.aiKey, aiModel: settings.aiModel });
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);
  const [reply, setReply] = useState<string | null>(null);

  const dirty =
    draft.aiBaseUrl !== settings.aiBaseUrl || draft.aiKey !== settings.aiKey || draft.aiModel !== settings.aiModel;
  const trimmed = { aiBaseUrl: draft.aiBaseUrl.trim().replace(/\/+$/, ""), aiKey: draft.aiKey.trim(), aiModel: draft.aiModel.trim() };

  const save = async () => {
    setBusy("save");
    setError(null);
    try {
      await saveSettings({ ...settings, ...trimmed });
      setDraft(trimmed);
      toast("AI 接口已保存");
    } catch (e) {
      setError({ title: "保存失败", error: e });
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy("test");
    setError(null);
    setReply(null);
    try {
      const text = await chat({ ...settings, ...trimmed }, [{ role: "user", content: "请只回复两个字：收到" }]);
      setReply(text.trim());
    } catch (e) {
      setError({ title: "连接失败", error: e });
    } finally {
      setBusy(null);
    }
  };

  const edit = (k: keyof typeof draft) => (v: string) => {
    setReply(null);
    setDraft((d) => ({ ...d, [k]: v }));
  };

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h2 className="text-[17px] font-semibold">AI 接口</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-soft">
          用于拍照估算热量和每周建议，填任何兼容 OpenAI 的接口。不填也能用其它所有功能。密钥只存在这台手机上。
        </p>
      </div>
      <Field label="接口地址">
        <TextInput
          value={draft.aiBaseUrl}
          onChange={edit("aiBaseUrl")}
          placeholder="https://api.example.com/v1"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
      </Field>
      <Field label="密钥">
        <TextInput
          value={draft.aiKey}
          onChange={edit("aiKey")}
          type="password"
          placeholder="sk-…"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </Field>
      <Field label="模型名" hint="需要支持看图，才能拍照记饮食">
        <TextInput
          value={draft.aiModel}
          onChange={edit("aiModel")}
          placeholder="比如 gpt-4o-mini"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
      </Field>
      <div className="flex gap-3">
        <Button className="flex-1" disabled={!dirty || busy !== null} onClick={save}>
          {busy === "save" ? "正在保存" : "保存 AI 设置"}
        </Button>
        <Button variant="ghost" className="flex-1" disabled={busy !== null} onClick={test}>
          {busy === "test" ? "正在连接" : "测试连接"}
        </Button>
      </div>
      {reply !== null && (
        <p className="text-[14px] text-good" role="status">
          连接正常，模型回复：{reply}
        </p>
      )}
      {error && <ErrorNote error={error.error} title={error.title} />}
    </section>
  );
}

function DataSection() {
  const toast = useToast();
  const session = useSession();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);

  const run = async (title: string, job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError({ title, error: e });
    } finally {
      setBusy(false);
    }
  };

  const doExport = () =>
    run("导出失败", async () => {
      const blob = await exportAll();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kailian-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("已导出到下载文件夹");
    });

  const doImport = (file: File) =>
    run("导入失败", async () => {
      setPendingFile(null);
      await importAll(file);
      toast("数据已导入");
    });

  const doWipe = () =>
    run("清空失败", async () => {
      setConfirmWipe(false);
      await wipeAll();
    });

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-[17px] font-semibold">数据</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-soft">所有记录都只存在这台手机的浏览器里。换手机或清理浏览器前先导出一份。</p>
      </div>
      <List>
        <Row title="导出数据" sub="保存成一个文件，包含照片，不含 AI 密钥" onClick={busy ? undefined : doExport} />
        <Row title="导入数据" sub="用导出的文件替换现在的数据" onClick={busy ? undefined : () => fileInput.current?.click()} />
        <Row title={<span className="text-bad">清空数据</span>} onClick={busy ? undefined : () => setConfirmWipe(true)} />
      </List>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) setPendingFile(file);
        }}
      />
      {error && <ErrorNote error={error.error} title={error.title} />}

      <Sheet open={pendingFile !== null} onClose={() => setPendingFile(null)} title="导入这个文件">
        <p className="text-[15px] leading-relaxed text-soft">
          现在手机上的数据会被全部替换成 {pendingFile?.name} 里的内容。
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Button variant="danger" size="lg" block onClick={() => pendingFile && doImport(pendingFile)}>
            导入并替换现有数据
          </Button>
          <Button variant="ghost" size="lg" block className="border-transparent" onClick={() => setPendingFile(null)}>
            取消
          </Button>
        </div>
      </Sheet>

      <Sheet open={confirmWipe} onClose={() => setConfirmWipe(false)} title="清空所有数据">
        <p className="text-[15px] leading-relaxed text-soft">
          训练、饮食、体重、照片和设置都会删除，无法恢复。{session && "云端的数据也会一起删除。"}建议先导出一份。
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Button variant="danger" size="lg" block onClick={doWipe}>
            删除全部数据
          </Button>
          <Button variant="ghost" size="lg" block className="border-transparent" onClick={() => setConfirmWipe(false)}>
            取消
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
