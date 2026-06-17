import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Text, TextInput } from 'react-native-paper';

import { DynamicIntakeEngine } from '@/components/intake/DynamicIntakeEngine';
import { MOCK_BUSINESSES } from '@/data/businessTypes';
import {
  BUSINESS_INTELLIGENCE_BY_ID,
  BUSINESS_INTELLIGENCE_CONFIGS,
  buildReasoningDecision,
  buildRequestedEvidence,
  generateNextFollowUpQuestion,
  getMissingEvidenceWarnings,
  interpretNaturalLanguageIntake,
} from '@/data/intelligence';
import {
  buildQualifiedSummaryFromConfig,
  evaluateQuoteReadinessFailures,
  evaluateUrgencyFromConfig,
  getMissingRequiredFieldDefinitions,
  getMissingRequiredFieldIds,
  getMissingRequiredFields,
  getVisibleFields,
} from '@/data/intelligence/engine';
import { useAppStore } from '@/store/useAppStore';
import { EnquiryEvidenceItem, TradeType } from '@/types';
import {
  FollowUpQuestionPlan,
  IndustryId,
  NaturalLanguageInterpretationResult,
} from '@/types/intelligence';

export default function IntakeScreen() {
  const MAX_CONVERSATIONAL_QUESTIONS = 6;
  const addEnquiryFromWebForm = useAppStore((state) => state.addEnquiryFromWebForm);
  const [businessId, setBusinessId] = useState(MOCK_BUSINESSES[0].id);
  const [trade, setTrade] = useState<IndustryId>('plumber');
  const [freeTextDescription, setFreeTextDescription] = useState('');
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
  const [evidenceItems, setEvidenceItems] = useState<EnquiryEvidenceItem[]>([]);
  const [photosSkippedForNow, setPhotosSkippedForNow] = useState(false);
  const [additionalContext, setAdditionalContext] = useState<string[]>([]);
  const [followUpAdditionalNote, setFollowUpAdditionalNote] = useState('');
  const [followUpHistory, setFollowUpHistory] = useState<
    Array<{ fieldId: string; question: string; answer: string }>
  >([]);
  const [interpretation, setInterpretation] =
    useState<NaturalLanguageInterpretationResult | null>(null);
  const [customerConfirmedUnderstanding, setCustomerConfirmedUnderstanding] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const config = useMemo(() => BUSINESS_INTELLIGENCE_BY_ID[trade], [trade]);
  const selectedBusiness =
    MOCK_BUSINESSES.find((business) => business.id === businessId) ?? MOCK_BUSINESSES[0];

  const handleDynamicChange = (fieldId: string, value: string | boolean) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
  };

  const allFields = useMemo(
    () => [...config.baseQualificationFields, ...config.tradeSpecificQualificationFields],
    [config],
  );

  const fieldMap = useMemo(
    () =>
      allFields.reduce(
        (acc, field) => {
          acc[field.id] = field;
          return acc;
        },
        {} as Record<string, (typeof allFields)[number]>,
      ),
    [allFields],
  );

  const visibleFields = useMemo(() => getVisibleFields(config, answers), [config, answers]);
  const missingRequiredFieldDefinitions = useMemo(
    () => getMissingRequiredFieldDefinitions(config, answers),
    [config, answers],
  );
  const missingRequiredFieldIds = useMemo(
    () => getMissingRequiredFieldIds(config, answers),
    [config, answers],
  );
  const requiredMissingMessages = useMemo(
    () => getMissingRequiredFields(config, answers),
    [config, answers],
  );
  const quoteReadinessFailures = useMemo(
    () => evaluateQuoteReadinessFailures(config, answers),
    [config, answers],
  );
  const selectedIssueType = (answers.issueType as string) || (answers.serviceType as string);
  const evidencePlan = useMemo(
    () =>
      buildRequestedEvidence({
        config,
        issueType: selectedIssueType,
        existing: evidenceItems,
        interpretedFields: answers,
      }),
    [answers, config, evidenceItems, selectedIssueType],
  );
  const evidenceMissingWarnings = useMemo(
    () => getMissingEvidenceWarnings(evidencePlan, photosSkippedForNow),
    [evidencePlan, photosSkippedForNow],
  );

  const urgencyPreview = useMemo(
    () => evaluateUrgencyFromConfig(config, answers).label,
    [config, answers],
  );

  const followUpPlan = useMemo<FollowUpQuestionPlan | null>(() => {
    if (!customerConfirmedUnderstanding) return null;
    if (missingRequiredFieldIds.length === 0) return null;
    if (followUpHistory.length >= MAX_CONVERSATIONAL_QUESTIONS) return null;
    return generateNextFollowUpQuestion({
      businessTypeId: trade,
      inferredEnquiryType:
        (answers.issueType as string) ||
        (answers.serviceType as string) ||
        interpretation?.inferredEnquiryType,
      interpretedFields: answers,
      missingInformation: requiredMissingMessages,
      missingFieldIds: missingRequiredFieldIds,
      urgencyLevel: urgencyPreview,
      config,
      confidenceBand: interpretation?.confidenceBand,
      ambiguityNotes: interpretation?.ambiguityNotes,
      contradictionSignals: interpretation?.contradictionSignals,
    });
  }, [
    answers,
    config,
    customerConfirmedUnderstanding,
    interpretation?.inferredEnquiryType,
    interpretation?.confidenceBand,
    interpretation?.ambiguityNotes,
    interpretation?.contradictionSignals,
    missingRequiredFieldIds,
    requiredMissingMessages,
    followUpHistory.length,
    trade,
    urgencyPreview,
  ]);

  const remainingStructuredFields = useMemo(() => {
    return visibleFields.filter((field) => {
      const value = answers[field.id];
      const isEmpty = typeof value !== 'boolean' && (!value || value.trim() === '');
      const isRequiredMissing = missingRequiredFieldIds.includes(field.id);
      const isIssueSpecificMissing = field.section === 'trade_specific' && isEmpty;
      return isRequiredMissing || isIssueSpecificMissing;
    });
  }, [answers, missingRequiredFieldIds, visibleFields]);

  const canSubmit = missingRequiredFieldDefinitions.length === 0;

  const resetIntakeFlow = () => {
    setAnswers({});
    setInterpretation(null);
    setEvidenceItems([]);
    setPhotosSkippedForNow(false);
    setAdditionalContext([]);
    setFollowUpHistory([]);
    setFollowUpAdditionalNote('');
    setCustomerConfirmedUnderstanding(false);
    setSubmitted(false);
  };

  const runInterpretation = () => {
    if (!freeTextDescription.trim()) return;
    const result = interpretNaturalLanguageIntake({
      businessTypeId: trade,
      freeTextDescription: freeTextDescription.trim(),
    });
    setInterpretation(result);
    setAnswers(result.interpretedFields);
    setAdditionalContext(result.additionalContext);
    setEvidenceItems([]);
    setPhotosSkippedForNow(false);
    setFollowUpHistory([]);
    setFollowUpAdditionalNote('');
    setCustomerConfirmedUnderstanding(false);
    setSubmitted(false);
  };

  const applyFollowUpAnswer = () => {
    if (!followUpPlan) return;
    const value = answers[followUpPlan.targetFieldId];
    const field = fieldMap[followUpPlan.targetFieldId];
    if (!field) return;
    const isMissing =
      field.fieldType === 'boolean'
        ? typeof value !== 'boolean'
        : typeof value !== 'string' || value.trim() === '';
    if (isMissing) {
      setSubmitted(true);
      return;
    }

    const answerText = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value;
    setFollowUpHistory((prev) => [
      ...prev,
      {
        fieldId: followUpPlan.targetFieldId,
        question: followUpPlan.nextBestQuestion,
        answer: answerText,
      },
    ]);
    if (followUpAdditionalNote.trim()) {
      setAdditionalContext((prev) => [...prev, followUpAdditionalNote.trim()]);
      setFollowUpAdditionalNote('');
    }
    setSubmitted(false);
  };

  const handleSubmit = () => {
    setSubmitted(true);
    if (!canSubmit || !interpretation) return;

    const mergedAnswers = { ...answers };
    const reasoningDecision = buildReasoningDecision({
      interpretation,
      followUpQuestion: followUpPlan,
      evidencePlan,
      quoteReadinessFailures,
    });
    const summary = buildQualifiedSummaryFromConfig({
      config,
      answers: mergedAnswers,
      quoteReadinessFailures,
      hypothesisReasoning: interpretation.hypothesisReasoning,
      reasoningDecision,
    });

    const photoNames = evidencePlan
      .filter((item) => item.provided)
      .map((item) => item.mockUri || item.label)
      .filter(Boolean);

    const enquiryId = addEnquiryFromWebForm({
      businessId: selectedBusiness.id,
      businessName: selectedBusiness.name,
      name: (answers.customerName as string)?.trim() || 'Unknown customer',
      phone: (answers.customerPhone as string)?.trim() || 'Not provided',
      email: (answers.customerEmail as string)?.trim() || 'Not provided',
      address: (answers.jobAddress as string)?.trim() || 'Not provided',
      trade: trade as TradeType,
      serviceType:
        (answers.serviceType as string) ||
        (answers.issueType as string) ||
        interpretation.inferredEnquiryType ||
        undefined,
      urgency: summary.urgencyLabel,
      preferredDateTime:
        (answers.preferredTime as string)?.trim() ||
        new Date().toISOString(),
      description:
        (answers.jobDescription as string)?.trim() ||
        freeTextDescription.trim() ||
        'No description provided.',
      photoNames,
      extensionAnswers: mergedAnswers,
      rawAnswers: mergedAnswers,
      originalCustomerDescription: interpretation.originalCustomerDescription,
      interpretedFields: mergedAnswers,
      followUpAnswers: followUpHistory,
      additionalContext,
      evidenceItems: evidencePlan,
      photosSkippedForNow,
      evidenceMissingWarnings,
      interpretationConfidence: interpretation.confidence,
      understandingSummary: interpretation.understandingSummary,
      customerConfirmedUnderstanding,
      qualifiedSummary: summary,
    });

    router.replace(`/enquiry/${enquiryId}`);
  };

  const updateEvidenceItem = (
    evidenceId: string,
    updates: Partial<Pick<EnquiryEvidenceItem, 'mockUri' | 'provided'>>,
  ) => {
    setEvidenceItems((prev) => {
      const current = prev.find((item) => item.evidenceId === evidenceId);
      if (!current) {
        const fromPlan = evidencePlan.find((item) => item.evidenceId === evidenceId);
        if (!fromPlan) return prev;
        return [...prev, { ...fromPlan, ...updates }];
      }
      return prev.map((item) =>
        item.evidenceId === evidenceId ? { ...item, ...updates } : item,
      );
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="headlineSmall" style={styles.title}>
        Mock Customer Intake Flow
      </Text>
      <Text variant="bodyMedium" style={styles.subtitle}>
        Simulates customer-facing AI qualification using local mock logic only.
      </Text>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        1) Select business
      </Text>
      <View style={styles.chipRow}>
        {MOCK_BUSINESSES.map((business) => (
          <Chip
            key={business.id}
            selected={businessId === business.id}
            onPress={() => setBusinessId(business.id)}
            style={styles.chip}>
            {business.name}
          </Chip>
        ))}
      </View>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        2) Select trade
      </Text>
      <View style={styles.chipRow}>
        {BUSINESS_INTELLIGENCE_CONFIGS.map((tradeConfig) => (
          <Chip
            key={tradeConfig.businessTypeId}
            selected={trade === tradeConfig.businessTypeId}
            onPress={() => {
              setTrade(tradeConfig.businessTypeId);
              resetIntakeFlow();
            }}
            style={styles.chip}>
            {tradeConfig.displayName}
          </Chip>
        ))}
      </View>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        3) Describe your issue
      </Text>
      <TextInput
        label="Tell us what you need help with. You can describe the issue in your own words."
        mode="outlined"
        multiline
        numberOfLines={4}
        value={freeTextDescription}
        onChangeText={setFreeTextDescription}
        style={styles.input}
      />
      <Button mode="contained-tonal" onPress={runInterpretation} disabled={!freeTextDescription.trim()}>
        Interpret description
      </Button>

      {interpretation ? (
        <View style={styles.card}>
          <Text variant="titleSmall" style={styles.cardTitle}>
            4) What we understood
          </Text>
          <Text variant="bodyMedium">{interpretation.understandingSummary}</Text>
          <Text variant="bodySmall" style={styles.helperText}>
            Confidence: {interpretation.confidence}
            {interpretation.inferredEnquiryType
              ? ` | Enquiry type: ${interpretation.inferredEnquiryType}`
              : ''}
            {interpretation.inferredUrgency ? ` | Urgency: ${interpretation.inferredUrgency}` : ''}
          </Text>
          {interpretation.missingInformation.length > 0 ? (
            <Text variant="bodySmall" style={styles.helperText}>
              Missing now: {interpretation.missingInformation.join(' | ')}
            </Text>
          ) : null}
          {interpretation.additionalContext.length > 0 ? (
            <Text variant="bodySmall" style={styles.helperText}>
              Additional context: {interpretation.additionalContext.join(' | ')}
            </Text>
          ) : null}
          <View style={styles.row}>
            <Button mode="contained" onPress={() => setCustomerConfirmedUnderstanding(true)}>
              Confirm understanding
            </Button>
            <Button mode="text" onPress={runInterpretation}>
              Re-interpret
            </Button>
          </View>
        </View>
      ) : null}

      {customerConfirmedUnderstanding && followUpPlan ? (
        <View style={styles.card}>
          <Text variant="titleSmall" style={styles.cardTitle}>
            5) Quick follow-up question
          </Text>
          <Text variant="bodyLarge">{followUpPlan.nextBestQuestion}</Text>
          <Text variant="bodySmall" style={styles.helperText}>
            {followUpPlan.reasonForQuestion}
          </Text>
          {followUpPlan.safetyCritical ? (
            <HelperText type="error">Safety-critical question</HelperText>
          ) : null}

          <DynamicIntakeEngine
            fields={fieldMap[followUpPlan.targetFieldId] ? [fieldMap[followUpPlan.targetFieldId]] : []}
            answers={answers}
            submitted={submitted}
            onChange={handleDynamicChange}
          />
          <TextInput
            label="Anything else to add? (optional)"
            mode="outlined"
            value={followUpAdditionalNote}
            onChangeText={setFollowUpAdditionalNote}
            style={styles.input}
          />
          <Button mode="contained" onPress={applyFollowUpAnswer}>
            Save answer and continue
          </Button>
        </View>
      ) : null}

      {customerConfirmedUnderstanding ? (
        <View style={styles.card}>
          <Text variant="titleSmall" style={styles.cardTitle}>
            6) Remaining details
          </Text>
          <Text variant="bodySmall" style={styles.helperText}>
            We only ask remaining required or issue-specific details.
          </Text>
          <DynamicIntakeEngine
            fields={remainingStructuredFields}
            answers={answers}
            submitted={submitted}
            onChange={handleDynamicChange}
          />
        </View>
      ) : null}

      <Text variant="titleSmall" style={styles.sectionTitle}>
        7) Evidence / photos
      </Text>
      <Text variant="bodySmall" style={styles.helperText}>
        Guidance: {config.photoCaptureGuidelines.join(' | ')}
      </Text>
      <View style={styles.row}>
        <Button
          mode={photosSkippedForNow ? 'contained' : 'outlined'}
          onPress={() => setPhotosSkippedForNow((prev) => !prev)}>
          {photosSkippedForNow ? 'Photos skipped for now' : 'Skip photos for now'}
        </Button>
      </View>
      {evidencePlan.map((item) => (
        <View key={item.evidenceId} style={styles.card}>
          <Text variant="titleSmall" style={styles.cardTitle}>
            {item.label}
            {item.requiredForQuote ? ' (required for quote)' : ''}
          </Text>
          <Text variant="bodySmall" style={styles.helperText}>
            {item.description}
          </Text>
          <Text variant="bodySmall" style={styles.helperText}>
            Why requested: {item.captureReason}
          </Text>
          <TextInput
            label="Mock URI placeholder (e.g. mock://photo-1.jpg)"
            mode="outlined"
            value={item.mockUri ?? ''}
            onChangeText={(value) =>
              updateEvidenceItem(item.evidenceId, {
                mockUri: value,
                provided: value.trim().length > 0,
              })
            }
            style={styles.input}
            editable={!photosSkippedForNow}
          />
          <View style={styles.row}>
            <Button
              mode="contained-tonal"
              disabled={photosSkippedForNow}
              onPress={() =>
                updateEvidenceItem(item.evidenceId, {
                  provided: true,
                  mockUri: item.mockUri || `mock://${item.evidenceId}.jpg`,
                })
              }>
              Mark provided
            </Button>
            <Button
              mode="text"
              disabled={photosSkippedForNow}
              onPress={() =>
                updateEvidenceItem(item.evidenceId, {
                  provided: false,
                  mockUri: '',
                })
              }>
              Clear
            </Button>
          </View>
          <Text variant="bodySmall" style={styles.helperText}>
            Status: {item.provided ? 'Provided' : photosSkippedForNow ? 'Skipped for now' : 'Not provided'}
          </Text>
        </View>
      ))}
      {evidenceMissingWarnings.length > 0 ? (
        <HelperText type="error">{evidenceMissingWarnings[0]}</HelperText>
      ) : null}

      {submitted && requiredMissingMessages.length > 0 ? (
        <HelperText type="error">
          {requiredMissingMessages[0]}
        </HelperText>
      ) : null}

      {submitted && quoteReadinessFailures.length > 0 ? (
        <HelperText type="error">
          {quoteReadinessFailures[0]}
        </HelperText>
      ) : null}

      <Button
        mode="contained"
        onPress={handleSubmit}
        style={styles.submitButton}
        disabled={!customerConfirmedUnderstanding || !interpretation}>
        Generate summary and submit enquiry
      </Button>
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
  subtitle: {
    marginBottom: 16,
    opacity: 0.75,
  },
  sectionTitle: {
    marginTop: 12,
    marginBottom: 8,
    fontWeight: '700',
  },
  input: {
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  chip: {
    marginBottom: 4,
  },
  row: {
    marginTop: 8,
    flexDirection: 'row',
    gap: 8,
  },
  card: {
    marginTop: 10,
    marginBottom: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  cardTitle: {
    fontWeight: '700',
    marginBottom: 6,
  },
  questionBlock: {
    marginBottom: 6,
  },
  questionLabel: {
    marginBottom: 6,
    fontWeight: '500',
  },
  helperText: {
    marginTop: 4,
    marginBottom: 8,
    opacity: 0.7,
  },
  submitButton: {
    marginTop: 12,
  },
});
