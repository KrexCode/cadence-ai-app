# Cadence — Zero-Install GitHub + Netlify + Neon Setup

You do NOT need React or Node.js installed on your PC. Everything builds automatically in the cloud on Netlify!

## 1. Set Up Neon Database (Free)
1. Sign up at https://console.neon.tech and create a new project (e.g., `cadence-db`).
2. Open **SQL Editor** in Neon, paste the contents of `neon_schema.sql`, and click **Run**.
3. Go to **Dashboard / Connection Details** and copy your **Pooled connection string** (starts with `postgresql://...`).

## 2. Upload to GitHub (No PC Tools Needed)
1. Go to https://github.com/new and create a new repository (e.g., `cadence-app`).
2. Click **uploading an existing file**.
3. Drag and drop ALL files & folders from this zip into GitHub (keep `src/` and `netlify/functions/` intact).
4. Click **Commit changes**.

## 3. Connect GitHub to Netlify (Auto-Deploy on Every Push)
1. Sign up at https://app.netlify.com using your GitHub account.
2. Click **Add new site -> Import an existing project -> GitHub**, and select `cadence-app`.
3. Netlify automatically detects `netlify.toml` (`npm run build`, publish `dist`, functions `netlify/functions`).
4. Before or right after deploying, go to **Site configuration -> Environment variables -> Add a variable**:
   - Key: `DATABASE_URL`
   - Value: *(paste your Neon pooled connection string)*
5. Click **Deploys -> Trigger deploy -> Deploy site**.

## 4. Open on Mobile Like an App
- Open your `https://your-site.netlify.app` link on your phone.
- **Android (Chrome):** Menu (⋮) -> **Add to Home screen**.
- **iPhone (Safari):** Share icon -> **Add to Home Screen**.

Every future edit you make on GitHub (even directly in the browser!) automatically rebuilds and updates your live Netlify app **without losing any user data**.
