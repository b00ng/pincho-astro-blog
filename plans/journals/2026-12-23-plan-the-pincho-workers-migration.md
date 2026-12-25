---
title: Plan the Pincho Workers migration
date: 2026-12-23
summary: Separate the protected Vercel fallback from the Workers rollout and retirement checks.
---

# Plan the Pincho Workers migration

## Decision
Pincho will use Cloudflare Workers as its only long-term host. The existing live form sends directly to Google. A protected Vercel release provides temporary recovery while traffic moves.

## Planning work
The [implementation plan](../261223-2148-pincho-workers-turnstile/plan.md) covers the six forms, receipt matching, isolated staging, DNS, recovery and retirement. Review highlighted retry ambiguity after a lost reply and the risk of sending staging data to the live Form.

## Next steps
Resolve the proposed safeguards, outage handling and observation window before execution. No site or infrastructure changes were made.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
