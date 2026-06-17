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

type ConfidenceBand = 'high' | 'medium' | 'low' | 'unknown';
type Uncertainty =
  | 'clear'
  | 'uncertain'
  | 'competing'
  | 'conflicted'
  | 'safety_override'
  | 'unknown';

interface Scenario {
  id: string;
  input: string;
  expectedLeadingAny: string[];
  expectedCompetingAny?: string[];
  expectedConfidenceIn: ConfidenceBand[];
  expectedUncertaintyIn: Uncertainty[];
  expectedUrgencyIn: Array<'low' | 'medium' | 'high' | 'emergency'>;
  expectedSafetyFieldAny?: string[];
  expectedQuestionIncludes: string[];
  expectedEvidenceIncludes: string[];
  expectedBusinessActionIn: Array<
    | 'urgent_dispatch'
    | 'same_day_dispatch'
    | 'request_more_evidence'
    | 'refer_septic_specialist'
    | 'advise_utility_contact'
    | 'book_standard_service'
  >;
}

const scenarios: Scenario[] = [
  {
    id: 'single-toilet-local',
    input: 'Toilet blocked since this morning; sinks are fine.',
    expectedLeadingAny: ['local_fixture_blockage', 'fixture_trap_issue'],
    expectedCompetingAny: ['branch_drain_blockage'],
    expectedConfidenceIn: ['low', 'medium', 'high'],
    expectedUncertaintyIn: ['clear', 'uncertain', 'competing'],
    expectedUrgencyIn: ['medium'],
    expectedQuestionIncludes: ['water or sewage', "won't drain"],
    expectedEvidenceIncludes: ['fixture level photo', 'other fixtures status note'],
    expectedBusinessActionIn: ['book_standard_service', 'request_more_evidence'],
  },
  {
    id: 'cross-fixture-main-branch',
    input:
      'When we flush the toilet, water comes up in the shower and the laundry floor waste gurgles.',
    expectedLeadingAny: ['main_sewer_blockage', 'branch_drain_blockage'],
    expectedCompetingAny: ['tree_root_intrusion'],
    expectedConfidenceIn: ['medium', 'high'],
    expectedUncertaintyIn: ['clear', 'competing', 'uncertain', 'safety_override'],
    expectedUrgencyIn: ['high'],
    expectedQuestionIncludes: ['power points', 'electrical'],
    expectedEvidenceIncludes: ['cross-fixture behavior video', 'affected fixtures list'],
    expectedBusinessActionIn: ['same_day_dispatch', 'urgent_dispatch'],
  },
  {
    id: 'rain-linked-outside-overflow',
    input: 'Outside gully overflows only after heavy rain.',
    expectedLeadingAny: ['stormwater_inflow_or_wet_weather_surcharge', 'blocked_org_or_boundary_trap_issue'],
    expectedCompetingAny: ['utility_side_main_issue'],
    expectedConfidenceIn: ['high', 'medium', 'low'],
    expectedUncertaintyIn: ['competing', 'uncertain', 'clear'],
    expectedUrgencyIn: ['high', 'medium'],
    expectedQuestionIncludes: ['mains sewer', 'septic'],
    expectedEvidenceIncludes: ['prior cctv or blockage report'],
    expectedBusinessActionIn: ['request_more_evidence', 'same_day_dispatch'],
  },
  {
    id: 'odor-only',
    input: 'The bathroom smells like sewer but nothing is blocked.',
    expectedLeadingAny: [
      'odor_only_trap_seal_or_vent_issue',
      'ambiguous_drainage_issue',
      'unknown_insufficient_information',
    ],
    expectedCompetingAny: ['fixture_trap_issue'],
    expectedConfidenceIn: ['low', 'medium', 'unknown'],
    expectedUncertaintyIn: ['uncertain', 'conflicted', 'unknown', 'competing'],
    expectedUrgencyIn: ['low', 'medium'],
    expectedQuestionIncludes: ['water or sewage', "won't drain"],
    expectedEvidenceIncludes: ['odor source area photo', 'odor timing note'],
    expectedBusinessActionIn: ['request_more_evidence', 'book_standard_service'],
  },
  {
    id: 'commercial-grease',
    input: 'Commercial kitchen floor drain is backing up and the grease trap alarm is on.',
    expectedLeadingAny: ['commercial_grease_trap_or_trade_waste_issue', 'grease_or_fog_blockage'],
    expectedCompetingAny: ['branch_drain_blockage', 'main_sewer_blockage'],
    expectedConfidenceIn: ['low', 'medium', 'high'],
    expectedUncertaintyIn: ['clear', 'competing', 'uncertain', 'safety_override'],
    expectedUrgencyIn: ['high', 'emergency'],
    expectedQuestionIncludes: ['food premises', 'contaminated'],
    expectedEvidenceIncludes: ['grease trap alarm/service sticker', 'last grease trap service date'],
    expectedBusinessActionIn: ['urgent_dispatch', 'same_day_dispatch'],
  },
  {
    id: 'septic-failure',
    input: 'Septic tank is backing up and the yard is soggy near the trenches.',
    expectedLeadingAny: ['septic_system_failure'],
    expectedCompetingAny: ['ambiguous_drainage_issue'],
    expectedConfidenceIn: ['medium', 'high'],
    expectedUncertaintyIn: ['clear', 'uncertain', 'competing'],
    expectedUrgencyIn: ['high'],
    expectedQuestionIncludes: ['septic', 'ponding', 'alarm'],
    expectedEvidenceIncludes: ['septic wet area photo', 'last septic pump/service date'],
    expectedBusinessActionIn: ['refer_septic_specialist'],
  },
  {
    id: 'sewage-near-electrical-safety-override',
    input: 'Sewage is backing up inside and it is near the switchboard.',
    expectedLeadingAny: ['main_sewer_blockage', 'branch_drain_blockage', 'ambiguous_drainage_issue'],
    expectedCompetingAny: ['blocked_org_or_boundary_trap_issue'],
    expectedConfidenceIn: ['medium', 'high', 'low'],
    expectedUncertaintyIn: ['safety_override'],
    expectedUrgencyIn: ['high', 'emergency'],
    expectedSafetyFieldAny: ['electricalProximity', 'waterNearElectricals'],
    expectedQuestionIncludes: ['electrical', 'powered equipment'],
    expectedEvidenceIncludes: ['prior cctv or blockage report'],
    expectedBusinessActionIn: ['urgent_dispatch'],
  },
  {
    id: 'vague-outside',
    input: 'Blocked drain outside.',
    expectedLeadingAny: ['ambiguous_drainage_issue', 'unknown_insufficient_information'],
    expectedCompetingAny: ['blocked_org_or_boundary_trap_issue'],
    expectedConfidenceIn: ['low', 'unknown', 'medium'],
    expectedUncertaintyIn: ['unknown', 'uncertain', 'competing'],
    expectedUrgencyIn: ['medium'],
    expectedQuestionIncludes: ['outside drain', 'gully', 'waste'],
    expectedEvidenceIncludes: ['prior cctv or blockage report'],
    expectedBusinessActionIn: ['request_more_evidence'],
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

function runScenario(item: Scenario) {
  const interpretation = interpretNaturalLanguageIntake({
    businessTypeId: 'plumber',
    freeTextDescription: item.input,
  });
  const hypothesis = interpretation.hypothesisReasoning;
  assert.ok(hypothesis, `[${item.id}] hypothesis reasoning should exist`);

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
    issueType: interpretation.interpretedFields.issueType as string,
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

  assert.ok(
    item.expectedLeadingAny.includes(hypothesis?.leadingHypothesisId ?? ''),
    `[${item.id}] unexpected leading hypothesis "${hypothesis?.leadingHypothesisId}"`,
  );
  if (item.expectedCompetingAny?.length) {
    const allIds = hypothesis?.evaluatedHypotheses.map((entry) => entry.hypothesisId) ?? [];
    item.expectedCompetingAny.forEach((candidate) => {
      assert.ok(allIds.includes(candidate), `[${item.id}] missing competing hypothesis "${candidate}"`);
    });
  }
  assert.ok(
    item.expectedConfidenceIn.includes(interpretation.confidenceBand),
    `[${item.id}] confidence band "${interpretation.confidenceBand}"`,
  );
  assert.ok(
    item.expectedUncertaintyIn.includes(decision.uncertaintyStatus),
    `[${item.id}] uncertainty "${decision.uncertaintyStatus}"`,
  );
  assert.ok(
    item.expectedUrgencyIn.includes(interpretation.inferredUrgency ?? 'medium'),
    `[${item.id}] urgency "${interpretation.inferredUrgency}"`,
  );
  if (item.expectedSafetyFieldAny?.length) {
    assert.ok(
      item.expectedSafetyFieldAny.some(
        (field) => interpretation.interpretedFields[field] === true,
      ),
      `[${item.id}] expected at least one safety field to be true`,
    );
  }
  ensureIncludes(
    decision.recommendedNextQuestion,
    item.expectedQuestionIncludes,
    `[${item.id}] recommended question`,
  );
  const evidenceLabels = evidencePlan.map((entry) => entry.label.toLowerCase());
  item.expectedEvidenceIncludes.forEach((label) => {
    assert.ok(
      evidenceLabels.some((entry) => entry.includes(label.toLowerCase())),
      `[${item.id}] expected evidence "${label}"`,
    );
  });
  assert.ok(
    item.expectedBusinessActionIn.includes(decision.suggestedBusinessAction),
    `[${item.id}] business action "${decision.suggestedBusinessAction}"`,
  );

  const unsafeTokens = [
    'open covers',
    'enter pits',
    'confined space',
    'touch wastewater',
    'repair yourself',
    'diy',
  ];
  const flattenedText = [
    summary.summary,
    decision.recommendedNextQuestion,
    ...evidencePlan.map((entry) => `${entry.description} ${entry.captureReason}`),
  ]
    .join(' ')
    .toLowerCase();
  unsafeTokens.forEach((token) => {
    assert.ok(
      !flattenedText.includes(token),
      `[${item.id}] unsafe token "${token}" should not appear`,
    );
  });
}

function main() {
  scenarios.forEach(runScenario);
  console.log(`Blocked-drain reasoning tests passed: ${scenarios.length}/${scenarios.length}`);
}

main();
