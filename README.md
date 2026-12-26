<h1><img src="icon.svg" width="48" align="center" alt=""> TravelCat</h1>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/phones-dark.png">
  <img alt="Itinerary, bookings and budget for a Kyoto weekend, on a phone" src="docs/images/phones.png">
</picture>

**Plan a trip by chatting, and take the finished itinerary with you on your phone.**

Just tell your agent where you're going and for how long. It puts together a clean, mobile-friendly trip page with day-by-day route maps, all your booking confirmations and QR codes one tap away, a packing checklist, and a running budget.

MIT licensed · Works best inside [CatBox](https://github.com/guigulaoshi/catbox) (so the itinerary sits right next to your chat, works on your phone, and can run scheduled ticket checks) · Also works standalone in Claude Code, Codex, Antigravity, or any agent app

## Quick start

Tell your agent:

> Install github.com/guigulaoshi/travelcat, then plan 3 days in Kyoto in April for two of us and open the trip page.

## Adjust plans on the fly

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.png">
  <img alt="Asking to swap Sunday for Arashiyama, and the itinerary updating next to the chat" src="docs/images/hero.png">
</picture>

Plans changed? Just say *"swap Sunday morning for Arashiyama."* Your agent updates that day's schedule, checks opening hours, recalculates the route map and budget, and refreshes the page automatically.

## Automatic ticket checks

Trying to catch a hard-to-get ticket? Say *"Ghibli Museum tickets go on sale on the 10th at 10 am—check for me then."* Your agent checks availability right on time (or on a recurring schedule) and notifies you with the booking link as soon as spots open up. You still handle checkout yourself. Scheduled checks require [CatBox](https://github.com/guigulaoshi/catbox).

## Simple, local files

Your entire trip is stored as a single `trip.json` and a static web page in your own folder—no account and no backend server. Map tiles and route lines come from OpenStreetMap's public services and weather from Open-Meteo; only stop coordinates are sent there, nothing else leaves your computer. Still, keep sensitive details like passport or credit card numbers out of your trip notes. Requires Node.js 22+.

[How it works](SKILL.md) · [Example trip](example/trip.json) · [简体中文](README.zh.md) · [MIT License](LICENSE)
