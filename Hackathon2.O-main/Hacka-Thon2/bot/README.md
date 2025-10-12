Bot server README

This folder runs a small Node.js Express server that acts as a proxy to AI services.

Setup
1. Copy `.env.example` to `.env` and fill in your API keys (do NOT commit `.env`):
   - `GEMINI_API_KEY` (Google Generative API key) — optional if you only use OpenAI
   - `OPENAI_API_KEY` (OpenAI API key) — optional if you only use Gemini

2. Install dependencies:
   ```powershell
   cd bot
   npm install
   ```

3. Run the server (PowerShell example):
   ```powershell
   # temporary env in-session
   $env:GEMINI_API_KEY = 'your_gemini_key_here'; $env:OPENAI_API_KEY = 'your_openai_key_here'; node server.js

   # or using a .env file (dotenv is loaded by the server)
   node server.js
   ```

Development / Mock mode
-----------------------
If you don't have API keys yet, you can run the server in a safe mock mode that returns canned replies. This is useful for frontend testing.

PowerShell (temporary):
```powershell
$env:DEV_MOCK = 'true'; node server.js
```

When `DEV_MOCK=true` the server will return harmless mock responses for `/api/gemini` and `/api/chat` if the respective API keys are not configured.

Endpoints
- GET /api/ping — simple health check. Returns { status: 'ok', geminiConfigured: boolean }
- POST /api/gemini — proxy to Gemini/Generative API. POST JSON { prompt: '...' }
- POST /api/chat — proxy to OpenAI chat completions (if OPENAI_API_KEY configured). POST JSON { message: '...' }

OpenAI fallback
----------------
If all configured Gemini/Generative API endpoints fail (404/403/etc.), the server will automatically attempt to fall back to OpenAI when `OPENAI_API_KEY` is set. This provides a working backend for the frontend without requiring Gemini access.

To enable the fallback, set `OPENAI_API_KEY` in your environment or `.env` file. Example `.env`:
```
GEMINI_API_KEY=your_gemini_key_here
OPENAI_API_KEY=sk-...
```

Security
- Never commit `.env` to Git. Use environment variables or secret managers in production.
- If a key is exposed, rotate/revoke it immediately.
