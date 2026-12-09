# 账号与云端同步 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 开练加上账号和后端，数据仍先写手机本地，后台自动和服务器同步，换设备登录后数据都在，朋友各有各的数据。

**Architecture:** 本地优先。页面照旧读写 Dexie；一个 DBCore 中间件在同一个事务里把每次增、改、删记进 `changes` 表；同步器把 `changes` 推给服务器、把服务器上别处的改动拉回来，冲突时以修改时间新的为准。服务器是一个不带第三方依赖的 Node 服务（`node:http` + `node:sqlite`），把每条记录当作不透明的 JSON 存，按账号隔离。

**Tech Stack:** 前端 React 19 + Dexie 4 + vitest（jsdom、fake-indexeddb）。后端 Node（服务器上是 22.12，要带 `--experimental-sqlite --experimental-strip-types`；本地和 CI 是 24）、`node:http`、`node:sqlite`、`node:crypto`。不加任何新依赖。

**Spec:** 本文件就是规格。背景：现有 11 张表在 `src/db/db.ts`，写数据的地方约 35 处，集中在 `src/db/queries.ts` 和各 `src/features/*/data.ts`。

## Global Constraints

- 仓库 `/Users/admin/workplace/kailian`，直接在 `main` 的工作区改。**不 commit、不 push**，由主会话统一提交。
- 环境：每条命令前 `export PATH=$HOME/.nvm/versions/node/v24.22.2/bin:$PATH`。测试 `rtk proxy -- pnpm test`，类型 `rtk proxy -- pnpm typecheck`，构建 `rtk proxy -- pnpm build`，lint `rtk proxy -- pnpm lint`。
- 不加 npm 依赖。不加 fallback、silent catch、吞错的默认值：出错就抛，让界面显示。
- 现在没有用户，**不做旧数据迁移**：本地库改名，旧库直接删。
- TDD：先写会失败的测试，看它失败，再实现。完成前跑完整的测试、类型检查、构建。
- 代码注释和标识符用英文，界面文案用中文，风格跟现有代码一致（注释说明“为什么”，不写废话）。
- 服务器代码只能用可擦除的 TypeScript 语法（不用 enum、参数属性、namespace），相对导入写全 `.ts` 后缀，因为服务器上是用 Node 直接跑 `.ts`。
- `settings` 表（含 AI 密钥、主题）**永不同步**，只留在本机。
- 公开仓库：不写服务器 IP、不写任何真实密码或邀请码。接口地址 `https://xjloveqrj.pw/kailian-api` 可以写。

## Review Focus

- **改动和记账必须原子**：一个写事务中途抛错回滚后，`changes` 里不能留下记录。（Task 2 测试）
- **同步自己的写入不能再被记成本地改动**，否则会无限回推。（Task 2 `untracked` 测试）
- **拉回来的旧版本不能盖掉本地更新的改动**：推送途中或请求期间本地又改了同一条。（Task 3 测试）
- **账号隔离**：A 的令牌读不到、改不了 B 的记录和照片；`table`、`id` 不能被用来穿越路径。（Task 1 测试）
- **两台设备同一天各记一次体重 / 各传同一角度照片**：不能因为唯一索引冲突让同步卡死。（靠确定性 id，Task 2、3 测试）

---

## 协议（Task 1 产出，Task 3 使用）

`server/protocol.ts`，纯类型和常量，前端也从这里 import：

```ts
/** Tables whose rows are synced. `settings` never leaves the device. */
export const SYNCED_TABLES = ["profile", "plans", "workouts", "sets", "activities", "meals", "bodyLogs", "photos", "reviews", "formChecks"] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];

/** One version of one row. `data` is the whole row (for photos: without `blob`); absent when deleted. */
export interface Change { table: SyncedTable; id: string; updatedAt: number; deleted: boolean; data?: Record<string, unknown> }

export interface SyncRequest { cursor: number; changes: Change[] }
/** `changes` are rows changed on the server after `cursor` as it stood before this request's own changes were applied. */
export interface SyncResponse { cursor: number; changes: Change[]; more: boolean }

export interface Session { token: string; username: string }
export interface ApiError { error: string }

export const MAX_CHANGES = 500;
```

接口（都在 `/` 下，nginx 把 `/kailian-api/` 转过来；请求和响应都是 JSON，除了照片）：

| 方法 路径 | 请求 | 成功响应 | 说明 |
|---|---|---|---|
| `POST /register` | `{username, password, invite}` | 200 `Session` | 用户名 3–20 位 `[A-Za-z0-9_一-鿿]`，不分大小写唯一；密码 8–72 位；邀请码一次性 |
| `POST /login` | `{username, password}` | 200 `Session` | 用户名或密码错一律 401 `用户名或密码不对` |
| `POST /logout` | 无 | 204 | 作废当前令牌 |
| `GET /me` | 无 | 200 `{username}` | |
| `POST /sync` | `SyncRequest` | 200 `SyncResponse` | 见下 |
| `PUT /blobs/:id` | 原始字节，`Content-Type: image/*`，≤ 4 MB | 204 | 当前账号的照片文件 |
| `GET /blobs/:id` | 无 | 200 原始字节，带存下的 Content-Type | 没有则 404 |
| `DELETE /account` | `{password}` | 204 | 删掉这个账号的全部记录、照片、令牌 |

- 除 register/login 外都要 `Authorization: Bearer <token>`，没有或无效 → 401 `{error:"请重新登录"}`。
- 错误都是 `{error: 中文一句话}`：400 请求不合法、401、403 邀请码不对或已用、409 用户名已被占用、413 太大、429 试得太频繁、404。
- 所有响应带 `Access-Control-Allow-Origin: *`，`OPTIONS` 预检回 204 并带 `Access-Control-Allow-Methods: GET,POST,PUT,DELETE,OPTIONS`、`Access-Control-Allow-Headers: Authorization,Content-Type`。认证只靠 Bearer，不用 cookie。
- `POST /sync` 的语义（在一个 SQLite 事务里，同步执行）：
  1. `pulled` = 这个账号 `seq > cursor` 的记录，按 `seq` 升序取最多 `MAX_CHANGES + 1` 条；`more = pulled.length > MAX_CHANGES`，只返回前 `MAX_CHANGES` 条。
  2. 逐条应用请求里的 `changes`：`updatedAt` 先夹到不超过服务器当前时间；库里没有这条，或 `updatedAt >=` 库里的 `updated_at` 才写入（写入时取一个新的全局 `seq`）；否则忽略。`deleted` 为真时存墓碑（`data` 置空），表是 `photos` 时顺手删掉对应的照片文件。
  3. 返回的 `cursor`：`more` 为假时是这个账号当前最大的 `seq`（包含刚写入的）；为真时是返回的最后一条的 `seq`。
- 校验：`changes` 不超过 `MAX_CHANGES` 条；`table` 必须在 `SYNCED_TABLES` 里；`id` 是 1–64 位的 `[A-Za-z0-9_-]`；`data` 序列化后 ≤ 100 KB 且 `deleted` 为假时必须有；请求体 ≤ 6 MB。不合法整个请求 400，不部分应用。

---

### Task 1: 后端服务

**Files:**
- Create: `server/protocol.ts`（上面的内容，原样）
- Create: `server/store.ts`、`server/app.ts`、`server/main.ts`
- Create: `server/app.test.ts`（文件第一行 `// @vitest-environment node`）
- Create: `tsconfig.server.json`（仿 `tsconfig.node.json`：`module: nodenext`、`types: ["node"]`、`allowImportingTsExtensions`、`erasableSyntaxOnly`、`noEmit`，`include: ["server"]`），并加进 `tsconfig.json` 的 `references`
- Modify: `package.json` 加脚本 `"server": "node server/main.ts serve"`

**Interfaces:**
- Produces:
  - `openStore(dataDir: string): Store`（`server/store.ts`）。`dataDir` 下放 `kailian.db` 和 `blobs/<userId>/<id>`。建表：`users(id INTEGER PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE, pass TEXT, created_at INTEGER)`、`sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER, created_at INTEGER, last_used_at INTEGER)`、`invites(code TEXT PRIMARY KEY, created_at INTEGER, used_by INTEGER)`、`records(user_id INTEGER, tbl TEXT, id TEXT, data TEXT, updated_at INTEGER, deleted INTEGER, seq INTEGER, PRIMARY KEY(user_id, tbl, id))` 加索引 `(user_id, seq)`、`counter(n INTEGER)` 一行存全局 seq。开 `PRAGMA journal_mode = WAL`。
  - `Store` 的方法：`createInvite(): string`、`register(username, password, invite): Session`、`login(username, password): Session`、`userOf(token): number | null`、`logout(token): void`、`username(userId): string`、`sync(userId, req: SyncRequest, now: number): SyncResponse`、`putBlob(userId, id, type, bytes): void`、`getBlob(userId, id): {type: string; bytes: Buffer} | null`、`deleteAccount(userId, password): void`、`backup(now: number): void`、`close(): void`。业务错误抛 `HttpError`（`status` + 中文 `message`）。
  - `createApp(store: Store, now?: () => number): (req: IncomingMessage, res: ServerResponse) => void`（`server/app.ts`）：路由、读请求体并限大小、CORS、把 `HttpError` 变成 `{error}`；其他异常回 500 `{error:"服务器出错了"}` 并 `console.error`。
  - `server/main.ts`：`serve` 子命令读环境变量 `PORT`（默认 3200）、`DATA_DIR`（必填，缺了就抛），只监听 `127.0.0.1`，启动时和之后每 24 小时调一次 `store.backup`；`invite [n]` 子命令打印 n 个（默认 1）新邀请码后退出。
- 密码：`crypto.scryptSync(password, salt, 64)`，存 `salt:hash` 的十六进制；比较用 `timingSafeEqual`。用户名不存在时也跑一次 scrypt，避免靠耗时猜用户名。
- 令牌：`randomBytes(32).toString("base64url")`，库里只存它的 SHA-256。90 天没用过的令牌视为无效（`userOf` 里判断，并顺手更新 `last_used_at`）。
- 邀请码：`randomBytes(9).toString("base64url")`；注册在一个事务里检查并标记 `used_by`。
- 限流：`/register`、`/login` 按来源 IP（取 `X-Real-IP` 头，没有则用 socket 地址）在内存里计数，10 分钟内超过 10 次回 429。
- 配额：一个账号的 `records` 超过 200 000 条、或照片总量超过 500 MB 时，新增的写入回 413 `存不下了`。
- `backup(now)`：`VACUUM INTO '<dataDir>/backups/kailian-YYYYMMDD.db'`（当天已有就跳过），只保留最近 7 个。

- [ ] **Step 1: 写失败测试** `server/app.test.ts`。每个测试用 `mkdtempSync` 建临时目录、`openStore`、`http.createServer(createApp(store, () => now)).listen(0)`，用全局 `fetch` 打过去，结束时关掉并删目录。至少这些用例（名字可以调整，断言不能少）：
  - 注册要有效邀请码：没码 / 错码 403；用过的码再用 403；成功返回 `token` 和 `username`；同名（大小写不同）409；用户名或密码不合规 400。
  - 登录：对的 200；密码错和用户不存在都是 401 且 `error` 相同；连续 11 次错的登录第 11 次是 429。
  - 没带令牌 / 乱写的令牌访问 `/me`、`/sync`、`/blobs/x` 都是 401；`/logout` 之后旧令牌 401；令牌 91 天没用后 401（用可控的 `now`）。
  - 同步往返：设备一推 2 条，响应 `changes` 为空、`cursor > 0`；设备二用 `cursor: 0` 拉到这 2 条；再用返回的 cursor 拉是空。
  - 最后修改的赢：先推 `updatedAt: 200`，再推同一条 `updatedAt: 100`，拉到的仍是 200 那版；`updatedAt` 相等时后到的写入。
  - 未来时间被夹住：推 `updatedAt: now + 10 天`，拉回来的 `updatedAt === now`。
  - 删除是墓碑：推 `deleted: true`，另一台拉到 `deleted: true` 且没有 `data`。
  - 分页：推 501 条（分两次），`cursor: 0` 拉第一次得 500 条且 `more: true`，接着拉得 1 条且 `more: false`。
  - 同一请求里“先拉后写”：库里有别的设备写的 X（seq 5），本请求推 Y，响应里有 X 没有 Y，且返回的 `cursor` 之后再拉是空。
  - 账号隔离：B 拉不到 A 的记录；B 用和 A 相同的 `table`+`id` 推一条，A 那条不变；B `GET /blobs/<A 的 id>` 是 404。
  - 校验：`table: "settings"`、`table: "users"`、`id: "../x"`、`id` 65 位、`deleted:false` 没 `data`、501 条、`data` 超 100 KB，全部 400 且库里没有任何一条被写入。
  - 照片：`PUT` 后 `GET` 得到同样的字节和 Content-Type；`Content-Type: text/html` 的 PUT 是 400；超过 4 MB 是 413；推一条 `photos` 的墓碑后 `GET` 是 404。
  - 删除账号：密码错 401；对了 204，之后令牌 401、同名可再注册（要新邀请码）、原来的照片文件不在磁盘上了。
  - CORS：`OPTIONS /sync` 204 带三个头；普通响应带 `Access-Control-Allow-Origin: *`。
  - 备份：`store.backup(now)` 后 `backups/` 下有当天文件；连续 9 天各调一次后只剩 7 个。
- [ ] **Step 2: 跑测试确认失败**：`rtk proxy -- pnpm test server` → 因为模块不存在而失败。
- [ ] **Step 3: 实现** `protocol.ts`、`store.ts`、`app.ts`、`main.ts`。
- [ ] **Step 4: 验证**：`rtk proxy -- pnpm test server` 全过；`rtk proxy -- pnpm typecheck` 无错；手动 `DATA_DIR=$(mktemp -d) node server/main.ts invite` 能打印一个码。
- [ ] **Step 5:** 只报告，不 commit。

### Task 2: 本地库改造和改动记账

**Files:**
- Modify: `src/domain/types.ts`、`src/db/db.ts`、`src/db/queries.ts`、`src/db/index.ts`、`src/main.tsx`
- Create: `src/db/track.ts`、`src/db/track.test.ts`、`src/db/id.ts`
- Modify（跟着 id 类型改）：`src/features/training/data.ts`、`WorkoutPage.tsx`、`ActivityPage.tsx`、`src/features/nutrition/data.ts`、`src/features/body/data.ts`、`src/features/review/data.ts`、`src/features/form/FormPage.tsx`，以及类型检查指出的其他文件和所有受影响的测试
- 不要碰 `server/`（另一个任务同时在写）

**Interfaces:**
- Produces:
  - `newId(): string`（`src/db/id.ts`，`crypto.randomUUID()`）。
  - 类型：`Plan`、`Workout`、`SetLog`、`Activity`、`Meal`、`BodyLog`、`Photo`、`Review`、`FormCheck` 的 `id` 一律改成必填的 `id: string`；`SetLog.workoutId: string`。`Profile.id`、`Settings.id` 仍是 `1`。
  - 确定性 id：`BodyLog.id === date`；`Review.id === weekStart`；`Photo.id === \`${date}-${view}\``。其余表新建时用 `newId()`。
  - 库名改成 `"kailian2"`，`db.version(1).stores`：`profile: "id"`、`settings: "id"`、`plans: "id, active"`、`workouts: "id, date"`、`sets: "id, workoutId, exerciseId, [exerciseId+at]"`、`activities: "id, date"`、`meals: "id, date"`、`bodyLogs: "id"`、`photos: "id, date"`、`reviews: "id"`、`formChecks: "id, date, exerciseId"`、`changes: "[table+key], at"`、`meta: "key"`。
  - `db.changes` 的行：`interface LocalChange { table: SyncedTable; key: string; deleted: 0 | 1; at: number }`（`SyncedTable` 从 `server/protocol.ts` 取；那个文件由 Task 1 建，若你开工时还没有，就按本计划“协议”一节的内容原样创建它）。`key` 是行主键转成的字符串（`profile` 的是 `"1"`）。
  - `db.meta` 的行：`{ key: string; value: unknown }`。
  - `untracked<T>(tables: Table[], fn: () => Promise<T>): Promise<T>`（`src/db/track.ts`）：在一个包含这些表和 `db.changes` 的读写事务里跑 `fn`，期间的写入不记账。
  - `onLocalChange(listener: () => void): () => void`：有被记账的写入发生后调用监听器，返回取消函数。
  - `TABLE_NAMES` 仍是那 11 张数据表（导出用），不含 `changes`、`meta`。
- 记账中间件（`db.use({ stack: "dbcore", name: "track", create })`，在 `db.ts` 里定义完表之后装上）：
  - 包一层 `transaction(stores, mode, options)`：读写事务里只要含任何一张 `SYNCED_TABLES` 的表而不含 `changes`，就把 `changes` 加进去。
  - 包一层 `table(name).mutate(req)`，只对 `SYNCED_TABLES` 里的表：`add`/`put` 记 `{deleted: 0}`，键取 `req.keys?.[i] ?? req.values[i].id`；`delete` 按 `req.keys` 记 `{deleted: 1}`；`deleteRange`（`clear()` 走这里）先用同一事务查出范围内的主键，再逐个记 `{deleted: 1}`。记账是对下层 `changes` 表的一次 `put`，用同一个 `req.trans`，`at` 取 `Date.now()`。先记账、再执行原操作，两个都成功才算成功。
  - `untracked` 的实现：在事务回调里把 `Dexie.currentTransaction.idbtrans` 放进一个模块级 `WeakSet`；`mutate` 里 `req.trans` 在集合里就直接放行。
  - Dexie 的 `update`/`modify`/`bulkUpdate` 在这一层都表现为 `put`；`where(...).delete()` 表现为 `delete`。测试里逐一确认，如果实际行为不同，以让测试通过为准调整实现，并在报告里说明。
- 其余改动：
  - `activePlan()`：不再在有多个启用计划时抛错（两台设备各自换过计划后同步会出现），改成返回 `startedAt` 最大的那个。
  - `replaceActivePlan` 返回 `Promise<string>`，新计划 `id: newId()`。
  - `putBodyLog`：直接 `put({ ...log, id: log.date })`。
  - `savePhoto`：直接 `put({ id: \`${day}-${view}\`, date: day, view, blob })`。
  - 复盘：新建时 `id: weekStart`，按 id 取和改。
  - `WorkoutPage` 的路由参数不再 `Number()`；`restKey`、`RestAdjust.setId` 等改成字符串。
  - 导出导入：`EXPORT_VERSION` 改成 2（旧文件会被现有的版本检查拒掉）。`importAll` 保持“先清空再写入”，写入要被记账（这样登录状态下导入会同步上去），`settings` 的处理不变。`wipeAll` 也保持被记账。两者的事务表里不需要手动加 `changes`（中间件会加）。
  - `src/main.tsx` 启动时 `void Dexie.delete("kailian")` 删掉旧库（旧库不存在时这个调用也成功，所以不需要 catch）。

- [ ] **Step 1: 写失败测试** `src/db/track.test.ts`（每个测试前清空所有表，包括 `changes`，清空用 `untracked`）：
  - `add`、`put`、`update`、`where().modify()`、`bulkAdd`、`bulkUpdate` 之后，`changes` 里有对应 `{table, key, deleted: 0}`，同一条记录改两次只有一行且 `at` 是后一次的。
  - `delete(id)`、`where("workoutId").equals(x).delete()`、`clear()` 之后有 `{deleted: 1}`，每条被删的各一行。
  - `profile` 的 `put` 记成 `key: "1"`；`settings` 的任何写入都不产生记录。
  - 原子性：一个事务里先 `add` 再 `throw`，事务回滚后数据表和 `changes` 都是空的。
  - `untracked([db.meals], ...)` 里的增删改不产生记录；紧接着在外面的写入照常记录。
  - 没有显式事务的单条写入（`db.meals.add(...)`）也能记上（验证中间件自动把 `changes` 加进了隐式事务）。
  - `onLocalChange`：被记账的写入触发监听器，`untracked` 里的不触发，取消后不再触发。
  - 另外在现有测试里补：`putBodyLog` 同一天两次只有一行且 `id === date`；`savePhoto` 同一天同角度两次只有一行；`activePlan` 在两个启用计划时返回 `startedAt` 大的。
- [ ] **Step 2: 跑测试确认失败**：`rtk proxy -- pnpm test src/db`。
- [ ] **Step 3: 实现**，然后顺着 `rtk proxy -- pnpm typecheck` 的报错把所有用到数字 id 的地方改完，把现有测试里的数字 id 改成字符串。
- [ ] **Step 4: 验证**：`rtk proxy -- pnpm test`、`rtk proxy -- pnpm typecheck`、`rtk proxy -- pnpm lint`、`rtk proxy -- pnpm build` 全过。
- [ ] **Step 5:** 只报告，不 commit。

### Task 3: 同步器

**Files:**
- Create: `src/sync/api.ts`、`src/sync/session.ts`、`src/sync/engine.ts`、`src/sync/auto.ts`
- Create: `src/sync/engine.test.ts`、`src/sync/auto.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `server/protocol.ts`、`createApp`、`openStore`（只在测试里用）；Task 2 的 `db.changes`、`db.meta`、`untracked`、`onLocalChange`。
- Produces:
  - `src/sync/api.ts`：`export const API = "https://xjloveqrj.pw/kailian-api"`；`class ApiFailure extends Error { status: number }`；`call<T>(path: string, init: { method?: string; token?: string; json?: unknown; body?: Blob }): Promise<T>`，非 2xx 抛 `ApiFailure`（用响应里的 `error` 作 message），网络不通时让 `fetch` 的异常原样抛出。基础地址通过一个可替换的模块变量给测试用：`setApiBase(url: string): void`。
  - `src/sync/session.ts`（都读写 `db.meta`，写入用 `untracked`）：`getSession(): Promise<Session | null>`、`useSession(): Session | null | undefined`（`useLiveQuery`）、`register(username, password, invite): Promise<void>`、`login(username, password): Promise<void>`、`logout(): Promise<void>`、`deleteAccount(password): Promise<void>`。
    - `login`/`register` 成功后：存下会话，把 `cursor` 置 0，再把本地 `SYNCED_TABLES` 里已有的每一行记进 `changes`（`deleted: 0, at: 1`，已有记录的不动）。`at: 1` 的意思是“登录前的匿名数据”：账号里已有同一条时账号里的赢，没有时就上传。
    - `logout`：先 `syncNow()`，再 `POST /logout`，都成功后在一个 `untracked` 事务里清空所有数据表、`changes`、`meta`（`settings` 保留）。任何一步失败就抛，保持登录状态不变。
    - `deleteAccount`：`DELETE /account` 成功后做和 `logout` 一样的本地清空（不先同步）。
  - `src/sync/engine.ts`：`syncOnce(): Promise<{ pushed: number; pulled: number; more: boolean }>`。没登录就抛。步骤：
    1. 取 `changes` 里按 `at` 升序的前 `MAX_CHANGES` 条，记下每条的 `at`。读出对应的行组装 `Change`：`id` 用 `key`，`updatedAt` 用 `at`；行不存在而 `deleted` 是 0 的（已被后续删除又清掉的极端情况）当作不发、并在第 4 步删掉这条记录。
    2. 其中 `photos` 且未删除的：先 `PUT /blobs/<id>` 上传 `blob`，`data` 里去掉 `blob`。
    3. `POST /sync`，带 `meta` 里的 `cursor`。
    4. 响应里未删除的 `photos`：先逐个 `GET /blobs/<id>` 把字节取回来（放在事务外，IndexedDB 事务不能跨网络请求）。然后在一个 `untracked` 读写事务里：
       - 删掉第 1 步发出去的那些 `changes` 记录，但只删 `at` 没变的（请求期间又被改过的留着下次推）。
       - 逐条应用响应里的 `changes`。跳过条件：这条刚被我们推过且推的 `at >= remote.updatedAt`；或 `changes` 里现在还有它的记录且 `at >= remote.updatedAt`。否则应用：`deleted` → 删本地行；不然 `put(data)`（`photos` 把取回的 `Blob` 放回 `blob` 字段），并删掉它在 `changes` 里的记录。
       - 把新的 `cursor` 写进 `meta`。
    5. 返回计数和 `more`。
  - `syncNow(): Promise<void>`：循环 `syncOnce` 直到 `more` 为假且 `changes` 为空；同一时间只跑一个，重入的调用等当前这轮结束后再补跑一轮。结果写进状态。
  - `src/sync/auto.ts`：`type SyncState = { status: "off" | "idle" | "syncing" | "error"; lastSyncAt: number | null; error: string | null; pending: number }`；`useSyncState(): SyncState`（`useSyncExternalStore`；`pending` 是 `changes` 的行数）；`startAutoSync(): () => void`：有会话时立即同步一次，之后在这些时候触发 `syncNow`：`onLocalChange` 之后 2 秒（防抖）、`window` 的 `online` 事件、`document` 变为可见、会话从无到有。同步抛 `ApiFailure` 且 `status === 401` 时清掉本地会话（数据留着），状态变 `off`，`error` 为 `登录已失效，请重新登录`；其他错误状态变 `error` 并带上 message，下次触发时照常重试。返回的函数取消所有监听。
- [ ] **Step 1: 写失败测试**。`engine.test.ts` 用真的后端：文件顶部 `// @vitest-environment jsdom` 保持默认即可，在 `beforeAll` 里用 `node:http` 起 `createApp(openStore(tmpDir))`（vitest 在 Node 里跑，jsdom 环境下也能 import `node:` 模块），`setApiBase("http://127.0.0.1:<port>")`。用例：
  - 注册后本地已有的资料、计划、训练被上传：清空本地（`untracked`）并把 `cursor` 置 0 再 `syncNow`，数据原样回来，`changes` 为空。
  - 本地删一条 → 同步 → 模拟另一台设备（清空本地、cursor 置 0、重新拉）看不到这条。
  - 另一台设备的改动能拉下来：直接用 `fetch` 以同一账号向 `/sync` 推一条 `meals`，本地 `syncNow` 后 `db.meals` 里有它，且 `changes` 为空（没有被当成本地改动回推）。
  - 本地更新的赢：本地改 A（`at` 较新），服务器上有别处写的旧版 A，`syncNow` 后本地仍是本地版，再从零拉也是本地版。
  - 服务器更新的赢：反过来，`syncNow` 后本地变成服务器版。
  - 请求期间的本地改动不丢：包一层 `fetch`，在 `/sync` 请求发出后、响应前改同一条记录；这轮结束后 `changes` 里还留着它，下一轮推上去。
  - 照片往返：`savePhoto` → 同步 → 清空本地从零拉 → `db.photos` 里有这条，`blob` 的字节和类型与原来一致；删照片后另一台看不到，`GET /blobs/<id>` 是 404。
  - 两台设备同一天的体重：服务器上有别处写的 `bodyLogs` `2026-12-01`，本地也记了同一天，`syncNow` 不报错，最后只有一行。
  - 超过 500 条：本地造 1200 条 `meals`，`syncNow` 后从零拉得到 1200 条。
  - 登录到已有数据的账号：账号里有资料甲，本地匿名资料乙，`login` 后本地是甲。
  - `logout`：同步失败时抛错且会话和数据都还在；成功后数据表、`changes`、`meta` 全空，`settings` 还在，旧令牌在服务器上已失效。
  - 没登录调用 `syncOnce` 抛错。
  `auto.test.ts`（用假定时器，`syncNow` 可用 `vi.mock` 替掉）：本地改动 2 秒后触发一次、2 秒内多次改动只触发一次；`online` 和变为可见时触发；401 之后会话被清、状态是 `off` 且带那句提示；其他错误后状态是 `error`，下一次触发会重试；`startAutoSync` 返回的函数调用后不再触发。
- [ ] **Step 2: 跑测试确认失败**：`rtk proxy -- pnpm test src/sync`。
- [ ] **Step 3: 实现**。
- [ ] **Step 4: 验证**：`rtk proxy -- pnpm test`、`typecheck`、`lint`、`build` 全过。
- [ ] **Step 5:** 只报告，不 commit。

### Task 4: 账号界面

**Files:**
- Create: `src/features/account/AccountPage.tsx`、`src/features/account/AccountPage.test.tsx`
- Modify: `src/app/App.tsx`（路由 `/account`，放在 `TabLayout` 之外；`ProfileGate` 在没有资料时也放行 `/account`）、`src/main.tsx`（启动 `startAutoSync()`）、`src/features/settings/MePage.tsx`（“设置”上面加一行 `账号`，`detail` 是用户名或 `未登录`，指向 `/account`）、`src/features/onboarding/WelcomePage.tsx`（第一屏底部加文字链接 `已有账号？登录`，指向 `/account`）、`src/features/settings/SettingsPage.tsx`（登录状态下“清除所有数据”的确认文案加一句 `云端的数据也会一起删除`）、`README.md`

**Interfaces:**
- Consumes: Task 3 的 `useSession`、`register`、`login`、`logout`、`deleteAccount`、`syncNow`、`useSyncState`。
- 界面用现有的 `Page`、`Field`、`TextInput`、`Button`、`Segmented`、`List`、`Row`、`Sheet`、`ErrorNote`（`src/ui`），样式跟 `SettingsPage` 一致，不引入新的视觉元素。
- 未登录：`Segmented` 切换 `登录` / `注册`；字段 `用户名`、`密码`（`type="password"`，登录 `autoComplete="current-password"`，注册 `new-password`）、注册多一个 `邀请码`；提交按钮文案 `登录` / `注册`，请求中禁用并显示 `请稍候`。出错用 `ErrorNote` 显示服务器给的那句话；网络不通显示 `没连上服务器，检查一下网络`。下面一段小字：`登录后，记录会自动同步到服务器，换手机也在。AI 的密钥只留在这台设备上。`
- 登录成功后：有资料就 `navigate("/")`，没有就 `navigate("/welcome")`（等第一次同步完成再判断）。
- 已登录：标题是用户名；一段状态：`同步中…` / `已同步 · {时间}` / `还有 {n} 条没同步` / 出错时的那句话；按钮 `立即同步`、`退出登录`（确认 `Sheet`：`退出后这台设备上的记录会清空，云端的还在。`）、`删除账号`（`Sheet` 里输密码确认：`账号和云端的全部记录会被删除，不能恢复。`）。退出或删除失败时把错误显示在 `Sheet` 里。
- README：在“发布”一节后加一节“账号和同步”，说明数据先存本地、登录后同步到自己的服务器、后端在 `server/`、怎么本地起（`DATA_DIR=... pnpm server`）、怎么发邀请码（`node server/main.ts invite`）、`settings` 不同步。

- [ ] **Step 1: 写失败测试** `AccountPage.test.tsx`（`vi.mock` 掉 `src/sync/session` 和 `src/sync/auto`、`engine` 的导出）：未登录默认是登录表单，切到注册多出邀请码；提交时用填的值调用 `login` / `register`；`login` 抛 `ApiFailure("用户名或密码不对")` 时页面显示这句；抛 `TypeError`（fetch 失败）时显示 `没连上服务器，检查一下网络`；已登录时显示用户名和 `已同步`，点 `立即同步` 调 `syncNow`；`退出登录` 要在确认里再点一次才调 `logout`，`logout` 抛错时错误显示出来且页面仍是已登录；`删除账号` 把输入的密码传给 `deleteAccount`。再在 `MePage` 或 `App` 的现有测试风格里补一条：没有资料时访问 `/account` 不会被重定向到 `/welcome`。
- [ ] **Step 2: 跑测试确认失败**。
- [ ] **Step 3: 实现**。
- [ ] **Step 4: 验证**：`rtk proxy -- pnpm test`、`typecheck`、`lint`、`build` 全过。
- [ ] **Step 5:** 只报告，不 commit。

### Task 5: 部署和实测（主会话执行）

- [ ] 服务器：把 `server/` 同步到 `/opt/kailian-api/`，建 systemd 服务（`DynamicUser=yes`、`StateDirectory=kailian-api`、`Environment=DATA_DIR=/var/lib/kailian-api PORT=3200`、只监听本机），nginx 片段加 `location /kailian-api/ { proxy_pass http://127.0.0.1:3200/; client_max_body_size 8m; proxy_set_header X-Real-IP $remote_addr; }`。改 nginx 前备份，`nginx -t` 过了再 reload。
- [ ] 用线上接口跑一遍：发邀请码、注册、两个浏览器环境各登录一次，互相看到对方的记录和照片。
- [ ] 提交、推送，核对两个线上地址。

---

## Task 6: 审查后的修正

两份审查（代码、安全）发现的问题，按下面的决定修。凡和前面任务的描述冲突的，以这一节为准。每一条先写会失败的测试，再改实现。

### 6.1 比较规则改成严格“更新的才赢”，被拒的推送要有回执

- 服务器 `sync`：库里没有这条，或 `incoming.updatedAt > stored.updated_at`（严格大于）才写入。相等或更旧的不写，并把这条记录**当前的版本**追加到响应的 `changes` 里（不占 `MAX_CHANGES` 的名额，不影响 `more` 和 `cursor`）。
- 客户端应用拉回的记录时的跳过条件改成严格：这条刚推过且推的 `at > remote.updatedAt`，或 `changes` 里还有它且 `at > remote.updatedAt`。其余一律应用并清掉它的 `changes` 记录。
- 测试：服务器“相等时先到的赢，并在响应里拿到已有的那版”；客户端“本机时钟慢，改了一条别处更新过的记录，同步后本地变成服务器那版，`changes` 为空”。原来“相等时后到的写入”的测试相应改掉。

### 6.2 登录时怎么处理这台设备上已有的记录（取代 `at: 1` 的做法）

删掉 `ANONYMOUS_AT` 和把 `changes` 改成 `at: 1` 的逻辑。`login` / `register` 拿到令牌后、保存会话之前：

1. 用新令牌做一次只拉不推的 `/sync`（`cursor: 0, changes: []`）。这一步失败，整个登录失败，什么都不保存。
2. `meta` 里有 `lastUser`（见 6.5）且等于这次的用户名：这是同一个账号重新登录。保留本地数据、`changes`（真实的 `at`）和 `cursor`，只保存会话。
3. 否则，账号里有记录（第 1 步的 `changes` 非空）：在一个 `untracked` 事务里清空所有同步表和 `changes`，`cursor` 置 0，保存会话。之后正常同步把账号的记录拉下来。
4. 否则（账号是空的）：把本地每一行都记进 `changes`，`at` 用 `Date.now()`，`cursor` 置 0，保存会话。
5. 保存会话后清掉 `lastUser`。然后 `await syncNow()`；它失败时 `login` 也抛错，但会话保留（已登录，稍后自动重试）。

`AccountPage`：未登录且本地已有资料时，在表单下面多显示一句 `登录到已有记录的账号后，这台设备上现在的记录会被账号里的替换。`；登录成功后的跳转不用再自己调 `syncNow`（`login` 里已经做了）。

测试：账号有资料甲、本地匿名资料乙和一个匿名计划，`login` 后本地只有甲和账号的计划，服务器上也没有乙；两台设备都“先引导再登录”的顺序下第一台的资料保留；空账号登录后本地记录被上传且时间是真实时间；第 1 步失败时没有会话、本地数据原样。

### 6.3 照片文件带版本

- 同步出去的 `photos` 记录的 `data` 里多一个字段 `blobKey: string`，值是 `` `${id}-${at}` ``（`at` 是这条改动的时间）。本地的 `Photo` 类型不加字段：推的时候加上、去掉 `blob`；拉的时候按 `blobKey` 去 `GET /blobs/<blobKey>`，存本地前去掉 `blobKey`。取不到文件就抛错。
- 推之前 `PUT /blobs/<blobKey>`。
- 服务器：一条 `photos` 记录被写入后，删掉这个账号里 id 以 `` `${记录 id}-` `` 开头、但不是新 `blobKey` 的照片文件；墓碑则删掉全部以它开头的。`photos` 记录未删除时 `data.blobKey` 必须是合法的 blob id，否则 400。
- `backup()` 里顺手清理：删掉创建超过一天、且没有任何存活的 `photos` 记录指向的照片文件（`blobs` 表加一列 `created_at`）。
- 测试：账号里已有某天某角度的照片，另一台设备同一天同角度拍了一张更旧的并同步，服务器上和两边本地最后都是较新的那张的字节；换新照片后旧文件 404；清理会删掉没人指向的旧文件、不删刚上传一小时的。

### 6.4 自动生成的周复盘不抢占

- `src/db/track.ts` 加 `asDraft(table: SyncedTable, key: string): Promise<void>`：把这条 `changes` 记录的 `at` 改成 `1`（没有这条记录就抛错）。意思是“只在服务器上还没有时才要它”。
- `ensureReview` 自动新建复盘后对它调用 `asDraft`。用户主动重新生成、或写入 AI 建议时照常用真实时间。
- 测试：服务器上已有某周的复盘（带 `aiText`），另一台设备 `ensureReview` 后同步，本地和服务器都是已有的那份。

### 6.5 会话失效、退出、删除账号

- 401 的处理收进 `engine.syncNow`：遇到 `ApiFailure` 且 `status === 401`，调用 `forgetSession()` 再把错误抛出去。`auto.ts` 只负责把它变成状态。`forgetSession` 删会话时把用户名存进 `meta` 的 `lastUser`，数据和 `changes` 留着。
- `logout` 遇到 401（令牌已经失效）：同样 `forgetSession()` 后抛 `登录已失效，请重新登录`，不清数据。
- `engine.ts` 加 `exclusive<T>(fn: () => Promise<T>): Promise<T>`：等当前这轮同步结束，`fn` 运行期间不让新的一轮开始。`logout` 和 `deleteAccount` 的“服务器调用 + 本地清空”放在它里面（`logout` 先在外面 `syncNow()`）。
- `syncOnce` 的应用事务开头核对 `meta` 里的会话令牌还是发请求时的那个，不是就抛错（不写入任何东西）。
- 测试：手动 `syncNow` 遇到 401 后会话没了、`lastUser` 是原用户名、数据还在；同一用户重新登录后，失效期间改的和删的都推上去了；换一个用户登录后本地没有前一个人的记录；`logout` 进行中触发的 `syncNow` 不会在清空之后往库里写东西。

### 6.6 孤儿组

应用完拉回的记录后（另开一个被记账的事务）：删掉 `workoutId` 指向的训练不存在的那些组。只检查这一轮涉及到的训练 id（被删的训练、被写入的组所属的训练）。测试：一台设备删了训练，另一台之后改过其中一组，两边同步完后都没有这次训练和它的组，`loadSummary` 不抛错。

### 6.7 服务器加固

- `users.id` 改成 `INTEGER PRIMARY KEY AUTOINCREMENT`。`sync` 和 `putBlob` 开头核对这个用户还存在，不存在抛 401。
- 配额按字节：一个账号 `records.data` 的总字节超过 50 MB 时新写入回 413（在 `sync` 事务里查一次总量再累加）。单条 `data` 上限降到 20 KB。保留 20 万条的条数上限。
- 照片：空文件 400；一个账号超过 5000 个文件时新 id 回 413；类型白名单改成 `image/jpeg|png|webp|heic|heif`；`GET /blobs` 的响应加 `X-Content-Type-Options: nosniff` 和 `Content-Security-Policy: default-src 'none'; sandbox`；所有响应加 `Cache-Control: no-store`。
- 限流：IPv6 地址截到 /64 再当键；另加按用户名（小写）的登录失败计数，10 分钟 20 次；计数表超过 50 000 条时直接回 429；`DELETE /account` 也走按 IP 的限流。
- `/register`、`/login`、`DELETE /account` 的请求体上限 4 KB。
- 密码存成 `scrypt$16384$8$1$<salt>$<hash>`，校验时按存下的参数算。
- `backup()` 里删掉 90 天没用过的会话。
- 这些每条都要有测试（200 000 条那条除外）。

### 6.8 小修

- `engine.ts` 里按 id 取下载好的照片文件，取不到就抛错。
- 前端 `savePhoto` 存的照片 `blob.type` 为空时抛错（`照片格式认不出来`），不让它进库后卡住同步。
