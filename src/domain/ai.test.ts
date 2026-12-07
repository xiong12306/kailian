import { afterEach, describe, expect, it, vi } from "vitest";
import { AiHttpError, AiNotConfigured, chat, estimateMeal } from "./ai";
import type { Settings } from "./types";

const settings: Settings = { id: 1, aiBaseUrl: "https://api.example.com/v1/", aiKey: "sk-test", aiModel: "gpt-test", theme: "dark" };

function reply(content: string, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status, headers: { "Content-Type": "application/json" } }));
}

afterEach(() => vi.unstubAllGlobals());

describe("chat", () => {
  it("throws AiNotConfigured when the endpoint or key is empty", async () => {
    const fetch = reply("hi");
    vi.stubGlobal("fetch", fetch);
    await expect(chat({ ...settings, aiBaseUrl: "" }, [{ role: "user", content: "你好" }])).rejects.toBeInstanceOf(AiNotConfigured);
    await expect(chat({ ...settings, aiKey: " " }, [{ role: "user", content: "你好" }])).rejects.toBeInstanceOf(AiNotConfigured);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("posts an OpenAI-style request and returns the message", async () => {
    const fetch = reply("你好");
    vi.stubGlobal("fetch", fetch);
    const messages = [{ role: "system" as const, content: "s" }, { role: "user" as const, content: "u" }];
    expect(await chat(settings, messages, { json: true })).toBe("你好");
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.example.com/v1/chat/completions");
    expect(init.method).toBe("POST");
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBe("Bearer sk-test");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ model: "gpt-test", messages, response_format: { type: "json_object" } });
  });

  it("omits response_format without the json option", async () => {
    const fetch = reply("ok");
    vi.stubGlobal("fetch", fetch);
    await chat(settings, [{ role: "user", content: "u" }]);
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(init.body as string)).not.toHaveProperty("response_format");
  });

  it("throws with status and body on non-2xx", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("invalid api key", { status: 401 })));
    const err = await chat(settings, [{ role: "user", content: "u" }]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AiHttpError);
    expect((err as AiHttpError).status).toBe(401);
    expect((err as AiHttpError).body).toBe("invalid api key");
    expect((err as Error).message).toContain("401");
    expect((err as Error).message).toContain("invalid api key");
  });

  it("throws when the response has no message content", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [] }), { status: 200 })));
    await expect(chat(settings, [{ role: "user", content: "u" }])).rejects.toThrow();
  });
});

describe("estimateMeal", () => {
  it("sends the image and parses the JSON estimate", async () => {
    const fetch = reply(JSON.stringify({ name: "番茄炒蛋盖饭", kcal: 620.4, proteinG: 18, carbG: 85, fatG: 22 }));
    vi.stubGlobal("fetch", fetch);
    const meal = await estimateMeal(settings, "data:image/jpeg;base64,AAAA");
    expect(meal).toEqual({ name: "番茄炒蛋盖饭", kcal: 620, proteinG: 18, carbG: 85, fatG: 22 });
    const body = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.response_format).toEqual({ type: "json_object" });
    const user = body.messages.find((m: { role: string }) => m.role === "user");
    expect(user.content).toContainEqual({ type: "image_url", image_url: { url: "data:image/jpeg;base64,AAAA" } });
  });

  it("rejects non-JSON and bad numbers", async () => {
    vi.stubGlobal("fetch", reply("一碗米饭"));
    await expect(estimateMeal(settings, "data:image/jpeg;base64,AAAA")).rejects.toThrow(/一碗米饭/);
    vi.stubGlobal("fetch", reply(JSON.stringify({ name: "米饭", kcal: "很多", proteinG: 5, carbG: 50, fatG: 1 })));
    await expect(estimateMeal(settings, "data:image/jpeg;base64,AAAA")).rejects.toThrow(/kcal/);
    vi.stubGlobal("fetch", reply(JSON.stringify({ name: "", kcal: 100, proteinG: 5, carbG: 50, fatG: 1 })));
    await expect(estimateMeal(settings, "data:image/jpeg;base64,AAAA")).rejects.toThrow(/name/);
    vi.stubGlobal("fetch", reply(JSON.stringify({ name: "米饭", kcal: -1, proteinG: 5, carbG: 50, fatG: 1 })));
    await expect(estimateMeal(settings, "data:image/jpeg;base64,AAAA")).rejects.toThrow(/kcal/);
  });

  it("rejects numbers above what the meal form accepts", async () => {
    vi.stubGlobal("fetch", reply(JSON.stringify({ name: "米饭", kcal: 5001, proteinG: 5, carbG: 50, fatG: 1 })));
    await expect(estimateMeal(settings, "data:image/jpeg;base64,AAAA")).rejects.toThrow("AI 返回的 kcal 超出范围");
    vi.stubGlobal("fetch", reply(JSON.stringify({ name: "米饭", kcal: 900, proteinG: 5, carbG: 500.5, fatG: 1 })));
    await expect(estimateMeal(settings, "data:image/jpeg;base64,AAAA")).rejects.toThrow("AI 返回的 carbG 超出范围");
    // The limits themselves are fine.
    vi.stubGlobal("fetch", reply(JSON.stringify({ name: "大餐", kcal: 5000, proteinG: 500, carbG: 500, fatG: 500 })));
    await expect(estimateMeal(settings, "data:image/jpeg;base64,AAAA")).resolves.toMatchObject({ kcal: 5000, fatG: 500 });
  });
});
