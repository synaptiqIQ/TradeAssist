import { HypothesisReasoningResult } from './hypothesis';

export type IndustryId = 'plumber' | 'electrician' | 'landscaper' | 'generic';

export type CustomerChannel =
  | 'voice'
  | 'chat'
  | 'email'
  | 'sms'
  | 'social_messaging'
  | 'web_form'
  | 'other';

export type QualificationFieldType =
  | 'text'
  | 'textarea'
  | 'boolean'
  | 'number'
  | 'select'
  | 'multi_select'
  | 'date'
  | 'time_window'
  | 'address'
  | 'photo_list';

export interface QualificationFieldOption {
  value: string;
  label: string;
  description?: string;
}

export interface QualificationFieldVisibilityRule {
  dependsOnFieldId: string;
  operator: 'equals' | 'not_equals' | 'in' | 'not_in' | 'exists';
  value?: string | number | boolean | string[];
}

export interface QualificationFieldValidationRule {
  kind: 'required' | 'min' | 'max' | 'pattern' | 'custom_key';
  message: string;
  value?: string | number;
  key?: string;
}

export interface DynamicQualificationField {
  id: string;
  label: string;
  description?: string;
  section: 'common' | 'trade_specific';
  fieldType: QualificationFieldType;
  placeholder?: string;
  required: boolean;
  options?: QualificationFieldOption[];
  visibilityRules?: QualificationFieldVisibilityRule[];
  validationRules?: QualificationFieldValidationRule[];
  capturePriority: 'critical' | 'high' | 'normal' | 'optional';
  mapsTo?: string;
}

export interface UrgencyRuleCondition {
  fieldId: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'gt' | 'gte' | 'lt' | 'lte';
  value: string | number | boolean;
}

export interface UrgencyRule {
  id: string;
  name: string;
  description: string;
  conditions: UrgencyRuleCondition[];
  scoreDelta: number;
  rationale: string;
  priority: number;
}

export interface UrgencyScoreBand {
  label: 'low' | 'medium' | 'high' | 'emergency';
  minInclusive: number;
  maxInclusive: number;
}

export interface UrgencyScoringModel {
  baseScoreByCustomerUrgency: Record<'low' | 'medium' | 'high' | 'emergency', number>;
  rules: UrgencyRule[];
  scoreBands: UrgencyScoreBand[];
}

export type QuoteReadinessLevel =
  | 'insufficient'
  | 'early_qualification'
  | 'scope_framed'
  | 'quote_ready';

export interface QuoteReadinessDimensionWeight {
  key:
    | 'intent_confidence'
    | 'scope_completeness'
    | 'logistics_completeness'
    | 'urgency_timing_clarity'
    | 'photo_evidence_quality'
    | 'contact_certainty';
  weight: number;
}

export interface QuoteReadinessThreshold {
  level: QuoteReadinessLevel;
  minInclusive: number;
  maxInclusive: number;
}

export interface QuoteReadinessRule {
  id: string;
  description: string;
  requiredFieldIds: string[];
  failureMessage: string;
  appliesToIssueTypes?: string[];
}

export interface QuoteReadinessModel {
  dimensions: QuoteReadinessDimensionWeight[];
  thresholds: QuoteReadinessThreshold[];
  mandatoryRules: QuoteReadinessRule[];
}

export interface IssueSpecificQualificationQuestionSet {
  issueType: string;
  objective: string;
  questions: string[];
}

export interface SuggestedCustomerResponsePattern {
  scenario: string;
  goal: string;
  templateStyle: 'urgent' | 'standard' | 'follow_up' | 'quote_pathway';
  guidance: string[];
  recommendedNextAction?:
    | 'accept'
    | 'reject'
    | 'follow_up'
    | 'book_site_visit'
    | 'request_more_info';
}

export interface IndustryDistillation {
  id: IndustryId;
  title: string;
  purpose: string;
  businessType: string;
  commonEnquiryTypes: string[];
  quoteReadinessObjective: string;
  essentialQualificationQuestions: string[];
  issueSpecificQualificationQuestionSets: IssueSpecificQualificationQuestionSet[];
  structuredDataCaptureApproach: string[];
  technicalSubjectMatterAreas: string[];
  partsMaterialsKnowledgeCategories: string[];
  indicativePricingNotes: {
    warning: string;
    pricingCategories: string[];
  };
  urgencyRules: UrgencyRule[];
  photoCaptureInstructions: string[];
  aiSummaryOutputFormat: string[];
  missingInformationRules: string[];
  suggestedCustomerResponsePatterns: SuggestedCustomerResponsePattern[];
}

export interface AgentPersonaEscalationRule {
  id: string;
  trigger: string;
  action: string;
  severity: 'medium' | 'high' | 'critical';
}

export interface AgentPersonaOutputRequirement {
  field: string;
  description: string;
  required: boolean;
}

export interface QualificationAgentPersona {
  id: string;
  industryId: IndustryId;
  role: string;
  objective: string;
  expertiseFraming: string[];
  safetyBoundaries: string[];
  conversationStyle: string[];
  questioningStrategy: string[];
  escalationRules: AgentPersonaEscalationRule[];
  outputRequirements: AgentPersonaOutputRequirement[];
  mustUseIndustryDistillationId: IndustryId;
}

export interface IndustryIntelligencePackage {
  distillation: IndustryDistillation;
  persona: QualificationAgentPersona;
  dynamicFields: DynamicQualificationField[];
  urgencyScoringModel: UrgencyScoringModel;
  quoteReadinessModel: QuoteReadinessModel;
}

export type BusinessCategory =
  | 'plumbing'
  | 'electrical'
  | 'outdoor'
  | 'generic';

export interface AISummaryOutputTemplate {
  headlineFormat: string;
  sections: string[];
  requiredKeys: string[];
}

export interface IssueTypeQualificationPlaybook {
  issueType: string;
  displayName: string;
  issueSpecificQuestionFieldIds: string[];
  urgencyRuleIds: string[];
  photoGuidance: string[];
  missingInformationRules: string[];
  quoteReadinessRuleIds: string[];
  suggestedResponsePatternScenarios: string[];
  recommendedNextAction:
    | 'accept'
    | 'reject'
    | 'follow_up'
    | 'book_site_visit'
    | 'request_more_info';
}

export interface BusinessIntelligenceConfig {
  businessTypeId: IndustryId;
  displayName: string;
  category: BusinessCategory;
  description: string;
  commonEnquiryTypes: string[];
  servicesPerformed: string[];
  servicesNotPerformed: string[];
  baseQualificationFields: DynamicQualificationField[];
  tradeSpecificQualificationFields: DynamicQualificationField[];
  urgencyRules: UrgencyRule[];
  quoteReadinessRules: QuoteReadinessRule[];
  missingInformationRules: string[];
  photoCaptureGuidelines: string[];
  suggestedCustomerResponsePatterns: SuggestedCustomerResponsePattern[];
  aiSummaryOutputTemplate: AISummaryOutputTemplate;
  issueTypePlaybooks?: IssueTypeQualificationPlaybook[];
  agentPersonaReference: string;
  distillationReference: string;
}

export type InterpretationConfidence = 'low' | 'medium' | 'high';
export type ConfidenceBand = 'high' | 'medium' | 'low' | 'unknown';

export interface EvidenceSignal {
  signalId: string;
  label: string;
  sourceText: string;
  matchedKeywordOrPattern: string;
  targetField: string;
  supports: string;
  weight: number;
  reasoning: string;
}

export interface ContradictionSignal {
  contradictionId: string;
  label: string;
  sourceText: string;
  reasoning: string;
  weight: number;
}

export interface InferredInterpretationSignal {
  fieldId: string;
  value: string | boolean;
  confidence: number;
  reason: string;
}

export interface NaturalLanguageInterpretationResult {
  businessTypeId: IndustryId;
  originalCustomerDescription: string;
  inferredEnquiryType?: string;
  inferredUrgency?: 'low' | 'medium' | 'high' | 'emergency';
  interpretedFields: Record<string, string | boolean>;
  additionalContext: string[];
  missingInformation: string[];
  missingFieldIds: string[];
  confidence: InterpretationConfidence;
  confidenceBand: ConfidenceBand;
  evidenceSignals: EvidenceSignal[];
  contradictionSignals: ContradictionSignal[];
  inferredSignals: InferredInterpretationSignal[];
  ambiguityNotes: string[];
  classificationRationale: string[];
  hypothesisReasoning?: HypothesisReasoningResult;
  understandingSummary: string;
}

export interface FollowUpQuestionPlan {
  nextBestQuestion: string;
  reasonForQuestion: string;
  targetFieldId: string;
  priority: 'critical' | 'high' | 'normal' | 'optional';
  safetyCritical: boolean;
}
