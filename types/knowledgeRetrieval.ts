export type KnowledgeSourceType = 'research_doc' | 'industry_pack' | 'typed_knowledge';

export type KnowledgeTrade = 'plumber' | 'electrician' | 'landscaper';

export type KnowledgeScenario = 'burst_pipe' | 'blocked_drain' | 'unknown';

export type KnowledgeSystem =
  | 'sanitary_drainage'
  | 'stormwater'
  | 'potable_water'
  | 'hot_water'
  | 'onsite_wastewater'
  | 'trade_waste'
  | 'unknown';

export type KnowledgeUrgency = 'low' | 'medium' | 'high' | 'critical';

export type KnowledgeCountryContext = 'AU' | 'US' | 'generic';

export type KnowledgeAudience = 'customer' | 'business' | 'developer';

export type KnowledgeContentKind =
  | 'symptom'
  | 'cause'
  | 'safety'
  | 'evidence'
  | 'question'
  | 'hypothesis'
  | 'technical'
  | 'escalation'
  | 'quote_readiness';

export type KnowledgeRetrievalMode =
  | 'keyword_mock_hybrid'
  | 'vector_ready_placeholder'
  | 'live_vector_disabled_not_configured';

export interface KnowledgeChunkMetadata {
  trade: KnowledgeTrade;
  scenario: KnowledgeScenario;
  system: KnowledgeSystem;
  urgency: KnowledgeUrgency;
  countryContext: KnowledgeCountryContext;
  audience: KnowledgeAudience;
  contentKind: KnowledgeContentKind;
}

export interface KnowledgeChunk {
  chunkId: string;
  sourceDocument: string;
  sourceType: KnowledgeSourceType;
  trade: KnowledgeTrade;
  scenario: KnowledgeScenario;
  section: string;
  title: string;
  content: string;
  tags: string[];
  safetyCritical: boolean;
  jurisdiction: KnowledgeCountryContext;
  systems: KnowledgeSystem[];
  hypotheses: string[];
  quoteReadinessFields: string[];
  evidenceTypes: string[];
  customerLanguagePatterns: string[];
  embeddingText: string;
  metadata: KnowledgeChunkMetadata;
}

export interface KnowledgeSearchQuery {
  queryText: string;
  trade?: KnowledgeTrade;
  scenario?: KnowledgeScenario;
  topK?: number;
  hypotheses?: string[];
  tags?: string[];
  safetyOnly?: boolean;
  countryContext?: KnowledgeCountryContext;
  contentKinds?: KnowledgeContentKind[];
}

export interface KnowledgeSearchResult {
  chunk: KnowledgeChunk;
  score: number;
  relevanceReason: string;
  matchedTerms: string[];
  mode: KnowledgeRetrievalMode;
}
