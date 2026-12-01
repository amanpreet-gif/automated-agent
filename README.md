# AI Automation Agent (demo)

A personal business automation assistant: chat or speak an instruction, the AI plans an action, **you approve it**, and the backend executes it (create a task, or run an n8n workflow).

```
React dashboard (Vite, Tailwind)  ──►  Express API (TypeScript, Zod)  ──►  Supabase (Postgres + Auth + RLS)
                                              │──► Groq (LLM + speech-to-text fallback)
                                              └──► n8n (webhooks, schedules, multi-step work)
```

**Golden rule:** the AI only *proposes*. The backend validates and authorises. n8n only executes what the backend sends.

> **Validation status.** The client and server production builds pass locally. Supabase, AI providers, and n8n still require your own credentials and live integration checks; use the checklist in *"Verify everything"* before relying on those services.

## 1. Prerequisites
- Node.js 20+ (22 recommended) and npm
- A free [Supabase](https://supabase.com) project
- A free [Groq](https://console.groq.com/keys) API key
- (Optional) Docker, to run n8n locally
- Chrome or Edge for the best voice support

## 2. Supabase setup
1. Create a project at supabase.com.
2. **SQL Editor → New query**: run the migrations in `database/migrations/` in numerical order. (`database/schema.sql` is the combined schema for a fresh project.)
3. **Project Settings → API**: copy the Project URL, the `anon` key, and the `service_role` key.
4. For quick demos, turn off **Authentication → Providers → Email → Confirm email**. Otherwise you must click the confirmation email before signing in.

## 3. Configure environment files
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
- `server/.env`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GROQ_API_KEY` are the minimum. `SUPABASE_SERVICE_ROLE_KEY` is needed for n8n callbacks and single-use approval verification. **Never put it in `client/.env`.**
- `client/.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (the anon key only).

Generate secrets for n8n (any long random strings):
```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```
Use one for `N8N_WEBHOOK_SECRET` and a different one for `N8N_CALLBACK_SECRET`.

### Gmail through n8n
1. This master workflow uses one n8n Gmail OAuth2 credential, shared at the workflow level. Set `N8N_GMAIL_OWNER_USER_ID` in the backend to the Supabase Auth UUID of the one app account allowed to use that Gmail inbox. Other signed-in users are denied Gmail access; this setup does not provide separate inboxes per app user.
2. In n8n, use the existing **Gmail OAuth2** credential referenced by `n8n/workflows/master-ai-automation.json`. If it is not configured in your n8n instance, create an n8n Google OAuth2 API credential and authorize the Gmail account. Required Gmail scopes: `gmail.readonly` (search/read), `gmail.modify` (archive/mark read), `gmail.compose` (draft/reply), and `gmail.send` (approved sending). Do not put Google OAuth tokens in the frontend or Render environment.
3. Import/update the existing **Master AI Automation** workflow from `n8n/workflows/master-ai-automation.json`. Reuse the Gmail OAuth2, backend webhook, callback, and Supabase service-role credentials on their corresponding nodes. Update the existing workflow; do not activate a second copy.
4. Create or enable an app automation whose webhook reference is exactly `master-ai-automation`. Set the backend's `N8N_BASE_URL`, `N8N_WEBHOOK_SECRET`, `N8N_CALLBACK_SECRET`, `PUBLIC_API_URL`, and Supabase variables, and configure matching credentials in n8n.
5. In **Integrations**, choose **Test Gmail connection**. It runs a read-only query through the master workflow; Gmail is marked connected only after n8n completes it successfully.
6. Gmail search, read, draft, reply-as-draft, archive, and mark-read actions are available from chat. Sending always shows a review/approval card first. Email content and tool results are sent to the configured email AI provider to answer the request.

## 4. Run
```bash
# terminal 1
cd server && npm install && npm run dev
# terminal 2
cd client && npm install && npm run dev
```
Open http://localhost:5173, create an account, sign in.

## 5. n8n setup (optional, needed for automations)
```bash
docker run -it --rm --name n8n -p 5678:5678 -v n8n_data:/home/node/.n8n docker.n8n.io/n8nio/n8n
```
1. Open http://localhost:5678 and create the owner account.
2. **Credentials → New → Header Auth** twice:
   - Name `Agent webhook secret`: header name `X-Webhook-Secret`, value = your `N8N_WEBHOOK_SECRET`.
   - Name `Agent callback secret`: header name `X-Callback-Secret`, value = your `N8N_CALLBACK_SECRET`.
3. **Import/update** the files in `n8n/workflows/`. Select the webhook credential on Webhook nodes and the callback credential on callback nodes. For `master-ai-automation`, also select its Gmail OAuth2 and Supabase service-role credentials.
4. **Publish/activate** each workflow (production webhook URLs only work when active).
5. In `server/.env` set `N8N_BASE_URL=http://localhost:5678`. If n8n runs in Docker and the API runs on your host, set `PUBLIC_API_URL=http://host.docker.internal:4000` so n8n can call back.
6. In the app → **Automations → New automation**, use webhook path `task-reminder` (or `scheduled-notification`, `ai-approved-task`), then **Run now**.

| Workflow | Webhook path | Behaviour |
|---|---|---|
| 01 Task reminder | `task-reminder` | Responds immediately with a reminder message |
| 02 Scheduled notification | `scheduled-notification` | Webhook "run now" + a daily 09:00 schedule. Delivery node is a placeholder (NoOp): add Email/Slack yourself |
| 03 AI-approved task execution | `ai-approved-task` | Replies `{status:"accepted"}`, does work, then POSTs the result to `/api/automations/callback` |

## 6. Verify everything (tick these off)
- [ ] `cd server && npm run typecheck` and `cd client && npm run typecheck` pass
- [ ] `curl http://localhost:4000/api/health` returns `"status":"ok"`
- [ ] Sign up and sign in; a row appears in Supabase `profiles`
- [ ] Create, edit, complete and delete a task
- [ ] Assistant: "Create a task to call Sam tomorrow" shows a **Proposed action** slip; Approve creates the task
- [ ] Assistant: "Check my pending tasks" answers from your real tasks
- [ ] Integrations: Groq → Connect and test shows connected (with a valid key)
- [ ] Automations: run `task-reminder`; history shows `success`
- [ ] Automations: run `ai-approved-task`; history goes `running` then `success` via the callback
- [ ] Click Run now twice quickly: second attempt is refused as "already running"
- [ ] Voice: mic button transcribes and sends; speaker toggle reads replies aloud
- [ ] A second user cannot see the first user's tasks (RLS)

## 7. API overview (all under `/api`, JSON `{success, data}` / `{success:false, error}`)
| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Public health + which services are configured |
| GET | `/dashboard`, `/notifications`, `/activity` | Aggregates, reminders, audit log |
| GET/PATCH | `/users/me` | Profile and settings |
| POST/GET/PATCH/DELETE | `/tasks`, `/tasks/:id` | Task CRUD |
| POST | `/ai/chat` | Send message; returns reply + optional action proposal |
| GET | `/ai/conversations`, `/ai/conversations/:id` | History |
| POST | `/ai/actions/:messageId/approve` or `/reject` | Decide on a proposal |
| GET/POST/PATCH | `/automations`, `/automations/:id` | Automation records |
| GET | `/automations/:id/logs` | Execution history |
| POST | `/automations/:id/execute` | Trigger via n8n |
| POST | `/automations/callback` | n8n reports results (shared secret, no user session) |
| GET | `/integrations` | Status of each integration |
| POST | `/integrations/:provider/connect` or `/disconnect` | Real connection check |
| POST | `/voice/transcribe` | Raw audio in, text out (Groq Whisper) |

## 8. Security model
- Browser holds only the Supabase **anon** key and the user's session token.
- Every protected route verifies the JWT, then queries Supabase **as the user**, so Row Level Security enforces ownership even if the backend has a bug.
- The service-role key is used in exactly one place: the n8n callback.
- AI output is parsed with Zod; supported actions are `create_task`, `trigger_automation`, and Gmail operations routed only to the user's active master workflow. Gmail send requires a one-time approval record.
- Every AI action needs explicit approval. Approval uses an atomic `proposed → executing` claim so a double click cannot run it twice.
- Webhook references are restricted to a safe path pattern (no hostnames), so a record cannot make the server call arbitrary URLs.
- Rate limits: 300 req/min general, 20 req/min on `/ai`. Groq 429s are retried with back-off.
- Helmet headers, CORS limited to `CLIENT_ORIGIN`, 100 KB JSON body limit.

## 9. Upgrade status
- Claude, Gemini and Groq provider adapters are implemented with responsibility routing and Groq fallback.
- Supabase migrations add reminders, notifications, agent executions, call history and approval records with RLS.
- Reminder, notification and call-history API endpoints are available.
- Importable n8n workflow templates exist for Gmail, WhatsApp/SMS and reminders/conditional calls.
- Gmail uses the configured n8n OAuth2 credential; WhatsApp/SMS providers and Twilio credentials remain external configuration work. The workflows explicitly validate requests and report configuration blockers; they do not claim provider success.

## 10. Known limitations (by design)
- **Google Calendar**: foundation only; Calendar actions are not currently wired to the master workflow.
- **Voice integration "connected"** only means *this browser supports speech*.
- **Telephony**: architecture is documented (`docs/architecture.md`, `TelephonyProvider.ts`); no provider is implemented.
- Dashboard counts and rate limits are simple (in-memory limiter resets on restart; use a shared store if you scale out).
- No payment functionality, as specified.

## 10. Deployment sketch
- Client: `cd client && npm run build`, host `client/dist` on any static host (Netlify/Vercel/Cloudflare Pages). Add a rewrite of `/api/*` to your API, or put the API URL behind a reverse proxy on the same domain.
- Server on Render: set **Root Directory** to `server`, **Build Command** to `npm ci --include=dev && npm run build`, and **Start Command** to `npm start`. The explicit `--include=dev` is required because the TypeScript compiler and type declarations are dev dependencies, even though a production `NODE_ENV` is set. Set server variables from `server/.env.example`, `CLIENT_ORIGIN` to your site URL, and `PUBLIC_API_URL` to the public API URL.
- Server on Railway/Fly: build from `server` with `npm ci --include=dev && npm run build`, then start with `npm start`. Ensure dev dependencies are installed during the build stage.
- n8n: self-host with persistent storage and HTTPS; set `N8N_BASE_URL` accordingly.

## 11. Git and push hygiene
- Treat this project directory as the repository root; do not stage or push from a parent Downloads or home-directory repository.
- `.env` files, dependencies, build output, logs, and common OS-generated files are ignored. The `.env.example` files contain placeholders only.
- Keep `package-lock.json` files in Git for reproducible installs.
- Before the first commit, review `git status --short` and `git add -n .` from this directory. Confirm the preview contains only project files and no `.env`, `node_modules`, or `dist` paths before staging.
