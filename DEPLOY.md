# Deploying Scout (free tier)

Scout runs as one Next.js app on Vercel Hobby. It needs no database.

Live: https://scout-prafulla.vercel.app (Vercel project `scout-prafulla`)

## Environment variables

| Name                                                 | Needed               | What for                                                      |
| ---------------------------------------------------- | -------------------- | ------------------------------------------------------------- |
| `GOOGLE_GENERATIVE_AI_API_KEY`                       | yes                  | Gemini answers and the source-check judge                     |
| `TAVILY_API_KEY`                                     | yes                  | Web search                                                    |
| `ENABLE_GUEST_CHAT`                                  | yes, `true`          | Lets visitors ask without signing in                          |
| `GUEST_CHAT_DAILY_LIMIT`                             | no, default `20`     | Questions per IP per day                                      |
| `SEARCH_API`                                         | no, default `tavily` | Search provider                                               |
| `GROQ_API_KEY`                                       | no                   | Adds Groq models to the model menu and Compare                |
| `OPENROUTER_API_KEY`                                 | no                   | Adds OpenRouter `:free` models with tool support              |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`         | no                   | Turns on Langfuse tracing; without them tracing is off        |
| `LANGFUSE_BASE_URL`                                  | no                   | Langfuse host, e.g. `https://cloud.langfuse.com`              |
| `SCOUT_DEFAULT_MODEL`                                | no                   | `provider:model` default, e.g. `google:gemini-3.1-flash-lite` |
| `SOURCE_CHECK_MODEL`                                 | no                   | Judge model, default `google:gemini-3.1-flash-lite`           |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | no                   | Shared guest counter across serverless instances              |

## First deploy (already done)

```bash
vercel link --yes --project scout-prafulla
printf '%s' "$GEMINI_API_KEY" | vercel env add GOOGLE_GENERATIVE_AI_API_KEY production
printf '%s' "$TAVILY_API_KEY" | vercel env add TAVILY_API_KEY production
printf 'true' | vercel env add ENABLE_GUEST_CHAT production
printf '20'   | vercel env add GUEST_CHAT_DAILY_LIMIT production
vercel deploy --prod --yes
```

Load the keys into the shell first (`source .../_keys/load.sh`); the values go
through stdin and never appear in the command text.

## Remaining steps (waiting on keys)

These keys were empty when Scout was deployed. Each step is optional: the app
works without them.

1. **Langfuse tracing** (needs `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`):

   ```bash
   source /c/Users/prafullakalu_satvaso/personal/gh/_keys/load.sh
   printf '%s' "$LANGFUSE_PUBLIC_KEY" | vercel env add LANGFUSE_PUBLIC_KEY production
   printf '%s' "$LANGFUSE_SECRET_KEY" | vercel env add LANGFUSE_SECRET_KEY production
   printf '%s' "$LANGFUSE_PUBLIC_KEY" | gh secret set LANGFUSE_PUBLIC_KEY -R prafulla2121/scout
   printf '%s' "$LANGFUSE_SECRET_KEY" | gh secret set LANGFUSE_SECRET_KEY -R prafulla2121/scout
   vercel deploy --prod --yes
   ```

   Then ask one question on the live site and look for `research-agent`,
   `source-check` and `single-pass-answer` traces in Langfuse.

2. **Groq models** (needs `GROQ_API_KEY`):

   ```bash
   printf '%s' "$GROQ_API_KEY" | vercel env add GROQ_API_KEY production
   printf '%s' "$GROQ_API_KEY" | gh secret set GROQ_API_KEY -R prafulla2121/scout
   vercel deploy --prod --yes
   ```

3. **OpenRouter free models** (needs `OPENROUTER_API_KEY`): same as Groq with
   `OPENROUTER_API_KEY`.

## GitHub Actions

- `CI` runs lint, typecheck, Prettier, Vitest and `next build` on every push.
- `Eval` runs on pushes that touch the eval or source-check code (10 questions)
  and on demand: `gh workflow run Eval -R prafulla2121/scout -f limit=30`.
  It needs the `GOOGLE_GENERATIVE_AI_API_KEY` and `TAVILY_API_KEY` secrets,
  which are set.

## Limits to know

- BotID (Vercel) protects `/api/chat`, so headless browsers get 403 there.
  `/api/compare` and `/api/source-check` are capped per IP instead.
- Gemini free quotas are per model and per Google project. If answers start
  failing with a quota message, set `SCOUT_DEFAULT_MODEL` to another Flash
  model and redeploy.
