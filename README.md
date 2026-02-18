# Framer CMS Ops

Internal web app to **create/update** items in the Framer CMS collection **"test"** and **publish** the Framer site via the [Framer Server API](https://www.framer.com/updates/server-api) (open beta).

## Stack

- **Next.js 15** (App Router) + TypeScript
- **zod** for validation
- **framer-api** for Framer Server API

## Run locally

1. **Install and env**
   ```bash
   npm install
   cp .env.local.example .env.local
   ```
   Edit `.env.local` (or `.env`) and set:
   - `FRAMER_API_KEY` – from Framer project settings
   - `BLOB_READ_WRITE_TOKEN` – required for header image uploads. In [Vercel](https://vercel.com): Project → Storage → Blob → Create store → copy the token. Add the same env var in Vercel for production.

   Optional: `FRAMER_PROJECT_URL` if different from the default.

2. **Step 1 – Create CMS fields in Framer**  
   Create the "test" collection in Framer if needed, then run:
   ```bash
   node scripts/01-setup-cms-fields.mjs
   ```
   This adds all required fields (LP URL, Title, Slug, Heading, Subheading, Payrate, Content, etc.) to the "test" collection. Run it once per project; it only adds fields that don’t already exist.

3. **Dev server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). Use **Create / Update item** to open the form at `/ops/new`.

4. **Submit**
   - Fill **LP URL** (required); other fields are optional.
   - Submit → backend creates or updates the item by LP URL and publishes Framer.

## Project layout

| Path | Purpose |
|------|--------|
| `app/page.tsx` | Home; link to ops form |
| `app/ops/new/page.tsx` | Form UI (create/update by LP URL) |
| `app/api/cms/submit/route.ts` | POST handler: auth, rate limit, Framer create/update, publish |
| `lib/schema.ts` | Zod schema, form → Framer fieldData mapping |
| `scripts/01-setup-cms-fields.mjs` | **Step 1:** add all required fields to "test" collection |
| `lib/cmsSchema.ts` | "test" collection field IDs and types |
| `lib/framer.ts` | Framer connection helper |
| `lib/security.ts` | OPS token check and rate limiting |
| `docs/RUNBOOK.md` | Security, logging, Vercel deploy, testing |

## Security

- **FRAMER_API_KEY** is only used on the server; never exposed to the browser.

See **docs/RUNBOOK.md** for deployment (Vercel) and a testing checklist.
