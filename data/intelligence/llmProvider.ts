import { AiConversationAgentOutput } from '@/types/aiConversation';
import {
  inferFieldIdFromQuestionText,
  resolveQualificationFieldAnswer,
} from '@/data/intelligence/qualificationFieldRegistry';

export type LlmConversationMode = 'deterministic_only' | 'ai_live' | 'ai_mock';

export interface GenerateConversationTurnRequest {
  businessTypeId: string;
  conversationHistory: string[];
  latestCustomerMessage: string;
  currentKnownFacts: Record<string, string | boolean>;
  currentReasoningDecision?: unknown;
  currentHypotheses: string[];
  retrievedKnowledgeChunks: unknown[];
  previousQuestionsAsked: string[];
  evidenceAlreadyRequested: string[];
  pendingQuestionText?: string;
  pendingQuestionFieldId?: string;
  pendingQuestionIntent?: string;
}

export interface ConversationLlmProvider {
  generateStructuredConversationTurn(
    input: GenerateConversationTurnRequest,
  ): Promise<AiConversationAgentOutput>;
}

export class LiveApiLlmProvider implements ConversationLlmProvider {
  constructor(private readonly baseUrl = process.env.EXPO_PUBLIC_AI_SERVER_URL ?? 'http://localhost:8787') {}

  async generateStructuredConversationTurn(
    input: GenerateConversationTurnRequest,
  ): Promise<AiConversationAgentOutput> {
    const response = await fetch(`${this.baseUrl}/api/conversation-turn`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`AI live request failed (${response.status}): ${text}`);
    }
    const payload = (await response.json()) as { output: AiConversationAgentOutput };
    return payload.output;
  }
}

export class MockLlmProvider implements ConversationLlmProvider {
  async generateStructuredConversationTurn(
    input: GenerateConversationTurnRequest,
  ): Promise<AiConversationAgentOutput> {
    const message = input.latestCustomerMessage.toLowerCase();
    const extractedFacts: Record<string, string | boolean> = {};
    const pendingFieldId =
      input.pendingQuestionFieldId ??
      (input.pendingQuestionText
        ? inferFieldIdFromQuestionText(input.pendingQuestionText) ?? undefined
        : undefined);
    const deterministicSafetyPriority =
      (input.currentReasoningDecision as { safetyPriority?: boolean } | undefined)
        ?.safetyPriority === true;

    if (pendingFieldId) {
      const pendingResolution = resolveQualificationFieldAnswer(
        pendingFieldId,
        input.latestCustomerMessage,
        input.pendingQuestionText,
      );
      if (
        pendingResolution.resolved &&
        pendingResolution.resolvedFields[pendingFieldId] !== undefined
      ) {
        extractedFacts[pendingFieldId] = pendingResolution.resolvedFields[pendingFieldId];
      }
    }

    // Simulate noisy AI extraction that merge layer should reject when it conflicts with NL resolution.
    if ((message.includes('yes') || message.includes('overflow')) && !pendingFieldId) {
      extractedFacts.outsideOverflowActive = true;
      extractedFacts.overflowStatus = 'outside';
    }
    if (message.includes('smell') || message.includes('sewage') || message.includes('dirty water')) {
      extractedFacts.sewageOdor = true;
      extractedFacts.outsideOverflowType = 'sewage_or_dirty_wastewater';
    }
    if (message.includes('rainwater') || message.includes('clear water')) {
      extractedFacts.sewageOdor = false;
      extractedFacts.outsideOverflowType = 'clear_rainwater_or_stormwater';
    }
    const sufficientForDispatch =
      (input.currentKnownFacts.outsideOverflowActive === true ||
        extractedFacts.outsideOverflowActive === true) &&
      ((input.currentKnownFacts.sewageOdor === true || extractedFacts.sewageOdor === true) ||
        input.currentKnownFacts.outsideOverflowType === 'sewage_or_dirty_wastewater') &&
      (input.currentKnownFacts.electricalProximity === false ||
        input.currentKnownFacts.waterNearElectricals === false ||
        message.includes('not near electrical')) &&
      !pendingFieldId;
    const readyToFinalize = deterministicSafetyPriority || sufficientForDispatch;
    return {
      assistantMessage:
        deterministicSafetyPriority
          ? 'Thanks — based on what you described, this should be treated as safety-critical now. Please keep people clear of the affected area while we prioritise this urgently.'
          : readyToFinalize
            ? 'Thanks, that gives us enough detail to proceed. We will prioritise this as a sewer/drainage service follow-up and move to next action.'
          : "Thanks — that helps. Could you tell me if any toilets, showers, sinks, or floor wastes inside are also backing up or gurgling?",
      extractedFacts,
      correctedFacts: {},
      unresolvedAmbiguities: [],
      safetyConcerns: deterministicSafetyPriority ? ['deterministic_safety_priority'] : [],
      nextBestQuestion: deterministicSafetyPriority
        ? 'Is everyone safely away from any electrical points or contaminated overflow areas right now?'
        : readyToFinalize
          ? ''
        : 'Are any toilets, showers, sinks, or floor wastes inside backing up or gurgling?',
      evidenceRequests: [],
      leadQualificationStatus: deterministicSafetyPriority
        ? 'safety_escalation_required'
        : readyToFinalize
          ? 'dispatch_ready'
        : 'collecting_information',
      suggestedBusinessAction: deterministicSafetyPriority
        ? 'urgent_dispatch'
        : readyToFinalize
          ? 'same_day_dispatch'
        : 'request_more_evidence',
      confidenceBand: 'medium',
      notesForBusiness: ['Mock AI provider used'],
      reasoningTraceForDebug:
        deterministicSafetyPriority
          ? 'Elevated to safety escalation because deterministic reasoning flagged a high-risk condition that the assistant should reflect clearly.'
          : readyToFinalize
            ? 'Collected enough consistent sewer-overflow facts and safety context to finalize and proceed.'
          : 'Asked about internal fixtures because outside overflow plus sewage cues can indicate main drain involvement.',
      answerStatusByIntent: {
        confirm_outside_overflow:
          extractedFacts.outsideOverflowActive === true ? 'resolved' : 'not_addressed',
        classify_outside_overflow_type:
          extractedFacts.outsideOverflowType !== undefined ? 'resolved' : 'not_addressed',
      },
      readyToFinalize,
      finalizationReason: readyToFinalize
        ? 'Sufficient consistent facts for operational action without another clarifying question.'
        : undefined,
      finalResponse: readyToFinalize
        ? 'We have enough information and will proceed with the next dispatch/booking action now.'
        : undefined,
    };
  }
}
