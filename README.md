# Stride Board

A simple shared goal tracker. No accounts: join with a name, log your miles, and watch your runner move toward the flag.

## Deploy (Vercel)
1. Push this folder to a GitHub repo and import it in Vercel (no build settings needed).
2. In the Vercel project, open **Storage**, add **Upstash Redis** (free tier), and connect it to the project.
3. Redeploy. Share the link.

Each board lives at `?b=name` (the default board is `main`). You can make new boards from Settings.
