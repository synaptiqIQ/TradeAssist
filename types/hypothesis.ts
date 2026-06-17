import type { ConfidenceBand, EvidenceSignal, IndustryId } from './intelligence';

export interface HypothesisSignalRule {
  ruleId: string;
  label: string;
  weight: number;
  keywordsAny?: string[];
  fieldsAllTrue?: string[];
  fieldEquals?: Record<string, string | boolean>;
  evidenceSupportsAny?: string[];
  reasoning: string;
}

export interface Hypothesis {
  hypothesisId: string;
  hypothesisName: string;
  hypothesisCategory: string;
  applicableTrade: IndustryId;
  applicableScenario: string;
  description: string;
  possibleWhen: string[];
  unlikelyWhen: string[];
  supportingSignalRules: HypothesisSignalRule[];
  contradictingSignalRules: HypothesisSignalRule[];
  safetyImplications: string[];
  evidenceRequirements: string[];
  quoteReadinessImplications: string[];
  differentiatingQuestions: string[];
  recommendedNextActionPatterns: string[];
}

export interface HypothesisEvaluation {
  hypothesisId: string;
  hypothesisName: string;
  supportScore: number;
  contradictionScore: number;
  netScore: number;
  confidenceBand: ConfidenceBand;
  supportingEvidence: EvidenceSignal[];
  contradictingEvidence: EvidenceSignal[];
  missingEvidence: string[];
  reasoningSummary: string;
  safetyImplications: string[];
  quoteReadinessImplications: string[];
  recommendedDifferentiatingQuestion: string;
}

export interface HypothesisReasoningResult {
  evaluatedHypotheses: HypothesisEvaluation[];
  leadingHypothesisId?: string;
  leadingHypothesisName?: string;
  uncertaintyStatus: 'clear' | 'competing' | 'ambiguous' | 'unknown';
  recommendedDifferentiatingQuestion: string;
  differentiatingQuestionReason: string;
}

export type ReasoningUncertaintyStatus =
  | 'clear'
  | 'uncertain'
  | 'competing'
  | 'conflicted'
  | 'safety_override'
  | 'unknown';

export type RecommendedQuestionSource =
  | 'safety-critical'
  | 'hypothesis-differentiating'
  | 'quote-readiness'
  | 'generic-classification';

export interface ReasoningDecision {
  overallIssueClassification: string;
  overallSystemClassification: string;
  leadingHypothesisId?: string;
  leadingHypothesisName?: string;
  competingHypotheses: string[];
  confidenceBand: ConfidenceBand;
  uncertaintyStatus: ReasoningUncertaintyStatus;
  uncertaintyExplanation: string;
  primaryReasoningSummary: string;
  recommendedNextQuestion: string;
  recommendedQuestionSource: RecommendedQuestionSource;
  evidencePlan: Array<{
    evidenceId: string;
    label: string;
    requiredForQuote: boolean;
    captureReason: string;
    type: 'photo' | 'video' | 'document';
  }>;
  safetyPriority: boolean;
  suggestedBusinessAction:
    | 'urgent_dispatch'
    | 'same_day_dispatch'
    | 'request_more_evidence'
    | 'refer_septic_specialist'
    | 'advise_utility_contact'
    | 'book_standard_service';
}
