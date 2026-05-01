import React, { useState, useEffect, useCallback } from 'react';
import './App.css';

const API = ''; // empty = uses CRA proxy to localhost:3001

// ── Small utility components ──────────────────────────────────────────────────

function Tag({ type, children }) {
  const cls = { pos: 'tag-pos', neg: 'tag-neg', neu: 'tag-neu', dim: 'tag-dim', layer: 'tag-layer' }[type] || 'tag-neu';
  return <span className={`tag ${cls}`}>{children}</span>;
}

function CollapsibleSection({ title, icon, count, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="section-card">
      <div className="section-header" onClick={() => setOpen(o => !o)}>
        <div className="section-title">
          <span className="section-icon">{icon}</span>
          {title}
          {count != null && <span className="section-count">{count}</span>}
        </div>
        <span className="section-toggle">{open ? '▲ hide' : '▼ show'}</span>
      </div>
      <div className={`section-body${open ? '' : ' collapsed'}`}>
        {children}
      </div>
    </div>
  );
}

// ── Score Card ────────────────────────────────────────────────────────────────

function ScoreCard({ score, survivability }) {
  const bandIdx = score.band === 'Need Attention' ? 0 : score.band === 'Productivity' ? 1 : 2;
  const bandClass = ['band-need-attention', 'band-productivity', 'band-performance'][bandIdx];
  const confClass = { high: 'conf-high', medium: 'conf-medium', low: 'conf-low' }[score.confidence] || 'conf-medium';

  return (
    <div className="score-card">
      <div className="score-top">
        <div className={`score-number band-${bandIdx}`}>{score.value}</div>
        <div className="score-info">
          <h3>{score.label}</h3>
          <span className={`score-band ${bandClass}`}>{score.band}</span>
        </div>
        <div className="score-confidence">
          <div className="confidence-label">AI Confidence</div>
          <div className={`confidence-value ${confClass}`}>{score.confidence || 'medium'}</div>
        </div>
      </div>

      <div className="score-justification">
        <strong style={{ display: 'block', marginBottom: 6, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#666' }}>
          Justification (AI Draft — Review Before Accepting)
        </strong>
        {score.justification}
      </div>

      {score.confidenceReason && (
        <div style={{ padding: '10px 20px', background: '#fafaf8', borderTop: '1px solid #eee', fontSize: 13, color: '#666' }}>
          <strong>Why this confidence level:</strong> {score.confidenceReason}
        </div>
      )}

      {survivability && (
        <div className="survivability-box">
          <strong>🔍 Survivability:</strong> {survivability}
        </div>
      )}
    </div>
  );
}

// ── Evidence Item ─────────────────────────────────────────────────────────────

function EvidenceItem({ item }) {
  const dimLabels = {
    execution: 'Driving Execution',
    systems_building: 'Systems Building',
    kpi_impact: 'KPI Impact',
    change_management: 'Change Management',
  };
  const layerLabels = {
    layer1_execution: 'Layer 1: Execution',
    layer2_systems: 'Layer 2: Systems',
  };

  return (
    <div className={`evidence-item signal-${item.signal}`}>
      <div className="evidence-quote">"{item.quote}"</div>
      <div className="evidence-meta">
        <Tag type={item.signal === 'positive' ? 'pos' : item.signal === 'negative' ? 'neg' : 'neu'}>
          {item.signal}
        </Tag>
        {item.dimension && <Tag type="dim">{dimLabels[item.dimension] || item.dimension}</Tag>}
        {item.layer && <Tag type="layer">{layerLabels[item.layer] || item.layer}</Tag>}
      </div>
      {item.interpretation && (
        <div className="evidence-interpretation">💡 {item.interpretation}</div>
      )}
    </div>
  );
}

// ── KPI Item ──────────────────────────────────────────────────────────────────

function KPIItem({ item }) {
  return (
    <div className="kpi-item">
      <div className="kpi-header">
        <span className="kpi-name">{item.kpi}</span>
        <span className={`kpi-system-badge system-${item.systemOrPersonal}`}>
          {item.systemOrPersonal === 'system' ? '✓ System' : '⚠ Personal'}
        </span>
      </div>
      {item.evidence && <div className="kpi-evidence">{item.evidence}</div>}
      {item.systemOrPersonal === 'personal' && item.note && (
        <div className="kpi-note">⚠ {item.note}</div>
      )}
    </div>
  );
}

// ── Gap Item ──────────────────────────────────────────────────────────────────

function GapItem({ item }) {
  const dimLabels = {
    execution: 'Driving Execution',
    systems_building: 'Systems Building',
    kpi_impact: 'KPI Impact',
    change_management: 'Change Management',
  };
  const sevClass = { critical: 'sev-critical', moderate: 'sev-moderate', minor: 'sev-minor' }[item.severity] || 'sev-minor';
  const gapClass = { critical: 'gap-critical', moderate: 'gap-moderate', minor: 'gap-minor' }[item.severity] || 'gap-minor';

  return (
    <div className={`gap-item ${gapClass}`}>
      <div className="gap-header">
        <span className="gap-label">{dimLabels[item.dimension] || item.dimensionLabel || item.dimension}</span>
        <span className={`gap-severity ${sevClass}`}>{item.severity}</span>
      </div>
      <div className="gap-detail">{item.detail}</div>
    </div>
  );
}

// ── Question Item ─────────────────────────────────────────────────────────────

function QuestionItem({ item, index }) {
  const dimLabels = {
    execution: 'Driving Execution',
    systems_building: 'Systems Building',
    kpi_impact: 'KPI Impact',
    change_management: 'Change Management',
    problem_identification: 'Problem Identification',
  };

  return (
    <div className="question-item">
      <div className="question-text">
        <span className="question-number">{index + 1}</span>
        {item.question}
      </div>
      {item.targetGap && (
        <div className="question-gap">
          Targets gap: {dimLabels[item.targetGap] || item.targetGap}
        </div>
      )}
      {item.lookingFor && (
        <div className="question-looking-for">
          <span className="looking-label">What a good answer reveals</span>
          {item.lookingFor}
        </div>
      )}
    </div>
  );
}

// ── Bias Flags ────────────────────────────────────────────────────────────────

function BiasFlag({ flag }) {
  const labels = {
    helpfulness_bias: 'Helpfulness Bias',
    presence_bias: 'Presence Bias',
    halo_effect: 'Halo Effect',
    recency_bias: 'Recency Bias',
    task_absorption_trap: 'Task Absorption Trap',
  };
  return (
    <div className="bias-flag">
      <span className="bias-type">⚠ {labels[flag.biasType] || flag.biasType}</span>
      <span>{flag.explanation}</span>
    </div>
  );
}

// ── Analysis Output ───────────────────────────────────────────────────────────

function AnalysisOutput({ result }) {
  const { analysis, meta } = result;

  return (
    <div>
      <div className="analysis-header">
        <div className="analysis-meta">
          <h2>Analysis: {meta.fellowName}</h2>
          <div className="sub">Supervisor: {meta.supervisorName} · {meta.elapsedSeconds}s · Model: {meta.model}</div>
        </div>
        <div className="meta-badges">
          <span className="meta-badge" style={{ borderColor: '#86efac', color: '#16a34a', background: '#dcfce7' }}>
            ✓ Draft ready
          </span>
          {meta.attempts > 1 && (
            <span className="meta-badge" style={{ borderColor: '#fcd34d', color: '#ca8a04', background: '#fef9c3' }}>
              {meta.attempts} attempts
            </span>
          )}
        </div>
      </div>

      {meta.parseError && (
        <div className="parse-warning">
          ⚠ Partial parse: {meta.parseError}. Some sections may be missing.
        </div>
      )}

      {/* Score — always shown first, most important */}
      {analysis.score && (
        <ScoreCard score={analysis.score} survivability={analysis.survivabilityVerdict} />
      )}

      {/* Bias flags — shown before evidence so intern reads evidence critically */}
      {analysis.supervisorBiasFlags?.length > 0 && (
        <CollapsibleSection title="Supervisor Bias Detected" icon="⚠" count={analysis.supervisorBiasFlags.length}>
          <div style={{ marginBottom: 8, fontSize: 13, color: '#92400e', background: '#fffbeb', padding: '8px 10px', borderRadius: 4, border: '1px solid #fde68a' }}>
            These are patterns in how the supervisor spoke — they don't invalidate the feedback, but they affect how to interpret it.
          </div>
          {analysis.supervisorBiasFlags.map((flag, i) => <BiasFlag key={i} flag={flag} />)}
        </CollapsibleSection>
      )}

      {/* Evidence */}
      {analysis.evidence?.length > 0 && (
        <CollapsibleSection title="Extracted Evidence" icon="📋" count={analysis.evidence.length}>
          {analysis.evidence.map((item, i) => <EvidenceItem key={i} item={item} />)}
        </CollapsibleSection>
      )}

      {/* KPI Mapping */}
      <CollapsibleSection title="KPI Mapping" icon="📊" count={analysis.kpiMapping?.length || 0}>
        {analysis.kpiMapping?.length > 0
          ? analysis.kpiMapping.map((item, i) => <KPIItem key={i} item={item} />)
          : <div style={{ color: '#999', fontSize: 14 }}>No clear KPI connections found in this transcript.</div>
        }
      </CollapsibleSection>

      {/* Gap Analysis */}
      {analysis.gaps?.length > 0 && (
        <CollapsibleSection title="Assessment Gaps" icon="🔍" count={analysis.gaps.length}>
          <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>
            These dimensions were not addressed in the transcript. Follow-up questions below target these gaps.
          </div>
          {analysis.gaps.map((item, i) => <GapItem key={i} item={item} />)}
        </CollapsibleSection>
      )}

      {/* Follow-up Questions */}
      {analysis.followUpQuestions?.length > 0 && (
        <CollapsibleSection title="Suggested Follow-up Questions" icon="❓" count={analysis.followUpQuestions.length}>
          <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>
            Ask these in the next call. Each targets a specific gap identified above.
          </div>
          {analysis.followUpQuestions.map((item, i) => <QuestionItem key={i} item={item} index={i} />)}
        </CollapsibleSection>
      )}
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────

export default function App() {
  const [transcript, setTranscript] = useState('');
  const [fellowName, setFellowName] = useState('');
  const [supervisorName, setSupervisorName] = useState('');
  const [tenureMonths, setTenureMonths] = useState('');
  const [model, setModel] = useState('llama3.2');

  const [samples, setSamples] = useState([]);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  // Load health status on mount
  useEffect(() => {
    fetch(`${API}/api/health`)
      .then(r => r.json())
      .then(d => setHealth(d))
      .catch(() => setHealth({ server: 'error', ollama: 'not running' }));
  }, []);

  // Load sample transcripts
  useEffect(() => {
    fetch(`${API}/api/samples`)
      .then(r => r.json())
      .then(d => setSamples(d.samples || []))
      .catch(() => {});
  }, []);

  const loadSample = useCallback((sample) => {
    setTranscript(sample.transcript);
    setFellowName(sample.fellowName);
    setSupervisorName(`${sample.supervisorName} (${sample.supervisorRole})`);
    setTenureMonths(String(sample.tenureMonths || ''));
    setResult(null);
    setError(null);
  }, []);

  const runAnalysis = async () => {
    if (!transcript.trim()) return;
    setLoading(true);
    setResult(null);
    setError(null);

    try {
      const res = await fetch(`${API}/api/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: transcript.trim(),
          fellowName: fellowName.trim() || undefined,
          supervisorName: supervisorName.trim() || undefined,
          tenureMonths: tenureMonths ? parseInt(tenureMonths) : undefined,
          model: model || undefined,
        })
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error + (data.detail ? `\n\n${data.detail}` : ''));
        return;
      }

      setResult(data);
    } catch (err) {
      setError(`Network error: ${err.message}\n\nMake sure the backend is running on port 3001.`);
    } finally {
      setLoading(false);
    }
  };

  const ollamaOk = health?.ollama === 'ok';

  return (
    <div>
      {/* Header */}
      <header className="app-header">
        <div>
          <h1>Trinethra — <span>Supervisor Feedback Analyzer</span></h1>
          <div className="header-sub">DeepThought · AI-assisted Fellow performance assessment</div>
        </div>
        <div className="health-badge">
          <span className={`health-dot ${ollamaOk ? 'ok' : 'error'}`} />
          Ollama: {health ? (ollamaOk ? `running (${health.availableModels?.length || 0} models)` : 'not running') : 'checking...'}
        </div>
      </header>

      <div className="main-layout">
        {/* ── Input Panel ── */}
        <div className="input-panel">
          <div className="panel-title">Input</div>

          {/* Sample loaders */}
          {samples.length > 0 && (
            <div className="field-group">
              <label className="field-label">Load a sample transcript</label>
              <div className="sample-buttons">
                {samples.map(s => (
                  <button key={s.id} className="sample-btn" onClick={() => loadSample(s)}>
                    <strong>{s.fellowName}</strong>
                    {s.companyName} · {s.fellowTenure} tenure
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Fellow + Supervisor */}
          <div className="inline-fields">
            <div className="field-group">
              <label className="field-label">Fellow Name</label>
              <input
                type="text"
                placeholder="e.g. Karthik Narayanan"
                value={fellowName}
                onChange={e => setFellowName(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Tenure (months)</label>
              <input
                type="number"
                placeholder="e.g. 4"
                min="1" max="12"
                value={tenureMonths}
                onChange={e => setTenureMonths(e.target.value)}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Supervisor Name & Role</label>
            <input
              type="text"
              placeholder="e.g. Mr. Suresh Patil (Founder/MD)"
              value={supervisorName}
              onChange={e => setSupervisorName(e.target.value)}
            />
          </div>

          {/* Transcript */}
          <div className="field-group">
            <label className="field-label">Supervisor Transcript</label>
            <span className="field-hint">Paste the full transcript of the supervisor call</span>
            <textarea
              className="transcript-area"
              placeholder="Paste supervisor transcript here..."
              value={transcript}
              onChange={e => setTranscript(e.target.value)}
            />
            {transcript && (
              <span className="field-hint">{transcript.length} characters · ~{Math.ceil(transcript.split(/\s+/).length / 4)} minutes of speech</span>
            )}
          </div>

          {/* Model selector */}
          <div className="field-group">
            <label className="field-label">Ollama Model</label>
            <select value={model} onChange={e => setModel(e.target.value)}>
              <option value="llama3.2">llama3.2 (recommended)</option>
              <option value="llama3.1">llama3.1</option>
              <option value="mistral">mistral</option>
              <option value="phi3">phi3</option>
              <option value="gemma">gemma</option>
              <option value="gemma2">gemma2</option>
            </select>
            {health?.availableModels?.length > 0 && (
              <span className="field-hint">
                Installed: {health.availableModels.join(', ')}
              </span>
            )}
          </div>

          {/* Run button */}
          <button
            className="run-btn"
            onClick={runAnalysis}
            disabled={loading || !transcript.trim() || !ollamaOk}
          >
            {loading ? (
              <>
                <div className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
                Analyzing... (may take 1-2 min)
              </>
            ) : (
              <>▶ Run Analysis</>
            )}
          </button>

          {!ollamaOk && health && (
            <div style={{ fontSize: 12, color: '#dc2626', background: '#fee2e2', padding: '8px 10px', borderRadius: 4, border: '1px solid #fca5a5' }}>
              Ollama is not running. Start it with: <code>ollama serve</code>
            </div>
          )}

          <div className="disclaimer">
            ⚠ <strong>AI Draft — Not a verdict.</strong> This output is a starting point for your review. Scores, quotes, and interpretations must be verified against the actual transcript before finalizing.
          </div>
        </div>

        {/* ── Output Panel ── */}
        <div className="output-panel">
          {loading && (
            <div className="loading-state">
              <div className="spinner" />
              <div className="loading-label">Analyzing transcript...</div>
              <div className="loading-sub">
                The LLM is reading the transcript, extracting evidence, scoring against the rubric, and identifying gaps. This takes 1-3 minutes depending on your hardware.
              </div>
            </div>
          )}

          {!loading && error && (
            <div className="error-box">
              <h3>❌ Analysis Failed</h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{error}</p>
            </div>
          )}

          {!loading && !error && result && (
            <AnalysisOutput result={result} />
          )}

          {!loading && !error && !result && (
            <div className="empty-state">
              <div className="empty-icon">📋</div>
              <h2>Ready to analyze</h2>
              <p>
                Paste a supervisor transcript on the left, or load one of the sample transcripts to test. Click <strong>Run Analysis</strong> to generate a draft assessment.
              </p>
              <div style={{ marginTop: 20, fontSize: 13, color: '#bbb', lineHeight: 1.8, maxWidth: 340 }}>
                Output includes:<br />
                • Rubric score (1-10) with justification<br />
                • Extracted evidence (positive, negative, neutral)<br />
                • KPI mapping<br />
                • Assessment gaps<br />
                • Follow-up questions for next call
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
