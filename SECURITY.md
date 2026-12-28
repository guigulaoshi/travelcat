# Security

Please report security problems privately: open the **Security** tab of this repository and choose **Report a vulnerability**. Don't open a public issue for them. Only the latest version gets fixes.

TravelCat builds a static itinerary page from a `trip.json` and serves it on `127.0.0.1` while you plan. It looks up driving routes on OpenStreetMap's public routing demo, loads map tiles from OpenStreetMap, and fetches weather from Open-Meteo; only stop coordinates are sent, nothing else leaves your computer. Booking passes and confirmation numbers stay in your own trip folder.

When you run TravelCat inside CatBox, CatBox's own [security notes](https://github.com/guigulaoshi/catbox/blob/main/SECURITY.md) apply too: installing a template means trusting its code, and agents act without asking unless you switch that on.

---

# 安全

安全问题请私下报告：在本仓库的 **Security** 页点 **Report a vulnerability**，不要公开发 Issue。只有最新版会收到修复。

旅游猫从 `trip.json` 生成静态行程页，规划时在 `127.0.0.1` 上开着看。路线查 OpenStreetMap 的公共路线演示服务，地图瓦片来自 OpenStreetMap，天气问 Open-Meteo，只发各地点的坐标，别的都不出你的电脑；预订凭证和确认号只在你自己的行程文件夹里。

在猫窝里用旅游猫时，同样适用猫窝的[安全说明](https://github.com/guigulaoshi/catbox/blob/main/SECURITY.md)：装模板就是信任它的代码；Agent 默认直接动手，可以改成每步先问。
