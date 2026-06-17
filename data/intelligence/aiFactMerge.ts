import { AskedQuestion } from '@/types/conversation';
import { AiConversationAgentOutput } from '@/types/aiConversation';
import { ConversationAnswerResolutionResult } from '@/data/intelligence/conversationAnswerResolver';
import {
  inferFieldIdFromQuestionText,
  listRegisteredFieldIds,
  resolveQualificationFieldAnswer,
} from '@/data/intelligence/qualificationFieldRegistry';
import { resolveContextualFieldAnswer } from '@/data/intelligence/naturalLanguageAnswerInference';

const REGISTRY_FIELD_IDS = new Set(listRegisteredFieldIds());
const ADMIN_FIELD_IDS = new Set([
  'customerName',
  'customerPhone',
  'jobAddress',
  'preferredContactMethod',
  'accessNotes',
]);

export type MergeDeterministicAndAiFactsParams = {
  deterministicInterpreted: Record<string, string | boolean>;
  deterministicConfirmed: Record<string, string | boolean>;
  answerResolution: ConversationAnswerResolutionResult;
  aiOutput: AiConversationAgentOutput;
  latestCustomerMessage: string;
  pendingQuestion?: AskedQuestion;
};

export type MergeDeterministicAndAiFactsResult = {
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
  mergeNotes: string[];
};

function resolveRegistryFieldFromMessage(params: {
  fieldId: string;
  latestCustomerMessage: string;
  questionContext?: string;
}): Record<string, string | boolean> | null {
  const direct = resolveQualificationFieldAnswer(
    params.fieldId,
    params.latestCustomerMessage,
    params.questionContext,
  );
  if (direct.resolved && direct.resolvedFields[params.fieldId] !== undefined) {
    return direct.resolvedFields;
  }
  const contextual = resolveContextualFieldAnswer({
    fieldId: params.fieldId,
    answerText: params.latestCustomerMessage,
    questionText: params.questionContext,
  });
  if (contextual.resolved && contextual.resolvedFields[params.fieldId] !== undefined) {
    return contextual.resolvedFields;
  }
  return null;
}

function validateRegistryFieldProposal(params: {
  fieldId: string;
  proposedValue: string | boolean;
  latestCustomerMessage: string;
  questionContext?: string;
}): { accepted: boolean; value?: string | boolean; reason: string } {
  if (!REGISTRY_FIELD_IDS.has(params.fieldId)) {
    if (!ADMIN_FIELD_IDS.has(params.fieldId)) {
      return {
        accepted: false,
        reason: `${params.fieldId} is not registry-governed or an allowed admin field.`,
      };
    }
    return {
      accepted: true,
      value: params.proposedValue,
      reason: `${params.fieldId} accepted as admin field.`,
    };
  }

  const resolved = resolveRegistryFieldFromMessage({
    fieldId: params.fieldId,
    latestCustomerMessage: params.latestCustomerMessage,
    questionContext: params.questionContext,
  });
  if (!resolved || resolved[params.fieldId] === undefined) {
    return {
      accepted: false,
      reason: `Could not validate ${params.fieldId} from customer natural-language answer.`,
    };
  }

  const registryValue = resolved[params.fieldId];
  if (String(registryValue) !== String(params.proposedValue)) {
    return {
      accepted: true,
      value: registryValue,
      reason: `Registry interpretation of customer answer overrides AI proposal for ${params.fieldId}.`,
    };
  }

  return {
    accepted: true,
    value: registryValue,
    reason: `AI proposal for ${params.fieldId} matches registry interpretation.`,
  };
}

export function mergeDeterministicAndAiFacts(
  params: MergeDeterministicAndAiFactsParams,
): MergeDeterministicAndAiFactsResult {
  const questionContext = params.pendingQuestion?.questionText;
  const pendingFieldId =
    (questionContext ? inferFieldIdFromQuestionText(questionContext) : null) ??
    params.pendingQuestion?.targetFieldId;
  const interpretedFields = { ...params.deterministicInterpreted };
  const confirmedFields = { ...params.deterministicConfirmed };
  const mergeNotes: string[] = [];

  if (params.answerResolution.resolved) {
    Object.entries(params.answerResolution.resolvedFields).forEach(([fieldId, value]) => {
      interpretedFields[fieldId] = value;
      confirmedFields[fieldId] = value;
    });
    mergeNotes.push(
      `Deterministic contextual resolution applied for turn (${params.answerResolution.reasoning.join('; ')}).`,
    );
  } else if (params.answerResolution.reasoning.length > 0) {
    mergeNotes.push(params.answerResolution.reasoning.join('; '));
  }

  for (const [fieldId, value] of Object.entries(params.aiOutput.correctedFacts ?? {})) {
    const validation = validateRegistryFieldProposal({
      fieldId,
      proposedValue: value,
      latestCustomerMessage: params.latestCustomerMessage,
      questionContext,
    });
    if (validation.accepted && validation.value !== undefined) {
      interpretedFields[fieldId] = validation.value;
      confirmedFields[fieldId] = validation.value;
      mergeNotes.push(validation.reason);
    } else {
      mergeNotes.push(`Rejected AI correction for ${fieldId}: ${validation.reason}`);
    }
  }

  for (const [fieldId, value] of Object.entries(params.aiOutput.extractedFacts ?? {})) {
    if (confirmedFields[fieldId] !== undefined) {
      mergeNotes.push(`Skipped AI extract for ${fieldId}; deterministic slot already confirmed.`);
      continue;
    }
    if (pendingFieldId && fieldId !== pendingFieldId && REGISTRY_FIELD_IDS.has(fieldId)) {
      const pendingResolution = resolveRegistryFieldFromMessage({
        fieldId: pendingFieldId,
        latestCustomerMessage: params.latestCustomerMessage,
        questionContext,
      });
      if (pendingResolution && pendingResolution[pendingFieldId] !== undefined) {
        mergeNotes.push(
          `Skipped AI extract for ${fieldId}; pending question targets ${pendingFieldId}.`,
        );
        continue;
      }
    }

    const validation = validateRegistryFieldProposal({
      fieldId,
      proposedValue: value,
      latestCustomerMessage: params.latestCustomerMessage,
      questionContext,
    });
    if (validation.accepted && validation.value !== undefined) {
      interpretedFields[fieldId] = validation.value;
      confirmedFields[fieldId] = validation.value;
      mergeNotes.push(validation.reason);
    } else {
      mergeNotes.push(`Rejected AI extract for ${fieldId}: ${validation.reason}`);
    }
  }

  if (
    pendingFieldId &&
    confirmedFields[pendingFieldId] === undefined &&
    !params.answerResolution.resolved
  ) {
    const pendingFallback = resolveRegistryFieldFromMessage({
      fieldId: pendingFieldId,
      latestCustomerMessage: params.latestCustomerMessage,
      questionContext,
    });
    if (pendingFallback && pendingFallback[pendingFieldId] !== undefined) {
      interpretedFields[pendingFieldId] = pendingFallback[pendingFieldId];
      confirmedFields[pendingFieldId] = pendingFallback[pendingFieldId];
      mergeNotes.push(
        `Pending-question fallback resolved ${pendingFieldId} from natural-language answer.`,
      );
    }
  }

  return { interpretedFields, confirmedFields, mergeNotes };
}

export function getPendingQuestionContext(sessionAskedQuestions: AskedQuestion[]): {
  pendingQuestion?: AskedQuestion;
  pendingQuestionText?: string;
  pendingQuestionFieldId?: string;
} {
  const pendingQuestion = [...sessionAskedQuestions]
    .reverse()
    .find((item) => !item.answered && item.answerStatus !== 'answered');
  if (!pendingQuestion) return {};
  const pendingQuestionText = pendingQuestion.questionText;
  const pendingQuestionFieldId =
    inferFieldIdFromQuestionText(pendingQuestionText) ?? pendingQuestion.targetFieldId;
  return { pendingQuestion, pendingQuestionText, pendingQuestionFieldId };
}
