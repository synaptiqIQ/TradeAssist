import { strict as assert } from 'node:assert';

import {
  createConversationSession,
  runConversationOrchestrator,
  runConversationOrchestratorWithAi,
} from '@/data/intelligence/conversationOrchestrator';
import { countRegistryQualificationQuestionsAsked } from '@/data/intelligence/conversationSlotFiller';
import { validateAiConversationOutput } from '@/data/intelligence/conversationGuardrails';

async function main() {
  // AI answers "why does that matter?"
  {
    let session = createConversationSession({ businessTypeId: 'plumber' });
    session = (
      await runConversationOrchestratorWithAi({
        existingSession: session,
        latestCustomerMessage: 'Blocked drain outside',
        businessTypeId: 'plumber',
        mode: 'ai_mock',
      })
    ).session;
    const result = await runConversationOrchestratorWithAi({
      existingSession: session,
      latestCustomerMessage: 'Why does that matter?',
      businessTypeId: 'plumber',
      mode: 'ai_mock',
    });
    assert.ok(result.aiUsed, '[ai] expected AI mode to be used');
    assert.ok(
      (result.decision.finalAssistantMessage || '').toLowerCase().includes('because') ||
        (result.decision.promptPreview || '').toLowerCase().includes('why'),
      '[ai] expected why-context handling in AI-assisted turn',
    );
  }

  // AI extracts multiple facts from one message
  {
    const result = await runConversationOrchestratorWithAi({
      latestCustomerMessage: 'Yes, it smells like sewage and the toilet gurgles when we shower.',
      businessTypeId: 'plumber',
      mode: 'ai_mock',
    });
    const fields = result.session.interpretedFields;
    assert.ok(
      fields.sewageOdor === true || String(fields.outsideOverflowType).includes('sewage'),
      '[ai] expected sewage facts extracted',
    );
  }

  // typo handling pathway remains resilient in AI flow
  {
    const result = await runConversationOrchestratorWithAi({
      latestCustomerMessage: 'It smalls like sewage',
      businessTypeId: 'plumber',
      mode: 'ai_mock',
    });
    assert.ok(
      result.session.interpretedFields.sewageOdor === true ||
        String(result.session.interpretedFields.outsideOverflowType).includes('sewage'),
      '[ai] typo phrase should still map to sewage semantics',
    );
  }

  // no repeated answered broad classifier
  {
    let session = createConversationSession({ businessTypeId: 'plumber' });
    session = (
      await runConversationOrchestratorWithAi({
        existingSession: session,
        latestCustomerMessage: 'Blocked drain outside',
        businessTypeId: 'plumber',
        mode: 'ai_mock',
      })
    ).session;
    const turn2 = await runConversationOrchestratorWithAi({
      existingSession: session,
      latestCustomerMessage: 'Yes, it is overflowing from the outside gully',
      businessTypeId: 'plumber',
      mode: 'ai_mock',
    });
    const next = (turn2.decision.finalAssistantMessage || '').toLowerCase();
    assert.ok(
      !next.includes('single most important current symptom'),
      '[ai] should not repeat broad current-symptom classifier',
    );
  }

  // guardrail blocks unsafe request
  {
    const unsafe = validateAiConversationOutput({
      aiOutput: {
        assistantMessage: 'Please open the manhole and touch wastewater.',
        extractedFacts: {},
        correctedFacts: {},
        unresolvedAmbiguities: [],
        safetyConcerns: [],
        nextBestQuestion: 'Can you open the pit cover?',
        evidenceRequests: [],
        leadQualificationStatus: 'collecting_information',
        suggestedBusinessAction: 'request_more_evidence',
        confidenceBand: 'medium',
        notesForBusiness: [],
        reasoningTraceForDebug: 'debug',
      },
      answeredFields: {},
      currentKnownFacts: {},
      latestCustomerMessage: 'Blocked drain',
      suggestedNextQuestion: 'Is there outside overflow now?',
    });
    assert.equal(unsafe.passed, false, '[guardrail] unsafe request should fail guardrails');
  }

  // guardrail blocks off-branch hot-water question in strong sewage/drain context
  {
    const mismatch = validateAiConversationOutput({
      aiOutput: {
        assistantMessage: 'Could this be your hot water unit failing?',
        extractedFacts: {},
        correctedFacts: {},
        unresolvedAmbiguities: [],
        safetyConcerns: [],
        nextBestQuestion: 'Is your hot water heater off?',
        evidenceRequests: [],
        leadQualificationStatus: 'collecting_information',
        suggestedBusinessAction: 'request_more_evidence',
        confidenceBand: 'medium',
        notesForBusiness: [],
        reasoningTraceForDebug: 'debug',
      },
      answeredFields: {},
      currentKnownFacts: {
        issueType: 'possible_main_sewer_blockage',
        sewageOdor: true,
        outsideOverflowType: 'sewage_or_dirty_wastewater',
      },
      latestCustomerMessage: 'It smells like sewage outside',
      suggestedNextQuestion: 'Is overflow active now?',
    });
    assert.equal(
      mismatch.passed,
      false,
      '[guardrail] should block domain-mismatched hot-water branch in sewage drain context',
    );
  }

  // safety escalation still triggers under AI path
  {
    const result = await runConversationOrchestratorWithAi({
      latestCustomerMessage: "Sewage is coming up inside and it's near power points.",
      businessTypeId: 'plumber',
      mode: 'ai_mock',
    });
    assert.equal(
      result.session.completionStatus,
      'safety_escalation_required',
      '[ai] safety escalation should remain enforced',
    );
    assert.equal(
      result.decision.nextQuestion,
      '',
      '[ai] when safety escalation is finalised, no further question should be asked',
    );
  }

  // deterministic facts merge with AI facts
  {
    const result = await runConversationOrchestratorWithAi({
      latestCustomerMessage: 'Blocked drain outside and yes it smells like sewage',
      businessTypeId: 'plumber',
      mode: 'ai_mock',
    });
    assert.ok(
      result.session.confirmedFields.issueType !== undefined &&
        result.session.confirmedFields.sewageOdor !== undefined,
      '[ai] deterministic and AI facts should both remain in merged state',
    );
  }

  // overflow consumer question should not repeat after slot is closed (AI fallback path)
  {
    const messages = [
      'I seem to have a blocked toilet',
      "Things just won't drain",
      "It flushes but won't drain",
      'No',
      'Its been getting gradually worse',
      'Only the basin in the bathroom',
    ];
    let session = createConversationSession({ businessTypeId: 'plumber' });
    messages.forEach((message) => {
      session = runConversationOrchestrator({
        existingSession: session,
        latestCustomerMessage: message,
        businessTypeId: 'plumber',
      }).session;
    });
    assert.equal(
      session.confirmedFields.overflowStatus,
      'none_or_unknown',
      '[ai] setup: overflow slot should be closed before AI turn',
    );
    const overflowMarker = 'water or sewage overflowing';
    const result = await runConversationOrchestratorWithAi({
      existingSession: session,
      latestCustomerMessage: 'No its not',
      businessTypeId: 'plumber',
      mode: 'ai_mock',
    });
    assert.ok(
      !(result.decision.finalAssistantMessage || '').toLowerCase().includes(overflowMarker),
      '[ai] should not re-ask consumer overflow question when overflow slot is already filled',
    );
  }

  // partial toilet usability should resolve sanitation and avoid issueType classifier
  {
    const usabilityQuestion =
      'Is the toilet currently completely blocked and unusable, or can it still be flushed with some drainage?';
    let session = createConversationSession({ businessTypeId: 'plumber' });
    session = runConversationOrchestrator({
      existingSession: session,
      latestCustomerMessage: 'I seem to have a blocked toilet',
      businessTypeId: 'plumber',
    }).session;
    session = runConversationOrchestrator({
      existingSession: session,
      latestCustomerMessage: "Things just won't drain",
      businessTypeId: 'plumber',
    }).session;
    session.askedQuestions.push({
      questionText: usabilityQuestion,
      targetFieldId: undefined,
      questionIntent: 'generic_clarification',
      answered: false,
      answerStatus: 'pending',
      turnAsked: 2,
      safetyCritical: false,
    });
    const result = await runConversationOrchestratorWithAi({
      existingSession: session,
      latestCustomerMessage: 'It can be flushed but drains over hours',
      businessTypeId: 'plumber',
      mode: 'ai_mock',
    });
    assert.equal(
      result.session.confirmedFields.sanitationAvailable,
      true,
      '[ai] partial usability should confirm sanitationAvailable=true',
    );
    assert.ok(
      !(result.decision.finalAssistantMessage || '').toLowerCase().includes('classify this correctly'),
      '[ai] should not ask broad issue classifier after blocked-toilet usability answer',
    );
  }

  // slow blocked toilet: registry-first AI path should cap technical questions and defer admin
  {
    const messages = [
      'My toilet seems to be blocked',
      "It's slow to drain",
      'It got worse over a few weeks',
      'No, not that I can see',
      'The bathroom basin is draining slowly',
      'Not completely blocked no',
      'Its all the time',
      'No',
      'No',
      'Yes',
    ];
    let session = createConversationSession({ businessTypeId: 'plumber' });
    let technicalCompleteTurn = -1;
    for (let index = 0; index < messages.length; index += 1) {
      const turn = await runConversationOrchestratorWithAi({
        existingSession: session,
        latestCustomerMessage: messages[index],
        businessTypeId: 'plumber',
        mode: 'ai_mock',
      });
      session = turn.session;
      if (
        turn.decision.technicalQualificationStatus === 'complete' &&
        technicalCompleteTurn === -1
      ) {
        technicalCompleteTurn = index + 1;
      }
      const assistantMessage = (turn.decision.finalAssistantMessage || '').toLowerCase();
      assert.ok(
        !assistantMessage.includes('water meter') &&
          !assistantMessage.includes('vulnerable people'),
        '[ai] slow blocked toilet path should not ask deep non-registry diagnostic questions',
      );
      if (turn.decision.technicalQualificationStatus !== 'complete') {
        assert.ok(
          !assistantMessage.includes('full name') &&
            !assistantMessage.includes('phone number') &&
            !assistantMessage.includes('job address'),
          '[ai] admin/contact details should wait until technical qualification is complete',
        );
      }
    }
    assert.ok(
      technicalCompleteTurn > 0 && technicalCompleteTurn <= 10,
      '[ai] technical qualification should complete within a bounded number of turns',
    );
    assert.ok(
      countRegistryQualificationQuestionsAsked(session.askedQuestions) <= 8,
      '[ai] registry qualification questions should stay within cap',
    );
  }

  console.log('AI conversation agent tests passed');
}

void main();
