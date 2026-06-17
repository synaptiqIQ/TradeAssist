export type AnswerPolarity = 'affirmative' | 'negative' | 'partial_affirmative' | 'unknown';

export type ContextualFieldAnswerResult = {
  resolved: boolean;
  resolvedFields: Record<string, string | boolean>;
  reasoning: string;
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

export function inferAnswerPolarity(text: string): AnswerPolarity {
  const normalized = normaliseText(text);
  if (!normalized) return 'unknown';

  const unknownPhrases = [
    'not sure',
    'i dont know',
    "i don't know",
    'hard to tell',
    'maybe',
    'unclear',
  ];
  if (containsAnyPhrase(normalized, unknownPhrases)) return 'unknown';

  if (/^(yes|yep|yeah|correct|that s right|thats right)\b/.test(normalized)) {
    return 'affirmative';
  }
  if (/^(no|nope)\b/.test(normalized)) {
    return 'negative';
  }

  const partialAffirmativePhrases = [
    'can be flushed but',
    'can still flush but',
    'can flush but',
    'it flushes but',
    'still flushes but',
    'some drainage but',
    'drains but',
    'works but',
    'usable but',
  ];
  if (containsAnyPhrase(normalized, partialAffirmativePhrases)) {
    return 'partial_affirmative';
  }

  const affirmativePhrases = [
    'yes',
    'yeah',
    'still works',
    'still flushes',
    'can be flushed',
    'can still flush',
    'can flush',
    'some drainage',
    'drains slowly',
    'drains over',
    'there is',
    'we can',
    'it is',
    'near the switchboard',
    'near power',
    'near electrical',
    'overflowing',
    'backing up',
    'coming out',
    'on mains sewer',
    'mains sewer',
    'septic',
  ];
  const negativePhrases = [
    'not that i can see',
    'dont see any',
    'do not see any',
    'cannot see any',
    'cant see any',
    'no overflow',
    'not overflowing',
    'nothing is coming out',
    'nowhere near',
    'no electrics',
    'not near',
    'no water near',
    'completely blocked',
    'completely unusable',
    'cannot flush',
    'cant flush',
    'won t flush at all',
    'no working toilet',
    'all toilets',
    'every toilet',
    'none of the toilets',
    'things just won t drain',
    'just won t drain',
    'won t drain',
    'wont drain',
    'no its not',
    'its not',
    'dont believe',
    'don t believe',
    'not affected',
    'neighbors are not',
    'neighbours are not',
  ];

  const hasAffirmative = containsAnyPhrase(normalized, affirmativePhrases);
  const hasNegative = containsAnyPhrase(normalized, negativePhrases);

  if (hasAffirmative && hasNegative) {
    if (normalized.includes(' but ')) {
      const beforeBut = normalized.split(' but ')[0] ?? '';
      if (containsAnyPhrase(beforeBut, ['can', 'still', 'some', 'yes', 'flushes', 'works'])) {
        return 'partial_affirmative';
      }
    }
    return 'unknown';
  }
  if (hasNegative) return 'negative';
  if (hasAffirmative) return 'affirmative';

  if (
    normalized.includes('not ') ||
    normalized.startsWith('no ') ||
    normalized.includes(' none ') ||
    normalized.includes(' nowhere ')
  ) {
    return 'negative';
  }

  return 'unknown';
}

function resolveOverflowFromContext(
  answerText: string,
  questionText: string | undefined,
  polarity: AnswerPolarity,
): ContextualFieldAnswerResult {
  const answer = normaliseText(answerText);
  const question = questionText ? normaliseText(questionText) : '';
  const fields: Record<string, string | boolean> = {};

  const overflowQuestion =
    question.includes('overflow') ||
    question.includes('won t drain') ||
    question.includes('water or sewage') ||
    question.includes('water level rise') ||
    question.includes('drain slowly');

  const slowDrainSignals = containsAnyPhrase(answer, [
    'won t drain',
    'wont drain',
    'slow drain',
    'slow draining',
    'drains slowly',
    'drains over hours',
    'drains over',
    'drains eventually',
    'level rises and then',
    'not completely',
    'can be flushed but drains',
    'flush but drains',
    'things just won t drain',
    'just won t drain',
  ]);
  const activeOverflowSignals = containsAnyPhrase(answer, [
    'overflowing',
    'backing up inside',
    'backing up outside',
    'water coming out',
    'coming out of the gully',
    'sewage coming up',
    'pooling inside',
  ]);

  if (slowDrainSignals && !activeOverflowSignals) {
    fields.overflowStatus = 'none_or_unknown';
    fields.outsideOverflowActive = false;
    return {
      resolved: true,
      resolvedFields: fields,
      reasoning: 'Interpreted slow-drain / no-overflow language in answer to overflow question.',
    };
  }

  if (activeOverflowSignals) {
    fields.outsideOverflowActive = true;
    fields.overflowStatus = answer.includes('inside') ? 'inside' : 'outside';
    return {
      resolved: true,
      resolvedFields: fields,
      reasoning: 'Interpreted active overflow language from natural answer.',
    };
  }

  if (overflowQuestion) {
    if (polarity === 'negative') {
      fields.overflowStatus = 'none_or_unknown';
      fields.outsideOverflowActive = false;
      return {
        resolved: true,
        resolvedFields: fields,
        reasoning: 'Negative natural-language answer to overflow question — no active overflow.',
      };
    }
    if (polarity === 'affirmative' || polarity === 'partial_affirmative') {
      if (question.includes('drain slowly') || question.includes('water level rise')) {
        fields.overflowStatus = 'none_or_unknown';
        fields.outsideOverflowActive = false;
        return {
          resolved: true,
          resolvedFields: fields,
          reasoning:
            'Affirmative answer to slow-drain symptom question — blocked/slow without overflow.',
        };
      }
    }
  }

  return { resolved: false, resolvedFields: {}, reasoning: 'Could not infer overflow from context.' };
}

function resolveBooleanFromContext(
  fieldId: string,
  answerText: string,
  questionText: string | undefined,
  polarity: AnswerPolarity,
): ContextualFieldAnswerResult {
  const answer = normaliseText(answerText);
  const question = questionText ? normaliseText(questionText) : '';
  const fields: Record<string, string | boolean> = {};

  if (fieldId === 'sanitationAvailable') {
    const usabilityQuestion =
      question.includes('unusable') ||
      question.includes('working toilet') ||
      question.includes('toilet you can use') ||
      question.includes('still be flushed') ||
      question.includes('some drainage') ||
      question.includes('usable');

    const partialUsability = containsAnyPhrase(answer, [
      'can be flushed',
      'can still flush',
      'can flush but',
      'still flushes',
      'some drainage',
      'drains slowly',
      'drains over',
      'drains eventually',
      'not completely',
      'over hours',
    ]);
    const lostSanitation = containsAnyPhrase(answer, [
      'completely blocked',
      'completely unusable',
      'cannot flush',
      'cant flush',
      'won t flush at all',
      'no drainage at all',
      'all toilets',
      'every toilet',
      'no working toilet',
    ]);

    if (partialUsability && !containsAnyPhrase(answer, ['completely blocked and unusable'])) {
      fields.sanitationAvailable = true;
      return {
        resolved: true,
        resolvedFields: fields,
        reasoning: 'Partial usability language indicates at least one working toilet.',
      };
    }
    if (lostSanitation) {
      fields.sanitationAvailable = false;
      return {
        resolved: true,
        resolvedFields: fields,
        reasoning: 'Lost-sanitation language indicates no usable toilet.',
      };
    }
    if (usabilityQuestion) {
      if (polarity === 'affirmative' || polarity === 'partial_affirmative') {
        fields.sanitationAvailable = true;
        return {
          resolved: true,
          resolvedFields: fields,
          reasoning: 'Affirmative natural-language answer to toilet-usability question.',
        };
      }
      if (polarity === 'negative') {
        fields.sanitationAvailable = false;
        return {
          resolved: true,
          resolvedFields: fields,
          reasoning: 'Negative natural-language answer to toilet-usability question.',
        };
      }
    }
  }

  if (fieldId === 'electricalProximity') {
    const electricalQuestion =
      question.includes('power point') ||
      question.includes('switchboard') ||
      question.includes('electrical') ||
      question.includes('powered equipment');

    const nearElectrical = containsAnyPhrase(answer, [
      'near the switchboard',
      'near power',
      'near electrical',
      'power points',
      'around appliances',
      'close to wiring',
    ]);
    const farElectrical =
      polarity === 'negative' ||
      containsAnyPhrase(answer, [
        'not near',
        'nowhere near',
        'no electrics',
        'no water near',
        'not that i can see',
        'dont see any',
        'do not see any',
        'cannot see any',
        'cant see any',
      ]);

    if (nearElectrical) {
      fields.electricalProximity = true;
      fields.waterNearElectricals = true;
      return {
        resolved: true,
        resolvedFields: fields,
        reasoning: 'Near-electrical language detected in answer.',
      };
    }
    if (farElectrical && (electricalQuestion || polarity === 'negative')) {
      fields.electricalProximity = false;
      fields.waterNearElectricals = false;
      return {
        resolved: true,
        resolvedFields: fields,
        reasoning: 'Negative / not-visible answer to electrical-proximity question.',
      };
    }
  }

  if (fieldId === 'affectedFixtureCount') {
    const scopeQuestion =
      question.includes('one fixture') ||
      question.includes('multiple fixtures') ||
      question.includes('several drains') ||
      question.includes('other sinks') ||
      question.includes('backing up or gurgling');

    if (scopeQuestion) {
      if (polarity === 'affirmative' || containsAnyPhrase(answer, ['other', 'multiple', 'several', 'gurgling'])) {
        fields.affectedFixtureCount = 'multiple';
        fields.crossFixtureBackflow = true;
        return {
          resolved: true,
          resolvedFields: fields,
          reasoning: 'Affirmative / multi-fixture language to scope question.',
        };
      }
      if (polarity === 'negative' || containsAnyPhrase(answer, ['only', 'just one', 'just the'])) {
        fields.affectedFixtureCount = 'single';
        fields.crossFixtureBackflow = false;
        return {
          resolved: true,
          resolvedFields: fields,
          reasoning: 'Single-fixture language to scope question.',
        };
      }
    }
  }

  if (fieldId === 'utilityMainSuspected') {
    const utilityQuestion =
      question.includes('neighbour') ||
      question.includes('neighbor') ||
      question.includes('manhole') ||
      question.includes('footpath') ||
      question.includes('street');

    const utilityInvolved = containsAnyPhrase(answer, [
      'neighbours affected',
      'neighbors affected',
      'street overflow',
      'manhole',
      'footpath',
    ]);
    const utilityNotInvolved = containsAnyPhrase(answer, [
      'dont believe',
      'don t believe',
      'not affected',
      'just us',
      'only our property',
      'neighbours are fine',
      'neighbors are fine',
    ]);

    if (utilityInvolved || (utilityQuestion && polarity === 'affirmative')) {
      fields.utilityMainSuspected = true;
      return {
        resolved: true,
        resolvedFields: fields,
        reasoning: 'Utility/main involvement indicated from natural-language answer.',
      };
    }
    if (utilityNotInvolved || (utilityQuestion && polarity === 'negative')) {
      fields.utilityMainSuspected = false;
      return {
        resolved: true,
        resolvedFields: fields,
        reasoning: 'No utility/main involvement indicated from natural-language answer.',
      };
    }
  }

  return { resolved: false, resolvedFields: {}, reasoning: `Could not infer ${fieldId} from context.` };
}

export function resolveContextualFieldAnswer(params: {
  fieldId: string;
  answerText: string;
  questionText?: string;
}): ContextualFieldAnswerResult {
  const polarity = inferAnswerPolarity(params.answerText);

  if (params.fieldId === 'overflowStatus') {
    const overflowResult = resolveOverflowFromContext(
      params.answerText,
      params.questionText,
      polarity,
    );
    if (overflowResult.resolved) return overflowResult;
  }

  const booleanResult = resolveBooleanFromContext(
    params.fieldId,
    params.answerText,
    params.questionText,
    polarity,
  );
  if (booleanResult.resolved) return booleanResult;

  return {
    resolved: false,
    resolvedFields: {},
    reasoning: 'No contextual inference available for this field and answer.',
  };
}
