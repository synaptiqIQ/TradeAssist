import { strict as assert } from 'node:assert';

import { getMissingRequiredFieldIds } from '@/data/intelligence/engine';
import {
  generateNextFollowUpQuestion,
  interpretNaturalLanguageIntake,
  plumberIntelligenceConfig,
} from '@/data/intelligence';

import { burstPipeReasoningFixtures } from './burstPipeReasoning.fixtures';

function ensureIncludesAll(actual: string[], expectedSubset: string[], label: string) {
  const missing = expectedSubset.filter((item) => !actual.includes(item));
  assert.equal(
    missing.length,
    0,
    `${label} missing expected entries: ${missing.join(', ')}`,
  );
}

function runFixture(fixture: (typeof burstPipeReasoningFixtures)[number]) {
  const interpretation = interpretNaturalLanguageIntake({
    businessTypeId: 'plumber',
    freeTextDescription: fixture.input,
  });

  assert.equal(
    interpretation.inferredEnquiryType,
    fixture.expectedIssueType,
    `[${fixture.id}] inferred issue type`,
  );
  assert.equal(
    interpretation.interpretedFields.inferredSystemType,
    fixture.expectedSystemType,
    `[${fixture.id}] inferred system type`,
  );
  assert.equal(
    interpretation.inferredUrgency,
    fixture.expectedUrgency,
    `[${fixture.id}] inferred urgency`,
  );
  assert.equal(
    interpretation.confidenceBand,
    fixture.expectedConfidenceBand,
    `[${fixture.id}] interpretation confidence band`,
  );
  if (fixture.id === 'after-rain-only-vs-meter-spinning') {
    assert.notEqual(
      interpretation.interpretedFields.serviceType,
      'blocked_drain',
      `[${fixture.id}] service type should not default to blocked_drain without explicit drain indicators`,
    );
  }
  assert.ok(
    interpretation.evidenceSignals.length >= fixture.minEvidenceSignals,
    `[${fixture.id}] expected at least ${fixture.minEvidenceSignals} evidence signals`,
  );
  ensureIncludesAll(
    interpretation.contradictionSignals.map((item) => item.contradictionId),
    fixture.expectedContradictionIds,
    `[${fixture.id}] contradiction signals`,
  );
  assert.equal(
    interpretation.ambiguityNotes.length > 0,
    fixture.expectedAmbiguous,
    `[${fixture.id}] ambiguity handling`,
  );

  const missingFieldIds = getMissingRequiredFieldIds(
    plumberIntelligenceConfig,
    interpretation.interpretedFields,
  );
  const followUp = generateNextFollowUpQuestion({
    businessTypeId: 'plumber',
    inferredEnquiryType: interpretation.inferredEnquiryType,
    interpretedFields: interpretation.interpretedFields,
    missingInformation: interpretation.missingInformation,
    missingFieldIds,
    urgencyLevel: interpretation.inferredUrgency ?? 'medium',
    config: plumberIntelligenceConfig,
      confidenceBand: interpretation.confidenceBand,
      ambiguityNotes: interpretation.ambiguityNotes,
      contradictionSignals: interpretation.contradictionSignals,
  });

  assert.ok(followUp, `[${fixture.id}] expected follow-up question`);
  assert.equal(
    followUp?.targetFieldId,
    fixture.expectedNextQuestionTarget,
    `[${fixture.id}] next-best question target`,
  );
}

function main() {
  burstPipeReasoningFixtures.forEach(runFixture);
  console.log(
    `Burst-pipe reasoning tests passed: ${burstPipeReasoningFixtures.length}/${burstPipeReasoningFixtures.length}`,
  );
}

main();
