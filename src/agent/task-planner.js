/* ── Star Agent V2: Multi-Tool Task Planner & Evidence-Based Reporter ──
   Builds structured plans with dependencies, parallel read-only groups, conditional steps,
   and explicit OBSERVED / INFERRED / UNVERIFIED evidence classification. */

/**
 * Build a multi-tool / multi-step execution plan for a goal.
 * Read-only evidence gathering runs in parallel groups; state-changing actions run sequentially.
 * @param {{
 *   goal: string,
 *   intentDecision?: { intent?: string, clauses?: any[], condition?: any, entities?: Record<string, any> } | null,
 *   selectedTools?: { tools?: any[], parallelReadOnly?: string[], sequentialMutating?: string[], needsAi?: boolean } | null,
 *   mode?: 'offline' | 'hybrid' | 'ai',
 * }} cfg
 */
export function buildTaskPlan(cfg) {
  const goal = String(cfg.goal || '').trim();
  const mode = cfg.mode || 'hybrid';
  const sel = cfg.selectedTools || { tools: [], parallelReadOnly: [], sequentialMutating: [], needsAi: false };
  const clauses = Array.isArray(cfg.intentDecision?.clauses) ? cfg.intentDecision.clauses : [];

  /** @type {Array<Record<string, any>>} */
  const steps = [];
  let seq = 0;
  const nextId = () => `step_${++seq}`;

  // Parallel read-only data gathering stage
  const readIds = sel.parallelReadOnly || [];
  const readStepIds = [];
  for (const toolId of readIds) {
    const id = nextId();
    readStepIds.push(id);
    steps.push({
      id,
      toolId,
      kind: 'tool',
      mutatesState: false,
      parallelGroup: readIds.length > 1 ? 'gather_evidence' : null,
      dependsOn: [],
      condition: null,
      status: 'pending',
    });
  }

  // Sequential state-changing actions (always depend on prior observation/read-only steps)
  let lastDep = readStepIds.length ? [...readStepIds] : [];
  for (const toolId of (sel.sequentialMutating || [])) {
    const id = nextId();
    const isConditionalSubmit =
      Boolean(cfg.intentDecision?.condition) && /\bsubmit\b/i.test(goal);
    steps.push({
      id,
      toolId,
      kind: 'tool',
      mutatesState: true,
      parallelGroup: null,
      dependsOn: lastDep,
      condition: isConditionalSubmit ? cfg.intentDecision?.condition : null,
      status: 'pending',
    });
    lastDep = [id];
  }

  // Optional AI synthesis/reasoning step (never added in Offline Only mode)
  if (sel.needsAi && mode !== 'offline') {
    steps.push({
      id: nextId(),
      toolId: 'ai.reason',
      kind: 'ai_reasoning',
      mutatesState: false,
      parallelGroup: null,
      dependsOn: lastDep,
      condition: null,
      status: 'pending',
    });
  }

  // Flag explicitly negated clauses so callers can audit why they were skipped
  const skippedNegated = clauses.filter((c) => c && c.negated).map((c) => c.text);

  return {
    goal,
    mode,
    steps,
    skippedNegated,
    hasParallelGroup: readIds.length > 1,
    verificationRequired: true,
  };
}

/**
 * Format evidence-based findings separating OBSERVED facts, INFERRED explanations, and UNVERIFIED hypotheses.
 * @param {{
 *   title: string,
 *   observed?: string[],
 *   inferred?: string[],
 *   unverified?: string[],
 *   modeLabel?: string,
 * }} data
 * @returns {string}
 */
export function formatEvidenceReport(data) {
  const sections = [`**${data.title}**${data.modeLabel ? ` *(${data.modeLabel})*` : ''}`];
  if (data.observed?.length) {
    sections.push(`**OBSERVED (directly measured):**\n${data.observed.map((s) => `- ${s}`).join('\n')}`);
  }
  if (data.inferred?.length) {
    sections.push(`**INFERRED (supported by evidence):**\n${data.inferred.map((s) => `- ${s}`).join('\n')}`);
  }
  if (data.unverified?.length) {
    sections.push(`**UNVERIFIED (needs additional testing):**\n${data.unverified.map((s) => `- ${s}`).join('\n')}`);
  }
  return sections.join('\n\n');
}
