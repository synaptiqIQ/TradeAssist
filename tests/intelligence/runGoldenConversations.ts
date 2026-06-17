import { strict as assert } from 'node:assert';

import {
  createConversationSession,
  runConversationOrchestrator,
} from '@/data/intelligence/conversationOrchestrator';
import {
  buildQuestionFingerprint,
  countRepeatedFingerprintsForResolvedSlots,
} from '@/data/intelligence/conversationSlotFiller';
import { ConversationSession } from '@/types';
import { GOLDEN_CONVERSATION_FIXTURES } from './goldenConversation.fixtures';

function runFixture(customerMessages: string[]): ConversationSession {
  let session = createConversationSession({ businessTypeId: 'plumber' });
  customerMessages.forEach((message) => {
    const result = runConversationOrchestrator({
      existingSession: session,
      latestCustomerMessage: message,
      businessTypeId: 'plumber',
    });
    session = result.session;
  });
  return session;
}

function countIntentAsks(
  session: ConversationSession,
  intent: string,
): number {
  return session.askedQuestions.filter((item) => item.questionIntent === intent).length;
}

function main() {
  GOLDEN_CONVERSATION_FIXTURES.forEach((fixture) => {
    const session = runFixture(fixture.customerMessages);
    const { expectations } = fixture;

    if (expectations.confirmedFields) {
      Object.entries(expectations.confirmedFields).forEach(([fieldId, expected]) => {
        assert.equal(
          session.confirmedFields[fieldId],
          expected,
          `[${fixture.id}] confirmedFields.${fieldId}`,
        );
      });
    }

    if (expectations.interpretedFields) {
      Object.entries(expectations.interpretedFields).forEach(([fieldId, expected]) => {
        assert.equal(
          session.interpretedFields[fieldId],
          expected,
          `[${fixture.id}] interpretedFields.${fieldId}`,
        );
      });
    }

    if (expectations.maxIntentAsks) {
      Object.entries(expectations.maxIntentAsks).forEach(([intent, max]) => {
        const count = countIntentAsks(session, intent);
        assert.ok(
          count <= max,
          `[${fixture.id}] intent ${intent} asked ${count} times (max ${max})`,
        );
      });
    }

    if (expectations.mustNotAskContaining) {
      expectations.mustNotAskContaining.forEach((substring) => {
        const repeats = session.askedQuestions.filter((item) =>
          item.questionText.toLowerCase().includes(substring.toLowerCase()),
        );
        assert.equal(
          repeats.length,
          0,
          `[${fixture.id}] should not ask containing "${substring}", got ${repeats.length}`,
        );
      });
    }

    if (expectations.maxQuestionsContaining) {
      expectations.maxQuestionsContaining.forEach(({ substring, max }) => {
        const count = session.askedQuestions.filter((item) =>
          item.questionText.toLowerCase().includes(substring.toLowerCase()),
        ).length;
        assert.ok(
          count <= max,
          `[${fixture.id}] "${substring}" asked ${count} times (max ${max})`,
        );
      });
    }

    if (expectations.maxRepeatedFingerprints !== undefined) {
      const repeats = countRepeatedFingerprintsForResolvedSlots(session.askedQuestions, {
        interpretedFields: session.interpretedFields,
        confirmedFields: session.confirmedFields,
      });
      assert.ok(
        repeats <= expectations.maxRepeatedFingerprints,
        `[${fixture.id}] repeated fingerprints for resolved slots: ${repeats}`,
      );
    }

    const fingerprints = session.askedQuestions.map((item) =>
      buildQuestionFingerprint({
        intent: item.questionIntent,
        targetFieldId: item.targetFieldId,
      }),
    );
    const qualificationIntents = new Set([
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
    const qualificationFingerprints = session.askedQuestions
      .filter((item) => qualificationIntents.has(item.questionIntent))
      .map((item) =>
        buildQuestionFingerprint({
          intent: item.questionIntent,
          targetFieldId: item.targetFieldId,
          questionText: item.questionText,
        }),
      );
    const primaryFingerprints = qualificationFingerprints.filter(
      (fingerprint) => !fingerprint.endsWith('::clarifier'),
    );
    const duplicatePrimaryFingerprints = primaryFingerprints.filter(
      (fingerprint, index) => primaryFingerprints.indexOf(fingerprint) !== index,
    );
    assert.ok(
      duplicatePrimaryFingerprints.length === 0,
      `[${fixture.id}] duplicate primary qualification fingerprints: ${duplicatePrimaryFingerprints.join(', ')}`,
    );
  });

  console.log(`Golden conversation tests passed (${GOLDEN_CONVERSATION_FIXTURES.length} fixtures)`);
}

main();
