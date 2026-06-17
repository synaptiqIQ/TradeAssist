import { BusinessIntelligenceConfig, IndustryId } from '@/types/intelligence';

import { electricianIntelligenceConfig } from './electrician';
import {
  buildRequestedEvidence,
  getMissingEvidenceWarnings,
} from './evidencePlanner';
import { generateNextFollowUpQuestion } from './followUpQuestionGenerator';
import { buildReasoningDecision } from './reasoningDecisionEngine';
import {
  createConversationSession,
  runConversationOrchestrator,
  runConversationOrchestratorWithAi,
} from './conversationOrchestrator';
import { retrieveKnowledgeForConversation } from './knowledgeRetriever';
import {
  buildConversationPrompt,
  deriveSafetyConcernsFromReasoning,
} from './conversationPromptBuilder';
import { generateAiConversationTurn } from './aiConversationAgent';
import { validateAiConversationOutput } from './conversationGuardrails';
import {
  evaluateCompletedInteraction,
  countRegistryQuestions,
} from './completedInteractionQuality';
import { landscaperIntelligenceConfig } from './landscaper';
import {
  interpretNaturalLanguageIntake,
  NATURAL_LANGUAGE_INTERPRETATION_EXAMPLES,
} from './naturalLanguageInterpreter';
import { evaluateHypothesisReasoning } from './hypothesisEngine';
import { plumberIntelligenceConfig } from './plumber';

export {
  plumberIntelligenceConfig,
  electricianIntelligenceConfig,
  landscaperIntelligenceConfig,
  interpretNaturalLanguageIntake,
  NATURAL_LANGUAGE_INTERPRETATION_EXAMPLES,
  generateNextFollowUpQuestion,
  buildRequestedEvidence,
  getMissingEvidenceWarnings,
  evaluateHypothesisReasoning,
  buildReasoningDecision,
  createConversationSession,
  runConversationOrchestrator,
  runConversationOrchestratorWithAi,
  retrieveKnowledgeForConversation,
  buildConversationPrompt,
  deriveSafetyConcernsFromReasoning,
  generateAiConversationTurn,
  validateAiConversationOutput,
  evaluateCompletedInteraction,
  countRegistryQuestions,
};

export const BUSINESS_INTELLIGENCE_CONFIGS: BusinessIntelligenceConfig[] = [
  plumberIntelligenceConfig,
  electricianIntelligenceConfig,
 landscaperIntelligenceConfig,
];

export const BUSINESS_INTELLIGENCE_BY_ID: Record<
  IndustryId,
  BusinessIntelligenceConfig
> = BUSINESS_INTELLIGENCE_CONFIGS.reduce(
  (acc, config) => {
    acc[config.businessTypeId] = config;
    return acc;
  },
  {} as Record<IndustryId, BusinessIntelligenceConfig>,
);
