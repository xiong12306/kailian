# 开练

装在安卓手机桌面上的健身助手。告诉你今天练什么、吃多少，把练的、吃的、体重都记下来，每周给一次复盘，还能拍视频检查动作。

在线地址：<https://xiong12306.github.io/kailian/>

## 功能

- **今天**：打开就知道今天练什么、吃了多少、这周练了几次。
- **训练**：按你每周去健身房的天数生成计划（全身、上下肢分化或推拉腿），下肢日会避开打球的日子。训练时每组预填重量和次数，按上次的成绩自动加重或减量；组间休息倒计时，结束时震动。中途离开再回来可以接着练。
- **运动记录**：篮球、羽毛球、跑步等，按时长和强度估算消耗。
- **饮食**：按身高体重和目标算每天的热量与蛋白质；从常见食物表里选、手动填，或者拍照让 AI 估算。
- **身体记录**：体重和腰围曲线（含 7 天平均），身材照片按日期对比。
- **每周复盘**：训练完成、总容量、蛋白质、体重变化，给出下周的调整建议；配置了 AI 时可以让 AI 再说几句。
- **动作检查**：拍一段深蹲、硬拉或推举的侧面视频，在手机上逐帧识别姿势，数次数并指出问题。视频不会上传。
- 深色和浅色两种主题，装到桌面后可以离线打开。

## 在安卓手机上安装

1. 用 Chrome 打开 <https://xiong12306.github.io/kailian/>。
2. 点右上角的菜单（三个点），选"添加到主屏幕"或"安装应用"。
3. 之后从桌面图标打开，它会像普通应用一样全屏运行，没网也能用（拍照估算和 AI 建议除外）。

## 数据存在哪里

- 记录先存在这台手机的浏览器里（IndexedDB），不登录就只在这台手机上，不会上传到任何服务器。
- 在"我的 → 账号"里登录后，记录会自动同步到服务器，换手机登录同一个账号就都在。AI 的密钥和主题不同步。
- 在"我的 → 设置"里可以导出成一个文件备份。
- 没登录时，**清除 Chrome 的网站数据或卸载应用会把记录一起删掉**，清理前请先导出或登录。

## 配置 AI（可选）

只有两处用到 AI：拍照估算一餐的热量，和每周复盘里的调整建议。不配置的话其余功能都照常可用。

在"我的 → 设置 → AI 接口"里填写任意兼容 OpenAI 接口的服务：

- **接口地址**：例如 `https://api.example.com/v1`（应用会请求 `接口地址/chat/completions`）
- **密钥**：服务商给你的 API Key
- **模型名**：拍照估算需要支持图片输入的模型

填好后点"测试连接"确认能用。密钥只保存在本机。

## 本地开发

需要 Node 24 和 pnpm（版本见 `package.json` 的 `packageManager`）。

```bash
pnpm install
pnpm dev         # 开发服务器，地址是 http://localhost:5173/kailian/
pnpm test        # 单元测试
pnpm typecheck   # 类型检查
pnpm build       # 构建到 dist/
pnpm preview     # 预览构建结果（含 Service Worker）
```

推送到 `main` 分支后，GitHub Actions 会跑测试、构建并发布到 GitHub Pages（仓库设置里 Pages 的来源要选 GitHub Actions）。同一份构建还会同步到一台国内服务器，需要仓库密钥 `ALIYUN_SSH_KEY`、`ALIYUN_KNOWN_HOSTS`、`ALIYUN_HOST`；没有这台服务器时删掉流程里的 `mirror` 任务即可。

应用图标的源文件是 `public/pwa-icon.svg` 和 `public/pwa-maskable.svg`，改了之后需要重新导出同名的 PNG。

## 账号和同步

- 记录总是先存在手机本地，没网也能照常记。在"我的 → 账号"登录后，改动会在后台自动同步到自己的服务器（`https://xjloveqrj.pw/kailian-api`），换手机登录同一个账号数据还在；每个账号只看得到自己的数据。
- 设置（主题和 AI 密钥）不同步，只留在这台设备上。
- 后端在 `server/`，只用 Node 自带的模块（`node:http`、`node:sqlite`），没有第三方依赖。本地起一个：

  ```bash
  DATA_DIR=/path/to/data pnpm server   # 监听 127.0.0.1:3200，端口可用 PORT 改
  ```

- 注册要邀请码，在服务器上生成（数字是个数，默认 1）：

  ```bash
  DATA_DIR=/path/to/data node server/main.ts invite 3
  ```

## 技术栈

Vite、React 19、TypeScript、Tailwind CSS 4、React Router（HashRouter）、Dexie（IndexedDB）、MediaPipe Pose Landmarker、vite-plugin-pwa，测试用 Vitest。

## 免责声明

开练给出的训练计划、热量目标和复盘建议都是按通用规则算出来的，不是医疗或营养建议。有伤病或慢性病时请先咨询医生。动作检查只靠一个摄像头，看不全身体的每个角度，结果仅供参考，不能代替教练当面指导。

## 许可证

[MIT](LICENSE)

动作图不在本仓库里，也不属于上面的许可，应用运行时从自己的服务器加载（`scripts/sync-demos.sh` 负责放上去）：起始和顶点两张图来自 [RepDB](https://repdb.co)（Exercise data by [RepDB (repdb.co)](https://repdb.co)），连贯动图 © [Gym visual](https://gymvisual.com/)，取自 [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)。
