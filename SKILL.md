---
name: trip-planner
description: >
  旅行行程规划与展示：把一次家庭/个人旅行整理成一份 trip.json，生成竖版优先、手机与网页通用、深浅色与中英文自适应的静态行程页。
  四个固定页签：行程（日历 + 当天时间滑块 + 互动路线地图 + 时间轴）、预订（按天总表，跨天住宿/租车纵向合并，已订项一键全屏扫码凭证）、
  清单（可勾选行前清单 + 紧急联系）、预算（总花费与分项明细）。用于规划新旅行、改行程、记预订、出行前核对清单。第一步永远是把「行程」页打开给用户看，在哪个 Agent App 里都一样。
  Trip planner: turn a trip into one trip.json and build a mobile-first static itinerary site (itinerary map, bookings, checklist, budget).
---

# 旅行行程（`trip-planner`）

一次旅行 = 一个对话目录。目录里只维护一份 `trip.json`（可选 `routes.json` 和 `passes/` 凭证），跑构建脚本就生成纯静态页面 `.catbox/tabs/itinerary/index.html`。

下文 `<模板目录>` 指本文件所在目录（装在 CatBox 里是 `templates/trip-planner/`，单独装是你克隆的位置；软链进来的也照用软链路径）；`<旅行目录>` 指这次旅行的目录（在 CatBox 里就是当前对话的工作目录）。

## 第一步：打开「行程」页（每次都做）

用本技能干活之前——新建、改行程、记预订、核对清单都算——先把行程页打开给用户看，之后每次重新生成都让用户看到新版本。

1. **CatBox**（只有你的系统提示里写明你在 CatBox 工作台的对话里才算；项目文件夹叫 CatBox、本机开着 CatBox 服务都不算）：对话右栏的「行程」页签就是，切过去即可，生成后自动刷新；还没有真实行程时它是空白页，保持原样。
2. **其他任何 Agent App**（Claude 桌面、豆包、Codex、Antigravity、WorkBuddy 等）：先跑
   ```sh
   node <模板目录>/compat/open-ui.mjs <旅行目录>
   ```
   按你读到这份 SKILL.md 的路径写 `<模板目录>`，别在当前工作区里找 `templates/`。
   它在后台起好服务（已在跑就复用）、立刻返回，并打印「行程」页网址和你这家 App 怎么把它打开，照做。页面是 `<旅行目录>/.catbox/tabs/itinerary/index.html`，还没有就先做下面「工作流程」第 1 步（新建会顺带生成）再跑；它起一个只读的本机静态服务（预览栏不开 `file://`，OpenStreetMap 底图也要求带来源），重新生成后刷新页面就是新版本。各家 App 的差别都在 [compat/README.md](compat/README.md)。
3. 回话里告诉用户页面开在哪。做完这一步再往下。

## 安排行程时段

- 规划或调整行程时，先查拟去景点和活动是否有仅在特定日期或时段开放、体验更好的场次。确认开放时间、预约要求和可订情况后，优先把该体验安排在对应时段，再围绕它安排时间灵活的项目。

## 工作流程

1. **新建**（示例 `<模板目录>/example/trip.json` 是虚构的京都三日游，只当结构参考）：
   - CatBox：不放示例、不生成示例页面，也不用跑新建脚本。照示例的结构直接写用户真实行程的 `trip.json`，写好后走第 5 步生成；在那之前「行程」页保持空白。
   - 其他 Agent App：`node <模板目录>/scripts/new-trip.mjs <旅行目录>` —— 放一份示例 `trip.json`（已有不覆盖）并生成页面，再照着改成用户的行程。
   - `id` 用新的、这趟旅行独有的（清单勾选状态按 `id` 存在浏览器里）。
2. **改数据**：编辑 `<旅行目录>/trip.json`。字段说明见下文，完整类型见 `<模板目录>/app/src/types.ts`。
3. **路线（可选）**：`node <模板目录>/scripts/routes.mjs <旅行目录>` —— 给开车/步行/接驳路段查真实道路折线写进 `routes.json`；不查也行，地图画直线。会把起终点坐标发给 OpenStreetMap 公共路由服务（routing.openstreetmap.de）。
4. **天气（可选）**：`node <模板目录>/scripts/weather.mjs <旅行目录>` —— 取未来 16 天内每一天的天气预报（Open-Meteo，免费、不要钥匙），写进 `weather.json`；生成后每天标题下显示天气、最低~最高温（摄氏度）、降水概率和降水量/降雪，日历格里显示小图标和最高温。会把当天地点的坐标发给 Open-Meteo。取不到的天保留上次的结果；出发前每天重跑一次再生成。
5. **生成**：`node <模板目录>/scripts/build.mjs <旅行目录>` —— 先校验 `trip.json`，有错误会逐条列出 JSON 路径和原因、不生成页面；没错不到 1 秒生成 `.catbox/tabs/itinerary/`。只想校验：`node <模板目录>/scripts/validate.mjs <旅行目录>`。
6. **给用户看新版本**：照「第一步」末尾刷新，并告诉用户文件在哪。

页面刷新后留在用户正在看的页签、日期和位置；第一次打开时，旅行期间停在今天，其余停在第一天。

每次改完 `trip.json` 都要重新跑第 5 步，并把校验给出的「提醒」看一遍（天气重跑第 4 步后再跑第 5 步）。

## 在不同环境里用

- **CatBox**：新建对话时模板选「旅游」（或在 `.catbox/chat.json` 写 `{ "template": "trip-planner" }`），右侧自动出现「行程」页签，对话里的 Agent 自动读到本技能。
- **Claude Code / Codex / Antigravity 等命令行 Agent**：把本目录放进对应的技能目录（如 `~/.claude/skills/trip-planner`、`~/.codex/skills/trip-planner`、`~/.gemini/skills/trip-planner`，或项目里的 `.agents/skills/trip-planner`），在旅行目录里开对话说「帮我规划…旅行」即可。
- 需要 Node.js 22+。`app/dist/` 已预先构建好，正常使用不用 `npm install`；只有改了 `app/src/` 前端才需要在 `app/` 里 `npm install && npm run build`。

## `trip.json` 结构

日期一律 `MM/DD`，时刻一律 `HH:MM`（跨午夜写 `24:30`、`25:10`）。可读文字（标题、标签、备注）用用户的语言写；`lang` 写 `zh` 或 `en`，界面在没有别的语言设置时跟它走。

- **顶部摘要**：`id`、`lang`、`title`、`startDate?`（第一天的 `YYYY-MM-DD`，取天气时定年份；不写就按离今天最近的那一年算）、`durationLabel`（如 `9 天 8 晚`）、`dateRange`、`travelers`、`updatedAt`、`budgetHeadline`。
- **日历**：`calendarDates` 从行程第一天所在周的周日排到最后一天所在周的周六（7 的倍数），不属于行程的日期显示为灰色。
- **地点**：`places` 是「编号 → `{ name, pos: [纬度, 经度], address?, note?, phone? }`」字典，坐标要查准（地图和路线都靠它）；可核实的地点写完整街道地址，包含门牌号、街道和城市，便于在车载导航手输。行程里一律用编号引用。点地图上的地点弹出地点卡（地址、电话、导航、当天在这里的安排与相关预订）；地图支持双指/触控板捏合缩放，普通滚动仍滚页面。
- **每天**：`days[]` 每项含 `date`、`weekday`、`shortTag`（日历上的两三个字）、`theme`（`flight` / `highlight` / `city` / `flex`）、`clock`（如「东京时间」）、`departLabel`、`returnLabel`、`title`、`tip`、`segments`、可选 `options`（备选地点 `{ place, note }`）、`tzShift`（当天中途换时区 `{ fromMinute, offsetHours, label }`）与 `weatherPlace`（看哪个地点的天气，默认取当天最后一个不是 `home` 的地点）。
- **时段**：`segments[]` 按时间顺序首尾相接，每段 `{ start, end, kind, label, note?, place?, leg? }`。`kind`：`act` 活动 / `travel` 路上 / `buffer` 缓冲 / `free` 自由。路上的段写 `leg: { from, to, mode, route? }`，`mode`：`drive` / `walk` / `subway` / `shuttle` / `flight`；`route` 省略时按「起点-终点」去 `routes.json` 找。
- **联系方式**：地点的 `phone`、`address` 和各处备注、清单、提示里的电话、邮箱，页面上自动能点（拨号、写信、开 Google 地图），写成普通文字就行，不用写链接标记。电话写全（带国家码或区号、有分隔），订单号、确认号写明是什么，免得被当成电话。
- **预订**：`bookings[]` 自动排成按天的总表（跨多天的住宿、租车纵向合并）。每项 `{ id, category, date, startDate, endDate, time?, title, subtitle?, status, statusLabel, alert?, price?, confirmation?, cancelDeadline?, url?, notes, places?, passes? }`；`places` 是关联地点编号数组，点地图上该地点时地点卡里列出这项预订并直接显示二维码；`category`：`flight` / `stay` / `car` / `dining` / `ticket`；`status`：`booked` / `todo` / `optional` / `free`；`alert`：`watch` / `urgent`。
- **时间轴凭证**：在对应的活动时段用 `bookingId` 关联 `bookings[].id`，让门票和确认号显示在实际用票的时段。多种凭证分时使用时，让各时段关联同一预订，并用 `passLabels` 按原凭证标签指定各自显示的凭证。同一天已指定时段的预订只在指定时段显示。没有指定时段的旧数据仍按同日、同地点匹配。
- **凭证**：`passes[]` 每项 `{ label, kind, value | src, meta? }`：`kind: "qr"` + `value` 自动生成可扫二维码，`value` 必须是从原始二维码解码出的内容（先解码核对再写），没有真实凭证就不放，不拿确认号伪造；一单多人多码就放多条（如「成人 1 / 成人 2 / 儿童」），浮层里可左右切换；`kind: "qr" | "barcode" | "image"` + `src: "./passes/文件.png"` 显示本地图片；`kind: "pdf"` + `src` 提供原件。点「凭证」弹出强制白底高对比浮层，深色模式下也能直接给闸机扫。
- **清单**：`checklist[]` 分组 `{ id, title, items: [{ id, text, detail?, tag?, defaultDone? }] }`，`id` 全局不重复；勾选状态存在浏览器本地。`emergency[]` 紧急联系 `{ title, number?, tel?, detail, url? }`。
- **预算**：`budget: { headline, currencyNote, links?, categories: [{ label, amount, amountNum, status, statusLabel, detail }] }`，`status`：`paid` / `booked` / `onsite` / `estimate`，`amountNum` 是画比例条用的数字。

## 规划时的做法

- 先问清：目的地、日期、出发地、人数（有没有小孩/老人）、节奏偏好、预算、已经订了什么。缺的信息用合理默认先排一版，在 `tip` 或 `notes` 里写明假设。
- 营业时间、门票、交通时长、价格等会变的信息要查当前的官方来源再写；查不到写「待核实」，不编数字。
- 每段地面交通填 `leg` 和明确的目的地，日程表会自动从当前位置打开 Google 地图；开车去停车场和走去入口是不同路段时，分别指向实际的停车场和入口。普通商场停车可按需要简写在到达备注里；有单独停车预订、需现场付款或有独立导航目的地时，再单列停车安排。
- 每天留缓冲（`buffer`）：换乘、排队、带孩子休息。时段首尾相接，不留空洞也不重叠。
- 还没订的写成 `todo` 并给出截止提醒（`alert: "urgent"` 表示马上要订，`watch` 表示盯价格/余票）。

## 隐私与安全红线

- **绝不**在 `trip.json`、`passes/` 或页面里放护照号、驾照号、信用卡号/CVC、订单 PIN 等高敏信息。生成的页面是纯静态文件，放到哪里谁都能看。
- 只放入场扫码用的电子票、不含 PIN 的确认号、公开地址与客服电话。
- 付款、下单、发邮件等对外操作，必须由用户本人最后确认提交；发邮件或消息先列出收件人、主题和正文全文，等用户确认再发。
