export type KnowledgeUrgencyLevel = 'low' | 'medium' | 'high' | 'emergency';

export interface SystemClassificationSignal {
  signalId: string;
  systemType:
    | 'potable_cold_water'
    | 'hot_water'
    | 'sewer_wastewater'
    | 'stormwater'
    | 'irrigation'
    | 'gas_adjacent'
    | 'local_fixture_trap'
    | 'branch_drain'
    | 'private_main_sewer'
    | 'septic_onsite_wastewater'
    | 'utility_side_sewer'
    | 'shared_private_drain'
    | 'commercial_trade_waste'
    | 'unknown_ambiguous';
  keywords: string[];
  contextClues: string[];
  interpretationNote: string;
}

export interface QuoteReadinessField {
  fieldId: string;
  label: string;
  required: boolean;
  rationale: string;
}

export interface NextBestQuestionPattern {
  trigger: string;
  question: string;
  reason: string;
  targetFieldIds: string[];
}

export interface EvidenceRequirement {
  evidenceId: string;
  label: string;
  description: string;
  required: boolean;
  captureReason: string;
  appliesToSystems?: string[];
}

export interface ConfidenceRule {
  ruleId: string;
  level: 'low' | 'medium' | 'high';
  when: string;
  rationale: string;
}

export interface UrgencyRule {
  ruleId: string;
  condition: string;
  urgencyLevel: KnowledgeUrgencyLevel;
  reason: string;
}

export interface CustomerSafetyTemplate {
  templateId: string;
  scenario: string;
  templateText: string;
}

export interface AgentReasoningLoopStep {
  step: number;
  label: string;
  objective: string;
}

export interface BurstPipeScenarioKnowledge {
  scenarioId: string;
  scenarioName: string;
  typicalCustomerDescriptions: string[];
  systemClassificationSignals: SystemClassificationSignal[];
  commonCauses: string[];
  safetyCriticalHazards: string[];
  escalationConditions: string[];
  quoteReadinessFields: QuoteReadinessField[];
  nextBestQuestionPatterns: NextBestQuestionPattern[];
  evidenceRequirements: EvidenceRequirement[];
  confidenceRules: ConfidenceRule[];
  urgencyRules: UrgencyRule[];
  customerSafetyTemplates: CustomerSafetyTemplate[];
  commercialComplexityFactors: string[];
  agentReasoningLoop: AgentReasoningLoopStep[];
  boundariesAndDisclaimers: string[];
}

export type PlumbingScenarioKnowledge = BurstPipeScenarioKnowledge;
