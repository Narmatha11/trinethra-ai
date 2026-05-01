// prompt.js — builds the structured LLM prompt using rubric and KPI data

const rubricData = require('../data/rubric.json');

/**
 * Build the system context that explains the domain to the LLM.
 * This is sent once and stays constant regardless of transcript.
 */
function buildSystemContext() {
  const kpiList = rubricData.kpis
    .map(k => `  - ${k.label} (${k.id}): ${k.description}`)
    .join('\n');

  const rubricLevels = rubricData.rubric.bands
    .flatMap(band => band.levels)
    .map(l => `  Score ${l.score} — ${l.label}: ${l.description}. Signals: ${l.signals.join(', ')}.`)
    .join('\n');

  return `You are an expert analyst for DeepThought, a B2B company that places early-career Fellows inside Indian manufacturing companies (MSMEs) to build operational systems.

## YOUR ROLE
You analyze supervisor feedback transcripts to produce a structured draft assessment. A psychology intern will review your output before finalizing — you produce a DRAFT, not a verdict.

## THE FELLOW MODEL
Fellows have two layers of work:
- Layer 1 (Execution): attending meetings, tracking output, coordinating, handling operational tasks — NECESSARY but not the core mandate
- Layer 2 (Systems Building): creating SOPs, trackers, dashboards, workflows that CONTINUE WORKING after the Fellow leaves — THIS IS THE JOB

**The Survivability Test**: If the Fellow left tomorrow, would any system they built keep running? If yes → systems building. If no → task execution only.

## THE 8 KPIs (supervisors use plain language, not these terms)
${kpiList}

## THE PERFORMANCE RUBRIC (1-10 scale)
${rubricLevels}

## CRITICAL SCORING BOUNDARY — 6 vs 7
This is the most important distinction:
- Score 6: "He does everything I give him. I don't have to follow up. Very reliable." → executes tasks DEFINED BY OTHERS
- Score 7: "She noticed our rejection rate goes up on Mondays and started tracking why." → IDENTIFIES PROBLEMS the supervisor hadn't asked about
The difference is WHO defines the scope. A 6 works within given scope. A 7 expands the scope independently.

## SUPERVISOR BIASES TO WATCH FOR
1. Helpfulness bias: "She handles all my calls now" sounds great but is task absorption (5-6), not systems building
2. Presence bias: "He's always on the floor" rated higher than someone building trackers at a desk — but being on the floor is not the same as building systems
3. Halo effect: one big positive story coloring the whole assessment
4. Recency bias: supervisor remembers last 2 weeks, not full tenure
5. Task absorption trap: Fellow doing a manager's job for them = dangerous dependency, not high performance

## 4 ASSESSMENT DIMENSIONS (check if each is covered in the transcript)
1. execution — Does Fellow complete tasks on time without reminders?
2. systems_building — Has Fellow created anything that runs without them?
3. kpi_impact — Is Fellow's work connected to measurable business outcomes?
4. change_management — How does Fellow handle floor teams? Can they get workers to adopt new processes? (Most common gap — a 23-year-old asking a 45-year-old operator to change their process faces inverted authority.)`;
}

/**
 * Build the analysis prompt for a specific transcript.
 * Uses a two-step approach: first ask the model to reason, then output JSON.
 * This improves structured output reliability on smaller models.
 */
function buildAnalysisPrompt(transcript, fellowName, supervisorName, tenureMonths) {
  const systemCtx = buildSystemContext();

  return `${systemCtx}

---

## TRANSCRIPT TO ANALYZE
Fellow: ${fellowName || 'Unknown Fellow'}
Supervisor: ${supervisorName || 'Unknown Supervisor'}
Tenure: ${tenureMonths || 'Unknown'} months

TRANSCRIPT:
"""
${transcript}
"""

---

## YOUR TASK

Analyze this transcript carefully. Watch for supervisor biases. Apply the survivability test. Be rigorous about the 6 vs 7 boundary.

Return ONLY a valid JSON object with this exact structure. No text before or after the JSON. No markdown code blocks. Just the raw JSON.

{
  "score": {
    "value": <integer 1-10>,
    "label": "<score label from rubric>",
    "band": "<Need Attention | Productivity | Performance>",
    "justification": "<2-3 sentences citing specific evidence from the transcript. Name the specific things the Fellow did. Explain why this score and not one above or below.>",
    "confidence": "<high | medium | low>",
    "confidenceReason": "<why you are or aren't confident — what's missing or ambiguous>"
  },
  "supervisorBiasFlags": [
    {
      "biasType": "<helpfulness_bias | presence_bias | halo_effect | recency_bias | task_absorption_trap>",
      "explanation": "<specific example from this transcript>"
    }
  ],
  "evidence": [
    {
      "quote": "<exact quote from transcript, keep under 40 words>",
      "signal": "<positive | negative | neutral>",
      "dimension": "<execution | systems_building | kpi_impact | change_management>",
      "layer": "<layer1_execution | layer2_systems>",
      "interpretation": "<1 sentence: what this quote actually reveals, cutting through any bias>"
    }
  ],
  "kpiMapping": [
    {
      "kpi": "<kpi label>",
      "kpiId": "<kpi id from rubric>",
      "evidence": "<what the supervisor said that maps to this KPI>",
      "systemOrPersonal": "<system | personal>",
      "note": "<if personal: explain the dependency risk>"
    }
  ],
  "gaps": [
    {
      "dimension": "<execution | systems_building | kpi_impact | change_management>",
      "dimensionLabel": "<human-readable label>",
      "severity": "<critical | moderate | minor>",
      "detail": "<what is missing and why it matters for a complete assessment>"
    }
  ],
  "followUpQuestions": [
    {
      "question": "<specific, concrete question the intern should ask>",
      "targetGap": "<which gap this addresses>",
      "lookingFor": "<what a good answer vs a concerning answer would reveal>"
    }
  ],
  "survivabilityVerdict": "<one sentence: if this Fellow left tomorrow, what would keep running vs what would collapse>"
}

Rules:
- evidence array: include ALL significant quotes (both positive and negative). Minimum 3, maximum 8.
- kpiMapping: only include KPIs clearly supported by the transcript. If none, return empty array.
- gaps: check all 4 dimensions. Any dimension with NO evidence = gap. Be specific.
- followUpQuestions: 3-5 questions, each targeting a specific gap. Make them conversational, not clinical.
- supervisorBiasFlags: if no bias detected, return empty array. Don't invent bias.
- Be honest. A glowing supervisor can mask a 5. A critical supervisor can mask a 7.`;
}

module.exports = { buildAnalysisPrompt, buildSystemContext };
