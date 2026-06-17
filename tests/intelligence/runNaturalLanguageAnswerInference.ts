import { strict as assert } from 'node:assert';

import { resolveConversationAnswer } from '@/data/intelligence/conversationAnswerResolver';
import {
  inferAnswerPolarity,
  resolveContextualFieldAnswer,
} from '@/data/intelligence/naturalLanguageAnswerInference';
import { resolveQualificationFieldAnswer } from '@/data/intelligence/qualificationFieldRegistry';
import { createConversationSession } from '@/data/intelligence/conversationOrchestrator';

function main() {
  assert.equal(inferAnswerPolarity('It can be flushed but drains over hours'), 'partial_affirmative');
  assert.equal(inferAnswerPolarity('No, not that I can see'), 'negative');
  assert.equal(inferAnswerPolarity('Things just won\'t drain'), 'negative');

  const usabilityQuestion =
    'Is the toilet currently completely blocked and unusable, or can it still be flushed with some drainage?';
  const usabilityAnswer = resolveQualificationFieldAnswer(
    'sanitationAvailable',
    'It can be flushed but drains over hours',
    usabilityQuestion,
  );
  assert.equal(
    usabilityAnswer.resolvedFields.sanitationAvailable,
    true,
    'Partial usability NL answer should resolve with question context',
  );

  const electricalQuestion =
    'Is any water or overflow near power points, a switchboard, or electrical appliances?';
  const electricalAnswer = resolveContextualFieldAnswer({
    fieldId: 'electricalProximity',
    answerText: 'No, not that I can see',
    questionText: electricalQuestion,
  });
  assert.equal(electricalAnswer.resolvedFields.electricalProximity, false);

  const overflowQuestion =
    'When you flush the toilet, does the water level rise significantly or overflow, or does it just drain slowly?';
  const overflowAnswer = resolveContextualFieldAnswer({
    fieldId: 'overflowStatus',
    answerText: 'The level rises and then it won\'t drain, or does so over hours',
    questionText: overflowQuestion,
  });
  assert.equal(overflowAnswer.resolvedFields.overflowStatus, 'none_or_unknown');

  const session = createConversationSession({ businessTypeId: 'plumber' });
  const resolution = resolveConversationAnswer({
    latestCustomerMessage: 'It can be flushed but drains over hours',
    previousUnansweredQuestion: {
      questionText: usabilityQuestion,
      targetFieldId: undefined,
      questionIntent: 'generic_clarification',
      answered: false,
      answerStatus: 'pending',
      turnAsked: 2,
      safetyCritical: false,
    },
    currentConversationSession: session,
    existingKnownFacts: {},
  });
  assert.equal(resolution.resolved, true);
  assert.equal(resolution.resolvedFields.sanitationAvailable, true);
  assert.equal(resolution.shouldMarkQuestionAnswered, true);

  const utilityResolution = resolveConversationAnswer({
    latestCustomerMessage: "I don't believe the neighbors are affected",
    previousUnansweredQuestion: {
      questionText:
        'Are neighbours affected too, or is there overflow from the street, footpath, or a manhole?',
      targetFieldId: 'utilityMainSuspected',
      questionIntent: 'check_utility_involvement',
      answered: false,
      answerStatus: 'pending',
      turnAsked: 9,
      safetyCritical: false,
    },
    currentConversationSession: session,
    existingKnownFacts: {},
  });
  assert.equal(utilityResolution.resolvedFields.utilityMainSuspected, false);
  assert.equal(utilityResolution.shouldMarkQuestionAnswered, true);

  console.log('Natural language answer inference tests passed');
}

main();
