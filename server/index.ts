import 'dotenv/config';

import cors from 'cors';
import express from 'express';

import { buildConversationPrompt } from '@/data/intelligence/conversationPromptBuilder';
import { KnowledgeSearchResult } from '@/types/knowledgeRetrieval';

import { OpenAiConversationProvider } from './ai/openAiConversationProvider';

const app = express();
const port = Number(process.env.AI_SERVER_PORT ?? 8787);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'synaptiqiq-ai-server' });
});

app.post('/api/conversation-turn', async (req, res) => {
  try {
    const {
      businessTypeId,
      conversationHistory = [],
      latestCustomerMessage = '',
      currentKnownFacts = {},
      currentReasoningDecision,
      currentHypotheses = [],
      retrievedKnowledgeChunks = [],
      previousQuestionsAsked = [],
      evidenceAlreadyRequested = [],
      pendingQuestionText,
      pendingQuestionFieldId,
    } = req.body ?? {};

    if (!latestCustomerMessage || typeof latestCustomerMessage !== 'string') {
      return res.status(400).json({ error: 'latestCustomerMessage is required.' });
    }

    const systemPromptPrefix = [
      'You are SynaptiqIQ Assist, an AI office manager for a plumbing business.',
      'Your job is to qualify customer enquiries naturally and safely.',
      'You are not diagnosing definitively. You are gathering enough information for prioritisation and follow-up.',
      'Style rules:',
      '- sound natural, helpful, and human',
      '- do not sound like a scripted form',
      '- answer the customer question if they asked one',
      '- ask one main question at a time',
      '- explain briefly why the question matters when useful',
      '- do not repeat information already given',
      '- handle typos and partial answers',
      '- if information is sufficient, set readyToFinalize=true and provide finalResponse',
      'Safety rules:',
      '- no DIY instructions',
      '- do not ask customer to touch wastewater',
      '- do not ask customer to open pits/covers/manholes/ORG/cleanouts',
      '- do not ask customer to enter confined spaces',
      '- if sewage near electrics, treat as safety critical',
      '- if sewage indoors/no sanitation/public contamination risk, escalate',
      '- use conversation history and known facts to avoid re-asking resolved intents',
      'Return valid JSON only using the structured contract provided in prompt.',
    ].join('\n');

    const promptPayload = buildConversationPrompt({
      retrievedKnowledge: retrievedKnowledgeChunks as KnowledgeSearchResult[],
      knownFacts: currentKnownFacts,
      unknownFields: [],
      topHypotheses: currentHypotheses,
      safetyConcerns:
        currentReasoningDecision?.safetyPriority === true ? ['safety_priority'] : [],
      previousQuestions: previousQuestionsAsked,
      latestCustomerMessage,
      pendingQuestionText,
      pendingQuestionFieldId,
    });
    const provider = new OpenAiConversationProvider();
    const output = await provider.generateStructuredConversationTurn({
      systemPrompt: `${systemPromptPrefix}\n\n${promptPayload.systemPrompt}`,
      userPrompt: [
        promptPayload.userPrompt,
        `Business type: ${businessTypeId ?? 'unknown'}`,
        `Conversation history: ${conversationHistory.join('\n')}`,
        `Evidence already requested: ${evidenceAlreadyRequested.join(', ')}`,
      ].join('\n\n'),
    });

    return res.json({
      output,
      debug: {
        model: process.env.OPENAI_MODEL ?? 'gpt-4.1-mini',
        promptPreview: promptPayload.fullPromptPreview,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown server error';
    return res.status(500).json({
      error: message,
      hint:
        message.includes('OPENAI_API_KEY')
          ? 'Set OPENAI_API_KEY in environment before using AI live mode.'
          : undefined,
    });
  }
});

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`[synaptiqiq-ai-server] listening on http://localhost:${port}`);
});
