import OpenAI from 'openai';

import { AiConversationAgentOutput } from '@/types/aiConversation';

import { aiConversationAgentOutputSchema } from './schema';

interface GenerateStructuredConversationTurnInput {
  systemPrompt: string;
  userPrompt: string;
  model?: string;
}

export class OpenAiConversationProvider {
  private client: OpenAI;
  private model: string;

  constructor(params?: { apiKey?: string; model?: string }) {
    const apiKey = params?.apiKey ?? process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is required for OpenAI live conversation provider.');
    }
    this.client = new OpenAI({ apiKey });
    this.model = params?.model ?? process.env.OPENAI_MODEL ?? 'gpt-4.1-mini';
  }

  async generateStructuredConversationTurn(
    input: GenerateStructuredConversationTurnInput,
  ): Promise<AiConversationAgentOutput> {
    const completion = await this.client.chat.completions.create({
      model: input.model ?? this.model,
      response_format: { type: 'json_object' },
      temperature: 0.2,
      messages: [
        { role: 'system', content: input.systemPrompt },
        { role: 'user', content: input.userPrompt },
      ],
    });
    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new Error('OpenAI returned empty content for structured conversation turn.');
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch (error) {
      throw new Error(
        `OpenAI response was not valid JSON: ${
          error instanceof Error ? error.message : 'unknown parse error'
        }`,
      );
    }
    return aiConversationAgentOutputSchema.parse(parsed);
  }
}
