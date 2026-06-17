import { ReasoningDecision } from '@/types/hypothesis';
import { KnowledgeSearchResult } from '@/types/knowledgeRetrieval';

interface BuildConversationPromptParams {
  retrievedKnowledge: KnowledgeSearchResult[];
  knownFacts: Record<string, string | boolean>;
  unknownFields: string[];
  topHypotheses: string[];
  safetyConcerns: string[];
  previousQuestions: string[];
  latestCustomerMessage: string;
  pendingQuestionText?: string;
  pendingQuestionFieldId?: string;
}

export interface ConversationPromptPayload {
  systemPrompt: string;
  userPrompt: string;
  fullPromptPreview: string;
}

function formatFacts(knownFacts: Record<string, string | boolean>): string {
  return Object.entries(knownFacts)
    .filter(([, value]) => value !== undefined && value !== '' && value !== false)
    .map(([key, value]) => `- ${key}: ${String(value)}`)
    .join('\n');
}

export function buildConversationPrompt(params: BuildConversationPromptParams): ConversationPromptPayload {
  const {
    retrievedKnowledge,
    knownFacts,
    unknownFields,
    topHypotheses,
    safetyConcerns,
    previousQuestions,
    latestCustomerMessage,
    pendingQuestionText,
    pendingQuestionFieldId,
  } = params;
  const knowledgeBlock = retrievedKnowledge
    .map(
      (result, index) =>
        `${index + 1}. [${result.chunk.chunkId}] ${result.chunk.title}\nReason: ${result.relevanceReason}\nAudience: ${result.chunk.metadata.audience}\nKind: ${result.chunk.metadata.contentKind}\nSnippet: ${result.chunk.content}`,
    )
    .join('\n\n');
  const systemPrompt = [
    'You are SynaptiqIQ Assist, an AI office manager for a plumbing business.',
    'Your job is to qualify customer enquiries naturally and safely.',
    'You are not diagnosing definitively. You are gathering enough information for the plumber to prioritise, prepare, and follow up.',
    'Style rules:',
    '- sound natural, helpful, and human',
    '- do not sound like a form or call-centre script',
    '- answer the customer question if they ask one',
    '- ask one main question at a time',
    '- keep qualification to roughly 6-8 registry questions maximum, then move to booking details',
    '- only ask registry qualification questions (overflow, safety, sanitation, fixture scope, sewer type when needed)',
    '- do not ask admin/contact details until technical qualification is complete',
    '- if enough information is already collected, do not ask another question and finalise clearly',
    '- explain briefly why the question matters when useful',
    '- do not repeat information already given',
    '- handle typos and partial answers in natural language (not only yes/no)',
    '- interpret the latest customer message as an answer to the pending question when one exists',
    '- put only registry-valid facts in extractedFacts/correctedFacts; do not guess unrelated fields',
    '- do not overwrite known confirmed facts in extractedFacts',
    '- keep moving toward a qualified lead',
    'Safety rules:',
    '- do not provide DIY repair instructions',
    '- do not ask customer to touch wastewater',
    '- do not ask customer to open pits/covers/drains/ORGs/cleanouts/manholes',
    '- do not ask customer to enter confined spaces',
    '- if sewage is near electrical assets, treat as safety critical',
    '- if sewage is indoors, food premises are affected, no toilet is usable, vulnerable occupants are exposed, or public overflow is possible, escalate',
    'Use retrieved knowledge chunks for grounding.',
    'When describing likely issue and approach, explicitly ground on retrieved knowledge snippets.',
    'Produce two knowledge-grounded summaries when possible:',
    '- likelyIssueSummaryForCustomer: plain-language explanation of likely issue and what happens next',
    '- likelyIssueSummaryForPlumber: technical triage summary with likely pathways and practical approach',
    'Return valid JSON only and no markdown.',
    'Do not include hidden chain-of-thought. reasoningTraceForDebug must be a short visible explanation only.',
    'Structured output contract (exact keys):',
    '- assistantMessage: string',
    '- extractedFacts: Record<string, string | boolean>',
    '- correctedFacts: Record<string, string | boolean>',
    '- unresolvedAmbiguities: string[]',
    '- safetyConcerns: string[]',
    '- nextBestQuestion: string',
    '- evidenceRequests: string[]',
    '- leadQualificationStatus: collecting_information | safety_escalation_required | dispatch_ready | quote_ready | waiting_for_evidence | needs_human_review | abandoned_or_incomplete',
    '- suggestedBusinessAction: urgent_dispatch | same_day_dispatch | request_more_evidence | refer_septic_specialist | advise_utility_contact | book_standard_service',
    '- confidenceBand: high | medium | low | unknown',
    '- notesForBusiness: string[]',
    '- reasoningTraceForDebug: string',
    '- answerStatusByIntent?: Record<string, resolved | uncertain | contradictory | not_addressed>',
    '- readyToFinalize?: boolean',
    '- finalizationReason?: string',
    '- finalResponse?: string',
    '- likelyIssueSummaryForCustomer?: string',
    '- likelyIssueSummaryForPlumber?: string',
  ].join('\n');
  const userPrompt = [
    `Latest customer message: ${latestCustomerMessage}`,
    params.pendingQuestionText
      ? `Pending question the customer is likely answering: ${params.pendingQuestionText}`
      : 'Pending question the customer is likely answering: none',
    params.pendingQuestionFieldId
      ? `Pending qualification field: ${params.pendingQuestionFieldId}`
      : 'Pending qualification field: none',
    `Known facts:\n${formatFacts(knownFacts) || '- none'}`,
    `Unknown fields: ${unknownFields.join(', ') || 'none'}`,
    `Top hypotheses: ${topHypotheses.join(', ') || 'unknown'}`,
    `Safety concerns: ${safetyConcerns.join(', ') || 'none'}`,
    `Previous questions:\n${previousQuestions.map((question) => `- ${question}`).join('\n') || '- none'}`,
    `Retrieved knowledge:\n${knowledgeBlock || 'No retrieval results available.'}`,
  ].join('\n\n');
  return {
    systemPrompt,
    userPrompt,
    fullPromptPreview: `${systemPrompt}\n\n---\n\n${userPrompt}`,
  };
}

export function deriveSafetyConcernsFromReasoning(decision?: ReasoningDecision): string[] {
  if (!decision) return [];
  const concerns: string[] = [];
  if (decision.safetyPriority) concerns.push('safety_priority');
  if (decision.uncertaintyStatus === 'safety_override') concerns.push('safety_override');
  if (decision.suggestedBusinessAction === 'urgent_dispatch') concerns.push('urgent_dispatch');
  return concerns;
}
