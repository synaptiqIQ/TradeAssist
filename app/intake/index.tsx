import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Text, TextInput } from 'react-native-paper';

import { DynamicIntakeEngine } from '@/components/intake/DynamicIntakeEngine';
import { MOCK_BUSINESSES } from '@/data/businessTypes';
import {
  BUSINESS_INTELLIGENCE_BY_ID,
  BUSINESS_INTELLIGENCE_CONFIGS,
} from '@/data/intelligence';
import {
  buildQualifiedSummaryFromConfig,
  evaluateQuoteReadinessFailures,
  getMissingRequiredFields,
} from '@/data/intelligence/engine';
import { useAppStore } from '@/store/useAppStore';
import { TradeType } from '@/types';
import { IndustryId } from '@/types/intelligence';

export default function IntakeScreen() {
  const addEnquiryFromWebForm = useAppStore((state) => state.addEnquiryFromWebForm);
  const [businessId, setBusinessId] = useState(MOCK_BUSINESSES[0].id);
  const [trade, setTrade] = useState<IndustryId>('plumber');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [address, setAddress] = useState('');
  const [preferredDateTime, setPreferredDateTime] = useState('');
  const [description, setDescription] = useState('');
  const [photoList, setPhotoList] = useState('');
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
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

  const requiredMissingMessages = useMemo(
    () => getMissingRequiredFields(config, answers),
    [config, answers],
  );
  const quoteReadinessFailures = useMemo(
    () => evaluateQuoteReadinessFailures(config, answers),
    [config, answers],
  );
  const isValid = requiredMissingMessages.length === 0;

  const handleSubmit = () => {
    setSubmitted(true);
    if (!isValid) return;

    const mergedAnswers = { ...answers };
    const summary = buildQualifiedSummaryFromConfig({
      config,
      answers: mergedAnswers,
      quoteReadinessFailures,
    });

    const photoNames = photoList
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const enquiryId = addEnquiryFromWebForm({
      businessId: selectedBusiness.id,
      businessName: selectedBusiness.name,
      name: (answers.customerName as string)?.trim() || customerName.trim(),
      phone: (answers.customerPhone as string)?.trim() || customerPhone.trim(),
      email: (answers.customerEmail as string)?.trim() || customerEmail.trim(),
      address: (answers.jobAddress as string)?.trim() || address.trim(),
      trade: trade as TradeType,
      serviceType: (answers.serviceType as string) || (answers.issueType as string) || undefined,
      urgency: summary.urgencyLabel,
      preferredDateTime:
        (answers.preferredTime as string)?.trim() ||
        preferredDateTime.trim() ||
        new Date().toISOString(),
      description:
        (answers.jobDescription as string)?.trim() ||
        description.trim() ||
        'No description provided.',
      photoNames,
      extensionAnswers: mergedAnswers,
      rawAnswers: mergedAnswers,
      qualifiedSummary: summary,
    });

    router.replace(`/enquiry/${enquiryId}`);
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
              setAnswers({});
            }}
            style={styles.chip}>
            {tradeConfig.displayName}
          </Chip>
        ))}
      </View>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        3) Dynamic qualification questions
      </Text>
      <DynamicIntakeEngine
        fields={allFields}
        answers={answers}
        submitted={submitted}
        onChange={handleDynamicChange}
      />
      <Text variant="titleSmall" style={styles.sectionTitle}>
        4) Photo placeholders
      </Text>
      <TextInput
        label="Mock photo filenames (comma-separated)"
        mode="outlined"
        value={photoList}
        onChangeText={setPhotoList}
        style={styles.input}
      />

      <Text variant="bodySmall" style={styles.helperText}>
        Photo hints: {config.photoCaptureGuidelines.join(' | ')}
      </Text>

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

      <Button mode="contained" onPress={handleSubmit} style={styles.submitButton}>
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
