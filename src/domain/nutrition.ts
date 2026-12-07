import type { Food, Meal, Phase, Profile, Sex, Targets } from "./types";

/** Basal metabolic rate, Mifflin-St Jeor, kcal/day. */
export function bmr(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
}

/**
 * Total daily energy expenditure. Factor = 1.2 + 0.05 per training day + 0.04 per sport session a week, capped at 1.9.
 * Sport sessions are counted per sport and weekday, so two sports on the same day count twice.
 */
export function tdee(profile: Profile, weightKg: number, year: number): number {
  const sportSessions = profile.sports.reduce((n, s) => n + s.weekdays.length, 0);
  const factor = Math.min(1.9, 1.2 + profile.trainDays.length * 0.05 + sportSessions * 0.04);
  return bmr(profile.sex, weightKg, profile.heightCm, year - profile.birthYear) * factor;
}

/**
 * Daily targets. Energy follows the actual weight; protein and fat follow the reference weight
 * min(weight, height cm − 100), so they do not outgrow the energy target for a heavy person on a cut.
 */
export function targets(profile: Profile, weightKg: number, year: number): Targets {
  const energy = tdee(profile, weightKg, year);
  const raw = profile.phase === "cut" ? energy * 0.82 : profile.phase === "bulk" ? energy + 250 : energy;
  const kcal = Math.round(raw / 10) * 10;
  const refKg = Math.min(weightKg, profile.heightCm - 100);
  if (refKg <= 0) throw new Error(`身高 ${profile.heightCm}cm 算不出参考体重，没法定蛋白质和脂肪目标`);
  const proteinG = Math.round((profile.phase === "cut" ? 2.0 : 1.8) * refKg);
  const fatG = Math.round(0.8 * refKg);
  const carbG = Math.round((kcal - proteinG * 4 - fatG * 9) / 4);
  if (carbG < 0) throw new Error(`蛋白质 ${proteinG} 克和脂肪 ${fatG} 克已经超过 ${kcal} 千卡的目标，算不出碳水`);
  return { kcal, proteinG, carbG, fatG };
}

const kg = (n: number) => Number(Math.abs(n).toFixed(2));
const pct = (n: number) => Number(Math.abs(n).toFixed(2));

/**
 * Nudges the daily target by the last week's weight change.
 * Cut: aim to lose 0.4%–1.0% of body weight a week. Bulk: aim to gain 0.1%–0.35%. Maintain and missing data: no change.
 */
export function adjustKcal(target: number, phase: Phase, weeklyChangeKg: number | undefined, weightKg: number): { kcal: number; reason: string } {
  if (weeklyChangeKg === undefined) return { kcal: target, reason: "体重记录还不够，最近两周每周至少称 3 次才调热量" };
  if (phase === "maintain") return { kcal: target, reason: "保持期按目标吃，不随体重调整" };
  const changePct = (weeklyChangeKg / weightKg) * 100;
  const moved = `过去一周体重${weeklyChangeKg < 0 ? "降了" : "涨了"} ${kg(weeklyChangeKg)}kg（${pct(changePct)}%）`;
  const flat = `过去一周体重基本没变`;
  const said = weeklyChangeKg === 0 ? flat : moved;

  if (phase === "cut") {
    const lossPct = -changePct;
    if (lossPct < 0.4) return { kcal: target - 100, reason: `${said}，比计划慢，每天少吃 100 千卡` };
    if (lossPct > 1.0) return { kcal: target + 100, reason: `${said}，掉得太快容易掉肌肉，每天多吃 100 千卡` };
    return { kcal: target, reason: `${said}，节奏合适，热量不变` };
  }
  if (changePct < 0.1) return { kcal: target + 100, reason: `${said}，涨得太慢，每天多吃 100 千卡` };
  if (changePct > 0.35) return { kcal: target - 100, reason: `${said}，涨得太快容易长脂肪，每天少吃 100 千卡` };
  return { kcal: target, reason: `${said}，节奏合适，热量不变` };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function sumMeals(meals: Meal[]): Targets {
  const t = meals.reduce(
    (acc, m) => ({ kcal: acc.kcal + m.kcal, proteinG: acc.proteinG + m.proteinG, carbG: acc.carbG + m.carbG, fatG: acc.fatG + m.fatG }),
    { kcal: 0, proteinG: 0, carbG: 0, fatG: 0 },
  );
  return { kcal: Math.round(t.kcal), proteinG: round1(t.proteinG), carbG: round1(t.carbG), fatG: round1(t.fatG) };
}

const f = (id: string, name: string, serving: string, kcal: number, proteinG: number, carbG: number, fatG: number): Food =>
  ({ id, name, serving, kcal, proteinG, carbG, fatG });

/** Everyday Chinese foods with typical servings. Values follow the China Food Composition tables and USDA data. */
export const FOODS: Food[] = [
  // Staples
  f("rice", "米饭", "一碗（熟 200g）", 232, 5.2, 51.8, 0.6),
  f("brown-rice", "糙米饭", "一碗（熟 200g）", 222, 5.2, 46, 1.8),
  f("rice-porridge", "白粥", "一碗（300g）", 138, 3.3, 29.7, 0.9),
  f("millet-porridge", "小米粥", "一碗（300g）", 138, 4.2, 25.2, 2.1),
  f("mantou", "馒头", "一个（100g）", 223, 7, 47, 1.1),
  f("pork-bun", "肉包子", "一个（100g）", 228, 8, 30, 8.5),
  f("veg-bun", "素包子", "一个（100g）", 204, 6, 36, 4),
  f("xiaolongbao", "小笼包", "一笼 8 个（200g）", 450, 18, 45, 22),
  f("plain-noodles", "清汤面", "一碗（熟面 300g）", 330, 10.5, 69, 1.5),
  f("beef-noodles", "牛肉面", "一碗", 535, 25, 75, 15),
  f("hot-dry-noodles", "热干面", "一份", 498, 14, 70, 18),
  f("rice-noodle-soup", "汤粉（米粉）", "一碗", 450, 15, 75, 10),
  f("dumplings", "猪肉白菜水饺", "10 个（250g）", 521, 21, 62, 21),
  f("wonton", "馄饨", "一碗（15 个）", 348, 15, 45, 12),
  f("egg-fried-rice", "蛋炒饭", "一份（350g）", 602, 16, 85, 22),
  f("youtiao", "油条", "一根（50g）", 194, 3.5, 25.5, 8.8),
  f("jianbing", "煎饼果子", "一份", 447, 14, 55, 19),
  f("roujiamo", "肉夹馍", "一个", 443, 18, 50, 19),
  f("zongzi", "肉粽", "一个（150g）", 328, 10, 45, 12),
  f("whole-wheat-bread", "全麦面包", "一片（35g）", 87, 4, 15, 1.2),
  f("white-toast", "白吐司", "一片（35g）", 95, 3, 17.5, 1.5),
  f("oats", "燕麦片", "一份（干 40g）", 147, 6, 26.8, 2.7),
  f("sweet-potato", "红薯", "一个（200g）", 172, 3.2, 40, 0.2),
  f("corn", "玉米", "一根（可食 100g）", 112, 4, 22.8, 1.2),
  f("potato", "土豆", "一个（200g）", 154, 4, 34, 0.2),
  // Protein foods
  f("chicken-breast", "鸡胸肉", "100g（生重）", 120, 22.5, 0, 2.6),
  f("chicken-breast-cooked", "鸡胸肉（熟）", "100g", 165, 31, 0, 3.6),
  f("chicken-leg", "去皮鸡腿肉（熟）", "100g", 165, 27, 0, 6),
  f("egg", "鸡蛋", "一个（50g）", 72, 6.3, 0.4, 4.8),
  f("egg-white", "蛋清", "一个蛋的量（33g）", 17, 3.6, 0.2, 0.1),
  f("milk", "纯牛奶", "一盒（250ml）", 162, 8, 12, 9),
  f("skim-milk", "脱脂牛奶", "一盒（250ml）", 87, 8.5, 12.5, 0.3),
  f("soy-milk", "无糖豆浆", "一杯（300ml）", 93, 9, 3.6, 4.8),
  f("yogurt", "原味酸奶", "一杯（200g）", 144, 5, 18.6, 5.4),
  f("greek-yogurt", "低脂希腊酸奶", "一杯（150g）", 111, 15, 6, 3),
  f("cheese-slice", "奶酪片", "一片（20g）", 65, 4, 1, 5),
  f("whey", "乳清蛋白粉", "一勺（30g）", 120, 24, 3, 1.5),
  f("protein-bar", "蛋白棒", "一根（60g）", 230, 20, 22, 7),
  f("lean-beef", "瘦牛肉", "100g（生重）", 120, 21, 0, 4),
  f("braised-beef", "卤牛肉", "100g", 245, 31.4, 3.2, 11.9),
  f("pork-loin", "猪里脊", "100g（生重）", 155, 20.2, 0.7, 7.9),
  f("pork-belly", "五花肉", "100g（生重）", 394, 14, 0, 37.5),
  f("steamed-fish", "清蒸鲈鱼", "一份（可食 200g）", 211, 37, 0, 7),
  f("shrimp", "虾仁（熟）", "100g", 99, 24, 0.2, 0.3),
  f("salmon", "三文鱼", "100g（生重）", 200, 20, 0, 13),
  f("canned-tuna", "水浸金枪鱼罐头", "一罐（沥干 100g）", 113, 26, 0, 1),
  f("firm-tofu", "北豆腐", "100g", 102, 11, 2, 5.5),
  f("silken-tofu", "内酯豆腐", "100g", 49, 5, 2.9, 1.9),
  f("edamame", "毛豆", "100g（可食）", 131, 13.1, 10.5, 5),
  f("ham-sausage", "火腿肠", "一根（50g）", 106, 7, 7.8, 5.2),
  f("roast-duck", "北京烤鸭", "100g", 436, 16.6, 6, 38.4),
  f("fried-chicken-leg", "炸鸡腿", "一个（带骨 120g）", 299, 20, 12, 19),
  // Dishes
  f("tomato-egg", "番茄炒蛋", "一份（250g）", 250, 12, 10, 18),
  f("kung-pao-chicken", "宫保鸡丁", "一份（250g）", 499, 35, 20, 31),
  f("green-pepper-pork", "青椒肉丝", "一份（250g）", 380, 22, 10, 28),
  f("fish-flavored-pork", "鱼香肉丝", "一份（250g）", 450, 20, 25, 30),
  f("mapo-tofu", "麻婆豆腐", "一份（250g）", 336, 18, 12, 24),
  f("stir-fried-greens", "清炒时蔬", "一份（250g）", 133, 4, 10, 8.5),
  f("braised-pork", "红烧肉", "一份（150g）", 597, 18, 12, 53),
  f("beef-potato-stew", "土豆烧牛肉", "一份（250g）", 398, 25, 25, 22),
  f("sour-spicy-potato", "酸辣土豆丝", "一份（250g）", 251, 4, 33, 11.5),
  f("sweet-sour-pork", "糖醋里脊", "一份（200g）", 522, 22, 50, 26),
  f("smashed-cucumber", "拍黄瓜", "一份（200g）", 90, 2, 7, 6),
  f("steamed-egg", "鸡蛋羹", "一碗（两个蛋）", 148, 13, 1.5, 10),
  f("seaweed-egg-soup", "紫菜蛋花汤", "一碗", 49, 3.5, 2, 3),
  f("malatang", "麻辣烫", "一份（约 500g）", 545, 25, 55, 25),
  f("braised-chicken-rice", "黄焖鸡米饭", "一份", 884, 40, 100, 36),
  f("chicken-salad", "鸡胸肉沙拉", "一份（不含沙拉酱）", 298, 28, 15, 14),
  f("chicken-burger", "鸡腿堡", "一个", 500, 23, 48, 24),
  f("broccoli", "西兰花（水煮）", "100g", 35, 2.4, 7, 0.4),
  f("lettuce", "生菜", "100g", 16, 1.3, 2.9, 0.2),
  f("cooking-oil", "食用油", "一汤匙（10g）", 90, 0, 0, 10),
  // Fruit
  f("apple", "苹果", "一个（可食 200g）", 104, 0.5, 27.6, 0.3),
  f("banana", "香蕉", "一根（可食 120g）", 107, 1.3, 27.4, 0.4),
  f("orange", "橙子", "一个（可食 150g）", 71, 1.4, 17.6, 0.2),
  f("tangerine", "橘子", "一个（可食 80g）", 42, 0.6, 10.7, 0.2),
  f("pear", "梨", "一个（可食 200g）", 110, 0.7, 28, 0.2),
  f("grapes", "葡萄", "一小串（150g）", 90, 0.8, 23, 0.3),
  f("watermelon", "西瓜", "一块（可食 300g）", 90, 1.8, 22.6, 0.5),
  f("kiwi", "猕猴桃", "一个（可食 80g）", 49, 0.9, 11.7, 0.4),
  f("strawberry", "草莓", "一份（150g）", 48, 1, 11.5, 0.5),
  f("mango", "芒果", "一个（可食 200g）", 120, 1.6, 30, 0.8),
  // Snacks and drinks
  f("peanuts", "花生米", "一小把（30g）", 170, 7.7, 4.8, 14.8),
  f("walnuts", "核桃仁", "一小把（20g）", 131, 3, 2.8, 13),
  f("mixed-nuts", "每日坚果", "一包（25g）", 152, 4.5, 6, 12.5),
  f("dark-chocolate", "黑巧克力", "两小块（20g）", 120, 1.6, 9, 8.5),
  f("potato-chips", "薯片", "一小包（45g）", 241, 3, 24, 15),
  f("egg-tart", "蛋挞", "一个（60g）", 224, 3.6, 21, 14),
  f("cola", "可乐", "一罐（330ml）", 140, 0, 35, 0),
  f("milk-tea", "奶茶（全糖）", "一杯（中杯 500ml）", 396, 3, 60, 16),
  f("latte", "拿铁", "一杯（中杯，全脂奶）", 190, 10, 15, 10),
  f("americano", "美式咖啡", "一杯", 10, 0.6, 1.5, 0.1),
  f("beer", "啤酒", "一罐（330ml）", 142, 1.5, 11.7, 0),
];
