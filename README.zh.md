<h1><img src="icon.svg" width="48" align="center" alt=""> 旅游猫 TravelCat</h1>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/phones-zh-dark.png">
  <img alt="京都三日游的行程、预订和预算，在手机上" src="docs/images/phones-zh.png">
</picture>

**聊着天把旅行行程排好，出门直接带在手机上用。**

只要告诉 Agent 去哪玩、玩几天，它就会帮你做出一个手机上特别顺手的行程页：每天的时间表和路线地图、酒店门票的预订信息和二维码（点一下就能亮码）、打包清单和总预算全都在里面。

免费开源（MIT）· 推荐配 [猫窝 CatBox](https://github.com/guigulaoshi/catbox) 使用（行程页就在聊天旁边、出门手机也能随时看，还能定时帮你盯余票）· 也可以直接在 Claude Code、Codex、Antigravity 或其他 Agent App 里用

## 快速上手

直接对你的 Agent 说：

> 装上 github.com/guigulaoshi/travelcat，帮我们两个人规划 4 月去京都 3 天，做好把行程页打开给我看。

## 临时想改行程，说一声就行

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-zh-dark.png">
  <img alt="说一句周日改去岚山，旁边的行程页跟着更新" src="docs/images/hero-zh.png">
</picture>

路上临时变主意了？直接说「周日上午改去岚山」。Agent 会帮你重新排好这一天、顺手核对景点营业时间，路线地图和预算也跟着一起更新，页面自动刷新。

## 放票时间到了自动帮你盯着

遇到难抢的门票，直接说「吉卜力美术馆 10 号上午 10 点放票，到点帮我看看」。Agent 会记住时间，到点（或者隔一阵）自动去查有没有余票，一有票马上发消息提醒你并附上订票链接，下单付款还是你自己来更放心。定时查票需要配合 [猫窝 CatBox](https://github.com/guigulaoshi/catbox) 使用。

## 数据全留在你自己电脑里

整趟行程就是一个普通的 `trip.json` 文件加上一个静态网页，存在你自己的文件夹里，不用注册也不上传服务器。画地图、算路线用 OpenStreetMap 的公开服务，取天气用 Open-Meteo，只有各景点的坐标会发过去，别的信息都不会离开你的电脑（不过护照号、银行卡号这类敏感信息还是不要往行程里写）。需要 Node.js 22 以上。

[使用说明](SKILL.md) · [示例行程](example/trip.json) · [English](README.md) · [MIT 许可](LICENSE)
