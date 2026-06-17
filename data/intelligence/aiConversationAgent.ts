import { AiConversationAgentOutput } from '@/types/aiConversation';

import {
  ConversationLlmProvider,
  GenerateConversationTurnRequest,
  LiveApiLlmProvider,
  LlmConversationMode,
  MockLlmProvider,
} from './llmProvider';

function createProvider(mode: LlmConversationMode): ConversationLlmProvider {
  if (mode === 'ai_live') return new LiveApiLlmProvider();
  if (mode === 'ai_mock') return new MockLlmProvider();
  return new MockLlmProvider();
}

export async function generateAiConversationTurn(params: {
  mode: LlmConversationMode;
  input: GenerateConversationTurnRequest;
}): Promise<AiConversationAgentOutput> {
  const provider = createProvider(params.mode);
  return provider.generateStructuredConversationTurn(params.input);
}
