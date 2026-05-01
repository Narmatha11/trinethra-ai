# Trinethra — Supervisor Feedback Analyzer

A web application that takes a supervisor transcript as input, runs it through a local LLM (Ollama), and produces a structured assessment draft for DeepThought's psychology interns to review and finalize.

**The tool does NOT replace intern judgment.** It produces a draft — the intern reviews, edits, and finalizes.

---

## Setup Instructions

### Prerequisites
- Node.js 18+
- [Ollama](https://ollama.com) installed and running

### Step 1: Install Ollama and pull a model

```bash
# macOS
brew install ollama

# Or download from https://ollama.com and install

# Pull the model (only needed once, ~2GB download)
ollama pull llama3.2

# Start Ollama (runs as background service after install)
ollama serve
```

### Step 2: Clone and install dependencies

```bash
git clone <your-repo-url>
cd trinethra

# Install backend dependencies
cd backend && npm install && cd ..

# Install frontend dependencies
cd frontend && npm install && cd ..
```

### Step 3: Start the backend

```bash
cd backend
node server.js
# Backend runs at http://localhost:3001
```

### Step 4: Start the frontend (new terminal)

```bash
cd frontend
npm start
# Frontend opens at http://localhost:3000
```

### Step 5: Test it

Open http://localhost:3000. Click one of the three sample transcript buttons on the left panel. Click **Run Analysis**. Wait 1-3 minutes. Review the output.

---

### Optional: Use a different Ollama model

```bash
# Use mistral instead of llama3.2
OLLAMA_MODEL=mistral node server.js

# Or pull a smaller model if hardware is limited
ollama pull phi3
OLLAMA_MODEL=phi3 node server.js
```

---

## Which Model I Used and Why

**Primary: `llama3.2` (3B parameters)**

Reasons:
1. **Fits on most laptops** — 3B model needs ~4GB RAM, runs on MacBook Pro M1/M2 without GPU
2. **Good instruction following** — reliably returns JSON structure when prompted correctly
3. **Fast enough** — 60-90 seconds per transcript on CPU, acceptable for the 10-minute workflow target
4. **Good reasoning** — handles the nuanced 6 vs 7 scoring distinction better than phi3

Alternative: `mistral` (7B) — better reasoning quality but needs 8GB+ RAM and takes 2-3 minutes.

---

## Architecture Overview

```
┌──────────────────────┐      HTTP      ┌──────────────────────┐      HTTP      ┌───────────────┐
│   React Frontend     │ ──────────→  │  Express Backend      │ ──────────→  │  Ollama API   │
│   localhost:3000     │              │  localhost:3001        │              │  localhost:   │
│                      │ ←──────────  │                       │ ←──────────  │  11434        │
│  - Input panel       │    JSON      │  POST /api/analyze    │    JSON      │               │
│  - Transcript area   │              │  GET  /api/health     │              │  llama3.2     │
│  - Analysis output   │              │  GET  /api/samples    │              │  (local)      │
└──────────────────────┘              └──────────────────────┘              └───────────────┘
```

The frontend is a React SPA with a CRA proxy routing `/api/*` requests to the Express backend. The backend builds a domain-rich prompt (rubric + KPIs + bias warnings embedded), sends it to Ollama's local `/api/generate` endpoint, parses the JSON response, and returns structured data to the frontend. No cloud APIs. No API keys. Everything runs locally.

---

## Design Challenges Tackled

### Challenge 1: One Prompt or Many? → **One prompt with embedded domain context**

I chose a single prompt over multiple chained calls for two reasons:
1. **Context coherence** — scoring, evidence, and gaps are interdependent. The model needs to see all of them together to reason correctly about the 6 vs 7 boundary.
2. **Speed** — a 10-minute workflow target can't afford 4-5 sequential LLM calls that each take 60-90 seconds.

The tradeoff: single prompts are harder to format correctly. I addressed this with a two-part prompt structure — first system context (rubric, KPIs, bias types), then the specific task with exact JSON schema. Temperature set to 0.1 for consistent output.

### Challenge 2: Structured Output Reliability → **Multi-strategy JSON extraction with retry**

LLMs don't always return clean JSON. My approach (in `backend/ollama.js`):

1. **Low temperature (0.1)** — reduces creative formatting choices
2. **Exact JSON schema in prompt** — field names and structure are spelled out
3. **4-strategy extraction** — direct parse → strip markdown fences → find `{...}` boundaries → fix trailing commas
4. **Auto-retry up to 2 times** on parse failure with the same prompt
5. **Partial result fallback** — if shape is mostly right but a field is missing, return what we have and flag the parse error in the UI

### Challenge 4: Showing Uncertainty → **Explicit confidence field + UI framing**

The prompt asks the model to return `confidence: high/medium/low` and `confidenceReason`. The UI displays these prominently on the score card. The entire output is labeled "AI Draft — Not a verdict" in a persistent disclaimer. The intern must actively engage with the analysis rather than passively accept it.

### Challenge 5: Gap Detection → **Prompt instructs explicit absence reasoning**

The prompt explicitly instructs: "check all 4 dimensions. Any dimension with NO evidence = gap." It then explains why each dimension matters (the 6 vs 7 boundary, the survivability test, the change management power dynamic). This makes gap detection a checklist task rather than pure absence reasoning — more reliable for smaller models.

---

## What I'd Improve With More Time

1. **Side-by-side transcript view** — intern sees the full transcript on the right, analysis on the left. Clicking a quote in the evidence section highlights the corresponding passage in the transcript. Currently there's no visual link between quotes and their source.

2. **Edit-in-place for scores** — intern can click the score, drag a slider to change it, and add a note explaining the override. This creates an audit trail and makes the "AI suggests, human decides" contract concrete rather than implicit.

3. **Streaming output** — currently the UI shows a spinner for 60-90 seconds. With streaming (`stream: true` in Ollama API), we could show the JSON being built in real time, making the wait feel productive.

4. **Prompt versioning** — store prompt versions in the DB with which transcripts they were run on, so the team can A/B test prompt improvements against known ground truth (the 3 sample transcripts have expected score ranges).

5. **Batch processing** — let an intern upload a folder of transcripts and run them overnight, waking up to a queue of drafts to review.

6. **Intern feedback loop** — when an intern changes a score or edits an interpretation, capture that edit as training signal. Over time, build a fine-tuned model that scores like an experienced DT assessor.

---

## Project Structure

```
trinethra/
├── backend/
│   ├── server.js       # Express API — 3 endpoints: /analyze, /health, /samples
│   ├── prompt.js       # Prompt builder — embeds rubric, KPIs, bias warnings, JSON schema
│   ├── ollama.js       # Ollama client — HTTP calls, JSON extraction, retry logic
│   └── package.json
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── App.jsx     # All UI components — input panel, analysis output, all section cards
│   │   ├── App.css     # Clean functional styling — no dependencies
│   │   └── index.js
│   └── package.json
├── data/
│   ├── rubric.json             # 1-10 rubric with all band/level definitions
│   └── sample-transcripts.json # 3 sample transcripts for testing
├── package.json        # Root — convenience scripts
└── README.md
```

---

## API Reference

### `POST /api/analyze`

```json
// Request
{
  "transcript": "string (required, 50-20000 chars)",
  "fellowName": "string (optional)",
  "supervisorName": "string (optional)",
  "tenureMonths": "number (optional)",
  "model": "string (optional, default: llama3.2)"
}

// Response
{
  "success": true,
  "analysis": {
    "score": { "value": 6, "label": "...", "band": "...", "justification": "...", "confidence": "medium", "confidenceReason": "..." },
    "supervisorBiasFlags": [{ "biasType": "...", "explanation": "..." }],
    "evidence": [{ "quote": "...", "signal": "positive|negative|neutral", "dimension": "...", "layer": "...", "interpretation": "..." }],
    "kpiMapping": [{ "kpi": "...", "kpiId": "...", "evidence": "...", "systemOrPersonal": "system|personal", "note": "..." }],
    "gaps": [{ "dimension": "...", "dimensionLabel": "...", "severity": "critical|moderate|minor", "detail": "..." }],
    "followUpQuestions": [{ "question": "...", "targetGap": "...", "lookingFor": "..." }],
    "survivabilityVerdict": "..."
  },
  "meta": {
    "model": "llama3.2",
    "attempts": 1,
    "elapsedSeconds": 87.3,
    "parseError": null,
    "fellowName": "...",
    "supervisorName": "..."
  }
}
```

### `GET /api/health`
Returns Ollama status and available models.

### `GET /api/samples`
Returns the 3 sample transcripts (without scoring notes).

---

## AI Usage

This project was built with **Claude (Anthropic)** for coding assistance. Specifically:

- **Prompt engineering** — Claude helped structure the system context and reason about which domain knowledge to include
- **React component structure** — component decomposition and prop design
- **JSON parsing fallback strategies** — the 4-strategy extraction in `ollama.js`

All product decisions (one prompt vs many, what to show in the UI, information hierarchy) and debugging were done manually. The code was reviewed and understood before submission.
