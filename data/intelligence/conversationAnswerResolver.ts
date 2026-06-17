import {
  AskedQuestion,
  ConversationQuestionIntent,
  ConversationSession,
} from '@/types/conversation';
import { ConfidenceBand } from '@/types/intelligence';
import { getIntentTargetFieldIds } from '@/data/intelligence/conversationSlotFiller';
import {
  getIntentForFieldId,
  listRegisteredFieldIds,
  inferFieldIdFromQuestionText,
  resolveQualificationFieldAnswer,
} from '@/data/intelligence/qualificationFieldRegistry';
import {
  inferAnswerPolarity,
  resolveContextualFieldAnswer,
} from '@/data/intelligence/naturalLanguageAnswerInference';

export interface ConversationAnswerResolutionResult {
  resolved: boolean;
  resolvedIntent: ConversationQuestionIntent | 'multi_fact_extraction' | 'unknown';
  resolvedFields: Record<string, string | boolean>;
  inferredSignals: Array<{
    fieldId: string;
    value: string | boolean;
    confidence: number;
    reason: string;
  }>;
  extractedFacts: string[];
  correctionDetected: boolean;
  contradictionDetected: boolean;
  confidenceBand: ConfidenceBand;
  reasoning: string[];
  shouldMarkQuestionAnswered: boolean;
  followUpNeeded: boolean;
}

export function normaliseText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsAnyPhrase(text: string, phrases: string[]): boolean {
  return phrases.some((phrase) => text.includes(phrase));
}

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (b.length > a.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  return true;
}

export function fuzzyIncludes(text: string, phrase: string): boolean {
  if (text.includes(phrase)) return true;
  const words = text.split(' ');
  const phraseWords = phrase.split(' ');
  if (phraseWords.length === 1) {
    return words.some((word) => withinOneEdit(word, phraseWords[0]));
  }
  return false;
}

export function normalizeYesNo(text: string): 'yes' | 'no' | 'unknown' | null {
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
  const yes = ['yes', 'yep', 'yeah', 'correct', "that's right", 'thats right', 'it is'];
  const no = ['no', 'nope', 'not overflowing', 'not overflowing yet', 'nothing is coming out', 'no water outside'];
  const unknown = ['not sure', 'i dont know', "i don't know", 'hard to tell', 'maybe'];

  if (containsAnyPhrase(normalized, unknown)) return 'unknown';
  if (yes.includes(normalized) || /^(yes|yep|yeah|correct)\b/.test(normalized)) return 'yes';
  if (no.includes(normalized) || /^(no|nope)\b/.test(normalized)) return 'no';
  if (normalized === 'its not' || normalized === "it's not" || normalized === 'no its not') return 'no';
  if (normalized === 'it is' || normalized === "it's" || normalized === 'yes it is') return 'yes';

  return null;
}

export function extractDrainageEntities(text: string): {
  resolvedFields: Record<string, string | boolean>;
  inferredSignals: Array<{
    fieldId: string;
    value: string | boolean;
    confidence: number;
    reason: string;
  }>;
} {
  const normalized = normaliseText(text);
  const fields: Record<string, string | boolean> = {};
  const inferredSignals: Array<{
    fieldId: string;
    value: string | boolean;
    confidence: number;
    reason: string;
  }> = [];
  const addInferred = (
    fieldId: string,
    value: string | boolean,
    confidence: number,
    reason: string,
  ) => {
    inferredSignals.push({ fieldId, value, confidence, reason });
  };

  const strongOverflowing = containsAnyPhrase(normalized, [
    'overflowing',
    'water is coming out',
    'bubbling up',
    'coming up through the gully',
    'outside drain is overflowing',
    'water coming out of the outside drain',
    'gully is full',
  ]);
  const weakPooling = containsAnyPhrase(normalized, [
    'there is some pooling',
    'there is pooling',
    'pooling outside',
    'visible pooling',
    'puddling near the drain',
    'outside flow',
    'outside flow and smell',
    'outside wastewater flow',
  ]);
  const noOverflow = containsAnyPhrase(normalized, [
    'not overflowing',
    'not overflowing yet',
    'no overflow',
    'nothing is coming out',
    'blocked but not overflowing',
    'no water outside',
    'not that i can see',
    'dont see any',
    'do not see any',
    'cannot see any',
    'cant see any',
    'no overflow visible',
    'just wont flush',
    'just won t flush',
    'toilets just wont flush',
    'wont drain',
    'won t drain',
    'drains over hours',
    'drains slowly',
    'can be flushed but',
    'level rises and then',
  ]);
  if (strongOverflowing) {
    fields.outsideOverflowActive = true;
    fields.overflowStatus = 'outside';
    fields.currentSymptom = 'outside_overflow';
  } else if (weakPooling) {
    addInferred(
      'outsideOverflowActive',
      true,
      0.62,
      'Pooling/flow language suggests outside overflow but may be intermittent.',
    );
    addInferred(
      'overflowStatus',
      'outside',
      0.58,
      'Outside pooling likely maps to outside overflow status.',
    );
  } else if (noOverflow) {
    fields.outsideOverflowActive = false;
    fields.overflowStatus = 'none_or_unknown';
    fields.electricalProximity = false;
    fields.waterNearElectricals = false;
  }

  const sewageLike =
    containsAnyPhrase(normalized, [
      'smells like sewage',
      'smells like sewer',
      'smells like sewerage',
      'stinks',
      'foul smell',
      'dirty water',
      'brown water',
      'black water',
      'wastewater',
      'sewage',
      'toilet water',
      'looks dirty',
      'not clear water',
    ]) || fuzzyIncludes(normalized, 'smalls');
  const clearLike = containsAnyPhrase(normalized, [
    'clear water',
    'looks like rainwater',
    'no smell',
    'doesnt smell',
    "doesn't smell",
    'just rainwater',
    'stormwater',
    'clean water',
  ]);
  const explicitSewage = containsAnyPhrase(normalized, [
    'definitely sewage',
    'smells like sewage',
    'sewage overflow',
    'sewage coming out',
  ]) || (fuzzyIncludes(normalized, 'smalls') && normalized.includes('sewage'));
  if (sewageLike && !clearLike && explicitSewage) {
    fields.sewageOdor = true;
    fields.outsideOverflowType = 'sewage_or_dirty_wastewater';
    fields.issueType = 'possible_main_sewer_blockage';
    fields.serviceType = 'possible_main_sewer_blockage';
    fields.inferredSystemType = 'sewer_wastewater';
    if (fields.outsideOverflowActive !== false && fields.overflowStatus !== 'none_or_unknown') {
      fields.outsideOverflowActive = true;
      fields.overflowStatus = 'outside';
      fields.currentSymptom = 'outside_overflow';
    }
  } else if (sewageLike && !clearLike) {
    addInferred(
      'sewageOdor',
      true,
      0.72,
      'Odour/wastewater wording suggests sewage involvement but requires confirmation.',
    );
    addInferred(
      'outsideOverflowType',
      'sewage_or_dirty_wastewater',
      0.68,
      'Water description suggests dirty wastewater classification.',
    );
    addInferred(
      'inferredSystemType',
      'sewer_wastewater',
      0.66,
      'Sewage-related phrases suggest sewer/wastewater pathway.',
    );
  } else if (clearLike && !sewageLike) {
    fields.sewageOdor = false;
    fields.outsideOverflowType = 'clear_rainwater_or_stormwater';
    fields.outsideOverflowActive = true;
    fields.overflowStatus = 'outside';
    fields.issueType = 'possible_stormwater_or_wet_weather_surcharge';
    fields.serviceType = 'possible_stormwater_or_wet_weather_surcharge';
    fields.inferredSystemType = 'stormwater';
    fields.rainLinked = true;
    fields.stormwaterOrWetWeatherSignal = true;
  }

  const rainYes = containsAnyPhrase(normalized, [
    'only after rain',
    'when it rains',
    'during storms',
    'after heavy rain',
    'only when it pours',
    'rain seems to trigger it',
  ]);
  const rainNo = containsAnyPhrase(normalized, [
    'happens all the time',
    'its dry',
    "it's dry",
    'hasnt rained',
    "hasn't rained",
    'even in dry weather',
    'not rain related',
  ]);
  if (rainYes) {
    fields.rainLinked = true;
    fields.stormwaterOrWetWeatherSignal = true;
  } else if (rainNo) {
    fields.rainLinked = false;
    fields.stormwaterOrWetWeatherSignal = false;
  }

  const multipleFixtures = containsAnyPhrase(normalized, [
    'toilet and shower',
    'shower backs up too',
    'backs up too',
    'everything is slow',
    'whole house',
    'multiple drains',
    'floor waste gurgles',
    'when i flush the shower fills',
    'laundry and bathroom are both affected',
    'slow draining toilets as well',
    'toilets are slow draining too',
    'toilets are slow draining',
    'toilets slow draining',
    'shower is also gurgling',
    'also gurgling',
    'yes in other toilets',
    'other toilets too',
    'other toilets as well',
    'other toilets',
  ]);
  const gurglingSignal = containsAnyPhrase(normalized, [
    'gurgling',
    'gurgles',
    'bubbling',
  ]);
  const singleFixture = containsAnyPhrase(normalized, [
    'just the toilet',
    'only the toilet',
    'kitchen sink only',
    'only one drain',
    'everything else is fine',
  ]);
  if (multipleFixtures || (gurglingSignal && containsAnyPhrase(normalized, ['toilet', 'shower', 'sink']))) {
    addInferred(
      'affectedFixtureCount',
      'multiple',
      0.7,
      'Multiple-fixture language indicates likely cross-fixture issue.',
    );
    addInferred(
      'crossFixtureBackflow',
      true,
      0.68,
      'Reported multi-fixture interaction suggests cross-fixture backflow.',
    );
    if (
      containsAnyPhrase(normalized, [
        'backs up too',
        'gurgling',
        'gurgles',
        'also gurgling',
        'when we flush',
        'other toilets',
        'yes in other',
      ])
    ) {
      fields.affectedFixtureCount = 'multiple';
      fields.crossFixtureBackflow = true;
      fields.serviceType = 'possible_main_sewer_blockage';
      fields.inferredSystemType = 'sewer_wastewater';
    }
  } else if (gurglingSignal) {
    fields.crossFixtureBackflow = true;
    if (!fields.affectedFixtureCount) {
      fields.affectedFixtureCount = 'multiple';
    }
  } else if (singleFixture) {
    fields.affectedFixtureCount = 'single';
  }
  if (containsAnyPhrase(normalized, ['toilet'])) fields.affectedFixtures = 'toilet';
  if (containsAnyPhrase(normalized, ['shower']) && fields.affectedFixtures) {
    fields.affectedFixtures = `${fields.affectedFixtures},shower`;
  }
  if (containsAnyPhrase(normalized, ['neighbours have the same issue', 'neighbors have the same issue'])) {
    fields.utilityMainSuspected = true;
  }
  if (
    containsAnyPhrase(normalized, [
      'dont believe the neighbors',
      'don t believe the neighbors',
      'dont believe the neighbours',
      'don t believe the neighbours',
      'neighbors are not affected',
      'neighbours are not affected',
      'no neighbors affected',
      'no neighbours affected',
      'just us',
      'only our property',
    ])
  ) {
    fields.utilityMainSuspected = false;
  }

  const sanitationLost = containsAnyPhrase(normalized, [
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
  const sanitationStillAvailable = containsAnyPhrase(normalized, [
    'one toilet still works',
    'another toilet works',
    'guest toilet works',
    'ensuite still works',
    'at least one toilet works',
  ]);
  if (sanitationLost) {
    fields.sanitationAvailable = false;
  } else if (sanitationStillAvailable) {
    fields.sanitationAvailable = true;
  }

  const mainsSewer = containsAnyPhrase(normalized, [
    'mains sewer',
    'main sewer',
    'town sewer',
    'council sewer',
    'public sewer',
    'on sewer',
  ]);
  const septicSystem = containsAnyPhrase(normalized, ['septic', 'onsite wastewater', 'on site wastewater']);
  if (mainsSewer && !septicSystem) {
    fields.sewerServiceType = 'mains_sewer';
  } else if (septicSystem) {
    fields.sewerServiceType = 'septic';
  }

  return { resolvedFields: fields, inferredSignals };
}

export function extractSafetyEntities(text: string): {
  resolvedFields: Record<string, string | boolean>;
  inferredSignals: Array<{
    fieldId: string;
    value: string | boolean;
    confidence: number;
    reason: string;
  }>;
} {
  const normalized = normaliseText(text);
  const nearElectrical = containsAnyPhrase(normalized, [
    'near the switchboard',
    'near power points',
    'near electrical',
    'around appliances',
    'close to wiring',
    'in the meter box',
    'touching extension cords',
  ]);
  const farElectrical = containsAnyPhrase(normalized, [
    'nowhere near power',
    'outside away from electricity',
    'no electrics nearby',
  ]);
  const fields: Record<string, string | boolean> = {};
  const inferredSignals: Array<{
    fieldId: string;
    value: string | boolean;
    confidence: number;
    reason: string;
  }> = [];
  if (nearElectrical) {
    fields.electricalProximity = true;
    fields.safetyFlags = 'electrical_proximity';
    fields.customerUrgency = 'emergency';
    fields.completionStatus = 'safety_escalation_required';
    fields.suggestedBusinessAction = 'urgent_dispatch';
  } else if (farElectrical) {
    fields.electricalProximity = false;
  }
  return { resolvedFields: fields, inferredSignals };
}

function resolveByIntent(
  intent: ConversationQuestionIntent,
  text: string,
): ConversationAnswerResolutionResult {
  const normalized = normaliseText(text);
  const yesNo = normalizeYesNo(text);
  const drainage = extractDrainageEntities(text);
  const safety = extractSafetyEntities(text);
  const resolvedFields = { ...drainage.resolvedFields, ...safety.resolvedFields };
  const inferredSignals = [...drainage.inferredSignals, ...safety.inferredSignals];
  const extractedFacts = Object.entries(resolvedFields).map(([k, v]) => `${k}=${String(v)}`);
  const hasFacts = extractedFacts.length > 0;

  if (intent === 'confirm_outside_overflow') {
    const poolingOnlySignal = containsAnyPhrase(normalized, [
      'some pooling',
      'pooling around',
      'there is pooling',
      'visible pooling',
      'puddling',
    ]);
    const descriptiveOutsideOverflow =
      !poolingOnlySignal &&
      containsAnyPhrase(normalized, [
        'outside near the gully',
        'near the gully',
        'at the gully',
        'from the gully',
        'from the outside drain',
        'water coming out of the gully',
        'overflowing from the gully',
        'outside near the drain',
      ]);
    if (
      yesNo === 'yes' &&
      resolvedFields.outsideOverflowActive !== false &&
      resolvedFields.overflowStatus !== 'none_or_unknown'
    ) {
      resolvedFields.overflowStatus = 'outside';
      resolvedFields.outsideOverflowActive = true;
      resolvedFields.currentSymptom = 'outside_overflow';
    } else if (yesNo === 'no') {
      resolvedFields.overflowStatus = 'none_or_unknown';
      resolvedFields.outsideOverflowActive = false;
    } else if (yesNo === 'unknown') {
      resolvedFields.outsideOverflowActive = 'unknown';
    } else if (
      descriptiveOutsideOverflow &&
      resolvedFields.outsideOverflowActive !== false &&
      resolvedFields.overflowStatus !== 'none_or_unknown'
    ) {
      resolvedFields.overflowStatus = 'outside';
      resolvedFields.outsideOverflowActive = true;
      resolvedFields.currentSymptom = 'outside_overflow';
    }
  }
  if (intent === 'identify_affected_fixtures') {
    if (yesNo === 'yes') {
      resolvedFields.crossFixtureBackflow = true;
      resolvedFields.affectedFixtureCount = 'multiple';
    } else if (yesNo === 'no') {
      resolvedFields.crossFixtureBackflow = false;
      if (!resolvedFields.affectedFixtureCount) {
        resolvedFields.affectedFixtureCount = 'single';
      }
    } else if (
      containsAnyPhrase(normalized, ['gurgling', 'gurgles', 'bubbling']) &&
      yesNo === 'yes'
    ) {
      resolvedFields.crossFixtureBackflow = true;
      resolvedFields.affectedFixtureCount = 'multiple';
    }
  }
  if (intent === 'check_electrical_proximity') {
    const polarity = inferAnswerPolarity(text);
    if (yesNo === 'yes') {
      resolvedFields.electricalProximity = true;
      resolvedFields.waterNearElectricals = true;
      resolvedFields.safetyFlags = 'electrical_proximity';
    } else if (yesNo === 'no' || polarity === 'negative') {
      resolvedFields.electricalProximity = false;
      resolvedFields.waterNearElectricals = false;
    }
  }
  if (intent === 'check_sanitation_available') {
    const sanitationLost = containsAnyPhrase(normalized, [
      'all toilets',
      'every toilet',
      'each toilet',
      'no working toilet',
      'no toilet available',
      'cannot use any toilet',
      'cant use any toilet',
      'all backing up',
      'all wont flush',
      'all won t flush',
      'whole house',
      'none of the toilets work',
      'none of the toilets',
    ]);
    const sanitationStillAvailable = containsAnyPhrase(normalized, [
      'one toilet still works',
      'another toilet works',
      'guest toilet works',
      'ensuite still works',
      'at least one toilet works',
      'can be flushed',
      'can still flush',
      'some drainage',
      'drains slowly',
      'drains over hours',
    ]);
    const polarity = inferAnswerPolarity(text);
    if (yesNo === 'yes' || sanitationStillAvailable || polarity === 'partial_affirmative') {
      resolvedFields.sanitationAvailable = true;
    } else if (yesNo === 'no' || sanitationLost || polarity === 'negative') {
      resolvedFields.sanitationAvailable = false;
    } else if (polarity === 'affirmative') {
      resolvedFields.sanitationAvailable = true;
    }
  }
  if (intent === 'check_service_type') {
    const mainsSewer = containsAnyPhrase(normalized, [
      'mains sewer',
      'main sewer',
      'town sewer',
      'council sewer',
      'public sewer',
      'connected to sewer',
      'on sewer',
    ]);
    const septicSystem = containsAnyPhrase(normalized, [
      'septic',
      'septic pump',
      'septic tank',
      'onsite wastewater',
      'on site wastewater',
      'sewage treatment plant',
      'aerated wastewater',
      'AWTS',
    ]);
    if (mainsSewer && !septicSystem) {
      resolvedFields.sewerServiceType = 'mains_sewer';
    } else if (septicSystem) {
      resolvedFields.sewerServiceType = 'septic';
    }
  }
  if (intent === 'check_utility_involvement') {
    const utilityAnswer = resolveQualificationFieldAnswer(
      'utilityMainSuspected',
      text,
      undefined,
    );
    if (utilityAnswer.resolved) {
      Object.assign(resolvedFields, utilityAnswer.resolvedFields);
    } else {
      const polarity = inferAnswerPolarity(text);
      const utilityInvolved = containsAnyPhrase(normalized, [
        'neighbours affected',
        'neighbors affected',
        'street overflow',
        'manhole',
        'footpath',
      ]);
      const utilityNotInvolved = containsAnyPhrase(normalized, [
        'dont believe',
        'don t believe',
        'not affected',
        'just us',
        'only our property',
        'neighbours are fine',
        'neighbors are fine',
      ]);
      if (utilityInvolved || yesNo === 'yes' || polarity === 'affirmative') {
        resolvedFields.utilityMainSuspected = true;
      } else if (utilityNotInvolved || yesNo === 'no' || polarity === 'negative') {
        resolvedFields.utilityMainSuspected = false;
      }
    }
  }

  const finalFacts = Object.entries(resolvedFields).map(([k, v]) => `${k}=${String(v)}`);
  const intentTargetFieldIds = getIntentTargetFieldIds(intent);
  const resolvedForIntent = intentTargetFieldIds.some(
    (fieldId) => resolvedFields[fieldId] !== undefined,
  );
  const yesNoResolvesIntent =
    yesNo !== null &&
    resolvedForIntent &&
    [
      'confirm_outside_overflow',
      'check_electrical_proximity',
      'check_sanitation_available',
      'identify_affected_fixtures',
      'clarify_rain_link',
      'classify_outside_overflow_type',
      'check_utility_involvement',
      'check_access_point',
      'check_service_type',
    ].includes(intent);
  const resolved = resolvedForIntent || yesNoResolvesIntent || finalFacts.length > 0;
  return {
    resolved,
    resolvedIntent: resolvedForIntent || yesNoResolvesIntent ? intent : 'unknown',
    resolvedFields,
    inferredSignals,
    extractedFacts: finalFacts,
    correctionDetected: normaliseText(text).includes('actually'),
    contradictionDetected: false,
    confidenceBand: resolved ? (finalFacts.length > 1 ? 'high' : 'medium') : 'unknown',
    reasoning: resolved
      ? [`Resolved using intent ${intent} with deterministic phrase matching.`]
      : ['No strong intent-aligned facts extracted from latest message.'],
    shouldMarkQuestionAnswered:
      (resolvedForIntent || yesNoResolvesIntent) && yesNo !== 'unknown',
    followUpNeeded: !(resolvedForIntent || yesNoResolvesIntent) || yesNo === 'unknown',
  };
}

function inferIntentFromQuestion(question: AskedQuestion | undefined): ConversationQuestionIntent {
  if (!question) return 'generic_clarification';
  const mappedFieldId = inferFieldIdFromQuestionText(question.questionText);
  if (mappedFieldId) {
    return getIntentForFieldId(mappedFieldId);
  }
  if (question.targetFieldId) {
    return getIntentForFieldId(question.targetFieldId);
  }
  if (question.questionIntent) return question.questionIntent;
  return 'generic_clarification';
}

function buildFieldResolutionResult(params: {
  fieldId: string;
  resolvedFields: Record<string, string | boolean>;
  reasoning: string;
  latestCustomerMessage: string;
  pendingFieldId?: string;
}): ConversationAnswerResolutionResult {
  const extractedFacts = Object.entries(params.resolvedFields).map(
    ([key, value]) => `${key}=${String(value)}`,
  );
  const marksPendingQuestionAnswered =
    !params.pendingFieldId || params.fieldId === params.pendingFieldId;
  return {
    resolved: true,
    resolvedIntent: getIntentForFieldId(params.fieldId),
    resolvedFields: params.resolvedFields,
    inferredSignals: [],
    extractedFacts,
    correctionDetected: normaliseText(params.latestCustomerMessage).includes('actually'),
    contradictionDetected: false,
    confidenceBand: extractedFacts.length > 1 ? 'high' : 'medium',
    reasoning: [params.reasoning],
    shouldMarkQuestionAnswered: marksPendingQuestionAnswered,
    followUpNeeded: !marksPendingQuestionAnswered,
  };
}

function isBareYesNoAnswer(text: string): boolean {
  const normalized = normaliseText(text);
  return /^(yes|yep|yeah|correct|no|nope)\b/.test(normalized);
}

function hasDescriptiveRegistrySignal(fieldId: string, text: string): boolean {
  const normalized = normaliseText(text);
  const phraseMap: Record<string, string[]> = {
    sanitationAvailable: [
      'all toilets',
      'every toilet',
      'no working toilet',
      'no toilet available',
      'all backing up',
      'all wont flush',
      'all won t flush',
      'none of the toilets',
      'can be flushed',
      'can still flush',
      'drains over hours',
      'drains slowly',
      'some drainage',
      'still flushes',
    ],
    electricalProximity: [
      'switchboard',
      'power point',
      'power points',
      'electrical',
      'outlet',
      'appliance',
    ],
    overflowStatus: [
      'overflowing',
      'backing up',
      'wont flush',
      'won t flush',
      'wont drain',
      'won t drain',
      'not overflowing',
      'no overflow',
      'pooling',
      'coming out',
      'waste coming out',
    ],
    sewerServiceType: ['mains sewer', 'septic', 'town sewer', 'septic pump'],
    affectedFixtureCount: ['just one', 'only one', 'multiple', 'gurgling', 'shower', 'other toilets'],
    utilityMainSuspected: [
      'neighbours affected',
      'neighbors affected',
      'dont believe',
      'don t believe',
      'not affected',
      'just us',
      'only our property',
      'manhole',
    ],
  };
  return containsAnyPhrase(normalized, phraseMap[fieldId] ?? []);
}

function resolveStrongestRegistryFieldAnswer(
  text: string,
  options?: {
    preferredFieldId?: string;
    questionContext?: string;
  },
): { fieldId: string; resolvedFields: Record<string, string | boolean>; reasoning: string } | null {
  const normalized = normaliseText(text);
  const isNaturalLanguageAnswer = normalized.length > 12 && !isBareYesNoAnswer(text);
  let best:
    | { fieldId: string; resolvedFields: Record<string, string | boolean>; reasoning: string; score: number }
    | null = null;
  for (const fieldId of listRegisteredFieldIds()) {
    const answer = resolveQualificationFieldAnswer(fieldId, text, options?.questionContext);
    if (!answer.resolved) continue;
    let score = hasDescriptiveRegistrySignal(fieldId, text) ? 10 : isBareYesNoAnswer(text) ? 1 : 5;
    if (fieldId === options?.preferredFieldId) {
      score += isNaturalLanguageAnswer ? 25 : 15;
    }
    if (
      fieldId === 'sanitationAvailable' &&
      containsAnyPhrase(normalized, ['all toilets', 'every toilet', 'no working toilet'])
    ) {
      score = 20;
    }
    if (
      fieldId === 'overflowStatus' &&
      containsAnyPhrase(normalized, ['all toilets', 'every toilet', 'no working toilet'])
    ) {
      score = 1;
    }
    if (!best || score > best.score) {
      best = {
        fieldId,
        resolvedFields: answer.resolvedFields,
        reasoning: answer.reasoning,
        score,
      };
    }
  }
  const minimumScore =
    options?.preferredFieldId && isNaturalLanguageAnswer ? 3 : 5;
  if (!best || best.score < minimumScore) return null;
  return {
    fieldId: best.fieldId,
    resolvedFields: best.resolvedFields,
    reasoning: best.reasoning,
  };
}

function resolvePendingQuestionAnswer(params: {
  latestCustomerMessage: string;
  previousUnansweredQuestion: AskedQuestion;
}): ConversationAnswerResolutionResult | null {
  const questionText = params.previousUnansweredQuestion.questionText;
  const pendingFieldId = params.previousUnansweredQuestion.targetFieldId;
  const questionMappedFieldId = questionText
    ? inferFieldIdFromQuestionText(questionText)
    : null;
  const effectivePendingFieldId = questionMappedFieldId ?? pendingFieldId;

  if (effectivePendingFieldId) {
    const fieldAnswer = resolveQualificationFieldAnswer(
      effectivePendingFieldId,
      params.latestCustomerMessage,
      questionText,
    );
    if (fieldAnswer.resolved) {
      return buildFieldResolutionResult({
        fieldId: effectivePendingFieldId,
        resolvedFields: fieldAnswer.resolvedFields,
        reasoning: fieldAnswer.reasoning,
        latestCustomerMessage: params.latestCustomerMessage,
        pendingFieldId: effectivePendingFieldId,
      });
    }
  }

  if (effectivePendingFieldId) {
    const contextual = resolveContextualFieldAnswer({
      fieldId: effectivePendingFieldId,
      answerText: params.latestCustomerMessage,
      questionText,
    });
    if (contextual.resolved) {
      return buildFieldResolutionResult({
        fieldId: effectivePendingFieldId,
        resolvedFields: contextual.resolvedFields,
        reasoning: contextual.reasoning,
        latestCustomerMessage: params.latestCustomerMessage,
        pendingFieldId: effectivePendingFieldId,
      });
    }
  }

  if (effectivePendingFieldId) {
    const adminResolution = resolveAdminFieldAnswer(
      effectivePendingFieldId,
      params.latestCustomerMessage,
    );
    if (adminResolution) {
      return buildFieldResolutionResult({
        fieldId: effectivePendingFieldId,
        resolvedFields: adminResolution,
        reasoning: `Resolved ${effectivePendingFieldId} from admin question context.`,
        latestCustomerMessage: params.latestCustomerMessage,
        pendingFieldId: effectivePendingFieldId,
      });
    }
  }

  return null;
}

function resolveAdminFieldAnswer(
  fieldId: string,
  text: string,
): Record<string, string | boolean> | null {
  const raw = text.trim();
  const normalized = normaliseText(text);
  if (!raw) return null;

  if (fieldId === 'customerPhone') {
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 8 && digits.length <= 15) {
      return { customerPhone: raw };
    }
    return null;
  }

  if (fieldId === 'customerName') {
    if (normalizeYesNo(text) !== null) return null;
    const stripped = raw
      .replace(/^my name is\s+/i, '')
      .replace(/^i am\s+/i, '')
      .replace(/^this is\s+/i, '')
      .trim();
    const alphaWords = stripped
      .split(/\s+/)
      .filter((token) => /^[a-z][a-z'-]*$/i.test(token));
    if (alphaWords.length >= 2 && alphaWords.join(' ').length >= 5) {
      return { customerName: stripped };
    }
    return null;
  }

  if (fieldId === 'jobAddress') {
    const hasStreetToken = containsAnyPhrase(normalized, [
      'street',
      'st',
      'road',
      'rd',
      'avenue',
      'ave',
      'court',
      'crt',
      'lane',
      'ln',
      'drive',
      'dr',
      'way',
      'place',
      'pl',
    ]);
    const hasNumber = /\d/.test(raw);
    if (hasNumber && (hasStreetToken || raw.includes(',')) && raw.length >= 8) {
      return { jobAddress: raw };
    }
    return null;
  }

  if (fieldId === 'preferredContactMethod') {
    if (containsAnyPhrase(normalized, ['sms', 'text'])) {
      return { preferredContactMethod: 'sms' };
    }
    if (containsAnyPhrase(normalized, ['email', 'e mail'])) {
      return { preferredContactMethod: 'email' };
    }
    if (containsAnyPhrase(normalized, ['call', 'phone'])) {
      return { preferredContactMethod: 'call' };
    }
    return null;
  }

  if (fieldId === 'accessNotes') {
    if (normalizeYesNo(text) === 'no') {
      return { accessNotes: 'none' };
    }
    if (raw.length >= 3) {
      return { accessNotes: raw };
    }
  }

  return null;
}

export function resolveConversationAnswer(params: {
  latestCustomerMessage: string;
  previousUnansweredQuestion?: AskedQuestion;
  currentConversationSession: ConversationSession;
  existingKnownFacts: Record<string, string | boolean>;
}): ConversationAnswerResolutionResult {
  const {
    latestCustomerMessage,
    previousUnansweredQuestion,
  } = params;
  const questionText = previousUnansweredQuestion?.questionText;
  const pendingFieldId = previousUnansweredQuestion?.targetFieldId;
  const questionMappedFieldId = questionText
    ? inferFieldIdFromQuestionText(questionText)
    : null;
  const effectivePendingFieldId = questionMappedFieldId ?? pendingFieldId;

  if (previousUnansweredQuestion) {
    const pendingResolution = resolvePendingQuestionAnswer({
      latestCustomerMessage,
      previousUnansweredQuestion,
    });
    if (pendingResolution) return pendingResolution;
  }

  if (previousUnansweredQuestion && effectivePendingFieldId) {
    const fieldAnswer = resolveQualificationFieldAnswer(
      effectivePendingFieldId,
      latestCustomerMessage,
      questionText,
    );
    const strongestRegistryAnswer = resolveStrongestRegistryFieldAnswer(latestCustomerMessage, {
      preferredFieldId: effectivePendingFieldId,
      questionContext: questionText,
    });
    const pendingOnlyBareYesNo =
      fieldAnswer.resolved &&
      isBareYesNoAnswer(latestCustomerMessage) &&
      !hasDescriptiveRegistrySignal(effectivePendingFieldId, latestCustomerMessage);
    if (
      strongestRegistryAnswer &&
      pendingOnlyBareYesNo &&
      strongestRegistryAnswer.fieldId !== effectivePendingFieldId
    ) {
      return buildFieldResolutionResult({
        fieldId: strongestRegistryAnswer.fieldId,
        resolvedFields: strongestRegistryAnswer.resolvedFields,
        reasoning: strongestRegistryAnswer.reasoning,
        latestCustomerMessage,
        pendingFieldId: effectivePendingFieldId,
      });
    }
    if (fieldAnswer.resolved) {
      return buildFieldResolutionResult({
        fieldId: effectivePendingFieldId,
        resolvedFields: fieldAnswer.resolvedFields,
        reasoning: fieldAnswer.reasoning,
        latestCustomerMessage,
        pendingFieldId: effectivePendingFieldId,
      });
    }
  }

  if (previousUnansweredQuestion) {
    const strongestRegistryAnswer = resolveStrongestRegistryFieldAnswer(latestCustomerMessage, {
      preferredFieldId: effectivePendingFieldId,
      questionContext: questionText,
    });
    if (strongestRegistryAnswer) {
      const pendingAnswer = effectivePendingFieldId
        ? resolveQualificationFieldAnswer(
            effectivePendingFieldId,
            latestCustomerMessage,
            questionText,
          )
        : null;
      const pendingOnlyBareYesNo =
        Boolean(pendingAnswer?.resolved) &&
        isBareYesNoAnswer(latestCustomerMessage) &&
        !hasDescriptiveRegistrySignal(effectivePendingFieldId!, latestCustomerMessage);
      if (
        !effectivePendingFieldId ||
        pendingOnlyBareYesNo ||
        strongestRegistryAnswer.fieldId === effectivePendingFieldId ||
        strongestRegistryAnswer.fieldId === questionMappedFieldId
      ) {
        return buildFieldResolutionResult({
          fieldId: strongestRegistryAnswer.fieldId,
          resolvedFields: strongestRegistryAnswer.resolvedFields,
          reasoning: strongestRegistryAnswer.reasoning,
          latestCustomerMessage,
          pendingFieldId: effectivePendingFieldId,
        });
      }
    }
  }
  if (pendingFieldId) {
    const fieldAnswer = resolveQualificationFieldAnswer(
      pendingFieldId,
      latestCustomerMessage,
      questionText,
    );
    if (fieldAnswer.resolved) {
      return buildFieldResolutionResult({
        fieldId: pendingFieldId,
        resolvedFields: fieldAnswer.resolvedFields,
        reasoning: fieldAnswer.reasoning,
        latestCustomerMessage,
        pendingFieldId,
      });
    }
  }

  const intent = inferIntentFromQuestion(previousUnansweredQuestion);
  const byIntent = resolveByIntent(intent, latestCustomerMessage);
  if (byIntent.resolved) return byIntent;

  const genericResolvedFields = {
    ...extractDrainageEntities(latestCustomerMessage).resolvedFields,
    ...extractSafetyEntities(latestCustomerMessage).resolvedFields,
  };
  const genericInferredSignals = [
    ...extractDrainageEntities(latestCustomerMessage).inferredSignals,
    ...extractSafetyEntities(latestCustomerMessage).inferredSignals,
  ];
  const genericFacts = Object.entries(genericResolvedFields).map(
    ([key, value]) => `${key}=${String(value)}`,
  );
  const pendingTargetFieldId = previousUnansweredQuestion?.targetFieldId;
  const resolvedPendingField =
    pendingTargetFieldId !== undefined &&
    genericResolvedFields[pendingTargetFieldId] !== undefined;
  return {
    resolved: genericFacts.length > 0,
    resolvedIntent: genericFacts.length > 0 ? 'multi_fact_extraction' : 'unknown',
    resolvedFields: genericResolvedFields,
    inferredSignals: genericInferredSignals,
    extractedFacts: genericFacts,
    correctionDetected: normaliseText(latestCustomerMessage).includes('actually'),
    contradictionDetected: false,
    confidenceBand: genericFacts.length > 1 ? 'medium' : 'unknown',
    reasoning:
      genericFacts.length > 0
        ? ['Resolved via deterministic multi-fact extraction from latest message.']
        : ['No intent or generic entity match was confidently resolved.'],
    shouldMarkQuestionAnswered: resolvedPendingField,
    followUpNeeded: !resolvedPendingField,
  };
}
