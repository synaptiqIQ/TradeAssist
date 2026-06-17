import { ConversationQuestionIntent } from '@/types/conversation';
import { resolveContextualFieldAnswer } from '@/data/intelligence/naturalLanguageAnswerInference';

export type SlotContext = {
  interpretedFields: Record<string, string | boolean>;
  confirmedFields: Record<string, string | boolean>;
};

function normaliseText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsAnyPhrase(text: string, phrases: string[]): boolean {
  return phrases.some((phrase) => text.includes(phrase));
}

function normalizeYesNo(text: string): 'yes' | 'no' | 'unknown' | null {
  const normalized = normaliseText(text);
  const noVisibility = [
    'not that i can see',
    'dont see any',
    'do not see any',
    'cannot see any',
    'cant see any',
    'no overflow visible',
    'nothing visible outside',
  ];
  if (containsAnyPhrase(normalized, noVisibility)) return 'no';
  const unknown = ['not sure', 'i dont know', "i don't know", 'hard to tell', 'maybe'];
  if (containsAnyPhrase(normalized, unknown)) return 'unknown';
  if (/^(yes|yep|yeah|correct)\b/.test(normalized)) return 'yes';
  if (/^(no|nope)\b/.test(normalized)) return 'no';
  return null;
}

export type QualificationFieldAnswerResult = {
  resolved: boolean;
  resolvedFields: Record<string, string | boolean>;
  reasoning: string;
};

export type QualificationFieldDefinition = {
  fieldId: string;
  intent: ConversationQuestionIntent;
  consumerQuestion: string | ((ctx: SlotContext) => string);
  clarifierQuestion?: string;
  resolveAnswer: (text: string) => QualificationFieldAnswerResult;
};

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

function resolveOverflowStatus(text: string): QualificationFieldAnswerResult {
  const normalized = normaliseText(text);
  const yesNo = normalizeYesNo(text);
  const fields: Record<string, string | boolean> = {};

  const blockedOutsideDrainOnly =
    containsAnyPhrase(normalized, [
      'blocked outside drain',
      'blocked drain outside',
      'outside drain blocked',
      'have a blocked outside drain',
    ]) &&
    !containsAnyPhrase(normalized, [
      'overflow',
      'pooling',
      'coming out',
      'water coming',
      'backing up',
      'wastewater',
      'waste coming out',
    ]);
  if (blockedOutsideDrainOnly) {
    return {
      resolved: false,
      resolvedFields: {},
      reasoning: 'Blocked outside drain wording alone does not confirm active overflow.',
    };
  }

  const strongOverflowing = containsAnyPhrase(normalized, [
    'overflowing inside',
    'overflowing outside',
    'backing up inside',
    'backing up outside',
    'water coming out',
    'coming out of the gully',
    'outside drain is overflowing',
  ]);
  const insideOverflow = containsAnyPhrase(normalized, [
    'overflowing inside',
    'inside the house',
    'inside overflow',
    'backing up inside',
  ]);
  const outsideOverflow = containsAnyPhrase(normalized, [
    'outside near the gully',
    'near the gully',
    'at the gully',
    'from the gully',
    'outside drain',
    'outside overflow',
    'coming out of the gully',
  ]);
  const noOverflow = containsAnyPhrase(normalized, [
    'not overflowing',
    'not overflowing yet',
    'no overflow',
    'nothing is coming out',
    'no water outside',
    'just wont flush',
    'just won t flush',
    'wont flush',
    'won t flush',
    'wont drain',
    'won t drain',
    'just wont drain',
    'just won t drain',
    'mainly that things just won t drain',
    'things just won t drain',
    'dont see any outside',
    'don t see any outside',
    'no outside blockage',
  ]);
  const poolingOnly = containsAnyPhrase(normalized, [
    'some pooling',
    'pooling around',
    'there is pooling',
    'visible pooling',
    'puddling',
  ]);

  if (insideOverflow && outsideOverflow) {
    fields.overflowStatus = 'both';
    fields.outsideOverflowActive = true;
    fields.currentSymptom = 'inside_and_outside_overflow';
  } else if (insideOverflow || (yesNo === 'yes' && containsAnyPhrase(normalized, ['inside']))) {
    fields.overflowStatus = 'inside';
    fields.outsideOverflowActive = false;
    fields.currentSymptom = 'inside_overflow';
  } else if (
    (outsideOverflow && !poolingOnly) ||
    (yesNo === 'yes' && !noOverflow && !containsAnyPhrase(normalized, ['inside']))
  ) {
    fields.overflowStatus = 'outside';
    fields.outsideOverflowActive = true;
    fields.currentSymptom = 'outside_overflow';
  } else if (yesNo === 'unknown') {
    fields.outsideOverflowActive = 'unknown';
  } else if (noOverflow || yesNo === 'no') {
    fields.overflowStatus = 'none_or_unknown';
    fields.outsideOverflowActive = false;
  }

  const slowDrainNoActiveOverflow = containsAnyPhrase(normalized, [
    'drains over hours',
    'drains slowly',
    'slow drain',
    'slow draining',
    'level rises and then',
    'rises and then it won t drain',
    'not completely',
    'can be flushed but drains',
    'flush but drains',
    'drains eventually',
    'even then not completely',
  ]);
  if (
    slowDrainNoActiveOverflow &&
    !strongOverflowing &&
    !insideOverflow &&
    !(outsideOverflow && !poolingOnly)
  ) {
    fields.overflowStatus = 'none_or_unknown';
    fields.outsideOverflowActive = false;
  }

  const resolved = Object.keys(fields).length > 0;
  return {
    resolved,
    resolvedFields: fields,
    reasoning: resolved
      ? 'Resolved overflow status from consumer language.'
      : 'Could not determine overflow status from message.',
  };
}

function resolveSanitationAvailable(text: string): QualificationFieldAnswerResult {
  const normalized = normaliseText(text);
  const yesNo = normalizeYesNo(text);
  const fields: Record<string, string | boolean> = {};

  const unusable = containsAnyPhrase(normalized, [
    'completely blocked and unusable',
    'completely blocked',
    'completely unusable',
    'cannot flush',
    'cant flush',
    'can t flush',
    'won t flush at all',
    'not flush at all',
    'no drainage at all',
    'doesn t drain at all',
    'does not drain at all',
    'blocked and unusable',
    'not usable',
    'all toilets',
    'every toilet',
    'no working toilet',
    'no toilet available',
    'cannot use any toilet',
    'cant use any toilet',
    'all backing up',
    'all wont flush',
    'all won t flush',
    'none of the toilets work',
    'whole house',
  ]);
  const partiallyUsable = containsAnyPhrase(normalized, [
    'can be flushed',
    'can still flush',
    'can flush but',
    'still be flushed',
    'still flushes',
    'flushed with some drainage',
    'some drainage',
    'drains slowly',
    'drains over hours',
    'drains over',
    'drains eventually',
    'slow drain',
    'slow draining',
    'partially drains',
    'not completely',
    'over hours',
    'one toilet still works',
    'another toilet works',
    'guest toilet works',
    'ensuite still works',
    'at least one toilet works',
  ]);

  if (partiallyUsable && !containsAnyPhrase(normalized, ['completely blocked and unusable'])) {
    fields.sanitationAvailable = true;
  } else if (unusable) {
    fields.sanitationAvailable = false;
  } else if (yesNo === 'yes') {
    fields.sanitationAvailable = true;
  } else if (yesNo === 'no') {
    fields.sanitationAvailable = false;
  }

  const resolved = Object.prototype.hasOwnProperty.call(fields, 'sanitationAvailable');
  return {
    resolved,
    resolvedFields: fields,
    reasoning: resolved
      ? 'Resolved toilet usability from natural language.'
      : 'Could not resolve sanitationAvailable.',
  };
}

function resolveUtilityMainSuspected(text: string): QualificationFieldAnswerResult {
  const normalized = normaliseText(text);
  const yesNo = normalizeYesNo(text);
  const fields: Record<string, string | boolean> = {};

  const utilityInvolved = containsAnyPhrase(normalized, [
    'neighbours affected',
    'neighbors affected',
    'neighbor affected',
    'neighbour affected',
    'street overflow',
    'overflow from the street',
    'manhole',
    'footpath overflow',
    'council reported',
    'whole street',
    'other houses',
    'neighbours too',
    'neighbors too',
  ]);
  const utilityNotInvolved = containsAnyPhrase(normalized, [
    'just us',
    'only our property',
    'neighbours are fine',
    'neighbors are fine',
    'dont believe the neighbors',
    'don t believe the neighbors',
    'dont believe the neighbours',
    'don t believe the neighbours',
    'neighbors are not affected',
    'neighbours are not affected',
    'not affecting neighbors',
    'not affecting neighbours',
    'no neighbors affected',
    'no neighbours affected',
    'only us',
    'just our house',
    'our property only',
    'believe the neighbors are not',
    'believe the neighbours are not',
  ]);

  if (utilityInvolved) {
    fields.utilityMainSuspected = true;
  } else if (utilityNotInvolved || yesNo === 'no') {
    fields.utilityMainSuspected = false;
  } else if (yesNo === 'yes') {
    fields.utilityMainSuspected = true;
  }

  const resolved = Object.prototype.hasOwnProperty.call(fields, 'utilityMainSuspected');
  return {
    resolved,
    resolvedFields: fields,
    reasoning: resolved
      ? 'Resolved utility involvement from natural language.'
      : 'Could not resolve utilityMainSuspected.',
  };
}

function resolveBooleanField(
  text: string,
  fieldId: string,
  yesPhrases: string[] = [],
  noPhrases: string[] = [],
): QualificationFieldAnswerResult {
  const normalized = normaliseText(text);
  const yesNo = normalizeYesNo(text);
  const fields: Record<string, string | boolean> = {};

  if (yesNo === 'yes' || containsAnyPhrase(normalized, yesPhrases)) {
    fields[fieldId] = true;
  } else if (yesNo === 'no' || containsAnyPhrase(normalized, noPhrases)) {
    fields[fieldId] = false;
  }

  const resolved = Object.prototype.hasOwnProperty.call(fields, fieldId);
  return {
    resolved,
    resolvedFields: fields,
    reasoning: resolved
      ? `Resolved ${fieldId} from yes/no or descriptive phrase.`
      : `Could not resolve ${fieldId}.`,
  };
}

export const QUALIFICATION_FIELD_REGISTRY: Record<string, QualificationFieldDefinition> = {
  overflowStatus: {
    fieldId: 'overflowStatus',
    intent: 'confirm_outside_overflow',
    consumerQuestion: (ctx) =>
      hasOutsideBlockedDrainSignal(ctx)
        ? 'Is water or waste coming out of an outside drain or gully right now?'
        : 'Can you see any water or sewage overflowing anywhere right now, or is it mainly that things just won\'t drain?',
    clarifierQuestion:
      'Just to check — is anything actually overflowing right now, or is it mainly blocked/slow with no overflow?',
    resolveAnswer: resolveOverflowStatus,
  },
  electricalProximity: {
    fieldId: 'electricalProximity',
    intent: 'check_electrical_proximity',
    consumerQuestion:
      'Is any water or overflow near power points, a switchboard, or electrical appliances?',
    clarifierQuestion:
      'Quick safety check — is any water near electrical outlets, the switchboard, or powered equipment?',
    resolveAnswer: (text) => {
      const result = resolveBooleanField(text, 'electricalProximity', [
        'near the switchboard',
        'near power points',
        'near electrical',
        'around appliances',
        'close to wiring',
        'in the meter box',
      ], [
        'nowhere near power',
        'no electrics nearby',
        'not near electrical',
      ]);
      if (result.resolvedFields.electricalProximity === true) {
        result.resolvedFields.waterNearElectricals = true;
        result.resolvedFields.safetyFlags = 'electrical_proximity';
      } else if (result.resolvedFields.electricalProximity === false) {
        result.resolvedFields.waterNearElectricals = false;
      }
      return result;
    },
  },
  sanitationAvailable: {
    fieldId: 'sanitationAvailable',
    intent: 'check_sanitation_available',
    consumerQuestion: 'Do you still have at least one toilet you can use?',
    clarifierQuestion:
      'Just to confirm — is there at least one working toilet in the home right now?',
    resolveAnswer: resolveSanitationAvailable,
  },
  affectedFixtureCount: {
    fieldId: 'affectedFixtureCount',
    intent: 'identify_affected_fixtures',
    consumerQuestion: 'Is it just one toilet, sink, or shower — or are several drains affected?',
    clarifierQuestion:
      'All good — is only one fixture affected, or are multiple fixtures (toilet/shower/sink) involved?',
    resolveAnswer: (text) => {
      const normalized = normaliseText(text);
      const yesNo = normalizeYesNo(text);
      const fields: Record<string, string | boolean> = {};
      const multiple = containsAnyPhrase(normalized, [
        'multiple',
        'several',
        'more than one',
        'whole house',
        'all toilets',
        'gurgling',
        'gurgles',
        'basin gurgles',
        'shower gurgles',
        'backs up too',
        'other toilets',
      ]);
      const single = containsAnyPhrase(normalized, [
        'just one',
        'only one',
        'just the toilet',
        'only the toilet',
        'one fixture',
      ]);
      if (yesNo === 'yes' || multiple) {
        fields.affectedFixtureCount = 'multiple';
        fields.crossFixtureBackflow = true;
      } else if (yesNo === 'no' || single) {
        fields.affectedFixtureCount = 'single';
        fields.crossFixtureBackflow = false;
      } else if (
        containsAnyPhrase(normalized, ['gurgling', 'gurgles', 'bubbling']) &&
        (yesNo === 'yes' || normalizeYesNo(text) === 'yes')
      ) {
        fields.affectedFixtureCount = 'multiple';
        fields.crossFixtureBackflow = true;
      }
      const resolved = Object.keys(fields).length > 0;
      return {
        resolved,
        resolvedFields: fields,
        reasoning: resolved ? 'Resolved fixture scope.' : 'Could not resolve fixture scope.',
      };
    },
  },
  sewageOdor: {
    fieldId: 'sewageOdor',
    intent: 'classify_outside_overflow_type',
    consumerQuestion:
      'Does the water smell like sewage or look like dirty wastewater — or more like clear rainwater?',
    clarifierQuestion:
      'No worries — does it seem more like sewage/dirty wastewater, or clear/rainwater?',
    resolveAnswer: (text) => {
      const normalized = normaliseText(text);
      const fields: Record<string, string | boolean> = {};
      const sewageLike = containsAnyPhrase(normalized, [
        'sewage',
        'sewer smell',
        'foul smell',
        'dirty water',
        'dirty wastewater',
        'brown water',
        'stinks',
      ]);
      const clearLike = containsAnyPhrase(normalized, [
        'clear water',
        'rainwater',
        'stormwater',
        'no smell',
        'doesnt smell',
      ]);
      if (sewageLike && !clearLike) {
        fields.sewageOdor = true;
        fields.outsideOverflowType = 'sewage_or_dirty_wastewater';
      } else if (clearLike && !sewageLike) {
        fields.sewageOdor = false;
        fields.outsideOverflowType = 'clear_rainwater_or_stormwater';
      }
      const resolved = Object.keys(fields).length > 0;
      return {
        resolved,
        resolvedFields: fields,
        reasoning: resolved ? 'Resolved overflow type classification.' : 'Could not classify overflow type.',
      };
    },
  },
  rainLinked: {
    fieldId: 'rainLinked',
    intent: 'clarify_rain_link',
    consumerQuestion: 'Does this mainly happen during or after rain?',
    clarifierQuestion:
      'Just to confirm: does this happen only during/after rain, or also in dry weather?',
    resolveAnswer: (text) =>
      resolveBooleanField(
        text,
        'rainLinked',
        ['only after rain', 'when it rains', 'during storms', 'after heavy rain', 'after rain'],
        ['dry weather', 'hasnt rained', 'even in dry weather', 'not rain related', 'all the time'],
      ),
  },
  sewerServiceType: {
    fieldId: 'sewerServiceType',
    intent: 'check_service_type',
    consumerQuestion:
      'Are you connected to mains sewer, or do you have a septic tank on the property?',
    clarifierQuestion:
      'Just to confirm — mains sewer, or an onsite septic/wastewater system?',
    resolveAnswer: (text) => {
      const normalized = normaliseText(text);
      const fields: Record<string, string | boolean> = {};
      const mainsSewer = containsAnyPhrase(normalized, [
        'mains sewer',
        'main sewer',
        'town sewer',
        'council sewer',
        'public sewer',
        'on sewer',
        'connected to sewer',
        'mains',
        'on mains',
      ]);
      const septicSystem = containsAnyPhrase(normalized, [
        'septic',
        'septic pump',
        'septic tank',
        'onsite wastewater',
        'on site wastewater',
      ]);
      if (mainsSewer && !septicSystem) {
        fields.sewerServiceType = 'mains_sewer';
      } else if (septicSystem) {
        fields.sewerServiceType = 'septic';
      }
      const resolved = Object.prototype.hasOwnProperty.call(fields, 'sewerServiceType');
      return {
        resolved,
        resolvedFields: fields,
        reasoning: resolved ? 'Resolved sewer service type.' : 'Could not resolve sewer service type.',
      };
    },
  },
  utilityMainSuspected: {
    fieldId: 'utilityMainSuspected',
    intent: 'check_utility_involvement',
    consumerQuestion:
      'Are neighbours affected too, or is there overflow from the street, footpath, or a manhole?',
    resolveAnswer: resolveUtilityMainSuspected,
  },
  accessPointAvailable: {
    fieldId: 'accessPointAvailable',
    intent: 'check_access_point',
    consumerQuestion:
      'Is there an outside inspection opening or cleanout on the property? (You don\'t need to open it.)',
    resolveAnswer: (text) =>
      resolveBooleanField(text, 'accessPointAvailable', [
        'inspection opening',
        'cleanout',
        'org',
        'boundary trap',
        'access point',
      ], ['no cleanout', 'dont know where', 'no access point']),
  },
};

export function getQualificationFieldDefinition(
  fieldId: string,
): QualificationFieldDefinition | undefined {
  return QUALIFICATION_FIELD_REGISTRY[fieldId];
}

export function getIntentForFieldId(fieldId: string): ConversationQuestionIntent {
  return QUALIFICATION_FIELD_REGISTRY[fieldId]?.intent ?? 'generic_clarification';
}

export function getConsumerQuestionForField(fieldId: string, ctx: SlotContext): string | null {
  const definition = QUALIFICATION_FIELD_REGISTRY[fieldId];
  if (!definition) return null;
  return typeof definition.consumerQuestion === 'function'
    ? definition.consumerQuestion(ctx)
    : definition.consumerQuestion;
}

export function getClarifierQuestionForField(fieldId: string): string | null {
  return QUALIFICATION_FIELD_REGISTRY[fieldId]?.clarifierQuestion ?? null;
}

export function resolveQualificationFieldAnswer(
  fieldId: string,
  text: string,
  questionContext?: string,
): QualificationFieldAnswerResult {
  const definition = QUALIFICATION_FIELD_REGISTRY[fieldId];
  if (!definition) {
    return { resolved: false, resolvedFields: {}, reasoning: `No registry entry for ${fieldId}.` };
  }
  const direct = definition.resolveAnswer(text);
  if (direct.resolved) return direct;
  if (!questionContext?.trim()) return direct;
  const contextual = resolveContextualFieldAnswer({
    fieldId,
    answerText: text,
    questionText: questionContext,
  });
  if (contextual.resolved) {
    return {
      resolved: true,
      resolvedFields: contextual.resolvedFields,
      reasoning: contextual.reasoning,
    };
  }
  return direct;
}

export function listRegisteredFieldIds(): string[] {
  return Object.keys(QUALIFICATION_FIELD_REGISTRY);
}

function normalizeQuestionText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasEstablishedBlockedDrainContext(
  interpretedFields: Record<string, string | boolean>,
  confirmedFields: Record<string, string | boolean> = {},
  normalizedDescription = '',
): boolean {
  const description =
    normalizedDescription ||
    String(
      interpretedFields.jobDescription ??
        interpretedFields.cumulativeCustomerDescription ??
        '',
    ).toLowerCase();
  const issueType = String(interpretedFields.issueType ?? confirmedFields.issueType ?? '');
  return (
    description.includes('blocked toilet') ||
    description.includes('toilet blocked') ||
    description.includes('toilet seems blocked') ||
    description.includes("toilet won't flush") ||
    description.includes('toilet won t flush') ||
    description.includes('toilet wont flush') ||
    description.includes('blocked drain') ||
    issueType.includes('blocked') ||
    issueType.includes('drain') ||
    issueType.includes('sewer') ||
    issueType.includes('blockage') ||
    interpretedFields.serviceType === 'blocked_drain' ||
    confirmedFields.serviceType === 'blocked_drain' ||
    confirmedFields.overflowStatus === 'none_or_unknown' ||
    interpretedFields.overflowStatus === 'none_or_unknown'
  );
}

export function inferFieldIdFromQuestionText(questionText: string): string | null {
  const normalized = normalizeQuestionText(questionText);
  if (!normalized) return null;

  for (const [fieldId, definition] of Object.entries(QUALIFICATION_FIELD_REGISTRY)) {
    const clarifier = definition.clarifierQuestion
      ? normalizeQuestionText(definition.clarifierQuestion)
      : '';
    if (clarifier && (normalized === clarifier || normalized.includes(clarifier.slice(0, 40)))) {
      return fieldId;
    }
    const consumer =
      typeof definition.consumerQuestion === 'string'
        ? normalizeQuestionText(definition.consumerQuestion)
        : '';
    if (consumer && (normalized === consumer || normalized.includes(consumer.slice(0, 40)))) {
      return fieldId;
    }
  }

  if (
    normalized.includes('water or sewage overflowing') ||
    normalized.includes('things just won t drain') ||
    normalized.includes('mainly that things just won t drain')
  ) {
    return 'overflowStatus';
  }
  if (
    normalized.includes('inside') &&
    (normalized.includes('sewage') ||
      normalized.includes('overflow') ||
      normalized.includes('wastewater') ||
      normalized.includes('backing up'))
  ) {
    return 'overflowStatus';
  }
  if (
    normalized.includes('smell like sewage') ||
    normalized.includes('dirty wastewater') ||
    normalized.includes('clear rainwater')
  ) {
    return 'sewageOdor';
  }
  if (normalized.includes('power points') || normalized.includes('switchboard')) {
    return 'electricalProximity';
  }
  if (
    normalized.includes('toilet you can use') ||
    normalized.includes('working toilet') ||
    normalized.includes('toilet currently usable') ||
    normalized.includes('normal flushing and waste disposal') ||
    normalized.includes('usable for normal flushing') ||
    normalized.includes('completely blocked and unusable') ||
    normalized.includes('still be flushed') ||
    normalized.includes('flushed with some drainage') ||
    (normalized.includes('toilet') && normalized.includes('unusable')) ||
    (normalized.includes('flush') && normalized.includes('some drainage'))
  ) {
    return 'sanitationAvailable';
  }
  if (
    normalized.includes('water level rise') ||
    (normalized.includes('flush the toilet') && normalized.includes('drain slowly'))
  ) {
    return 'overflowStatus';
  }
  if (
    normalized.includes('neighbours affected') ||
    normalized.includes('neighbors affected') ||
    normalized.includes('street footpath or a manhole') ||
    (normalized.includes('manhole') && normalized.includes('neighbour')) ||
    (normalized.includes('manhole') && normalized.includes('neighbor'))
  ) {
    return 'utilityMainSuspected';
  }
  if (
    normalized.includes('gurgling') ||
    normalized.includes('bubbling sounds') ||
    (normalized.includes('fixtures') && normalized.includes('backing up'))
  ) {
    return 'affectedFixtureCount';
  }

  return null;
}
