import { strict as assert } from 'node:assert';

import {
  createConversationSession,
  runConversationOrchestrator,
} from '@/data/intelligence/conversationOrchestrator';
import { resolveConversationAnswer } from '@/data/intelligence/conversationAnswerResolver';
import { ConversationSession } from '@/types';

function runTurns(
  messages: string[],
  initialSession?: ConversationSession,
  businessTypeId: 'plumber' | 'electrician' | 'landscaper' = 'plumber',
) {
  let session = initialSession ?? createConversationSession({ businessTypeId });
  messages.forEach((message) => {
    const result = runConversationOrchestrator({
      existingSession: session,
      latestCustomerMessage: message,
      businessTypeId,
    });
    session = result.session;
  });
  return session;
}

function assertNoUnsafeInstructions(text: string, label: string) {
  const lower = text.toLowerCase();
  const unsafe = [
    'open covers',
    'enter pits',
    'confined space',
    'touch wastewater',
    'repair it yourself',
    'diy',
  ];
  unsafe.forEach((token) => {
    assert.ok(!lower.includes(token), `${label} should not include unsafe token "${token}"`);
  });
}

function main() {
  // 1) Fact merging + shift from vague to sewer/main pathway.
  const aSession = runTurns([
    'Blocked drain outside.',
    'It smells like sewage and the toilet is gurgling.',
  ]);
  assert.equal(aSession.interpretedFields.sewageOdor, true, '[A] sewageOdor should be true');
  assert.ok(
    String(aSession.interpretedFields.affectedFixtures ?? '').includes('toilet'),
    '[A] affectedFixtures should include toilet',
  );
  const aLeading = aSession.hypothesisHistory.at(-1)?.leadingHypothesisId ?? '';
  assert.ok(
    ['main_sewer_blockage', 'branch_drain_blockage', 'ambiguous_drainage_issue'].includes(aLeading),
    `[A] expected sewer/branch shift, got "${aLeading}"`,
  );
  const aQuestions = aSession.askedQuestions.map((item) => item.questionText.toLowerCase());
  const sewageStormwaterCount = aQuestions.filter(
    (item) => item.includes('sewage') && item.includes('rain'),
  ).length;
  assert.ok(sewageStormwaterCount <= 1, '[A] should not repeat sewer-vs-stormwater broad question');

  // 2) Correction handling: single fixture -> multiple fixture.
  const bSession = runTurns(['Toilet blocked.', 'Actually the shower is backing up too.']);
  assert.equal(
    bSession.interpretedFields.affectedFixtureCount,
    'multiple',
    '[B] affectedFixtureCount should be updated to multiple',
  );
  assert.ok(
    bSession.contradictedFields.includes('affectedFixtureCount') ||
      bSession.turns.some((turn) => turn.notes.some((note) => note.includes('affectedFixtureCount'))),
    '[B] correction note/contradiction should be captured',
  );
  const bLeading = bSession.hypothesisHistory.at(-1)?.leadingHypothesisId ?? '';
  assert.notEqual(bLeading, 'local_fixture_blockage', '[B] local fixture should be downgraded');

  // 3) Safety override logic.
  const dSession = runTurns(['Sewage is backing up inside.', 'It is near the switchboard.']);
  assert.equal(
    dSession.completionStatus,
    'safety_escalation_required',
    '[D] should be safety escalation required',
  );
  assert.equal(
    dSession.suggestedBusinessAction,
    'urgent_dispatch',
    '[D] suggested action should be urgent_dispatch',
  );
  assert.ok(
    dSession.latestDecision?.reasoningDecision.recommendedQuestionSource === 'safety-critical' &&
      (dSession.latestDecision?.nextQuestion.toLowerCase().includes('electrical') ||
        dSession.latestDecision?.nextQuestion.toLowerCase().includes('overflow') ||
        dSession.latestDecision?.nextQuestion.toLowerCase().includes('toilet')),
    '[D] next question must remain safety-critical and not shift to ordinary quoting',
  );

  // 4) Waiting-for-evidence logic + evidence staging.
  const waitingSession = runTurns(['Blocked drain outside.']);
  assert.equal(
    waitingSession.latestDecision?.nextQuestion,
    'Is water or waste coming out of an outside drain or gully right now?',
    '[waiting] first vague-outside question should be consumer-friendly overflow question',
  );
  assert.ok(
    !String(waitingSession.latestDecision?.nextQuestion ?? '')
      .toLowerCase()
      .includes('after rain'),
    '[waiting] first vague-outside question must not combine overflow with rain timing',
  );
  assert.equal(
    waitingSession.completionStatus,
    'waiting_for_evidence',
    '[waiting] should be waiting_for_evidence for ambiguous/evidence-led step',
  );
  assert.ok(
    waitingSession.evidenceRequested.length <= 2,
    '[waiting] evidence requests should be staged, not full dump',
  );

  // 4c) Regression: short "yes" answer binds to previous overflow question and progresses.
  const shortYesSession = runTurns(['Blocked drain outside.', 'Yes.']);
  const shortYesTurn1Question = shortYesSession.turns[0]?.assistantQuestion ?? '';
  const shortYesAskedFirst = shortYesSession.askedQuestions[0];
  assert.ok(
    shortYesTurn1Question.toLowerCase().includes('outside drain or gully right now') ||
      shortYesAskedFirst?.targetFieldId === 'overflowStatus',
    '[short-yes] turn 1 should target outside overflow status',
  );
  assert.ok(
    shortYesSession.interpretedFields.overflowStatus === 'outside' ||
      shortYesSession.interpretedFields.outsideOverflowActive === true,
    '[short-yes] yes should resolve overflowStatus/outsideOverflowActive',
  );
  assert.ok(
    shortYesSession.askedQuestions.some(
      (item) =>
        item.askedAtTurn === 1 &&
        item.answered &&
        (item.targetFieldId === 'overflowStatus' ||
          item.questionText.toLowerCase().includes('outside drain or gully')),
    ),
    '[short-yes] previous overflow question should be marked answered',
  );
  const shortYesNext = shortYesSession.latestDecision?.nextQuestion.toLowerCase() ?? '';
  assert.ok(
    !shortYesNext.includes('inside overflow') &&
      !shortYesNext.includes('one/multiple fixtures') &&
      !shortYesNext.includes('single most important current symptom'),
    '[short-yes] should not ask broad current-symptom classifier after yes resolution',
  );
  assert.ok(
    shortYesNext.includes('sewage') ||
      shortYesNext.includes('dirty wastewater') ||
      shortYesNext.includes('clear rainwater'),
    '[short-yes] next question should target outside overflow type / sewage differentiation',
  );

  // 4b) Ordered atomic outside-blocked-drain progression.
  const orderedSession = runTurns([
    'Blocked drain outside.',
    'Yes, it is overflowing from the outside gully now.',
    'It smells like sewage and looks dirty.',
    'It only happens after rain.',
  ]);
  const orderedQuestions = orderedSession.askedQuestions.map((item) => item.questionText);
  assert.equal(
    orderedQuestions[0],
    'Is water or waste coming out of an outside drain or gully right now?',
    '[ordered] first question should target overflowStatus',
  );
  assert.ok(
    orderedQuestions[1].includes('sewage') && orderedQuestions[1].includes('rainwater'),
    '[ordered] second question should target outside overflow type',
  );
  assert.ok(
    orderedQuestions[2].toLowerCase().includes('rain'),
    '[ordered] third question should target rain timing only',
  );

  // 5) Needs-human-review logic under repeated contradictions.
  const reviewSession = runTurns([
    'It only happens after rain.',
    'Actually it is happening now and has not rained for days.',
    'No overflow.',
    'Now sewage is coming up through the floor waste.',
  ]);
  assert.ok(
    ['needs_human_review', 'safety_escalation_required'].includes(reviewSession.completionStatus),
    `[review] expected needs_human_review unless safety dominates, got "${reviewSession.completionStatus}"`,
  );

  // 6) Dispatch-ready logic.
  const dispatchSession = runTurns([
    'When we flush the toilet, water comes up in the shower and the laundry floor waste gurgles.',
  ]);
  assert.ok(
    ['dispatch_ready', 'safety_escalation_required'].includes(dispatchSession.completionStatus),
    `[dispatch] expected dispatch-ready pathway, got "${dispatchSession.completionStatus}"`,
  );

  // 7) Quote-ready logic with seeded, complete session details.
  const seededQuoteSession = createConversationSession({ businessTypeId: 'plumber' });
  seededQuoteSession.interpretedFields = {
    customerName: 'Test Customer',
    customerPhone: '0400000000',
    jobAddress: '1 Test St',
    jobDescription: 'Toilet blocked and sinks are fine.',
    issueType: 'blocked_drain',
    drainAffectedArea: 'toilet',
    sewageOverflow: false,
    affectedFixtureCount: 'single',
    overflowStatus: 'none_or_unknown',
    sewerServiceType: 'mains_sewer',
    rainLinked: false,
    sewageOdor: false,
  };
  seededQuoteSession.confirmedFields = { ...seededQuoteSession.interpretedFields };
  const quoteSession = runTurns(['Toilet blocked; only this toilet is affected.'], seededQuoteSession);
  assert.ok(
    ['quote_ready', 'collecting_information', 'dispatch_ready'].includes(quoteSession.completionStatus),
    `[quote] completion status should remain deterministic and non-error, got "${quoteSession.completionStatus}"`,
  );

  // 8) No repeated asked-question targets when already answered.
  const repetitionSession = runTurns([
    'Blocked drain outside.',
    'Outside near the gully.',
    'It smells like sewage.',
  ]);
  const askedTargets = repetitionSession.askedQuestions
    .filter((item) => item.answered)
    .map((item) => item.targetFieldId)
    .filter(Boolean);
  const duplicateAnsweredTargets = askedTargets.filter(
    (item, index) => askedTargets.indexOf(item) !== index,
  );
  assert.equal(
    duplicateAnsweredTargets.length,
    0,
    '[repetition] answered target fields should not be repeatedly asked',
  );

  // 9) Evidence persistence and decline handling.
  const evidenceSession = runTurns([
    'Blocked drain outside.',
    "I can't provide photos right now.",
    'I uploaded a photo just now.',
  ]);
  assert.ok(evidenceSession.evidenceDeclined.length >= 1, '[evidence] decline should be tracked');
  assert.ok(evidenceSession.evidenceProvided.length >= 1, '[evidence] provided evidence should be tracked');

  // 11) Natural-language resolver A: paraphrased outside-overflow yes.
  const naturalA = runTurns(['Blocked drain outside', 'Yep, water is bubbling up from the gully']);
  assert.ok(
    naturalA.interpretedFields.outsideOverflowActive === true ||
      naturalA.interpretedFields.overflowStatus === 'outside',
    '[natural-A] paraphrased bubbling/gully response should resolve outside overflow yes',
  );
  assert.ok(
    (naturalA.latestDecision?.nextQuestion ?? '').toLowerCase().includes('sewage') ||
      (naturalA.latestDecision?.nextQuestion ?? '').toLowerCase().includes('dirty wastewater') ||
      (naturalA.latestDecision?.nextQuestion ?? '').toLowerCase().includes('clear rainwater'),
    '[natural-A] next question should classify outside overflow type',
  );

  // 12) Natural-language resolver B: typo tolerance for sewage smell.
  const naturalB = runTurns([
    'Blocked drain outside',
    'Yes',
    'It smalls like sewage',
  ]);
  assert.equal(naturalB.interpretedFields.sewageOdor, true, '[natural-B] typo "smalls" should resolve sewage odor');
  assert.equal(
    naturalB.interpretedFields.outsideOverflowType,
    'sewage_or_dirty_wastewater',
    '[natural-B] outside overflow type should resolve to sewage/dirty wastewater',
  );
  const naturalBNext = (naturalB.latestDecision?.nextQuestion ?? '').toLowerCase();
  assert.ok(
    !naturalBNext.includes('single most important current symptom'),
    '[natural-B] should not regress to broad generic symptom classifier',
  );
  assert.ok(
    naturalBNext.includes('toilets') ||
      naturalBNext.includes('showers') ||
      naturalBNext.includes('rain'),
    '[natural-B] next question should target fixtures/cross-fixture or rain timing',
  );

  // 13) Natural-language resolver C: clear-rainwater/no-smell pathway.
  const naturalC = runTurns(['Blocked drain outside', "It's just rainwater, no smell"]);
  assert.equal(naturalC.interpretedFields.sewageOdor, false, '[natural-C] no smell should resolve sewageOdor false');
  assert.equal(
    naturalC.interpretedFields.outsideOverflowType,
    'clear_rainwater_or_stormwater',
    '[natural-C] outside overflow type should resolve to clear/rainwater',
  );
  const naturalCLeading = naturalC.hypothesisHistory.at(-1)?.leadingHypothesisId ?? '';
  const naturalCEvals = naturalC.hypothesisHistory.at(-1)?.evaluatedHypotheses ?? [];
  const stormwaterEval = naturalCEvals.find(
    (item) => item.hypothesisId === 'stormwater_inflow_or_wet_weather_surcharge',
  );
  const sewerEval = naturalCEvals.find((item) => item.hypothesisId === 'main_sewer_blockage');
  assert.ok(
    ['stormwater_inflow_or_wet_weather_surcharge', 'blocked_org_or_boundary_trap_issue', 'ambiguous_drainage_issue', 'unknown_insufficient_information'].includes(
      naturalCLeading,
    ) &&
      (stormwaterEval?.netScore ?? 0) >= (sewerEval?.netScore ?? 0),
    `[natural-C] expected stormwater signal to be at least as strong as sewer pathway, got leading "${naturalCLeading}"`,
  );

  // 14) Natural-language resolver D: correction/enrichment single->multiple fixtures.
  const naturalD = runTurns([
    'Toilet blocked',
    'Actually the shower backs up too when we flush',
  ]);
  assert.equal(naturalD.interpretedFields.affectedFixtureCount, 'multiple', '[natural-D] should resolve multiple fixtures');
  assert.equal(naturalD.interpretedFields.crossFixtureBackflow, true, '[natural-D] should resolve cross-fixture backflow');
  const naturalDTop = (naturalD.hypothesisHistory.at(-1)?.evaluatedHypotheses ?? [])
    .slice(0, 3)
    .map((item) => item.hypothesisId);
  assert.ok(
    naturalDTop.some((id) => id === 'branch_drain_blockage' || id === 'main_sewer_blockage'),
    `[natural-D] branch/main sewer hypotheses should rise into top set, got ${naturalDTop.join(', ')}`,
  );

  // 15) Natural-language resolver E: safety/electrical escalation.
  const naturalE = runTurns(['Sewage is coming up inside', "It's near power points"]);
  assert.equal(naturalE.interpretedFields.electricalProximity, true, '[natural-E] should resolve electrical proximity');
  assert.equal(
    naturalE.completionStatus,
    'safety_escalation_required',
    '[natural-E] should escalate to safety escalation required',
  );
  assert.equal(
    naturalE.suggestedBusinessAction,
    'urgent_dispatch',
    '[natural-E] should suggest urgent dispatch action',
  );

  // 15b) Regression: "No it's not" resolves to electricalProximity=false for electrical-intent question.
  const electricalIntentResolution = resolveConversationAnswer({
    latestCustomerMessage: "No it's not.",
    previousUnansweredQuestion: {
      questionId: 'q_test_electrical',
      questionText: 'Is any overflow near electrical outlets or powered equipment?',
      questionIntent: 'check_electrical_proximity',
      targetFieldId: 'electricalProximity',
      targetFields: ['electricalProximity'],
      acceptedAnswerTypes: ['yes_no'],
      semanticHints: ['electrical', 'outlets'],
      priority: 'critical',
      safetyCritical: true,
      askedAtTurn: 1,
      answerStatus: 'unanswered',
      category: 'safety',
      answered: false,
    },
    currentConversationSession: createConversationSession({ businessTypeId: 'plumber' }),
    existingKnownFacts: {},
  });
  assert.ok(
    electricalIntentResolution.resolvedFields.electricalProximity === false &&
      electricalIntentResolution.shouldMarkQuestionAnswered,
    "[natural-E2] \"No it's not\" should resolve electrical proximity=false and close the question",
  );

  // 16) Natural-language resolver F: neighbours/shared issue utility-side rise.
  const naturalF = runTurns([
    'Outside gully overflows after rain',
    'Neighbours have the same issue',
  ]);
  assert.equal(naturalF.interpretedFields.utilityMainSuspected, true, '[natural-F] should resolve utility/main suspicion');
  const naturalFLeading = naturalF.hypothesisHistory.at(-1)?.leadingHypothesisId ?? '';
  assert.ok(
    ['utility_side_main_issue', 'stormwater_inflow_or_wet_weather_surcharge', 'ambiguous_drainage_issue'].includes(
      naturalFLeading,
    ),
    `[natural-F] expected utility/shared or wet-weather hypothesis rise, got "${naturalFLeading}"`,
  );

  // 18) Regression: sewage-outside context should not branch into hot-water classification.
  const noHotWaterDetour = runTurns([
    'I have a blocked outside drain',
    'Yes some sewage',
    'Why would it be hot water if I said there is sewage?',
  ]);
  const noHotWaterQuestion = (noHotWaterDetour.latestDecision?.nextQuestion ?? '').toLowerCase();
  assert.ok(
    !noHotWaterQuestion.includes('hot water'),
    '[no-hot-water-detour] blocked-sewage context should not ask hot-water branch question',
  );

  // 17) Regression: avoid repeating the same "active now vs stopped" question loop.
  const repeatLoopSession = runTurns([
    'I have a blocked outside drain',
    'Yes, a little',
    'It smells like sewage',
    'It seems to have stopped for now',
    "I'm not sure",
  ]);
  const activeStoppedQuestions = repeatLoopSession.askedQuestions.filter((item) => {
    const q = item.questionText.toLowerCase();
    return (q.includes('active') || q.includes('happening')) && q.includes('stopped');
  });
  assert.ok(
    activeStoppedQuestions.length <= 1,
    '[repeat-loop] should not ask near-duplicate active-vs-stopped question repeatedly',
  );

  // 19) Regression: initial outside-overflow question should not repeat later in same flow.
  const repeatOverflowSession = runTurns([
    'I have a blocked outside drain',
    'Yes, a slow leak',
    'There is some pooling',
    'There seems to be a little sewage in it',
    "No it's not",
  ]);
  const outsideOverflowQuestions = repeatOverflowSession.askedQuestions.filter((item) =>
    item.questionText
      .toLowerCase()
      .includes('outside drain or gully'),
  );
  assert.ok(
    outsideOverflowQuestions.length <= 1,
    '[repeat-overflow] should not repeat outside-overflow confirmation question in same dialogue window',
  );

  // 20) Ambiguity handling: "not sure" should keep constrained intent, not broad generic fallback.
  const ambiguitySession = runTurns([
    'I have a blocked outside drain',
    'Yes, some sewage',
    "I'm not sure",
  ]);
  const ambiguityNext = (ambiguitySession.latestDecision?.nextQuestion ?? '').toLowerCase();
  assert.ok(
    !ambiguityNext.includes('single most important current symptom'),
    '[ambiguity] should not fall back to broad generic single-most-important-symptom classifier',
  );
  assert.ok(
    ambiguityNext.length > 0 &&
      !ambiguityNext.includes('single most important current symptom'),
    '[ambiguity] should ask a constrained follow-up rather than a broad generic classifier',
  );

  // 21) Ambiguity retry limit: repeated uncertain answers should not loop same intent indefinitely.
  const ambiguityLoopSession = runTurns([
    'I have a blocked outside drain',
    'Yes, some sewage',
    "I'm not sure",
    'maybe',
  ]);
  const turn3Question = (ambiguityLoopSession.turns[2]?.assistantQuestion ?? '').toLowerCase();
  const turn4Question = (ambiguityLoopSession.turns[3]?.assistantQuestion ?? '').toLowerCase();
  assert.ok(
    turn3Question !== turn4Question,
    '[ambiguity-loop] repeated uncertain answers should not produce the same question loop',
  );

  // 22) Probabilistic signals: pooling phrase should infer without forcing confirmed resolution.
  const probabilisticSession = runTurns([
    'I have a blocked outside drain',
    'There is some pooling around the outside gully',
  ]);
  assert.ok(
    probabilisticSession.inferredFields.outsideOverflowActive === true,
    '[probabilistic] pooling phrase should populate inferred outside overflow signal',
  );
  assert.ok(
    probabilisticSession.confirmedFields.outsideOverflowActive !== true,
    '[probabilistic] pooling phrase alone should not force confirmed overflow fact',
  );

  // 23) Regression: blocked toilet + gurgling shower should not loop fixture-scope questions.
  const toiletGurgleSession = runTurns([
    "I seem to have a blocked toilet, it won't flush",
    'The shower is also gurgling',
    'Not that I can see',
    'Yes in other toilets',
  ]);
  assert.equal(
    toiletGurgleSession.interpretedFields.crossFixtureBackflow,
    true,
    '[toilet-gurgle] crossFixtureBackflow should be true after gurgling/other-toilet answers',
  );
  assert.equal(
    toiletGurgleSession.interpretedFields.outsideOverflowActive,
    false,
    '[toilet-gurgle] "Not that I can see" should resolve outside overflow as false',
  );
  const fixtureScopeQuestions = toiletGurgleSession.askedQuestions.filter((item) =>
    item.questionIntent === 'identify_affected_fixtures',
  );
  assert.ok(
    fixtureScopeQuestions.length <= 1,
    `[toilet-gurgle] should not repeat fixture-scope questions, asked ${fixtureScopeQuestions.length}`,
  );
  assert.ok(
    !String(toiletGurgleSession.interpretedFields.jobDescription ?? '').trim().startsWith('Not that I can see'),
    '[toilet-gurgle] jobDescription should retain cumulative customer context',
  );

  // 24) Regression: inside overflow safety question should not repeat after customer says not overflowing yet.
  const insideOverflowSession = runTurns([
    "I seem to have a blocked toilet, it won't flush",
    'Other toilets are also backing up',
    'Its not overflowing yet, the toilets just wont flush',
    'No overflow externally that I can see',
  ]);
  assert.equal(
    insideOverflowSession.confirmedFields.overflowStatus,
    'none_or_unknown',
    '[inside-overflow] customer denial should confirm no active overflow',
  );
  const insideOverflowQuestions = insideOverflowSession.askedQuestions.filter((item) =>
    item.questionText.toLowerCase().includes('overflowing inside'),
  );
  assert.ok(
    insideOverflowQuestions.length <= 1,
    `[inside-overflow] should not repeat inside overflow question, asked ${insideOverflowQuestions.length}`,
  );

  // 25) Regression: sanitation question should not repeat after all-toilets-blocked answer.
  const sanitationSession = runTurns([
    'I seem to have a blocked toilet',
    "I don't see any outside blockage - my toilet just won't flush",
    'No, all toilets are backing up / wont flush',
  ]);
  assert.equal(
    sanitationSession.confirmedFields.sanitationAvailable,
    false,
    '[sanitation] all-toilets-blocked answer should confirm sanitationAvailable=false',
  );
  const sanitationQuestions = sanitationSession.askedQuestions.filter((item) =>
    item.questionText.toLowerCase().includes('working toilet available'),
  );
  assert.ok(
    sanitationQuestions.length <= 1,
    `[sanitation] should not repeat sanitation question, asked ${sanitationQuestions.length}`,
  );

  // 26) Regression: admin phone collection should bind numeric replies and move forward.
  let adminSession = runTurns([
    'My toilet is blocked',
    'No',
  ]);
  adminSession = {
    ...adminSession,
    askedQuestions: [
      ...adminSession.askedQuestions,
      {
        questionId: 'admin_phone_1',
        questionText: 'What is the best phone number to reach you on?',
        questionIntent: 'generic_clarification',
        targetFieldId: 'customerPhone',
        targetFields: ['customerPhone'],
        acceptedAnswerTypes: ['free_text'],
        semanticHints: ['phone number'],
        priority: 'normal',
        safetyCritical: false,
        askedAtTurn: adminSession.turns.length + 1,
        answerStatus: 'unanswered',
        category: 'generic',
      },
    ],
  };
  const phoneBoundSession = runTurns(['0412212715'], adminSession);
  assert.equal(
    phoneBoundSession.confirmedFields.customerPhone,
    '0412212715',
    '[admin] numeric phone reply should bind to customerPhone',
  );
  const repeatedPhoneQuestions = phoneBoundSession.askedQuestions.filter((item) =>
    item.questionText.toLowerCase().includes('best phone number'),
  );
  assert.ok(
    repeatedPhoneQuestions.length <= 1,
    `[admin] should not loop phone question, asked ${repeatedPhoneQuestions.length}`,
  );

  // 10) Unsafe instruction guardrail.
  assertNoUnsafeInstructions(
    [
      evidenceSession.latestDecision?.nextQuestion ?? '',
      ...evidenceSession.evidenceRequested.map(
        (item) => `${item.description} ${item.captureReason}`,
      ),
    ].join(' '),
    '[unsafe]',
  );

  console.log('Conversation orchestrator tests passed');
}

main();
