export interface ErrorNoteProps {
  /** The thrown value; its message is shown as-is. */
  error: unknown;
  /** What was being attempted, e.g. "导入失败". */
  title?: string;
}

/** Shows an error's original message. Never hide errors; render this instead. */
export function ErrorNote({ error, title = "出错了" }: ErrorNoteProps) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div role="alert" className="rounded-2xl bg-bad/10 px-4 py-3 text-[14px]">
      <div className="font-semibold text-bad">{title}</div>
      <div className="mt-1 whitespace-pre-wrap break-words text-ink/90">{message}</div>
    </div>
  );
}
