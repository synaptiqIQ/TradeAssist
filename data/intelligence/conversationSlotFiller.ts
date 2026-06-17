import { AskedQuestion, ConversationQuestionIntent } from '@/types/conversation';
import {
  getClarifierQuestionForField,
  getConsumerQuestionForField,
  inferFieldIdFromQuestionText,
} from '@/data/intelligence/qualificationFieldRegistry';

function normalizeQuestionText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

const OVERFLOW_STATUS_FIELD_IDS = new Set(['overflowStatus', 'outsideOverflowActive']);

export type QualificationSlotDefinition = {
  slotId: string;
  targetFieldId: string;
  intent: ConversationQuestionIntent;
  alternateFieldIds?: string[];
  priority: number;
  isApplicable: (ctx: SlotContext) => boolean;
};

export type SlotContext = {
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
};

export function isSlotFilled(
  fieldId: string,
  interpretedFields: Record<string, string | boolean>,
  confirmedFields: Record<string, string | boolean>,
): boolean {
  if (Object.prototype.hasOwnProperty.call(confirmedFields, fieldId)) {
    const confirmed = confirmedFields[fieldId];
    if (typeof confirmed === 'boolean') return true;
    if (typeof confirmed === 'string' && confirmed.trim().length > 0) {
      if (confirmed === 'unknown') return false;
      if (OVERFLOW_STATUS_FIELD_IDS.has(fieldId)) return true;
      return confirmed !== 'none_or_unknown';
    }
  }
  const value = interpretedFields[fieldId];
  if (typeof value === 'boolean') return value === true;
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value !== 'unknown' &&
    value !== 'none_or_unknown'
  );
}

function isBlockedDrainContext(ctx: SlotContext): boolean {
  const issue = String(ctx.interpretedFields.issueType ?? '').toLowerCase();
  const description = String(
    ctx.interpretedFields.jobDescription ??
      ctx.interpretedFields.cumulativeCustomerDescription ??
      '',
  ).toLowerCase();
  return (
    issue.includes('drain') ||
    issue.includes('sewer') ||
    issue.includes('blocked') ||
    description.includes('blocked') ||
    description.includes('toilet') ||
    description.includes('gully') ||
    description.includes('sewer')
  );
}

function hasOutsideOverflow(ctx: SlotContext): boolean {
  const status = String(ctx.confirmedFields.overflowStatus ?? ctx.interpretedFields.overflowStatus ?? '');
  return status === 'outside' || status === 'both' || ctx.confirmedFields.outsideOverflowActive === true;
}

export const BLOCKED_DRAIN_QUALIFICATION_SLOTS: QualificationSlotDefinition[] = [
  {
    slotId: 'overflow_status',
    targetFieldId: 'overflowStatus',
    intent: 'confirm_outside_overflow',
    alternateFieldIds: ['outsideOverflowActive'],
    priority: 100,
    isApplicable: isBlockedDrainContext,
  },
  {
    slotId: 'electrical_proximity',
    targetFieldId: 'electricalProximity',
    intent: 'check_electrical_proximity',
    alternateFieldIds: ['waterNearElectricals'],
    priority: 95,
    isApplicable: isBlockedDrainContext,
  },
  {
    slotId: 'sanitation_available',
    targetFieldId: 'sanitationAvailable',
    intent: 'check_sanitation_available',
    priority: 90,
    isApplicable: isBlockedDrainContext,
  },
  {
    slotId: 'fixture_scope',
    targetFieldId: 'affectedFixtureCount',
    intent: 'identify_affected_fixtures',
    alternateFieldIds: ['crossFixtureBackflow', 'affectedFixtures'],
    priority: 80,
    isApplicable: isBlockedDrainContext,
  },
  {
    slotId: 'outside_overflow_type',
    targetFieldId: 'sewageOdor',
    intent: 'classify_outside_overflow_type',
    alternateFieldIds: ['outsideOverflowType'],
    priority: 75,
    isApplicable: (ctx) => isBlockedDrainContext(ctx) && hasOutsideOverflow(ctx),
  },
  {
    slotId: 'rain_linked',
    targetFieldId: 'rainLinked',
    intent: 'clarify_rain_link',
    priority: 70,
    isApplicable: (ctx) => {
      if (!isBlockedDrainContext(ctx)) return false;
      const description = String(
        ctx.interpretedFields.jobDescription ??
          ctx.interpretedFields.cumulativeCustomerDescription ??
          '',
      ).toLowerCase();
      return (
        hasOutsideOverflow(ctx) ||
        description.includes('rain') ||
        ctx.interpretedFields.rainLinked === true
      );
    },
  },
  {
    slotId: 'sewer_service_type',
    targetFieldId: 'sewerServiceType',
    intent: 'check_service_type',
    priority: 65,
    isApplicable: (ctx) =>
      isBlockedDrainContext(ctx) &&
      !isSlotFilled('sewerServiceType', ctx.interpretedFields, ctx.confirmedFields),
  },
  {
    slotId: 'utility_main',
    targetFieldId: 'utilityMainSuspected',
    intent: 'check_utility_involvement',
    priority: 60,
    isApplicable: (ctx) => {
      if (!isBlockedDrainContext(ctx)) return false;
      return (
        ctx.confirmedFields.crossFixtureBackflow === true ||
        ctx.confirmedFields.affectedFixtureCount === 'multiple' ||
        ctx.interpretedFields.crossFixtureBackflow === true ||
        ctx.interpretedFields.affectedFixtureCount === 'multiple'
      );
    },
  },
  {
    slotId: 'access_point',
    targetFieldId: 'accessPointAvailable',
    intent: 'check_access_point',
    priority: 50,
    isApplicable: (ctx) => {
      if (!isBlockedDrainContext(ctx)) return false;
      const onMains =
        ctx.confirmedFields.sewerServiceType === 'mains_sewer' ||
        ctx.interpretedFields.sewerServiceType === 'mains_sewer';
      return (
        onMains &&
        (ctx.confirmedFields.crossFixtureBackflow === true ||
          ctx.confirmedFields.affectedFixtureCount === 'multiple')
      );
    },
  },
];

function hasOutsideBlockedDrainSignal(ctx: SlotContext): boolean {
  const description = String(
    ctx.interpretedFields.jobDescription ??
      ctx.interpretedFields.cumulativeCustomerDescription ??
      '',
  ).toLowerCase();
  return (
    description.includes('blocked drain outside') ||
    description.includes('outside drain') ||
    description.includes('outside gully') ||
    description.includes('outside overflow')
  );
}

const ATOMIC_QUESTIONS_BY_FIELD: Record<string, string> = {
  outsideOverflowType:
    'Does it smell like sewage or look like dirty wastewater, or is it more like clear rainwater?',
  crossFixtureBackflow:
    'When one fixture is used or flushed, does water rise, gurgle, or back up elsewhere?',
  affectedFixtures:
    'Which fixtures are affected (toilet, shower, sink, floor waste, or outside gully)?',
  waterNearElectricals:
    'Is any water or overflow near electrical panels, outlets, appliances, or powered equipment?',
};

function hasInsideBlockedDrainSignal(ctx: SlotContext): boolean {
  const description = String(
    ctx.interpretedFields.jobDescription ??
      ctx.interpretedFields.cumulativeCustomerDescription ??
      '',
  ).toLowerCase();
  const overflowStatus = String(ctx.confirmedFields.overflowStatus ?? ctx.interpretedFields.overflowStatus ?? '');
  return (
    description.includes('toilet') ||
    description.includes('inside') ||
    overflowStatus === 'inside' ||
    overflowStatus === 'both'
  );
}

function getEffectiveSlotPriority(slot: QualificationSlotDefinition, ctx: SlotContext): number {
  let priority = slot.priority;
  if (slot.slotId === 'outside_overflow_type' && hasOutsideOverflow(ctx)) {
    priority = 97;
  }
  if (
    slot.slotId === 'electrical_proximity' &&
    hasOutsideBlockedDrainSignal(ctx) &&
    hasOutsideOverflow(ctx) &&
    !hasInsideBlockedDrainSignal(ctx)
  ) {
    priority = 52;
  }
  if (slot.slotId === 'sanitation_available' && hasOutsideBlockedDrainSignal(ctx)) {
    priority = 51;
  }
  return priority;
}

function getOverflowQuestionForContext(_ctx: SlotContext): string {
  return getConsumerQuestionForField('overflowStatus', _ctx) ?? '';
}

export function getAtomicQuestionForSlot(
  targetFieldId: string,
  ctx?: SlotContext,
): string | null {
  if (ctx) {
    const registryQuestion = getConsumerQuestionForField(targetFieldId, ctx);
    if (registryQuestion) return registryQuestion;
  }
  if (
    (targetFieldId === 'sewageOdor' || targetFieldId === 'outsideOverflowType') &&
    ctx &&
    hasOutsideOverflow(ctx)
  ) {
    return getConsumerQuestionForField('sewageOdor', ctx) ?? ATOMIC_QUESTIONS_BY_FIELD.outsideOverflowType;
  }
  return ATOMIC_QUESTIONS_BY_FIELD[targetFieldId] ?? null;
}

export function buildQuestionFingerprint(params: {
  intent: ConversationQuestionIntent;
  targetFieldId?: string;
  questionText?: string;
}): string {
  const base = params.targetFieldId
    ? `${params.intent}::${params.targetFieldId}`
    : params.intent;
  const normalizedQuestion = params.questionText
    ? normalizeQuestionText(params.questionText)
    : '';
  const isClarifier =
    normalizedQuestion.startsWith('no problem') ||
    normalizedQuestion.startsWith('just to check') ||
    normalizedQuestion.startsWith('just to confirm') ||
    normalizedQuestion.startsWith('no worries');
  return isClarifier ? `${base}::clarifier` : base;
}

export function getIntentTargetFieldIds(intent: ConversationQuestionIntent): string[] {
  if (intent === 'confirm_outside_overflow') {
    return ['overflowStatus', 'outsideOverflowActive', 'currentSymptom'];
  }
  if (intent === 'classify_outside_overflow_type') {
    return ['sewageOdor', 'outsideOverflowType'];
  }
  if (intent === 'identify_affected_fixtures') {
    return ['affectedFixtureCount', 'affectedFixtures', 'crossFixtureBackflow'];
  }
  if (intent === 'clarify_rain_link') {
    return ['rainLinked', 'stormwaterOrWetWeatherSignal'];
  }
  if (intent === 'check_electrical_proximity') {
    return ['electricalProximity', 'waterNearElectricals'];
  }
  if (intent === 'check_sanitation_available') return ['sanitationAvailable'];
  if (intent === 'check_utility_involvement') return ['utilityMainSuspected'];
  if (intent === 'check_access_point') return ['accessPointAvailable'];
  if (intent === 'check_service_type') return ['sewerServiceType'];
  return ['issueType'];
}

export function areIntentSlotsSatisfied(
  intent: ConversationQuestionIntent,
  interpretedFields: Record<string, string | boolean>,
  confirmedFields: Record<string, string | boolean>,
): boolean {
  const isKnown = (fieldId: string) => isSlotFilled(fieldId, interpretedFields, confirmedFields);
  if (intent === 'confirm_outside_overflow') {
    return isKnown('overflowStatus') || isKnown('outsideOverflowActive');
  }
  if (intent === 'classify_outside_overflow_type') {
    return isKnown('sewageOdor') || isKnown('outsideOverflowType');
  }
  if (intent === 'identify_affected_fixtures') {
    return isKnown('affectedFixtureCount') || isKnown('crossFixtureBackflow');
  }
  if (intent === 'clarify_rain_link') return isKnown('rainLinked');
  if (intent === 'check_electrical_proximity') {
    return (
      isKnown('electricalProximity') ||
      isKnown('waterNearElectricals') ||
      (Object.prototype.hasOwnProperty.call(confirmedFields, 'overflowStatus') &&
        confirmedFields.overflowStatus === 'none_or_unknown')
    );
  }
  if (intent === 'check_sanitation_available') return isKnown('sanitationAvailable');
  if (intent === 'check_utility_involvement') return isKnown('utilityMainSuspected');
  if (intent === 'check_access_point') return isKnown('accessPointAvailable');
  if (intent === 'check_service_type') return isKnown('sewerServiceType');
  return false;
}

export function isSlotSatisfied(
  slot: QualificationSlotDefinition,
  ctx: SlotContext,
): boolean {
  const fieldIds = [slot.targetFieldId, ...(slot.alternateFieldIds ?? [])];
  return fieldIds.some((fieldId) => isSlotFilled(fieldId, ctx.interpretedFields, ctx.confirmedFields));
}

export function wasFingerprintAsked(
  fingerprint: string,
  askedQuestions: AskedQuestion[],
): boolean {
  return askedQuestions.some((asked) => {
    const askedFingerprint = buildQuestionFingerprint({
      intent: asked.questionIntent,
      targetFieldId: asked.targetFieldId,
      questionText: asked.questionText,
    });
    return askedFingerprint === fingerprint;
  });
}

export function isQualificationQuestionBlocked(params: {
  questionText: string;
  targetFieldId?: string;
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
}): boolean {
  const fieldId = params.targetFieldId ?? inferFieldIdFromQuestionText(params.questionText);
  if (!fieldId) return false;
  return isSlotFilled(fieldId, params.interpretedFields, params.confirmedFields);
}

export function isQuestionBlockedBySlotPolicy(params: {
  questionText: string;
  targetFieldId?: string;
  intent: ConversationQuestionIntent;
  askedQuestions: AskedQuestion[];
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
}): { blocked: boolean; reason?: string } {
  const ctx: SlotContext = {
    interpretedFields: params.interpretedFields,
    confirmedFields: params.confirmedFields,
  };
  const effectiveFieldId =
    params.targetFieldId ?? inferFieldIdFromQuestionText(params.questionText ?? '');
  if (
    effectiveFieldId &&
    isSlotFilled(effectiveFieldId, ctx.interpretedFields, ctx.confirmedFields)
  ) {
    return {
      blocked: true,
      reason: `Slot ${effectiveFieldId} is already filled (strict slot-filling).`,
    };
  }
  const fingerprint = buildQuestionFingerprint({
    intent: params.intent,
    targetFieldId: params.targetFieldId,
    questionText: params.questionText,
  });

  if (areIntentSlotsSatisfied(params.intent, ctx.interpretedFields, ctx.confirmedFields)) {
    return {
      blocked: true,
      reason: `Intent ${params.intent} slots already satisfied.`,
    };
  }

  if (wasFingerprintAsked(fingerprint, params.askedQuestions)) {
    const matchingAsked = params.askedQuestions.filter((asked) => {
      return (
        buildQuestionFingerprint({
          intent: asked.questionIntent,
          targetFieldId: asked.targetFieldId,
        }) === fingerprint
      );
    });
    const slotStillOpen =
      Boolean(params.targetFieldId) &&
      !isSlotFilled(params.targetFieldId!, ctx.interpretedFields, ctx.confirmedFields);
    const hasUnansweredMatch = matchingAsked.some(
      (asked) => !asked.answered && asked.answerStatus !== 'answered',
    );
    const isParaphraseRetry =
      slotStillOpen &&
      hasUnansweredMatch &&
        !matchingAsked.some(
          (asked) =>
            normalizeQuestionText(asked.questionText) === normalizeQuestionText(params.questionText),
        );
    if (isParaphraseRetry) {
      return { blocked: false };
    }

    const intentUnresolved = !areIntentSlotsSatisfied(
      params.intent,
      ctx.interpretedFields,
      ctx.confirmedFields,
    );
    const allowSafetyRetry =
      params.intent === 'check_electrical_proximity' && intentUnresolved;
    if (!allowSafetyRetry) {
      return {
        blocked: true,
        reason: `Question fingerprint ${fingerprint} already asked.`,
      };
    }
  }

  return { blocked: false };
}

export function pickNextUnresolvedSlotQuestion(ctx: SlotContext): {
  slotId: string;
  targetFieldId: string;
  intent: ConversationQuestionIntent;
  question: string;
  fingerprint: string;
} | null {
  const ordered = [...BLOCKED_DRAIN_QUALIFICATION_SLOTS]
    .filter((slot) => slot.isApplicable(ctx))
    .sort((a, b) => getEffectiveSlotPriority(b, ctx) - getEffectiveSlotPriority(a, ctx));
  for (const slot of ordered) {
    if (isSlotSatisfied(slot, ctx)) continue;
    const question = getAtomicQuestionForSlot(slot.targetFieldId, ctx);
    if (!question) continue;
    return {
      slotId: slot.slotId,
      targetFieldId: slot.targetFieldId,
      intent: slot.intent,
      question,
      fingerprint: buildQuestionFingerprint({
        intent: slot.intent,
        targetFieldId: slot.targetFieldId,
      }),
    };
  }
  return null;
}

export function countRepeatedFingerprintsForResolvedSlots(
  askedQuestions: AskedQuestion[],
  ctx: SlotContext,
): number {
  const seen = new Set<string>();
  let repeats = 0;
  askedQuestions.forEach((asked) => {
    const fingerprint = buildQuestionFingerprint({
      intent: asked.questionIntent,
      targetFieldId: asked.targetFieldId,
    });
    if (seen.has(fingerprint) && areIntentSlotsSatisfied(asked.questionIntent, ctx.interpretedFields, ctx.confirmedFields)) {
      repeats += 1;
    }
    seen.add(fingerprint);
  });
  return repeats;
}

export const MAX_REGISTRY_QUALIFICATION_QUESTIONS = 8;

export const BLOCKED_DRAIN_CORE_FIELD_IDS = [
  'overflowStatus',
  'electricalProximity',
  'sanitationAvailable',
] as const;

export function areBlockedDrainCoreSlotsSatisfied(ctx: SlotContext): boolean {
  if (!isBlockedDrainContext(ctx)) return false;
  return BLOCKED_DRAIN_CORE_FIELD_IDS.every((fieldId) =>
    isSlotFilled(fieldId, ctx.interpretedFields, ctx.confirmedFields),
  );
}

export function countRegistryQualificationQuestionsAsked(
  askedQuestions: AskedQuestion[],
): number {
  const qualificationIntents = new Set<ConversationQuestionIntent>([
    'confirm_outside_overflow',
    'check_electrical_proximity',
    'check_sanitation_available',
    'identify_affected_fixtures',
    'classify_outside_overflow_type',
    'clarify_rain_link',
    'check_utility_involvement',
    'check_access_point',
    'check_service_type',
  ]);
  return askedQuestions.filter((item) => {
    if (qualificationIntents.has(item.questionIntent)) return true;
    return inferFieldIdFromQuestionText(item.questionText) !== null;
  }).length;
}

export function isBlockedDrainTechnicalQualificationComplete(
  ctx: SlotContext,
  askedQuestions: AskedQuestion[],
): boolean {
  if (!isBlockedDrainContext(ctx)) return false;
  if (areBlockedDrainCoreSlotsSatisfied(ctx)) return true;
  if (countRegistryQualificationQuestionsAsked(askedQuestions) >= MAX_REGISTRY_QUALIFICATION_QUESTIONS) {
    return true;
  }
  return pickNextUnresolvedSlotQuestion(ctx) === null;
}
