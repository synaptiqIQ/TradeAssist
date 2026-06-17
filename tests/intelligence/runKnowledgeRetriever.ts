import { strict as assert } from 'node:assert';

import { retrieveKnowledgeForConversation } from '@/data/intelligence/knowledgeRetriever';

function getTopChunkIds(message: string, extra?: Partial<Parameters<typeof retrieveKnowledgeForConversation>[0]>) {
  const result = retrieveKnowledgeForConversation({
    customerMessage: message,
    conversationHistory: [message],
    currentKnownFacts: {},
    currentReasoningDecision: undefined,
    topHypotheses: [],
    businessTypeId: 'plumber',
    scenarioId: 'dev_conversation',
    ...extra,
  });
  return result.results.map((item) => item.chunk.chunkId);
}

function main() {
  // blocked drain outside -> outside gully/overflow chunks
  {
    const chunkIds = getTopChunkIds('Blocked drain outside gully overflowing');
    assert.ok(
      chunkIds.some((id) => id.includes('outside_gully_overflow')),
      '[outside] expected outside gully overflow retrieval',
    );
  }

  // sewage smell -> sanitary overflow chunks
  {
    const chunkIds = getTopChunkIds('It smells like sewage and dirty wastewater');
    assert.ok(
      chunkIds.some((id) => id.includes('sewage_vs_stormwater')),
      '[sewage] expected sewage-vs-stormwater retrieval',
    );
  }

  // clear rainwater -> stormwater chunks
  {
    const response = retrieveKnowledgeForConversation({
      customerMessage: "It's clear rainwater and no smell",
      conversationHistory: ['Blocked drain outside', "It's clear rainwater and no smell"],
      currentKnownFacts: { outsideOverflowType: 'clear_rainwater_or_stormwater' },
      currentReasoningDecision: undefined,
      topHypotheses: ['stormwater_inflow_or_wet_weather_surcharge'],
      businessTypeId: 'plumber',
      scenarioId: 'blocked_drain',
    });
    assert.ok(
      response.results.some((item) => item.chunk.chunkId.includes('rain_linked_surcharge')),
      '[rainwater] expected rain-linked surcharge retrieval',
    );
  }

  // commercial kitchen + grease trap
  {
    const chunkIds = getTopChunkIds('Commercial kitchen floor drain backing up and grease trap alarm on');
    assert.ok(
      chunkIds.some((id) => id.includes('commercial_grease_trap')),
      '[commercial] expected grease trap retrieval',
    );
  }

  // septic + soggy yard
  {
    const chunkIds = getTopChunkIds('Septic tank alarm and soggy yard near trenches');
    assert.ok(
      chunkIds.some((id) => id.includes('septic_failure')),
      '[septic] expected septic retrieval',
    );
  }

  // switchboard safety
  {
    const chunkIds = getTopChunkIds('Sewage near switchboard and power points');
    assert.ok(
      chunkIds.some((id) => id.includes('safety_sewage_electrical')),
      '[safety] expected sewage/electrical safety retrieval',
    );
  }

  // why does that matter?
  {
    const response = retrieveKnowledgeForConversation({
      customerMessage: 'Why does that matter?',
      conversationHistory: ['Blocked drain outside'],
      currentKnownFacts: { issueType: 'ambiguous_drainage_issue' },
      currentReasoningDecision: undefined,
      topHypotheses: ['main_sewer_blockage', 'local_fixture_blockage'],
      businessTypeId: 'plumber',
      scenarioId: 'blocked_drain',
      previousQuestionIntent: 'identify_affected_fixtures',
      missingField: 'affectedFixtureScope',
    });
    assert.equal(response.askedWhy, true, '[why] should detect why-question intent');
    assert.ok(
      response.results.some((item) => item.chunk.chunkId.includes('why_fixture_scope')),
      '[why] expected explanatory why-fixture-scope chunk retrieval',
    );
  }

  // wet driveway + meter spinning
  {
    const chunkIds = getTopChunkIds('Wet patch in driveway and meter keeps spinning with taps off');
    assert.ok(
      chunkIds.some((id) => id.includes('meter_spinning')) ||
        chunkIds.some((id) => id.includes('underground_leak_vs_irrigation')),
      '[meter] expected underground potable leak retrieval',
    );
  }

  // hot water unit leaking
  {
    const chunkIds = getTopChunkIds('Hot water unit leaking outside near relief valve');
    assert.ok(
      chunkIds.some((id) => id.includes('hot_water_unit_valve')),
      '[hot-water] expected hot water equipment retrieval',
    );
  }

  // smell-only complaint -> master smell-only chunks
  {
    const chunkIds = getTopChunkIds('Bathroom smells like sewer but nothing is blocked');
    assert.ok(
      chunkIds.some((id) => id.includes('master_smell_only')) ||
        chunkIds.some((id) => id.includes('master_worked_example_smell_only')),
      '[smell-only] expected research master smell-only retrieval',
    );
  }

  // cross-fixture backflow -> master worked example
  {
    const chunkIds = getTopChunkIds(
      'When we flush the toilet water comes up in the shower and laundry gurgles',
    );
    assert.ok(
      chunkIds.some((id) => id.includes('master_worked_example_cross_fixture')) ||
        chunkIds.some((id) => id.includes('master_q_cross_fixture_backflow')),
      '[cross-fixture] expected research master cross-fixture retrieval',
    );
  }

  // commercial grease trap alarm -> master worked example
  {
    const chunkIds = getTopChunkIds(
      'Commercial kitchen floor drain backing up and grease trap alarm is on',
    );
    assert.ok(
      chunkIds.some((id) => id.includes('master_worked_example_commercial_grease')) ||
        chunkIds.some((id) => id.includes('commercial_grease_trap')),
      '[commercial-master] expected research master commercial retrieval',
    );
  }

  console.log('Knowledge retriever tests passed');
}

main();
