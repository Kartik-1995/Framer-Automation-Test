# GitHub setup and security

## Connect this repo to GitHub

1. **Create a new repository on GitHub**
   - Go to [github.com/new](https://github.com/new).
   - Name it (e.g. `framertest` or `framer-cms-ops`).
   - Choose **Private** if you want to keep the code and history non‑public.
   - Do **not** add a README, .gitignore, or license (this repo already has them).
   - Create the repository.

2. **Add the remote and push**
   ```bash
   cd /Users/kartikkataria/Documents/framertest
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
   git push -u origin main
   ```
   Replace `YOUR_USERNAME` and `YOUR_REPO_NAME` with your GitHub username and repo name.

   If you use SSH:
   ```bash
   git remote add origin git@github.com:YOUR_USERNAME/YOUR_REPO_NAME.git
   git push -u origin main
   ```

3. **Optional: GitHub CLI**
   If you have [GitHub CLI](https://cli.github.com/) installed:
   ```bash
   gh repo create YOUR_REPO_NAME --private --source=. --remote=origin --push
   ```

---

## Keep secrets out of the repo

- **Never commit** `.env`, `.env.local`, or any file that contains real API keys, tokens, or passwords.
- **Already ignored** (in `.gitignore`): `.env`, `.env.local`, `.env.*.local`, `*.pem`, `.vercel`.
- **Safe to commit**: `.env.example` and `.env.local.example` are templates with placeholders only. If you ever put real values in them by mistake, remove the values and use real secrets only in `.env` / `.env.local` (and in GitHub Secrets or Vercel env vars for deployment).

### Before each push (quick check)
```bash
git status
# Ensure no .env or .env.local is staged. If you see them:
git reset HEAD .env .env.local
```

### If you ever committed a secret
1. Rotate the secret (new API key / token) in Framer, Vercel, Airtable, etc.
2. Remove the secret from history (e.g. [GitHub’s guide](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)) or create a new repo and push again without the secret.

---

## Deploying (e.g. Vercel)

- Add **Environment variables** in the Vercel project (or in GitHub Actions) and **do not** put them in the repo.
- Required for this app: `FRAMER_API_KEY`; for header image uploads: `BLOB_READ_WRITE_TOKEN`.
- Optional: `FRAMER_PROJECT_URL`.
