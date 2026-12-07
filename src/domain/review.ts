import { fromDay, WEEKDAY_NAMES } from "./dates";
import { PHASE_NAMES, SPORT_NAMES } from "./plan";
import type { Finding, Profile, Targets, WeekStats } from "./types";

const kg = (n: number) => `${Number(Math.abs(n).toFixed(1))}kg`;
const changeText = (n: number) => (n < 0 ? `降了 ${kg(n)}` : n > 0 ? `涨了 ${kg(n)}` : "没变");
const LEVEL_ORDER: Record<Finding["level"], number> = { warn: 0, note: 1, good: 2 };

function training(s: WeekStats): Finding | undefined {
  const { workoutsDone: done, workoutsPlanned: planned } = s;
  if (planned === 0) {
    return done > 0 ? { level: "good", title: `本周练了 ${done} 次`, detail: "在“我的计划”里生成一份计划，复盘能算出完成率" } : undefined;
  }
  if (done >= planned) return { level: "good", title: "训练全勤", detail: `本周练了 ${done} 次，下周照这个节奏来` };
  if (done / planned >= 0.5) {
    return { level: "note", title: `训练少了 ${planned - done} 次`, detail: `本周练了 ${done}/${planned} 次，把最容易错过的那天换到更方便的时间` };
  }
  return { level: "warn", title: "训练完成不到一半", detail: `本周练了 ${done}/${planned} 次，下周先保证去健身房，每次练 40 分钟也行` };
}

function protein(s: WeekStats, t: Targets): Finding {
  if (s.avgProteinG === undefined) return { level: "note", title: "这周没有饮食记录", detail: "至少记三天，才能看出吃得够不够" };
  const ratio = s.avgProteinG / t.proteinG;
  const facts = `日均 ${Math.round(s.avgProteinG)}g，目标 ${t.proteinG}g`;
  if (ratio >= 0.9) return { level: "good", title: "蛋白质吃够了", detail: `${facts}，继续保持` };
  if (ratio >= 0.7) return { level: "note", title: "蛋白质差一点", detail: `${facts}，每天加一盒牛奶或两个鸡蛋就能补上` };
  return { level: "warn", title: "蛋白质吃得不够", detail: `${facts}，每餐放一份肉、蛋、奶或豆腐，练完可以加一勺蛋白粉` };
}

function energy(s: WeekStats, profile: Profile, t: Targets): Finding | undefined {
  if (s.avgKcal === undefined) return undefined;
  const diff = (s.avgKcal - t.kcal) / t.kcal;
  const facts = `日均 ${s.avgKcal} 千卡，目标 ${t.kcal} 千卡`;
  if (diff > 0.1) {
    return { level: profile.phase === "cut" ? "warn" : "note", title: "热量吃多了", detail: `${facts}，先从零食、饮料和油炸食物减起` };
  }
  if (diff < -0.1) {
    if (profile.phase === "bulk") return { level: "warn", title: "热量吃得不够", detail: `${facts}，每天加一顿加餐，比如牛奶加香蕉` };
    if (profile.phase === "cut" && diff < -0.2) {
      return { level: "warn", title: "吃得太少了", detail: `${facts}，吃太少容易掉肌肉也难坚持，补到目标附近` };
    }
    return { level: "note", title: "比目标吃得少", detail: `${facts}，别比目标少太多，训练会没力气` };
  }
  return { level: "good", title: "热量控制得不错", detail: `${facts}，差得不多` };
}

function weight(s: WeekStats, profile: Profile): Finding {
  if (s.avgWeightKg === undefined || s.weightChangeKg === undefined) {
    return { level: "note", title: "体重记录不够", detail: "每天早上空腹称一次，复盘才能看出趋势" };
  }
  const change = s.weightChangeKg;
  const pct = (change / s.avgWeightKg) * 100;
  const facts = `7 天平均体重比上周${changeText(change)}`;
  if (profile.phase === "cut") {
    const loss = -pct;
    if (loss > 1.0) return { level: "warn", title: "体重降得太快", detail: `${facts}，超过体重的 1%，每天多吃 100 千卡保住肌肉` };
    if (loss < 0.4) return { level: "note", title: "体重降得慢", detail: `${facts}，如果下周还是这样，每天少吃 100 千卡` };
    return { level: "good", title: "体重下降节奏合适", detail: `${facts}，继续按现在的吃法` };
  }
  if (profile.phase === "bulk") {
    if (pct > 0.35) return { level: "warn", title: "体重涨得太快", detail: `${facts}，每天少吃 100 千卡，少长脂肪` };
    if (pct < 0.1) return { level: "note", title: "体重涨得慢", detail: `${facts}，每天多吃 100 千卡` };
    return { level: "good", title: "体重增长节奏合适", detail: `${facts}，继续按现在的吃法` };
  }
  if (Math.abs(pct) <= 0.5) return { level: "good", title: "体重稳定", detail: `${facts}，保持现在的吃法` };
  return { level: "note", title: "体重有波动", detail: `${facts}，看看这周是不是吃得和平时不一样` };
}

function sport(s: WeekStats, profile: Profile): Finding | undefined {
  if (s.sportMinutes > 360) {
    return { level: "note", title: "运动量偏大", detail: `这周运动了 ${s.sportMinutes} 分钟，打球前一天别练腿，累了就把训练减一组` };
  }
  if (s.sportMinutes > 0) return { level: "good", title: `运动了 ${s.sportMinutes} 分钟`, detail: "运动那天多吃一点主食，睡够觉" };
  if (profile.sports.length > 0) return { level: "note", title: "这周没有记运动", detail: "打完球记一下，消耗和恢复才算得准" };
  return undefined;
}

/** Rule-based weekly findings, warnings first, at most 6. */
export function reviewFindings(stats: WeekStats, profile: Profile, targets: Targets): Finding[] {
  const all = [training(stats), protein(stats, targets), energy(stats, profile, targets), weight(stats, profile), sport(stats, profile)];
  return all
    .filter((f): f is Finding => f !== undefined)
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
    .slice(0, 6);
}

const LEVEL_NAMES: Record<Finding["level"], string> = { good: "做得好", note: "注意", warn: "要改" };

/** Chinese prompt asking the model for next week's adjustments in at most 150 characters and three paragraphs. */
export function reviewPrompt(stats: WeekStats, findings: Finding[], profile: Profile, targets: Targets): string {
  const age = fromDay(stats.weekStart).getFullYear() - profile.birthYear;
  const sports = profile.sports.length === 0
    ? "不做其他运动"
    : "还做这些运动：" + profile.sports.map((s) => `${SPORT_NAMES[s.kind]}（${s.weekdays.map((w) => WEEKDAY_NAMES[w]).join("、")}）`).join("，");
  const meals = stats.avgKcal === undefined || stats.avgProteinG === undefined
    ? "没有饮食记录"
    : `记了 ${stats.daysWithMeals} 天饮食，日均 ${stats.avgKcal} 千卡，蛋白质 ${Math.round(stats.avgProteinG)}g`;
  const body = stats.avgWeightKg === undefined
    ? "体重记录不够"
    : stats.weightChangeKg === undefined
      ? `7 天平均体重 ${stats.avgWeightKg}kg，没有上周数据可比`
      : `7 天平均体重 ${stats.avgWeightKg}kg，比上周${changeText(stats.weightChangeKg)}`;

  const lines = [
    "你是一位务实的健身教练。下面是一位健身新手上一周的数据和规则判断，请给出下周的调整建议。",
    "要求：用不超过 150 字、三段以内回答；说人话，具体到下周做什么；不用感叹号，不说教；训练计划和加重规则是固定的，不要改动作和组数，只在训练完成度、饮食、作息和运动安排上给建议。",
    "",
    `个人情况：${profile.sex === "male" ? "男" : "女"}，${age} 岁，身高 ${profile.heightCm}cm，当前阶段：${PHASE_NAMES[profile.phase]}，每周去健身房 ${profile.trainDays.length} 天，${sports}。`,
  ];
  if (profile.injuries.trim()) lines.push(`旧伤或要避开的动作：${profile.injuries.trim()}`);
  if (profile.dietNotes.trim()) lines.push(`饮食习惯：${profile.dietNotes.trim()}`);
  lines.push(
    `每日目标：${targets.kcal} 千卡，蛋白质 ${targets.proteinG}g，碳水 ${targets.carbG}g，脂肪 ${targets.fatG}g。`,
    "",
    `本周（${stats.weekStart} 起）：`,
    `- 训练完成 ${stats.workoutsDone}/${stats.workoutsPlanned} 次，总容量 ${stats.volumeKg}kg`,
    `- 其他运动 ${stats.sportMinutes} 分钟`,
    `- ${meals}`,
    `- ${body}`,
    "",
    "规则判断：",
    ...findings.map((f) => `- ${LEVEL_NAMES[f.level]}：${f.title}。${f.detail}`),
  );
  return lines.join("\n");
}
