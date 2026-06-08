import {
  BusinessIntelligenceConfig,
  DynamicQualificationField,
} from '@/types/intelligence';
import { QualifiedJobSummary, Urgency } from '@/types';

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
  const fields = [...config.baseQualificationFields, ...config.tradeSpecificQualificationFields];
  return fields
    .filter((field) => isFieldMissing(field, answers[field.id]))
    .map((field) => `${field.label} is required`);
}

export function evaluateQuoteReadinessFailures(
  config: BusinessIntelligenceConfig,
  answers: Record<string, string | boolean>,
): string[] {
  return config.quoteReadinessRules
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
}): QualifiedJobSummary {
  const { config, answers, quoteReadinessFailures } = params;
  const { score, label, reasons } = evaluateUrgencyFromConfig(config, answers);
  const issueType =
    (answers.issueType as string) ||
    (answers.serviceType as string) ||
    'general_request';
  const address = (answers.jobAddress as string) || 'unspecified location';

  return {
    headline: config.aiSummaryOutputTemplate.headlineFormat
      .replace('{{issueType}}', issueType)
      .replace('{{serviceType}}', issueType)
      .replace('{{jobAddress}}', address),
    summary: `${config.displayName} enquiry qualified using config-driven intake flow.`,
    urgencyScore: score,
    urgencyLabel: label,
    missingInformationWarnings: quoteReadinessFailures,
    recommendedNextAction: quoteReadinessFailures.length
      ? 'request_more_info'
      : score >= 70
        ? 'book_site_visit'
        : 'follow_up',
    suggestedResponse:
      config.suggestedCustomerResponsePatterns[0]?.guidance.join(' ') ??
      'Thanks for your enquiry. We will review your details and follow up shortly.',
    highlights: reasons,
  };
}
