# Scout

An AI answer engine that shows its work. Scout searches the web, answers with
inline citations, and then checks every sentence against the source it cites,
so you can see which parts of an answer the web actually backs.

**Live:** https://scout-prafulla.vercel.app (free tier, no sign-in, 20 questions per day per IP)

![Scout home, dark](docs/media/home-dark.png)

| Answer with source orbit                                                  | Sentence badges and summary                                                                | Compare two models                                                             |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| ![Answer with the cited sources as an orbit](docs/media/answer-orbit.png) | ![Answer text with a source-check badge after each sentence](docs/media/answer-badges.png) | ![Two models answering the same question side by side](docs/media/compare.png) |

Light mode and a 400 px phone width: [home-light.png](docs/media/home-light.png), [home-mobile-400.png](docs/media/home-mobile-400.png).

## What it does

- **Answers with citations.** A tool-calling research agent searches with
  Tavily and writes an answer with `[1](#S3)` citations after each sentence.
- **Source orbit.** The cited sources sit on rings around the answer. A node
  fills with amber once the source check confirms it backs the sentences that
  cite it, and turns red if it does not.
- **Source check.** After the answer streams, each sentence gets a badge:
  backed, partly backed, not backed, or no source cited. A one-line summary
  says how many sentences are backed.
- **Compare.** One search, two models. Both read the same results, so the
  difference you see comes from the model. Each side shows time to first token,
  total time and its own source check.
- **Free to run.** Gemini by default; Groq and OpenRouter `:free` models switch
  on when their keys are present. Tavily free tier for search. No database is
  needed: guests chat without history.

## Built on Morphic: what I added

Scout starts from [miurla/morphic](https://github.com/miurla/morphic)
(Apache-2.0), imported unchanged in the first commit at
`426cb52924484778bb4c6d0c7e552c9182353367`. Morphic supplies the chat UI, the
research agent, search providers, citation rendering and the Next.js app.

Added or changed in this repo:

| Area            | Change                                                                                                                                                                           | Where                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Source check    | Sentence splitter that pairs each sentence with the citations after it; one batched LLM-judge call per answer; inline badges and summary                                         | `lib/source-check/`, `app/api/source-check/`, `components/source-check.tsx`                      |
| Source orbit    | SVG constellation of cited sources, coloured by verdict; slow rotation that stops for reduced motion and on hover or focus                                                       | `components/source-orbit.tsx`, `app/globals.css`                                                 |
| Compare         | Single-pass answer (one search, one model call) streamed for two models as NDJSON; side-by-side page                                                                             | `lib/answer/single-pass.ts`, `app/api/compare/`, `app/compare/`, `components/compare-client.tsx` |
| Free models     | Groq and OpenRouter as OpenAI-compatible providers; OpenRouter list filtered to `:free` models with tool support; Gemini list filtered to the Flash family; Gemini Flash default | `lib/utils/registry.ts`, `lib/models/fetch-models.ts`, `lib/config/default-model.ts`             |
| Guest cap       | 20 questions per IP per day, always on; Upstash Redis when configured, in-memory otherwise                                                                                       | `lib/rate-limit/guest-limit.ts`                                                                  |
| Citation repair | Models drift into `[cite: S2]`, `[S1 S2]`, `[---](#S3)` or `[1](#S1, #S4)`; these are rewritten to real citations before rendering and checking                                  | `lib/utils/citation.ts`                                                                          |
| Tracing         | Langfuse on only when its keys exist, otherwise a silent no-op; accepts `LANGFUSE_HOST`                                                                                          | `instrumentation.ts`, `lib/utils/telemetry.ts`                                                   |
| Brand and UI    | "Mission control" theme: slate with one amber signal colour, Archivo in expanded and normal widths, new mark, landing hero, real light mode                                      | `app/globals.css`, `app/layout.tsx`, `components/scout-hero.tsx`, `components/header.tsx`        |
| Eval            | 30 questions, live search, support rate and TTFT, judge calibration on planted claims                                                                                            | `evals/run-source-check.ts`, `evals/datasets/`                                                   |
| CI              | Kept Morphic's lint, typecheck, format, test and build job; replaced the eval workflow; removed upstream Docker publishing and release jobs                                      | `.github/workflows/`                                                                             |

## Why an LLM judge, not embedding similarity

Embedding similarity measures whether two texts are about the same thing.
Source check needs to know whether the source _says_ the sentence. A sentence
claiming "completed in 1999" scores close to a source saying "completed in
1889", because the topic matches. A judge model reading both catches the wrong
year.

To keep it cheap, Scout sends one request per answer: every cited sentence
with the text of its own sources, and asks for a JSON list of verdicts
(`supported`, `partial`, `unsupported`). Sentences with no citation are marked
without calling the model. The judge is told the source text is untrusted and
must not be followed as instructions. The default judge is
`google:gemini-3.1-flash-lite`; set `SOURCE_CHECK_MODEL` to change it.

The eval starts with a calibration step: eight planted claims (four true, four
with a wrong year, place or number) checked against a short source. The judge
got all eight right in the run below, so the 0% "not backed" rate on real
answers is not the judge being unable to say no.

## Eval results

`bun run eval:source-check` answers 30 questions across science, history,
finance, tech, health, sports, law and how-to topics
(`evals/datasets/scout-questions.json`). Each question runs a live Tavily
search (6 results), one streamed answer, and one judge call. Measured on
2026-12-29 from Windows against the free Gemini API:

| Metric                                          | Value                          |
| ----------------------------------------------- | ------------------------------ |
| Answer model                                    | `google:gemini-2.5-flash`      |
| Judge model                                     | `google:gemini-3.1-flash-lite` |
| Judge calibration (planted claims judged right) | 8 / 8                          |
| Questions answered                              | 30 / 30                        |
| Answer sentences checked                        | 179                            |
| Backed by the cited source                      | 84.9%                          |
| Partly backed                                   | 3.4%                           |
| Not backed                                      | 0.0%                           |
| No citation                                     | 11.7%                          |
| Backed, among sentences that cite a source      | 96.2%                          |
| Time to first token, median                     | 3306 ms                        |
| Time to first token, p90                        | 6848 ms                        |

How to read this:

- The eval measures the single-pass pipeline that Compare uses (one search, one
  model call), so TTFT is the model's own latency after search, not the
  multi-step agent's.
- "No citation" is mostly short framing lines ("The process follows these
  steps:") that carry no fact; the splitter counts any sentence of four or more words.
- The first run of this eval scored 65.8% backed: Gemini often ignored the
  citation format and wrote `[label S2]` or `[---](#S3)`. Rewording the
  context block and adding the repair step in `lib/utils/citation.ts` fixed
  that. Raw rows, including each answer, are in `evals/results/source-check.json`.
- Free-tier latency varies a lot by hour. Gemini returned 503 "high demand" on
  some calls during testing; the eval retries once.

## Architecture

```mermaid
flowchart LR
  U[Browser] -->|question| CHAT[/api/chat/]
  CHAT --> CAP{Guest cap<br/>20 per IP per day}
  CAP --> AG[Research agent<br/>AI SDK tool loop]
  AG -->|search tool| TV[(Tavily)]
  AG -->|stream| LLM[Gemini / Groq / OpenRouter free]
  AG -->|UI message stream| U
  U -->|sentences + cited source text| SC[/api/source-check/]
  SC --> J[Judge model<br/>one batched call]
  J -->|verdict per sentence| U
  U -->|question + 2 models| CMP[/api/compare/]
  CMP --> TV
  CMP -->|two parallel streams, NDJSON| U
  AG -.spans.-> LF[(Langfuse, when keys set)]
  SC -.spans.-> LF
  CMP -.spans.-> LF
```

The browser renders the answer, builds the sentence list from the answer and
the search results it already holds, and calls `/api/source-check` once the
stream ends. The orbit and badges are drawn from those verdicts.

## Run locally

Needs Bun (the repo keeps Morphic's `bun.lock`) and free keys for Gemini and
Tavily. Put these in a `.env.local` file in the repo root:

```bash
ENABLE_GUEST_CHAT=true
GOOGLE_GENERATIVE_AI_API_KEY=   # aistudio.google.com, free
TAVILY_API_KEY=                 # app.tavily.com, 1,000 searches per month free
# optional
GROQ_API_KEY=
OPENROUTER_API_KEY=
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
LANGFUSE_BASE_URL=https://cloud.langfuse.com
```

Then:

```bash
bun install
bun dev -p 3101                              # http://localhost:3101
bun run test                                 # unit tests (Vitest)
bun run eval:source-check -- --limit 5       # quick eval slice
```

No database is required: without `DATABASE_URL`, everyone is a guest and chats
are not saved. Morphic's sign-in, history and sharing still work if you add
Postgres and an auth provider (see `docs/CONFIGURATION.md`).

## Free-tier deploy notes and limits

- **Hosting:** Vercel Hobby. See [DEPLOY.md](DEPLOY.md) for the exact commands.
- **Gemini free tier:** each model has its own small daily request quota, and
  the quota is per Google project. When one model runs dry, pick another in the
  model menu, or set `SCOUT_DEFAULT_MODEL` (for example
  `google:gemini-3.1-flash-lite`) and redeploy.
- **Tavily free tier:** 1,000 searches per month. The research agent may search
  more than once per question.
- **Guest cap:** 20 questions per IP per day. Without Upstash Redis
  (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) the count lives in each
  serverless instance's memory, so it is a soft cap.
- **Source check cap:** 60 checks per IP per day (three times the question cap).
- **Not on the live demo:** saved history and sign-in, because both need a
  database and an auth provider.

## License

Apache-2.0, same as Morphic. See [LICENSE](LICENSE). Scout is not affiliated
with Morphic or its author.
