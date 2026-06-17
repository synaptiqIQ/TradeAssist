import { z } from 'zod';

export const aiConversationAgentOutputSchema = z.object({
  assistantMessage: z.string().min(1),
  extractedFacts: z.record(z.string(), z.union([z.string(), z.boolean()])),
  correctedFacts: z.record(z.string(), z.union([z.string(), z.boolean()])),
  unresolvedAmbiguities: z.array(z.string()),
  safetyConcerns: z.array(z.string()),
  nextBestQuestion: z.string(),
  evidenceRequests: z.array(z.string()),
  leadQualificationStatus: z.enum([
    'collecting_information',
    'safety_escalation_required',
    'dispatch_ready',
    'quote_ready',
    'waiting_for_evidence',
    'needs_human_review',
    'abandoned_or_incomplete',
  ]),
  suggestedBusinessAction: z.enum([
    'urgent_dispatch',
    'same_day_dispatch',
    'request_more_evidence',
    'refer_septic_specialist',
    'advise_utility_contact',
    'book_standard_service',
  ]),
  confidenceBand: z.enum(['high', 'medium', 'low', 'unknown']),
  notesForBusiness: z.array(z.string()),
  reasoningTraceForDebug: z.string(),
  answerStatusByIntent: z
    .record(
      z.string(),
      z.enum(['resolved', 'uncertain', 'contradictory', 'not_addressed']),
    )
    .optional(),
  readyToFinalize: z.boolean().optional(),
  finalizationReason: z.string().optional(),
  finalResponse: z.string().optional(),
  likelyIssueSummaryForCustomer: z.string().optional(),
  likelyIssueSummaryForPlumber: z.string().optional(),
});

export type AiConversationAgentOutputSchema = z.infer<typeof aiConversationAgentOutputSchema>;
