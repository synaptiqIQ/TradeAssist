import { strict as assert } from 'node:assert';

import { mergeDeterministicAndAiFacts } from '@/data/intelligence/aiFactMerge';
import { resolveConversationAnswer } from '@/data/intelligence/conversationAnswerResolver';
import { createConversationSession } from '@/data/intelligence/conversationOrchestrator';

function main() {
  const usabilityQuestion =
    'Is the toilet currently completely blocked and unusable, or can it still be flushed with some drainage?';

  const session = createConversationSession({ businessTypeId: 'plumber' });
  const pendingQuestion = {
    questionText: usabilityQuestion,
    targetFieldId: undefined,
    questionIntent: 'generic_clarification' as const,
    answered: false,
    answerStatus: 'pending' as const,
    turnAsked: 2,
    safetyCritical: false,
  };

  const answerResolution = resolveConversationAnswer({
    latestCustomerMessage: 'It can be flushed but drains over hours',
    previousUnansweredQuestion: pendingQuestion,
    currentConversationSession: session,
    existingKnownFacts: {},
  });

  const merged = mergeDeterministicAndAiFacts({
    deterministicInterpreted: { overflowStatus: 'none_or_unknown' },
    deterministicConfirmed: { overflowStatus: 'none_or_unknown' },
    answerResolution,
    latestCustomerMessage: 'It can be flushed but drains over hours',
    pendingQuestion,
    aiOutput: {
      assistantMessage: 'Thanks, that helps.',
      extractedFacts: {
        issueType: 'burst_pipe',
        sanitationAvailable: true,
      },
      correctedFacts: {},
      unresolvedAmbiguities: [],
      safetyConcerns: [],
      nextBestQuestion: 'Is any water near electrical outlets?',
      evidenceRequests: [],
      leadQualificationStatus: 'collecting_information',
      suggestedBusinessAction: 'request_more_evidence',
      confidenceBand: 'medium',
      notesForBusiness: [],
      reasoningTraceForDebug: 'mock',
    },
  });

  assert.equal(merged.confirmedFields.sanitationAvailable, true);
  assert.equal(merged.confirmedFields.issueType, undefined);
  assert.ok(
    merged.mergeNotes.some((note) => note.includes('Rejected AI extract for issueType')),
    'Off-target AI extraction should be rejected',
  );

  const overflowMerged = mergeDeterministicAndAiFacts({
    deterministicInterpreted: {},
    deterministicConfirmed: {},
    answerResolution: {
      resolved: true,
      resolvedIntent: 'confirm_outside_overflow',
      resolvedFields: { overflowStatus: 'none_or_unknown', outsideOverflowActive: false },
      inferredSignals: [],
      extractedFacts: ['overflowStatus=none_or_unknown'],
      correctionDetected: false,
      contradictionDetected: false,
      confidenceBand: 'medium',
      reasoning: ['Resolved overflow status from consumer language.'],
      shouldMarkQuestionAnswered: true,
      followUpNeeded: false,
    },
    latestCustomerMessage: "Things just won't drain",
    pendingQuestion: {
      questionText:
        "Can you see any water or sewage overflowing anywhere right now, or is it mainly that things just won't drain?",
      targetFieldId: 'overflowStatus',
      questionIntent: 'confirm_outside_overflow',
      answered: false,
      answerStatus: 'pending',
      turnAsked: 1,
      safetyCritical: true,
    },
    aiOutput: {
      assistantMessage: 'Thanks.',
      extractedFacts: { overflowStatus: 'outside', outsideOverflowActive: true },
      correctedFacts: {},
      unresolvedAmbiguities: [],
      safetyConcerns: [],
      nextBestQuestion: '',
      evidenceRequests: [],
      leadQualificationStatus: 'collecting_information',
      suggestedBusinessAction: 'request_more_evidence',
      confidenceBand: 'medium',
      notesForBusiness: [],
      reasoningTraceForDebug: 'mock',
    },
  });

  assert.equal(overflowMerged.confirmedFields.overflowStatus, 'none_or_unknown');
  assert.equal(overflowMerged.confirmedFields.outsideOverflowActive, false);
  assert.ok(
    overflowMerged.mergeNotes.some((note) => note.includes('deterministic slot already confirmed')),
    'Deterministic overflow resolution should not be overwritten by conflicting AI extract',
  );

  console.log('AI fact merge tests passed');
}

main();
