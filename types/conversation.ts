import type { EnquiryEvidenceItem } from './index';
import type { KnowledgeRetrievalMode, KnowledgeSearchResult } from './knowledgeRetrieval';
import {
  ContradictionSignal,
  EvidenceSignal,
  FollowUpQuestionPlan,
  IndustryId,
} from './intelligence';
import { HypothesisReasoningResult, ReasoningDecision } from './hypothesis';

export type ConversationCompletionStatus =
  | 'collecting_information'
  | 'safety_escalation_required'
  | 'dispatch_ready'
  | 'quote_ready'
  | 'waiting_for_evidence'
  | 'needs_human_review'
  | 'abandoned_or_incomplete';

export type ConversationQuestionIntent =
  | 'confirm_outside_overflow'
  | 'classify_outside_overflow_type'
  | 'identify_affected_fixtures'
  | 'clarify_rain_link'
  | 'check_electrical_proximity'
  | 'check_sanitation_available'
  | 'check_utility_involvement'
  | 'check_access_point'
  | 'check_service_type'
  | 'generic_classification'
  | 'generic_clarification';

export type ConversationAnswerStatus = 'unanswered' | 'answered' | 'unclear' | 'skipped';

export interface AskedQuestion {
  questionId: string;
  questionText: string;
  questionIntent: ConversationQuestionIntent;
  targetFieldId?: string;
  targetFields: string[];
  acceptedAnswerTypes: Array<'yes_no' | 'descriptive' | 'enum' | 'free_text' | 'unknown'>;
  answerOptions?: string[];
  semanticHints: string[];
  priority: 'critical' | 'high' | 'normal' | 'optional';
  safetyCritical: boolean;
  askedAtTurn: number;
  answeredAtTurn?: number;
  answerStatus: ConversationAnswerStatus;
  category:
    | 'safety'
    | 'hypothesis'
    | 'evidence'
    | 'quote_readiness'
    | 'generic'
    | 'clarification';
  answered?: boolean;
  answerText?: string;
}

export interface CapturedFact {
  fieldId: string;
  value: string | boolean;
  source: 'explicit_customer' | 'inferred';
  confidence: 'high' | 'medium' | 'low' | 'unknown';
  capturedAtTurn: number;
  linkedQuestionId?: string;
}

export interface PendingFact {
  fieldId: string;
  reason: string;
  priority: 'critical' | 'high' | 'normal' | 'optional';
  suggestedQuestion?: string;
}

export interface ConversationTurn {
  turnNumber: number;
  customerMessage: string;
  assistantQuestion?: string;
  interpretationSnapshot?: Record<string, string | boolean>;
  evidenceSignals: EvidenceSignal[];
  contradictionSignals: ContradictionSignal[];
  hypothesisSnapshot?: HypothesisReasoningResult;
  reasoningDecisionSnapshot?: ReasoningDecision;
  notes: string[];
}

export interface ConversationMemory {
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
  contradictedFields: string[];
  unknownFields: string[];
  askedQuestions: AskedQuestion[];
  skippedQuestions: Array<{
    questionText: string;
    reason: string;
    turnNumber: number;
  }>;
  capturedFacts: CapturedFact[];
  pendingFacts: PendingFact[];
}

export interface ConversationDecision {
  turnNumber: number;
  reasoningDecision: ReasoningDecision;
  nextQuestion: string;
  nextQuestionPlan: FollowUpQuestionPlan | null;
  completionStatus: ConversationCompletionStatus;
  suggestedBusinessAction: ReasoningDecision['suggestedBusinessAction'];
  evidenceRequested: EnquiryEvidenceItem[];
  evidenceProvided: EnquiryEvidenceItem[];
  evidenceDeclined: string[];
  evidenceStillNeeded: EnquiryEvidenceItem[];
  correctionNotes: string[];
  retrievedKnowledge: KnowledgeSearchResult[];
  retrievalMode: KnowledgeRetrievalMode;
  retrievalReasons: string[];
  retrievalFiltersUsed: Record<string, string | string[] | boolean | undefined>;
  retrievalQueryText: string;
  promptPreview: string;
  structuredFactsExtracted: string[];
  guardrailResults: string[];
  finalAssistantMessage: string;
  isFinalised: boolean;
  finalisationReason?: string;
  customerFinalMessage?: string;
  businessLeadSummary?: string;
  structuredLeadPayload?: Record<string, unknown>;
  missingAdminFields: string[];
  missingTechnicalFields: string[];
  technicalQualificationStatus: 'incomplete' | 'complete';
  adminQualificationStatus: 'incomplete' | 'complete';
  overallLeadStatus: 'collecting_technical' | 'collecting_admin' | 'qualified_finalized';
  suggestedDispatchPriority?: 'emergency' | 'high' | 'medium' | 'low';
}

export interface ConversationSession {
  sessionId: string;
  businessTypeId: IndustryId;
  scenarioId: string;
  originalCustomerDescription: string;
  latestCustomerMessage: string;
  cumulativeCustomerDescription: string;
  cumulativeKnownFacts: string[];
  customerMessages: string[];
  assistantQuestions: string[];
  interpretedFields: Record<string, string | boolean>;
  inferredFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
  contradictedFields: string[];
  unknownFields: string[];
  evidenceSignals: EvidenceSignal[];
  contradictionSignals: ContradictionSignal[];
  hypothesisHistory: HypothesisReasoningResult[];
  reasoningDecisionHistory: ReasoningDecision[];
  askedQuestions: AskedQuestion[];
  skippedQuestions: Array<{
    questionText: string;
    reason: string;
    turnNumber: number;
  }>;
  evidenceRequested: EnquiryEvidenceItem[];
  evidenceProvided: EnquiryEvidenceItem[];
  evidenceDeclined: string[];
  evidenceStillNeeded: EnquiryEvidenceItem[];
  completionStatus: ConversationCompletionStatus;
  suggestedBusinessAction: ReasoningDecision['suggestedBusinessAction'];
  turns: ConversationTurn[];
  latestDecision?: ConversationDecision;
  memory: ConversationMemory;
}
