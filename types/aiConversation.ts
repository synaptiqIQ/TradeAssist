export type AiLeadQualificationStatus =
  | 'collecting_information'
  | 'safety_escalation_required'
  | 'dispatch_ready'
  | 'quote_ready'
  | 'waiting_for_evidence'
  | 'needs_human_review'
  | 'abandoned_or_incomplete';

export type AiSuggestedBusinessAction =
  | 'urgent_dispatch'
  | 'same_day_dispatch'
  | 'request_more_evidence'
  | 'refer_septic_specialist'
  | 'advise_utility_contact'
  | 'book_standard_service';

export type AiAnswerStatus = 'resolved' | 'uncertain' | 'contradictory' | 'not_addressed';

export interface AiConversationAgentOutput {
  assistantMessage: string;
  extractedFacts: Record<string, string | boolean>;
  correctedFacts: Record<string, string | boolean>;
  unresolvedAmbiguities: string[];
  safetyConcerns: string[];
  nextBestQuestion: string;
  evidenceRequests: string[];
  leadQualificationStatus: AiLeadQualificationStatus;
  suggestedBusinessAction: AiSuggestedBusinessAction;
  confidenceBand: 'high' | 'medium' | 'low' | 'unknown';
  notesForBusiness: string[];
  reasoningTraceForDebug: string;
  answerStatusByIntent?: Record<string, AiAnswerStatus>;
  readyToFinalize?: boolean;
  finalizationReason?: string;
  finalResponse?: string;
  likelyIssueSummaryForCustomer?: string;
  likelyIssueSummaryForPlumber?: string;
}
