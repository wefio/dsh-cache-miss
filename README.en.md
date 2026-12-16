# dsh-cache-miss

![npm](https://img.shields.io/npm/dm/dsh-cache-miss)
[![dsh.so risk](https://www.dsh.so/badge/dsh-cache-miss.svg)](https://www.dsh.so/artifact/dsh-cache-miss/)
[![dshbase 实测可装](https://dshbase.com/badges/dsh-cache-miss.svg)](https://dshbase.com/zh/plugins/dsh-cache-miss/)

[中文](README.md)

A DSH web plugin, accounting on both ends plus a programmable ledger:

- **The ticket (automatic)** — when the prompt cache breaks and a request has to recompute the whole context, it hands you a yellow ticket under that Turn's first assistant reply: how much was re-billed, what it cost, and what broke the prefix.
- **The calculator (on demand)** — a "Context Cost Calculator" settings page that bills any session's full log (whole-session caliber: cached and uncached input, output, and every compaction-summary call) and runs price what-ifs; the agent can compute the same numbers itself via the `session_economics` tool.
- **The interfaces (programmable)** — the `cache-miss.economics` service, the math core and the agent tool together form a set of **simulate / review / settle** interfaces: simulate (price a hypothetical compaction policy before running it), review (attribute a finished session request by request), settle (produce exact bills at catalog or custom prices). More than after-the-fact accounting: an agent can design and validate cache and compaction strategies against these — e.g. simulating a `/compact` decision before making it.

No configuration, no change of habits. The ticket speaks only when the hit was broken, and stays quiet the rest of the time.

![cache-miss notice](cache-miss.png)

The calculator page (a real session imported, whole-session caliber — overview and trace):

![overview](docs/shots/overview.png)
![trace](docs/shots/trace.png)

## Install

```sh
dsh plugin --profile web add dsh-cache-miss
```

Restart `dsh web` (or hard-refresh the running GUI) to load the client bundle. Like any plugin, installing or removing it moves the prefix, so avoid doing it inside a long-running session.

**Versioning**: `0.m.n`. The second number `m` follows the DSH minor release the plugin targets — DSH `0.1.x` pairs with plugin `0.1.n`, DSH `0.2.x` with plugin `0.2.n`, and so on. The third number `n` is the plugin's own update number, starting at `0`. When DSH moves to a new `0.m`, the plugin's second number moves to the same `m`.

Requires core `0.2.2-rc.5` or newer. Older cores still get the yellow line; it simply names the tools every time, instead of letting that notice save the words.

## The yellow line

An agent Turn runs `assistant -> tool -> assistant -> tool ...`. The Turn's **first** model call is the moment the provider's prompt cache may have expired and needs a full re-prefill (cache rebuild); later calls in the same Turn usually hit the cache it just rebuilt. DSH's own token stats sit under the composer and the produced-files row sits at the Turn tail — neither can tell you what happened at the place the miss actually occurred.

```
Cache miss after 3m idle · 182k tokens re-billed (turn ~$0.027) · 0.8k cached · ttft 2.1s ↑ · (tools changed) · session used (~$2.90)
```

- `idle` — gap from the previous Turn's end to this one's start.
- `re-billed` — the uncached input tokens this request had to recompute.
- `cached` — the cached-read portion of the same prefill, so the rebilled-vs-cached split stays unambiguous.
- `(turn ~$…)` / `(step ~$…)` — roughly what the rebuilt part cost: a miss on the Turn's first request rebuilt the whole context (`turn`), a mid-Turn miss only the prefix it changed (`step`); when both happened the line gives their sum.
- `ttft` — first-token latency, with an arrow hinting that a rebuild usually ran slower.
- `(system prompt changed)` / `(tools changed)` / `(config changed)` — the core's **prefix change classification**, in words. The system prompt, the tool catalog and the request config are all part of the prefix; change any one and everything after it is re-billed. The classification comes from the core; `config changed` is the plugin's own addition, compared over the same canonical config.
- `(tools changed: +preset_ops)` — which tool moved. Names appear **only where nothing else shows them**: the core logs its own tool-registry message when a catalog's membership changes, and the chat renders that as a "Tool added: …" row, so the line does not repeat it; a schema rewritten under an unchanged name (`~edit`) has no such row and is always named. More than two names collapse to counts (`+8 -1`); the console carries the full list.
- `session used (~$…)` — the session's running total; `used` marks it as cumulative rather than this request.

The same line goes to the browser console with a local timestamp, once per Step. `~` marks an estimate; amounts are in USD as the catalog publishes them, with no exchange-rate conversion.

## Scope of the yellow ticket

These four points describe the in-conversation yellow ticket only; they are not the billing caliber of the calculator's real bill:

- **It only appears in the conversation**: the ticket itself sits under the assistant reply and adds no buttons to the chat.
- **It prices prompt input only**: the ticket amount and its `session used` cover uncached input plus cache reads, **excluding output tokens**. The calculator's real settlement is a separate, fuller caliber; see "What the numbers mean".
- **It uses only the counters in `usage`**: tokens, cache hits, latency. Never your message text, and nothing is uploaded.
- **It uses public interfaces**: conversation-node and slot, browser-side only, leaving nothing behind when removed.

## Cache and money

**A cached input token and an uncached one differ by 30–50×** (models.dev 2026-10 prices, USD per 1M tokens):

| Model | Uncached input (`input`) | Cache hit (`cache_read`) | Ratio |
| --- | --- | --- | --- |
| `deepseek-v4-flash` | 0.15 | 0.003 | **50×** |
| `deepseek-v4-pro` | 0.66 | 0.022 | **30×** |

Re-billing 448k tokens costs ~$0.067 on flash; the same prompt read from cache costs ~$0.0013. **Prompt cost is decided by the hit rate**, and the hit rate is decided by the prefix: DeepSeek's prefix cache requires a byte-for-byte match from the very first token, so a change to the system prompt, the tool catalog or the request config re-bills everything after the change.

Measured over 145 session logs, 15,580 requests and 568 misses, the re-billed amount splits roughly like this: prefix changes (tool catalog or config) 41%, idle expiry at a Turn head 17%, compaction rewriting history 10%, the system prompt 8%, and 22% with no cause visible in the log at all (tools, config, system prompt and compaction all unchanged, median gap 9 seconds) — that part is server-side, where the client has no evidence.

So there are only four places to save money:

1. **Do not install or remove plugins mid-session**: the tool catalog and system prompt are prefix, so the next request re-bills everything.
2. **After switching provider, model or reasoningEffort, do not expect a hit**: that is a different cache namespace.
3. **A session you are already working in is cheaper to continue than to restart** — and not mainly because of the cache (though it is still there): **a new session means restating the task, the constraints, the conclusions you reached by trial, and the corrections you made**, and then the model has to find its feet again — explaining why, resolving fresh ambiguities. All of that costs tokens, and time. The cache is only the part of the bill that comes for free.
4. **Change prefix-bearing content rarely** (project instructions, system-prompt-like material).

## `/compact`: when it is worth it

**This arithmetic now lives in the calculator**: the "Window cycle" parameters on the Calculator tab (post-compaction start length B, per-step growth s, reusable prefix p, per-compaction cost K, compaction count q) are exactly this section's A/B/S/U, and the "Multi-cycle accumulation" and "Window length vs average cost" panels compute the same formulas live — drag a slider instead of solving by hand. A real bill (the calculator's imported session and `session_economics`) now charges every logged `compaction/summary` usage as its own billed call, including input, output and cost. The window-cycle simulation still folds each boundary into the supplied parameter K and does not predict future summary calls. The derivation and assumptions below remain as the math behind the calculator's numbers.

`/compact` is not free. It carries two charges — **the summarization call itself** (read the history, write a summary) and **the rebuild of the first request after it** — and only then does each Step start saving the cache price of the context that was dropped.

Let `A` = context tokens before compaction, `B` = context tokens after, `S` = summary output tokens, `U` = uncached tokens on the first request after compaction, `M_c` = uncached tokens of the summarization call itself. Break-even in model calls **after** the compaction:

```
N = ⌊ (A + 49·M_c + 49·U + 200·S) / (A − B) ⌋ + 1
```

`49` and `200` are price ratios, not magic constants: `49 = uncached/hit − 1`, `200 = output/hit`. Flash is 0.15/0.003/0.6 → 50/200; for pro's 0.66/0.022/1.98 substitute 30/90.

Three things decide whether it pays off:

**1. Will you be around long enough — computable once `g` is given.** The context returns to its old size in `(A − B) / g` Steps, where `g` is how many tokens it grows per Step. Payback requires running at least `N` more Steps after compaction; when the session ends soon or the context barely grows, that condition does not hold.

**2. How hard it compresses affects the payback length.** Rewriting the formula in terms of `r = B/A` gives `N ≈ (1 + 49r + 200·S/A) / (1 − r)`. With other parameters fixed, the smaller r is, the fewer Steps are needed — for example `r = 0.1` is a dozen Steps and `r = 0.4` is forty-odd. This is a conditional formula, not a policy conclusion for every session.

**3. Whether the summarization call itself hits the cache — this one cannot be computed, only accepted.** It is not "re-read what you just read": the request is built from the shadowed history plus a summarisation instruction, so its prefix is not the conversation's, and the request body is not persisted. Even if this conversation has been hitting all along, the summary call may still re-bill everything — and vice versa. A hit costs about $0.002; a full re-bill $0.02–0.09, an order of magnitude apart. **This term's uncertainty is larger than the other two combined.**

These formulas state the break-even condition for given `A, B, S, U, M_c, g`. Whether compaction pays belongs to your real parameters, remaining work and the summarization call's actual usage. The plugin provides the ledger and formulas rather than deciding for the reader.

## What the numbers mean

Two calibers are kept separate:

- **The yellow ticket (and its `session used`)**: prompt input only — uncached input plus cache reads, excluding output tokens.
- **The calculator's real bill / `session_economics`**: the full bill from every metered call's `usage` — input (hit + miss) plus output. Besides conversation requests it charges every logged compaction-summary call as its own billed call. If any billed call's model has no usable price, money aggregates read not applicable rather than guessing.

Unit prices come from [models.dev](https://models.dev/api.json) in USD, `~` marks an estimate, and the official bill is authoritative.

The bundled snapshot is only an offline fallback; the live catalog is fetched on demand and trusted for **24 hours**: a page load after that refreshes it, switching models refreshes it, and a model the catalog cannot price refreshes it too — so neither a reprice nor a new model waits for a plugin release. If a fetch fails the current catalog stays in charge, and an unmatched model shows no amount rather than a made-up price. Peak/off-peak pricing is a single-vendor policy and is deliberately not hard-coded.

The `/compact` summarization call is not an assistant Step: the yellow ticket and its `session used` exclude it. The calculator's real bill and `session_economics` read the logged `compaction/summary` usage and charge it as a separate compaction-summary call in tokens and total cost. It does not enter conversation model segments, the 50%-threshold rebuild points or cache cycles. A historical summary call without `usage` cannot be priced and is reported as unmetered.

## The settings page: Context Cost Calculator

The plugin also contributes a **Context Cost Calculator** to the settings navigation: real observations, theoretical derivations and parameterized simulations are always tagged separately. It is both an accounting tool and an experiment bench for policy design — the simulate interface takes any parameters (prices, growth shape, compaction cycle, hit-spend target) and returns the full bill under that hypothesis; the review interface takes a real session apart request by request; the settle interface produces exact numbers at catalog or hand-edited prices. No unconditional strategy advice, no task-end prediction — the tradeoff stays yours, the interfaces only make every bill computable, fast and reproducible. Pick a session and press Import to bill it at the **whole-session** caliber (one host-computed projection read — no paging, no event replay; a "loaded window" toggle shows just the page's event window). Four tabs:

- **Overview** — cumulative cost, cumulative tokens (input+output), input/output/miss tokens, token-caliber hit rate, conversation request count, official step count (`step/start`), mean per-round cost, mean context length, conversation models/billing segments, cache-cycle count. The real bill's cost, token totals and hit rate include compaction-summary calls; summaries have their own row in the segments table and are excluded from the conversation request count, rebuild points and cache cycles. Mean context length uses conversation requests only. Every number's hover note states its caliber and composition — e.g. official steps = metered conversation requests + steps that produced no metered message, with no-usage messages listed separately. Calls whose provider reported no cache fields are billed as full-price misses and called out separately.
- **Trace** — one conversation request per bar, six switchable series (per-request input, per-request hit/miss, cumulative input, cumulative miss, per-request cost, cumulative cost), hover details per request; rebuild (orange), model-switch (grey) and cycle-bound (green) markers stay separate families; drag-select zoom, double-click reset. Bar bodies render as color-layered paths (one path per fill), so switching series and hovering stay smooth at ten-thousand-request scale. Without an imported session it shows the parameterized simulation, tagged 模拟 (simulated). The axis plots conversation requests only; billed compaction-summary calls are in the grand total but not on the axis, as the panel notes.
- **Calculator** — parameters beside results: prices (multi-model catalog plus temporary edits), window cap, final length, request count, growth shape, cycle parameters (B/s/p/K), hit-spend-share target θ; the right side live-updates the window cost curve with its minimum (tagged simulated), multi-cycle accumulation, and shape/critical values (analytic, monotone assumption stated). A model with no catalog price shows 不适用（无价格）(not applicable — no price) for money-shaped results while token statistics stay.
- **Metrics** — every metric's name, symbol, definition, formula, unit, caliber and applicability, grouped by real statistics / theoretical values / simulated values; values follow the current data source, and hovering a metric name shows the same note.

Billing identity and math definitions live in [docs/mathematical-model.md](docs/mathematical-model.md), each formula with its acceptance cases (`tests/context-economics.spec.ts`). The real-log "cache rebuild" marker uses miss ≥ 50% of that conversation request's input as a heuristic event classification, not as an exact mathematical cycle boundary; the explicit B/s/p periods in the window-cycle model are a separate parameterized model.

## For other plugins: the `cache-miss.economics` service

The plugin provides a Cordis service on the client context that any client plugin on the same page can read:

```ts
const economics = ctx.get('cache-miss.economics')
if (economics === undefined) return
```

All methods return plain owned JSON, safe to hold or serialize:

| Method | What it does |
| --- | --- |
| `sessions()` | Sessions the client can list right now (id + title) |
| `import(sessionId)` | Read a session in and remember it as the current summary |
| `current()` | The current summary, or null before any import |
| `subscribe(listener)` | Notified on summary changes; returns the unsubscribe function |
| `inject(text, sessionId?)` | Send a prompt into a session as the next user message |
| `price(model)` | models.dev unit prices, spelling-tolerant, live cache first |
| `ensurePrice(model)` | Trigger the shared, rate-limited price refresh |

The `cache-miss.economics` summary keeps `requests` (conversation requests), `compactions` (billed compaction-summary calls) and `unmeteredCompactions` separate; adding the first two gives the real bill, while `segments` and `rebuilds` describe conversation requests only. `rebuilds` is the 50%-miss heuristic for notable events, not an exact period boundary.

**Let the LLM fetch it**: the host half registers a `session_economics` tool — the model calls it when asked about context cost, cache efficiency or a compaction decision. Data comes from the **whole-session timeline projection** (the host folds the entire log incrementally with a checkpoint cache — the same projection value the calculator page reads over the wire, so the numbers agree digit for digit), and the output carries its caliber note: official steps (`step/start`) = metered conversation requests + steps that produced no metered message; no-usage assistant messages are listed and excluded from tokens. Billed tokens and cost include both conversation requests and compaction-summary calls.

The tool is **added on demand**: it lives in an Agent tool registry (the same mechanism DSH uses for its Office tools), not in any Agent's tool set, so a session that never asks carries no definition for it and spends **0 tokens** on it. Type the slash command `/economics` or send this line once (the calculator page has a copy button); the plugin adds the tool for that one session and it is callable **from the next step on**, for the rest of that session. The activated definition then counts toward context: DeepSeek's addition-only route cannot unload a tool mid-session. Resumed and forked sessions restore the declaration from the request header. The command is discovered and executed on DSH's command plane, never in a model request, so it costs no tokens either.

> Use the session_economics tool to read this session's real cache economics and restate the returned statistics; no further analysis needed.

Name it in ordinary conversation ("look up the cost with session_economics") and the effect is the same. `/economics` submits the activation line quoted above.

## Known limitations

- TTFT is the wall-clock gap between `step/start` and the first non-empty token delta; it is absent when either boundary fell outside the loaded window.
- The node runs for every assistant Step but renders nothing on a hit, so a hit Turn contributes no visible row.
- A provider that has never reported cache fields gets one grey notice, `Provider reports no cache fields`, and no heuristic guess; once it has shown a cache field, later requests without one are treated as full misses.
- The yellow ticket accounts for prompt input spend only and never output tokens; the calculator's real bill and `session_economics` include input, output and compaction-summary calls. Both read the counters in `usage` rather than your message content.
- The calculator's money results need a catalog price; a model both catalogs miss shows 不适用（无价格） (not applicable — no price) for money-shaped values while token statistics stay.
- A compaction-summary call enters the real bill only when its logged `usage` is usable; calls without it add neither tokens nor cost and the UI/tool reports how many were unmetered. A summary is a separate summarizer prompt, so it stays outside conversation model segments, 50%-threshold rebuild points, cache cycles and the trace chart.

## Finally

No dashboard, no ads. It only hands you a ticket when the cache hit was broken. If it saved you some muddled money, a Star ⭐️ is welcome — or not; it keeps working quietly either way.

```sh
dsh plugin --profile web add dsh-cache-miss
```
