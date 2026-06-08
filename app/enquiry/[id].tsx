import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, List, Text } from 'react-native-paper';

import { AISuggestedResponse } from '@/components/AISuggestedResponse';
import { UrgencyBadge } from '@/components/UrgencyBadge';
import { useAppStore } from '@/store/useAppStore';
import { TRADE_LABELS } from '@/types';
import { formatDisplayDateTime } from '@/utils/dates';

const ACTION_LABELS: Record<string, string> = {
  accept: 'Accept job',
  reject: 'Reject job',
  follow_up: 'Follow up with customer',
  book_site_visit: 'Book site visit',
  request_more_info: 'Request more information',
};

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

      {enquiry.qualifiedSummary ? (
        <Card style={styles.card}>
          <Card.Content>
            <Text variant="titleMedium" style={styles.sectionHeading}>
              AI-qualified summary
            </Text>
            <Text variant="bodyLarge" style={styles.value}>
              {enquiry.qualifiedSummary.headline}
            </Text>
            <Text variant="bodyMedium" style={styles.value}>
              {enquiry.qualifiedSummary.summary}
            </Text>
            <Text variant="bodyMedium" style={styles.metric}>
              Urgency score: {enquiry.qualifiedSummary.urgencyScore}/100 (
              {enquiry.qualifiedSummary.urgencyLabel})
            </Text>
            <Text variant="bodyMedium" style={styles.metric}>
              Recommended next action:{' '}
              {ACTION_LABELS[enquiry.qualifiedSummary.recommendedNextAction] ??
                enquiry.qualifiedSummary.recommendedNextAction}
            </Text>
            <Text variant="bodyMedium" style={styles.label}>
              Suggested response
            </Text>
            <Text variant="bodySmall">{enquiry.qualifiedSummary.suggestedResponse}</Text>
          </Card.Content>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={styles.sectionHeading}>
            Raw customer answers
          </Text>
          {Object.keys(enquiry.rawAnswers ?? {}).length === 0 ? (
            <Text variant="bodySmall" style={styles.muted}>
              No structured answers collected.
            </Text>
          ) : (
            Object.entries(enquiry.rawAnswers).map(([key, value]) => (
              <List.Item
                key={key}
                title={key}
                description={typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value}
                left={(props) => <List.Icon {...props} icon="clipboard-text-outline" />}
                style={styles.answerItem}
              />
            ))
          )}
        </Card.Content>
      </Card>

      {enquiry.qualifiedSummary?.missingInformationWarnings?.length ? (
        <Card style={styles.card}>
          <Card.Content>
            <Text variant="titleMedium" style={styles.sectionHeading}>
              Missing information warnings
            </Text>
            {enquiry.qualifiedSummary.missingInformationWarnings.map((warning) => (
              <Text key={warning} variant="bodySmall" style={styles.warning}>
                - {warning}
              </Text>
            ))}
          </Card.Content>
        </Card>
      ) : null}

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
});
