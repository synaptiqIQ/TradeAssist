import { getBusinessTypeById } from '@/data/businessTypes';
import {
  QualifiedJobSummary,
  RecommendedNextAction,
  TradeType,
  Urgency,
} from '@/types';

const BASE_URGENCY_SCORE: Record<Urgency, number> = {
  low: 20,
  medium: 45,
  high: 70,
  emergency: 92,
};

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, score));
}

function scoreToUrgency(score: number): Urgency {
  if (score >= 85) return 'emergency';
  if (score >= 65) return 'high';
  if (score >= 35) return 'medium';
  return 'low';
}

export function generateMockQualifiedSummary(params: {
  trade: TradeType;
  urgency: Urgency;
  serviceType?: string;
  description: string;
  rawAnswers: Record<string, string | boolean>;
}): QualifiedJobSummary {
  const businessType = getBusinessTypeById(params.trade);
  let score = BASE_URGENCY_SCORE[params.urgency];
  const highlights: string[] = [];

  businessType.urgencyRules.forEach((rule) => {
    if (params.rawAnswers[rule.ifField] === rule.equals) {
      score += rule.scoreDelta;
      highlights.push(rule.reason);
    }
  });

  if (params.serviceType) {
    highlights.push(`Service requested: ${params.serviceType}`);
  }

  const requiredMissing = businessType.tradeFields
    .filter((field) => field.required)
    .filter((field) => {
      const value = params.rawAnswers[field.id];
      if (field.inputType === 'boolean') return typeof value !== 'boolean';
      return typeof value !== 'string' || value.trim() === '';
    })
    .map((field) => `${field.label} is missing`);

  const urgencyScore = clampScore(score);
  const urgencyLabel = scoreToUrgency(urgencyScore);
  const isCritical = urgencyLabel === 'emergency' || urgencyLabel === 'high';

  const recommendedNextAction: RecommendedNextAction = requiredMissing.length
    ? 'request_more_info'
    : isCritical
      ? 'book_site_visit'
      : 'follow_up';

  const suggestedResponse = isCritical
    ? businessType.suggestedResponseTemplates.emergency
    : businessType.suggestedResponseTemplates.standard;

  return {
    headline: `${businessType.name} ${params.serviceType ?? 'job'} qualification`,
    summary: `${params.description} | Qualification generated from customer answers and urgency rules.`,
    urgencyScore,
    urgencyLabel,
    missingInformationWarnings: requiredMissing,
    recommendedNextAction,
    suggestedResponse,
    highlights,
  };
}
