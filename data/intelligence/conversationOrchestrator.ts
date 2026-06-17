import {
  evaluateQuoteReadinessFailures,
  getMissingRequiredFieldIds,
  getMissingRequiredFields,
} from '@/data/intelligence/engine';
import { buildRequestedEvidence } from '@/data/intelligence/evidencePlanner';
import { generateNextFollowUpQuestion } from '@/data/intelligence/followUpQuestionGenerator';
import { evaluateHypothesisReasoning } from '@/data/intelligence/hypothesisEngine';
import { interpretNaturalLanguageIntake } from '@/data/intelligence/naturalLanguageInterpreter';
import { resolveConversationAnswer } from '@/data/intelligence/conversationAnswerResolver';
import {
  areIntentSlotsSatisfied,
  areBlockedDrainCoreSlotsSatisfied,
  buildQuestionFingerprint,
  countRegistryQualificationQuestionsAsked,
  isBlockedDrainTechnicalQualificationComplete,
  isQualificationQuestionBlocked,
  isQuestionBlockedBySlotPolicy,
  isSlotFilled,
  MAX_REGISTRY_QUALIFICATION_QUESTIONS,
  pickNextUnresolvedSlotQuestion,
} from '@/data/intelligence/conversationSlotFiller';
import {
  getClarifierQuestionForField,
  getConsumerQuestionForField,
  getIntentForFieldId,
  hasEstablishedBlockedDrainContext,
  inferFieldIdFromQuestionText,
} from '@/data/intelligence/qualificationFieldRegistry';
import { retrieveKnowledgeForConversation } from '@/data/intelligence/knowledgeRetriever';
import {
  buildConversationPrompt,
  deriveSafetyConcernsFromReasoning,
} from '@/data/intelligence/conversationPromptBuilder';
import { generateAiConversationTurn } from '@/data/intelligence/aiConversationAgent';
import {
  getPendingQuestionContext,
  mergeDeterministicAndAiFacts,
} from '@/data/intelligence/aiFactMerge';
import { validateAiConversationOutput } from '@/data/intelligence/conversationGuardrails';
import { electricianIntelligenceConfig } from '@/data/intelligence/electrician';
import { landscaperIntelligenceConfig } from '@/data/intelligence/landscaper';
import { plumberIntelligenceConfig } from '@/data/intelligence/plumber';
import { buildReasoningDecision } from '@/data/intelligence/reasoningDecisionEngine';
import { EnquiryEvidenceItem } from '@/types';
import {
  ConversationCompletionStatus,
  ConversationDecision,
  ConversationQuestionIntent,
  ConversationSession,
  IndustryId,
} from '@/types';
import { FollowUpQuestionPlan, NaturalLanguageInterpretationResult } from '@/types/intelligence';
import { KnowledgeRetrievalMode } from '@/types/knowledgeRetrieval';
import { LlmConversationMode } from './llmProvider';

const SAFETY_CRITICAL_FIELDS = new Set([
  'waterNearElectricals',
  'electricalProximity',
  'sewageOverflow',
  'floodingNow',
  'gasSmellNow',
]);

const EVIDENCE_PROVIDED_TOKENS = [
  'uploaded',
  'sent photo',
  'sent video',
  'attached',
  'cctv report',
  'here is the photo',
  'here is a photo',
  'i can send photos',
];

const EVIDENCE_DECLINED_TOKENS = [
  "can't provide photos",
  'cannot provide photos',
  'no photos',
  'cant send photos',
  "can't send photos",
  'unable to provide',
];

const BUSINESS_CONFIG_BY_ID = {
  plumber: plumberIntelligenceConfig,
  electrician: electricianIntelligenceConfig,
  landscaper: landscaperIntelligenceConfig,
  generic: plumberIntelligenceConfig,
} as const;

function createSessionId() {
  return `conv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeQuestion(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const QUESTION_STOPWORDS = new Set([
  'is',
  'the',
  'a',
  'an',
  'or',
  'and',
  'to',
  'if',
  'it',
  'this',
  'that',
  'of',
  'for',
  'can',
  'you',
  'any',
  'now',
  'right',
  'has',
  'have',
  'be',
  'are',
  'do',
  'does',
]);

function toQuestionTokenSet(text: string): Set<string> {
  return new Set(
    normalizeQuestion(text)
      .split(' ')
      .filter((token) => token.length > 2 && !QUESTION_STOPWORDS.has(token)),
  );
}

function questionSimilarity(a: string, b: string): number {
  const aTokens = toQuestionTokenSet(a);
  const bTokens = toQuestionTokenSet(b);
  if (aTokens.size === 0 || bTokens.size === 0) return 0;
  const intersection = [...aTokens].filter((token) => bTokens.has(token)).length;
  const union = new Set([...aTokens, ...bTokens]).size;
  return union === 0 ? 0 : intersection / union;
}

function isOverflowContinuityQuestion(text: string): boolean {
  const normalized = normalizeQuestion(text);
  const mentionsOverflow = /(overflow|sewage|wastewater|outside drain|gully)/.test(normalized);
  const mentionsContinuity = /(ongoing|without stopping|stopped|come and go|right now|currently happening|active now)/.test(
    normalized,
  );
  return mentionsOverflow && mentionsContinuity;
}

function isInsideOverflowSafetyQuestion(question: string): boolean {
  const normalized = normalizeQuestion(question);
  return (
    (normalized.includes('electrical') ||
      normalized.includes('switchboard') ||
      normalized.includes('power point')) &&
    (normalized.includes('overflow') ||
      normalized.includes('water') ||
      normalized.includes('sewage') ||
      normalized.includes('wastewater'))
  );
}

function isFixtureScopeQuestion(question: string): boolean {
  const normalized = normalizeQuestion(question);
  return (
    (normalized.includes('fixture') &&
      (normalized.includes('one') ||
        normalized.includes('multiple') ||
        normalized.includes('other'))) ||
    (normalized.includes('gurgling') &&
      (normalized.includes('toilet') ||
        normalized.includes('shower') ||
        normalized.includes('sink') ||
        normalized.includes('floor waste'))) ||
    (normalized.includes('backing up') &&
      (normalized.includes('toilet') || normalized.includes('shower')))
  );
}

function isSemanticallyRepeatedQuestion(
  question: string,
  previousQuestions: string[],
  threshold = 0.58,
): boolean {
  return previousQuestions.some((previous) => {
    if (
      isOverflowContinuityQuestion(question) &&
      isOverflowContinuityQuestion(previous)
    ) {
      return true;
    }
    if (isFixtureScopeQuestion(question) && isFixtureScopeQuestion(previous)) {
      return true;
    }
    if (isInsideOverflowSafetyQuestion(question) && isInsideOverflowSafetyQuestion(previous)) {
      return true;
    }
    return questionSimilarity(question, previous) >= threshold;
  });
}


function hasKnownValue(
  fieldId: string,
  interpretedFields: Record<string, string | boolean>,
  confirmedFields: Record<string, string | boolean>,
): boolean {
  return isSlotFilled(fieldId, interpretedFields, confirmedFields);
}

function isAtomicQuestion(question: string): boolean {
  const normalized = normalizeQuestion(question);
  if (normalized.includes('classify this correctly')) return false;
  if (normalized.includes('active leaking') && normalized.includes('hot water')) return false;
  if (normalized.includes('water or sewage overflowing')) return true;
  if (normalized.includes('won t drain')) return true;
  if (normalized.includes('outside drain or gully right now')) return true;
  if (normalized.includes('smell like sewage or look like dirty wastewater')) return true;
  if (normalized.includes('does this only happen during or after rain')) return true;
  if (normalized.includes('toilets showers sinks or floor wastes')) return true;
  const domains = {
    overflow: /(overflow|outside drain|outside gully)/.test(normalized),
    waterType: /(sewage|dirty wastewater|clear rainwater|rainwater)/.test(normalized),
    rainLinked: /(rain|dry weather|after rain)/.test(normalized),
    fixtureScope: /(one fixture|multiple fixtures|toilets|showers|sinks|floor wastes|gurgling|backing up)/.test(normalized),
    utility: /(neighbours|neighbors|street|footpath|manhole)/.test(normalized),
    access: /(org|cleanout|inspection opening|boundary trap|test tee|access point)/.test(normalized),
  };
  const domainCount = Object.values(domains).filter(Boolean).length;
  if (normalized.includes(' and does it happen ') || normalized.includes(' or does it happen ')) {
    return false;
  }
  return domainCount <= 1;
}

function getAtomicQuestionByTargetField(
  targetFieldId: string | undefined,
  interpretedFields: Record<string, string | boolean>,
  confirmedFields: Record<string, string | boolean> = {},
): string | null {
  if (!targetFieldId) return null;
  if (isSlotFilled(targetFieldId, interpretedFields, confirmedFields)) return null;
  const registryQuestion = getConsumerQuestionForField(targetFieldId, {
    interpretedFields,
    confirmedFields,
  });
  if (registryQuestion) return registryQuestion;
  if (targetFieldId === 'issueType') {
    const blockedContext =
      (interpretedFields.issueType as string)?.includes('drain') ||
      (interpretedFields.issueType as string)?.includes('sewer') ||
      interpretedFields.sewageOdor === true ||
      interpretedFields.outsideOverflowType === 'sewage_or_dirty_wastewater' ||
      String(interpretedFields.jobDescription ?? '')
        .toLowerCase()
        .includes('blocked');
    if (blockedContext) {
      if (isSlotFilled('overflowStatus', interpretedFields, confirmedFields)) {
        return null;
      }
      return (
        getConsumerQuestionForField('overflowStatus', {
          interpretedFields,
          confirmedFields,
        }) ?? null
      );
    }
  }
  return null;
}

function pickFirstAllowedQualificationQuestion(
  candidates: Array<string | null | undefined>,
  slotContext: {
    interpretedFields: Record<string, string | boolean>;
    confirmedFields: Record<string, string | boolean>;
  },
): string | null {
  for (const candidate of candidates) {
    if (!candidate?.trim()) continue;
    if (
      isQualificationQuestionBlocked({
        questionText: candidate,
        interpretedFields: slotContext.interpretedFields,
        confirmedFields: slotContext.confirmedFields,
      })
    ) {
      continue;
    }
    return candidate;
  }
  return null;
}

function getBlockedDrainOutsideAtomicQuestion(params: {
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
  normalizedDescription: string;
}): { question: string; targetFieldId: string } | null {
  const { interpretedFields, confirmedFields, normalizedDescription } = params;
  const blockedOutsideContext =
    (interpretedFields.issueType as string)?.includes('drain') ||
    normalizedDescription.includes('blocked drain outside') ||
    normalizedDescription.includes('outside drain') ||
    normalizedDescription.includes('outside gully') ||
    normalizedDescription.includes('outside overflow');
  if (!blockedOutsideContext) return null;

  if (!hasKnownValue('overflowStatus', interpretedFields, confirmedFields)) {
    const question = getConsumerQuestionForField('overflowStatus', {
      interpretedFields,
      confirmedFields,
    });
    if (question) {
      return {
        question,
        targetFieldId: 'overflowStatus',
      };
    }
  }

  const overflowStatus = String(
    confirmedFields.overflowStatus ?? interpretedFields.overflowStatus ?? '',
  );
  const outsideOverflow = overflowStatus === 'outside' || overflowStatus === 'both';
  if (
    outsideOverflow &&
    !hasKnownValue('sewageOdor', interpretedFields, confirmedFields)
  ) {
    return {
      question:
        'Does it smell like sewage or look like dirty wastewater, or is it more like clear rainwater?',
      targetFieldId: 'sewageOdor',
    };
  }

  if (!hasKnownValue('rainLinked', interpretedFields, confirmedFields)) {
    return {
      question: 'Does this only happen during or after rain?',
      targetFieldId: 'rainLinked',
    };
  }

  if (!hasKnownValue('crossFixtureBackflow', interpretedFields, confirmedFields)) {
    return {
      question:
        'Are any toilets, showers, sinks, or floor wastes inside backing up or gurgling?',
      targetFieldId: 'crossFixtureBackflow',
    };
  }

  if (!hasKnownValue('utilityMainSuspected', interpretedFields, confirmedFields)) {
    return {
      question:
        'Are neighbours affected, or is there overflow from the street, footpath, or manhole?',
      targetFieldId: 'utilityMainSuspected',
    };
  }

  if (!hasKnownValue('accessPointAvailable', interpretedFields, confirmedFields)) {
    return {
      question:
        'Is there an accessible ORG/inspection opening/boundary trap or cleanout/test tee on site?',
      targetFieldId: 'accessPointAvailable',
    };
  }

  return null;
}

function toQuestionCategory(source: string): ConversationSession['askedQuestions'][number]['category'] {
  if (source === 'safety-critical') return 'safety';
  if (source === 'hypothesis-differentiating') return 'hypothesis';
  if (source === 'quote-readiness') return 'quote_readiness';
  return 'generic';
}

function deriveQuestionIntent(params: {
  questionText: string;
  targetFieldId?: string;
}): ConversationQuestionIntent {
  const { questionText, targetFieldId } = params;
  const normalized = normalizeQuestion(questionText);
  const registryFieldId = inferFieldIdFromQuestionText(questionText);
  if (registryFieldId) {
    return getIntentForFieldId(registryFieldId);
  }
  if (
    targetFieldId === 'overflowStatus' ||
    normalized.includes('outside drain or gully right now') ||
    normalized.includes('water or sewage overflowing') ||
    normalized.includes('won t drain') ||
    normalized.includes('pooling or visible') ||
    normalized.includes('wastewater currently pooling') ||
    (normalized.includes('inside') &&
      (normalized.includes('sewage') ||
        normalized.includes('overflow') ||
        normalized.includes('wastewater') ||
        normalized.includes('backing up'))) ||
    (normalized.includes('currently overflowing') && !normalized.includes('inside'))
  ) {
    return 'confirm_outside_overflow';
  }
  if (isInsideOverflowSafetyQuestion(questionText)) {
    return 'check_electrical_proximity';
  }
  if (
    targetFieldId === 'sewageOdor' ||
    targetFieldId === 'outsideOverflowType' ||
    normalized.includes('dirty wastewater') ||
    normalized.includes('clear rainwater')
  ) {
    return 'classify_outside_overflow_type';
  }
  if (
    targetFieldId === 'affectedFixtureCount' ||
    targetFieldId === 'affectedFixtures' ||
    targetFieldId === 'crossFixtureBackflow'
  ) {
    return 'identify_affected_fixtures';
  }
  if (targetFieldId === 'rainLinked' || normalized.includes('after rain')) {
    return 'clarify_rain_link';
  }
  if (
    targetFieldId === 'electricalProximity' ||
    targetFieldId === 'waterNearElectricals'
  ) {
    return 'check_electrical_proximity';
  }
  if (targetFieldId === 'utilityMainSuspected') return 'check_utility_involvement';
  if (targetFieldId === 'accessPointAvailable') return 'check_access_point';
  if (targetFieldId === 'sewerServiceType') return 'check_service_type';
  if (
    targetFieldId === 'sanitationAvailable' ||
    normalized.includes('working toilet available')
  ) {
    return 'check_sanitation_available';
  }
  if (targetFieldId === 'issueType') return 'generic_classification';
  return 'generic_clarification';
}

function isIntentResolved(
  intent: ConversationQuestionIntent,
  interpretedFields: Record<string, string | boolean>,
  confirmedFields: Record<string, string | boolean>,
): boolean {
  return areIntentSlotsSatisfied(intent, interpretedFields, confirmedFields);
}

function hasRecentlyAskedIntent(
  askedQuestions: ConversationSession['askedQuestions'],
  intent: ConversationQuestionIntent,
  turnNumber: number,
  cooldownTurns = 12,
): boolean {
  return askedQuestions.some(
    (item) =>
      item.questionIntent === intent &&
      turnNumber - item.askedAtTurn <= cooldownTurns,
  );
}

function shouldFinalizeWithoutQuestion(params: {
  completionStatus: ConversationCompletionStatus;
  suggestedBusinessAction: ConversationDecision['suggestedBusinessAction'];
}): boolean {
  const { completionStatus, suggestedBusinessAction } = params;
  return (
    completionStatus === 'dispatch_ready' ||
    completionStatus === 'quote_ready' ||
    completionStatus === 'safety_escalation_required' ||
    suggestedBusinessAction === 'urgent_dispatch'
  );
}

function getIntentMetadata(intent: ConversationQuestionIntent): {
  targetFields: string[];
  acceptedAnswerTypes: Array<'yes_no' | 'descriptive' | 'enum' | 'free_text' | 'unknown'>;
  answerOptions: string[];
  semanticHints: string[];
} {
  if (intent === 'confirm_outside_overflow') {
    return {
      targetFields: ['overflowStatus', 'outsideOverflowActive', 'currentSymptom'],
      acceptedAnswerTypes: ['yes_no', 'descriptive', 'unknown'],
      answerOptions: ['yes', 'no', 'not sure'],
      semanticHints: [
        'overflow',
        'outside drain',
        'gully',
        'wastewater',
        'water coming out',
        'bubbling',
        'coming up',
      ],
    };
  }
  if (intent === 'classify_outside_overflow_type') {
    return {
      targetFields: ['sewageOdor', 'outsideOverflowType'],
      acceptedAnswerTypes: ['descriptive', 'yes_no', 'unknown'],
      answerOptions: ['sewage/dirty', 'clear/rainwater', 'not sure'],
      semanticHints: ['sewage', 'dirty water', 'rainwater', 'stormwater', 'smell', 'foul'],
    };
  }
  if (intent === 'identify_affected_fixtures') {
    return {
      targetFields: ['affectedFixtureCount', 'affectedFixtures', 'crossFixtureBackflow'],
      acceptedAnswerTypes: ['descriptive', 'yes_no', 'enum'],
      answerOptions: ['single', 'multiple', 'unknown'],
      semanticHints: ['toilet', 'shower', 'sink', 'floor waste', 'gurgling', 'backs up'],
    };
  }
  if (intent === 'clarify_rain_link') {
    return {
      targetFields: ['rainLinked', 'stormwaterOrWetWeatherSignal'],
      acceptedAnswerTypes: ['yes_no', 'descriptive', 'unknown'],
      answerOptions: ['rain-linked', 'dry weather too', 'not sure'],
      semanticHints: ['after rain', 'during storms', 'dry weather'],
    };
  }
  if (intent === 'check_electrical_proximity') {
    return {
      targetFields: ['electricalProximity', 'safetyFlags'],
      acceptedAnswerTypes: ['yes_no', 'descriptive', 'unknown'],
      answerOptions: ['near electrical', 'not near electrical', 'not sure'],
      semanticHints: ['switchboard', 'power points', 'wiring', 'meter box', 'appliances'],
    };
  }
  if (intent === 'check_utility_involvement') {
    return {
      targetFields: ['utilityMainSuspected'],
      acceptedAnswerTypes: ['yes_no', 'descriptive', 'unknown'],
      answerOptions: ['yes', 'no', 'unknown'],
      semanticHints: ['neighbours', 'street', 'manhole', 'utility'],
    };
  }
  if (intent === 'check_access_point') {
    return {
      targetFields: ['accessPointAvailable'],
      acceptedAnswerTypes: ['yes_no', 'descriptive', 'unknown'],
      answerOptions: ['yes', 'no', 'unknown'],
      semanticHints: ['org', 'cleanout', 'inspection opening', 'boundary trap'],
    };
  }
  if (intent === 'check_service_type') {
    return {
      targetFields: ['sewerServiceType'],
      acceptedAnswerTypes: ['enum', 'descriptive'],
      answerOptions: ['mains sewer', 'septic', 'unknown'],
      semanticHints: ['mains sewer', 'septic', 'onsite wastewater'],
    };
  }
  if (intent === 'check_sanitation_available') {
    return {
      targetFields: ['sanitationAvailable'],
      acceptedAnswerTypes: ['yes_no', 'descriptive', 'unknown'],
      answerOptions: ['yes', 'no', 'not sure'],
      semanticHints: ['working toilet', 'toilet available', 'all toilets blocked', 'backing up'],
    };
  }
  return {
    targetFields: ['issueType'],
    acceptedAnswerTypes: ['free_text', 'descriptive', 'unknown'],
    answerOptions: [],
    semanticHints: ['classification', 'main symptom'],
  };
}

function isQuestionRepeated(params: {
  questionText: string;
  targetFieldId?: string;
  askedQuestions: ConversationSession['askedQuestions'];
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
  turnNumber?: number;
}): { repeated: boolean; reason?: string } {
  const intent = deriveQuestionIntent({
    questionText: params.questionText,
    targetFieldId: params.targetFieldId,
  });
  const slotBlock = isQuestionBlockedBySlotPolicy({
    questionText: params.questionText,
    targetFieldId: params.targetFieldId,
    intent,
    askedQuestions: params.askedQuestions,
    interpretedFields: params.interpretedFields,
    confirmedFields: params.confirmedFields,
  });
  if (slotBlock.blocked) {
    return { repeated: true, reason: slotBlock.reason };
  }
  const fingerprint = buildQuestionFingerprint({
    intent,
    targetFieldId: params.targetFieldId,
    questionText: params.questionText,
  });
  const matchingFingerprintQuestions = params.askedQuestions.filter(
    (asked) =>
      buildQuestionFingerprint({
        intent: asked.questionIntent,
        targetFieldId: asked.targetFieldId,
        questionText: asked.questionText,
      }).replace(/::clarifier$/, '') === fingerprint.replace(/::clarifier$/, ''),
  );
  const allowParaphraseReask =
    fingerprint.endsWith('::clarifier') &&
    Boolean(params.targetFieldId) &&
    matchingFingerprintQuestions.length === 1 &&
    !matchingFingerprintQuestions[0].answered &&
    matchingFingerprintQuestions[0].answerStatus !== 'answered' &&
    !isSlotFilled(params.targetFieldId!, params.interpretedFields, params.confirmedFields);
  const unresolvedSafetyIntent =
    intent === 'check_electrical_proximity' &&
    !isIntentResolved(intent, params.interpretedFields, params.confirmedFields);
  if (params.turnNumber !== undefined) {
    const recentSameIntentCount = params.askedQuestions.filter(
      (item) =>
        item.questionIntent === intent &&
        params.turnNumber !== undefined &&
        params.turnNumber - item.askedAtTurn <= 8,
    ).length;
    if (recentSameIntentCount >= 2 && !unresolvedSafetyIntent) {
      return {
        repeated: true,
        reason: `Intent ${intent} hit ambiguity retry limit.`,
      };
    }
  }
  if (
    isIntentResolved(intent, params.interpretedFields, params.confirmedFields) &&
    params.turnNumber !== undefined &&
    hasRecentlyAskedIntent(params.askedQuestions, intent, params.turnNumber)
  ) {
    return {
      repeated: true,
      reason: `Intent ${intent} already resolved recently.`,
    };
  }
  const normalized = normalizeQuestion(params.questionText);
  const broadSymptomClassifier =
    normalized.includes('inside overflow') ||
    normalized.includes('outside overflow') ||
    normalized.includes('one multiple fixtures') ||
    normalized.includes('one fixture multiple fixtures') ||
    normalized.includes('single most important current symptom');
  if (
    broadSymptomClassifier &&
    (hasKnownValue('overflowStatus', params.interpretedFields, params.confirmedFields) ||
      hasKnownValue('outsideOverflowActive', params.interpretedFields, params.confirmedFields) ||
      hasKnownValue('currentSymptom', params.interpretedFields, params.confirmedFields))
  ) {
    return {
      repeated: true,
      reason: 'Broad symptom classifier already answered by known outside-overflow state.',
    };
  }
  if (
    !allowParaphraseReask &&
    isInsideOverflowSafetyQuestion(params.questionText) &&
    Object.prototype.hasOwnProperty.call(params.confirmedFields, 'overflowStatus') &&
    params.confirmedFields.overflowStatus === 'none_or_unknown'
  ) {
    return {
      repeated: true,
      reason: 'Inside overflow already confirmed as none.',
    };
  }
  if (!allowParaphraseReask) {
    const equivalentAlreadyAsked = params.askedQuestions.some((asked) => {
      const askedNormalized = normalizeQuestion(asked.questionText);
      if (askedNormalized === normalized) return true;
      if (params.targetFieldId && asked.targetFieldId === params.targetFieldId) {
        return asked.answered || asked.answerStatus === 'answered';
      }
      if (
        askedNormalized.includes('inside outside or both') &&
        normalized.includes('inside outside or both')
      ) {
        return true;
      }
      if (
        askedNormalized.includes('one fixture') &&
        normalized.includes('one fixture')
      ) {
        return true;
      }
      if (
        askedNormalized.includes('during or just after rain') &&
        normalized.includes('during or just after rain')
      ) {
        return true;
      }
      return false;
    });
    if (equivalentAlreadyAsked) {
      return { repeated: true, reason: 'Equivalent question already asked earlier.' };
    }
    const recentQuestions = params.askedQuestions
      .slice(-3)
      .map((item) => item.questionText);
    if (isSemanticallyRepeatedQuestion(params.questionText, recentQuestions)) {
      return {
        repeated: true,
        reason: 'Semantically similar question was asked recently.',
      };
    }
  }
  if (params.targetFieldId === 'overflowStatus' && !allowParaphraseReask) {
    const priorOverflowQuestion = params.askedQuestions.find(
      (item) =>
        item.targetFieldId === 'overflowStatus' ||
        item.questionIntent === 'confirm_outside_overflow' ||
        normalizeQuestion(item.questionText).includes('outside drain or gully'),
    );
    if (priorOverflowQuestion) {
      const slotStillOpen = !isSlotFilled(
        'overflowStatus',
        params.interpretedFields,
        params.confirmedFields,
      );
      const priorUnanswered =
        !priorOverflowQuestion.answered && priorOverflowQuestion.answerStatus !== 'answered';
      const isClarifierQuestion =
        normalized.startsWith('just to check') ||
        normalized.startsWith('just to confirm') ||
        normalized.startsWith('no problem') ||
        normalized.startsWith('no worries');
      if (!(priorUnanswered && slotStillOpen && isClarifierQuestion)) {
        const withinCooldown =
          params.turnNumber === undefined ||
          params.turnNumber - priorOverflowQuestion.askedAtTurn <= 8;
        if (withinCooldown) {
          return {
            repeated: true,
            reason: 'Overflow-status question already asked recently (cooldown active).',
          };
        }
      }
    }
  }

  if (params.targetFieldId) {
    if (
      hasKnownValue(
        params.targetFieldId,
        params.interpretedFields,
        params.confirmedFields,
      )
    ) {
      return { repeated: true, reason: 'Target field is already answered.' };
    }
  }
  return { repeated: false };
}

function dedupeBy<T>(items: T[], keyFn: (item: T) => string): T[] {
  const map = new Map<string, T>();
  items.forEach((item) => {
    map.set(keyFn(item), item);
  });
  return [...map.values()];
}

function detectExplicitCorrection(message: string): boolean {
  const text = message.toLowerCase();
  return (
    text.includes('actually') ||
    text.includes('correction') ||
    text.includes('i was wrong') ||
    text.includes('not anymore') ||
    text.includes('changed') ||
    text.includes('instead')
  );
}

function getMostRecentUnansweredQuestion(
  askedQuestions: ConversationSession['askedQuestions'],
): ConversationSession['askedQuestions'][number] | undefined {
  const unanswered = [...askedQuestions].reverse().filter(
    (question) => !question.answered && question.answerStatus !== 'answered',
  );
  const technicalQuestion = unanswered.find(
    (question) => question.targetFieldId && !ADMIN_FIELD_IDS.includes(question.targetFieldId),
  );
  return technicalQuestion ?? unanswered[0];
}

const CUMULATIVE_PREFERENCE_FIELDS = new Set([
  'jobDescription',
  'cumulativeCustomerDescription',
  'originalCustomerDescription',
  'latestCustomerMessage',
  'affectedFixtures',
  'affectedFixtureCount',
  'crossFixtureBackflow',
]);

function classifySourceForField(
  fieldId: string,
  latestMessage: string,
  latestInterpretation: Record<string, string | boolean>,
): 'explicit_customer' | 'inferred' {
  const text = latestMessage.toLowerCase();
  const value = latestInterpretation[fieldId];
  if (value === undefined) return 'inferred';
  if (CUMULATIVE_PREFERENCE_FIELDS.has(fieldId)) return 'inferred';
  if (typeof value === 'boolean') {
    if (text.includes('yes') || text.includes('no') || text.includes('actually')) {
      return 'explicit_customer';
    }
  }
  const tokensByField: Record<string, string[]> = {
    sewageOdor: ['sewer smell', 'sewage smell', 'smells like sewage'],
    rainLinked: ['after rain', 'during rain', 'dry weather'],
    affectedFixtureCount: ['one fixture', 'multiple fixtures', 'toilet', 'shower', 'sink'],
    affectedFixtures: ['toilet', 'shower', 'sink', 'floor waste', 'gully'],
    overflowStatus: ['overflow', 'backing up inside', 'outside gully'],
    utilityMainSuspected: ['neighbours', 'neighbors', 'street', 'manhole', 'council'],
    sewerServiceType: ['septic', 'mains sewer'],
    issueType: ['blocked drain', 'burst pipe', 'hot water'],
  };
  const fieldTokens = tokensByField[fieldId] ?? [];
  if (fieldTokens.some((token) => text.includes(token))) return 'explicit_customer';
  return 'inferred';
}

function mergeInterpretedFields(params: {
  previousSession: ConversationSession;
  cumulativeInterpretation: NaturalLanguageInterpretationResult;
  latestInterpretation: NaturalLanguageInterpretationResult;
  latestMessage: string;
  turnNumber: number;
}): {
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
  contradictedFields: string[];
  correctionNotes: string[];
} {
  const {
    previousSession,
    cumulativeInterpretation,
    latestInterpretation,
    latestMessage,
    turnNumber,
  } = params;
  const merged = { ...previousSession.interpretedFields };
  const confirmed = { ...previousSession.confirmedFields };
  const contradicted = [...previousSession.contradictedFields];
  const correctionNotes: string[] = [];
  const explicitCorrection = detectExplicitCorrection(latestMessage);

  const allFieldIds = new Set([
    ...Object.keys(cumulativeInterpretation.interpretedFields),
    ...Object.keys(latestInterpretation.interpretedFields),
    ...Object.keys(previousSession.interpretedFields),
  ]);

  allFieldIds.forEach((fieldId) => {
    const prev = previousSession.interpretedFields[fieldId];
    const cumulativeValue = cumulativeInterpretation.interpretedFields[fieldId];
    const latestValue = latestInterpretation.interpretedFields[fieldId];
    const source = classifySourceForField(fieldId, latestMessage, latestInterpretation.interpretedFields);
    const candidate =
      CUMULATIVE_PREFERENCE_FIELDS.has(fieldId) && !explicitCorrection
        ? cumulativeValue
        : source === 'explicit_customer'
          ? latestValue
          : cumulativeValue;
    if (candidate === undefined) return;

    if (
      CUMULATIVE_PREFERENCE_FIELDS.has(fieldId) &&
      !explicitCorrection &&
      cumulativeValue !== undefined
    ) {
      merged[fieldId] = cumulativeValue;
      if (
        fieldId === 'crossFixtureBackflow' &&
        cumulativeValue === true
      ) {
        confirmed[fieldId] = cumulativeValue;
      } else if (
        fieldId === 'affectedFixtureCount' &&
        typeof cumulativeValue === 'string' &&
        cumulativeValue !== 'unknown' &&
        cumulativeValue !== 'none_or_unknown'
      ) {
        confirmed[fieldId] = cumulativeValue;
      }
      return;
    }

    if (prev === undefined) {
      merged[fieldId] = candidate;
      if (source === 'explicit_customer') {
        confirmed[fieldId] = candidate;
      }
      return;
    }
    if (prev === candidate) return;

    if (SAFETY_CRITICAL_FIELDS.has(fieldId) && prev === true && candidate !== true) {
      // Keep previously confirmed safety-critical visibility unless explicitly corrected.
      if (!explicitCorrection) {
        merged[fieldId] = true;
        return;
      }
    }

    const prevConfirmed = confirmed[fieldId] !== undefined;
    if (prevConfirmed && source === 'inferred' && !explicitCorrection) {
      const cumulativeUpgrade =
        CUMULATIVE_PREFERENCE_FIELDS.has(fieldId) &&
        cumulativeValue !== undefined &&
        cumulativeValue !== prev;
      if (!cumulativeUpgrade) {
        // Confirmed facts should not be overwritten by weak inference.
        return;
      }
    }

    if (source === 'explicit_customer' || explicitCorrection) {
      contradicted.push(fieldId);
      merged[fieldId] = candidate;
      confirmed[fieldId] = candidate;
      correctionNotes.push(
        `Turn ${turnNumber}: updated "${fieldId}" from "${String(prev)}" to "${String(candidate)}".`,
      );
      return;
    }

    // Non-explicit inference changes are conservative; keep previous value.
  });

  return {
    interpretedFields: merged,
    confirmedFields: confirmed,
    contradictedFields: dedupeBy(contradicted.map((fieldId) => ({ fieldId })), (x) => x.fieldId).map((x) => x.fieldId),
    correctionNotes,
  };
}

function stageEvidenceRequests(
  evidencePlan: EnquiryEvidenceItem[],
  existingRequested: EnquiryEvidenceItem[],
  safetyPriority: boolean,
): EnquiryEvidenceItem[] {
  const unresolved = evidencePlan.filter((item) => item.requiredForQuote && !item.provided);
  const staged = safetyPriority ? unresolved.slice(0, 1) : unresolved.slice(0, 2);
  return dedupeBy([...existingRequested, ...staged], (item) => item.evidenceId);
}

function updateEvidenceTracking(params: {
  latestMessage: string;
  requested: EnquiryEvidenceItem[];
  provided: EnquiryEvidenceItem[];
  declined: string[];
}): {
  provided: EnquiryEvidenceItem[];
  declined: string[];
} {
  const { latestMessage, requested, provided, declined } = params;
  const text = latestMessage.toLowerCase();
  const updatedProvided = [...provided];
  const updatedDeclined = [...declined];

  if (EVIDENCE_DECLINED_TOKENS.some((token) => text.includes(token))) {
    updatedDeclined.push('photos');
  }
  if (EVIDENCE_PROVIDED_TOKENS.some((token) => text.includes(token))) {
    const firstMissing = requested.find(
      (item) => !updatedProvided.some((providedItem) => providedItem.evidenceId === item.evidenceId),
    );
    if (firstMissing) {
      updatedProvided.push({ ...firstMissing, provided: true });
    } else {
      updatedProvided.push({
        evidenceId: `customer-provided-${Date.now().toString(36)}`,
        type: 'photo',
        label: 'Customer provided evidence',
        description: 'Customer indicated evidence was uploaded/sent.',
        captureReason: 'Preserve evidence-provided state across turns.',
        requiredForQuote: false,
        provided: true,
      });
    }
  }

  return {
    provided: dedupeBy(updatedProvided, (item) => item.evidenceId),
    declined: dedupeBy(updatedDeclined.map((item) => ({ item })), (x) => x.item).map((x) => x.item),
  };
}

function determineCompletionStatus(params: {
  decision: ConversationDecision;
  quoteReadinessFailures: string[];
  unresolvedCriticalEvidence: EnquiryEvidenceItem[];
  contradictionCount: number;
  turnNumber: number;
  inferredUrgency?: string;
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
  latestMessage: string;
}): ConversationCompletionStatus {
  const {
    decision,
    quoteReadinessFailures,
    unresolvedCriticalEvidence,
    contradictionCount,
    turnNumber,
    inferredUrgency,
    interpretedFields,
    latestMessage,
  } = params;

  if (!latestMessage.trim()) return 'abandoned_or_incomplete';
  if (decision.reasoningDecision.safetyPriority) return 'safety_escalation_required';

  if (contradictionCount >= 2 && turnNumber >= 4) {
    return 'needs_human_review';
  }
  if (
    (decision.reasoningDecision.uncertaintyStatus === 'unknown' ||
      decision.reasoningDecision.uncertaintyStatus === 'conflicted') &&
    turnNumber >= 3
  ) {
    return 'needs_human_review';
  }

  if (
    decision.suggestedBusinessAction === 'request_more_evidence' &&
    (unresolvedCriticalEvidence.length > 0 ||
      interpretedFields.issueType === 'ambiguous_drainage_issue' ||
      interpretedFields.issueType === 'unknown_ambiguous')
  ) {
    return 'waiting_for_evidence';
  }

  const hasDispatchCore =
    typeof interpretedFields.issueType === 'string' &&
    interpretedFields.issueType.trim().length > 0 &&
    (typeof params.confirmedFields?.overflowStatus === 'string' ||
      params.confirmedFields?.outsideOverflowActive === true ||
      params.confirmedFields?.outsideOverflowActive === false ||
      interpretedFields.hasActiveLeak === true ||
      interpretedFields.floodingNow === true ||
      typeof params.confirmedFields?.affectedFixtureCount === 'string' ||
      typeof params.confirmedFields?.crossFixtureBackflow === 'boolean');
  if ((inferredUrgency === 'high' || inferredUrgency === 'emergency') && hasDispatchCore) {
    return 'dispatch_ready';
  }

  const quoteReady =
    quoteReadinessFailures.length === 0 &&
    unresolvedCriticalEvidence.length === 0 &&
    (decision.reasoningDecision.uncertaintyStatus === 'clear' ||
      decision.reasoningDecision.uncertaintyStatus === 'uncertain') &&
    (decision.reasoningDecision.confidenceBand === 'high' ||
      decision.reasoningDecision.confidenceBand === 'medium');
  if (quoteReady) {
    return 'quote_ready';
  }

  return 'collecting_information';
}

function buildCumulativeKnownFacts(
  interpretedFields: Record<string, string | boolean>,
): string[] {
  const facts: string[] = [];
  if (interpretedFields.issueType) {
    facts.push(`Issue type inferred as ${String(interpretedFields.issueType)}.`);
  }
  if (interpretedFields.outsideOverflowActive === true || interpretedFields.overflowStatus === 'outside') {
    facts.push('Outside drain/gully is overflowing.');
  }
  if (interpretedFields.sewageOdor === true) {
    facts.push('Customer reports sewage/foul odor or dirty wastewater.');
  }
  if (interpretedFields.rainLinked === true) {
    facts.push('Symptoms appear rain-linked.');
  }
  if (interpretedFields.crossFixtureBackflow === true) {
    facts.push('Cross-fixture backflow/gurgling is present.');
  }
  if (interpretedFields.utilityMainSuspected === true) {
    facts.push('Shared/utility-side involvement may be present.');
  }
  if (interpretedFields.electricalProximity === true || interpretedFields.waterNearElectricals === true) {
    facts.push('Water/overflow is near electrical assets (safety critical).');
  }
  return facts;
}

const ADMIN_FIELD_IDS = [
  'customerName',
  'customerPhone',
  'jobAddress',
  'preferredContactMethod',
  'accessNotes',
];

function getMissingAdminFields(fields: Record<string, string | boolean>): string[] {
  return ADMIN_FIELD_IDS.filter((fieldId) => {
    const value = fields[fieldId];
    if (typeof value === 'boolean') return false;
    return !(typeof value === 'string' && value.trim().length > 0);
  });
}

function getTechnicalQualificationStatus(
  completionStatus: ConversationCompletionStatus,
): 'incomplete' | 'complete' {
  if (
    completionStatus === 'dispatch_ready' ||
    completionStatus === 'quote_ready' ||
    completionStatus === 'safety_escalation_required'
  ) {
    return 'complete';
  }
  return 'incomplete';
}

function getOverallLeadStatus(params: {
  technicalQualificationStatus: 'incomplete' | 'complete';
  adminQualificationStatus: 'incomplete' | 'complete';
  isFinalised: boolean;
}): 'collecting_technical' | 'collecting_admin' | 'qualified_finalized' {
  const { technicalQualificationStatus, adminQualificationStatus, isFinalised } = params;
  if (isFinalised && technicalQualificationStatus === 'complete' && adminQualificationStatus === 'complete') {
    return 'qualified_finalized';
  }
  if (technicalQualificationStatus === 'complete' && adminQualificationStatus === 'incomplete') {
    return 'collecting_admin';
  }
  return 'collecting_technical';
}

function getAdminCollectionQuestion(fieldId: string): string {
  if (fieldId === 'customerName') return 'Can I get your full name for the booking record?';
  if (fieldId === 'customerPhone') return 'What is the best phone number to reach you on?';
  if (fieldId === 'jobAddress') return 'What is the exact job address?';
  if (fieldId === 'preferredContactMethod') {
    return 'Do you prefer a call, SMS, or email for updates?';
  }
  if (fieldId === 'accessNotes') {
    return 'Any access notes for the plumber (gate code, parking, pets, or entry instructions)?';
  }
  return 'Can I confirm one missing contact/detail item to complete your lead?';
}

function buildBusinessLeadSummary(params: {
  interpretedFields: Record<string, string | boolean>;
  reasoningSummary: string;
  leadingHypothesisName?: string;
  competingHypotheses: string[];
  safetyPriority: boolean;
  inferredUrgency?: string;
  evidenceRequested: EnquiryEvidenceItem[];
  evidenceProvided: EnquiryEvidenceItem[];
  missingTechnicalFields: string[];
  suggestedBusinessAction: string;
}): string {
  const {
    interpretedFields,
    reasoningSummary,
    leadingHypothesisName,
    competingHypotheses,
    safetyPriority,
    inferredUrgency,
    evidenceRequested,
    evidenceProvided,
    missingTechnicalFields,
    suggestedBusinessAction,
  } = params;
  const issue = String(interpretedFields.issueType ?? interpretedFields.jobDescription ?? 'unknown');
  const knownFacts = [
    interpretedFields.overflowStatus ? `overflow=${String(interpretedFields.overflowStatus)}` : '',
    interpretedFields.sewageOdor !== undefined ? `sewageOdor=${String(interpretedFields.sewageOdor)}` : '',
    interpretedFields.crossFixtureBackflow !== undefined
      ? `crossFixtureBackflow=${String(interpretedFields.crossFixtureBackflow)}`
      : '',
    interpretedFields.electricalProximity !== undefined
      ? `electricalProximity=${String(interpretedFields.electricalProximity)}`
      : '',
  ]
    .filter(Boolean)
    .join(', ');
  return [
    `Issue summary: ${issue}.`,
    knownFacts ? `Known facts: ${knownFacts}.` : 'Known facts: limited.',
    `Leading hypothesis: ${leadingHypothesisName ?? 'unknown'}.`,
    competingHypotheses.length > 0
      ? `Competing explanations: ${competingHypotheses.join(', ')}.`
      : 'Competing explanations: none significant.',
    `Safety flags: ${safetyPriority ? 'present' : 'none currently flagged'}.`,
    `Urgency: ${inferredUrgency ?? 'medium'}.`,
    `Evidence provided/requested: ${evidenceProvided.length}/${evidenceRequested.length}.`,
    missingTechnicalFields.length > 0
      ? `Missing technical information: ${missingTechnicalFields.join(', ')}.`
      : 'Missing technical information: none critical.',
    `Suggested business action: ${suggestedBusinessAction}.`,
    `Plumber notes: ${reasoningSummary}`,
  ].join(' ');
}

function buildKnowledgeGroundedCustomerSummary(params: {
  retrievedKnowledge: ConversationDecision['retrievedKnowledge'];
  interpretedFields: Record<string, string | boolean>;
  fallbackSummary: string;
}): string {
  const { retrievedKnowledge, interpretedFields, fallbackSummary } = params;
  const customerChunks = retrievedKnowledge.filter(
    (item) => item.chunk.metadata.audience === 'customer',
  );
  if (customerChunks.length === 0) return fallbackSummary;
  const topSnippet = customerChunks[0]?.chunk.content ?? '';
  const issue = String(interpretedFields.issueType ?? interpretedFields.jobDescription ?? 'drainage issue');
  return `Likely issue: ${issue.replaceAll('_', ' ')}. ${topSnippet}`.trim();
}

function buildKnowledgeGroundedPlumberSummary(params: {
  retrievedKnowledge: ConversationDecision['retrievedKnowledge'];
  leadingHypothesisName?: string;
  competingHypotheses: string[];
  reasoningSummary: string;
  suggestedBusinessAction: string;
}): string {
  const { retrievedKnowledge, leadingHypothesisName, competingHypotheses, reasoningSummary, suggestedBusinessAction } =
    params;
  const businessChunks = retrievedKnowledge.filter(
    (item) => item.chunk.metadata.audience === 'business',
  );
  const technicalSnippets = businessChunks
    .slice(0, 2)
    .map((item) => `${item.chunk.title}: ${item.chunk.content}`)
    .join(' ');
  return [
    `Likely pathway: ${leadingHypothesisName ?? 'unknown'}.`,
    competingHypotheses.length > 0 ? `Competing: ${competingHypotheses.join(', ')}.` : '',
    technicalSnippets,
    `Approach: ${reasoningSummary}`,
    `Action: ${suggestedBusinessAction}`,
  ]
    .filter(Boolean)
    .join(' ');
}

function chooseNextQuestion(params: {
  preferredQuestion: string;
  nextQuestionPlan: FollowUpQuestionPlan | null;
  session: ConversationSession;
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
  turnNumber: number;
  fallbackQuestion: string;
  enforceSafetyCritical?: boolean;
}): {
  question: string;
  targetFieldId?: string;
  skipped: Array<{ questionText: string; reason: string; turnNumber: number }>;
} {
  const {
    preferredQuestion,
    nextQuestionPlan,
    session,
    interpretedFields,
    confirmedFields,
    turnNumber,
    fallbackQuestion,
    enforceSafetyCritical = false,
  } = params;
  const skipped: Array<{ questionText: string; reason: string; turnNumber: number }> = [];
  const normalizedDescription = String(
    interpretedFields.jobDescription ?? interpretedFields.originalCustomerDescription ?? '',
  ).toLowerCase();
  const pendingUnanswered = getMostRecentUnansweredQuestion(session.askedQuestions);
  if (pendingUnanswered && !enforceSafetyCritical) {
    const pendingFieldId = pendingUnanswered.targetFieldId;
    const pendingSlotStillOpen =
      !pendingFieldId ||
      !isSlotFilled(pendingFieldId, interpretedFields, confirmedFields);
    if (pendingSlotStillOpen) {
      const clarifier = getAmbiguityClarifierQuestion(
        pendingUnanswered.questionIntent,
        pendingUnanswered.targetFieldId,
      );
      if (clarifier) {
        const repetition = isQuestionRepeated({
          questionText: clarifier.question,
          targetFieldId: clarifier.targetFieldId,
          askedQuestions: session.askedQuestions,
          interpretedFields,
          confirmedFields,
          turnNumber,
        });
        if (!repetition.repeated) {
          return {
            question: clarifier.question,
            targetFieldId: clarifier.targetFieldId,
            skipped,
          };
        }
        skipped.push({
          questionText: clarifier.question,
          reason: repetition.reason ?? 'Clarifier blocked by repetition policy.',
          turnNumber,
        });
      }
      return {
        question: clarifier?.question ?? pendingUnanswered.questionText,
        targetFieldId: pendingFieldId ?? pendingUnanswered.targetFieldId,
        skipped,
      };
    }
  }
  const openSlotBeforeCandidates = pickNextUnresolvedSlotQuestion({
    interpretedFields,
    confirmedFields,
  });
  const atomicBlockedDrainQuestion = getBlockedDrainOutsideAtomicQuestion({
    interpretedFields,
    confirmedFields,
    normalizedDescription,
  });
  const slotQuestion = pickNextUnresolvedSlotQuestion({
    interpretedFields,
    confirmedFields,
  });
  const candidates: Array<{ text: string; targetFieldId?: string; fromSlot?: boolean }> = [
    ...(slotQuestion
      ? [
          {
            text: slotQuestion.question,
            targetFieldId: slotQuestion.targetFieldId,
            fromSlot: true,
          },
        ]
      : []),
    ...(atomicBlockedDrainQuestion
      ? [
          {
            text: atomicBlockedDrainQuestion.question,
            targetFieldId: atomicBlockedDrainQuestion.targetFieldId,
          },
        ]
      : []),
    {
      text: preferredQuestion,
      targetFieldId: nextQuestionPlan?.targetFieldId,
    },
    ...(nextQuestionPlan?.nextBestQuestion
      ? [{ text: nextQuestionPlan.nextBestQuestion, targetFieldId: nextQuestionPlan.targetFieldId }]
      : []),
    { text: fallbackQuestion, targetFieldId: undefined },
  ];

  for (const candidate of candidates) {
    let candidateText = candidate.text;
    if (
      hasEstablishedBlockedDrainContext(interpretedFields, confirmedFields, normalizedDescription) &&
      candidateText.toLowerCase().includes('classify this correctly')
    ) {
      skipped.push({
        questionText: candidateText,
        reason: 'Skipped broad issue classifier because blocked-drain context is already established.',
        turnNumber,
      });
      continue;
    }
    if (!candidate.fromSlot && !isAtomicQuestion(candidateText)) {
      const replacement = getAtomicQuestionByTargetField(
        candidate.targetFieldId,
        interpretedFields,
        confirmedFields,
      );
      if (replacement) {
        skipped.push({
          questionText: candidate.text,
          reason: `Replaced non-atomic question with atomic ${candidate.targetFieldId ?? 'target'} question.`,
          turnNumber,
        });
        candidateText = replacement;
        if (candidate.targetFieldId === 'issueType') {
          candidate.targetFieldId = 'overflowStatus';
        }
      } else {
        skipped.push({
          questionText: candidate.text,
          reason: 'Skipped because question was not atomic (multi-field bundle).',
          turnNumber,
        });
        continue;
      }
    }
    const repetition = isQuestionRepeated({
      questionText: candidateText,
      targetFieldId: candidate.targetFieldId,
      askedQuestions: session.askedQuestions,
      interpretedFields,
      confirmedFields,
      turnNumber,
    });
    if (!repetition.repeated) {
      return { question: candidateText, targetFieldId: candidate.targetFieldId, skipped };
    }
    skipped.push({
      questionText: candidateText,
      reason: repetition.reason ?? 'Already addressed',
      turnNumber,
    });
  }

  return {
    question: (() => {
      const pendingUnanswered = getMostRecentUnansweredQuestion(session.askedQuestions);
      if (pendingUnanswered) {
        const clarifier = getAmbiguityClarifierQuestion(
      pendingUnanswered.questionIntent,
      pendingUnanswered.targetFieldId,
    );
        if (clarifier) {
          const repetition = isQuestionRepeated({
            questionText: clarifier.question,
            targetFieldId: clarifier.targetFieldId,
            askedQuestions: session.askedQuestions,
            interpretedFields,
            confirmedFields,
            turnNumber,
          });
          if (!repetition.repeated) {
            return clarifier.question;
          }
        }
      }

      const fallbackCandidates: Array<{ question: string; targetFieldId?: string }> = enforceSafetyCritical
        ? [
            {
              question:
                getConsumerQuestionForField('electricalProximity', {
                  interpretedFields,
                  confirmedFields,
                }) ??
                'Is any overflow near electrical panels, outlets, appliances, or powered equipment?',
              targetFieldId: 'electricalProximity',
            },
            {
              question:
                getConsumerQuestionForField('overflowStatus', {
                  interpretedFields,
                  confirmedFields,
                }) ??
                'Can you see any water or sewage overflowing anywhere right now, or is it mainly that things just won\'t drain?',
              targetFieldId: 'overflowStatus',
            },
            {
              question:
                getConsumerQuestionForField('sanitationAvailable', {
                  interpretedFields,
                  confirmedFields,
                }) ??
                'Do you still have at least one toilet you can use?',
              targetFieldId: 'sanitationAvailable',
            },
          ]
        : openSlotBeforeCandidates
          ? [
              {
                question: openSlotBeforeCandidates.question,
                targetFieldId: openSlotBeforeCandidates.targetFieldId,
              },
            ]
          : [
              { question: fallbackQuestion, targetFieldId: nextQuestionPlan?.targetFieldId },
              {
                question:
                  getConsumerQuestionForField('affectedFixtureCount', {
                    interpretedFields,
                    confirmedFields,
                  }) ??
                  'Is it just one toilet, sink, or shower — or are several drains affected?',
                targetFieldId: 'affectedFixtureCount',
              },
            ];
      for (const candidate of fallbackCandidates) {
        if (!candidate.question) continue;
        const repetition = isQuestionRepeated({
          questionText: candidate.question,
          targetFieldId: candidate.targetFieldId,
          askedQuestions: session.askedQuestions,
          interpretedFields,
          confirmedFields,
          turnNumber,
        });
        if (!repetition.repeated) {
          return candidate.question;
        }
      }
      if (openSlotBeforeCandidates) {
        return openSlotBeforeCandidates.question;
      }
      return 'Can you share any other detail that might help us understand the issue?';
    })(),
    targetFieldId: (() => {
      const pendingUnanswered = getMostRecentUnansweredQuestion(session.askedQuestions);
      if (pendingUnanswered) {
        const clarifier = getAmbiguityClarifierQuestion(
      pendingUnanswered.questionIntent,
      pendingUnanswered.targetFieldId,
    );
        if (clarifier) {
          const repetition = isQuestionRepeated({
            questionText: clarifier.question,
            targetFieldId: clarifier.targetFieldId,
            askedQuestions: session.askedQuestions,
            interpretedFields,
            confirmedFields,
            turnNumber,
          });
          if (!repetition.repeated) {
            return clarifier.targetFieldId;
          }
        }
      }

      const fallbackCandidates: Array<{ question: string; targetFieldId?: string }> = enforceSafetyCritical
        ? [
            {
              question:
                getConsumerQuestionForField('electricalProximity', {
                  interpretedFields,
                  confirmedFields,
                }) ??
                'Is any overflow near electrical panels, outlets, appliances, or powered equipment?',
              targetFieldId: 'electricalProximity',
            },
            {
              question:
                getConsumerQuestionForField('overflowStatus', {
                  interpretedFields,
                  confirmedFields,
                }) ??
                'Can you see any water or sewage overflowing anywhere right now, or is it mainly that things just won\'t drain?',
              targetFieldId: 'overflowStatus',
            },
            {
              question:
                getConsumerQuestionForField('sanitationAvailable', {
                  interpretedFields,
                  confirmedFields,
                }) ??
                'Do you still have at least one toilet you can use?',
              targetFieldId: 'sanitationAvailable',
            },
          ]
        : openSlotBeforeCandidates
          ? [
              {
                question: openSlotBeforeCandidates.question,
                targetFieldId: openSlotBeforeCandidates.targetFieldId,
              },
            ]
          : [
              { question: fallbackQuestion, targetFieldId: nextQuestionPlan?.targetFieldId },
              {
                question:
                  getConsumerQuestionForField('affectedFixtureCount', {
                    interpretedFields,
                    confirmedFields,
                  }) ??
                  'Is it just one toilet, sink, or shower — or are several drains affected?',
                targetFieldId: 'affectedFixtureCount',
              },
            ];
      for (const candidate of fallbackCandidates) {
        if (!candidate.question) continue;
        const repetition = isQuestionRepeated({
          questionText: candidate.question,
          targetFieldId: candidate.targetFieldId,
          askedQuestions: session.askedQuestions,
          interpretedFields,
          confirmedFields,
          turnNumber,
        });
        if (!repetition.repeated) {
          return candidate.targetFieldId;
        }
      }
      if (openSlotBeforeCandidates) {
        return openSlotBeforeCandidates.targetFieldId;
      }
      return undefined;
    })(),
    skipped,
  };
}

function getAmbiguityClarifierQuestion(
  intent: ConversationQuestionIntent,
  targetFieldId?: string,
): { question: string; targetFieldId?: string } | null {
  if (targetFieldId) {
    const registryClarifier = getClarifierQuestionForField(targetFieldId);
    if (registryClarifier) {
      return { question: registryClarifier, targetFieldId };
    }
  }
  if (intent === 'confirm_outside_overflow') {
    return {
      question:
        'No problem - just to confirm one point: is wastewater currently coming out of the outside drain/gully, or not coming out right now?',
      targetFieldId: 'overflowStatus',
    };
  }
  if (intent === 'classify_outside_overflow_type') {
    return {
      question:
        'No worries - does it seem more like sewage/dirty wastewater, or more like clear rainwater?',
      targetFieldId: 'outsideOverflowType',
    };
  }
  if (intent === 'identify_affected_fixtures') {
    return {
      question:
        'All good - is it only one fixture affected, or are multiple fixtures (toilet/shower/sink) affected?',
      targetFieldId: 'affectedFixtureCount',
    };
  }
  if (intent === 'check_electrical_proximity') {
    return {
      question:
        'Quick safety check: is any overflow near electrical outlets, switchboards, or powered equipment?',
      targetFieldId: 'electricalProximity',
    };
  }
  if (intent === 'check_sanitation_available') {
    return {
      question:
        'Just to confirm - is there at least one toilet on the property you can still use right now?',
      targetFieldId: 'sanitationAvailable',
    };
  }
  if (intent === 'clarify_rain_link') {
    return {
      question: 'Just to confirm: does this happen only during/after rain, or also in dry weather?',
      targetFieldId: 'rainLinked',
    };
  }
  if (intent === 'check_service_type') {
    return {
      question:
        'Just to confirm - are you connected to mains sewer, or do you have an onsite septic/wastewater system?',
      targetFieldId: 'sewerServiceType',
    };
  }
  return null;
}

export function createConversationSession(params: {
  businessTypeId: IndustryId;
  scenarioId?: string;
}): ConversationSession {
  const { businessTypeId, scenarioId } = params;
  return {
    sessionId: createSessionId(),
    businessTypeId,
    scenarioId: scenarioId ?? `${businessTypeId}_conversation`,
    originalCustomerDescription: '',
    latestCustomerMessage: '',
    cumulativeCustomerDescription: '',
    cumulativeKnownFacts: [],
    customerMessages: [],
    assistantQuestions: [],
    interpretedFields: {},
    inferredFields: {},
    confirmedFields: {},
    contradictedFields: [],
    unknownFields: [],
    evidenceSignals: [],
    contradictionSignals: [],
    hypothesisHistory: [],
    reasoningDecisionHistory: [],
    askedQuestions: [],
    skippedQuestions: [],
    evidenceRequested: [],
    evidenceProvided: [],
    evidenceDeclined: [],
    evidenceStillNeeded: [],
    completionStatus: 'collecting_information',
    suggestedBusinessAction: 'request_more_evidence',
    turns: [],
    memory: {
      interpretedFields: {},
      confirmedFields: {},
      contradictedFields: [],
      unknownFields: [],
      askedQuestions: [],
      skippedQuestions: [],
      capturedFacts: [],
      pendingFacts: [],
    },
  };
}

export function runConversationOrchestrator(params: {
  existingSession?: ConversationSession;
  latestCustomerMessage: string;
  businessTypeId: IndustryId;
  retrievalMode?: KnowledgeRetrievalMode;
}): {
  session: ConversationSession;
  decision: ConversationDecision;
} {
  const {
    existingSession,
    latestCustomerMessage,
    businessTypeId,
    retrievalMode = 'keyword_mock_hybrid',
  } = params;
  const config = BUSINESS_CONFIG_BY_ID[businessTypeId];
  const previousSession = existingSession ?? createConversationSession({ businessTypeId });
  const latestMessage = latestCustomerMessage.trim();
  const turnNumber = previousSession.turns.length + 1;
  const previousUnansweredQuestion = getMostRecentUnansweredQuestion(previousSession.askedQuestions);
  const answerResolution = resolveConversationAnswer({
    latestCustomerMessage: latestMessage,
    previousUnansweredQuestion,
    currentConversationSession: previousSession,
    existingKnownFacts: {
      ...previousSession.interpretedFields,
      ...previousSession.confirmedFields,
    },
  });

  const customerMessages = [...previousSession.customerMessages, latestMessage];
  const originalCustomerDescription =
    previousSession.originalCustomerDescription ||
    previousSession.customerMessages[0] ||
    latestMessage;
  const cumulativeCustomerDescription = [
    previousSession.cumulativeCustomerDescription,
    latestMessage,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
  const cumulativeContext = [
    ...previousSession.customerMessages,
    latestMessage,
  ]
    .filter(Boolean)
    .join('\n');

  const cumulativeInterpretation = interpretNaturalLanguageIntake({
    businessTypeId,
    freeTextDescription: cumulativeContext || latestMessage || 'No customer details provided yet.',
  });
  const latestInterpretation = interpretNaturalLanguageIntake({
    businessTypeId,
    freeTextDescription: latestMessage || 'No customer details provided yet.',
  });

  const mergeResult = mergeInterpretedFields({
    previousSession,
    cumulativeInterpretation,
    latestInterpretation,
    latestMessage,
    turnNumber,
  });
  const interpretedFields = mergeResult.interpretedFields;
  const confirmedFields = mergeResult.confirmedFields;
  Object.entries(answerResolution.resolvedFields).forEach(([fieldId, value]) => {
    interpretedFields[fieldId] = value;
    if (answerResolution.resolved) {
      confirmedFields[fieldId] = value;
    }
  });
  const inferredFieldUpdates: Record<string, string | boolean> = {};
  answerResolution.inferredSignals.forEach((signal) => {
    if (signal.confidence >= 0.8) {
      interpretedFields[signal.fieldId] = signal.value;
      confirmedFields[signal.fieldId] = signal.value;
      return;
    }
    inferredFieldUpdates[signal.fieldId] = signal.value;
  });
  interpretedFields.originalCustomerDescription = originalCustomerDescription;
  interpretedFields.latestCustomerMessage = latestMessage;
  interpretedFields.cumulativeCustomerDescription = cumulativeCustomerDescription;
  interpretedFields.jobDescription = cumulativeCustomerDescription || originalCustomerDescription;
  const contradictionSignals = dedupeBy(
    [...previousSession.contradictionSignals, ...cumulativeInterpretation.contradictionSignals],
    (item) => item.contradictionId,
  );
  const evidenceSignals = dedupeBy(
    [...previousSession.evidenceSignals, ...cumulativeInterpretation.evidenceSignals],
    (item) => item.signalId,
  );
  const hypothesisReasoning = evaluateHypothesisReasoning({
    businessTypeId,
    description: cumulativeContext,
    interpretedFields,
    evidenceSignals,
    contradictionSignals,
  });

  const enrichedInterpretation: NaturalLanguageInterpretationResult = {
    ...cumulativeInterpretation,
    interpretedFields,
    contradictionSignals,
    evidenceSignals,
    inferredEnquiryType:
      (interpretedFields.issueType as string | undefined) ??
      cumulativeInterpretation.inferredEnquiryType,
    hypothesisReasoning,
  };

  const missingInformation = getMissingRequiredFields(config, interpretedFields);
  const missingFieldIds = getMissingRequiredFieldIds(config, interpretedFields);
  const followUpPlan = generateNextFollowUpQuestion({
    businessTypeId,
    inferredEnquiryType: enrichedInterpretation.inferredEnquiryType,
    interpretedFields,
    missingInformation,
    missingFieldIds,
    urgencyLevel: enrichedInterpretation.inferredUrgency ?? 'medium',
    config,
    confidenceBand: enrichedInterpretation.confidenceBand,
    ambiguityNotes: enrichedInterpretation.ambiguityNotes,
    contradictionSignals: enrichedInterpretation.contradictionSignals,
  });

  const baseEvidencePlan = buildRequestedEvidence({
    config,
    issueType: interpretedFields.issueType as string | undefined,
    existing: previousSession.evidenceRequested,
    interpretedFields,
  });
  const quoteReadinessFailures = evaluateQuoteReadinessFailures(config, interpretedFields);
  const reasoningDecision = buildReasoningDecision({
    interpretation: enrichedInterpretation,
    followUpQuestion: followUpPlan,
    evidencePlan: baseEvidencePlan,
    quoteReadinessFailures,
  });
  const stagedRequestedEvidence = stageEvidenceRequests(
    baseEvidencePlan,
    previousSession.evidenceRequested,
    reasoningDecision.safetyPriority,
  );
  const evidenceTracking = updateEvidenceTracking({
    latestMessage,
    requested: stagedRequestedEvidence,
    provided: previousSession.evidenceProvided,
    declined: previousSession.evidenceDeclined,
  });
  const evidenceStillNeeded = stagedRequestedEvidence.filter(
    (item) => !evidenceTracking.provided.some((provided) => provided.evidenceId === item.evidenceId),
  );
  const atomicBlockedDrainOverride = getBlockedDrainOutsideAtomicQuestion({
    interpretedFields,
    confirmedFields,
    normalizedDescription: cumulativeContext.toLowerCase(),
  });
  const ambiguityClarifier =
    answerResolution.followUpNeeded &&
    previousUnansweredQuestion &&
    answerResolution.resolvedIntent !== 'unknown'
      ? getAmbiguityClarifierQuestion(
          previousUnansweredQuestion.questionIntent,
          previousUnansweredQuestion.targetFieldId,
        )
      : null;

  let questionSelection = chooseNextQuestion({
    preferredQuestion:
      ambiguityClarifier?.question ??
      atomicBlockedDrainOverride?.question ??
      reasoningDecision.recommendedNextQuestion,
    nextQuestionPlan: (() => {
      if (ambiguityClarifier) {
        const ambiguityTargetFieldId =
          ambiguityClarifier.targetFieldId ??
          previousUnansweredQuestion?.targetFieldId ??
          'issueType';
        return {
          nextBestQuestion: ambiguityClarifier.question,
          reasonForQuestion:
            'Ambiguous/uncertain answer detected; keep same intent with constrained clarifier.',
          targetFieldId: ambiguityTargetFieldId,
          priority: 'high' as const,
          safetyCritical: previousUnansweredQuestion?.safetyCritical ?? false,
        };
      }
      if (!atomicBlockedDrainOverride) return followUpPlan;
      return {
        nextBestQuestion: atomicBlockedDrainOverride.question,
        reasonForQuestion:
          'Atomic blocked-drain sequencing rule: ask one field at a time in a fixed outside-drain progression.',
        targetFieldId: atomicBlockedDrainOverride.targetFieldId,
        priority: 'high' as const,
        safetyCritical: atomicBlockedDrainOverride.targetFieldId === 'overflowStatus',
      };
    })(),
    session: previousSession,
    interpretedFields,
    confirmedFields,
    turnNumber,
    fallbackQuestion:
      ambiguityClarifier?.question ??
      followUpPlan?.nextBestQuestion ??
      'Can you describe the current symptom in one sentence so we can safely classify it?',
    enforceSafetyCritical: reasoningDecision.safetyPriority,
  });
  if (
    reasoningDecision.safetyPriority &&
    !['electricalProximity', 'overflowStatus', 'sanitationAvailable'].includes(
      questionSelection.targetFieldId ?? '',
    )
  ) {
    const safetyFallbacks: Array<{ question: string; targetFieldId: string }> = [
      {
        question:
          getConsumerQuestionForField('electricalProximity', {
            interpretedFields,
            confirmedFields,
          }) ??
          'Is any overflow near electrical panels, outlets, appliances, or powered equipment?',
        targetFieldId: 'electricalProximity',
      },
      {
        question:
          getConsumerQuestionForField('overflowStatus', {
            interpretedFields,
            confirmedFields,
          }) ??
          'Can you see any water or sewage overflowing anywhere right now, or is it mainly that things just won\'t drain?',
        targetFieldId: 'overflowStatus',
      },
      {
        question:
          getConsumerQuestionForField('sanitationAvailable', {
            interpretedFields,
            confirmedFields,
          }) ??
          'Do you still have at least one toilet you can use?',
        targetFieldId: 'sanitationAvailable',
      },
    ];
    const candidate = safetyFallbacks.find((item) => {
      const repetition = isQuestionRepeated({
        questionText: item.question,
        targetFieldId: item.targetFieldId,
        askedQuestions: previousSession.askedQuestions,
        interpretedFields,
        confirmedFields,
        turnNumber,
      });
      return !repetition.repeated;
    });
    if (candidate) {
      questionSelection = {
        ...questionSelection,
        question: candidate.question,
        targetFieldId: candidate.targetFieldId,
      };
    } else {
      const safetySlot = pickNextUnresolvedSlotQuestion({
        interpretedFields,
        confirmedFields,
      });
      questionSelection = {
        ...questionSelection,
        question:
          safetySlot?.question ??
          'Can you share any other detail that might help us understand the issue?',
        targetFieldId: safetySlot?.targetFieldId ?? questionSelection.targetFieldId,
      };
    }
  }
  const topHypotheses = (hypothesisReasoning.evaluatedHypotheses ?? [])
    .slice(0, 4)
    .map((item) => item.hypothesisId);
  const retrieval = retrieveKnowledgeForConversation({
    customerMessage: latestMessage,
    conversationHistory: customerMessages,
    currentKnownFacts: interpretedFields,
    currentReasoningDecision: reasoningDecision,
    topHypotheses,
    businessTypeId: businessTypeId as 'plumber' | 'electrician' | 'landscaper',
    scenarioId: previousSession.scenarioId,
    retrievalMode,
    previousQuestionIntent: previousUnansweredQuestion?.questionIntent,
    missingField: questionSelection.targetFieldId,
  });
  const promptPayload = buildConversationPrompt({
    retrievedKnowledge: retrieval.results,
    knownFacts: interpretedFields,
    unknownFields: missingFieldIds,
    topHypotheses,
    safetyConcerns: deriveSafetyConcernsFromReasoning(reasoningDecision),
    previousQuestions: previousSession.askedQuestions.map((item) => item.questionText).slice(-6),
    latestCustomerMessage: latestMessage,
    pendingQuestionText: previousUnansweredQuestion?.questionText,
    pendingQuestionFieldId:
      previousUnansweredQuestion?.targetFieldId ??
      (previousUnansweredQuestion?.questionText
        ? inferFieldIdFromQuestionText(previousUnansweredQuestion.questionText) ?? undefined
        : undefined),
  });
  const customerAskedWhy = retrieval.askedWhy;
  const topKnowledgeSnippet = retrieval.results[0]?.chunk.content;
  const explanationPrefix =
    customerAskedWhy && topKnowledgeSnippet
      ? `${topKnowledgeSnippet} `
      : '';
  const finalAssistantMessage = `${explanationPrefix}${questionSelection.question}`.trim();

  const decision: ConversationDecision = {
    turnNumber,
    reasoningDecision,
    nextQuestion: questionSelection.question,
    nextQuestionPlan: followUpPlan
      ? { ...followUpPlan, nextBestQuestion: questionSelection.question }
      : null,
    completionStatus: 'collecting_information',
    suggestedBusinessAction: reasoningDecision.suggestedBusinessAction,
    evidenceRequested: stagedRequestedEvidence,
    evidenceProvided: evidenceTracking.provided,
    evidenceDeclined: evidenceTracking.declined,
    evidenceStillNeeded,
    correctionNotes: mergeResult.correctionNotes,
    retrievedKnowledge: retrieval.results,
    retrievalMode: retrieval.mode,
    retrievalReasons: retrieval.results.map(
      (item) => `${item.chunk.chunkId}: ${item.relevanceReason}`,
    ),
    retrievalFiltersUsed: retrieval.filtersUsed,
    retrievalQueryText: retrieval.queryText,
    promptPreview: promptPayload.fullPromptPreview,
    structuredFactsExtracted: answerResolution.extractedFacts,
    guardrailResults: [
      `safetyPriority=${String(reasoningDecision.safetyPriority)}`,
      `uncertaintyStatus=${reasoningDecision.uncertaintyStatus}`,
      `suggestedBusinessAction=${reasoningDecision.suggestedBusinessAction}`,
    ],
    finalAssistantMessage,
    isFinalised: false,
    finalisationReason: undefined,
    customerFinalMessage: undefined,
    businessLeadSummary: undefined,
    structuredLeadPayload: undefined,
    missingAdminFields: [],
    missingTechnicalFields: [],
    technicalQualificationStatus: 'incomplete',
    adminQualificationStatus: 'incomplete',
    overallLeadStatus: 'collecting_technical',
    suggestedDispatchPriority:
      enrichedInterpretation.inferredUrgency === 'emergency'
        ? 'emergency'
        : enrichedInterpretation.inferredUrgency === 'high'
          ? 'high'
          : enrichedInterpretation.inferredUrgency === 'low'
            ? 'low'
            : 'medium',
  };

  const completionStatus = determineCompletionStatus({
    decision,
    quoteReadinessFailures,
    unresolvedCriticalEvidence: evidenceStillNeeded.filter((item) => item.requiredForQuote),
    contradictionCount: contradictionSignals.length,
    turnNumber,
    inferredUrgency: enrichedInterpretation.inferredUrgency,
    interpretedFields,
    confirmedFields,
    latestMessage,
  });
  decision.completionStatus = completionStatus;
  const missingAdminFields = getMissingAdminFields(confirmedFields);
  const openQualificationSlot = pickNextUnresolvedSlotQuestion({
    interpretedFields,
    confirmedFields,
  });
  const registryTechnicalComplete = isBlockedDrainTechnicalQualificationComplete(
    { interpretedFields, confirmedFields },
    previousSession.askedQuestions,
  );
  const technicalQualificationStatus = registryTechnicalComplete
    ? 'complete'
    : getTechnicalQualificationStatus(completionStatus);
  const effectiveTechnicalQualificationStatus = registryTechnicalComplete
    ? 'complete'
    : openQualificationSlot
      ? 'incomplete'
      : technicalQualificationStatus;
  const adminQualificationStatus = missingAdminFields.length === 0 ? 'complete' : 'incomplete';
  const deterministicFinalised =
    effectiveTechnicalQualificationStatus === 'complete' && adminQualificationStatus === 'complete';
  decision.missingAdminFields = missingAdminFields;
  decision.missingTechnicalFields = missingFieldIds;
  decision.technicalQualificationStatus = effectiveTechnicalQualificationStatus;
  decision.adminQualificationStatus = adminQualificationStatus;
  decision.overallLeadStatus = getOverallLeadStatus({
    technicalQualificationStatus: effectiveTechnicalQualificationStatus,
    adminQualificationStatus,
    isFinalised: deterministicFinalised,
  });
  if (
    registryTechnicalComplete &&
    adminQualificationStatus === 'incomplete' &&
    completionStatus !== 'safety_escalation_required'
  ) {
    decision.nextQuestion = getAdminCollectionQuestion(missingAdminFields[0]);
    decision.finalAssistantMessage = `Thanks — the technical details are enough to proceed. ${decision.nextQuestion}`;
    decision.overallLeadStatus = 'collecting_admin';
  }
  decision.isFinalised = deterministicFinalised;
  if (deterministicFinalised) {
    decision.finalisationReason = 'Technical + admin qualification complete.';
    decision.customerFinalMessage =
      'Thanks — I have the key details and will pass this through for urgency assessment and next steps.';
  }
  decision.businessLeadSummary = buildBusinessLeadSummary({
    interpretedFields,
    reasoningSummary: reasoningDecision.primaryReasoningSummary,
    leadingHypothesisName: reasoningDecision.leadingHypothesisName,
    competingHypotheses: reasoningDecision.competingHypotheses,
    safetyPriority: reasoningDecision.safetyPriority,
    inferredUrgency: enrichedInterpretation.inferredUrgency,
    evidenceRequested: stagedRequestedEvidence,
    evidenceProvided: evidenceTracking.provided,
    missingTechnicalFields: missingFieldIds,
    suggestedBusinessAction: decision.suggestedBusinessAction,
  });
  const knowledgeGroundedCustomerSummary = buildKnowledgeGroundedCustomerSummary({
    retrievedKnowledge: decision.retrievedKnowledge,
    interpretedFields,
    fallbackSummary:
      decision.customerFinalMessage ??
      'Thanks — I have the key details and will pass this through for urgency assessment and next steps.',
  });
  const knowledgeGroundedPlumberSummary = buildKnowledgeGroundedPlumberSummary({
    retrievedKnowledge: decision.retrievedKnowledge,
    leadingHypothesisName: reasoningDecision.leadingHypothesisName,
    competingHypotheses: reasoningDecision.competingHypotheses,
    reasoningSummary: reasoningDecision.primaryReasoningSummary,
    suggestedBusinessAction: decision.suggestedBusinessAction,
  });
  if (decision.isFinalised) {
    decision.customerFinalMessage = knowledgeGroundedCustomerSummary;
  }
  decision.businessLeadSummary = `${decision.businessLeadSummary} Knowledge-grounded customer summary: ${knowledgeGroundedCustomerSummary} Knowledge-grounded plumber summary: ${knowledgeGroundedPlumberSummary}`;
  decision.structuredLeadPayload = {
    issueSummary: interpretedFields.issueType ?? interpretedFields.jobDescription ?? 'unknown',
    knownFacts: confirmedFields,
    leadingHypothesis: reasoningDecision.leadingHypothesisName ?? 'unknown',
    competingHypotheses: reasoningDecision.competingHypotheses,
    safetyFlags: reasoningDecision.safetyPriority ? ['safety_priority'] : [],
    urgencyLevel: enrichedInterpretation.inferredUrgency ?? 'medium',
    evidenceGathered: evidenceTracking.provided.map((item) => item.label),
    evidenceRequested: stagedRequestedEvidence.map((item) => item.label),
    missingInformation: {
      technical: missingFieldIds,
      admin: missingAdminFields,
    },
    suggestedBusinessAction: decision.suggestedBusinessAction,
    dispatchPriority: decision.suggestedDispatchPriority,
    notesForPlumber: reasoningDecision.primaryReasoningSummary,
    customerSummary: knowledgeGroundedCustomerSummary,
    plumberSummary: knowledgeGroundedPlumberSummary,
    knowledgeChunksUsed: decision.retrievedKnowledge.slice(0, 4).map((item) => ({
      chunkId: item.chunk.chunkId,
      title: item.chunk.title,
      audience: item.chunk.metadata.audience,
      contentKind: item.chunk.metadata.contentKind,
      reason: item.relevanceReason,
    })),
    overallLeadStatus: decision.overallLeadStatus,
  };
  const finalQuestionText = decision.nextQuestion;
  const finalTargetFieldId = openQualificationSlot
    ? questionSelection.targetFieldId ?? openQualificationSlot.targetFieldId
    : effectiveTechnicalQualificationStatus === 'complete' && adminQualificationStatus === 'incomplete'
      ? missingAdminFields[0]
      : questionSelection.targetFieldId;

  const questionId = `q_${turnNumber}_${(finalTargetFieldId ?? 'generic').replace(/[^a-z0-9_]/gi, '_')}`;
  const askedQuestions = [
    ...previousSession.askedQuestions.map((item) => ({ ...item })),
  ];
  if (answerResolution.shouldMarkQuestionAnswered && previousUnansweredQuestion?.questionId) {
    const answeredQuestion = askedQuestions.find(
      (item) => item.questionId === previousUnansweredQuestion.questionId,
    );
    if (answeredQuestion) {
      answeredQuestion.answered = true;
      answeredQuestion.answerText = latestMessage;
      answeredQuestion.answeredAtTurn = turnNumber;
      answeredQuestion.answerStatus = answerResolution.followUpNeeded ? 'unclear' : 'answered';
    }
  }
  const linkedAnsweredQuestion = [...askedQuestions]
    .reverse()
    .find(
      (item) =>
        !item.answered &&
        item.targetFieldId &&
        confirmedFields[item.targetFieldId] !== undefined,
    );
  if (linkedAnsweredQuestion) {
    linkedAnsweredQuestion.answered = true;
    linkedAnsweredQuestion.answerText = latestMessage;
    linkedAnsweredQuestion.answeredAtTurn = turnNumber;
    linkedAnsweredQuestion.answerStatus = 'answered';
  }
  if (finalQuestionText) {
    const questionIntent = deriveQuestionIntent({
      questionText: finalQuestionText,
      targetFieldId: finalTargetFieldId,
    });
    const nextFingerprint = buildQuestionFingerprint({
      intent: questionIntent,
      targetFieldId: finalTargetFieldId,
      questionText: finalQuestionText,
    }).replace(/::clarifier$/, '');
    const alreadyPendingSameSlot = askedQuestions.some(
      (item) =>
        !item.answered &&
        item.answerStatus !== 'answered' &&
        buildQuestionFingerprint({
          intent: item.questionIntent,
          targetFieldId: item.targetFieldId,
          questionText: item.questionText,
        }).replace(/::clarifier$/, '') === nextFingerprint,
    );
    if (!alreadyPendingSameSlot) {
      const intentMeta = getIntentMetadata(questionIntent);
      askedQuestions.push({
        questionId,
        questionText: finalQuestionText,
        questionIntent,
        targetFieldId: finalTargetFieldId,
        targetFields:
          finalTargetFieldId
            ? Array.from(new Set([finalTargetFieldId, ...intentMeta.targetFields]))
            : intentMeta.targetFields,
        acceptedAnswerTypes: intentMeta.acceptedAnswerTypes,
        answerOptions: intentMeta.answerOptions,
        semanticHints: intentMeta.semanticHints,
        priority: followUpPlan?.priority ?? 'normal',
        safetyCritical: followUpPlan?.safetyCritical ?? false,
        askedAtTurn: turnNumber,
        answerStatus: 'unanswered',
        category: toQuestionCategory(reasoningDecision.recommendedQuestionSource),
        answered: false,
      });
    }
  }

  const capturedFacts = [...previousSession.memory.capturedFacts];
  Object.entries(confirmedFields).forEach(([fieldId, value]) => {
    capturedFacts.push({
      fieldId,
      value,
      source: 'explicit_customer',
      confidence: enrichedInterpretation.confidenceBand,
      capturedAtTurn: turnNumber,
      linkedQuestionId:
        linkedAnsweredQuestion?.targetFieldId === fieldId ? linkedAnsweredQuestion.questionId : undefined,
    });
  });

  const pendingFacts = missingFieldIds.map((fieldId) => ({
    fieldId,
    reason: `${fieldId} still missing for qualification`,
    priority:
      followUpPlan?.targetFieldId === fieldId
        ? followUpPlan.priority
        : 'normal',
    suggestedQuestion:
      followUpPlan?.targetFieldId === fieldId ? followUpPlan.nextBestQuestion : undefined,
  }));

  const unknownFields = dedupeBy(
    [
      ...previousSession.unknownFields,
      ...missingFieldIds.filter((fieldId) => interpretedFields[fieldId] === undefined),
    ].map((fieldId) => ({ fieldId })),
    (item) => item.fieldId,
  ).map((item) => item.fieldId);

  const turn = {
    turnNumber,
    customerMessage: latestMessage,
    assistantQuestion: finalQuestionText,
    interpretationSnapshot: interpretedFields,
    evidenceSignals,
    contradictionSignals,
    hypothesisSnapshot: hypothesisReasoning,
    reasoningDecisionSnapshot: reasoningDecision,
    notes: [
      ...mergeResult.correctionNotes,
      ...answerResolution.reasoning,
      ...answerResolution.inferredSignals.map(
        (signal) =>
          `Inferred signal ${signal.fieldId}=${String(signal.value)} (confidence=${signal.confidence.toFixed(2)}): ${signal.reason}`,
      ),
    ],
  };

  const session: ConversationSession = {
    ...previousSession,
    businessTypeId,
    originalCustomerDescription,
    latestCustomerMessage: latestMessage,
    cumulativeCustomerDescription,
    cumulativeKnownFacts: buildCumulativeKnownFacts(interpretedFields),
    customerMessages,
    assistantQuestions: [...previousSession.assistantQuestions, finalQuestionText],
    interpretedFields,
    inferredFields: {
      ...previousSession.inferredFields,
      ...cumulativeInterpretation.interpretedFields,
      ...inferredFieldUpdates,
    },
    confirmedFields,
    contradictedFields: mergeResult.contradictedFields,
    unknownFields,
    evidenceSignals,
    contradictionSignals,
    hypothesisHistory: [...previousSession.hypothesisHistory, hypothesisReasoning],
    reasoningDecisionHistory: [...previousSession.reasoningDecisionHistory, reasoningDecision],
    askedQuestions,
    skippedQuestions: [...previousSession.skippedQuestions, ...questionSelection.skipped],
    evidenceRequested: stagedRequestedEvidence,
    evidenceProvided: evidenceTracking.provided,
    evidenceDeclined: evidenceTracking.declined,
    evidenceStillNeeded,
    completionStatus,
    suggestedBusinessAction: reasoningDecision.suggestedBusinessAction,
    turns: [...previousSession.turns, turn],
    latestDecision: decision,
    memory: {
      interpretedFields,
      confirmedFields,
      contradictedFields: mergeResult.contradictedFields,
      unknownFields,
      askedQuestions,
      skippedQuestions: [...previousSession.skippedQuestions, ...questionSelection.skipped],
      capturedFacts: dedupeBy(
        capturedFacts,
        (item) => `${item.fieldId}:${String(item.value)}:${item.capturedAtTurn}`,
      ),
      pendingFacts,
    },
  };

  return { session, decision };
}

export async function runConversationOrchestratorWithAi(params: {
  existingSession?: ConversationSession;
  latestCustomerMessage: string;
  businessTypeId: IndustryId;
  retrievalMode?: KnowledgeRetrievalMode;
  mode: LlmConversationMode;
}): Promise<{
  session: ConversationSession;
  decision: ConversationDecision;
  aiUsed: boolean;
  aiError?: string;
}> {
  const baseSession =
    params.existingSession ??
    createConversationSession({ businessTypeId: params.businessTypeId });
  const { pendingQuestion, pendingQuestionText, pendingQuestionFieldId } =
    getPendingQuestionContext(baseSession.askedQuestions);
  const answerResolution = resolveConversationAnswer({
    latestCustomerMessage: params.latestCustomerMessage.trim(),
    previousUnansweredQuestion: pendingQuestion,
    currentConversationSession: baseSession,
    existingKnownFacts: {
      ...baseSession.interpretedFields,
      ...baseSession.confirmedFields,
    },
  });

  const deterministic = runConversationOrchestrator({
    existingSession: params.existingSession,
    latestCustomerMessage: params.latestCustomerMessage,
    businessTypeId: params.businessTypeId,
    retrievalMode: params.retrievalMode,
  });
  if (params.mode === 'deterministic_only') {
    return { ...deterministic, aiUsed: false };
  }

  try {
    const aiOutput = await generateAiConversationTurn({
      mode: params.mode,
      input: {
        businessTypeId: params.businessTypeId,
        conversationHistory: deterministic.session.turns.flatMap((turn) => [
          `Customer: ${turn.customerMessage}`,
          ...(turn.assistantQuestion ? [`Assistant: ${turn.assistantQuestion}`] : []),
        ]),
        latestCustomerMessage: params.latestCustomerMessage,
        currentKnownFacts: {
          ...deterministic.session.interpretedFields,
          ...Object.fromEntries(
            Object.entries(deterministic.session.inferredFields).map(([key, value]) => [
              `inferred_${key}`,
              value,
            ]),
          ),
        },
        currentReasoningDecision: deterministic.decision.reasoningDecision,
        currentHypotheses: deterministic.session.hypothesisHistory
          .at(-1)
          ?.evaluatedHypotheses.map((item) => item.hypothesisId)
          .slice(0, 5) ?? [],
        retrievedKnowledgeChunks: deterministic.decision.retrievedKnowledge,
        previousQuestionsAsked: deterministic.session.askedQuestions.map(
          (item) => item.questionText,
        ),
        evidenceAlreadyRequested: deterministic.session.evidenceRequested.map(
          (item) => item.label,
        ),
        pendingQuestionText,
        pendingQuestionFieldId,
        pendingQuestionIntent: pendingQuestion?.questionIntent,
      },
    });
    const guardrails = validateAiConversationOutput({
      aiOutput,
      answeredFields: deterministic.session.confirmedFields,
      currentKnownFacts: deterministic.session.interpretedFields,
      latestCustomerMessage: params.latestCustomerMessage,
      suggestedNextQuestion:
        deterministic.decision.nextQuestion ??
        deterministic.decision.reasoningDecision.recommendedNextQuestion,
    });

    const mergedFactResult = mergeDeterministicAndAiFacts({
      deterministicInterpreted: deterministic.session.interpretedFields,
      deterministicConfirmed: deterministic.session.confirmedFields,
      answerResolution,
      aiOutput,
      latestCustomerMessage: params.latestCustomerMessage,
      pendingQuestion,
    });
    const mergedFields = mergedFactResult.interpretedFields;
    const mergedConfirmed = mergedFactResult.confirmedFields;
    const mergedSlotContext = {
      interpretedFields: mergedFields,
      confirmedFields: mergedConfirmed,
    };
    const aiQuestionCandidate = aiOutput.nextBestQuestion || deterministic.decision.nextQuestion;
    const aiQuestionBlockedByRegistry = isQualificationQuestionBlocked({
      questionText: aiQuestionCandidate,
      interpretedFields: mergedSlotContext.interpretedFields,
      confirmedFields: mergedSlotContext.confirmedFields,
    });
    const suggestedBusinessAction = guardrails.passed
      ? aiOutput.suggestedBusinessAction
      : deterministic.session.suggestedBusinessAction;
    const missingAdminFields = getMissingAdminFields(mergedConfirmed);
    const technicalQualificationComplete = isBlockedDrainTechnicalQualificationComplete(
      mergedSlotContext,
      deterministic.session.askedQuestions,
    );
    const technicalQualificationStatus: 'incomplete' | 'complete' =
      technicalQualificationComplete ? 'complete' : 'incomplete';
    const adminQualificationStatus =
      missingAdminFields.length === 0 ? 'complete' : 'incomplete';
    const adminCollectionRequired =
      technicalQualificationComplete &&
      adminQualificationStatus === 'incomplete' &&
      deterministic.decision.reasoningDecision.safetyPriority !== true;
    const openSlotQuestion = technicalQualificationComplete
      ? null
      : pickNextUnresolvedSlotQuestion(mergedSlotContext);
    const registryQuestionCandidates: Array<string | null | undefined> = [];
    if (adminCollectionRequired) {
      registryQuestionCandidates.push(getAdminCollectionQuestion(missingAdminFields[0]));
    } else if (openSlotQuestion) {
      registryQuestionCandidates.push(openSlotQuestion.question);
    } else if (!technicalQualificationComplete) {
      registryQuestionCandidates.push(
        deterministic.decision.nextQuestion,
        openSlotQuestion?.question,
      );
    }
    const registryNextQuestion =
      pickFirstAllowedQualificationQuestion(registryQuestionCandidates, mergedSlotContext) ?? '';
    const isSafetyFinalization =
      deterministic.session.completionStatus === 'safety_escalation_required' ||
      deterministic.decision.reasoningDecision.safetyPriority === true;
    const completionStatus: ConversationCompletionStatus = guardrails.passed
      ? isSafetyFinalization
        ? 'safety_escalation_required'
        : technicalQualificationComplete && adminQualificationStatus === 'complete'
          ? aiOutput.leadQualificationStatus === 'quote_ready'
            ? 'quote_ready'
            : 'dispatch_ready'
          : 'collecting_information'
      : deterministic.session.completionStatus;
    const finalizeNow =
      guardrails.passed &&
      (isSafetyFinalization ||
        (technicalQualificationComplete &&
          adminQualificationStatus === 'complete' &&
          !registryNextQuestion.trim())) &&
      !adminCollectionRequired;
    const finalQuestion = finalizeNow ? '' : registryNextQuestion;
    const finalAssistantMessage = !guardrails.passed
      ? guardrails.safeFallbackMessage ?? deterministic.decision.finalAssistantMessage
      : finalizeNow
        ? aiOutput.likelyIssueSummaryForCustomer &&
            aiOutput.likelyIssueSummaryForCustomer.trim().length > 0
          ? aiOutput.likelyIssueSummaryForCustomer
          : aiOutput.finalResponse && aiOutput.finalResponse.trim().length > 0
            ? aiOutput.finalResponse
            : 'Thanks — we have enough information to proceed and will finalise this now.'
        : adminCollectionRequired
          ? `Thanks — the technical details are enough to proceed. ${getAdminCollectionQuestion(missingAdminFields[0])}`
          : registryNextQuestion
            ? `Thanks, that helps. ${registryNextQuestion}`
            : deterministic.decision.finalAssistantMessage;
    const overallLeadStatus = getOverallLeadStatus({
      technicalQualificationStatus,
      adminQualificationStatus,
      isFinalised: finalizeNow,
    });
    const businessLeadSummary = buildBusinessLeadSummary({
      interpretedFields: mergedFields,
      reasoningSummary: deterministic.decision.reasoningDecision.primaryReasoningSummary,
      leadingHypothesisName: deterministic.decision.reasoningDecision.leadingHypothesisName,
      competingHypotheses: deterministic.decision.reasoningDecision.competingHypotheses,
      safetyPriority: deterministic.decision.reasoningDecision.safetyPriority,
      inferredUrgency: deterministic.decision.suggestedDispatchPriority ?? 'medium',
      evidenceRequested: deterministic.decision.evidenceRequested,
      evidenceProvided: deterministic.decision.evidenceProvided,
      missingTechnicalFields: deterministic.decision.missingTechnicalFields,
      suggestedBusinessAction,
    });
    const knowledgeGroundedCustomerSummary = buildKnowledgeGroundedCustomerSummary({
      retrievedKnowledge: deterministic.decision.retrievedKnowledge,
      interpretedFields: mergedFields,
      fallbackSummary: finalAssistantMessage,
    });
    const knowledgeGroundedPlumberSummary = buildKnowledgeGroundedPlumberSummary({
      retrievedKnowledge: deterministic.decision.retrievedKnowledge,
      leadingHypothesisName:
        deterministic.decision.reasoningDecision.leadingHypothesisName,
      competingHypotheses:
        deterministic.decision.reasoningDecision.competingHypotheses,
      reasoningSummary:
        deterministic.decision.reasoningDecision.primaryReasoningSummary,
      suggestedBusinessAction,
    });

    const updatedDecision: ConversationDecision = {
      ...deterministic.decision,
      nextQuestion: finalQuestion,
      finalAssistantMessage: finalAssistantMessage,
      isFinalised: finalizeNow,
      finalisationReason: finalizeNow
        ? aiOutput.finalizationReason ?? 'AI determined sufficient information.'
        : adminCollectionRequired
          ? 'Technical qualification complete; collecting missing admin details.'
          : undefined,
      customerFinalMessage: finalizeNow ? knowledgeGroundedCustomerSummary : undefined,
      businessLeadSummary: `${businessLeadSummary} Knowledge-grounded customer summary: ${knowledgeGroundedCustomerSummary} Knowledge-grounded plumber summary: ${aiOutput.likelyIssueSummaryForPlumber ?? knowledgeGroundedPlumberSummary}`,
      structuredLeadPayload: {
        issueSummary: mergedFields.issueType ?? mergedFields.jobDescription ?? 'unknown',
        knownFacts: mergedConfirmed,
        leadingHypothesis:
          deterministic.decision.reasoningDecision.leadingHypothesisName ?? 'unknown',
        competingHypotheses: deterministic.decision.reasoningDecision.competingHypotheses,
        safetyFlags: deterministic.decision.reasoningDecision.safetyPriority ? ['safety_priority'] : [],
        urgencyLevel: deterministic.session.completionStatus,
        evidenceGathered: deterministic.decision.evidenceProvided.map((item) => item.label),
        evidenceRequested: deterministic.decision.evidenceRequested.map((item) => item.label),
        missingInformation: {
          technical: deterministic.decision.missingTechnicalFields,
          admin: missingAdminFields,
        },
        suggestedBusinessAction,
        dispatchPriority: deterministic.decision.suggestedDispatchPriority,
        notesForPlumber: deterministic.decision.reasoningDecision.primaryReasoningSummary,
        customerSummary: knowledgeGroundedCustomerSummary,
        plumberSummary: aiOutput.likelyIssueSummaryForPlumber ?? knowledgeGroundedPlumberSummary,
        knowledgeChunksUsed: deterministic.decision.retrievedKnowledge.slice(0, 4).map((item) => ({
          chunkId: item.chunk.chunkId,
          title: item.chunk.title,
          audience: item.chunk.metadata.audience,
          contentKind: item.chunk.metadata.contentKind,
          reason: item.relevanceReason,
        })),
        overallLeadStatus,
      },
      missingAdminFields,
      technicalQualificationStatus,
      adminQualificationStatus,
      overallLeadStatus,
      structuredFactsExtracted: [
        ...deterministic.decision.structuredFactsExtracted,
        ...Object.entries(aiOutput.extractedFacts).map(([k, v]) => `${k}=${String(v)}`),
      ],
      guardrailResults: [
        ...deterministic.decision.guardrailResults,
        ...(guardrails.passed
          ? ['ai_guardrails_passed=true']
          : guardrails.failures.map((failure) => `guardrail_fail:${failure}`)),
        ...guardrails.warnings.map((warning) => `guardrail_warn:${warning}`),
        ...(aiQuestionBlockedByRegistry ? ['ai_question_registry_blocked=true'] : []),
        ...(registryNextQuestion &&
        aiOutput.assistantMessage &&
        !aiOutput.assistantMessage.includes(registryNextQuestion)
          ? ['ai_question_registry_override=true']
          : []),
        ...(technicalQualificationComplete ? ['registry_technical_qualification_complete=true'] : []),
        ...(countRegistryQualificationQuestionsAsked(deterministic.session.askedQuestions) >=
        MAX_REGISTRY_QUALIFICATION_QUESTIONS
          ? ['registry_question_cap_reached=true']
          : []),
        ...(aiOutput.readyToFinalize === true ? ['ai_ready_to_finalize=true'] : []),
      ],
      correctionNotes: [
        ...deterministic.decision.correctionNotes,
        ...Object.entries(aiOutput.correctedFacts).map(
          ([key, value]) => `AI corrected fact ${key}=${String(value)}`,
        ),
      ],
    };

    const askedQuestions = deterministic.session.askedQuestions.map((item) => ({ ...item }));
    if (finalizeNow && askedQuestions.length > 0) {
      askedQuestions.pop();
    }
    if (guardrails.passed && askedQuestions.length > 0) {
      const lastAskedIdx = askedQuestions.length - 1;
      const lastQuestionText = finalQuestion || askedQuestions[lastAskedIdx].questionText;
      const registryFieldId = inferFieldIdFromQuestionText(lastQuestionText);
      const aiIntent = deriveQuestionIntent({
        questionText: lastQuestionText,
        targetFieldId: registryFieldId ?? askedQuestions[lastAskedIdx].targetFieldId,
      });
      const intentMeta = getIntentMetadata(aiIntent);
      const targetFieldId =
        registryFieldId ??
        askedQuestions[lastAskedIdx].targetFieldId ??
        intentMeta.targetFields[0];
      askedQuestions[lastAskedIdx] = {
        ...askedQuestions[lastAskedIdx],
        questionText: lastQuestionText,
        questionIntent: aiIntent,
        targetFieldId,
        targetFields: targetFieldId
          ? Array.from(new Set([targetFieldId, ...intentMeta.targetFields]))
          : intentMeta.targetFields,
        acceptedAnswerTypes: intentMeta.acceptedAnswerTypes,
        answerOptions: intentMeta.answerOptions,
        semanticHints: intentMeta.semanticHints,
      };
    }

    const assistantQuestions = [...deterministic.session.assistantQuestions];
    if (finalizeNow && assistantQuestions.length > 0) {
      assistantQuestions[assistantQuestions.length - 1] = finalAssistantMessage;
    } else if (guardrails.passed && assistantQuestions.length > 0) {
      assistantQuestions[assistantQuestions.length - 1] =
        finalQuestion || assistantQuestions[assistantQuestions.length - 1];
    }
    const updatedSession: ConversationSession = {
      ...deterministic.session,
      askedQuestions,
      assistantQuestions,
      interpretedFields: mergedFields,
      confirmedFields: mergedConfirmed,
      completionStatus,
      suggestedBusinessAction,
      latestDecision: updatedDecision,
      turns: deterministic.session.turns.map((turn, index, allTurns) =>
        index === allTurns.length - 1
          ? {
              ...turn,
              assistantQuestion: finalQuestion || finalAssistantMessage,
              notes: [
                ...turn.notes,
                aiOutput.reasoningTraceForDebug,
                ...mergedFactResult.mergeNotes,
                ...(aiOutput.finalizationReason
                  ? [`Finalization reason: ${aiOutput.finalizationReason}`]
                  : []),
                ...(guardrails.passed
                  ? []
                  : guardrails.failures.map((failure) => `Guardrail failure: ${failure}`)),
              ],
            }
          : turn,
      ),
      memory: {
        ...deterministic.session.memory,
        askedQuestions,
      },
    };
    return {
      session: updatedSession,
      decision: updatedDecision,
      aiUsed: true,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown AI error';
    const fallbackDecision: ConversationDecision = {
      ...deterministic.decision,
      guardrailResults: [
        ...deterministic.decision.guardrailResults,
        `ai_error=${message}`,
      ],
      finalAssistantMessage: deterministic.decision.finalAssistantMessage,
    };
    return {
      session: {
        ...deterministic.session,
        latestDecision: fallbackDecision,
      },
      decision: fallbackDecision,
      aiUsed: false,
      aiError: message,
    };
  }
}
