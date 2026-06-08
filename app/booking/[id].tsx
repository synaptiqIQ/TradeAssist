import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, SegmentedButtons, Text } from 'react-native-paper';

import { StatusChip } from '@/components/StatusChip';
import { UrgencyBadge } from '@/components/UrgencyBadge';
import { useAppStore } from '@/store/useAppStore';
import { BOOKING_STATUS_LABELS, BookingStatus, TRADE_LABELS } from '@/types';
import { formatDisplayDate, formatTime } from '@/utils/dates';

const STATUS_OPTIONS: BookingStatus[] = [
  'requested',
  'confirmed',
  'needs_follow_up',
  'completed',
  'cancelled',
];

export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const getBookingById = useAppStore((state) => state.getBookingById);
  const getCustomerById = useAppStore((state) => state.getCustomerById);
  const updateBookingStatus = useAppStore((state) => state.updateBookingStatus);

  const booking = getBookingById(id);
  const customer = booking ? getCustomerById(booking.customerId) : undefined;

  if (!booking || !customer) {
    return (
      <View style={styles.centered}>
        <Text>Booking not found.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <View style={styles.headerRow}>
            <View>
              <Text variant="headlineSmall" style={styles.time}>
                {formatTime(booking.time)}
              </Text>
              <Text variant="bodyLarge">{formatDisplayDate(booking.date)}</Text>
            </View>
            <StatusChip status={booking.status} />
          </View>

          <Text
            variant="titleLarge"
            style={styles.customerName}
            onPress={() => router.push(`/customer/${customer.id}`)}>
            {customer.name}
          </Text>

          <View style={styles.metaRow}>
            <Text variant="labelLarge" style={styles.trade}>
              {TRADE_LABELS[booking.trade]}
            </Text>
            <UrgencyBadge urgency={booking.urgency} />
          </View>

          <Text variant="bodyMedium" style={styles.label}>
            Location
          </Text>
          <Text variant="bodyLarge" style={styles.value}>
            {booking.location}
          </Text>

          <Text variant="bodyMedium" style={styles.label}>
            Notes
          </Text>
          <Text variant="bodyLarge" style={styles.value}>
            {booking.notes}
          </Text>
        </Card.Content>
      </Card>

      <Text variant="titleMedium" style={styles.sectionTitle}>
        Update Status
      </Text>
      <SegmentedButtons
        value={booking.status}
        onValueChange={(value) => updateBookingStatus(booking.id, value as BookingStatus)}
        buttons={STATUS_OPTIONS.map((status) => ({
          value: status,
          label: BOOKING_STATUS_LABELS[status].split(' ')[0],
        }))}
        style={styles.segmented}
      />

      <Button
        mode="contained-tonal"
        icon="account"
        onPress={() => router.push(`/customer/${customer.id}`)}
        style={styles.customerButton}>
        View Customer Profile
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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  time: {
    fontWeight: '700',
    color: '#0D7377',
  },
  customerName: {
    fontWeight: '700',
    color: '#0D7377',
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
  sectionTitle: {
    fontWeight: '700',
    marginBottom: 12,
  },
  segmented: {
    marginBottom: 16,
  },
  customerButton: {
    marginTop: 4,
  },
});
