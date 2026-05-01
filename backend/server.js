// server.js — Express backend for Trinethra Supervisor Feedback Analyzer

const express = require('express');
const cors = require('cors');
const { runAnalysis, checkOllamaHealth } = require('./ollama');
const { buildAnalysisPrompt } = require('./prompt');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: ['http://localhost:3000', 'http://127.0.0.1:3000'] }));
app.use(express.json({ limit: '50kb' })); // transcripts are text, 50kb is plenty

// ── Health check ──────────────────────────────────────────────────────────────

app.get('/api/health', async (req, res) => {
  const ollama = await checkOllamaHealth();
  res.json({
    server: 'ok',
    ollama: ollama.running ? 'ok' : 'not running',
    availableModels: ollama.models,
    defaultModel: process.env.OLLAMA_MODEL || 'llama3.2',
    timestamp: new Date().toISOString()
  });
});

// ── Main analysis endpoint ─────────────────────────────────────────────────────

app.post('/api/analyze', async (req, res) => {
  const { transcript, fellowName, supervisorName, tenureMonths, model } = req.body;

  // Input validation
  if (!transcript || typeof transcript !== 'string') {
    return res.status(400).json({ error: 'transcript is required and must be a string' });
  }
  if (transcript.trim().length < 50) {
    return res.status(400).json({ error: 'Transcript is too short to analyze (minimum 50 characters)' });
  }
  if (transcript.length > 20000) {
    return res.status(400).json({ error: 'Transcript too long (maximum 20,000 characters)' });
  }

  const startTime = Date.now();
  console.log(`[${new Date().toISOString()}] Analysis started for: ${fellowName || 'Unknown Fellow'}`);

  try {
    // Build the prompt with all domain context embedded
    const prompt = buildAnalysisPrompt(
      transcript.trim(),
      fellowName || 'the Fellow',
      supervisorName || 'the supervisor',
      tenureMonths || 'unknown'
    );

    // Call Ollama with retry logic
    const result = await runAnalysis(prompt, model);

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[${new Date().toISOString()}] Analysis done in ${elapsed}s (${result.attempts} attempt(s), model: ${result.model})`);

    // Return structured response
    res.json({
      success: true,
      analysis: result.analysis,
      meta: {
        model: result.model,
        attempts: result.attempts,
        parseError: result.parseError,
        elapsedSeconds: parseFloat(elapsed),
        fellowName: fellowName || 'Unknown Fellow',
        supervisorName: supervisorName || 'Unknown Supervisor',
        tenureMonths: tenureMonths || null
      }
    });

  } catch (err) {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.error(`[${new Date().toISOString()}] Analysis failed after ${elapsed}s:`, err.message);

    // Check if it's an Ollama connectivity issue
    const ollamaHealth = await checkOllamaHealth();
    if (!ollamaHealth.running) {
      return res.status(503).json({
        error: 'Ollama is not running. Start it with: ollama serve',
        detail: 'Make sure Ollama is installed and running at http://localhost:11434'
      });
    }

    res.status(500).json({
      error: 'Analysis failed',
      detail: err.message
    });
  }
});

// ── Sample transcripts endpoint ───────────────────────────────────────────────

app.get('/api/samples', (req, res) => {
  try {
    const samples = require('../data/sample-transcripts.json');
    // Return metadata + transcript text, not scoring notes (those are internal)
    const sanitized = samples.transcripts.map(t => ({
      id: t.id,
      fellowName: t.fellow.name,
      fellowTenure: t.fellow.tenure,
      supervisorName: t.supervisor.name,
      supervisorRole: t.supervisor.role,
      companyName: t.company.name,
      companyIndustry: t.company.industry,
      transcript: t.transcript,
      tenureMonths: parseInt(t.fellow.tenure)
    }));
    res.json({ samples: sanitized });
  } catch (err) {
    res.status(500).json({ error: 'Could not load sample transcripts' });
  }
});

// ── Error handler ─────────────────────────────────────────────────────────────

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\nTrinethra Backend running at http://localhost:${PORT}`);
  console.log(`  POST /api/analyze    — run analysis on a transcript`);
  console.log(`  GET  /api/health     — check Ollama status`);
  console.log(`  GET  /api/samples    — load sample transcripts`);
  console.log(`\nModel: ${process.env.OLLAMA_MODEL || 'llama3.2'} (set OLLAMA_MODEL env to change)\n`);
});

module.exports = app;
