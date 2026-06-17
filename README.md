Good. Here's exactly what to do:

---
Step 1 — Create discloud.config

I'll create it now:

● Write(discloud.config)
Wrote 6 lines to discloud.config
ID=ai-summarizer-bot
TYPE=bot
MAIN=dist/index.js
RAM=256
VERSION=20
AUTORESTART=true

Step 2 — Build the project locally

Run this in your project root:

npm run build

Make sure it completes with no errors. This creates the dist/ folder that Discloud will run.

---
Step 3 — Create the zip to upload

Discloud needs a zip of your project. Include these folders/files, exclude node_modules and .env:

In PowerShell:
Compress-Archive -Path src, dist, package.json, package-lock.json, discloud.config -DestinationPath bot.zip -Force

Discloud installs node_modules itself via npm install on their end using your package.json.

---
Step 4 — Set up on Discloud

1. Go to https://discloud.app and sign in with Discord
2. Click Add App → upload bot.zip
3. After upload, go to your app → Environment Variables (or .env section)
4. Add each variable:
  - DISCORD_TOKEN
  - DISCORD_APP_ID
  - GEMINI_API_KEY
  - SUPABASE_URL
  - SUPABASE_SERVICE_KEY
  - Leave out DISCORD_DEV_GUILD_ID for global commands
5. Start the app

---
Step 5 — Register slash commands (one-time, run locally)

Before or after deploying, run this locally with your real token in .env:

npm run register

---
For future deploys

Each time you make changes:
1. npm run build
2. Re-run the Compress-Archive command to update bot.zip
3. In Discloud dashboard → your app → Upload → upload the new zip