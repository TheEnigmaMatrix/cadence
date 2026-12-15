# Deploying the Free Cadence AI Proxy (Protects Your API Key)

Follow these 4 quick steps when sharing the APK or web app with friends so your Gemini API key is **never bundled inside the app**:

1. **Install Wrangler CLI & log in (free Cloudflare account, no credit card needed)**
   ```bash
   cd cloudflare-worker
   npx wrangler login
   ```

2. **Store your Gemini key safely as an encrypted server secret**
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   # Paste your Gemini key when prompted
   ```
   *(Optional extra lock against random internet bots:)*
   ```bash
   npx wrangler secret put APP_CLIENT_TOKEN
   # Enter a short random token, e.g. cadence-friends-2026
   ```

3. **Deploy the Worker (`100,000 requests/day` free)**
   ```bash
   npx wrangler deploy
   ```
   Wrangler outputs your URL, e.g. `https://cadence-ai-proxy.yourname.workers.dev`.

4. **Build the Friend-Safe Web / APK Bundle**
   Set `VITE_AI_PROXY_URL` (and **remove** `VITE_GEMINI_API_KEY` from `.env.local` before building the shared APK):
   ```bash
   VITE_AI_PROXY_URL=https://cadence-ai-proxy.yourname.workers.dev npm run build
   ```
   Your friends get instant voice transcription, smart scheduling, and timetable photo scanning with zero API-key setup—and nobody can inspect or steal your Gemini key from the APK.
