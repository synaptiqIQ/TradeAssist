import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Divider, Text, TextInput } from 'react-native-paper';

import {
  BUSINESS_INTELLIGENCE_BY_ID,
  createConversationSession,
  runConversationOrchestrator,
  runConversationOrchestratorWithAi,
} from '@/data/intelligence';
import { ConversationSession, IndustryId } from '@/types';
import {
  KnowledgeAudience,
  KnowledgeRetrievalMode,
  KnowledgeSearchResult,
} from '@/types/knowledgeRetrieval';
import { LlmConversationMode } from '@/data/intelligence/llmProvider';

type KnowledgeChunkUsed = {
  chunkId: string;
  title: string;
  audience: KnowledgeAudience;
  contentKind: string;
  reason: string;
};

type StructuredLeadPayload = {
  customerSummary?: string;
  plumberSummary?: string;
  knowledgeChunksUsed?: KnowledgeChunkUsed[];
};

function getStructuredLeadPayload(
  payload: Record<string, unknown> | undefined,
): StructuredLeadPayload | undefined {
  if (!payload) return undefined;
  return payload as StructuredLeadPayload;
}

function filterRetrievedByAudience(
  results: KnowledgeSearchResult[],
  audience: KnowledgeAudience,
) {
  return results.filter((item) => item.chunk.metadata.audience === audience);
}

function AttributionChunkList({
  title,
  chunks,
  emptyMessage,
}: {
  title: string;
  chunks: Array<{
    key: string;
    chunkId: string;
    title: string;
    reason?: string;
    content: string;
    score?: number;
    contentKind?: string;
  }>;
  emptyMessage: string;
}) {
  return (
    <>
      <Text variant="titleSmall" style={styles.attributionSectionTitle}>
        {title}
      </Text>
      {chunks.length === 0 ? (
        <Text style={styles.line}>{emptyMessage}</Text>
      ) : (
        chunks.map((chunk) => (
          <View key={chunk.key} style={styles.attributionChunk}>
            <Text style={styles.line}>
              {chunk.chunkId}
              {chunk.score !== undefined ? ` (${chunk.score.toFixed(1)})` : ''}
              {chunk.contentKind ? ` · ${chunk.contentKind}` : ''}
            </Text>
            <Text style={styles.line}>Title: {chunk.title}</Text>
            {chunk.reason ? <Text style={styles.line}>Reason: {chunk.reason}</Text> : null}
            <Text style={styles.line}>Snippet: {chunk.content}</Text>
          </View>
        ))
      )}
    </>
  );
}

type SampleScript = {
  id: string;
  title: string;
  businessTypeId: IndustryId;
  turns: string[];
};

const SAMPLE_SCRIPTS: SampleScript[] = [
  {
    id: 'A',
    title: 'Vague blocked drain to main sewer',
    businessTypeId: 'plumber',
    turns: [
      'Blocked drain outside.',
      'It smells like sewage and the toilet is gurgling.',
      'Yes, the outside gully is overflowing too.',
    ],
  },
  {
    id: 'B',
    title: 'Single toilet becomes multi-fixture',
    businessTypeId: 'plumber',
    turns: ['Toilet blocked.', 'Actually the shower is backing up too.'],
  },
  {
    id: 'C',
    title: 'Rain-linked ambiguity',
    businessTypeId: 'plumber',
    turns: [
      'Outside gully overflows after rain.',
      'It smells like sewage.',
      'No internal drains are backing up.',
    ],
  },
  {
    id: 'D',
    title: 'Safety override',
    businessTypeId: 'plumber',
    turns: ['Sewage is backing up inside.', 'It is near the switchboard.'],
  },
  {
    id: 'E',
    title: 'Burst pipe correction',
    businessTypeId: 'plumber',
    turns: ['I think a pipe burst outside.', 'Actually it is dirty water coming out of the gully.'],
  },
  {
    id: 'F',
    title: 'Burst pipe underground ambiguity',
    businessTypeId: 'plumber',
    turns: [
      'Wet patch in driveway.',
      'The water meter keeps moving with all taps off.',
      'It only happens after the irrigation runs.',
    ],
  },
  {
    id: 'G',
    title: 'Hot water equipment leak',
    businessTypeId: 'plumber',
    turns: ['Hot water unit is leaking outside.', 'Hot water is still working.'],
  },
  {
    id: 'H',
    title: 'Vague unresolved case',
    businessTypeId: 'plumber',
    turns: ['Pipe problem outside.', 'Not sure, just wet near the garden.'],
  },
];

function formatValue(value: string | boolean | undefined) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value ?? 'Not set';
}

export default function ConversationPlaygroundScreen() {
  const [businessTypeId, setBusinessTypeId] = useState<IndustryId>('plumber');
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);
  const [scriptCursor, setScriptCursor] = useState(0);
  const [inputMessage, setInputMessage] = useState('');
  const [retrievalMode, setRetrievalMode] = useState<KnowledgeRetrievalMode>('keyword_mock_hybrid');
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [conversationMode, setConversationMode] = useState<LlmConversationMode>('deterministic_only');
  const [aiDebugError, setAiDebugError] = useState<string | null>(null);
  const [lastAiUsed, setLastAiUsed] = useState(false);
  const [session, setSession] = useState<ConversationSession>(() =>
    createConversationSession({ businessTypeId: 'plumber', scenarioId: 'dev_conversation' }),
  );

  const activeScript = useMemo(
    () => SAMPLE_SCRIPTS.find((script) => script.id === activeScriptId) ?? null,
    [activeScriptId],
  );

  const config = BUSINESS_INTELLIGENCE_BY_ID[businessTypeId];
  const latestDecision = session.latestDecision;
  const structuredLeadPayload = getStructuredLeadPayload(latestDecision?.structuredLeadPayload);
  const retrievedKnowledge = latestDecision?.retrievedKnowledge ?? [];
  const customerRetrieved = filterRetrievedByAudience(retrievedKnowledge, 'customer');
  const businessRetrieved = filterRetrievedByAudience(retrievedKnowledge, 'business');
  const payloadChunksUsed = structuredLeadPayload?.knowledgeChunksUsed ?? [];
  const payloadChunkIds = new Set(payloadChunksUsed.map((item) => item.chunkId));
  const customerPayloadChunks = payloadChunksUsed.filter((item) => item.audience === 'customer');
  const plumberPayloadChunks = payloadChunksUsed.filter((item) => item.audience === 'business');
  const customerSummary =
    structuredLeadPayload?.customerSummary ?? latestDecision?.customerFinalMessage;
  const plumberSummary = structuredLeadPayload?.plumberSummary;

  const resetConversation = (nextBusinessTypeId = businessTypeId) => {
    setSession(
      createConversationSession({
        businessTypeId: nextBusinessTypeId,
        scenarioId: activeScript ? `script_${activeScript.id}` : 'dev_conversation',
      }),
    );
    setScriptCursor(0);
    setInputMessage('');
  };

  const sendMessage = async (message: string) => {
    if (!message.trim()) return;
    setAiDebugError(null);
    if (conversationMode === 'deterministic_only') {
      const result = runConversationOrchestrator({
        existingSession: session,
        latestCustomerMessage: message.trim(),
        businessTypeId,
        retrievalMode,
      });
      setSession(result.session);
      setLastAiUsed(false);
      setInputMessage('');
      return;
    }
    const result = await runConversationOrchestratorWithAi({
      existingSession: session,
      latestCustomerMessage: message.trim(),
      businessTypeId,
      retrievalMode,
      mode: conversationMode,
    });
    setSession(result.session);
    setLastAiUsed(result.aiUsed);
    if (result.aiError) {
      setAiDebugError(result.aiError);
    }
    setInputMessage('');
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="headlineSmall" style={styles.title}>
        Developer Conversation Playground
      </Text>
      <Text variant="bodySmall" style={styles.subtle}>
        Multi-turn deterministic intake orchestration test harness.
      </Text>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        Business Type
      </Text>
      <View style={styles.chips}>
        {(['plumber', 'electrician', 'landscaper'] as IndustryId[]).map((option) => (
          <Chip
            key={option}
            selected={businessTypeId === option}
            onPress={() => {
              setBusinessTypeId(option);
              setActiveScriptId(null);
              resetConversation(option);
            }}>
            {option}
          </Chip>
        ))}
      </View>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        Sample Multi-Turn Scripts
      </Text>
      <View style={styles.chips}>
        {SAMPLE_SCRIPTS.filter((script) => script.businessTypeId === businessTypeId).map((script) => (
          <Chip
            key={script.id}
            selected={activeScriptId === script.id}
            onPress={() => {
              setActiveScriptId(script.id);
              setScriptCursor(0);
              setBusinessTypeId(script.businessTypeId);
              setSession(
                createConversationSession({
                  businessTypeId: script.businessTypeId,
                  scenarioId: `script_${script.id}`,
                }),
              );
            }}>
            {script.id}: {script.title}
          </Chip>
        ))}
      </View>
      {activeScript ? (
        <View style={styles.scriptActions}>
          <Button
            mode="outlined"
            onPress={() => {
              if (!activeScript.turns[scriptCursor]) return;
              void sendMessage(activeScript.turns[scriptCursor]);
              setScriptCursor((prev) => prev + 1);
            }}
            disabled={scriptCursor >= activeScript.turns.length}>
            Send Next Scripted Turn
          </Button>
          <Text style={styles.line}>
            Script progress: {scriptCursor}/{activeScript.turns.length}
          </Text>
        </View>
      ) : null}

      <Text variant="titleSmall" style={styles.sectionTitle}>
        Conversation Mode
      </Text>
      <View style={styles.chips}>
        {(['deterministic_only', 'ai_live', 'ai_mock'] as LlmConversationMode[]).map((mode) => (
          <Chip
            key={mode}
            selected={conversationMode === mode}
            onPress={() => setConversationMode(mode)}>
            {mode}
          </Chip>
        ))}
      </View>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        Retrieval Mode
      </Text>
      <View style={styles.chips}>
        {(
          [
            'keyword_mock_hybrid',
            'vector_ready_placeholder',
            'live_vector_disabled_not_configured',
          ] as KnowledgeRetrievalMode[]
        ).map((mode) => (
          <Chip key={mode} selected={retrievalMode === mode} onPress={() => setRetrievalMode(mode)}>
            {mode}
          </Chip>
        ))}
      </View>

      <TextInput
        mode="outlined"
        label="Customer message"
        value={inputMessage}
        onChangeText={setInputMessage}
        multiline
        numberOfLines={4}
        style={styles.input}
      />
      <View style={styles.actions}>
        <Button
          mode="contained"
          onPress={() => {
            void sendMessage(inputMessage);
          }}
          disabled={!inputMessage.trim()}>
          Send
        </Button>
        <Button
          mode="outlined"
          onPress={() => resetConversation()}>
          Reset Conversation
        </Button>
      </View>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Session Status</Text>
          <Text style={styles.line}>Session ID: {session.sessionId}</Text>
          <Text style={styles.line}>Scenario: {session.scenarioId}</Text>
          <Text style={styles.line}>Completion: {session.completionStatus}</Text>
          <Text style={styles.line}>
            AI mode used last turn: {lastAiUsed ? 'Yes' : 'No'}
          </Text>
          <Text style={styles.line}>
            AI debug error: {aiDebugError ?? 'None'}
          </Text>
          <Text style={styles.line}>Suggested action: {session.suggestedBusinessAction}</Text>
          <Text style={styles.line}>
            Assistant next question: {latestDecision?.nextQuestion ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Final assistant message: {latestDecision?.finalAssistantMessage ?? 'n/a'}
          </Text>
          <Text style={styles.line}>Finalised: {latestDecision?.isFinalised ? 'Yes' : 'No'}</Text>
          <Text style={styles.line}>
            Technical qualification: {latestDecision?.technicalQualificationStatus ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Admin qualification: {latestDecision?.adminQualificationStatus ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Overall lead status: {latestDecision?.overallLeadStatus ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Finalisation reason: {latestDecision?.finalisationReason ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Question source: {latestDecision?.reasoningDecision.recommendedQuestionSource ?? 'n/a'}
          </Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Conversation History</Text>
          {session.turns.length === 0 ? (
            <Text style={styles.line}>No turns yet.</Text>
          ) : (
            session.turns.map((turn) => (
              <View key={`turn-${turn.turnNumber}`} style={styles.turnBlock}>
                <Text style={styles.line}>Turn {turn.turnNumber}</Text>
                <Text style={styles.line}>Customer: {turn.customerMessage}</Text>
                <Text style={styles.line}>Assistant: {turn.assistantQuestion ?? 'n/a'}</Text>
                {turn.notes.map((note) => (
                  <Text key={note} style={styles.line}>
                    Note: {note}
                  </Text>
                ))}
                <Divider style={styles.divider} />
              </View>
            ))
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Knowledge Retrieval Debug</Text>
          <Text style={styles.line}>Mode: {latestDecision?.retrievalMode ?? retrievalMode}</Text>
          <Text style={styles.line}>
            Query: {latestDecision?.retrievalQueryText ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Filters:{' '}
            {latestDecision
              ? JSON.stringify(latestDecision.retrievalFiltersUsed)
              : 'n/a'}
          </Text>
          {(latestDecision?.retrievedKnowledge ?? []).map((result) => (
            <View key={result.chunk.chunkId} style={styles.turnBlock}>
              <Text style={styles.line}>
                - {result.chunk.chunkId} ({result.score.toFixed(1)})
              </Text>
              <Text style={styles.line}>Reason: {result.relevanceReason}</Text>
              <Text style={styles.line}>Snippet: {result.chunk.content}</Text>
            </View>
          ))}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Fact Extraction + Guardrails</Text>
          <Text style={styles.line}>
            Structured facts: {latestDecision?.structuredFactsExtracted.join(' | ') || 'None'}
          </Text>
          <Text style={styles.line}>
            Guardrails: {latestDecision?.guardrailResults.join(' | ') || 'None'}
          </Text>
          <Text style={styles.line}>
            Missing admin fields: {latestDecision?.missingAdminFields.join(' | ') || 'None'}
          </Text>
          <Text style={styles.line}>
            Missing technical fields: {latestDecision?.missingTechnicalFields.join(' | ') || 'None'}
          </Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Knowledge Attribution</Text>
          <Text style={styles.line}>
            Shows which knowledge chunks grounded the customer-facing and plumber-facing
            conclusions for this turn.
          </Text>

          <View style={styles.attributionPanel}>
            <Text variant="titleSmall" style={styles.attributionHeading}>
              Customer-facing summary
            </Text>
            <Text style={styles.line}>{customerSummary ?? 'n/a'}</Text>
            <AttributionChunkList
              title="Customer chunks in lead payload"
              emptyMessage="No customer-audience chunks recorded in lead payload yet."
              chunks={customerPayloadChunks.map((item) => {
                const retrieved = retrievedKnowledge.find(
                  (result) => result.chunk.chunkId === item.chunkId,
                );
                return {
                  key: item.chunkId,
                  chunkId: item.chunkId,
                  title: item.title,
                  reason: item.reason,
                  content: retrieved?.chunk.content ?? 'Chunk content not in current retrieval set.',
                  contentKind: item.contentKind,
                };
              })}
            />
            <AttributionChunkList
              title="Customer-audience chunks retrieved this turn"
              emptyMessage="No customer-audience chunks retrieved this turn."
              chunks={customerRetrieved.slice(0, 3).map((item) => ({
                key: `${item.chunk.chunkId}-retrieved`,
                chunkId: item.chunk.chunkId,
                title: item.chunk.title,
                reason: item.relevanceReason,
                content: item.chunk.content,
                score: item.score,
                contentKind: item.chunk.metadata.contentKind,
              }))}
            />
          </View>

          <View style={[styles.attributionPanel, styles.attributionPanelBusiness]}>
            <Text variant="titleSmall" style={styles.attributionHeading}>
              Plumber-facing summary
            </Text>
            <Text style={styles.line}>{plumberSummary ?? 'n/a'}</Text>
            <AttributionChunkList
              title="Business chunks in lead payload"
              emptyMessage="No business-audience chunks recorded in lead payload yet."
              chunks={plumberPayloadChunks.map((item) => {
                const retrieved = retrievedKnowledge.find(
                  (result) => result.chunk.chunkId === item.chunkId,
                );
                return {
                  key: item.chunkId,
                  chunkId: item.chunkId,
                  title: item.title,
                  reason: item.reason,
                  content: retrieved?.chunk.content ?? 'Chunk content not in current retrieval set.',
                  contentKind: item.contentKind,
                };
              })}
            />
            <AttributionChunkList
              title="Business-audience chunks retrieved this turn"
              emptyMessage="No business-audience chunks retrieved this turn."
              chunks={businessRetrieved.slice(0, 3).map((item) => ({
                key: `${item.chunk.chunkId}-retrieved`,
                chunkId: item.chunk.chunkId,
                title: item.chunk.title,
                reason: item.relevanceReason,
                content: item.chunk.content,
                score: item.score,
                contentKind: item.chunk.metadata.contentKind,
              }))}
            />
          </View>

          <Text variant="titleSmall" style={styles.attributionSectionTitle}>
            All payload-attributed chunks
          </Text>
          {payloadChunksUsed.length === 0 ? (
            <Text style={styles.line}>No chunks recorded in structured lead payload yet.</Text>
          ) : (
            payloadChunksUsed.map((item) => (
              <Text key={item.chunkId} style={styles.line}>
                - {item.chunkId} ({item.audience}/{item.contentKind}) | {item.reason}
                {payloadChunkIds.has(item.chunkId) ? ' | in payload' : ''}
              </Text>
            ))
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Lead Finalisation</Text>
          <Text style={styles.line}>
            Customer final message: {latestDecision?.customerFinalMessage ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Business lead summary: {latestDecision?.businessLeadSummary ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Structured lead payload:{' '}
            {latestDecision?.structuredLeadPayload
              ? JSON.stringify(latestDecision.structuredLeadPayload)
              : 'n/a'}
          </Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">AI Prompt Preview</Text>
          <Button mode="text" onPress={() => setShowPromptPreview((value) => !value)}>
            {showPromptPreview ? 'Hide Prompt Preview' : 'Show Prompt Preview'}
          </Button>
          {showPromptPreview ? (
            <Text style={styles.line}>{latestDecision?.promptPreview ?? 'n/a'}</Text>
          ) : null}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Known Facts</Text>
          {Object.keys(session.interpretedFields).length === 0 ? (
            <Text style={styles.line}>No known facts yet.</Text>
          ) : (
            Object.entries(session.interpretedFields).map(([field, value]) => (
              <Text key={field} style={styles.line}>
                {field}: {formatValue(value)}
              </Text>
            ))
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Current Hypotheses</Text>
          {(session.hypothesisHistory.at(-1)?.evaluatedHypotheses ?? [])
            .slice(0, 5)
            .map((item) => (
              <Text key={item.hypothesisId} style={styles.line}>
                {item.hypothesisName} ({item.confidenceBand}) | net: {item.netScore}
              </Text>
            ))}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Reasoning Decision</Text>
          <Text style={styles.line}>
            Overall classification:{' '}
            {latestDecision?.reasoningDecision.overallIssueClassification ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            System: {latestDecision?.reasoningDecision.overallSystemClassification ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Confidence: {latestDecision?.reasoningDecision.confidenceBand ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Uncertainty: {latestDecision?.reasoningDecision.uncertaintyStatus ?? 'n/a'}
          </Text>
          <Text style={styles.line}>
            Why: {latestDecision?.reasoningDecision.uncertaintyExplanation ?? 'n/a'}
          </Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Asked / Skipped Questions</Text>
          <Text style={styles.line}>Asked count: {session.askedQuestions.length}</Text>
          {session.askedQuestions.slice(-6).map((item) => (
            <Text key={item.questionId} style={styles.line}>
              - [{item.category}] {item.questionText}
              {item.answered ? ' (answered)' : ''}
            </Text>
          ))}
          <Divider style={styles.divider} />
          <Text style={styles.line}>Skipped count: {session.skippedQuestions.length}</Text>
          {session.skippedQuestions.slice(-6).map((item, idx) => (
            <Text key={`${item.questionText}-${idx}`} style={styles.line}>
              - {item.questionText} | reason: {item.reason}
            </Text>
          ))}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Evidence Orchestration</Text>
          <Text style={styles.line}>
            Requested: {session.evidenceRequested.map((item) => item.label).join(' | ') || 'None'}
          </Text>
          <Text style={styles.line}>
            Provided: {session.evidenceProvided.map((item) => item.label).join(' | ') || 'None'}
          </Text>
          <Text style={styles.line}>
            Declined: {session.evidenceDeclined.join(' | ') || 'None'}
          </Text>
          <Text style={styles.line}>
            Still needed:{' '}
            {session.evidenceStillNeeded.map((item) => item.label).join(' | ') || 'None'}
          </Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Config Context</Text>
          <Text style={styles.line}>Business config: {config.displayName}</Text>
          <Text style={styles.line}>
            Common enquiry types: {config.commonEnquiryTypes.join(' | ')}
          </Text>
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 32,
    backgroundColor: '#F5F7FA',
  },
  title: {
    fontWeight: '700',
    color: '#0D7377',
    marginBottom: 4,
  },
  subtle: {
    opacity: 0.7,
    marginBottom: 12,
  },
  sectionTitle: {
    marginTop: 8,
    marginBottom: 6,
    fontWeight: '700',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  input: {
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  scriptActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  card: {
    marginTop: 10,
  },
  line: {
    marginTop: 4,
  },
  turnBlock: {
    marginTop: 6,
  },
  divider: {
    marginTop: 8,
  },
  attributionPanel: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#E8F4F8',
  },
  attributionPanelBusiness: {
    backgroundColor: '#EEF2EA',
  },
  attributionHeading: {
    fontWeight: '700',
    marginBottom: 4,
  },
  attributionSectionTitle: {
    marginTop: 10,
    marginBottom: 4,
    fontWeight: '700',
  },
  attributionChunk: {
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.08)',
  },
});
