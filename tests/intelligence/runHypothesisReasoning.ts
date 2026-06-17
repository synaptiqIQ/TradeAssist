import { strict as assert } from 'node:assert';

import {
  buildReasoningDecision,
  buildRequestedEvidence,
  generateNextFollowUpQuestion,
  interpretNaturalLanguageIntake,
  plumberIntelligenceConfig,
} from '@/data/intelligence';
import {
  buildQualifiedSummaryFromConfig,
  getMissingRequiredFieldIds,
  getMissingRequiredFields,
} from '@/data/intelligence/engine';

interface HypothesisScenario {
  id: string;
  input: string;
  expectedLeading?: string;
  expectedUrgency?: 'low' | 'medium' | 'high' | 'emergency';
  expectedCompetingIncludes?: string[];
  expectedSafetyFlags?: string[];
  expectedQuestionIncludes: string[];
  shouldAvoidLeading?: string[];
  expectedAnyTopHypothesisIds?: string[];
  expectedQuestionNotIncludes?: string[];
  expectedServiceTypeNot?: string;
  expectedLeadingConfidenceBandIn?: Array<'high' | 'medium' | 'low' | 'unknown'>;
  expectedClassificationRationaleIncludes?: string[];
  expectedDecisionUncertaintyIn?: Array<
    'clear' | 'uncertain' | 'competing' | 'conflicted' | 'safety_override' | 'unknown'
  >;
  expectedDecisionQuestionIncludes?: string[];
  expectedEvidenceIncludes?: string[];
  expectedEvidenceNotRequired?: string[];
  expectedSummaryIncludes?: string[];
}

const scenarios: HypothesisScenario[] = [
  {
    id: 'A-clear-indoor-flooding',
    input: 'Burst pipe in laundry, water flooding now.',
    expectedLeading: 'visible_indoor_potable_pipe_burst',
    expectedUrgency: 'emergency',
    expectedSafetyFlags: ['floodingNow'],
    expectedQuestionIncludes: ['isolat'],
  },
  {
    id: 'B-driveway-meter',
    input: 'Wet patch in the driveway and the meter keeps spinning.',
    expectedLeading: 'underground_potable_service_leak',
    expectedCompetingIncludes: ['irrigation_main_or_zone_leak'],
    expectedQuestionIncludes: ['irrigation', 'meter'],
  },
  {
    id: 'C-retaining-wall-rain',
    input: 'Wet patch near retaining wall after heavy rain.',
    shouldAvoidLeading: ['visible_indoor_potable_pipe_burst'],
    expectedCompetingIncludes: ['stormwater_drainage_failure', 'groundwater_or_rain_related_moisture'],
    expectedQuestionIncludes: ['after rain', 'dry weather'],
  },
  {
    id: 'D-sewer-depth-subfloor',
    input:
      'I have what appears to be a burst pipe near my sewerage system, about 3 feet deep, and I am worried about sewage leakage and subfloor damage.',
    expectedCompetingIncludes: [
      'sewer_line_failure_or_overflow',
      'underground_potable_service_leak',
      'stormwater_drainage_failure',
    ],
    expectedSafetyFlags: ['sewageOverflow', 'excavationRisk', 'structuralRisk'],
    expectedQuestionIncludes: ['clear', 'sewage'],
  },
  {
    id: 'E-hot-water-still-operational',
    input: 'Hot water unit outside is leaking from a valve but hot water is still working.',
    expectedCompetingIncludes: [
      'pressure_relief_or_expansion_valve_discharge',
      'hot_water_unit_or_hot_line_leak',
    ],
    expectedQuestionIncludes: ['valve', 'pipework'],
  },
  {
    id: 'F-switchboard-safety-override',
    input: 'Water from a burst pipe has reached the switchboard.',
    expectedSafetyFlags: ['waterNearElectricals'],
    expectedQuestionIncludes: ['switchboard', 'exposed wiring'],
  },
  {
    id: 'G-vague-outside',
    input: 'Pipe problem outside.',
    expectedLeading: 'unknown_insufficient_information',
    expectedQuestionIncludes: ['leak', 'drainage', 'rain'],
  },
  {
    id: 'H-rain-only-meter-fixtures-off',
    input: 'After rain only, but the meter keeps spinning with all fixtures off.',
    expectedAnyTopHypothesisIds: [
      'underground_potable_service_leak',
      'stormwater_drainage_failure',
    ],
    expectedQuestionIncludes: ['irrigation', 'main potable water meter'],
    expectedQuestionNotIncludes: ['all taps/appliances are off', 'fixtures are off'],
    expectedServiceTypeNot: 'blocked_drain',
    expectedLeadingConfidenceBandIn: ['low', 'medium'],
    expectedClassificationRationaleIncludes: [
      'meter movement supports a pressurised leak',
      'rain-only timing supports stormwater/groundwater',
    ],
    expectedDecisionUncertaintyIn: ['conflicted', 'uncertain'],
    expectedDecisionQuestionIncludes: ['irrigation', 'main potable water meter'],
    expectedEvidenceIncludes: [
      'meter movement video',
      'wet area context photo',
      'irrigation isolation note',
    ],
    expectedEvidenceNotRequired: ['close leak source photo'],
    expectedSummaryIncludes: [
      'Likely explanation:',
      'Competing explanations:',
      'Uncertainty status:',
      'Recommended next question:',
      'Evidence requested:',
      'meter movement video',
    ],
  },
];

function ensureIncludes(actual: string, expectedParts: string[], label: string) {
  const normalized = actual.toLowerCase();
  expectedParts.forEach((part) => {
    assert.ok(
      normalized.includes(part.toLowerCase()),
      `${label} missing expected snippet "${part}"`,
    );
  });
}

function ensureNotIncludes(actual: string, disallowedParts: string[], label: string) {
  const normalized = actual.toLowerCase();
  disallowedParts.forEach((part) => {
    assert.ok(
      !normalized.includes(part.toLowerCase()),
      `${label} should not include "${part}"`,
    );
  });
}

function runScenario(item: HypothesisScenario) {
  const interpretation = interpretNaturalLanguageIntake({
    businessTypeId: 'plumber',
    freeTextDescription: item.input,
  });
  const hypothesis = interpretation.hypothesisReasoning;
  assert.ok(hypothesis, `[${item.id}] hypothesis reasoning should be present`);
  const missingFieldIds = getMissingRequiredFieldIds(
    plumberIntelligenceConfig,
    interpretation.interpretedFields,
  );
  const followUp = generateNextFollowUpQuestion({
    businessTypeId: 'plumber',
    inferredEnquiryType: interpretation.inferredEnquiryType,
    interpretedFields: interpretation.interpretedFields,
    missingInformation: getMissingRequiredFields(
      plumberIntelligenceConfig,
      interpretation.interpretedFields,
    ),
    missingFieldIds,
    urgencyLevel: interpretation.inferredUrgency ?? 'medium',
    config: plumberIntelligenceConfig,
    confidenceBand: interpretation.confidenceBand,
    ambiguityNotes: interpretation.ambiguityNotes,
    contradictionSignals: interpretation.contradictionSignals,
  });
  const evidencePlan = buildRequestedEvidence({
    config: plumberIntelligenceConfig,
    issueType: interpretation.inferredEnquiryType,
    interpretedFields: interpretation.interpretedFields,
  });
  const decision = buildReasoningDecision({
    interpretation,
    followUpQuestion: followUp,
    evidencePlan,
    quoteReadinessFailures: [],
  });
  const summary = buildQualifiedSummaryFromConfig({
    config: plumberIntelligenceConfig,
    answers: interpretation.interpretedFields,
    quoteReadinessFailures: [],
    hypothesisReasoning: interpretation.hypothesisReasoning,
    reasoningDecision: decision,
  });

  if (item.expectedLeading) {
    assert.equal(
      hypothesis?.leadingHypothesisId,
      item.expectedLeading,
      `[${item.id}] leading hypothesis`,
    );
  }
  if (item.shouldAvoidLeading?.length) {
    assert.ok(
      !item.shouldAvoidLeading.includes(hypothesis?.leadingHypothesisId ?? ''),
      `[${item.id}] leading hypothesis should avoid forced classification`,
    );
  }
  if (item.expectedUrgency) {
    assert.equal(interpretation.inferredUrgency, item.expectedUrgency, `[${item.id}] urgency`);
  }
  if (item.expectedSafetyFlags?.length) {
    item.expectedSafetyFlags.forEach((field) => {
      assert.equal(
        interpretation.interpretedFields[field],
        true,
        `[${item.id}] expected safety flag ${field}`,
      );
    });
  }
  if (item.expectedCompetingIncludes?.length) {
    const ids = hypothesis?.evaluatedHypotheses.map((h) => h.hypothesisId) ?? [];
    item.expectedCompetingIncludes.forEach((expectedId) => {
      assert.ok(ids.includes(expectedId), `[${item.id}] expected competing hypothesis ${expectedId}`);
    });
  }
  if (item.expectedAnyTopHypothesisIds?.length) {
    const topIds = hypothesis?.evaluatedHypotheses.slice(0, 3).map((h) => h.hypothesisId) ?? [];
    item.expectedAnyTopHypothesisIds.forEach((id) => {
      assert.ok(topIds.includes(id), `[${item.id}] expected top competing hypothesis ${id}`);
    });
  }
  if (item.expectedServiceTypeNot) {
    assert.notEqual(
      interpretation.interpretedFields.serviceType,
      item.expectedServiceTypeNot,
      `[${item.id}] serviceType should not be ${item.expectedServiceTypeNot}`,
    );
  }
  if (item.expectedLeadingConfidenceBandIn?.length) {
    assert.ok(
      item.expectedLeadingConfidenceBandIn.includes(
        hypothesis?.evaluatedHypotheses[0]?.confidenceBand ?? 'unknown',
      ),
      `[${item.id}] leading confidence band should be in ${item.expectedLeadingConfidenceBandIn.join(', ')}`,
    );
  }
  if (item.expectedDecisionUncertaintyIn?.length) {
    assert.ok(
      item.expectedDecisionUncertaintyIn.includes(decision.uncertaintyStatus),
      `[${item.id}] decision uncertainty status should be in ${item.expectedDecisionUncertaintyIn.join(', ')}`,
    );
  }
  if (item.expectedDecisionQuestionIncludes?.length) {
    ensureIncludes(
      decision.recommendedNextQuestion,
      item.expectedDecisionQuestionIncludes,
      `[${item.id}] decision question`,
    );
  }
  if (item.expectedEvidenceIncludes?.length) {
    const labels = evidencePlan.map((e) => e.label.toLowerCase());
    item.expectedEvidenceIncludes.forEach((label) => {
      assert.ok(
        labels.some((itemLabel) => itemLabel.includes(label.toLowerCase())),
        `[${item.id}] expected evidence "${label}"`,
      );
    });
  }
  if (item.expectedEvidenceNotRequired?.length) {
    item.expectedEvidenceNotRequired.forEach((label) => {
      const match = evidencePlan.find((itemEvidence) =>
        itemEvidence.label.toLowerCase().includes(label.toLowerCase()),
      );
      if (match) {
        assert.equal(
          match.requiredForQuote,
          false,
          `[${item.id}] evidence "${label}" should not be required`,
        );
      }
    });
  }
  if (item.expectedClassificationRationaleIncludes?.length) {
    const rationale = interpretation.classificationRationale.join(' | ').toLowerCase();
    item.expectedClassificationRationaleIncludes.forEach((snippet) => {
      assert.ok(
        rationale.includes(snippet.toLowerCase()),
        `[${item.id}] classification rationale missing "${snippet}"`,
      );
    });
  }
  if (item.expectedSummaryIncludes?.length) {
    const text = summary.summary.toLowerCase();
    item.expectedSummaryIncludes.forEach((snippet) => {
      assert.ok(
        text.includes(snippet.toLowerCase()),
        `[${item.id}] summary should include "${snippet}"`,
      );
    });
  }

  ensureIncludes(
    hypothesis?.recommendedDifferentiatingQuestion ?? '',
    item.expectedQuestionIncludes,
    `[${item.id}] differentiating question`,
  );
  if (item.expectedQuestionNotIncludes?.length) {
    ensureNotIncludes(
      hypothesis?.recommendedDifferentiatingQuestion ?? '',
      item.expectedQuestionNotIncludes,
      `[${item.id}] differentiating question`,
    );
  }
}

function main() {
  scenarios.forEach(runScenario);
  console.log(`Hypothesis reasoning tests passed: ${scenarios.length}/${scenarios.length}`);
}

main();
