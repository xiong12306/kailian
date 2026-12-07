# 开练（kailian）实现计划

> **For agentic workers:** 每个任务由一个子代理实现。只改自己任务"Files"里列出的目录；别的目录只读。数据契约在 `src/domain/types.ts`，不要改它，缺字段就在最终汇报里提出来。

**Goal:** 一个装在安卓手机桌面上的健身助手：告诉我今天练什么、吃多少，把练的、吃的、体重都记下来，每周给一次复盘，还能拍视频检查动作。

**Architecture:** 纯前端的可安装网页应用（PWA），部署在 GitHub Pages 的 `/kailian/` 路径下。所有数据存在手机本地的 IndexedDB 里，可导出导入。AI 功能通过用户自己填的 OpenAI 兼容接口调用，不填就不显示 AI 结果，其余功能照常可用。训练计划和加重规则是固定的规则，不由 AI 生成。

**Tech Stack:** Vite 8、React 19、TypeScript 7、Tailwind 4、react-router 7（HashRouter）、Dexie 4、vitest 5、@mediapipe/tasks-vision、vite-plugin-pwa。包管理用 pnpm，Node 24。

**使用者画像（默认值按他来）：** 男，28 岁，健身新手，先减脂再增肌，每周去健身房 4 天，器械齐全，另外打篮球和羽毛球，安卓手机。

## Global Constraints

- 命令：`pnpm test`（vitest run）、`pnpm typecheck`、`pnpm build`。运行前先 `export PATH=$HOME/.nvm/versions/node/v24.22.2/bin:$PATH`。
- 界面文字全部是简体中文；代码、注释、标识符用英文。
- 不加 fallback、不吞异常。出错就让它抛出来，界面上用 `src/ui` 里的错误提示组件显示原文。
- 日期一律用本地时区的 `"YYYY-MM-DD"`（`Day` 类型），用 `src/domain/dates.ts` 里的函数，不要自己拼。
- 重量单位只有 kg。
- 不 commit、不 push，主会话统一提交。
- 不新增依赖；确实需要时在汇报里说明，不要自己装。
- 资源路径必须兼容 `base: "/kailian/"`：用 `import.meta.env.BASE_URL`，不要写死 `/`。

## Design System（所有界面任务都要遵守）

这是一个在健身房里单手、出着汗用的工具。原则：**一屏只有一个主要动作；数字大、标签小；能不出现的东西就不出现。**

- **主题：** 默认深色，支持浅色（`<html data-theme>`，颜色全部走 CSS 变量，在 `src/index.css` 的 `@theme` 里定义成 Tailwind 颜色）。
  - 深色：`--bg #0E1014`、`--surface #171A21`、`--line #262B35`、`--ink #F2F4F7`、`--soft #8E97A6`、`--accent #FF6A2A`（篮球橙）、`--good #3ECF9A`、`--warn #F5B942`、`--bad #FF5D5D`。
  - 浅色：`--bg #F6F7F9`、`--surface #FFFFFF`、`--line #E4E7EC`、`--ink #12161C`、`--soft #5F6875`、`--accent #FF5B14`，其余同色系加深。
- **字体：** 标题和大数字用得意黑（`@fontsource/smiley-sans/chinese-simplified-400-italic.css`，`font-style: italic`）；正文用系统黑体。数字用 `tabular-nums`。
- **版式：** 手机优先，内容最宽 480px 居中；页面左右留白 20px；圆角统一 16px（按钮 999px 或 14px）；点击区域不小于 44px。
- **导航：** 底部四个标签：今天、训练、饮食、我的。进行中的训练是全屏页面，没有底部标签。
- **禁止：** 卡片套卡片、装饰性图标和表情、渐变背景、阴影堆叠、全大写标签、每个区块都加小标题、加载骨架屏的闪烁动画。空状态只写一句话加一个按钮。
- **动效：** 只有回应操作的动效（按下、展开、完成一组时的勾选）。尊重 `prefers-reduced-motion`。
- **文案：** 说人话，按钮写清楚按下去会发生什么（"开始今天的训练"，不是"开始"）。不用感叹号，不说教。

## 目录与归属

```
src/domain/     纯逻辑，无 React、无 Dexie。任务 A
src/db/         Dexie 数据库和读写函数。任务 B
src/ui/         通用界面组件。任务 B
src/app/        路由、外壳、底部导航。任务 B
src/features/onboarding, settings   任务 B
src/features/training               任务 C
src/features/nutrition              任务 D
src/features/body, review           任务 E
src/features/form                   任务 F
src/features/today                  任务 G
```

---

### Task A: 领域逻辑（纯函数加测试）

**Files:** `src/domain/*`（不含 `types.ts`），测试放 `src/domain/*.test.ts`。

**Produces（签名固定，后面的任务按这个用）：**

- `dates.ts`：`today(): Day`、`toDay(d: Date): Day`、`fromDay(day: Day): Date`、`addDays(day: Day, n: number): Day`、`weekStart(day: Day): Day`（周一为一周开始）、`weekdayOf(day: Day): Weekday`、`WEEKDAY_NAMES: string[]`（"周日"…"周六"）。
- `exercises.ts`：`EXERCISES: Exercise[]`（至少 40 个，覆盖所有肌群和五种器械，中文名、要点、常见错误都写好；`squat`、`deadlift`、`overhead-press` 三个的 `formCheck` 为 true）、`exercise(id): Exercise`（找不到就抛错）。
- `plan.ts`：`buildPlan(profile: Profile, now: number): Plan`。
  - 2 天：全身 A/B；3 天：全身 A/B/C；4 天：上肢/下肢/上肢/下肢；5–6 天：推/拉/腿循环。
  - 每天 5–6 个动作，先复合后孤立。新手默认 3 组，复合动作 6–10 次、休息 150 秒，孤立动作 10–15 次、休息 75 秒。
  - 训练日按 `profile.trainDays` 排。下肢日不要排在篮球、羽毛球、跑步、徒步日的当天和前一天；排不开时选冲突最少的方案。
  - `SPORT_NAMES: Record<SportKind, string>`、`PHASE_NAMES: Record<Phase, string>`。
- `progression.ts`：`nextTarget(item: PlanItem, ex: Exercise, history: SetLog[][]): { weightKg: number; reps: number; reason: string }`。`history` 是这个动作最近几次训练的已完成组，最新的在前。
  - 没有历史：重量 0（表示"自己选一个能做 repMax 次还剩两三次余力的重量"），次数 `repMin`。
  - 上次所有组都达到 `repMax`：加一个 `stepKg`，次数回到 `repMin`。
  - 否则：重量不变，目标次数是上次最少那组加 1，不超过 `repMax`。
  - 连续三次同一重量都没达到 `repMin`：减 10%（按 `stepKg` 取整），`reason` 说明是减量。
  - `e1rm(weightKg, reps): number`（Epley 公式）。
- `nutrition.ts`：
  - `bmr(sex, weightKg, heightCm, age): number`（Mifflin-St Jeor）。
  - `tdee(profile: Profile, weightKg: number, year: number): number`：BMR 乘活动系数，系数 = 1.2 + 每周训练天数 × 0.05 + 每周运动天数 × 0.04，上限 1.9。
  - `targets(profile, weightKg, year): Targets`：减脂 = TDEE 的 82%，增肌 = TDEE 加 250，保持 = TDEE。蛋白质减脂期 2.0 g/kg、其它 1.8 g/kg；脂肪 0.8 g/kg；其余给碳水。热量四舍五入到 10。
  - `adjustKcal(target: number, phase: Phase, weeklyChangeKg: number | undefined, weightKg: number): { kcal: number; reason: string }`：减脂期每周应掉体重的 0.4%–1.0%；掉得太慢减 100 kcal，太快加 100 kcal；增肌期每周应涨 0.1%–0.35%，反向同理；没有数据时不动。
  - `FOODS: Food[]`：至少 80 种中国人常吃的食物和常见份量（米饭一碗、鸡胸肉 100g、鸡蛋一个、牛奶一盒、馒头、面条、常见炒菜、水果、蛋白粉一勺等）。
  - `sumMeals(meals: Meal[]): Targets`。
- `activity.ts`：`activityKcal(kind, minutes, intensity, weightKg): number`（MET 法，篮球 6/8/10，羽毛球 4.5/5.5/7，其余给合理值）。
- `stats.ts`：`movingAverage(logs: BodyLog[], day: Day, window = 7): number | undefined`、`weekStats(input: { weekStart: Day; plan?: Plan; workouts: Workout[]; sets: SetLog[]; activities: Activity[]; meals: Meal[]; bodyLogs: BodyLog[] }): WeekStats`。
- `review.ts`：`reviewFindings(stats: WeekStats, profile: Profile, targets: Targets): Finding[]`（规则判断：训练完成率、蛋白质是否达标、热量偏差、体重变化是否在合理区间、运动量；每条有标题和一句建议，最多 6 条）、`reviewPrompt(stats, findings, profile, targets): string`（给大模型的中文提示词，要求它用不超过 150 字、三段以内给出下周的调整建议）。
- `ai.ts`：`chat(settings: Settings, messages: { role: "system" | "user"; content: string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[] }[], opts?: { json?: boolean }): Promise<string>`。POST 到 `${aiBaseUrl}/chat/completions`，带 `Authorization: Bearer`。`aiBaseUrl` 或 `aiKey` 为空时抛 `AiNotConfigured`（导出这个错误类）。非 2xx 时抛出带状态码和响应正文的错误。`estimateMeal(settings, imageDataUrl: string): Promise<Omit<Meal, "id" | "date" | "at" | "source">>`：让模型返回 JSON `{name,kcal,proteinG,carbG,fatG}`，解析并校验数字。

**Tests（每个文件都要有，关键断言）：** 4 天计划是上下肢分化且下肢日避开篮球日；`nextTarget` 的四种情况；75kg、175cm、28 岁男性的 BMR 为 1709（四舍五入）；减脂目标小于 TDEE；`adjustKcal` 三种方向；`weekStats` 的各项求和；`weekStart("2026-12-09")` 为 `"2026-12-07"`；`chat` 未配置时抛 `AiNotConfigured`（用 `vi.stubGlobal("fetch")` 测请求格式）。

---

### Task B: 地基界面（设计系统、数据库、外壳、建档、设置）

**Files:** `src/index.css`、`src/main.tsx`、`src/App.tsx`（可删）、`index.html`、`src/ui/*`、`src/db/*`、`src/app/*`、`src/features/onboarding/*`、`src/features/settings/*`。

**Consumes:** `src/domain/types.ts`；任务 A 的 `dates.ts`、`plan.ts`、`nutrition.ts`（并行开发，按上面的签名写，import 路径 `../../domain/xxx`；若文件还不存在，先按签名调用，最后再跑类型检查）。

**Produces:**

- `src/db/db.ts`：`db`（Dexie 实例，库名 `kailian`），表：`profile`(id)、`settings`(id)、`plans`(++id, active)、`workouts`(++id, date)、`sets`(++id, workoutId, exerciseId, [exerciseId+at])、`activities`(++id, date)、`meals`(++id, date)、`bodyLogs`(++id, &date)、`photos`(++id, date)、`reviews`(++id, &weekStart)、`formChecks`(++id, date, exerciseId)。
- `src/db/queries.ts`：`getProfile()`、`saveProfile(p)`、`getSettings()`（没有就返回并写入默认值，主题 dark）、`saveSettings(s)`、`activePlan()`、`replaceActivePlan(plan)`、`exportAll(): Promise<Blob>`（JSON，照片转 base64）、`importAll(file: Blob): Promise<void>`（清空后写入）、`wipeAll()`。
- `src/db/hooks.ts`：`useProfile()`、`useSettings()`、`useActivePlan()`（基于 `useLiveQuery`，加载中返回 `undefined`，没有数据返回 `null`）。
- `src/ui/`：`Button`（primary / ghost / danger，尺寸 lg / md）、`Page`（标题、可选返回、内容区，处理安全区留白）、`Sheet`（底部弹层）、`Field`、`NumberInput`（大号数字输入，带加减按钮和步长）、`Segmented`、`Chip`、`Stat`（大数字加小标签）、`ProgressRing`、`ProgressBar`、`LineChart`（纯 SVG 折线图，props：`points: {x: string; y: number}[]`、可选 `target`）、`Empty`（一句话加一个按钮）、`ErrorNote`、`Toast`（`useToast()`）。每个组件一个文件，从 `src/ui/index.ts` 统一导出。
- `src/app/App.tsx`：HashRouter。没有 profile 时所有路径都去 `/welcome`。路由表（其它任务的页面先放占位组件，文件名固定，后面的任务会覆盖）：
  - `/` → `features/today/TodayPage`
  - `/training` → `features/training/TrainingPage`；`/training/workout/:id` → `WorkoutPage`（全屏）；`/training/history` → `HistoryPage`；`/training/exercise/:id` → `ExercisePage`；`/training/activity` → `ActivityPage`
  - `/nutrition` → `features/nutrition/NutritionPage`
  - `/me` → `features/settings/MePage`；`/me/body` → `features/body/BodyPage`；`/me/review` → `features/review/ReviewPage`；`/me/form` → `features/form/FormPage`；`/me/settings` → `features/settings/SettingsPage`；`/me/plan` → `features/settings/PlanPage`
  - `src/app/TabBar.tsx`：底部四个标签。
- 建档流程 `/welcome`：一步一屏，共六步：称呼和性别、出生年和身高体重、目标（先减脂再增肌 / 增肌 / 保持，可选目标体重）、每周哪几天去健身房、还做哪些运动及在周几、旧伤和饮食忌口（可跳过）。最后一屏展示生成的计划概览和每日热量、蛋白质目标，按"就按这个开始"后写入 profile、计划和第一条体重记录，进入首页。
- "我的"页：进入身体记录、每周复盘、动作检查、我的计划、设置的五个入口，加当前阶段和已坚持的周数。
- 设置页：主题、AI 接口（地址、密钥、模型名，带"测试连接"按钮，调 `chat` 发一句话）、导出数据、导入数据、清空数据（需二次确认）。
- 计划页：查看当前计划的每一天；可以改某天的星期；"按我的资料重新生成"按钮。

**验证：** `pnpm typecheck`、`pnpm build` 通过；为 `exportAll`/`importAll` 写一个往返测试。

---

### Task C: 训练（计划、训练进行中、历史、运动记录）

**Files:** `src/features/training/*`。先读 `src/ui`、`src/db`、`src/domain`。

- `TrainingPage`：本周七天的条带（哪天练什么、哪天打球、是否已完成），今天的训练卡片和"开始今天的训练"按钮；今天没有安排时显示下一次是哪天，并提供"今天也想练"选择任意一天的训练。入口：历史、记一次运动。
- `WorkoutPage`（全屏，核心页面）：
  - 开始时创建 `Workout`，并按 `nextTarget` 为每个动作预填每组的重量和次数。
  - 一次只突出一个动作：动作名、本次目标和理由（如"上次 3 组都做满了，加 2.5kg"）、上次的成绩、每组一行（重量、次数、完成勾选）。数字可以直接改，也可以用加减按钮。
  - 勾选完成后自动开始休息倒计时（按该动作的 `restSec`），可加 30 秒、可跳过；计时结束时震动（`navigator.vibrate`）。
  - 可以加一组、删一组、替换动作（同一主要肌群里选）、看动作要点（`ExercisePage` 的内容用 Sheet 展示）。
  - 顶部显示已用时间和完成进度。离开页面再回来能接着练（状态都在数据库里）。
  - "完成训练"后进入总结：用时、总容量、每个动作是否进步、破纪录的动作。
- `HistoryPage`：按时间倒序的训练列表，点开看每组记录；可删除一次训练。
- `ExercisePage`：动作要点、常见错误、这个动作的重量和估算 1RM 曲线、最好成绩；支持动作检查的动作有"检查我的动作"入口（去 `/me/form?exercise=id`）。
- `ActivityPage`：记一次运动（种类、时长、强度），用 `activityKcal` 估算消耗；下面是最近的运动记录，可删除。
- 写查询函数到 `src/features/training/data.ts`，并为"预填目标"和"训练总结"的计算写测试。

---

### Task D: 饮食

**Files:** `src/features/nutrition/*`。

- `NutritionPage`：顶部是今天的热量环（已吃/目标）和蛋白质、碳水、脂肪三条进度条；可左右切换日期。下面是今天吃的东西的列表，可删可改。
- 目标 = `targets(profile, 最近 7 天平均体重, 今年)`，再按最近两周体重变化用 `adjustKcal` 调整；当天有运动记录时，页面上说明"今天运动消耗约 X 千卡"，但目标不自动加。
- 一个主要按钮"记一餐"，打开 Sheet，三种方式：
  - 搜索食物表（`FOODS`），选份数（0.5 步进）。最近吃过的排在前面。
  - 拍照或选图：压缩到最长边 1024 后调 `estimateMeal`，结果先给人看和修改，确认后保存。未配置 AI 时这个入口显示"在设置里填好 AI 接口后可以拍照记录"并链接到设置页。
  - 手动填名称、热量和三大营养素。
- 列表下方一行"本周平均"：日均热量和蛋白质。
- 数据函数写在 `src/features/nutrition/data.ts`，为目标计算和"最近吃过"排序写测试。

---

### Task E: 身体记录与每周复盘

**Files:** `src/features/body/*`、`src/features/review/*`。

- `BodyPage`：
  - 顶部是当前 7 天平均体重和距离开始的变化；一个主要按钮"记今天的体重"（同一天重复记则覆盖；可同时记腰围）。
  - 体重折线图（原始点加 7 天平均线，可切 30 天、90 天、全部），腰围折线图（有数据才显示）。
  - 身材照片：按日期分组的正面、侧面、背面照片，可拍照或选图（压缩到最长边 1280 存 Blob）；"对比"功能选两个日期并排看。
- `ReviewPage`：
  - 默认显示上周（周一到周日）的复盘；可切换到更早的周。
  - 内容：四个数字（训练完成、总容量、日均蛋白质、体重变化）、`reviewFindings` 的结论列表、一段 AI 建议（已配置 AI 时可点"让 AI 说说下周怎么调"，调用 `chat` 加 `reviewPrompt`，结果存进 `reviews`）。
  - 进入页面时如果该周还没有 `Review` 记录就计算并保存；已有就读取，可"重新计算"。
- 数据函数分别写在各自目录的 `data.ts`，为"同一天覆盖体重"和"复盘的生成与读取"写测试。

---

### Task F: 动作检查

**Files:** `src/features/form/*`、`public/models/*`、`public/mediapipe/*`。

- 把 `@mediapipe/tasks-vision` 的 wasm 文件复制到 `public/mediapipe/`（从 `node_modules/@mediapipe/tasks-vision/wasm`），把 `pose_landmarker_lite.task` 模型放到 `public/models/`（从 `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task` 下载）。运行时只从本站加载，不请求外部地址。
- 纯逻辑（要有测试）：
  - `angles.ts`：`angle(a, b, c): number`（三点夹角，度）、从 33 个关键点取出膝、髋、肘角和躯干前倾角；自动选择面向镜头那一侧（可见度高的一侧）。
  - `reps.ts`：`countReps(series: number[], opts): { start: number; bottom: number; end: number }[]`，按主要关节角的起伏切出每一次动作，带平滑和最小幅度阈值。
  - `rules.ts`：`analyse(exerciseId, frames): { reps: number; findings: Finding[] }`。
    - 深蹲（侧面）：最低点髋是否低于膝（深度）、躯干前倾是否过大、每次深度是否一致。
    - 硬拉（侧面）：起始时髋是否过高或过低、杠离地时背部角度变化（髋先起）、锁定时是否完全伸髋。
    - 肩上推举（侧面）：顶端肘是否伸直、躯干是否后仰过多。
    - 每条结论写清楚看到了什么和怎么改；做得好的也给一条 `good`。
- `FormPage`：选动作（三个；读 `?exercise=`）→ 拍摄说明（手机放在侧面、全身入镜、腰部高度，一张示意图用 SVG 画）→ 选择"现在拍"（`<input type="file" accept="video/*" capture>`）或"选一段视频"→ 逐帧分析（`<video>` 逐步 seek，约每秒 15 帧，显示进度）→ 结果页：次数、结论列表、可回放的视频并叠加骨架线（canvas）。保存一条 `FormCheck`。下面是这个动作的历史检查记录。
- 页面顶部固定一句说明：结果只是参考，单个摄像头看不全，不替代教练。
- 模型加载或分析失败时显示错误原文。

---

### Task G: 首页整合与可安装（在 C–F 完成后）

**Files:** `src/features/today/*`、`vite.config.ts`、`public/` 下的图标和 manifest、`index.html`、`.github/workflows/deploy.yml`、`README.md`。

- `TodayPage`：一屏回答"今天要做什么"。从上到下：
  1. 问候和日期，一句今天的状态（"今天练上肢" / "今天打篮球，不安排力量" / "今天休息"）。
  2. 主要动作按钮（开始或继续今天的训练；休息日则是"记一次运动"）。
  3. 今天的饮食进度（热量和蛋白质两个数），点了去饮食页。
  4. 今天还没记体重时，一行"记今天的体重"，点开直接输入。
  5. 本周进度：训练 x/4、运动 x 次。
  6. 周一且上周复盘未读时，一行"上周复盘出来了"。
- PWA：`vite-plugin-pwa`，`registerType: "autoUpdate"`，manifest（名称"开练"，`display: standalone`，主题色 `#0E1014`，`start_url` 和 `scope` 为 `/kailian/`），图标 192、512 和 maskable（SVG 画一个橙色圆加球场中线，导出 PNG）。预缓存应用本体，模型和 wasm 文件用运行时缓存（CacheFirst）。
- 部署：GitHub Actions 构建并发布到 Pages（Node 24、pnpm）。
- README：是什么、功能、怎么在手机上安装、数据存在哪里、怎么配置 AI、怎么本地开发、免责声明。

## Review Focus

- **数据不丢：** 训练进行中刷新页面或切到别的应用再回来，已记的组还在，能继续。
- **同一天重复操作：** 同一天开始两次训练、记两次体重，行为明确（体重覆盖；训练提示继续未完成的那次）。
- **没有历史数据的第一天：** 所有页面在零数据时都有合理的空状态，不报错、不显示 NaN。
- **未配置 AI：** 所有非 AI 功能可用；AI 入口说明需要配置，不报错。
- **路径：** 部署在 `/kailian/` 下时，模型、wasm、图标、字体都能加载。
