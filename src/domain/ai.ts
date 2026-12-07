import type { Meal, Settings } from "./types";

export type ChatContent = string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[];
export interface ChatMessage { role: "system" | "user"; content: ChatContent }

/** Thrown when the AI endpoint, key or model is not filled in. */
export class AiNotConfigured extends Error {
  constructor() {
    super("还没有配置 AI 接口");
    this.name = "AiNotConfigured";
  }
}

/** Thrown when the endpoint answers with a non-2xx status. */
export class AiHttpError extends Error {
  readonly status: number;
  readonly body: string;
  constructor(status: number, body: string) {
    super(`AI 接口返回 ${status}：${body}`);
    this.name = "AiHttpError";
    this.status = status;
    this.body = body;
  }
}

/** Calls an OpenAI-compatible /chat/completions endpoint and returns the first message's text. */
export async function chat(settings: Settings, messages: ChatMessage[], opts?: { json?: boolean }): Promise<string> {
  const baseUrl = settings.aiBaseUrl.trim();
  const key = settings.aiKey.trim();
  const model = settings.aiModel.trim();
  if (!baseUrl || !key || !model) throw new AiNotConfigured();

  const body: Record<string, unknown> = { model, messages };
  if (opts?.json) body.response_format = { type: "json_object" };
  const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new AiHttpError(res.status, text);

  const data = JSON.parse(text) as { choices?: { message?: { content?: unknown } }[] };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error(`AI 接口的返回里没有回答：${text}`);
  return content;
}

const MEAL_SYSTEM = [
  "你是营养师，根据照片估算这一餐的热量和三大营养素。",
  "只返回一个 JSON 对象，格式为 {\"name\": string, \"kcal\": number, \"proteinG\": number, \"carbG\": number, \"fatG\": number}。",
  "name 用简短的中文写出吃的是什么，数字是照片里全部食物的估计值，单位分别是千卡和克。",
].join("\n");

const MAX_KCAL = 5000;
const MAX_GRAMS = 500;

export async function estimateMeal(settings: Settings, imageDataUrl: string): Promise<Omit<Meal, "id" | "date" | "at" | "source">> {
  const content = await chat(settings, [
    { role: "system", content: MEAL_SYSTEM },
    { role: "user", content: [{ type: "text", text: "估算这张照片里的食物" }, { type: "image_url", image_url: { url: imageDataUrl } }] },
  ], { json: true });

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(`AI 返回的不是 JSON：${content}`);
  }
  if (typeof parsed !== "object" || parsed === null) throw new Error(`AI 返回的不是 JSON 对象：${content}`);
  const o = parsed as Record<string, unknown>;
  if (typeof o.name !== "string" || !o.name.trim()) throw new Error(`AI 返回的 name 无效：${content}`);
  const num = (key: "kcal" | "proteinG" | "carbG" | "fatG"): number => {
    const v = o[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error(`AI 返回的 ${key} 无效：${content}`);
    const rounded = key === "kcal" ? Math.round(v) : Math.round(v * 10) / 10;
    // Same limits as the meal form (MacroForm), so an estimate can always be edited there.
    if (rounded > (key === "kcal" ? MAX_KCAL : MAX_GRAMS)) throw new Error(`AI 返回的 ${key} 超出范围：${content}`);
    return rounded;
  };
  return { name: o.name.trim(), kcal: num("kcal"), proteinG: num("proteinG"), carbG: num("carbG"), fatG: num("fatG") };
}
