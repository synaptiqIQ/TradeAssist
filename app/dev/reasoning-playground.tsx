import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Divider, Text, TextInput } from 'react-native-paper';

import {
  buildRequestedEvidence,
  BUSINESS_INTELLIGENCE_BY_ID,
  buildReasoningDecision,
  generateNextFollowUpQuestion,
  interpretNaturalLanguageIntake,
} from '@/data/intelligence';
import {
  buildQualifiedSummaryFromConfig,
  evaluateQuoteReadinessFailures,
  evaluateUrgencyFromConfig,
  getMissingRequiredFieldIds,
  getMissingRequiredFields,
} from '@/data/intelligence/engine';
import { burstPipesKnowledgePack } from '@/data/industryKnowledge/plumbing/BURST_PIPES';
import { blockedDrainsKnowledgePack } from '@/data/industryKnowledge/plumbing/BLOCKED_DRAINS';
import { IndustryId } from '@/types/intelligence';

const SAMPLE_SCENARIOS = [
  'Toilet blocked since this morning; sinks are fine.',
  'When we flush the toilet, water comes up in the shower and the laundry floor waste gurgles.',
  'Outside gully overflows only after heavy rain.',
  'The bathroom smells like sewer but nothing is blocked.',
  'Commercial kitchen floor drain is backing up and the grease trap alarm is on.',
  'Septic tank is backing up and the yard is soggy near the trenches.',
  'Sewage is backing up inside and it is near the switchboard.',
  'Blocked drain outside.',
];

const ACTION_LABELS: Record<string, string> = {
  accept: 'Call customer',
  reject: 'Escalate urgently',
  follow_up: 'Send quote follow-up',
  book_site_visit: 'Book inspection',
  request_more_info: 'Request photos',
};

function readableValue(value: string | boolean | undefined) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value ?? 'Not set';
}

export default function ReasoningPlaygroundScreen() {
  const [trade, setTrade] = useState<IndustryId>('plumber');
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const config = useMemo(() => BUSINESS_INTELLIGENCE_BY_ID[trade], [trade]);
  const result = useMemo(() => {
    if (!submitted || !description.trim()) return null;
    const interpretation = interpretNaturalLanguageIntake({
      businessTypeId: trade,
      freeTextDescription: description.trim(),
    });
    const urgency = evaluateUrgencyFromConfig(config, interpretation.interpretedFields);
    const missingRequired = getMissingRequiredFields(config, interpretation.interpretedFields);
    const missingFieldIds = getMissingRequiredFieldIds(config, interpretation.interpretedFields);
    const quoteReadinessFailures = evaluateQuoteReadinessFailures(
      config,
      interpretation.interpretedFields,
    );
    const nextBestQuestion = generateNextFollowUpQuestion({
      businessTypeId: trade,
      inferredEnquiryType: interpretation.inferredEnquiryType,
      interpretedFields: interpretation.interpretedFields,
      missingInformation: interpretation.missingInformation,
      missingFieldIds,
      urgencyLevel: interpretation.inferredUrgency ?? urgency.label,
      config,
      confidenceBand: interpretation.confidenceBand,
      ambiguityNotes: interpretation.ambiguityNotes,
      contradictionSignals: interpretation.contradictionSignals,
    });
    const evidence = buildRequestedEvidence({
      config,
      issueType: interpretation.inferredEnquiryType,
      interpretedFields: interpretation.interpretedFields,
    });
    const decision = buildReasoningDecision({
      interpretation,
      followUpQuestion: nextBestQuestion,
      evidencePlan: evidence,
      quoteReadinessFailures,
    });
    const summary = buildQualifiedSummaryFromConfig({
      config,
      answers: interpretation.interpretedFields,
      quoteReadinessFailures,
      hypothesisReasoning: interpretation.hypothesisReasoning,
      reasoningDecision: decision,
    });
    const safetyFlags = [
      interpretation.interpretedFields.waterNearElectricals === true
        ? 'Water near electricity'
        : null,
      interpretation.interpretedFields.sewageOverflow === true
        ? 'Sewage exposure risk'
        : null,
      interpretation.interpretedFields.gasSmellNow === true
        ? 'Gas smell/proximity risk'
        : null,
      interpretation.interpretedFields.floodingNow === true
        ? 'Uncontrolled flooding'
        : null,
      interpretation.interpretedFields.excavationRisk === true
        ? 'Underground/excavation risk'
        : null,
      interpretation.interpretedFields.structuralRisk === true
        ? 'Structural/subfloor risk'
        : null,
    ].filter(Boolean) as string[];
    const inferredRisks = safetyFlags.length
      ? safetyFlags
      : ['No explicit high-risk safety flags detected'];
    const knownFacts = [
      interpretation.inferredEnquiryType
        ? `Issue type: ${interpretation.inferredEnquiryType}`
        : null,
      interpretation.interpretedFields.inferredSystemType
        ? `System type: ${String(interpretation.interpretedFields.inferredSystemType)}`
        : null,
      typeof interpretation.interpretedFields.waterIsolated === 'boolean'
        ? `Isolation status: ${interpretation.interpretedFields.waterIsolated ? 'isolated' : 'not isolated'}`
        : null,
    ].filter(Boolean) as string[];
    const burstKnowledgeUsed =
      trade === 'plumber' &&
      (interpretation.inferredEnquiryType === 'burst_pipe' ||
        interpretation.interpretedFields.inferredSystemType !== undefined);
    const blockedKnowledgeUsed =
      trade === 'plumber' &&
      (String(interpretation.interpretedFields.issueType || '').includes('drain') ||
        String(interpretation.interpretedFields.issueType || '').includes('sewer') ||
        interpretation.hypothesisReasoning?.leadingHypothesisId?.includes('block') ||
        interpretation.hypothesisReasoning?.leadingHypothesisId?.includes('septic') ||
        interpretation.hypothesisReasoning?.leadingHypothesisId?.includes('utility_side'));

    return {
      interpretation,
      urgency,
      missingRequired,
      quoteReadinessFailures,
      nextBestQuestion,
      evidence,
      summary,
      decision,
      safetyFlags,
      inferredRisks,
      knownFacts,
      burstKnowledgeUsed,
      blockedKnowledgeUsed,
    };
  }, [config, description, submitted, trade]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="headlineSmall" style={styles.title}>
        Developer Reasoning Playground
      </Text>
      <Text variant="bodySmall" style={styles.subtle}>
        Internal-only mock reasoning view for SynaptiqIQ Assist.
      </Text>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        Trade
      </Text>
      <View style={styles.chips}>
        {(['plumber', 'electrician', 'landscaper'] as IndustryId[]).map((option) => (
          <Chip key={option} selected={trade === option} onPress={() => setTrade(option)}>
            {option}
          </Chip>
        ))}
      </View>

      <TextInput
        mode="outlined"
        label="Customer description"
        value={description}
        onChangeText={setDescription}
        multiline
        numberOfLines={6}
        style={styles.input}
      />
      {trade === 'plumber' ? (
        <View style={styles.sampleWrap}>
          {SAMPLE_SCENARIOS.map((sample, index) => (
            <Button
              key={sample}
              mode="text"
              onPress={() => {
                setDescription(sample);
                setSubmitted(false);
              }}>
              Use sample {index + 1}
            </Button>
          ))}
        </View>
      ) : null}
      <Button mode="contained" onPress={() => setSubmitted(true)} disabled={!description.trim()}>
        Run Reasoning
      </Button>

      {result ? (
        <>
          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Overall Reasoning Decision</Text>
              <Text style={styles.line}>
                Overall classification: {result.decision.overallIssueClassification}
              </Text>
              <Text style={styles.line}>
                System classification: {result.decision.overallSystemClassification}
              </Text>
              <Text style={styles.line}>
                Most likely explanation: {result.decision.leadingHypothesisName ?? 'Unknown'}
              </Text>
              <Text style={styles.line}>Confidence band: {result.decision.confidenceBand}</Text>
              <Text style={styles.line}>
                Uncertainty status: {result.decision.uncertaintyStatus}
              </Text>
              <Text style={styles.line}>
                Why uncertain/conflicted: {result.decision.uncertaintyExplanation}
              </Text>
              <Text style={styles.line}>
                Recommended next question: {result.decision.recommendedNextQuestion}
              </Text>
              <Text style={styles.line}>
                Question source: {result.decision.recommendedQuestionSource}
              </Text>
              <Text style={styles.line}>
                Evidence requested:{' '}
                {result.decision.evidencePlan.map((item) => item.label).join(' | ') || 'None'}
              </Text>
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">AI Understanding</Text>
              <Text style={styles.line}>Original: {result.interpretation.originalCustomerDescription}</Text>
              <Text style={styles.line}>Summary: {result.interpretation.understandingSummary}</Text>
              <Text style={styles.line}>Confidence: {result.interpretation.confidence}</Text>
              <Text style={styles.line}>
                Confidence band: {result.interpretation.confidenceBand}
              </Text>
              <Text style={styles.line}>
                Inferred issue type: {result.interpretation.inferredEnquiryType ?? 'unknown'}
              </Text>
              <Text style={styles.line}>
                Inferred system type:{' '}
                {String(result.interpretation.interpretedFields.inferredSystemType ?? 'unknown_ambiguous')}
              </Text>
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Evidence & Contradictions</Text>
              <Text style={styles.line}>
                Evidence signals: {result.interpretation.evidenceSignals.length}
              </Text>
              {result.interpretation.evidenceSignals.map((signal) => (
                <Text key={signal.signalId} style={styles.line}>
                  - {signal.label} ({signal.weight}): {signal.reasoning}
                </Text>
              ))}
              <Text style={styles.line}>
                Contradictions: {result.interpretation.contradictionSignals.length}
              </Text>
              {result.interpretation.contradictionSignals.map((signal) => (
                <Text key={signal.contradictionId} style={styles.line}>
                  - {signal.label}: {signal.reasoning}
                </Text>
              ))}
              <Text style={styles.line}>
                Ambiguity notes: {result.interpretation.ambiguityNotes.join(' | ') || 'None'}
              </Text>
              <Text style={styles.line}>
                Classification rationale:{' '}
                {result.interpretation.classificationRationale.join(' | ') || 'None'}
              </Text>
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Competing Hypotheses</Text>
              <Text style={styles.line}>
                Leading hypothesis:{' '}
                {result.interpretation.hypothesisReasoning?.leadingHypothesisName ?? 'Unknown'}
              </Text>
              <Text style={styles.line}>
                Uncertainty status:{' '}
                {result.interpretation.hypothesisReasoning?.uncertaintyStatus ?? 'unknown'}
              </Text>
              <Text style={styles.line}>
                Recommended differentiating question:{' '}
                {result.interpretation.hypothesisReasoning?.recommendedDifferentiatingQuestion ??
                  'n/a'}
              </Text>
              <Text style={styles.line}>
                Why this question:{' '}
                {result.interpretation.hypothesisReasoning?.differentiatingQuestionReason ?? 'n/a'}
              </Text>
              {result.interpretation.hypothesisReasoning?.evaluatedHypotheses
                .slice(0, 5)
                .map((hypothesis) => (
                  <View key={hypothesis.hypothesisId} style={styles.evidenceRow}>
                    <Text style={styles.line}>
                      {hypothesis.hypothesisName} ({hypothesis.confidenceBand})
                    </Text>
                    <Text style={styles.line}>
                      Supporting evidence:{' '}
                      {hypothesis.supportingEvidence.map((item) => item.label).join(' | ') || 'None'}
                    </Text>
                    <Text style={styles.line}>
                      Contradicting evidence:{' '}
                      {hypothesis.contradictingEvidence.map((item) => item.label).join(' | ') ||
                        'None'}
                    </Text>
                    <Text style={styles.line}>
                      Missing evidence: {hypothesis.missingEvidence.join(' | ') || 'None'}
                    </Text>
                    <Text style={styles.line}>Reasoning: {hypothesis.reasoningSummary}</Text>
                    <Text style={styles.line}>
                      Quote-readiness implications:{' '}
                      {hypothesis.quoteReadinessImplications.join(' | ') || 'None'}
                    </Text>
                    <Text style={styles.line}>
                      Safety implications: {hypothesis.safetyImplications.join(' | ') || 'None'}
                    </Text>
                    <Divider style={styles.divider} />
                  </View>
                ))}
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Safety & Urgency</Text>
              <Text style={styles.line}>Urgency level: {result.urgency.label}</Text>
              <Text style={styles.line}>Safety flags: {result.safetyFlags.join(' | ') || 'None'}</Text>
              <Text style={styles.line}>
                Escalation reasons: {result.urgency.reasons.join(' | ') || 'None'}
              </Text>
              <Text style={styles.line}>Inferred risks: {result.inferredRisks.join(' | ')}</Text>
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Structured Fields</Text>
              {Object.entries(result.interpretation.interpretedFields).map(([key, value]) => (
                <Text key={key} style={styles.line}>
                  {key}: {readableValue(value)}
                </Text>
              ))}
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Missing Information</Text>
              <Text style={styles.line}>
                Missing required: {result.missingRequired.join(' | ') || 'None'}
              </Text>
              <Text style={styles.line}>
                Quote readiness failures: {result.quoteReadinessFailures.join(' | ') || 'None'}
              </Text>
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Next Best Question</Text>
              <Text style={styles.line}>
                Question: {result.decision.recommendedNextQuestion}
              </Text>
              <Text style={styles.line}>
                Target field: {result.nextBestQuestion?.targetFieldId ?? 'n/a'}
              </Text>
              <Text style={styles.line}>
                Reason:{' '}
                {result.nextBestQuestion?.reasonForQuestion ??
                  `Chosen from ${result.decision.recommendedQuestionSource}`}
              </Text>
              <Text style={styles.line}>Priority: {result.nextBestQuestion?.priority ?? 'n/a'}</Text>
              <Text style={styles.line}>
                Safety critical: {result.nextBestQuestion?.safetyCritical ? 'Yes' : 'No'}
              </Text>
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Evidence Requested</Text>
              {result.evidence.map((item) => (
                <View key={item.evidenceId} style={styles.evidenceRow}>
                  <Text style={styles.line}>
                    {item.label} ({item.type})
                  </Text>
                  <Text style={styles.line}>Why: {item.captureReason}</Text>
                  <Text style={styles.line}>Required for quote: {item.requiredForQuote ? 'Yes' : 'No'}</Text>
                  <Divider style={styles.divider} />
                </View>
              ))}
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Generated Business Summary</Text>
              <Text style={styles.line}>Known facts: {result.knownFacts.join(' | ') || 'None'}</Text>
              <Text style={styles.line}>Inferred risks: {result.inferredRisks.join(' | ')}</Text>
              <Text style={styles.line}>
                Missing critical information:{' '}
                {(result.missingRequired.concat(result.quoteReadinessFailures)).join(' | ') || 'None'}
              </Text>
              <Text style={styles.line}>
                Recommended next action:{' '}
                {ACTION_LABELS[result.summary.recommendedNextAction] ??
                  result.summary.recommendedNextAction}
              </Text>
              <Text style={styles.line}>Summary text: {result.summary.summary}</Text>
            </Card.Content>
          </Card>

          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Knowledge Pack Used</Text>
              <Text style={styles.line}>
                Burst-pipe pack used: {result.burstKnowledgeUsed ? 'Yes' : 'No'}
              </Text>
              <Text style={styles.line}>
                Blocked-drains pack used: {result.blockedKnowledgeUsed ? 'Yes' : 'No'}
              </Text>
              <Text style={styles.line}>
                Scenario ID: {result.burstKnowledgeUsed ? burstPipesKnowledgePack.scenarioId : 'n/a'}
              </Text>
              <Text style={styles.line}>
                Blocked scenario ID:{' '}
                {result.blockedKnowledgeUsed ? blockedDrainsKnowledgePack.scenarioId : 'n/a'}
              </Text>
            </Card.Content>
          </Card>
        </>
      ) : null}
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
    marginBottom: 8,
  },
  input: {
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  sampleWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 8,
  },
  card: {
    marginTop: 10,
  },
  line: {
    marginTop: 4,
  },
  evidenceRow: {
    marginTop: 6,
  },
  divider: {
    marginTop: 8,
  },
});
