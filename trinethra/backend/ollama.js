// ollama.js — handles all communication with the local Ollama instance
// Includes retry logic and robust JSON parsing for unreliable LLM output

const OLLAMA_BASE_URL = 'http://localhost:11434';
const DEFAULT_MODEL = 'llama3.2'; // override via OLLAMA_MODEL env var
const MAX_RETRIES = 2;

/**
 * Call Ollama's /api/generate endpoint.
 * Returns raw text response from the model.
 */
async function callOllama(prompt, model) {
  const targetModel = model || process.env.OLLAMA_MODEL || DEFAULT_MODEL;

  const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: targetModel,
      prompt: prompt,
      stream: false,
      options: {
        temperature: 0.1,      // low temp for consistent structured output
        top_p: 0.9,
        num_predict: 4096,     // enough tokens for full JSON
      }
    }),
    signal: AbortSignal.timeout(180000) // 3 min timeout for slower machines
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Ollama API error ${response.status}: ${text}`);
  }

  const data = await response.json();
  return { text: data.response, model: targetModel };
}

/**
 * Try to extract valid JSON from potentially messy LLM output.
 * Strategy:
 * 1. Try direct JSON.parse on the whole response
 * 2. Try to extract JSON between first { and last }
 * 3. Try to strip markdown code fences and parse
 * 4. Return null if all fail
 */
function extractJSON(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;

  const text = rawText.trim();

  // Strategy 1: direct parse
  try {
    return JSON.parse(text);
  } catch (_) {}

  // Strategy 2: strip markdown code fences (```json ... ```)
  const stripped = text
    .replace(/^```(?:json)?\s*/m, '')
    .replace(/\s*```\s*$/m, '')
    .trim();
  try {
    return JSON.parse(stripped);
  } catch (_) {}

  // Strategy 3: find the outermost JSON object
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(text.slice(firstBrace, lastBrace + 1));
    } catch (_) {}
  }

  // Strategy 4: try to fix common JSON issues (trailing commas, single quotes)
  try {
    const fixed = text
      .slice(firstBrace, lastBrace + 1)
      .replace(/,\s*([}\]])/g, '$1')      // trailing commas
      .replace(/'/g, '"')                   // single → double quotes
      .replace(/\n/g, ' ');
    return JSON.parse(fixed);
  } catch (_) {}

  return null; // all strategies failed
}

/**
 * Validate that the parsed JSON has the required top-level fields.
 * Returns { valid: bool, missingFields: [] }
 */
function validateAnalysisShape(parsed) {
  const required = ['score', 'evidence', 'kpiMapping', 'gaps', 'followUpQuestions'];
  const missing = required.filter(f => !(f in parsed));
  return { valid: missing.length === 0, missingFields: missing };
}

/**
 * Run the analysis prompt against Ollama with retry on JSON parse failure.
 * Returns { analysis, rawText, model, attempts, parseError }
 */
async function runAnalysis(prompt, model) {
  let lastRawText = '';
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
    try {
      const { text, model: usedModel } = await callOllama(prompt, model);
      lastRawText = text;

      const parsed = extractJSON(text);

      if (!parsed) {
        lastError = 'Could not extract valid JSON from model output';
        if (attempt <= MAX_RETRIES) {
          console.log(`Attempt ${attempt}: JSON extraction failed, retrying...`);
          continue;
        }
        break;
      }

      const { valid, missingFields } = validateAnalysisShape(parsed);
      if (!valid) {
        lastError = `Missing required fields: ${missingFields.join(', ')}`;
        if (attempt <= MAX_RETRIES) {
          console.log(`Attempt ${attempt}: Invalid shape (${lastError}), retrying...`);
          continue;
        }
        // Return partial result rather than nothing
        return {
          analysis: parsed,
          rawText: text,
          model: usedModel,
          attempts: attempt,
          parseError: `Partial result — missing: ${missingFields.join(', ')}`
        };
      }

      return {
        analysis: parsed,
        rawText: text,
        model: usedModel,
        attempts: attempt,
        parseError: null
      };

    } catch (err) {
      lastError = err.message;
      if (attempt <= MAX_RETRIES) {
        console.log(`Attempt ${attempt}: Error — ${err.message}, retrying...`);
        await new Promise(r => setTimeout(r, 1000)); // wait 1s before retry
        continue;
      }
    }
  }

  throw new Error(`Analysis failed after ${MAX_RETRIES + 1} attempts. Last error: ${lastError}`);
}

/**
 * Check if Ollama is running and which models are available.
 */
async function checkOllamaHealth() {
  try {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return { running: false, models: [] };
    const data = await response.json();
    const models = (data.models || []).map(m => m.name);
    return { running: true, models };
  } catch (_) {
    return { running: false, models: [] };
  }
}

module.exports = { runAnalysis, checkOllamaHealth, extractJSON };
