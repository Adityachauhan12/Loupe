# Loupe

**Open-source observability and replay for LLM agents.**

Instrument your agent with three lines of Python, see every trace in a dashboard, then **replay** any trace with a different prompt or model and compare the outputs side-by-side.

🔗 **Live dashboard:** https://loupe-kappa.vercel.app · **API:** https://loupe-server.onrender.com

> The API runs on Render's free tier and sleeps after inactivity — the first request may take ~30s to wake it.

![Loupe demo: a failed CineRater run, the span that caused it, a replay from that span through the real tools, and the diff](docs/demo.gif)

*50 seconds, recorded on the live instance. [MP4 version](docs/demo.mp4).*

---

## Why Loupe

Most LLM observability tools stop at *showing* you what happened. Loupe lets you **re-run it differently.**

A buggy agent fails on a query → open Loupe → see the trace → spot the wrong tool call or weak prompt → hit **Replay** with a tweaked prompt or a different model → a side-by-side diff shows the original (failed) run against the new (working) one, with token and latency deltas.

That replay loop is the whole point. Everything else exists to serve it.

---

## Screenshots

**The whole point, in three screens.** CineRater is asked for a sci-fi classic from 1997.
The catalogue only holds 2022-2025 films, so the parse step returns a year nothing matches,
the search comes back empty, and the agent crashes on the empty list.

**1. The failed run leads the list**, next to every other run with its latency, tokens and cost.

![Traces list](docs/traces-list.png)

**2. The span tree shows which step went wrong** — the LLM returned
`{"genre":"Sci-Fi","year":1997}`, and `search_movies` found nothing. `Branch from here`
appears on that span, because something ran after it.

![Trace detail — the failed run and the span that caused it](docs/trace-detail.png)

**3. Change that one output to `2024` and re-run the agent from there.** `loupe replay`
re-runs it in your own process: spans before the edit stay frozen, and everything after it
executes for real. The real `search_movies` now finds *Dune: Part Two*, `get_movie_details`
runs, and the run that crashed completes. The branch is compared against the original from
the branch point onward:

![Branch diff — SDK-side replay, error to success through the real tools](docs/branch-fixed.png)

```bash
loupe replay --agent examples.cinerater.failing_demo:recommend_unchecked \
  --trace <failed_trace_id> --span <parse_span_id> \
  --output '{"content": "{\"genre\":\"Sci-Fi\",\"year\":2024}"}'
```

The year matters: the catalogue has Sci-Fi films from 2022, 2024 and 2025, but none from
2023, and a real replay with `2023` still crashes. A replay that runs the real tools is the
only kind that can tell you that.

The dashboard's **Branch from here** button is a server-side *preview*. It re-runs LLM
calls, but it cannot run your tools, so tool spans pass through their recorded outputs.
That is useful for seeing what an LLM step would say. It does not prove that a fix works,
so it finishes as **preview**, never "success".

Another SDK-side replay: a parse step branched from `Sci-Fi` → `Comedy` changes the final
recommendation (Dune → Poor Things):

![Branch diff — header, deltas, and the edited span](docs/branch-diff-1.png)
![Branch diff — the change propagating downstream](docs/branch-diff-2.png)
![Branch diff — the final answer differs](docs/branch-diff-3.png)

---

## Architecture

```
                  ┌──────────────────────────────────────────────┐
   Your agent     │  loupe-sdk (Python)                           │
  ┌───────────┐   │  • @loupe.trace decorator                    │
  │ run_agent │──▶│  • loupe.span() context manager              │
  │  (Python) │   │  • auto-instruments OpenAI / Anthropic / Groq │
  └───────────┘   │  • batches spans, async flush + retry         │
                  └───────────────────────┬──────────────────────┘
                                           │  POST /v1/traces  (X-API-Key)
                                           ▼
                  ┌──────────────────────────────────────────────┐
                  │  FastAPI server  (async SQLAlchemy 2.0)       │
                  │  • /v1/traces  ingest + query                 │
                  │  • /v1/spans   read by trace                  │
                  │  • /v1/replays trigger re-run (BackgroundTask)│
                  │  • API-key auth · Sentry · structlog          │
                  └───────────────────────┬──────────────────────┘
                                           │  asyncpg
                                           ▼
                  ┌──────────────────────────────────────────────┐
                  │  PostgreSQL  (JSONB span payloads)            │
                  │  projects · api_keys · traces · spans · replays│
                  └──────────────────────────────────────────────┘
                                           ▲
                                           │  Server Components fetch
                  ┌───────────────────────┴──────────────────────┐
                  │  Next.js dashboard                            │
                  │  • traces list · trace detail (span tree)     │
                  │  • replay UI · side-by-side diff              │
                  └──────────────────────────────────────────────┘
```

**Deployment:** Vercel (dashboard) · Render (server) · Neon (Postgres) — all free-tier.

---

## Quick start (self-hosted)

You need Docker and Python 3.11+.

### 1. Start Postgres + server

```bash
git clone https://github.com/Adityachauhan12/Loupe.git
cd Loupe
docker compose up -d        # Postgres on :5433, server on :8000
```

The server runs `alembic upgrade head` on boot, so the schema is created automatically. Verify:

```bash
curl http://localhost:8000/health
# → {"status": "ok"}
```

### 2. Create a project + API key

```bash
cd server
python -m scripts.create_project my-agent
# prints a project_id and an API key (lp_...) — copy the key, it's shown once
```

### 3. Instrument your agent

```bash
pip install loupe-sdk
```

```python
import loupe
from groq import Groq

# 1. point the SDK at your server
loupe.init(api_key="lp_...", host="http://localhost:8000")

# 2. auto-instrument your LLM client — every call becomes a span
client = Groq(api_key="...")
loupe.instrument_groq(client)            # also: instrument_openai / instrument_anthropic

# 3. wrap your agent entry point
@loupe.trace(name="my_agent")
def run_agent(query: str) -> str:
    # LLM calls are captured automatically.
    # Wrap tool calls / sub-steps in a span for the full tree:
    with loupe.span("search_movies", type="tool") as s:
        results = db.search(query)
        s.output = {"count": len(results)}
    ...
```

That's it — runs now show up in the dashboard as traces with a full span tree (LLM calls, tool calls, tokens, cost, latency).

### 4. Run the dashboard

```bash
cd dashboard
cp .env.local.example .env.local   # set LOUPE_API_URL and LOUPE_API_KEY
npm install
npm run dev                         # http://localhost:3000
```

---

## Try the example agent

`examples/cinerater` is a small movie-recommendation agent fully instrumented with Loupe — LLM parsing, tool calls, and a final LLM write-up, all captured as one trace.

```bash
cd examples/cinerater
cp .env.example .env        # set LOUPE_API_KEY, LOUPE_HOST, GROQ_API_KEY
pip install -r requirements.txt
python -m examples.cinerater.agent "recommend a thriller from 2023"
```

Open the dashboard → the trace appears → open it → click **Replay** to re-run it with a different prompt or model and diff the results.

---

## Replay & branch — what it guarantees

Branching a trace from a span comes in **two modes**, surfaced and labeled in the diff:

- **SDK-side replay** (`loupe replay` / `loupe.replay()`) — runs **in your process**, so your real tool functions re-execute and the edit **propagates** all the way to the final answer. This is the true counterfactual.
- **Server-side branch** (the dashboard "Branch from here" button) — runs on the server, which **can't execute your tool code**. It re-runs LLM calls and shows downstream tools as **dry-run ghosts**, so it's an honest **LLM-only preview**; the edit does not propagate through tools.

**Deterministic by design.** Spans *before* the branch point are frozen (stored outputs); only the edit and everything after it re-run. That isolates the one thing you changed. Replay is faithful for **captured** state (recorded span I/O, LLM `seed`/`temperature`); un-instrumented external state (wall-clock time, RNG, live reads) is best-effort and can vary — see [docs/design-deterministic-replay.md](docs/design-deterministic-replay.md).

**Cost note.** Server-side branch re-runs LLM calls with the **server's** provider keys, so a branch click spends the operator's API budget. Fine for single-user self-host; on a shared deployment set `ALLOW_SERVER_SIDE_LLM_REPLAY=false` to make post-branch LLM spans pass through stored output instead of re-running live.

---

## Tech stack

| Layer | Choice |
|-------|--------|
| SDK | Pure Python · httpx · pydantic |
| Server | FastAPI · SQLAlchemy 2.0 (async) · Alembic |
| Database | PostgreSQL (JSONB span payloads) |
| Dashboard | Next.js (App Router) · Tailwind |
| Auth | API key (`X-API-Key`), hashed at rest |
| Observability | Sentry · structlog (structured JSON logs) |
| Deploy | Vercel · Render · Neon |

A few design notes (the *why* behind these) live in [`notes/`](./notes), and the full project brief is in [CLAUDE.md](./CLAUDE.md).

---

## Repo layout

```
loupe/
├── sdk/          # Python SDK — published to PyPI as loupe-sdk
├── server/       # FastAPI backend (traces, spans, replays)
├── dashboard/    # Next.js frontend (list, detail, replay diff)
├── examples/
│   └── cinerater/  # demo agent instrumented with Loupe
└── docker-compose.yml
```

---

## License

MIT — see [LICENSE](./LICENSE).
</content>
</invoke>
