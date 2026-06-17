import {
  KnowledgeChunk,
  KnowledgeRetrievalMode,
  KnowledgeSearchQuery,
  KnowledgeSearchResult,
} from '@/types/knowledgeRetrieval';

interface HybridFilters {
  trade?: KnowledgeSearchQuery['trade'];
  scenario?: KnowledgeSearchQuery['scenario'];
  hypotheses?: string[];
  tags?: string[];
  safetyCritical?: boolean;
  countryContext?: KnowledgeSearchQuery['countryContext'];
  contentKinds?: KnowledgeSearchQuery['contentKinds'];
}

interface SearchOptions {
  topK?: number;
  mode?: KnowledgeRetrievalMode;
}

export interface VectorKnowledgeIndex {
  upsertChunks(chunks: KnowledgeChunk[]): void;
  search(query: KnowledgeSearchQuery, options?: SearchOptions): KnowledgeSearchResult[];
  hybridSearch(
    query: KnowledgeSearchQuery,
    filters: HybridFilters,
    options?: SearchOptions,
  ): KnowledgeSearchResult[];
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1);
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function scoreChunk(
  chunk: KnowledgeChunk,
  queryTokens: string[],
  filters: HybridFilters,
): { score: number; reasons: string[]; matchedTerms: string[] } {
  let score = 0;
  const reasons: string[] = [];
  const matchedTerms: string[] = [];
  const searchableText = `${chunk.title} ${chunk.content} ${chunk.embeddingText} ${chunk.tags.join(' ')}`.toLowerCase();

  queryTokens.forEach((token) => {
    if (searchableText.includes(token)) {
      score += 1.5;
      matchedTerms.push(token);
    }
    if (chunk.tags.some((tag) => tag.toLowerCase().includes(token))) {
      score += 2;
      reasons.push(`Tag match for "${token}"`);
    }
    if (chunk.customerLanguagePatterns.some((pattern) => pattern.toLowerCase().includes(token))) {
      score += 1;
      reasons.push(`Customer-language match for "${token}"`);
    }
  });

  if (filters.trade && chunk.trade === filters.trade) {
    score += 3;
    reasons.push('Trade filter match');
  }
  if (filters.scenario && chunk.scenario === filters.scenario) {
    score += 3;
    reasons.push('Scenario filter match');
  }
  if (filters.countryContext && chunk.jurisdiction === filters.countryContext) {
    score += 1;
    reasons.push('Jurisdiction filter match');
  }
  if (filters.safetyCritical && chunk.safetyCritical) {
    score += 2;
    reasons.push('Safety boost');
  }
  if (filters.tags?.length) {
    const matchedTag = filters.tags.find((tag) =>
      chunk.tags.some((chunkTag) => chunkTag.toLowerCase() === tag.toLowerCase()),
    );
    if (matchedTag) {
      score += 2.5;
      reasons.push(`Exact tag boost (${matchedTag})`);
    }
  }
  if (filters.hypotheses?.length) {
    const matchedHypothesis = filters.hypotheses.find((hypothesis) =>
      chunk.hypotheses.includes(hypothesis),
    );
    if (matchedHypothesis) {
      score += 2.5;
      reasons.push(`Hypothesis boost (${matchedHypothesis})`);
    }
  }
  if (filters.contentKinds?.length) {
    const matchesKind = filters.contentKinds.includes(chunk.metadata.contentKind);
    if (matchesKind) {
      score += 2;
      reasons.push(`Content-kind boost (${chunk.metadata.contentKind})`);
    }
  }
  if (queryTokens.some((token) => ['safety', 'electric', 'switchboard', 'gas'].includes(token)) && chunk.safetyCritical) {
    score += 2;
    reasons.push('Safety-term boost');
  }

  return {
    score,
    reasons: unique(reasons),
    matchedTerms: unique(matchedTerms),
  };
}

export class InMemoryVectorKnowledgeIndex implements VectorKnowledgeIndex {
  private chunks: KnowledgeChunk[] = [];

  upsertChunks(chunks: KnowledgeChunk[]): void {
    const existingById = new Map(this.chunks.map((chunk) => [chunk.chunkId, chunk]));
    chunks.forEach((chunk) => {
      existingById.set(chunk.chunkId, chunk);
    });
    this.chunks = [...existingById.values()];
  }

  search(query: KnowledgeSearchQuery, options?: SearchOptions): KnowledgeSearchResult[] {
    return this.hybridSearch(query, {}, options);
  }

  hybridSearch(
    query: KnowledgeSearchQuery,
    filters: HybridFilters,
    options?: SearchOptions,
  ): KnowledgeSearchResult[] {
    const mode = options?.mode ?? 'keyword_mock_hybrid';
    const topK = options?.topK ?? query.topK ?? 6;
    const queryTokens = tokenize(query.queryText);
    const mergedFilters: HybridFilters = {
      trade: filters.trade ?? query.trade,
      scenario: filters.scenario ?? query.scenario,
      hypotheses: filters.hypotheses ?? query.hypotheses,
      tags: filters.tags ?? query.tags,
      countryContext: filters.countryContext ?? query.countryContext,
      contentKinds: filters.contentKinds ?? query.contentKinds,
      safetyCritical: filters.safetyCritical ?? query.safetyOnly,
    };
    return this.chunks
      .map((chunk) => {
        const scored = scoreChunk(chunk, queryTokens, mergedFilters);
        return {
          chunk,
          score: scored.score,
          relevanceReason: scored.reasons.join('; ') || 'Keyword overlap',
          matchedTerms: scored.matchedTerms,
          mode,
        } satisfies KnowledgeSearchResult;
      })
      .filter((result) => result.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }
}

let singletonIndex: InMemoryVectorKnowledgeIndex | null = null;

export function getOrCreateKnowledgeIndex(): InMemoryVectorKnowledgeIndex {
  if (!singletonIndex) {
    singletonIndex = new InMemoryVectorKnowledgeIndex();
  }
  return singletonIndex;
}
