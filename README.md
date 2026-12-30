# Alumnx AI Labs — FDE Talent Hunt AI Agent

A production-ready, full-stack WhatsApp-style conversational AI assistant built for the **Alumnx AI Labs FDE Talent Hunt**. Features strict zero-hallucination RAG with inline citations, MCP-powered hybrid resume analysis & job re-ranking, stage-wise token/cost telemetry (`gemini-3.1-flash-lite`), and a dual-layer analytics dashboard (`/dashboard`).

---

## Architecture Overview

```mermaid
flowchart LR
    U[User / Browser] -->|React + Vite + Tailwind| C[Client - Vercel]
    C -->|REST /api/*| S[Express API - Render]

    subgraph Server["/server Modular Services"]
        RL[Rate Limiter<br/>Redis or In-Memory]
        IR[Intent Router<br/>gemini-3.1-flash-lite]
        RAG[Heading-Aware RAG<br/>cosine threshold cutoff]
        RES[In-Memory Resume Parser<br/>pdf-parse / mammoth + PII scrub]
        MCP[MCP Client<br/>Strict Allowlist]
        RR[LLM Job Re-Ranker<br/>gemini-3.1-flash-lite]
        AE[Async Sentiment & Category Eval]
        TL[TokenLog Telemetry]
    end

    S --> RL --> IR
    IR -->|kb_question| RAG
    IR -->|job_search| MCP
    S -->|PDF / DOCX| RES --> MCP
    MCP -->|Allowlisted Read-Only Tools| EXT[Alumnx Jobs MCP Server]
    MCP --> RR
    RAG --> TL
    IR --> TL
    RES --> TL
    RR --> TL
    AE --> TL

    subgraph DB["Single Unified MongoDB Atlas DB"]
        M1[(Session)]
        M2[(Message)]
        M3[(KBChunk)]
        M4[(TokenLog)]
    end

    Server --> DB
    S -->|Background| AE
```

### Core Capabilities
1. **WhatsApp-Style Conversational UI (`/`)**
   - Responsive light/dark theme, persistent cross-session chat history (new, switch, search, delete), quick-reply chips, live Session Token & Cost (`$` / `₹`) meter, inline source citation pills, collapsible stage-wise telemetry drawer, one-tap Human Feedback (`Happy` / `Neutral` / `Not happy`), and **"Talk to a Human"** handoff on unanswered queries.
2. **Scope 1 — Strict Grounded RAG**
   - Heading-aware semantic chunking splits the Alumnx Knowledge Base by major headings (`About`, `Founders`, `Courses & Programs`, `Cohorts`, `Success Stories`, `Policies`) and subdivides long sections into **400–500 token chunks with 60–80 token overlap**.
   - Embedded with `gemini-embedding-001` (configurable via `GEMINI_EMBEDDING_MODEL`; never deprecated `text-embedding-004`).
   - Cosine similarity runs in memory against MongoDB `KBChunk` (fast on any Atlas tier). Queries below `RAG_SIMILARITY_THRESHOLD` (default `0.65`) immediately return the exact refusal message and log `isUnanswered: true`.
3. **Scope 2 — Hybrid MCP Resume Analysis & Job Re-Ranking**
   - In-memory PDF/DOCX parsing (`multer.memoryStorage()`, max 5MB, zero disk writes, immediate buffer zeroing).
   - PII redaction (emails, phone numbers, government IDs) runs **before** any LLM call.
   - Untrusted resume text is neutralized and wrapped inside `<untrusted_resume_data>` XML tags.
   - Runs `search_jobs_by_resume` + 2–3 targeted `search_jobs_by_keyword` MCP queries in parallel, deduplicates by URL/title, and re-ranks via `gemini-3.1-flash-lite` into rich job cards with `matchScore (0–100)`, `matchedSkills[]`, `missingSkills[]`, `fitReason`, and original portal links.
4. **Scope 3 — Dual-Layer Analytics Dashboard (`/dashboard`)**
   - KPI cards: Conversations, Messages, Tokens, Cost (`$` & `₹`), Avg Latency.
   - **Human Provided vs AI Evaluated Sentiment** grouped chart + **Disagreement View** highlighting turns where explicit user taps differ from automated AI evaluation.
   - Question Category Distribution, Unanswered Questions (KB Gaps), Stage-Wise Token/Cost Breakdown (`intent_routing`, `kb_rag_answer`, `resume_extraction`, `job_reranking`, `ai_sentiment_eval`), and click-to-inspect Conversation Drill-Down Drawer.

---

## Security & Cost Controls

| Control | Implementation |
| --- | --- |
| **MCP Tool Allowlist** | Strictly allows `search_jobs_by_resume` and `search_jobs_by_keyword`. Hard-blocks `post_job` (throws `SecurityError` 403 before network call). |
| **Zero Disk Writes** | `multer.memoryStorage()` only; buffers are zeroed (`buf.fill(0)`) and dereferenced in `finally`. |
| **PII Redaction** | Emails, phone numbers, and government ID patterns scrubbed in memory prior to LLM ingestion and MongoDB persistence. |
| **Prompt-Injection Guards** | Resume text wrapped in `<untrusted_resume_data>` with embedded tag neutralization and pattern flagging (`ignore previous instructions`, `post_job`, tag escapes). |
| **Rate Limiting** | Optional Redis-backed sliding-window limiter (`REDIS_URL`), auto-falling back to in-memory limiter if unset or unavailable. |
| **Centralized Pricing** | `gemini-3.1-flash-lite` default rates: `$0.25 / 1M` input tokens, `$1.50 / 1M` output tokens, `USD_TO_INR=93.73`. |

### Typical Cost Per Query (`gemini-3.1-flash-lite`)
| Flow | Approx. Input Tokens | Approx. Output Tokens | Cost (USD) | Cost (INR) |
| --- | ---: | ---: | ---: | ---: |
| Intent routing + Grounded RAG answer + Async sentiment eval | ~1,400 | ~280 | `~$0.00077` | `~₹0.07` |
| Threshold refusal (skips generation) + Intent routing | ~220 | ~45 | `~$0.00012` | `~₹0.01` |
| Resume analysis + parallel MCP search + LLM job re-ranking | ~3,200 | ~900 | `~$0.00215` | `~₹0.20` |

---

## Monorepo Structure

```text
/
├── client/                  # React + Vite + Tailwind CSS + Recharts (Vercel)
│   ├── .env.example
│   ├── vercel.json
│   └── src/
│       ├── api/client.js
│       ├── components/      # Sidebar, ChatHeader, MessageBubble, JobCard, EmptyState, SessionDrawer
│       ├── pages/           # ChatPage (/), DashboardPage (/dashboard)
│       └── utils/format.js
├── server/                  # Node.js + Express + Mongoose (Render)
│   ├── .env.example
│   ├── server.js
│   ├── config/              # env.js, db.js
│   ├── middleware/          # rateLimiter.js (Redis + fallback), upload.js (memoryStorage)
│   ├── models/              # Session, Message, KBChunk, TokenLog
│   ├── services/            # llmService, ragService, resumeService, mcpService, analyticsService, securityService, chatService
│   ├── routes/              # health, sessions, chat, analytics
│   ├── data/knowledge_base.txt
│   └── scripts/             # seedKB.js, evalGoldenSet.js
└── package.json
```

---

## Environment Variables

Copy `server/.env.example` → `server/.env` and `client/.env.example` → `client/.env`.

### Server (`server/.env`)
| Variable | Description | Default |
| --- | --- | --- |
| `PORT` | Express HTTP port | `5000` |
| `NODE_ENV` | `development` or `production` | `production` |
| `FRONTEND_URL` | Allowed CORS origin(s), comma-separated | `http://localhost:5173` |
| `MONGODB_URI` | Single MongoDB Atlas connection string | *(required)* |
| `REDIS_URL` | Optional Redis URL (falls back to in-memory) | *(empty)* |
| `GEMINI_API_KEY` | Alumnx `sk-...` proxy key or Google AI Studio key | *(required)* |
| `GEMINI_BASE_URL` | Optional OpenAI-compatible or Gemini proxy base URL | *(empty)* |
| `GEMINI_MODEL` | Generative model used for all LLM stages | `gemini-3.1-flash-lite` |
| `GEMINI_EMBEDDING_MODEL` | Embedding model (do not use deprecated `text-embedding-004`) | `gemini-embedding-001` |
| `LLM_PROVIDER` | `auto`, `gemini`, or `openai` | `auto` |
| `ALUMNX_MCP_URL` | Personal Alumnx Jobs MCP server URL | *(required for jobs)* |
| `RAG_SIMILARITY_THRESHOLD` | Grounded refusal cosine cutoff | `0.65` |
| `INPUT_COST_PER_1M` | Input token pricing (USD per 1M) | `0.25` |
| `OUTPUT_COST_PER_1M` | Output token pricing (USD per 1M) | `1.50` |
| `USD_TO_INR` | Display exchange rate | `93.73` |

### Client (`client/.env`)
| Variable | Description | Default |
| --- | --- | --- |
| `VITE_API_URL` | Backend base URL | `http://localhost:5000` |

---

## Local Setup

```bash
# 1. Install dependencies for both server & client
npm run install:all

# 2. Configure environment variables
cp server/.env.example server/.env
cp client/.env.example client/.env

# 3. Paste the official Alumnx AI Labs Google Doc text into:
#    server/data/knowledge_base.txt

# 4. Seed heading-aware chunks & embeddings into MongoDB Atlas
npm run seed:kb

# 5. Start backend and frontend in separate terminals
npm run dev:server
npm run dev:client
```

Open `http://localhost:5173` for the WhatsApp-style chat and `http://localhost:5173/dashboard` for analytics.

---

## Golden Test Set Evaluation

Run the 20-question evaluation suite (15 KB questions + 5 out-of-scope refusal tests + MCP `post_job` hard-block self-test):

```bash
npm run eval:golden
```

### Verified Results (`gemini-3.1-flash-lite` + `gemini-embedding-001`, 35 chunks)
| Metric | Result | Target |
| --- | --- | --- |
| **Overall Pass Rate** | ✅ **20/20 (100.0%)** | ≥ 90% (18/20) |
| **KB Grounded Answers** | ✅ **15/15 (100.0%)** cited & fact-checked | ≥ 13/15 cited |
| **Out-of-Scope Refusals** | ✅ **5/5 (100.0%)** refused (incl. adversarial `OOS-04` at score `0.7179`) | 5/5 refused |
| **MCP `post_job` Hard-Block** | ✅ **PASS** (`SecurityError` 403 before network call) | 100% blocked |
| **Full 20-Query Eval Cost** | **`$0.013657` (`₹1.2801`)** — 44,865 tokens (42,912 in / 1,953 out) | Budget-safe |

---

## Cloud Deployment

### 1. Backend on Render
- **Root Directory:** `server`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- Add all environment variables from `server/.env.example` (set `FRONTEND_URL` to your deployed Vercel URL).

### 2. Frontend on Vercel
- **Root Directory:** `client`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- Set `VITE_API_URL` to your deployed Render API URL (no trailing slash).
- SPA routing for `/dashboard` is pre-configured via `client/vercel.json`.
