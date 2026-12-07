import type { BodyLog, Day, Photo, Plan, Profile, Settings } from "../domain/types";
import { db, TABLE_NAMES, type TableName } from "./db";

export const DEFAULT_SETTINGS: Settings = { id: 1, aiBaseUrl: "", aiKey: "", aiModel: "", theme: "dark" };

/** The profile, or null before onboarding. */
export async function getProfile(): Promise<Profile | null> {
  return (await db.profile.get(1)) ?? null;
}

export async function saveProfile(p: Profile): Promise<void> {
  await db.profile.put(p);
}

/** The settings row; writes the defaults first when there is none. */
export async function getSettings(): Promise<Settings> {
  return db.transaction("rw", db.settings, async () => {
    const s = await db.settings.get(1);
    if (s) return s;
    await db.settings.put(DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  });
}

export async function saveSettings(s: Settings): Promise<void> {
  await db.settings.put(s);
}

/** The plan with active = 1, or null. */
export async function activePlan(): Promise<Plan | null> {
  const plans = await db.plans.where("active").equals(1).toArray();
  if (plans.length > 1) throw new Error(`数据库里有 ${plans.length} 个启用中的计划`);
  return plans[0] ?? null;
}

/** Deactivates the current plan and stores this one as the active plan. Returns its id. */
export async function replaceActivePlan(plan: Plan): Promise<number> {
  return db.transaction("rw", db.plans, async () => {
    await db.plans.where("active").equals(1).modify({ active: 0 });
    const { id: _drop, ...rest } = plan;
    const id = await db.plans.add({ ...rest, active: 1 });
    if (id === undefined) throw new Error("保存计划后没有拿到 id");
    return id;
  });
}

/** Saves edits to an existing plan in place (e.g. a day moved to another weekday). */
export async function updatePlan(plan: Plan): Promise<void> {
  if (plan.id === undefined) throw new Error("updatePlan 需要已有的计划 id");
  await db.plans.put(plan);
}

/** Stores the body log for log.date, replacing whatever was logged that day. */
export async function putBodyLog(log: Omit<BodyLog, "id">): Promise<void> {
  await db.transaction("rw", db.bodyLogs, async () => {
    const existing = await db.bodyLogs.where("date").equals(log.date).first();
    if (existing) await db.bodyLogs.put({ ...log, id: existing.id });
    else await db.bodyLogs.add(log);
  });
}

/** Finishes onboarding in one transaction: profile, first plan and first weight. */
export async function completeOnboarding(profile: Profile, plan: Plan, day: Day): Promise<void> {
  await db.transaction("rw", db.profile, db.plans, db.bodyLogs, async () => {
    await saveProfile(profile);
    await replaceActivePlan(plan);
    await putBodyLog({ date: day, weightKg: profile.startWeightKg });
  });
}

// ---- export / import ----

const EXPORT_FORMAT = "kailian-export";
const EXPORT_VERSION = 1;

interface ExportedPhoto extends Omit<Photo, "blob"> {
  blob: { type: string; base64: string };
}

interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: number;
  tables: Record<TableName, unknown[]>;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, type: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Every table as one JSON file; photo blobs become base64. */
export async function exportAll(): Promise<Blob> {
  const tables = {} as Record<TableName, unknown[]>;
  await db.transaction("r", TABLE_NAMES.map((n) => db.table(n)), async () => {
    for (const name of TABLE_NAMES) tables[name] = await db.table(name).toArray();
  });
  const photos = tables.photos as Photo[];
  const exportedPhotos: ExportedPhoto[] = [];
  for (const p of photos) {
    exportedPhotos.push({ ...p, blob: { type: p.blob.type, base64: await blobToBase64(p.blob) } });
  }
  tables.photos = exportedPhotos;
  const file: ExportFile = { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: Date.now(), tables };
  return new Blob([JSON.stringify(file)], { type: "application/json" });
}

/** Replaces all data with the contents of an exportAll file. Throws if the file is not one. */
export async function importAll(file: Blob): Promise<void> {
  const parsed: unknown = JSON.parse(await file.text());
  if (typeof parsed !== "object" || parsed === null || (parsed as ExportFile).format !== EXPORT_FORMAT) {
    throw new Error("这不是开练导出的数据文件");
  }
  const data = parsed as ExportFile;
  if (data.version !== EXPORT_VERSION) throw new Error(`不支持的数据文件版本：${data.version}`);
  for (const name of TABLE_NAMES) {
    if (!Array.isArray(data.tables?.[name])) throw new Error(`数据文件缺少表：${name}`);
  }
  const photos = (data.tables.photos as ExportedPhoto[]).map(
    (p): Photo => ({ ...p, blob: base64ToBlob(p.blob.base64, p.blob.type) }),
  );
  await db.transaction("rw", TABLE_NAMES.map((n) => db.table(n)), async () => {
    for (const name of TABLE_NAMES) {
      const table = db.table(name);
      await table.clear();
      await table.bulkAdd(name === "photos" ? photos : data.tables[name]);
    }
  });
}

/** Deletes every row of every table. */
export async function wipeAll(): Promise<void> {
  await db.transaction("rw", TABLE_NAMES.map((n) => db.table(n)), async () => {
    for (const name of TABLE_NAMES) await db.table(name).clear();
  });
}
