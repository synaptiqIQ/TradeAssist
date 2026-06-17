import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, List, Text } from 'react-native-paper';

import { AISuggestedResponse } from '@/components/AISuggestedResponse';
import { UrgencyBadge } from '@/components/UrgencyBadge';
import { BUSINESS_INTELLIGENCE_BY_ID } from '@/data/intelligence';
import {
  evaluateQuoteReadinessFailures,
  evaluateUrgencyFromConfig,
  getMissingRequiredFields,
} from '@/data/intelligence/engine';
import { useAppStore } from '@/store/useAppStore';
import { TRADE_LABELS } from '@/types';
import { formatDisplayDateTime } from '@/utils/dates';

const ACTION_LABELS: Record<string, string> = {
  accept: 'Send quote follow-up',
  reject: 'Call customer',
  follow_up: 'Send quote follow-up',
  book_site_visit: 'Book inspection',
  request_more_info: 'Request photos',
};

const SAFETY_FLAG_FIELD_IDS = [
  'gasSmellNow',
  'gasLocation',
  'floodingNow',
  'waterNearElectricals',
  'waterNearElectrics',
  'sewageOverflow',
  'hasBurningSmell',
  'hasActiveLeak',
];

function toReadableLabel(fieldId: string): string {
  return fieldId
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (match) => match.toUpperCase());
}

function toReadableValue(value: string | boolean | undefined): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string') return value;
  return 'Not provided';
}

export default function EnquiryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const enquiry = useAppStore((state) =>
    state.enquiries.find((item) => item.id === id),
  );
  const customer = useAppStore((state) => {
    const match = state.enquiries.find((item) => item.id === id);
    return match
      ? state.customers.find((item) => item.id === match.customerId)
      : undefined;
  });
  const markEnquiryResponded = useAppStore((state) => state.markEnquiryResponded);
  const [responseText, setResponseText] = useState('');

  useEffect(() => {
    if (enquiry) {
      setResponseText(
        useAppStore.getState().getSuggestedResponseText(enquiry.id),
      );
    }
  }, [enquiry?.id]);

  if (!enquiry || !customer) {
    return (
      <View style={styles.centered}>
        <Text>Enquiry not found.</Text>
      </View>
    );
  }

  const supportedTrade =
    enquiry.trade === 'plumber' ||
    enquiry.trade === 'electrician' ||
    enquiry.trade === 'landscaper'
      ? enquiry.trade
      : 'plumber';
  const businessConfig = BUSINESS_INTELLIGENCE_BY_ID[supportedTrade];
  const fieldMap = [...businessConfig.baseQualificationFields, ...businessConfig.tradeSpecificQualificationFields].reduce(
    (acc, field) => {
      acc[field.id] = field.label;
      return acc;
    },
    {} as Record<string, string>,
  );
  const structuredAnswers = enquiry.interpretedFields ?? enquiry.rawAnswers ?? {};
  const structuredEntries = Object.entries(structuredAnswers);
  const missingRequired = getMissingRequiredFields(businessConfig, structuredAnswers);
  const quoteReadinessFailures = evaluateQuoteReadinessFailures(
    businessConfig,
    structuredAnswers,
  );
  const quoteReady =
    missingRequired.length === 0 &&
    quoteReadinessFailures.length === 0 &&
    (enquiry.evidenceMissingWarnings?.length ?? 0) === 0;
  const urgencyEvaluation = evaluateUrgencyFromConfig(businessConfig, structuredAnswers);

  const safetyFlags = SAFETY_FLAG_FIELD_IDS.filter((fieldId) => {
    const value = structuredAnswers[fieldId];
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.trim().length > 0;
    return false;
  }).map((fieldId) => fieldMap[fieldId] ?? toReadableLabel(fieldId));

  if (
    structuredAnswers.issueType === 'gas_concern' ||
    structuredAnswers.issueType === 'burst_pipe'
  ) {
    safetyFlags.push('Potential urgent trade hazard');
  }

  const recommendedActionKey = enquiry.qualifiedSummary?.recommendedNextAction ?? 'follow_up';
  const suggestedActions = [
    {
      key: 'call',
      label: 'Call customer',
      active:
        enquiry.urgency === 'high' ||
        enquiry.urgency === 'emergency' ||
        recommendedActionKey === 'reject',
    },
    {
      key: 'photos',
      label: 'Request photos',
      active:
        recommendedActionKey === 'request_more_info' ||
        missingRequired.some((item) => item.toLowerCase().includes('photo')),
    },
    {
      key: 'inspection',
      label: 'Book inspection',
      active: recommendedActionKey === 'book_site_visit',
    },
    {
      key: 'quote_follow_up',
      label: 'Send quote follow-up',
      active: quoteReady && recommendedActionKey !== 'book_site_visit',
    },
    {
      key: 'escalate',
      label: 'Escalate urgently',
      active: enquiry.urgency === 'emergency' || safetyFlags.length > 0,
    },
  ];

  const handleSend = (channel: 'email' | 'sms') => {
    Alert.alert(
      `${channel === 'email' ? 'Email' : 'SMS'} sent (mock)`,
      `Your response was sent to ${customer.name} via ${channel.toUpperCase()}.`,
      [
        {
          text: 'OK',
          onPress: () => markEnquiryResponded(enquiry.id),
        },
      ],
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <Text
            variant="titleLarge"
            style={styles.customerName}
            onPress={() => router.push(`/customer/${customer.id}`)}>
            {customer.name}
          </Text>
          <Text variant="bodySmall" style={styles.linkHint}>
            Tap name to view customer profile
          </Text>

          <View style={styles.metaRow}>
            <Text variant="labelLarge" style={styles.trade}>
              {TRADE_LABELS[enquiry.trade]}
            </Text>
            <UrgencyBadge urgency={enquiry.urgency} />
          </View>

          <Text variant="bodyMedium" style={styles.label}>
            Preferred date/time
          </Text>
          <Text variant="bodyLarge" style={styles.value}>
            {formatDisplayDateTime(enquiry.preferredDateTime)}
          </Text>

          <Text variant="bodyMedium" style={styles.label}>
            Description
          </Text>
          <Text variant="bodyLarge" style={styles.value}>
            {enquiry.description}
          </Text>

          {enquiry.photoUrls.length > 0 ? (
            <>
              <Text variant="bodyMedium" style={styles.label}>
                Photos
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {enquiry.photoUrls.map((url) => (
                  <Image key={url} source={{ uri: url }} style={styles.photo} />
                ))}
              </ScrollView>
            </>
          ) : null}
        </Card.Content>
      </Card>

      <AISuggestedResponse value={responseText} onChangeText={setResponseText} />

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={styles.sectionHeading}>
            AI Understanding
          </Text>
          <Text variant="bodyMedium" style={styles.label}>
            Original customer description
          </Text>
          <Text variant="bodySmall" style={styles.value}>
            {enquiry.originalCustomerDescription || enquiry.description}
          </Text>
          <Text variant="bodyMedium" style={styles.label}>
            What the system understood
          </Text>
          <Text variant="bodyLarge" style={styles.value}>
            {enquiry.understandingSummary ||
              enquiry.qualifiedSummary?.summary ||
              'No interpretation summary available.'}
          </Text>
          <Text variant="bodyMedium" style={styles.metric}>
            Confidence level: {enquiry.interpretationConfidence ?? 'Not set'}
          </Text>
          <Text variant="bodyMedium" style={styles.metric}>
            Customer confirmed: {enquiry.customerConfirmedUnderstanding ? 'Yes' : 'No'}
          </Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={styles.sectionHeading}>
            Structured Job Details
          </Text>
          {structuredEntries.length === 0 ? (
            <Text variant="bodySmall" style={styles.muted}>
              No structured answers collected.
            </Text>
          ) : (
            structuredEntries.map(([key, value]) => (
              <List.Item
                key={key}
                title={fieldMap[key] ?? toReadableLabel(key)}
                description={toReadableValue(value)}
                left={(props) => <List.Icon {...props} icon="clipboard-text-outline" />}
                style={styles.answerItem}
              />
            ))
          )}
          <Text variant="bodyMedium" style={styles.label}>
            Follow-up answers
          </Text>
          {(enquiry.followUpAnswers ?? []).length === 0 ? (
            <Text variant="bodySmall" style={styles.muted}>
              No conversational follow-up answers captured.
            </Text>
          ) : (
            enquiry.followUpAnswers?.map((item) => (
              <List.Item
                key={`${item.fieldId}-${item.question}`}
                title={item.question}
                description={item.answer}
                left={(props) => <List.Icon {...props} icon="chat-question-outline" />}
                style={styles.answerItem}
              />
            ))
          )}
          <Text variant="bodyMedium" style={styles.label}>
            Additional context
          </Text>
          {(enquiry.additionalContext ?? []).length === 0 ? (
            <Text variant="bodySmall" style={styles.muted}>
              No additional context captured.
            </Text>
          ) : (
            enquiry.additionalContext?.map((note) => (
              <Text key={note} variant="bodySmall" style={styles.value}>
                - {note}
              </Text>
            ))
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={styles.sectionHeading}>
            Evidence / Photos
          </Text>
          {enquiry.photosSkippedForNow ? (
            <Text variant="bodySmall" style={styles.warning}>
              Customer skipped photos for now.
            </Text>
          ) : null}
          {(enquiry.evidenceItems ?? []).length === 0 ? (
            <Text variant="bodySmall" style={styles.muted}>
              No evidence requests were generated.
            </Text>
          ) : (
            enquiry.evidenceItems?.map((item) => (
              <List.Item
                key={item.evidenceId}
                title={`${item.label} (${item.type})`}
                description={`${item.provided ? 'Provided' : 'Not provided'} | Why: ${item.captureReason}`}
                left={(props) =>
                  <List.Icon {...props} icon={item.provided ? 'check-circle-outline' : 'alert-circle-outline'} />
                }
                style={styles.answerItem}
              />
            ))
          )}
          <Text variant="bodyMedium" style={styles.label}>
            Missing evidence warnings
          </Text>
          {(enquiry.evidenceMissingWarnings ?? []).length === 0 ? (
            <Text variant="bodySmall" style={styles.muted}>
              None.
            </Text>
          ) : (
            enquiry.evidenceMissingWarnings?.map((warning) => (
              <Text key={warning} variant="bodySmall" style={styles.warning}>
                - {warning}
              </Text>
            ))
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={styles.sectionHeading}>
            Quote Readiness
          </Text>
          <Text variant="bodyMedium" style={styles.metric}>
            Status: {quoteReady ? 'Ready' : 'Not Ready'}
          </Text>
          <Text variant="bodyMedium" style={styles.label}>
            Missing required information
          </Text>
          {missingRequired.length === 0 ? (
            <Text variant="bodySmall" style={styles.muted}>
              None
            </Text>
          ) : (
            missingRequired.map((item) => (
              <Text key={item} variant="bodySmall" style={styles.warning}>
                - {item}
              </Text>
            ))
          )}
          <Text variant="bodyMedium" style={styles.label}>
            Quote readiness failures
          </Text>
          {quoteReadinessFailures.length === 0 ? (
            <Text variant="bodySmall" style={styles.muted}>
              None
            </Text>
          ) : (
            quoteReadinessFailures.map((item) => (
              <Text key={item} variant="bodySmall" style={styles.warning}>
                - {item}
              </Text>
            ))
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={styles.sectionHeading}>
            Urgency & Safety
          </Text>
          <Text variant="bodyMedium" style={styles.metric}>
            Urgency level: {enquiry.urgency}
          </Text>
          <Text variant="bodyMedium" style={styles.metric}>
            Urgency score: {urgencyEvaluation.score}/100
          </Text>
          <Text variant="bodyMedium" style={styles.label}>
            Urgency reasons
          </Text>
          {urgencyEvaluation.reasons.map((reason) => (
            <Text key={reason} variant="bodySmall" style={styles.value}>
              - {reason}
            </Text>
          ))}
          <Text variant="bodyMedium" style={styles.label}>
            Safety-critical flags
          </Text>
          {safetyFlags.length === 0 ? (
            <Text variant="bodySmall" style={styles.muted}>
              None identified.
            </Text>
          ) : (
            safetyFlags.map((flag) => (
              <Text key={flag} variant="bodySmall" style={styles.warning}>
                - {flag}
              </Text>
            ))
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={styles.sectionHeading}>
            Suggested Next Action
          </Text>
          <Text variant="bodySmall" style={styles.value}>
            Primary recommendation:{' '}
            {ACTION_LABELS[recommendedActionKey] ?? recommendedActionKey}
          </Text>
          {suggestedActions.map((action) => (
            <Text
              key={action.key}
              variant="bodySmall"
              style={action.active ? styles.nextActionActive : styles.muted}>
              - {action.label}
            </Text>
          ))}
        </Card.Content>
      </Card>

      <View style={styles.actions}>
        <Button
          mode="contained"
          icon="email"
          onPress={() => handleSend('email')}
          style={styles.actionButton}>
          Send Email
        </Button>
        <Button
          mode="outlined"
          icon="message-text"
          onPress={() => handleSend('sms')}
          style={styles.actionButton}>
          Send SMS
        </Button>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 32,
    backgroundColor: '#F5F7FA',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    marginBottom: 14,
  },
  customerName: {
    fontWeight: '700',
    color: '#0D7377',
  },
  linkHint: {
    opacity: 0.6,
    marginBottom: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  trade: {
    color: '#0D7377',
    fontWeight: '600',
  },
  label: {
    opacity: 0.65,
    marginBottom: 4,
    marginTop: 8,
  },
  value: {
    marginBottom: 4,
  },
  photo: {
    width: 120,
    height: 120,
    borderRadius: 8,
    marginRight: 10,
    marginTop: 4,
  },
  actions: {
    gap: 10,
  },
  actionButton: {
    marginBottom: 4,
  },
  sectionHeading: {
    fontWeight: '700',
    marginBottom: 8,
  },
  metric: {
    marginBottom: 4,
  },
  muted: {
    opacity: 0.7,
  },
  answerItem: {
    paddingHorizontal: 0,
  },
  warning: {
    color: '#B71C1C',
    marginBottom: 4,
  },
  nextActionActive: {
    color: '#0D7377',
    marginBottom: 4,
    fontWeight: '600',
  },
});
