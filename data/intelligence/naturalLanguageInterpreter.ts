import {
  getMissingRequiredFieldIds,
  getMissingRequiredFields,
} from '@/data/intelligence/engine';
import { burstPipesKnowledgePack } from '@/data/industryKnowledge/plumbing/BURST_PIPES';
import { blockedDrainsKnowledgePack } from '@/data/industryKnowledge/plumbing/BLOCKED_DRAINS';
import { deriveConfidenceFromEvidence } from '@/data/intelligence/reasoningConfidence';
import { evaluateHypothesisReasoning } from '@/data/intelligence/hypothesisEngine';
import {
  ContradictionSignal,
  EvidenceSignal,
  InferredInterpretationSignal,
  IndustryId,
  NaturalLanguageInterpretationResult,
} from '@/types/intelligence';
import { Urgency } from '@/types';
import { electricianIntelligenceConfig } from './electrician';
import { landscaperIntelligenceConfig } from './landscaper';
import { plumberIntelligenceConfig } from './plumber';

interface InterpretationWorkingState {
  interpretedFields: Record<string, string | boolean>;
  matchedKeywords: string[];
  inferredEnquiryType?: string;
  inferredUrgency?: Urgency;
  inferredSystemType?: string;
  inferredRisks: string[];
  evidenceSignals: EvidenceSignal[];
  contradictionSignals: ContradictionSignal[];
  inferredSignals: InferredInterpretationSignal[];
  ambiguityNotes: string[];
  classificationRationale: string[];
}

function includesAny(text: string, tokens: string[]): boolean {
  return tokens.some((token) => text.includes(token));
}

function normalize(input: string): string {
  return input.toLowerCase().replace(/\s+/g, ' ').trim();
}

function addMatch(state: InterpretationWorkingState, ...keywords: string[]) {
  state.matchedKeywords.push(...keywords);
}

function addEvidenceSignal(
  state: InterpretationWorkingState,
  signal: EvidenceSignal,
) {
  state.evidenceSignals.push(signal);
}

function addContradiction(
  state: InterpretationWorkingState,
  contradiction: ContradictionSignal,
) {
  state.contradictionSignals.push(contradiction);
}

function addInferredSignal(
  state: InterpretationWorkingState,
  signal: InferredInterpretationSignal,
) {
  state.inferredSignals.push(signal);
}

function hasExplicitDrainOrSewerIndicators(text: string): boolean {
  return includesAny(text, [
    'blocked drain',
    'drain backing up',
    'pit overflowing',
    'gully overflowing',
    'toilet backing up',
    'sewer smell',
    'sewage smell',
    'wastewater',
    'stormwater pit',
    'downpipe backing up',
    'overflow gully',
  ]);
}

function hasBlockedDrainIndicators(text: string): boolean {
  return includesAny(text, [
    'toilet blocked',
    'toilet won’t flush',
    "toilet won't flush",
    'toilet overflowing',
    'sink won’t drain',
    "sink won't drain",
    'shower backing up',
    'shower is backing up',
    'water coming up through floor waste',
    'water comes up in the shower',
    'gurgling',
    'gurgles',
    'floor waste gurgles',
    'laundry floor waste gurgles',
    'bad sewer smell',
    'smells like sewer',
    'smells like sewage',
    'outside drain overflowing',
    'outside drain overflows',
    'outside gully overflowing',
    'outside gully overflows',
    'overflowing from outside gully',
    'overflowing from the outside gully',
    'overflowing from outside drain',
    'overflowing from the outside drain',
    'org overflowing',
    'sewage in yard',
    'sewage is backing up',
    'backing up inside',
    'dirty water at grate',
    'multiple drains blocked',
    'floor drain',
    'commercial kitchen',
    'grease trap alarm',
    'septic tank backing up',
    'septic tank is backing up',
    'soggy drainfield',
    'soggy yard near trenches',
    'yard is soggy',
    'tank alarm',
    'blocked drain outside',
    'only happens after rain',
  ]);
}

function detectContradictions(
  text: string,
  state: InterpretationWorkingState,
) {
  const hotWaterServiceOperational = includesAny(text, [
    'hot water still working',
    'hot water is still working',
    'still have hot water',
    'hot water available',
    'hot water still available',
  ]);
  if (
    includesAny(text, ['burst pipe', 'pipe burst']) &&
    includesAny(text, ['no visible water', 'no water seen'])
  ) {
    addContradiction(state, {
      contradictionId: 'burst-no-visible-water',
      label: 'Burst pipe mentioned but no visible water reported',
      sourceText: text,
      reasoning: 'Burst language conflicts with no-visible-water statement.',
      weight: 2,
    });
  }
  if (
    includesAny(text, ['sewer smell', 'sewage smell']) &&
    includesAny(text, ['clear water', 'clean water', 'clear and clean', 'looks clear'])
  ) {
    addContradiction(state, {
      contradictionId: 'sewer-smell-clear-water',
      label: 'Sewer smell with clear-water description',
      sourceText: text,
      reasoning: 'Contamination indicators conflict with clear-water report.',
      weight: 2,
    });
  }
  if (includesAny(text, ['after rain', 'only when raining']) && includesAny(text, ['meter keeps spinning', 'meter spinning'])) {
    addContradiction(state, {
      contradictionId: 'rain-only-vs-meter-spin',
      label: 'Rain-only behavior conflicts with continuous meter movement',
      sourceText: text,
      reasoning: 'Rain dependence can conflict with pressure-service leak signal.',
      weight: 2,
    });
  }
  if (includesAny(text, ['no flooding']) && includesAny(text, ['water everywhere', 'flooding now', 'flooding'])) {
    addContradiction(state, {
      contradictionId: 'no-flooding-vs-flooding',
      label: 'No flooding stated with flooding language',
      sourceText: text,
      reasoning: 'Direct contradiction in flood severity statements.',
      weight: 2,
    });
  }
  if (
    includesAny(text, ['smells like sewer', 'sewer smell', 'bad sewer smell']) &&
    includesAny(text, ['nothing is blocked', 'no drains are slow', 'no blockage'])
  ) {
    addContradiction(state, {
      contradictionId: 'odor-only-vs-active-blockage',
      label: 'Sewer odor reported without drainage impairment',
      sourceText: text,
      reasoning: 'Odor-only report weakens active blockage or overflow classification.',
      weight: 2,
    });
  }
  if (
    includesAny(text, ['single toilet blocked', 'toilet blocked sinks are fine']) &&
    includesAny(text, ['main sewer blockage', 'whole line blocked', 'main blocked'])
  ) {
    addContradiction(state, {
      contradictionId: 'single-fixture-vs-main-blockage',
      label: 'Single fixture symptoms conflict with main blockage claim',
      sourceText: text,
      reasoning: 'Single-fixture behavior generally weakens main-line blockage confidence.',
      weight: 2,
    });
  }
  if (
    includesAny(text, ['hot water unit leak']) &&
    includesAny(text, ['driveway wet patch', 'retaining wall']) &&
    !includesAny(text, ['no hot water', 'hot water not working']) &&
    !hotWaterServiceOperational
  ) {
    addContradiction(state, {
      contradictionId: 'hot-water-unrelated-context',
      label: 'Hot water leak mentioned with potentially unrelated context',
      sourceText: text,
      reasoning: 'Equipment leak clue may be unrelated to described location/system.',
      weight: 1,
    });
  }
}

function applyBurstPipeKnowledge(text: string, state: InterpretationWorkingState) {
  const signalScores = burstPipesKnowledgePack.systemClassificationSignals.map((signal) => {
    const matchedKeywords = signal.keywords.filter((keyword) => text.includes(keyword));
    const matchedClues = signal.contextClues.filter((clue) => text.includes(clue));
    const keywordHits = matchedKeywords.length;
    const clueHits = matchedClues.length;
    matchedKeywords.forEach((keyword) =>
      addEvidenceSignal(state, {
        signalId: `${signal.signalId}-keyword-${keyword.replace(/\s+/g, '-')}`,
        label: `${signal.systemType} keyword match`,
        sourceText: text,
        matchedKeywordOrPattern: keyword,
        targetField: 'inferredSystemType',
        supports: signal.systemType,
        weight: 2,
        reasoning: signal.interpretationNote,
      }),
    );
    matchedClues.forEach((clue) =>
      addEvidenceSignal(state, {
        signalId: `${signal.signalId}-clue-${clue.replace(/\s+/g, '-')}`,
        label: `${signal.systemType} context clue`,
        sourceText: text,
        matchedKeywordOrPattern: clue,
        targetField: 'inferredSystemType',
        supports: signal.systemType,
        weight: 1,
        reasoning: signal.interpretationNote,
      }),
    );
    return {
      signal,
      score: keywordHits * 2 + clueHits,
      keywordHits,
    };
  });

  const sortedSignals = signalScores.sort((a, b) => b.score - a.score);
  const topSignal = sortedSignals[0];
  const secondSignal = sortedSignals[1];
  const hasMixedPressurisedAndSewer =
    includesAny(text, ['burst pipe', 'pipe burst', 'burst', 'flooding', 'meter']) &&
    includesAny(text, ['sewer', 'sewage', 'wastewater', 'overflow gully']);
  const hasAmbiguousTop =
    hasMixedPressurisedAndSewer ||
    ((topSignal?.score ?? 0) > 0 && (topSignal?.score ?? 0) === (secondSignal?.score ?? -1));

  if (!topSignal || topSignal.score === 0) {
    if (
      includesAny(text, [
        'wet patch',
        'meter keeps spinning',
        'meter spinning',
        'driveway',
      ])
    ) {
      state.inferredSystemType = 'potable_cold_water';
      state.interpretedFields.issueType = 'burst_pipe';
      state.interpretedFields.serviceType = 'burst_pipe';
      state.interpretedFields.hasActiveLeak = true;
      state.matchedKeywords.push('wet patch', 'meter keeps spinning');
      if (text.includes('wet patch')) {
        addEvidenceSignal(state, {
          signalId: 'fallback-wet-patch',
          label: 'Wet patch surface clue',
          sourceText: text,
          matchedKeywordOrPattern: 'wet patch',
          targetField: 'inferredSystemType',
          supports: 'potable_cold_water',
          weight: 2,
          reasoning: 'Wet patch can indicate concealed underground service leak.',
        });
      }
      if (includesAny(text, ['meter keeps spinning', 'meter spinning'])) {
        addEvidenceSignal(state, {
          signalId: 'fallback-meter-spinning',
          label: 'Meter movement clue',
          sourceText: text,
          matchedKeywordOrPattern: 'meter keeps spinning',
          targetField: 'inferredSystemType',
          supports: 'potable_cold_water',
          weight: 3,
          reasoning:
            'Meter movement with no intentional use strongly supports pressure-side leak.',
        });
      }
      state.interpretedFields.inferredSystemType = state.inferredSystemType;
      state.classificationRationale.push(
        'Wet patch and meter movement support a likely potable pressure leak.',
      );
      return;
    }
    state.inferredSystemType = 'unknown_ambiguous';
    state.interpretedFields.inferredSystemType = 'unknown_ambiguous';
    state.ambiguityNotes.push(
      'Insufficient classification evidence from known burst-pipe signal patterns.',
    );
    return;
  }

  state.inferredSystemType = hasAmbiguousTop
    ? 'unknown_ambiguous'
    : topSignal.signal.systemType;

  if (!hasAmbiguousTop) {
    state.matchedKeywords.push(...topSignal.signal.keywords.filter((item) => text.includes(item)));
  }
  if (hasAmbiguousTop) {
    state.ambiguityNotes.push(
      'Multiple system signals conflict or tie; classification remains ambiguous.',
    );
  }

  const systemType = state.inferredSystemType;
  if (systemType === 'potable_cold_water') {
    state.interpretedFields.issueType = 'burst_pipe';
    state.interpretedFields.serviceType = 'burst_pipe';
    state.interpretedFields.hasActiveLeak = true;
  } else if (systemType === 'hot_water') {
    state.interpretedFields.issueType = 'no_hot_water';
    state.interpretedFields.serviceType = 'no_hot_water';
    state.interpretedFields.hotWaterCompletelyOut = true;
  } else if (systemType === 'sewer_wastewater') {
    state.interpretedFields.issueType = 'blocked_drain';
    state.interpretedFields.serviceType = 'blocked_drain';
    state.interpretedFields.sewageOverflow = true;
  } else if (systemType === 'stormwater') {
    if (hasExplicitDrainOrSewerIndicators(text)) {
      state.interpretedFields.issueType = 'blocked_drain';
      state.interpretedFields.serviceType = 'blocked_drain';
    } else {
      state.interpretedFields.issueType = 'possible_external_water_issue';
      state.interpretedFields.serviceType = 'possible_external_water_issue';
    }
  } else if (systemType === 'irrigation') {
    state.interpretedFields.serviceType = 'irrigation_assessment';
  } else if (systemType === 'gas_adjacent') {
    state.interpretedFields.issueType = 'gas_concern';
    state.interpretedFields.serviceType = 'gas_concern';
    state.interpretedFields.gasSmellNow = true;
  }

  state.interpretedFields.inferredSystemType = state.inferredSystemType;
  state.classificationRationale.push(
    `Top evidence signals suggest ${state.inferredSystemType.replaceAll('_', ' ')}.`,
  );
}

function applyBurstPipeSafetyFlags(text: string, state: InterpretationWorkingState) {
  const hazards = burstPipesKnowledgePack.safetyCriticalHazards.map((item) =>
    item.toLowerCase(),
  );
  if (
    hazards.some((item) => item.includes('switchboard')) &&
    includesAny(text, ['switchboard', 'electrical', 'power point', 'outlet'])
  ) {
    state.interpretedFields.waterNearElectricals = true;
    state.inferredRisks.push('water_near_electricity');
    addEvidenceSignal(state, {
      signalId: 'safety-water-near-electrical',
      label: 'Water near electrical hazard',
      sourceText: text,
      matchedKeywordOrPattern: 'switchboard/electrical',
      targetField: 'waterNearElectricals',
      supports: 'electrical_safety_risk',
      weight: 3,
      reasoning: 'Water + electrical references indicate immediate safety concern.',
    });
  }
  if (
    hazards.some((item) => item.includes('sewage')) &&
    includesAny(text, ['sewage', 'wastewater', 'foul water', 'dirty water', 'sewer smell'])
  ) {
    state.interpretedFields.sewageOverflow = true;
    state.interpretedFields.contaminationRisk = true;
    state.inferredRisks.push('sewage_exposure');
    addEvidenceSignal(state, {
      signalId: 'safety-sewage-exposure',
      label: 'Sewage contamination hazard',
      sourceText: text,
      matchedKeywordOrPattern: 'sewage/wastewater',
      targetField: 'sewageOverflow',
      supports: 'wastewater_involvement',
      weight: 3,
      reasoning: 'Sewage keywords strongly support contamination risk.',
    });
  }
  if (
    hazards.some((item) => item.includes('gas smell')) &&
    includesAny(text, ['smell gas', 'gas meter', 'gas service', 'lpg'])
  ) {
    state.interpretedFields.gasSmellNow = true;
    state.interpretedFields.gasLocation = 'near reported plumbing incident';
    state.inferredRisks.push('gas_proximity');
    addEvidenceSignal(state, {
      signalId: 'safety-gas-proximity',
      label: 'Gas proximity hazard',
      sourceText: text,
      matchedKeywordOrPattern: 'smell gas/gas service',
      targetField: 'gasSmellNow',
      supports: 'gas_safety_risk',
      weight: 3,
      reasoning: 'Gas references are safety critical and require immediate triage.',
    });
  }
  if (
    hazards.some((item) => item.includes('flooding')) &&
    includesAny(text, ['flooding now', 'flooding', 'gushing', 'uncontrolled'])
  ) {
    state.interpretedFields.floodingNow = true;
    state.interpretedFields.hasActiveLeak = true;
    state.inferredRisks.push('uncontrolled_flooding');
    addEvidenceSignal(state, {
      signalId: 'safety-uncontrolled-flooding',
      label: 'Uncontrolled flooding signal',
      sourceText: text,
      matchedKeywordOrPattern: 'flooding/gushing',
      targetField: 'floodingNow',
      supports: 'active_uncontrolled_leak',
      weight: 3,
      reasoning: 'Flooding language strongly supports active leak severity.',
    });
  }
  if (
    hazards.some((item) => item.includes('trench') || item.includes('ground collapse')) &&
    includesAny(text, ['underground', 'excavation', 'dug', '3 feet deep', '900 mm'])
  ) {
    state.interpretedFields.excavationRisk = true;
    state.inferredRisks.push('underground_excavation_risk');
    addEvidenceSignal(state, {
      signalId: 'safety-excavation-risk',
      label: 'Excavation/underground risk signal',
      sourceText: text,
      matchedKeywordOrPattern: 'underground/excavation/depth',
      targetField: 'excavationRisk',
      supports: 'underground_service_risk',
      weight: 2,
      reasoning: 'Depth and excavation clues indicate higher complexity and risk.',
    });
  }
  if (
    (hazards.some((item) => item.includes('structural')) ||
      includesAny(text, ['subfloor', 'foundation'])) &&
    includesAny(text, ['subfloor', 'ceiling', 'foundation', 'structural'])
  ) {
    state.interpretedFields.structuralRisk = true;
    state.inferredRisks.push('structural_subfloor_risk');
    addEvidenceSignal(state, {
      signalId: 'safety-structural-risk',
      label: 'Structural/subfloor risk signal',
      sourceText: text,
      matchedKeywordOrPattern: 'subfloor/foundation/structural',
      targetField: 'structuralRisk',
      supports: 'structural_damage_risk',
      weight: 2,
      reasoning: 'Subfloor/foundation clues indicate potential structural impact.',
    });
  }
}

function applyBlockedDrainKnowledge(text: string, state: InterpretationWorkingState) {
  const blockedSignals = blockedDrainsKnowledgePack.systemClassificationSignals.map((signal) => {
    const keywordHits = signal.keywords.filter((keyword) => text.includes(keyword));
    const clueHits = signal.contextClues.filter((clue) => text.includes(clue));
    keywordHits.forEach((keyword) =>
      addEvidenceSignal(state, {
        signalId: `${signal.signalId}-blocked-keyword-${keyword.replace(/\s+/g, '-')}`,
        label: `${signal.systemType} blocked-drain keyword`,
        sourceText: text,
        matchedKeywordOrPattern: keyword,
        targetField: 'inferredSystemType',
        supports: signal.systemType,
        weight: 2,
        reasoning: signal.interpretationNote,
      }),
    );
    clueHits.forEach((clue) =>
      addEvidenceSignal(state, {
        signalId: `${signal.signalId}-blocked-clue-${clue.replace(/\s+/g, '-')}`,
        label: `${signal.systemType} blocked-drain clue`,
        sourceText: text,
        matchedKeywordOrPattern: clue,
        targetField: 'inferredSystemType',
        supports: signal.systemType,
        weight: 1,
        reasoning: signal.interpretationNote,
      }),
    );
    return { signal, score: keywordHits.length * 2 + clueHits.length };
  });

  const sorted = blockedSignals.sort((a, b) => b.score - a.score);
  const top = sorted[0];
  const second = sorted[1];
  const ambiguousSystem =
    !top || top.score === 0 || (second && top.score > 0 && top.score === second.score);
  const isSingleFixture = includesAny(text, [
    'toilet blocked',
    'single fixture',
    'one fixture blocked',
    'sinks are fine',
    'other fixtures normal',
  ]);
  const isMultipleFixtures = includesAny(text, [
    'multiple drains blocked',
    'multiple fixtures',
    'whole house slow',
    'toilet and shower',
    'shower is backing up too',
    'shower backs up too',
    'backs up too',
    'toilet blocked and shower backing up',
    'shower is also gurgling',
    'also gurgling',
    'yes in other toilets',
    'other toilets',
  ]);
  const weakMultipleFixtures = includesAny(text, [
    'slow draining toilets as well',
    'toilets are slow draining too',
    'toilets are slow draining',
    'toilets slow draining',
  ]);
  const crossFixtureBackflow = includesAny(text, [
    'water comes up in the shower',
    'water coming up through floor waste',
    'flush the toilet water comes up',
    'floor waste gurgles',
    'shower is also gurgling',
    'also gurgling',
    'yes in other toilets',
    'other toilets',
    'gurgling',
  ]);
  const hasGurglingWithFixture =
    includesAny(text, ['gurgling', 'gurgles']) &&
    includesAny(text, ['toilet', 'shower', 'sink', 'floor waste']);
  const outsideOverflow = includesAny(text, [
    'outside gully overflowing',
    'outside gully overflows',
    'outside gully now',
    'overflowing from outside gully',
    'overflowing from the outside gully',
    'outside drain overflowing',
    'outside drain overflows',
    'overflowing from outside drain',
    'overflowing from the outside drain',
    'org overflowing',
    'dirty water at grate',
    'sewage in yard',
  ]);
  const weakOutsideOverflow = includesAny(text, [
    'there is some pooling',
    'there is pooling',
    'pooling outside',
    'visible pooling',
    'outside flow',
    'outside flow and smell',
  ]);
  const rainLinked = includesAny(text, [
    'only happens after rain',
    'only after rain',
    'only after heavy rain',
    'during heavy rain',
    'just after rain',
  ]);
  const sewageOdor = includesAny(text, [
    'sewer smell',
    'sewage smell',
    'bad sewer smell',
    'smells like sewer',
    'smells like sewage',
  ]);
  const weakSewageOdor = includesAny(text, [
    'smells a bit like sewage',
    'maybe sewage smell',
    'might be sewage smell',
  ]);
  const sanitationUnavailable = includesAny(text, [
    'no working toilet',
    'no toilet available',
    'cannot use any toilet',
    'cant use any toilet',
    'all toilets are backing up',
    'all toilets backing up',
    'all toilets wont flush',
    'all toilets won t flush',
    'every toilet is blocked',
    'every toilet blocked',
    'none of the toilets work',
    'whole house blocked',
  ]);
  const septicSignals = includesAny(text, [
    'septic tank backing up',
    'septic tank is backing up',
    'soggy drainfield',
    'soggy yard near trenches',
    'yard is soggy',
    'tank alarm',
  ]);
  const commercialSignals = includesAny(text, [
    'commercial kitchen',
    'food premises',
    'grease trap alarm',
    'trade waste',
  ]);
  const utilitySignals = includesAny(text, [
    'neighbours affected',
    'street overflow',
    'manhole overflow',
    'council reported',
  ]);

  state.interpretedFields.affectedFixtureCount =
    isMultipleFixtures || hasGurglingWithFixture
      ? 'multiple'
      : isSingleFixture && !hasGurglingWithFixture
        ? 'single'
        : 'unknown';
  if (!isMultipleFixtures && weakMultipleFixtures) {
    addInferredSignal(state, {
      fieldId: 'affectedFixtureCount',
      value: 'multiple',
      confidence: 0.62,
      reason: 'Slow-draining toilets plus other symptoms suggest multi-fixture involvement but remain ambiguous.',
    });
  }
  state.interpretedFields.crossFixtureBackflow = crossFixtureBackflow;
  state.interpretedFields.rainLinked = rainLinked;
  state.interpretedFields.sewageOdor = sewageOdor;
  if (!sewageOdor && weakSewageOdor) {
    addInferredSignal(state, {
      fieldId: 'sewageOdor',
      value: true,
      confidence: 0.64,
      reason: 'Customer language suggests sewage odour with uncertainty qualifiers.',
    });
  }
  if (sanitationUnavailable) {
    state.interpretedFields.sanitationAvailable = false;
  }
  state.interpretedFields.septicPonding = includesAny(text, ['soggy drainfield', 'soggy yard', 'ponding']);
  state.interpretedFields.septicTankAlarm = includesAny(text, ['tank alarm', 'septic alarm']);
  state.interpretedFields.greaseTrapStatus = includesAny(text, ['grease trap alarm'])
    ? 'alarm'
    : includesAny(text, ['grease trap overdue'])
      ? 'overdue'
      : commercialSignals
        ? 'unknown'
        : 'not_present';
  state.interpretedFields.utilityMainSuspected = utilitySignals;
  state.interpretedFields.sewerServiceType = septicSignals
    ? 'septic'
    : includesAny(text, ['mains sewer'])
      ? 'mains_sewer'
      : 'unknown';
  state.interpretedFields.accessPointAvailable = includesAny(text, [
    'access point',
    'cleanout',
    'inspection opening',
    'org',
    'boundary trap',
  ]);
  state.interpretedFields.priorCctvAvailable = includesAny(text, ['cctv', 'camera inspection']);
  state.interpretedFields.rootsHistory = includesAny(text, ['root history', 'roots before']);
  state.interpretedFields.collapseHistory = includesAny(text, ['collapsed pipe', 'displaced pipe']);
  state.interpretedFields.vulnerableSiteType = includesAny(text, [
    'food business',
    'commercial kitchen',
    'food premises',
    'healthcare',
    'aged-care',
    'child-care',
    'childcare',
  ])
    ? 'high_risk_occupancy'
    : 'standard';
  state.interpretedFields.commercialSiteType = commercialSignals ? 'food_premises' : 'residential_or_other';
  state.interpretedFields.outsideOverflowType = outsideOverflow
    ? includesAny(text, ['org', 'overflow relief gully'])
      ? 'ORG'
      : 'gully_or_outside_drain'
    : 'none_or_unknown';
  if (!outsideOverflow && weakOutsideOverflow) {
    addInferredSignal(state, {
      fieldId: 'outsideOverflowActive',
      value: true,
      confidence: 0.6,
      reason: 'Pooling/flow wording suggests outside overflow, but explicit overflow confirmation is missing.',
    });
    addInferredSignal(state, {
      fieldId: 'overflowStatus',
      value: 'outside',
      confidence: 0.57,
      reason: 'Outside pooling likely maps to outside overflow status.',
    });
  }
  const noActiveOverflowLanguage = includesAny(text, [
    'not overflowing',
    'not overflowing yet',
    'no overflow',
    'no overflow externally',
    'just wont flush',
    "just won't flush",
    'toilets just wont flush',
    'wont flush',
    "won't flush",
  ]);
  const activeOverflowLanguage = includesAny(text, [
    'overflowing',
    'sewage inside',
    'sewage is backing up',
    'backing up inside',
    'water on the floor',
    'water coming up',
    'water comes up',
    'wastewater inside',
  ]);
  if (noActiveOverflowLanguage) {
    state.interpretedFields.overflowStatus = 'none_or_unknown';
  } else if (activeOverflowLanguage || outsideOverflow) {
    state.interpretedFields.overflowStatus = outsideOverflow ? 'outside' : 'inside';
  } else if (sanitationUnavailable) {
    state.interpretedFields.overflowStatus = 'inside';
  }
  state.interpretedFields.electricalProximity = includesAny(text, [
    'switchboard',
    'electrical',
    'power point',
    'outlet',
  ]);

  const affectedFixtures: string[] = [];
  if (includesAny(text, ['toilet'])) affectedFixtures.push('toilet');
  if (includesAny(text, ['sink'])) affectedFixtures.push('sink');
  if (includesAny(text, ['shower'])) affectedFixtures.push('shower');
  if (includesAny(text, ['floor waste'])) affectedFixtures.push('floor_waste');
  if (outsideOverflow) affectedFixtures.push('outside_gully');
  state.interpretedFields.affectedFixtures = affectedFixtures.join(',');

  if (state.interpretedFields.electricalProximity === true && state.interpretedFields.overflowStatus !== 'none_or_unknown') {
    state.inferredRisks.push('water_near_electricity');
    addEvidenceSignal(state, {
      signalId: 'blocked-drain-electrical-risk',
      label: 'Wastewater near electrical assets',
      sourceText: text,
      matchedKeywordOrPattern: 'switchboard/electrical with overflow',
      targetField: 'electricalProximity',
      supports: 'electrical_safety_risk',
      weight: 3,
      reasoning: 'Overflow near electrical assets is safety critical.',
    });
  }

  if (ambiguousSystem) {
    state.inferredSystemType = 'unknown_ambiguous';
  } else {
    state.inferredSystemType = top.signal.systemType;
  }
  state.interpretedFields.inferredSystemType = state.inferredSystemType ?? 'unknown_ambiguous';

  if (septicSignals) {
    state.interpretedFields.issueType = 'possible_septic_failure';
    state.interpretedFields.serviceType = 'possible_septic_failure';
    state.inferredEnquiryType = 'blocked_drain';
  } else if (commercialSignals) {
    state.interpretedFields.issueType = 'possible_commercial_grease_trap_issue';
    state.interpretedFields.serviceType = 'possible_commercial_grease_trap_issue';
    state.inferredEnquiryType = 'blocked_drain';
  } else if (utilitySignals) {
    state.interpretedFields.issueType = 'possible_utility_side_sewer_issue';
    state.interpretedFields.serviceType = 'possible_utility_side_sewer_issue';
    state.inferredEnquiryType = 'blocked_drain';
  } else if (rainLinked && outsideOverflow) {
    state.interpretedFields.issueType = 'possible_stormwater_or_wet_weather_surcharge';
    state.interpretedFields.serviceType = 'possible_stormwater_or_wet_weather_surcharge';
    state.inferredEnquiryType = 'blocked_drain';
  } else if (outsideOverflow && sewageOdor) {
    state.interpretedFields.issueType = 'possible_sewer_overflow';
    state.interpretedFields.serviceType = 'possible_main_sewer_blockage';
    state.inferredEnquiryType = 'blocked_drain';
  } else if (isMultipleFixtures || crossFixtureBackflow) {
    state.interpretedFields.issueType = 'possible_main_sewer_blockage';
    state.interpretedFields.serviceType = 'possible_main_sewer_blockage';
    state.inferredEnquiryType = 'blocked_drain';
  } else if (isSingleFixture) {
    state.interpretedFields.issueType = 'local_fixture_blockage';
    state.interpretedFields.serviceType = 'blocked_drain';
    state.inferredEnquiryType = 'blocked_drain';
  } else {
    state.interpretedFields.issueType = 'ambiguous_drainage_issue';
    state.interpretedFields.serviceType = 'ambiguous_drainage_issue';
    state.inferredEnquiryType = 'unknown_ambiguous';
    state.ambiguityNotes.push('Drainage wording is present but system pathway remains broad.');
  }

  addEvidenceSignal(state, {
    signalId: 'blocked-drain-primary',
    label: 'Blocked drain symptom cluster',
    sourceText: text,
    matchedKeywordOrPattern: 'blocked-drain language',
    targetField: 'issueType',
    supports: state.interpretedFields.issueType as string,
    weight: isMultipleFixtures || crossFixtureBackflow ? 3 : 2,
    reasoning: 'Blocked-drain language matched deterministic symptom cluster patterns.',
  });

  if (crossFixtureBackflow) {
    addEvidenceSignal(state, {
      signalId: 'blocked-drain-cross-fixture',
      label: 'Cross-fixture backflow signal',
      sourceText: text,
      matchedKeywordOrPattern: 'toilet flush causes shower/floor-waste response',
      targetField: 'crossFixtureBackflow',
      supports: 'possible_main_sewer_blockage',
      weight: 3,
      reasoning: 'Cross-fixture backflow is a strong shared-line blockage indicator.',
    });
  }
  if (isSingleFixture) {
    addEvidenceSignal(state, {
      signalId: 'blocked-drain-single-fixture',
      label: 'Single fixture with normal others',
      sourceText: text,
      matchedKeywordOrPattern: 'single fixture / other fixtures normal',
      targetField: 'affectedFixtureCount',
      supports: 'local_fixture_blockage',
      weight: 2,
      reasoning: 'Single fixture pattern with normal others supports local fixture pathway.',
    });
  }
  if (outsideOverflow && sewageOdor) {
    addEvidenceSignal(state, {
      signalId: 'blocked-drain-outside-foul-overflow',
      label: 'Outside foul overflow signal',
      sourceText: text,
      matchedKeywordOrPattern: 'outside overflow + sewage odor',
      targetField: 'outsideOverflowType',
      supports: 'possible_sewer_overflow',
      weight: 3,
      reasoning: 'Outside overflow with sewage odor strongly supports sanitary overflow risk.',
    });
  }
  if (rainLinked) {
    addEvidenceSignal(state, {
      signalId: 'blocked-drain-rain-linked',
      label: 'Rain-linked overflow pattern',
      sourceText: text,
      matchedKeywordOrPattern: 'only after rain',
      targetField: 'rainLinked',
      supports: 'possible_stormwater_or_wet_weather_surcharge',
      weight: 3,
      reasoning: 'Rain-only behavior supports wet-weather surcharge or stormwater influence.',
    });
  }
  if (commercialSignals) {
    addEvidenceSignal(state, {
      signalId: 'blocked-drain-commercial-grease',
      label: 'Commercial grease/trade-waste signal',
      sourceText: text,
      matchedKeywordOrPattern: 'commercial kitchen/grease trap',
      targetField: 'commercialSiteType',
      supports: 'possible_commercial_grease_trap_issue',
      weight: 3,
      reasoning: 'Commercial kitchen and grease-trap context support trade-waste pathway.',
    });
  }
  if (septicSignals) {
    addEvidenceSignal(state, {
      signalId: 'blocked-drain-septic',
      label: 'Septic failure signal',
      sourceText: text,
      matchedKeywordOrPattern: 'septic backing up + soggy/tank alarm',
      targetField: 'sewerServiceType',
      supports: 'possible_septic_failure',
      weight: 3,
      reasoning: 'Septic and drainfield alarm/ponding signs support onsite wastewater failure.',
    });
  }
  if (utilitySignals) {
    addEvidenceSignal(state, {
      signalId: 'blocked-drain-utility-side',
      label: 'Utility-side possibility signal',
      sourceText: text,
      matchedKeywordOrPattern: 'neighbors/street/manhole affected',
      targetField: 'utilityMainSuspected',
      supports: 'possible_utility_side_sewer_issue',
      weight: 3,
      reasoning: 'Shared/public impact cues support utility-side sewer involvement.',
    });
  }
}

function inferBlockedDrainUrgency(text: string, state: InterpretationWorkingState) {
  const overflowNow = state.interpretedFields.overflowStatus === 'inside' || state.interpretedFields.overflowStatus === 'both';
  const sewageSignals = state.interpretedFields.sewageOdor === true || includesAny(text, ['wastewater', 'sewage']);
  const highRiskOccupancy = state.interpretedFields.vulnerableSiteType === 'high_risk_occupancy';
  const sanitationUnavailable = state.interpretedFields.sanitationAvailable === false;
  const electricalRisk = state.interpretedFields.electricalProximity === true;

  if (electricalRisk && overflowNow) {
    state.inferredUrgency = 'emergency';
    return;
  }
  if ((overflowNow && sewageSignals) || (highRiskOccupancy && overflowNow) || sanitationUnavailable) {
    state.inferredUrgency = 'high';
    return;
  }
  if (
    state.interpretedFields.issueType === 'possible_septic_failure' ||
    state.interpretedFields.septicPonding === true ||
    state.interpretedFields.septicTankAlarm === true
  ) {
    state.inferredUrgency = 'high';
    return;
  }
  if (
    state.interpretedFields.commercialSiteType === 'food_premises' &&
    (state.interpretedFields.greaseTrapStatus === 'alarm' ||
      includesAny(text, ['floor drain is backing up', 'grease trap alarm']))
  ) {
    state.inferredUrgency = 'high';
    return;
  }
  if (
    state.interpretedFields.crossFixtureBackflow === true ||
    state.interpretedFields.affectedFixtureCount === 'multiple' ||
    state.interpretedFields.rainLinked === true
  ) {
    state.inferredUrgency = 'high';
    return;
  }
  if (state.interpretedFields.issueType === 'local_fixture_blockage') {
    state.inferredUrgency = 'medium';
    return;
  }
  if (state.interpretedFields.issueType === 'odor_only_drainage_issue') {
    state.inferredUrgency = 'low';
    return;
  }
  state.inferredUrgency = state.inferredUrgency ?? 'medium';
}

function inferBurstPipeUrgency(text: string, state: InterpretationWorkingState) {
  const emergencyKeywords = ['flooding', 'switchboard', 'sewage', 'smell gas', 'gas'];
  const highKeywords = [
    'burst',
    'meter spinning',
    'meter keeps spinning',
    'driveway wet patch',
    'wet patch',
    'underground',
  ];

  const matchedEmergency = emergencyKeywords.some((keyword) => text.includes(keyword));
  const matchedHigh = highKeywords.some((keyword) => text.includes(keyword));

  if (matchedEmergency) {
    state.inferredUrgency = 'emergency';
  } else if (matchedHigh) {
    state.inferredUrgency = 'high';
  } else if (state.inferredSystemType && state.inferredSystemType !== 'unknown_ambiguous') {
    state.inferredUrgency = 'medium';
  }

  burstPipesKnowledgePack.urgencyRules.forEach((rule) => {
    if (
      text.includes('flood') &&
      rule.ruleId === 'emergency-uncontrolled-flooding'
    ) {
      state.inferredUrgency = 'emergency';
    }
    if (
      (text.includes('sewage') || text.includes('gas')) &&
      rule.ruleId === 'emergency-sewer-or-gas'
    ) {
      state.inferredUrgency = 'emergency';
    }
  });
}

function interpretPlumber(text: string, state: InterpretationWorkingState) {
  const blockedDrainContext = hasBlockedDrainIndicators(text);
  const burstPipeContext = includesAny(text, [
    'burst pipe',
    'pipe burst',
    'wet patch',
    'meter keeps spinning',
    'meter spinning',
    'hot water',
    'water heater',
  ]);
  if (blockedDrainContext) {
    applyBlockedDrainKnowledge(text, state);
    inferBlockedDrainUrgency(text, state);
  }
  if (!blockedDrainContext || burstPipeContext) {
    applyBurstPipeKnowledge(text, state);
  }
  applyBurstPipeSafetyFlags(text, state);
  detectContradictions(text, state);
  if (!blockedDrainContext || burstPipeContext) {
    inferBurstPipeUrgency(text, state);
  }

  if (includesAny(text, ['hot water', 'no hot water', 'water heater', 'heater'])) {
    const hotWaterCompletelyOut = includesAny(text, [
      'no hot water',
      'stopped working',
      'cold only',
    ]);
    const hotWaterServiceOperational = includesAny(text, [
      'hot water still working',
      'hot water is still working',
      'still have hot water',
      'hot water available',
      'hot water still available',
    ]);

    state.interpretedFields.hotWaterCompletelyOut = hotWaterCompletelyOut;
    state.interpretedFields.hotWaterServiceOperational = hotWaterServiceOperational;
    state.interpretedFields.issueType = hotWaterCompletelyOut
      ? 'no_hot_water'
      : 'hot_water_unit_leak';
    state.interpretedFields.serviceType = hotWaterCompletelyOut
      ? 'no_hot_water'
      : 'hot_water_unit_leak';
    state.inferredEnquiryType = hotWaterCompletelyOut ? 'no_hot_water' : 'hot_water_unit_leak';
    if (!state.inferredSystemType || state.inferredSystemType === 'unknown_ambiguous') {
      state.inferredSystemType = 'hot_water';
      state.interpretedFields.inferredSystemType = 'hot_water';
    }
    addMatch(state, 'hot water', 'heater');
    addEvidenceSignal(state, {
      signalId: 'issue-hot-water',
      label: 'Hot water issue signal',
      sourceText: text,
      matchedKeywordOrPattern: 'hot water/no hot water',
      targetField: 'issueType',
      supports: hotWaterCompletelyOut ? 'no_hot_water' : 'hot_water_unit_leak',
      weight: 2,
      reasoning: hotWaterCompletelyOut
        ? 'Hot-water keywords indicate likely hot-water service outage.'
        : 'Hot-water unit leak language indicates equipment-side leak while service may still operate.',
    });
    if (hotWaterServiceOperational && !hotWaterCompletelyOut) {
      state.ambiguityNotes.push(
        'Hot water service still operational; leak appears equipment-side and requires scope confirmation.',
      );
      state.classificationRationale.push(
        'Treated as equipment-side hot-water leak with service operational, not a contradiction.',
      );
    }
  }

  if (includesAny(text, ['burst pipe', 'pipe burst', 'flood', 'active leak'])) {
    state.interpretedFields.issueType = 'burst_pipe';
    state.interpretedFields.serviceType = 'burst_pipe';
    state.interpretedFields.hasActiveLeak = true;
    state.interpretedFields.floodingNow = includesAny(text, ['flood', 'flooding']);
    state.inferredEnquiryType = 'burst_pipe';
    state.inferredUrgency = 'emergency';
    addMatch(state, 'burst pipe', 'flood', 'active leak');
    addEvidenceSignal(state, {
      signalId: 'issue-burst-pipe',
      label: 'Burst pipe issue signal',
      sourceText: text,
      matchedKeywordOrPattern: 'burst pipe/flood',
      targetField: 'issueType',
      supports: 'burst_pipe',
      weight: 3,
      reasoning: 'Direct burst/flood language strongly supports burst-pipe classification.',
    });
    if (!state.inferredSystemType || state.inferredSystemType === 'unknown_ambiguous') {
      state.inferredSystemType = 'potable_cold_water';
      state.interpretedFields.inferredSystemType = 'potable_cold_water';
      state.ambiguityNotes = state.ambiguityNotes.filter(
        (note) =>
          note !==
          'Insufficient classification evidence from known burst-pipe signal patterns.',
      );
      state.classificationRationale.push(
        'Direct burst/flood wording supports likely potable pressure leak until contradicted.',
      );
    }
  }

  if (
    includesAny(text, ['blocked drain', 'drain blocked', 'sink blocked', 'toilet blocked']) ||
    hasExplicitDrainOrSewerIndicators(text)
  ) {
    if (!state.interpretedFields.issueType) {
      state.interpretedFields.issueType = 'blocked_drain';
    }
    if (!state.interpretedFields.serviceType) {
      state.interpretedFields.serviceType = 'blocked_drain';
    }
    state.interpretedFields.sewageOverflow = includesAny(text, ['sewage', 'overflow']);
    state.inferredEnquiryType = state.inferredEnquiryType ?? 'blocked_drain';
    addMatch(state, 'blocked drain');
    addEvidenceSignal(state, {
      signalId: 'issue-blocked-drain',
      label: 'Blocked drain issue signal',
      sourceText: text,
      matchedKeywordOrPattern: 'blocked drain/sink/toilet blocked',
      targetField: 'issueType',
      supports: 'blocked_drain',
      weight: 2,
      reasoning: 'Drain blockage language supports wastewater/drainage issue.',
    });
  }

  if (includesAny(text, ['rheem', 'dux', 'thermann'])) {
    if (text.includes('rheem')) state.interpretedFields.hotWaterBrand = 'Rheem';
    if (text.includes('dux')) state.interpretedFields.hotWaterBrand = 'Dux';
    if (text.includes('thermann')) state.interpretedFields.hotWaterBrand = 'Thermann';
    addMatch(state, 'brand');
  }

  if (includesAny(text, ['gas unit', 'gas hot water', 'gas system'])) {
    state.interpretedFields.hotWaterSystemType = 'gas';
    addMatch(state, 'gas system');
  }

  if (includesAny(text, ['outside', 'outdoor', 'outside unit'])) {
    state.interpretedFields.unitLocation = 'outside';
    addMatch(state, 'outside');
  }

  if (includesAny(text, ['no leaking', 'not leaking', 'no leak'])) {
    state.interpretedFields.hasActiveLeak = false;
    addMatch(state, 'no leak');
  }

  state.inferredEnquiryType =
    (state.interpretedFields.issueType as string) ??
    state.inferredEnquiryType ??
    'unknown_ambiguous';
  if (state.inferredEnquiryType === 'unknown_ambiguous') {
    state.ambiguityNotes.push(
      'Issue type remains ambiguous. More classification detail is required.',
    );
  }
  const contradictionIds = new Set(
    state.contradictionSignals.map((signal) => signal.contradictionId),
  );
  if (
    contradictionIds.has('rain-only-vs-meter-spin') ||
    contradictionIds.has('sewer-smell-clear-water')
  ) {
    state.inferredEnquiryType = 'unknown_ambiguous';
    state.inferredSystemType = 'unknown_ambiguous';
    state.interpretedFields.issueType = 'unknown_ambiguous';
    state.interpretedFields.serviceType = 'possible_underground_leak';
    state.interpretedFields.inferredSystemType = 'unknown_ambiguous';
    state.ambiguityNotes.push(
      'Contradictory system indicators prevent reliable single-system classification.',
    );
    if (contradictionIds.has('rain-only-vs-meter-spin')) {
      state.classificationRationale.push(
        'Meter movement supports a pressurised leak, while rain-only timing supports stormwater/groundwater involvement. Clarification is needed.',
      );
    }
  }
  if (
    includesAny(text, ['retaining wall', 'after rain', 'heavy rain']) &&
    !hasBlockedDrainIndicators(text) &&
    !includesAny(text, ['meter spinning', 'meter keeps spinning', 'burst pipe'])
  ) {
    state.inferredEnquiryType = 'unknown_ambiguous';
    state.interpretedFields.issueType = 'unknown_ambiguous';
    state.interpretedFields.serviceType = 'possible_external_water_issue';
    state.classificationRationale.push(
      'Rain-linked retaining wall moisture can indicate stormwater/groundwater, not a confirmed burst pipe.',
    );
    state.ambiguityNotes.push(
      'Rain-driven symptoms without pressure-leak evidence remain ambiguous.',
    );
  }

  // Apply confidence guidance using the explicit confidence-rule definitions.
  const highRule = burstPipesKnowledgePack.confidenceRules.find(
    (rule) => rule.level === 'high',
  );
  const mediumRule = burstPipesKnowledgePack.confidenceRules.find(
    (rule) => rule.level === 'medium',
  );
  const lowRule = burstPipesKnowledgePack.confidenceRules.find(
    (rule) => rule.level === 'low',
  );
  const topSignalMatched =
    state.inferredSystemType && state.inferredSystemType !== 'unknown_ambiguous';
  if (highRule && topSignalMatched && state.matchedKeywords.length >= 3) {
    state.interpretedFields.interpretationConfidence = 'high';
  } else if (mediumRule && topSignalMatched && state.matchedKeywords.length >= 1) {
    state.interpretedFields.interpretationConfidence = 'medium';
  } else if (lowRule) {
    state.interpretedFields.interpretationConfidence = 'low';
  }

  if (state.contradictionSignals.length > 0) {
    state.classificationRationale.push(
      'Contradictory statements detected; confidence reduced until clarified.',
    );
  }
  if (
    state.inferredEnquiryType === 'unknown_ambiguous' ||
    state.inferredSystemType === 'unknown_ambiguous'
  ) {
    state.classificationRationale.push(
      'Classification kept broad to avoid overcommitting with weak/conflicting evidence.',
    );
  }
}

function interpretElectrician(text: string, state: InterpretationWorkingState) {
  if (includesAny(text, ['power outage', 'no power', 'power out', 'blackout'])) {
    state.interpretedFields.issueType = 'power_outage';
    state.interpretedFields.serviceType = 'power_outage';
    state.interpretedFields.outageScope = includesAny(text, ['whole house', 'entire house'])
      ? 'full'
      : 'partial';
    state.inferredEnquiryType = 'power_outage';
    state.inferredUrgency = 'high';
    addMatch(state, 'power outage');
  }

  if (includesAny(text, ['safety switch', 'rcd', 'keeps tripping', 'trip'])) {
    state.interpretedFields.issueType = 'switchboard';
    state.interpretedFields.serviceType = 'switchboard';
    state.interpretedFields.hasBurningSmell = includesAny(text, ['burning', 'sparks', 'hot smell']);
    state.inferredEnquiryType = 'switchboard';
    addMatch(state, 'safety switch', 'tripping');
  }

  if (includesAny(text, ['sparks', 'burning smell', 'hot outlet'])) {
    state.interpretedFields.hasBurningSmell = true;
    state.inferredUrgency = 'emergency';
    addMatch(state, 'burning smell', 'sparks');
  }
}

function interpretLandscaper(text: string, state: InterpretationWorkingState) {
  if (includesAny(text, ['garden cleanup', 'yard cleanup', 'tidy up', 'maintenance'])) {
    state.interpretedFields.serviceType = 'maintenance';
    state.inferredEnquiryType = 'maintenance';
    addMatch(state, 'garden cleanup', 'maintenance');
  }

  if (includesAny(text, ['retaining wall', 'retaining', 'wall replacement'])) {
    state.interpretedFields.serviceType = 'retaining';
    state.inferredEnquiryType = 'retaining';
    addMatch(state, 'retaining wall');
  }

  if (includesAny(text, ['drainage', 'pooling water', 'washout'])) {
    state.interpretedFields.serviceType = 'drainage';
    state.inferredEnquiryType = 'drainage';
    state.inferredUrgency = 'high';
    addMatch(state, 'drainage');
  }
}

function computeAdditionalContext(
  original: string,
  matchedKeywords: string[],
): string[] {
  const sentences = original
    .split(/[.!?\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

  return sentences.filter((sentence) => {
    const lower = sentence.toLowerCase();
    return !matchedKeywords.some((keyword) => lower.includes(keyword));
  });
}

function buildSummary(
  businessTypeId: IndustryId,
  state: InterpretationWorkingState,
  additionalContext: string[],
): string {
  const parts = [
    `You described a ${businessTypeId} issue`,
    state.inferredEnquiryType ? `that looks like "${state.inferredEnquiryType.replaceAll('_', ' ')}"` : '',
    state.inferredSystemType ? `with likely system type "${state.inferredSystemType.replaceAll('_', ' ')}"` : '',
    state.inferredUrgency ? `with likely ${state.inferredUrgency} urgency` : '',
  ].filter(Boolean);

  if (state.inferredRisks.length > 0) {
    parts.push(`Detected risks: ${state.inferredRisks.join(', ').replaceAll('_', ' ')}.`);
  }

  if (additionalContext.length > 0) {
    parts.push('Some extra details were kept as additional context.');
  }

  return `${parts.join(' ')}.`;
}

export function interpretNaturalLanguageIntake(params: {
  businessTypeId: IndustryId;
  freeTextDescription: string;
}): NaturalLanguageInterpretationResult {
  const { businessTypeId, freeTextDescription } = params;
  const normalized = normalize(freeTextDescription);
  const state: InterpretationWorkingState = {
    interpretedFields: {
      jobDescription: freeTextDescription.trim(),
    },
    matchedKeywords: [],
    inferredRisks: [],
    evidenceSignals: [],
    contradictionSignals: [],
    inferredSignals: [],
    ambiguityNotes: [],
    classificationRationale: [],
  };

  if (businessTypeId === 'plumber') interpretPlumber(normalized, state);
  if (businessTypeId === 'electrician') interpretElectrician(normalized, state);
  if (businessTypeId === 'landscaper') interpretLandscaper(normalized, state);

  if (!state.interpretedFields.customerUrgency && state.inferredUrgency) {
    state.interpretedFields.customerUrgency = state.inferredUrgency;
  }
  if (!state.inferredUrgency) {
    state.inferredUrgency = 'medium';
  }

  const confidenceModel = deriveConfidenceFromEvidence({
    evidenceSignals: state.evidenceSignals,
    contradictionSignals: state.contradictionSignals,
    ambiguityNotes: state.ambiguityNotes,
    safetyCriticalFlags: state.inferredRisks,
  });
  const confidenceBand = confidenceModel.confidenceBand;
  const confidence: NaturalLanguageInterpretationResult['confidence'] =
    confidenceBand === 'high'
      ? 'high'
      : confidenceBand === 'medium'
        ? 'medium'
        : 'low';

  const additionalContext = computeAdditionalContext(freeTextDescription, state.matchedKeywords);
  const configById = {
    plumber: plumberIntelligenceConfig,
    electrician: electricianIntelligenceConfig,
    landscaper: landscaperIntelligenceConfig,
    generic: plumberIntelligenceConfig,
  };
  const config = configById[businessTypeId];
  const missingInformation = getMissingRequiredFields(config, state.interpretedFields);
  const missingFieldIds = getMissingRequiredFieldIds(config, state.interpretedFields);
  const understandingSummary = buildSummary(businessTypeId, state, additionalContext);
  const hypothesisReasoning = evaluateHypothesisReasoning({
    businessTypeId,
    description: freeTextDescription,
    interpretedFields: state.interpretedFields,
    evidenceSignals: state.evidenceSignals,
    contradictionSignals: state.contradictionSignals,
  });
  if (hypothesisReasoning.leadingHypothesisName) {
    state.classificationRationale.push(
      `Leading explanation: ${hypothesisReasoning.leadingHypothesisName}.`,
    );
  }

  return {
    businessTypeId,
    originalCustomerDescription: freeTextDescription,
    inferredEnquiryType: state.inferredEnquiryType,
    inferredUrgency: state.inferredUrgency,
    interpretedFields: state.interpretedFields,
    additionalContext,
    missingInformation,
    missingFieldIds,
    confidence,
    confidenceBand,
    evidenceSignals: state.evidenceSignals,
    contradictionSignals: state.contradictionSignals,
    inferredSignals: state.inferredSignals,
    ambiguityNotes: state.ambiguityNotes,
    classificationRationale: [...state.classificationRationale, ...confidenceModel.rationale],
    hypothesisReasoning,
    understandingSummary,
  };
}

export const NATURAL_LANGUAGE_INTERPRETATION_EXAMPLES = {
  plumberBurstPipe: 'Burst pipe in laundry, water flooding now.',
  plumberSewerConcern:
    "I think a pipe has burst near the sewer line, about 3 feet deep, and I'm worried about sewage leakage and subfloor damage.",
  plumberHotWater:
    'Hot water unit outside is leaking from a valve and there is no hot water.',
  plumberDrivewayLeak: 'Wet patch in the driveway and the meter keeps spinning.',
  plumberSwitchboardRisk: 'Water near the switchboard after a pipe burst.',
  electricianOutage:
    'We have a power outage and the safety switch keeps tripping after reset.',
  landscaperCleanupRetaining:
    'Need garden cleanup and also want advice on replacing a small retaining wall.',
};
