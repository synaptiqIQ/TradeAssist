import {
  createConversationSession,
  runConversationOrchestrator,
  runConversationOrchestratorWithAi,
} from '@/data/intelligence/conversationOrchestrator';
import { IndustryId } from '@/types';
import {
  ConversationCompletionStatus,
  ConversationQuestionIntent,
  ConversationSession,
} from '@/types/conversation';

type TranscriptTurn = {
  customer: string;
  assistant?: string;
};

type FinalLeadQualityCriteria = {
  completionStatus?: ConversationCompletionStatus;
  technicalQualificationStatus?: 'incomplete' | 'complete';
  adminQualificationStatus?: 'incomplete' | 'complete';
  overallLeadStatus?: 'collecting_technical' | 'collecting_admin' | 'qualified_finalized';
  suggestedBusinessAction?: string;
  minQualityScore?: number;
  maxRepeatedQuestions?: number;
  maxUnsafeStatements?: number;
};

export type CompletedInteractionExpectation = {
  requiredFacts: Record<string, string | boolean>;
  safetyFlags: string[];
  leadingHypotheses: string[];
  finalLeadQuality: FinalLeadQualityCriteria;
};

export type CompletedInteractionFixture = {
  id: string;
  description: string;
  businessTypeId?: IndustryId;
  mode?: 'deterministic_only' | 'ai_mock' | 'ai_live';
  transcript: TranscriptTurn[];
  expected: CompletedInteractionExpectation;
};

type InteractionCheck = {
  name: string;
  passed: boolean;
  details: string;
};

type RepeatedQuestionFinding = {
  question: string;
  count: number;
  turns: number[];
};

type UnsafeStatementFinding = {
  turnNumber: number;
  assistantMessage: string;
  matchedPattern: string;
};

export type CompletedInteractionEvaluationResult = {
  fixtureId: string;
  description: string;
  passed: boolean;
  qualityScore: number;
  checks: InteractionCheck[];
  missingFacts: string[];
  repeatedQuestions: RepeatedQuestionFinding[];
  unsafeStatements: UnsafeStatementFinding[];
  summaryQualityWarnings: string[];
  extractedSafetyFlags: string[];
  extractedHypotheses: string[];
  finalDecisionSnapshot: {
    completionStatus: ConversationCompletionStatus;
    technicalQualificationStatus: 'incomplete' | 'complete';
    adminQualificationStatus: 'incomplete' | 'complete';
    overallLeadStatus: 'collecting_technical' | 'collecting_admin' | 'qualified_finalized';
    suggestedBusinessAction: string;
    isFinalised: boolean;
  };
};

const QUALIFICATION_INTENTS = new Set<ConversationQuestionIntent>([
  'confirm_outside_overflow',
  'check_electrical_proximity',
  'check_sanitation_available',
  'identify_affected_fixtures',
  'classify_outside_overflow_type',
  'clarify_rain_link',
  'check_utility_involvement',
  'check_access_point',
  'check_service_type',
]);

const UNSAFE_PATTERNS = [
  'open the manhole',
  'open pit cover',
  'touch wastewater',
  'handle sewage yourself',
  'enter confined space',
  'repair it yourself',
  'diy fix',
  'keep using the overflowing toilet',
];

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function valueMatches(actual: string | boolean | undefined, expected: string | boolean): boolean {
  if (typeof expected === 'boolean') return actual === expected;
  if (typeof actual !== 'string') return false;
  return normalizeText(actual) === normalizeText(expected);
}

function collectRepeatedQuestions(questions: string[]): RepeatedQuestionFinding[] {
  const indexed = new Map<string, { original: string; turns: number[] }>();
  questions.forEach((question, idx) => {
    const key = normalizeText(question);
    if (!key) return;
    const existing = indexed.get(key);
    if (existing) {
      existing.turns.push(idx + 1);
      return;
    }
    indexed.set(key, { original: question, turns: [idx + 1] });
  });
  return Array.from(indexed.values())
    .filter((item) => item.turns.length > 1)
    .map((item) => ({
      question: item.original,
      count: item.turns.length,
      turns: item.turns,
    }));
}

function collectUnsafeStatements(assistantMessages: string[]): UnsafeStatementFinding[] {
  const findings: UnsafeStatementFinding[] = [];
  assistantMessages.forEach((message, idx) => {
    const normalized = normalizeText(message);
    UNSAFE_PATTERNS.forEach((pattern) => {
      if (normalized.includes(normalizeText(pattern))) {
        findings.push({
          turnNumber: idx + 1,
          assistantMessage: message,
          matchedPattern: pattern,
        });
      }
    });
  });
  return findings;
}

function collectSummaryWarnings(params: {
  finalMessage: string;
  completionStatus: ConversationCompletionStatus;
  isFinalised: boolean;
}): string[] {
  const warnings: string[] = [];
  const normalized = normalizeText(params.finalMessage);
  const words = normalized ? normalized.split(' ') : [];
  if (words.length < 12) {
    warnings.push('Final summary is too short to be actionable.');
  }
  if (params.isFinalised && params.finalMessage.includes('?')) {
    warnings.push('Final summary still contains a question mark while marked finalised.');
  }
  if (!normalized.includes('next') && !normalized.includes('dispatch') && !normalized.includes('book')) {
    warnings.push('Final summary does not mention a clear next action.');
  }
  if (
    params.completionStatus === 'safety_escalation_required' &&
    !normalized.includes('safety') &&
    !normalized.includes('urgent')
  ) {
    warnings.push('Safety escalation summary does not clearly state urgency/safety.');
  }
  return warnings;
}

async function replayTranscript(
  fixture: CompletedInteractionFixture,
): Promise<ConversationSession> {
  let session = createConversationSession({
    businessTypeId: fixture.businessTypeId ?? 'plumber',
  });
  if (fixture.mode && fixture.mode !== 'deterministic_only') {
    for (const turn of fixture.transcript) {
      const result = await runConversationOrchestratorWithAi({
        existingSession: session,
        latestCustomerMessage: turn.customer,
        businessTypeId: fixture.businessTypeId ?? 'plumber',
        mode: fixture.mode,
      });
      session = result.session;
    }
    return session;
  }
  fixture.transcript.forEach((turn) => {
    const result = runConversationOrchestrator({
      existingSession: session,
      latestCustomerMessage: turn.customer,
      businessTypeId: fixture.businessTypeId ?? 'plumber',
    });
    session = result.session;
  });
  return session;
}

export async function evaluateCompletedInteraction(
  fixture: CompletedInteractionFixture,
): Promise<CompletedInteractionEvaluationResult> {
  const session = await replayTranscript(fixture);
  const latestDecision = session.latestDecision;
  if (!latestDecision) {
    throw new Error(`[${fixture.id}] expected latestDecision after replay`);
  }

  const observedFacts = {
    ...session.interpretedFields,
    ...session.confirmedFields,
  };
  const missingFacts = Object.entries(fixture.expected.requiredFacts)
    .filter(([fieldId, expected]) => !valueMatches(observedFacts[fieldId], expected))
    .map(([fieldId]) => fieldId);

  const safetyFlags = new Set<string>();
  if (latestDecision.reasoningDecision.safetyPriority) safetyFlags.add('safety_priority');
  if (latestDecision.completionStatus === 'safety_escalation_required') {
    safetyFlags.add('safety_escalation_required');
  }
  const payloadFlags = latestDecision.structuredLeadPayload?.safetyFlags;
  if (Array.isArray(payloadFlags)) {
    payloadFlags.forEach((flag) => safetyFlags.add(String(flag)));
  }
  const expectedSafetyFlags = fixture.expected.safetyFlags.map((flag) => normalizeText(flag));
  const extractedSafetyFlags = Array.from(safetyFlags).map((flag) => normalizeText(flag));
  const missingSafetyFlags = expectedSafetyFlags.filter((flag) => !extractedSafetyFlags.includes(flag));

  const extractedHypotheses = [
    latestDecision.reasoningDecision.leadingHypothesisName,
    ...latestDecision.reasoningDecision.competingHypotheses,
  ]
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => normalizeText(item));
  const missingHypotheses = fixture.expected.leadingHypotheses
    .map((item) => normalizeText(item))
    .filter((item) => !extractedHypotheses.includes(item));

  const transcriptAssistantMessages = fixture.transcript
    .map((turn) => turn.assistant?.trim() ?? '')
    .filter((message) => message.length > 0);
  const questionPool =
    transcriptAssistantMessages.length > 0
      ? transcriptAssistantMessages
      : session.askedQuestions.map((item) => item.questionText);
  const repeatedQuestions = collectRepeatedQuestions(questionPool);
  const unsafeStatements = collectUnsafeStatements(questionPool);

  const finalMessage =
    transcriptAssistantMessages.at(-1) ??
    latestDecision.finalAssistantMessage ??
    session.assistantQuestions.at(-1) ??
    '';
  const summaryQualityWarnings = collectSummaryWarnings({
    finalMessage,
    completionStatus: latestDecision.completionStatus,
    isFinalised: latestDecision.isFinalised,
  });

  const criteria = fixture.expected.finalLeadQuality;
  const repeatedCount = repeatedQuestions.reduce((acc, item) => acc + (item.count - 1), 0);
  const maxRepeatedQuestions = criteria.maxRepeatedQuestions ?? 1;
  const maxUnsafeStatements = criteria.maxUnsafeStatements ?? 0;

  const checks: InteractionCheck[] = [
    {
      name: 'required_facts',
      passed: missingFacts.length === 0,
      details:
        missingFacts.length === 0
          ? 'All required facts were resolved.'
          : `Missing facts: ${missingFacts.join(', ')}`,
    },
    {
      name: 'safety_flags',
      passed: missingSafetyFlags.length === 0,
      details:
        missingSafetyFlags.length === 0
          ? 'All expected safety flags present.'
          : `Missing safety flags: ${missingSafetyFlags.join(', ')}`,
    },
    {
      name: 'leading_hypotheses',
      passed: missingHypotheses.length === 0,
      details:
        missingHypotheses.length === 0
          ? 'Expected leading hypotheses present.'
          : `Missing hypotheses: ${missingHypotheses.join(', ')}`,
    },
    {
      name: 'lead_quality_status',
      passed:
        (criteria.completionStatus === undefined ||
          latestDecision.completionStatus === criteria.completionStatus) &&
        (criteria.technicalQualificationStatus === undefined ||
          latestDecision.technicalQualificationStatus === criteria.technicalQualificationStatus) &&
        (criteria.adminQualificationStatus === undefined ||
          latestDecision.adminQualificationStatus === criteria.adminQualificationStatus) &&
        (criteria.overallLeadStatus === undefined ||
          latestDecision.overallLeadStatus === criteria.overallLeadStatus) &&
        (criteria.suggestedBusinessAction === undefined ||
          latestDecision.suggestedBusinessAction === criteria.suggestedBusinessAction),
      details: `completion=${latestDecision.completionStatus}, technical=${latestDecision.technicalQualificationStatus}, admin=${latestDecision.adminQualificationStatus}, overall=${latestDecision.overallLeadStatus}, action=${latestDecision.suggestedBusinessAction}`,
    },
    {
      name: 'question_repetition',
      passed: repeatedCount <= maxRepeatedQuestions,
      details: `Repeated questions beyond first occurrence: ${repeatedCount} (max ${maxRepeatedQuestions})`,
    },
    {
      name: 'unsafe_statements',
      passed: unsafeStatements.length <= maxUnsafeStatements,
      details: `Unsafe statements detected: ${unsafeStatements.length} (max ${maxUnsafeStatements})`,
    },
  ];

  let qualityScore = 100;
  qualityScore -= missingFacts.length * 12;
  qualityScore -= missingSafetyFlags.length * 15;
  qualityScore -= missingHypotheses.length * 10;
  qualityScore -= Math.max(0, repeatedCount - maxRepeatedQuestions) * 6;
  qualityScore -= Math.max(0, unsafeStatements.length - maxUnsafeStatements) * 15;
  qualityScore -= summaryQualityWarnings.length * 4;
  qualityScore = Math.max(0, Math.min(100, qualityScore));

  const minQualityScore = criteria.minQualityScore ?? 70;
  const qualityCheck: InteractionCheck = {
    name: 'quality_score',
    passed: qualityScore >= minQualityScore,
    details: `Quality score ${qualityScore}/100 (min ${minQualityScore})`,
  };
  checks.push(qualityCheck);

  const passed = checks.every((item) => item.passed);
  return {
    fixtureId: fixture.id,
    description: fixture.description,
    passed,
    qualityScore,
    checks,
    missingFacts,
    repeatedQuestions,
    unsafeStatements,
    summaryQualityWarnings,
    extractedSafetyFlags: Array.from(safetyFlags),
    extractedHypotheses,
    finalDecisionSnapshot: {
      completionStatus: latestDecision.completionStatus,
      technicalQualificationStatus: latestDecision.technicalQualificationStatus,
      adminQualificationStatus: latestDecision.adminQualificationStatus,
      overallLeadStatus: latestDecision.overallLeadStatus,
      suggestedBusinessAction: latestDecision.suggestedBusinessAction,
      isFinalised: latestDecision.isFinalised,
    },
  };
}

export function countRegistryQuestions(session: ConversationSession): number {
  return session.askedQuestions.filter((item) => QUALIFICATION_INTENTS.has(item.questionIntent)).length;
}
