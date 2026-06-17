import { pickNextUnresolvedSlotQuestion } from '@/data/intelligence/conversationSlotFiller';
import { burstPipeHypotheses } from '@/data/intelligence/plumbing/burstPipeHypotheses';
import { blockedDrainHypotheses } from '@/data/intelligence/plumbing/blockedDrainHypotheses';
import { ConfidenceBand, EvidenceSignal, IndustryId } from '@/types/intelligence';
import {
  Hypothesis,
  HypothesisEvaluation,
  HypothesisReasoningResult,
  HypothesisSignalRule,
} from '@/types/hypothesis';

interface EvaluateHypothesesParams {
  businessTypeId: IndustryId;
  description: string;
  interpretedFields: Record<string, string | boolean>;
  evidenceSignals: EvidenceSignal[];
  contradictionSignals: Array<{ contradictionId: string; label: string; sourceText: string; reasoning: string }>;
}

function hasKeyword(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

function fieldsMatch(
  fields: Record<string, string | boolean>,
  rule: HypothesisSignalRule,
): boolean {
  const matchesAllTrue =
    !rule.fieldsAllTrue || rule.fieldsAllTrue.every((key) => fields[key] === true);
  const matchesEquals =
    !rule.fieldEquals ||
    Object.entries(rule.fieldEquals).every(([key, value]) => fields[key] === value);
  return matchesAllTrue && matchesEquals;
}

function evidenceMatches(
  evidenceSignals: EvidenceSignal[],
  rule: HypothesisSignalRule,
): boolean {
  if (!rule.evidenceSupportsAny || rule.evidenceSupportsAny.length === 0) return false;
  return evidenceSignals.some((signal) => rule.evidenceSupportsAny?.includes(signal.supports));
}

function ruleMatches(
  normalizedDescription: string,
  interpretedFields: Record<string, string | boolean>,
  evidenceSignals: EvidenceSignal[],
  rule: HypothesisSignalRule,
): boolean {
  const keywordMatch =
    !rule.keywordsAny || rule.keywordsAny.length === 0
      ? true
      : hasKeyword(normalizedDescription, rule.keywordsAny);
  return keywordMatch && fieldsMatch(interpretedFields, rule) || evidenceMatches(evidenceSignals, rule);
}

function mapConfidenceBand(supportScore: number, contradictionScore: number): ConfidenceBand {
  const netScore = supportScore - contradictionScore;
  if (supportScore === 0 && contradictionScore === 0) return 'unknown';
  if (netScore >= 6 && contradictionScore <= 1) return 'high';
  if (netScore >= 3) return 'medium';
  if (netScore > 0) return 'low';
  return 'unknown';
}

function evaluateHypothesis(
  hypothesis: Hypothesis,
  normalizedDescription: string,
  interpretedFields: Record<string, string | boolean>,
  evidenceSignals: EvidenceSignal[],
  contradictionSignals: EvaluateHypothesesParams['contradictionSignals'],
): HypothesisEvaluation {
  const supportingRules = hypothesis.supportingSignalRules.filter((rule) =>
    ruleMatches(normalizedDescription, interpretedFields, evidenceSignals, rule),
  );
  const contradictingRules = hypothesis.contradictingSignalRules.filter((rule) =>
    ruleMatches(normalizedDescription, interpretedFields, evidenceSignals, rule),
  );
  const supportScore = supportingRules.reduce((sum, rule) => sum + rule.weight, 0);
  const contradictionScoreFromRules = contradictingRules.reduce((sum, rule) => sum + rule.weight, 0);
  const contradictionScoreFromSignals = contradictionSignals.some((signal) =>
    normalizedDescription.includes(signal.contradictionId.replaceAll('-', ' ')),
  )
    ? 1
    : 0;
  const contradictionScore = contradictionScoreFromRules + contradictionScoreFromSignals;
  const netScore = supportScore - contradictionScore;
  const confidenceBand = mapConfidenceBand(supportScore, contradictionScore);

  const supportingEvidence: EvidenceSignal[] = supportingRules.map((rule) => ({
    signalId: `${hypothesis.hypothesisId}-${rule.ruleId}-support`,
    label: rule.label,
    sourceText: normalizedDescription,
    matchedKeywordOrPattern: (rule.keywordsAny?.[0] ?? 'field/evidence match'),
    targetField: 'hypothesis',
    supports: hypothesis.hypothesisId,
    weight: rule.weight,
    reasoning: rule.reasoning,
  }));
  const contradictingEvidence: EvidenceSignal[] = contradictingRules.map((rule) => ({
    signalId: `${hypothesis.hypothesisId}-${rule.ruleId}-contradiction`,
    label: rule.label,
    sourceText: normalizedDescription,
    matchedKeywordOrPattern: (rule.keywordsAny?.[0] ?? 'field/evidence match'),
    targetField: 'hypothesis',
    supports: hypothesis.hypothesisId,
    weight: rule.weight,
    reasoning: rule.reasoning,
  }));

  const missingEvidence = hypothesis.evidenceRequirements.filter((item) => {
    const lower = item.toLowerCase();
    if (lower.includes('meter') && !normalizedDescription.includes('meter')) return true;
    if (lower.includes('rain') && !normalizedDescription.includes('rain')) return true;
    if (lower.includes('photo') && !normalizedDescription.includes('photo')) return true;
    if (lower.includes('isolation') && interpretedFields.waterIsolated === undefined) return true;
    return false;
  });

  const recommendedDifferentiatingQuestion =
    hypothesis.differentiatingQuestions[0] ??
    'Can you clarify the main symptom so we can narrow the likely cause?';

  return {
    hypothesisId: hypothesis.hypothesisId,
    hypothesisName: hypothesis.hypothesisName,
    supportScore,
    contradictionScore,
    netScore,
    confidenceBand,
    supportingEvidence,
    contradictingEvidence,
    missingEvidence,
    reasoningSummary:
      supportScore > 0
        ? `Supported by ${supportingRules.map((rule) => rule.label).join(', ') || 'available clues'}.`
        : 'Limited direct support from current description.',
    safetyImplications: hypothesis.safetyImplications,
    quoteReadinessImplications: hypothesis.quoteReadinessImplications,
    recommendedDifferentiatingQuestion,
  };
}

function chooseDifferentiatingQuestion(
  evaluations: HypothesisEvaluation[],
  interpretedFields: Record<string, string | boolean>,
  normalizedDescription: string,
): { question: string; reason: string } {
  const blockedContext =
    (interpretedFields.issueType as string)?.includes('drain') ||
    (interpretedFields.issueType as string)?.includes('stormwater') ||
    (interpretedFields.issueType as string)?.includes('sewer') ||
    normalizedDescription.includes('blocked drain') ||
    normalizedDescription.includes('toilet blocked') ||
    normalizedDescription.includes('gurgling') ||
    normalizedDescription.includes('septic') ||
    normalizedDescription.includes('outside gully') ||
    normalizedDescription.includes('org');
  const hasKnown = (value: string | boolean | undefined) => {
    if (typeof value === 'boolean') return true;
    return typeof value === 'string' && value.trim().length > 0 && value !== 'unknown';
  };
  if (interpretedFields.waterNearElectricals === true) {
    return {
      question:
        'Is water currently near the switchboard, power points, appliances, or exposed wiring?',
      reason: 'Safety-critical electrical hazard takes priority over all non-safety questions.',
    };
  }
  if (blockedContext && interpretedFields.electricalProximity === true) {
    return {
      question:
        'Is any overflow near electrical panels, outlets, appliances, or powered equipment?',
      reason: 'Blocked-drain overflow near electrics is a safety override condition.',
    };
  }
  if (blockedContext) {
    const slotQuestion = pickNextUnresolvedSlotQuestion({
      interpretedFields,
      confirmedFields: {},
    });
    if (slotQuestion) {
      return {
        question: slotQuestion.question,
        reason: `Open qualification slot (${slotQuestion.slotId}) takes priority over hypothesis differentiation.`,
      };
    }
  }

  const [first, second] = evaluations;
  if (!first) {
    return {
      question:
        'Can you describe whether this is active leaking/flooding, sewer/drainage backup, or rain-related moisture?',
      reason: 'No strong hypothesis yet; broad classification question reduces uncertainty fastest.',
    };
  }

  if (first.hypothesisId === 'visible_indoor_potable_pipe_burst') {
    return {
      question: 'Have you isolated the water supply yet, and is flooding still active?',
      reason: 'Isolation confirmation is the fastest uncertainty and risk reducer for active indoor flooding.',
    };
  }
  if (blockedContext) {
    if (
      first.hypothesisId === 'local_fixture_blockage' &&
      second?.hypothesisId &&
      ['branch_drain_blockage', 'main_sewer_blockage'].includes(second.hypothesisId)
    ) {
      return {
        question: 'Is the problem just one fixture, or are multiple fixtures affected?',
        reason: 'Best differentiator between local and shared-line blockage pathways.',
      };
    }
    if (
      ['branch_drain_blockage', 'main_sewer_blockage'].includes(first.hypothesisId) &&
      !hasKnown(interpretedFields.crossFixtureBackflow)
    ) {
      return {
        question:
          'When one fixture is used or flushed, does water rise, gurgle, or back up somewhere else?',
        reason: 'Cross-fixture response strongly differentiates branch/main involvement.',
      };
    }
    if (
      first.hypothesisId === 'stormwater_inflow_or_wet_weather_surcharge' ||
      second?.hypothesisId === 'stormwater_inflow_or_wet_weather_surcharge'
    ) {
      return {
        question: 'Does this happen only during or just after rain, or also in dry weather?',
        reason: 'Rain timing is the highest information-gain separator for wet-weather hypotheses.',
      };
    }
    if (
      first.hypothesisId === 'utility_side_main_issue' ||
      second?.hypothesisId === 'utility_side_main_issue'
    ) {
      return {
        question:
          'Are neighbours affected, or is there overflow from the street, footpath, or manhole?',
        reason: 'Utility-side hypothesis requires shared/public impact confirmation.',
      };
    }
    if (first.hypothesisId === 'septic_system_failure' || second?.hypothesisId === 'septic_system_failure') {
      return {
        question:
          'If septic, is there ponding, soggy ground, odour, or an alarm near the tank or drainfield?',
        reason: 'Septic failure confidence depends on onsite field/alarm observations.',
      };
    }
    if (
      first.hypothesisId === 'commercial_grease_trap_or_trade_waste_issue' ||
      second?.hypothesisId === 'commercial_grease_trap_or_trade_waste_issue'
    ) {
      return {
        question:
          'Is this a commercial kitchen or food premises, and has any prep or service area been contaminated?',
        reason: 'Commercial contamination status determines escalation and dispatch priority.',
      };
    }
  }

  const pairKey = [first?.hypothesisId, second?.hypothesisId].filter(Boolean).sort().join('|');
  const meterAlreadyProvided = hasKeyword(normalizedDescription, [
    'meter keeps spinning',
    'meter spinning',
    'water meter still running',
  ]);
  const fixturesOffAlreadyProvided = hasKeyword(normalizedDescription, [
    'all fixtures off',
    'fixtures off',
    'all taps off',
    'appliances are off',
  ]);
  if (
    first.hypothesisId === 'underground_potable_service_leak' &&
    meterAlreadyProvided &&
    fixturesOffAlreadyProvided
  ) {
    return {
      question:
        'Is the irrigation controller or irrigation isolation valve turned off as well, and is this the main potable water meter?',
      reason:
        'Meter movement with fixtures off is already known; this clarifies irrigation overlap and meter identity without repeating answered details.',
    };
  }
  const pairQuestions: Record<string, string> = {
    'irrigation_main_or_zone_leak|underground_potable_service_leak':
      'Does the water meter keep moving when all taps/appliances are off and the irrigation controller is off?',
    'sewer_line_failure_or_overflow|underground_potable_service_leak':
      'Is the water clear, or are there sewage smells, dirty water, gurgling toilets, or wastewater backing up?',
    'groundwater_or_rain_related_moisture|stormwater_drainage_failure':
      'Does the wet area appear only after rain, or is it present during dry weather too?',
    'groundwater_or_rain_related_moisture|underground_potable_service_leak':
      'Does the wet area appear only after rain, or does it continue during dry weather with meter movement?',
    'hot_water_unit_or_hot_line_leak|pressure_relief_or_expansion_valve_discharge':
      'Is the leak coming from a valve/discharge pipe on the hot water unit, or from nearby pipework?',
  };
  const pairQuestion = pairQuestions[pairKey];
  if (pairQuestion) {
    if (
      pairKey === 'irrigation_main_or_zone_leak|underground_potable_service_leak' &&
      meterAlreadyProvided &&
      fixturesOffAlreadyProvided
    ) {
      return {
        question:
          'Is the irrigation controller or irrigation isolation valve turned off as well, and is this the main potable water meter?',
        reason:
          'Meter movement with fixtures off is already provided; next question should differentiate irrigation vs main potable service, not repeat known details.',
      };
    }
    if (
      pairKey === 'groundwater_or_rain_related_moisture|underground_potable_service_leak' &&
      meterAlreadyProvided &&
      fixturesOffAlreadyProvided
    ) {
      return {
        question:
          'Does the meter still move during dry weather, or only after rain events?',
        reason:
          'Rain-timing and meter movement are both present; dry-weather behavior best resolves this contradiction.',
      };
    }
    return {
      question: pairQuestion,
      reason: 'Question chosen to separate the two leading competing hypotheses.',
    };
  }

  return {
    question: first.recommendedDifferentiatingQuestion,
    reason: 'Question selected from the current leading hypothesis playbook.',
  };
}

export function evaluateHypothesisReasoning(
  params: EvaluateHypothesesParams,
): HypothesisReasoningResult {
  const { businessTypeId, description, interpretedFields, evidenceSignals, contradictionSignals } = params;
  const normalizedDescription = description.toLowerCase();
  const blockedDrainContext =
    hasKeyword(normalizedDescription, [
      'blocked drain',
      'drain blocked',
      'toilet blocked',
      'gurgling',
      'gurgles',
      'water comes up in the shower',
      'floor waste gurgles',
      'sewer',
      'sewage',
      'overflow gully',
      'stormwater pit',
      'septic',
      'trade waste',
      'grease trap',
    ]) ||
    interpretedFields.issueType === 'blocked_drain' ||
    (interpretedFields.issueType as string)?.includes('drain') ||
    (interpretedFields.issueType as string)?.includes('sewer') ||
    interpretedFields.issueType === 'local_fixture_blockage' ||
    interpretedFields.issueType === 'possible_main_sewer_blockage' ||
    interpretedFields.issueType === 'possible_stormwater_or_wet_weather_surcharge' ||
    interpretedFields.issueType === 'possible_septic_failure';
  const burstPipeContext =
    hasKeyword(normalizedDescription, [
      'burst pipe',
      'pipe burst',
      'meter spinning',
      'wet patch',
      'hot water unit leak',
      'flooding now',
    ]) ||
    interpretedFields.issueType === 'burst_pipe' ||
    interpretedFields.issueType === 'no_hot_water' ||
    interpretedFields.issueType === 'hot_water_unit_leak';
  const catalog =
    businessTypeId === 'plumber'
      ? blockedDrainContext
        ? burstPipeContext
          ? [...blockedDrainHypotheses, ...burstPipeHypotheses]
          : blockedDrainHypotheses
        : burstPipeHypotheses
      : [];
  const evaluations = catalog
    .map((hypothesis) =>
      evaluateHypothesis(
        hypothesis,
        normalizedDescription,
        interpretedFields,
        evidenceSignals,
        contradictionSignals,
      ),
    )
    .sort((a, b) => b.netScore - a.netScore || b.supportScore - a.supportScore);

  const leading = evaluations[0];
  const second = evaluations[1];
  const allWeak = !leading || leading.netScore <= 2;
  const uncertaintyStatus: HypothesisReasoningResult['uncertaintyStatus'] = allWeak
    ? 'unknown'
    : contradictionSignals.length > 0
      ? second && second.netScore > 0
        ? 'competing'
        : 'ambiguous'
    : second && Math.abs((leading?.netScore ?? 0) - second.netScore) <= 1
      ? 'competing'
      : leading.confidenceBand === 'low'
        ? 'ambiguous'
        : 'clear';

  const question = chooseDifferentiatingQuestion(
    evaluations,
    interpretedFields,
    normalizedDescription,
  );

  return {
    evaluatedHypotheses: evaluations,
    leadingHypothesisId:
      allWeak && evaluations.some((item) => item.hypothesisId === 'unknown_insufficient_information')
        ? 'unknown_insufficient_information'
        : leading?.hypothesisId,
    leadingHypothesisName:
      allWeak && evaluations.some((item) => item.hypothesisId === 'unknown_insufficient_information')
        ? 'Unknown - insufficient information'
        : leading?.hypothesisName,
    uncertaintyStatus,
    recommendedDifferentiatingQuestion: question.question,
    differentiatingQuestionReason: question.reason,
  };
}
