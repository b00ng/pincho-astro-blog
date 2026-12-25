---
title: Rolled back Pincho www after Worker verification failures
date: 2026-12-25
summary: "Vercel restored, apex redirect verified and Workers compatibility fix prepared."
---

# Rolled back Pincho www after Worker verification failures

The staging rollback rehearsal passed. I switched www before correlating the reported staging result to a received event on that Worker. Static pages and anonymous status passed, but six attempts stopped before any receipt claim. Restored the frozen Vercel release via the saved CNAME and checked the independent Cloudflare 307 redirect. Handle HTTP 204 without parsing a body when detaching a domain.

The Worker compatibility date predates support for the redirect mode used by Siteverify. Switched to manual handling with a non-2xx rejection. Require a timestamped staging success matched to one isolated row and retry evidence before switching again. The 72-hour observation window remains pending.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
