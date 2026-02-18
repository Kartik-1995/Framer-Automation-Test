# Framer CMS Ops – Runbook

## Setup (Step 1) – Create CMS fields

Before using the ops form, ensure the Framer "test" collection has all required fields:

```bash
node scripts/01-setup-cms-fields.mjs
```

This adds any missing fields (LP URL, Title, Slug, Heading, Subheading, Payrate, Content, What you will be doing, Qualifications, Header image, Signup URL, CTA label). Create the "test" collection in Framer first if it doesn’t exist. Safe to run multiple times; only adds fields that aren’t already there.

## Security

- **FRAMER_API_KEY**: Never expose to the browser. Used only in server routes (`/api/cms/submit`) and scripts. Set in `.env.local` (local) and Vercel Environment Variables (production).
- **Recommendations**:
  - Restrict access to `/ops/new` (e.g. Vercel password protection, or put behind your IdP).
  - For public-facing forms, add CAPTCHA or stricter rate limiting (e.g. Redis/Vercel KV).

## Rate limiting

- In-memory limit: **20 requests per minute per IP** (per server instance).
- On Vercel (serverless), each instance has its own map; for stricter global limits, use Redis or Vercel KV and implement in `lib/security.ts`.

## Logging

- Submit route logs errors to `console.error` (visible in Vercel logs).
- Do not log request bodies or tokens.

## Deployment (Vercel)

1. Push the repo to GitHub and import the project in Vercel.
2. Set **Environment Variables** in Vercel (Settings → Environment Variables):
   - `FRAMER_API_KEY` (required)
   - `FRAMER_PROJECT_URL` (optional; defaults to the Appleseed copy URL)
3. Deploy. The app will be available at `https://<your-project>.vercel.app`.
4. Open `https://<your-project>.vercel.app/ops/new` and submit the form.

## Testing checklist

- [ ] **Validation**: Invalid JSON or missing LP URL → 400 with message.
- [ ] **Create**: Valid payload, new LP URL → 200, `ok: true`, `itemId`, `slug`, `lpUrl`, `published: true`. Item appears in Framer CMS and site is published.
- [ ] **Update**: Same LP URL again with different fields → 200, existing item updated, site published.
- [ ] **Rate limit**: Many requests in 1 minute → 429 after limit.
- [ ] **UI**: Form shows loading, then success (id/slug) or error message.

## Refreshing the CMS schema

If you add or rename fields in the Framer "test" collection, update the app:

1. Run `node scripts/fetch-test-collection-schema.mjs` to print current fields.
2. Update `lib/cmsSchema.ts` (field IDs and names) and `lib/schema.ts` (form keys, zod, `FORM_KEY_TO_FRAMER_ID`, `FORM_FIELDS`) to match.
