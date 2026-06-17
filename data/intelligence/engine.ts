import {
  BusinessIntelligenceConfig,
  DynamicQualificationField,
} from '@/types/intelligence';
import { QualifiedJobSummary, Urgency } from '@/types';
import { HypothesisReasoningResult } from '@/types/hypothesis';
import { ReasoningDecision } from '@/types/hypothesis';
import { burstPipesKnowledgePack } from '@/data/industryKnowledge/plumbing/BURST_PIPES';
import { blockedDrainsKnowledgePack } from '@/data/industryKnowledge/plumbing/BLOCKED_DRAINS';

const urgencyBase: Record<Urgency, number> = {
  low: 20,
  medium: 45,
  high: 70,
  emergency: 90,
};

function toUrgencyLabel(score: number): Urgency {
  if (score >= 85) return 'emergency';
  if (score >= 65) return 'high';
  if (score >= 35) return 'medium';
  return 'low';
}

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, score));
}

function evaluateCondition(
  fieldValue: string | boolean | undefined,
  operator: string,
  expected: string | number | boolean,
): boolean {
  if (fieldValue === undefined) return false;
  if (operator === 'equals') return fieldValue === expected;
  if (operator === 'not_equals') return fieldValue !== expected;
  return false;
}

function evaluateVisibilityRule(
  fieldValue: string | boolean | undefined,
  operator: string,
  expected?: string | number | boolean | string[],
): boolean {
  if (operator === 'exists') return fieldValue !== undefined && fieldValue !== '';
  if (operator === 'equals') return fieldValue === expected;
  if (operator === 'not_equals') return fieldValue !== expected;
  if (operator === 'in') {
    if (!Array.isArray(expected)) return false;
    return expected.includes(fieldValue as string);
  }
  if (operator === 'not_in') {
    if (!Array.isArray(expected)) return false;
    return !expected.includes(fieldValue as string);
  }
  return false;
}

export function isFieldVisible(
  field: DynamicQualificationField,
  answers: Record<string, string | boolean>,
): boolean {
  if (!field.visibilityRules || field.visibilityRules.length === 0) return true;
  return field.visibilityRules.every((rule) =>
    evaluateVisibilityRule(
      answers[rule.dependsOnFieldId],
      rule.operator,
      rule.value,
    ),
  );
}

function isFieldMissing(
  field: DynamicQualificationField,
  value: string | boolean | undefined,
): boolean {
  if (!field.required) return false;
  if (field.fieldType === 'boolean') return typeof value !== 'boolean';
  return typeof value !== 'string' || value.trim() === '';
}

export function getMissingRequiredFields(
  config: BusinessIntelligenceConfig,
  answers: Record<string, string | boolean>,
): string[] {
  return getMissingRequiredFieldDefinitions(config, answers)
    .map((field) => `${field.label} is required`);
}

export function getVisibleFields(
  config: BusinessIntelligenceConfig,
  answers: Record<string, string | boolean>,
): DynamicQualificationField[] {
  const fields = [...config.baseQualificationFields, ...config.tradeSpecificQualificationFields];
  return fields
    .filter((field) => isFieldVisible(field, answers))
    .sort((a, b) => {
      const weight: Record<DynamicQualificationField['capturePriority'], number> = {
        critical: 4,
        high: 3,
        normal: 2,
        optional: 1,
      };
      return weight[b.capturePriority] - weight[a.capturePriority];
    });
}

export function getMissingRequiredFieldDefinitions(
  config: BusinessIntelligenceConfig,
  answers: Record<string, string | boolean>,
): DynamicQualificationField[] {
  return getVisibleFields(config, answers).filter((field) =>
    isFieldMissing(field, answers[field.id]),
  );
}

export function getMissingRequiredFieldIds(
  config: BusinessIntelligenceConfig,
  answers: Record<string, string | boolean>,
): string[] {
  return getMissingRequiredFieldDefinitions(config, answers).map((field) => field.id);
}

export function evaluateQuoteReadinessFailures(
  config: BusinessIntelligenceConfig,
  answers: Record<string, string | boolean>,
): string[] {
  const issueType =
    (answers.issueType as string) || (answers.serviceType as string) || undefined;
  return config.quoteReadinessRules
    .filter((rule) => {
      if (!rule.appliesToIssueTypes || rule.appliesToIssueTypes.length === 0) return true;
      if (!issueType) return false;
      return rule.appliesToIssueTypes.includes(issueType);
    })
    .filter((rule) =>
      rule.requiredFieldIds.some((fieldId) => {
        const value = answers[fieldId];
        if (typeof value === 'boolean') return false;
        return typeof value !== 'string' || value.trim() === '';
      }),
    )
    .map((rule) => rule.failureMessage);
}

export function evaluateUrgencyFromConfig(
  config: BusinessIntelligenceConfig,
  answers: Record<string, string | boolean>,
): { score: number; label: Urgency; reasons: string[] } {
  const selectedUrgency = (answers.customerUrgency as Urgency) ?? 'medium';
  let score = urgencyBase[selectedUrgency] ?? urgencyBase.medium;
  const reasons: string[] = [`Base urgency set to ${selectedUrgency}.`];

  config.urgencyRules
    .sort((a, b) => b.priority - a.priority)
    .forEach((rule) => {
      const matches = rule.conditions.every((condition) =>
        evaluateCondition(
          answers[condition.fieldId],
          condition.operator,
          condition.value,
        ),
      );

      if (matches) {
        score += rule.scoreDelta;
        reasons.push(rule.rationale);
      }
    });

  const normalized = clampScore(score);
  return { score: normalized, label: toUrgencyLabel(normalized), reasons };
}

export function buildQualifiedSummaryFromConfig(params: {
  config: BusinessIntelligenceConfig;
  answers: Record<string, string | boolean>;
  quoteReadinessFailures: string[];
  hypothesisReasoning?: HypothesisReasoningResult;
  reasoningDecision?: ReasoningDecision;
}): QualifiedJobSummary {
  const { config, answers, quoteReadinessFailures, hypothesisReasoning, reasoningDecision } = params;
  const { score, label, reasons } = evaluateUrgencyFromConfig(config, answers);
  const issueType =
    (answers.issueType as string) ||
    (answers.serviceType as string) ||
    'general_request';
  const address = (answers.jobAddress as string) || 'unspecified location';
  const playbook = config.issueTypePlaybooks?.find((item) => item.issueType === issueType);
  const matchedResponse = config.suggestedCustomerResponsePatterns.find((pattern) =>
    playbook?.suggestedResponsePatternScenarios?.includes(pattern.scenario),
  );
  const fallbackResponse = config.suggestedCustomerResponsePatterns[0];
  const selectedResponse = matchedResponse ?? fallbackResponse;
  const preferredNextAction =
    playbook?.recommendedNextAction ?? selectedResponse?.recommendedNextAction;
  const autoActionFromUrgency =
    score >= 70 ? 'book_site_visit' : ('follow_up' as const);
  const isBurstPipeCase =
    config.businessTypeId === 'plumber' &&
    (issueType === 'burst_pipe' || answers.inferredSystemType !== undefined);
  const isBlockedDrainCase =
    config.businessTypeId === 'plumber' &&
    (issueType.includes('drain') ||
      issueType.includes('sewer') ||
      issueType === 'local_fixture_blockage' ||
      issueType === 'possible_main_sewer_blockage' ||
      issueType === 'possible_stormwater_or_wet_weather_surcharge' ||
      issueType === 'possible_septic_failure' ||
      issueType === 'possible_commercial_grease_trap_issue' ||
      issueType === 'ambiguous_drainage_issue');
  const likelySystemType =
    (answers.inferredSystemType as string) ||
    (issueType === 'no_hot_water'
      ? 'hot_water'
      : issueType === 'blocked_drain'
        ? 'sewer_wastewater'
        : issueType === 'gas_concern'
          ? 'gas_adjacent'
          : issueType === 'burst_pipe'
            ? 'potable_cold_water'
            : 'unknown_ambiguous');
  const knownFacts = [
    `Issue type: ${issueType}`,
    `System type: ${likelySystemType}`,
    typeof answers.waterIsolated === 'boolean'
      ? `Isolation status: ${answers.waterIsolated ? 'isolated' : 'not isolated'}`
      : '',
    typeof answers.floodingNow === 'boolean'
      ? `Flooding now: ${answers.floodingNow ? 'yes' : 'no'}`
      : '',
  ].filter(Boolean);
  const inferredRisks = burstPipesKnowledgePack.safetyCriticalHazards.filter((hazard) => {
    const normalized = hazard.toLowerCase();
    return (
      (normalized.includes('switchboard') &&
        answers.waterNearElectricals === true) ||
      (normalized.includes('sewage') && answers.sewageOverflow === true) ||
      (normalized.includes('gas smell') &&
        (answers.gasSmellNow === true || answers.issueType === 'gas_concern')) ||
      (normalized.includes('flooding') && answers.floodingNow === true) ||
      (normalized.includes('trench') && answers.excavationRisk === true) ||
      (normalized.includes('structural') && answers.structuralRisk === true)
    );
  });
  const missingCriticalInfo = burstPipesKnowledgePack.quoteReadinessFields
    .filter((field) => field.required)
    .filter((field) => {
      const mappedFieldId =
        field.fieldId === 'isolationStatus'
          ? 'waterIsolated'
          : field.fieldId === 'systemType'
            ? 'issueType'
            : field.fieldId === 'exactLocation'
              ? 'burstLeakLocation'
              : field.fieldId === 'evidenceOnHand'
                ? 'jobDescription'
                : field.fieldId;
      const value = answers[mappedFieldId];
      if (typeof value === 'boolean') return false;
      return typeof value !== 'string' || value.trim() === '';
    })
    .map((field) => field.label);
  const fallbackRecommendedNextQuestion =
    burstPipesKnowledgePack.nextBestQuestionPatterns.find((pattern) =>
      missingCriticalInfo.some((missing) =>
        pattern.targetFieldIds.some((target) =>
          missing.toLowerCase().includes(target.toLowerCase()),
        ),
      ),
    )?.question ??
    (missingCriticalInfo[0]
      ? `Please confirm ${missingCriticalInfo[0].toLowerCase()}.`
      : 'No immediate follow-up question required.');
  const fallbackEvidenceRequested = burstPipesKnowledgePack.evidenceRequirements
    .filter((item) => item.required)
    .map((item) => item.label)
    .join(', ');
  const confidenceLevel =
    reasoningDecision?.confidenceBand ??
    (answers.interpretationConfidence as string) ??
    'medium';
  const likelyExplanationFromHypothesis =
    hypothesisReasoning?.leadingHypothesisName ??
    (likelySystemType === 'unknown_ambiguous'
      ? 'Uncertain source requiring clarification'
      : `Likely ${likelySystemType.replaceAll('_', ' ')}`);
  const competingExplanationsFromHypothesis = hypothesisReasoning?.evaluatedHypotheses
    .slice(1, 3)
    .map((item) => item.hypothesisName)
    .join(', ');
  const likelyExplanation =
    reasoningDecision?.leadingHypothesisName ?? likelyExplanationFromHypothesis;
  const competingExplanations =
    reasoningDecision?.competingHypotheses.join(', ') || competingExplanationsFromHypothesis;
  const recommendedNextQuestion =
    reasoningDecision?.recommendedNextQuestion ??
    hypothesisReasoning?.recommendedDifferentiatingQuestion ??
    fallbackRecommendedNextQuestion;
  const evidenceRequested = reasoningDecision
    ? reasoningDecision.evidencePlan
        .filter((item) => item.requiredForQuote)
        .map((item) => item.label)
        .join(', ')
    : fallbackEvidenceRequested;
  const uncertaintyReason = reasoningDecision
    ? `Uncertainty status: ${reasoningDecision.uncertaintyStatus}. ${reasoningDecision.uncertaintyExplanation}`
    : hypothesisReasoning?.uncertaintyStatus === 'clear'
      ? ''
      : `Uncertainty status: ${hypothesisReasoning?.uncertaintyStatus}.`;
  const suggestedBusinessAction = reasoningDecision?.suggestedBusinessAction ?? 'request_more_evidence';
  const blockedKnownFacts = [
    `Affected fixtures: ${(answers.affectedFixtures as string) || 'unknown'}`,
    `Fixture count: ${(answers.affectedFixtureCount as string) || 'unknown'}`,
    `Overflow status: ${(answers.overflowStatus as string) || 'unknown'}`,
    `Rain linked: ${answers.rainLinked === true ? 'yes' : answers.rainLinked === false ? 'no' : 'unknown'}`,
    `Sewage odor: ${answers.sewageOdor === true ? 'yes' : answers.sewageOdor === false ? 'no' : 'unknown'}`,
  ];
  const blockedRisks = blockedDrainsKnowledgePack.safetyCriticalHazards.filter((hazard) => {
    const lower = hazard.toLowerCase();
    return (
      (lower.includes('sewage') && (answers.sewageOverflow === true || answers.sewageOdor === true)) ||
      (lower.includes('electrical') && (answers.electricalProximity === true || answers.waterNearElectricals === true)) ||
      (lower.includes('food') && (answers.vulnerableSiteType as string) === 'high_risk_occupancy') ||
      (lower.includes('sanitation') && answers.sanitationAvailable === false)
    );
  });
  const blockedMissingCritical = [
    !answers.overflowStatus ? 'Overflow location (inside/outside/both)' : '',
    !answers.affectedFixtureCount ? 'How many fixtures are affected' : '',
    answers.crossFixtureBackflow === undefined ? 'Cross-fixture backflow behavior' : '',
    answers.rainLinked === undefined ? 'Rain-linked vs dry-weather behavior' : '',
    !answers.sewerServiceType ? 'Mains sewer vs septic status' : '',
  ].filter(Boolean);
  const blockedEvidenceRequested = reasoningDecision
    ? reasoningDecision.evidencePlan
        .filter((item) => item.requiredForQuote)
        .map((item) => item.label)
        .join(', ')
    : blockedDrainsKnowledgePack.evidenceRequirements
        .filter((item) => item.required)
        .map((item) => item.label)
        .join(', ');
  const blockedSummary = `Customer issue summary: ${answers.jobDescription || 'Drainage issue reported.'}
Known facts: ${blockedKnownFacts.join('; ')}.
Most likely explanation: ${likelyExplanation}.
Competing explanations: ${competingExplanations || 'none prominent'}.
Inferred risks: ${blockedRisks.join('; ') || 'none currently flagged'}.
${uncertaintyReason || 'Reasoning is currently clear.'}
Missing critical information: ${blockedMissingCritical.join('; ') || 'none'}.
Ownership/responsibility note: private-side vs utility-side responsibility can vary by jurisdiction and shared-drain arrangements until access-point handoff is confirmed.
Recommended next question: ${recommendedNextQuestion}
Urgency level: ${label}.
Quote-readiness status: ${quoteReadinessFailures.length > 0 ? 'not ready' : 'dispatch ready'}.
Evidence requested: ${blockedEvidenceRequested || 'none'}.
Suggested business action: ${suggestedBusinessAction}.`;
  const burstSummary = isBurstPipeCase
    ? `Likely explanation: ${likelyExplanation}. Competing explanations: ${competingExplanations || 'none prominent'}. ${uncertaintyReason}
Likely system type: ${likelySystemType}. Known facts: ${knownFacts.join('; ') || 'limited details'}. Inferred risks: ${inferredRisks.join('; ') || 'none currently flagged'}. Confidence: ${confidenceLevel}. Missing critical information: ${missingCriticalInfo.join('; ') || 'none'}.
What would confirm this: ${missingCriticalInfo[0] || 'isolation and source confirmation'}.
What would rule it out: conflicting meter/rain/sewer indicators during follow-up checks.
Recommended next question: ${recommendedNextQuestion}
Urgency reasoning: ${reasons.join(' ')}
Evidence requested: ${evidenceRequested}.`
    : isBlockedDrainCase
      ? blockedSummary
      : `${config.displayName} enquiry qualified using config-driven intake flow.`;

  const nextActionFromReasoning = reasoningDecision?.suggestedBusinessAction;
  const mappedNextAction =
    nextActionFromReasoning === 'urgent_dispatch'
      ? 'book_site_visit'
      : nextActionFromReasoning === 'same_day_dispatch'
        ? 'book_site_visit'
        : nextActionFromReasoning === 'request_more_evidence'
          ? 'request_more_info'
          : nextActionFromReasoning === 'book_standard_service'
            ? 'follow_up'
            : nextActionFromReasoning === 'advise_utility_contact'
              ? 'follow_up'
              : nextActionFromReasoning === 'refer_septic_specialist'
                ? 'follow_up'
                : undefined;

  return {
    headline: config.aiSummaryOutputTemplate.headlineFormat
      .replace('{{issueType}}', issueType)
      .replace('{{serviceType}}', issueType)
      .replace('{{jobAddress}}', address),
    summary: burstSummary,
    urgencyScore: score,
    urgencyLabel: label,
    missingInformationWarnings: quoteReadinessFailures,
    recommendedNextAction: quoteReadinessFailures.length
      ? 'request_more_info'
      : mappedNextAction ?? preferredNextAction ?? autoActionFromUrgency,
    suggestedResponse:
      selectedResponse?.guidance.join(' ') ??
      'Thanks for your enquiry. We will review your details and follow up shortly.',
    highlights: reasons,
  };
}
