import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Text } from 'react-native-paper';

import { AISuggestedResponse } from '@/components/AISuggestedResponse';
import { UrgencyBadge } from '@/components/UrgencyBadge';
import { useAppStore } from '@/store/useAppStore';
import { TRADE_LABELS } from '@/types';
import { formatDisplayDateTime } from '@/utils/dates';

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
    marginBottom: 16,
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
});
