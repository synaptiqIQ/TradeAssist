import { plumbingKnowledgeChunks } from '@/data/knowledgeStore/plumbingKnowledgeChunks';
import { ReasoningDecision } from '@/types/hypothesis';
import {
  KnowledgeRetrievalMode,
  KnowledgeSearchQuery,
  KnowledgeSearchResult,
} from '@/types/knowledgeRetrieval';

import {
  getOrCreateKnowledgeIndex,
} from './vectorKnowledgeIndex';

export interface RetrieveKnowledgeParams {
  customerMessage: string;
  conversationHistory: string[];
  currentKnownFacts: Record<string, string | boolean>;
  currentReasoningDecision?: ReasoningDecision;
  topHypotheses: string[];
  businessTypeId: 'plumber' | 'electrician' | 'landscaper';
  scenarioId: string;
  retrievalMode?: KnowledgeRetrievalMode;
  previousQuestionIntent?: string;
  missingField?: string;
}

export interface RetrieveKnowledgeResponse {
  results: KnowledgeSearchResult[];
  mode: KnowledgeRetrievalMode;
  filtersUsed: Record<string, string | string[] | boolean | undefined>;
  queryText: string;
  askedWhy: boolean;
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isWhyQuestion(text: string): boolean {
  const normalized = normalizeText(text);
  return [
    'why',
    'why does that matter',
    'what do you need that for',
    'why are you asking',
    'already told you',
    'i dont know',
    "i don't know",
  ].some((pattern) => normalized.includes(pattern));
}

function inferScenario(params: RetrieveKnowledgeParams): KnowledgeSearchQuery['scenario'] {
  if (params.scenarioId.includes('burst') || params.topHypotheses.some((h) => h.includes('burst') || h.includes('hot_water'))) {
    return 'burst_pipe';
  }
  if (
    params.scenarioId.includes('drain') ||
    params.topHypotheses.some((h) => h.includes('drain') || h.includes('sewer') || h.includes('septic'))
  ) {
    return 'blocked_drain';
  }
  return 'unknown';
}

function inferTagBoosts(params: RetrieveKnowledgeParams): string[] {
  const message = normalizeText(params.customerMessage);
  const tags: string[] = [];
  if (message.includes('gully') || message.includes('outside drain')) tags.push('outside-gully');
  if (message.includes('sewage') || message.includes('dirty water')) tags.push('sewage');
  if (message.includes('rain') || message.includes('storm')) tags.push('rain-linked');
  if (message.includes('grease trap') || message.includes('commercial kitchen')) tags.push('grease-trap');
  if (message.includes('septic') || message.includes('soggy')) tags.push('septic');
  if (message.includes('switchboard') || message.includes('power')) tags.push('electrical');
  if (message.includes('meter') && message.includes('spinning')) tags.push('meter-spinning');
  if (message.includes('hot water unit')) tags.push('hot-water');
  return tags;
}

function buildQueryText(params: RetrieveKnowledgeParams, askedWhy: boolean): string {
  const prioritizedFacts = [
    'issueType',
    'overflowStatus',
    'outsideOverflowActive',
    'outsideOverflowType',
    'sewageOdor',
    'rainLinked',
    'crossFixtureBackflow',
    'affectedFixtureCount',
    'utilityMainSuspected',
    'electricalProximity',
    'waterNearElectricals',
    'sewerServiceType',
  ]
    .map((key) => ({ key, value: params.currentKnownFacts[key] }))
    .filter(
      (item) =>
        item.value !== undefined &&
        item.value !== '' &&
        item.value !== false &&
        item.key.startsWith('inferred_') === false,
    )
    .map((item) => `${item.key}=${String(item.value)}`);
  const lastMessages = params.conversationHistory
    .map((message) => message.replace(/^Customer:\s*/i, '').replace(/^Assistant:\s*/i, ''))
    .filter(Boolean)
    .slice(-2);
  const topHypotheses = params.topHypotheses.slice(0, 4).join(', ');
  const goals = [
    params.missingField ? `need clarify ${params.missingField}` : '',
    topHypotheses ? `distinguish ${topHypotheses}` : '',
    askedWhy ? `explain why this question matters to triage and safety` : '',
  ]
    .filter(Boolean)
    .join('. ');
  return [
    `Customer issue: ${params.customerMessage}`,
    lastMessages.length > 0 ? `Recent context: ${lastMessages.join(' | ')}` : '',
    prioritizedFacts.length > 0 ? `Known facts: ${prioritizedFacts.join('; ')}` : '',
    goals ? `Retrieval goal: ${goals}` : '',
  ]
    .filter(Boolean)
    .join('. ');
}

export function retrieveKnowledgeForConversation(
  params: RetrieveKnowledgeParams,
): RetrieveKnowledgeResponse {
  const index = getOrCreateKnowledgeIndex();
  index.upsertChunks(plumbingKnowledgeChunks);
  const mode = params.retrievalMode ?? 'keyword_mock_hybrid';
  const askedWhy = isWhyQuestion(params.customerMessage);
  const queryText = buildQueryText(params, askedWhy);
  const scenario = inferScenario(params);
  const tags = inferTagBoosts(params);
  const query: KnowledgeSearchQuery = {
    queryText,
    trade: params.businessTypeId,
    scenario,
    hypotheses: params.topHypotheses,
    tags,
    topK: 8,
    contentKinds: askedWhy ? ['question', 'hypothesis', 'technical', 'quote_readiness'] : undefined,
  };
  const filtersUsed = {
    trade: query.trade,
    scenario: query.scenario,
    hypotheses: query.hypotheses,
    tags: query.tags,
    safetyOnly: query.safetyOnly,
    contentKinds: query.contentKinds,
  };
  const results = index.hybridSearch(
    query,
    {
      trade: query.trade,
      scenario: query.scenario,
      hypotheses: query.hypotheses,
      tags: query.tags,
      contentKinds: query.contentKinds,
      safetyCritical:
        normalizeText(queryText).includes('switchboard') ||
        normalizeText(queryText).includes('electrical') ||
        normalizeText(queryText).includes('gas'),
    },
    {
      topK: 8,
      mode,
    },
  );
  return {
    results: results.slice(0, 8),
    mode,
    filtersUsed,
    queryText,
    askedWhy,
  };
}
