# ImpactGraph

ImpactGraph is a GitHub-based code impact analysis platform. It helps answer:

> Which parts of this repository could break, regress, or require follow-up work before a change is merged?

The application connects a public GitHub repository, indexes source and
historical context, builds structure-aware chunks and embeddings, retrieves
relevant code for a proposed change, asks Gemini for structured impact findings,
and verifies every cited evidence ID against the exact
chunks supplied to the model.
It also includes a held-out evaluation harness for historical merged PRs.

## Capabilities

### Repository onboarding

From `/`, a user can paste a public GitHub URL. ImpactGraph validates it, creates
a repository record, downloads supported files in resumable batches, runs
TypeScript-aware static analysis, stores documents, creates chunks and import
edges, and runs the embedding backfill.

Indexing persists a cursor. Re-running it resumes from the existing cursor and
skips documents with the same path and SHA. Existing chunks and embeddings are
not regenerated unnecessarily.

### Live PR analysis

The predictor supports free-text changes plus live open PRs and stored merged
PRs. For a PR, it fetches the current title, body, changed paths, and patches.
Changed paths are explicitly added to retrieval so vague PR descriptions do not
hide risks in the actual code diff.

Reports contain a 0–100 risk score, findings, impact type, confidence, reasoning,
grounded/unverified status, evidence snippets, retrieval scores, and GitHub
source links where source metadata is available.

### Grounding verification

The model receives evidence chunks with IDs. After generation, every finding is
checked against the exact retrieved chunk ID set:

```text
LLM evidence_ids -> exact retrieved IDs
valid IDs       -> evidence rows may be saved
invalid IDs     -> discarded
verified        -> true only when every cited ID is valid and at least one exists
```

This prevents fabricated or out-of-context evidence relationships.

### Evaluation

Evaluation uses historical merged PRs because their changed files provide known
ground truth. It intentionally uses only PR title and body for the retrieval
query to avoid diff leakage. Each request processes five cases, persists a
cursor, fetches exact changed files, ranks unique retrieved paths, and computes
Recall@5, Recall@10, MRR, and grounding rate.

Open PR analysis is for prediction before merge. Merged PR evaluation is for
measuring retrieval quality after the actual outcome is known.

## Architecture

```text
GitHub REST / Octokit
        |
        v
repositories -> documents -> chunks -> embeddings
        |              |         |
        |              +---------+---- hybrid retrieval
        |                              (vector + lexical + dependencies + paths)
        |                                               |
        v                                               v
  Next.js API routes ----------------------------> Gemini analysis
        |                                               |
        +--> analyses -> findings -> evidence <---------+
        |
        +--> eval_runs -> eval_cases
```

The main modules are:

| Module | Responsibility |
| --- | --- |
| `src/lib/github.ts` | GitHub repository, file, PR, issue, and changed-file access |
| `src/lib/ingestion.ts` | File filtering and document classification |
| `src/lib/static-analysis.ts` | TypeScript/JavaScript symbols and imports |
| `src/lib/chunking.ts` | Structure-aware source, Markdown, PR, and issue chunks |
| `src/lib/embeddings.ts` | Gemini embeddings and quota handling |
| `src/lib/retrieval.ts` | Semantic, lexical, dependency, path, and recency retrieval |
| `src/lib/llm.ts` | Gemini structured-analysis adapter |
| `src/lib/grounding.ts` | Exact evidence-ID verification |
| `src/lib/evaluation.ts` | Cursor-batched benchmark execution and metrics |
| `src/lib/historical-ingestion.ts` | Idempotent PR and issue synchronization |
| `src/db/schema.ts` | Drizzle schema for operational and evaluation data |

## Data model

- `repositories`: GitHub identity, indexing cursor/status, and embedding status.
- `documents`: source files, pull requests, issues, and documentation.
- `chunks`: structure-aware text segments with optional 1536-dimensional vectors.
- `file_dependencies`: static import relationships.
- `analyses`: one record per impact-analysis request.
- `findings`: generated claims and verification state.
- `evidence`: valid finding-to-document/chunk relationships only.
- `eval_runs`: benchmark metrics and cursor state.
- `eval_cases`: per-PR predictions, ground truth, hit metrics, and grounding counts.

The additive evaluation migration is `drizzle/0002_evaluation_metrics.sql`.
The additive authentication migration is `drizzle/0003_google_auth_ownership.sql`.
Revision-aware retrieval and per-case recall fields are in
`drizzle/0004_revision_and_recall.sql`; structured review details are in
`drizzle/0005_review_details.sql`. These migrations do not delete or rebuild
repository data.

## Routes

### Pages

| Route | Purpose |
| --- | --- |
| `/` | Public product explanation and Google sign-in |
| `/dashboard` | Authenticated repository onboarding and workspace |
| `/analyze` | Submit a description or select an open/merged PR |
| `/analyses` | List saved reports for the signed-in user |
| `/analyses/[id]` | View the grounded impact report |
| `/profile` | View the signed-in account and repository workspace status |
| `/eval` | Start and list evaluation runs |
| `/eval/[runId]` | Inspect evaluation metrics and cases |

### API

| Route | Purpose |
| --- | --- |
| `GET/POST /api/repositories` | List or connect repositories |
| `GET /api/auth/me` | Read the current signed-in account |
| `POST /api/auth/logout` | End the current session |
| `POST /api/repositories/[id]/index` | Resumable file and historical ingestion |
| `POST /api/repositories/[id]/embed` | Embedding backfill |
| `GET /api/repositories/[id]/prs` | Live open PRs plus stored merged PRs |
| `POST /api/analyze` | Retrieve, generate, ground, and persist an analysis |
| `GET /api/analyses/[id]` | Unified analysis report query |
| `GET /api/analyses` | List the signed-in user's saved reports |
| `POST /api/eval/run` | Create/process a five-case evaluation batch |
| `GET /api/eval/run` | List evaluation runs |
| `GET /api/eval/[id]` | Read a run and its cases |
| `POST /api/test-retrieval` | Inspect retrieval results manually |

## Local setup

Requirements:

- Node.js compatible with the installed Next.js version.
- Postgres/Supabase with pgvector enabled.
- Optional GitHub token (recommended for higher API rate limits).
- Gemini API key.

Create `.env.local`:

```env
DATABASE_URL=your-postgres-connection-string
# Optional; public repository access works without it, with lower rate limits.
GITHUB_TOKEN=your-github-token
GEMINI_API_KEY=your-gemini-api-key
GEMINI_ANALYSIS_MODEL=gemini-3.6-flash
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
APP_URL=http://localhost:3000
```

`GEMINI_EMBED_BATCH_SIZE` is optional. Never commit environment files.
Embedding backfill defaults to 100 chunks per Gemini request (the endpoint's
maximum) to reduce request count. Set `GEMINI_EMBED_BATCH_SIZE` to a value from
1 to 100 to tune the request size for your account. A backfill run keeps
processing pending chunks until it finishes or Gemini reports a quota/rate
limit; completed embeddings are saved, and a later run resumes only the
remaining chunks. For example, 1,000 pending chunks use 10 requests at the
default size instead of 20 at the former default of 50. Larger requests reduce
request overhead; Gemini's account quotas and total input-token usage still
apply to the full repository.

Gemini handles both embeddings and structured impact analysis. The server reads
`GEMINI_API_KEY` from the environment; `GEMINI_ANALYSIS_MODEL` is optional and
defaults to `gemini-3.6-flash`. Neither value is exposed to the browser.

GitHub's REST API is used to fetch public repository trees and file contents,
pull request metadata, and changed-file patches. The API integration is a core
part of repository indexing and PR analysis; `GITHUB_TOKEN` only authenticates
those requests to raise the available rate limit. The UI does not display a
separate GitHub quota meter.

Google OAuth is handled server-side. Configure the Google Cloud OAuth client
with JavaScript origin `http://localhost:3000` and redirect URI
`http://localhost:3000/api/auth/google/callback` for local development. Keep
`GOOGLE_CLIENT_SECRET` out of client code and do not prefix it with
`NEXT_PUBLIC_`. No production domain is assumed; set `APP_URL` to the actual
deployed origin and register its matching callback before deployment.

Run locally:

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), connect a repository, wait
for indexing and embeddings, then run an analysis.

Validate changes:

```powershell
npx tsc --noEmit
npm run lint
npm run test:grounding
npx drizzle-kit check
npm run build
```

## Recommended workflow

1. Connect a public GitHub repository from `/`.
2. Let indexing finish.
3. Let embedding backfill finish.
4. Open `/analyze`.
5. Select an open PR for pre-merge prediction or enter a change description.
6. Review risk, findings, verification, and evidence.
7. Use `/eval` to benchmark against historical merged PRs.

If a run is interrupted, resume it. The cursor, SHA checks, and historical
external IDs are designed to avoid rebuilding completed work.

## Current limitations

- Only public GitHub repositories are supported.
- The default file filter focuses on TypeScript, JavaScript, Markdown, and MDX.
- CI workflow results, deployment status, and CodeRabbit review comments are
  not yet structured integrations.
- A changed file that is not indexed can be shown through the live PR patch, but
  findings based on it may remain unverified because no stored chunk exists.
- Evaluation is point-in-time; a full longitudinal trend chart is still a
  product opportunity.
- Benchmarks consume GitHub and Gemini API quota.

## Ideas to make ImpactGraph more impressive

1. **CI/CD-aware analysis:** index GitHub workflows, Dockerfiles, Terraform,
   deployment manifests, and fetch check-run results so reports can explain
   production pipeline impact.
2. **CodeRabbit/review intelligence:** ingest review threads separately and
   compare ImpactGraph predictions with reviewer concerns and actual CI failures.
3. **GitHub App and PR checks:** post risk summaries directly on every PR with
   configurable warning/failure thresholds.
4. **Incremental indexing:** index only changed files and their dependency
   neighborhood for low-latency large-repository analysis.
5. **Interactive dependency graph:** visualize changed symbols, consumers,
   tests, APIs, services, and deployment workflows with evidence on each edge.
6. **Confidence calibration:** compare predicted confidence with evaluation
   outcomes so confidence bands acquire measurable meaning.
7. **Better benchmarks:** add strict fractional recall, precision, NDCG,
   language-specific metrics, and PR-size breakdowns.
8. **Human feedback:** let engineers mark findings useful, incorrect, duplicate,
   or missing and use feedback to tune retrieval and prompts.
9. **Policy rules:** enforce rules for API changes, migrations, auth changes,
   production workflows, and required reviewers.
10. **Actionable remediation:** recommend tests, reviewers, rollout plans, and
    follow-up checks instead of returning only a risk score.
