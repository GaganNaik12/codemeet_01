import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(".")); // serve bot.html and other files

// Simple request logger to help debug client requests (method + URL)
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Lazy OpenAI client: only instantiate if an API key is present. This prevents
// the server from crashing at startup when the environment variable is not set.
let openai = null;
function getOpenAI() {
  if (openai) return openai;
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    throw new Error('OPENAI_API_KEY not configured');
  }
  openai = new OpenAI({ apiKey: key });
  return openai;
}

app.post("/api/chat", async (req, res) => {
  try {
    const { message } = req.body;
    let client;
    try {
      client = getOpenAI();
    } catch (err) {
      console.error('OpenAI init error', err.message || err);
      // If developer requested mock mode, return a safe canned reply so frontend can be tested.
      if (process.env.DEV_MOCK === 'true') {
        console.log('DEV_MOCK enabled: returning mock OpenAI reply');
        return res.json({ reply: `Mock OpenAI reply: I received your message: "${String(message).slice(0,200)}"` });
      }
      return res.status(500).json({ reply: 'OPENAI_API_KEY not configured on server' });
    }

    const completion = await client.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [{ role: "user", content: message }],
    });

    const reply = completion.choices[0].message.content;
    res.json({ reply });
  } catch (err) {
    console.error(err);
    res.status(500).json({ reply: "Server error. Please check API connection." });
  }
});

// Proxy endpoint for Gemini / Google Generative API
// Usage: set GEMINI_API_KEY in environment (do NOT commit this key).
// The client should POST { prompt: '...' } to /api/gemini and the server will
// call the Gemini/Generative API using the server-side key and return { text }.
app.post('/api/gemini', async (req, res) => {
  try {
    const { prompt } = req.body || {};
    if (!prompt) return res.status(400).json({ error: 'Missing prompt' });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      if (process.env.DEV_MOCK === 'true') {
        console.log('DEV_MOCK enabled: returning mock Gemini reply');
        return res.json({ text: `Mock Gemini reply: I received your prompt: "${String(prompt).slice(0,200)}"` });
      }
      return res.status(500).json({ error: 'GEMINI_API_KEY not configured on server' });
    }

    // NOTE: Google/Generative API endpoints and response shapes may change.
    // This snippet uses a commonly used generate endpoint - update model name if needed.
    // Try one or more candidate endpoints for the Generative/Gemini API. Some projects
    // or SDK versions may use slightly different base paths (v1beta2, v1, etc.).
    const candidateUrls = [
      // Older host (some samples used this)
      'https://generative.googleapis.com/v1beta2/models/text-bison-001:generate',
      'https://generative.googleapis.com/v1/models/text-bison-001:generate',
      // Current Google Generative Language host
      'https://generativelanguage.googleapis.com/v1beta2/models/text-bison-001:generate',
      'https://generativelanguage.googleapis.com/v1/models/text-bison-001:generate'
    ];

    const body = {
      prompt: { text: String(prompt) },
      temperature: 0.2,
      maxOutputTokens: 512
    };

    console.log('Calling Gemini API for prompt (truncated):', String(prompt).slice(0,200));

    let lastResponse = null;
    let data = null;
    // Helper to guess if the provided GEMINI_API_KEY looks like an API key (vs an OAuth access token)
    function looksLikeApiKey(key) {
      if (!key || typeof key !== 'string') return false;
      // Google API keys often start with 'AIza' but this is not guaranteed.
      return key.startsWith('AIza') || key.length < 64;
    }

    for (const url of candidateUrls) {
      try {
        console.log('Attempting Generative API URL:', url);
        // First try: Authorization: Bearer <apiKey> (works if apiKey is an OAuth access token)
        let r = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          body: JSON.stringify(body)
        });

        lastResponse = r;
        let text = await r.text();
        // Try to parse JSON when possible
        try { data = JSON.parse(text); } catch (e) { data = text; }

        if (r.ok) {
          // success — stop trying further endpoints
          console.log('Generative API call succeeded via', url);
          break;
        } else if (r.status === 404) {
          // Not found — try next candidate
          console.warn('Generative API returned 404 for', url, '- trying next candidate if available');
          data = { errorText: text };
          // continue to next candidate
          continue;
        } else {
          // Non-404 error (e.g. 401, 403, 500) — if it's an auth/404 error and the key looks like a simple API key,
          // attempt the same request using ?key=API_KEY (some Google endpoints accept API keys as query param).
          console.warn('Generative API returned', r.status, 'for', url);
          if ((r.status === 401 || r.status === 403 || r.status === 404) && looksLikeApiKey(apiKey)) {
            try {
              const urlWithKey = url + (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(apiKey);
              console.log('Retrying using API key query param at', urlWithKey);
              r = await fetch(urlWithKey, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
              });
              lastResponse = r;
              text = await r.text();
              try { data = JSON.parse(text); } catch (e) { data = text; }
              if (r.ok) {
                console.log('Generative API call succeeded via', urlWithKey);
                break;
              }
            } catch (retryErr) {
              console.error('Retry with API key failed', retryErr);
            }
          }

          // If we get here the retry didn't succeed (or we didn't attempt it) — return details
          console.error('Generative API error', r.status, text);
          return res.status(502).json({ error: 'Gemini API error', status: r.status, details: text });
        }
      } catch (fetchErr) {
        console.error('Network/Fetch error calling Generative API at', url, fetchErr);
        // try next candidate if available
        lastResponse = { status: 0 };
        data = { errorText: String(fetchErr) };
        continue;
      }
    }

    if (!lastResponse) {
      // No candidate returned anything useful. Try OpenAI fallback if available.
      if (process.env.OPENAI_API_KEY) {
        try {
          console.log('No Gemini endpoint responded; falling back to OpenAI');
          const client = getOpenAI();
          const completion = await client.chat.completions.create({
            model: 'gpt-3.5-turbo',
            messages: [{ role: 'user', content: String(prompt) }],
          });
          const reply = completion.choices && completion.choices[0] && completion.choices[0].message && completion.choices[0].message.content;
          return res.json({ text: reply || 'OpenAI returned empty response' });
        } catch (openaiErr) {
          console.error('OpenAI fallback error', openaiErr);
          return res.status(502).json({ error: 'Gemini API error', details: 'No response from candidates and OpenAI fallback failed' });
        }
      }
      return res.status(502).json({ error: 'Gemini API error', details: 'No response from any candidate endpoint' });
    }

    if (!lastResponse.ok) {
      // If we exhausted candidates and none succeeded, include the last response details
      const details = typeof data === 'string' ? data : JSON.stringify(data);
      // Try OpenAI fallback when configured
      if (process.env.OPENAI_API_KEY) {
        try {
          console.log('Gemini candidates failed; falling back to OpenAI');
          const client = getOpenAI();
          const completion = await client.chat.completions.create({
            model: 'gpt-3.5-turbo',
            messages: [{ role: 'user', content: String(prompt) }],
          });
          const reply = completion.choices && completion.choices[0] && completion.choices[0].message && completion.choices[0].message.content;
          return res.json({ text: reply || 'OpenAI returned empty response' });
        } catch (openaiErr) {
          console.error('OpenAI fallback error', openaiErr);
          return res.status(502).json({ error: 'Gemini API error', status: lastResponse.status, details });
        }
      }
      return res.status(502).json({ error: 'Gemini API error', status: lastResponse.status, details });
    }

    // `data` should now hold the parsed response body from a successful call

    // Attempt to extract a human readable reply from common response shapes
    let assistantText = '';
    if (data.candidates && data.candidates[0]) {
      const cand = data.candidates[0];
      if (Array.isArray(cand.content)) {
        assistantText = cand.content.map(c => c.text || c).join('');
      } else if (cand.outputText) {
        assistantText = cand.outputText;
      } else {
        assistantText = JSON.stringify(cand);
      }
    } else if (data.output && Array.isArray(data.output) && data.output[0] && Array.isArray(data.output[0].content)) {
      assistantText = data.output[0].content.map(c => c.text || '').join('');
    } else {
      assistantText = JSON.stringify(data);
    }

    res.json({ text: assistantText });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Lightweight health check / ping used by clients to determine server/API availability
app.get('/api/ping', (req, res) => {
  try {
    const hasGeminiKey = !!process.env.GEMINI_API_KEY;
    return res.json({ status: 'ok', geminiConfigured: hasGeminiKey });
  } catch (err) {
    console.error('Ping handler error', err);
    return res.status(500).json({ status: 'error' });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`✅ Chatbot server listening on http://localhost:${port}`);
  console.log(`  - OPENAI_API_KEY configured: ${!!process.env.OPENAI_API_KEY}`);
  console.log(`  - GEMINI_API_KEY configured: ${!!process.env.GEMINI_API_KEY}`);
});