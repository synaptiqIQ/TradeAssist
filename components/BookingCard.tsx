import { StyleSheet, View } from 'react-native';
import { Card, Text } from 'react-native-paper';

import { StatusChip } from '@/components/StatusChip';
import { UrgencyBadge } from '@/components/UrgencyBadge';
import { Booking, TRADE_LABELS } from '@/types';
import { formatDisplayDate, formatTime } from '@/utils/dates';

interface BookingCardProps {
  booking: Booking;
  customerName: string;
  onPress: () => void;
}

export function BookingCard({ booking, customerName, onPress }: BookingCardProps) {
  return (
    <Card style={styles.card} onPress={onPress}>
      <Card.Content>
        <View style={styles.header}>
          <View style={styles.timeBlock}>
            <Text variant="titleSmall" style={styles.time}>
              {formatTime(booking.time)}
            </Text>
            <Text variant="bodySmall" style={styles.date}>
              {formatDisplayDate(booking.date)}
            </Text>
          </View>
          <StatusChip status={booking.status} />
        </View>
        <Text variant="titleSmall" style={styles.name}>
          {customerName}
        </Text>
        <View style={styles.metaRow}>
          <Text variant="labelMedium" style={styles.trade}>
            {TRADE_LABELS[booking.trade]}
          </Text>
          <UrgencyBadge urgency={booking.urgency} compact />
        </View>
        <Text variant="bodySmall" numberOfLines={1} style={styles.location}>
          {booking.location}
        </Text>
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  timeBlock: {
    flex: 1,
  },
  time: {
    fontWeight: '700',
    color: '#0D7377',
  },
  date: {
    opacity: 0.65,
  },
  name: {
    fontWeight: '600',
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  trade: {
    color: '#0D7377',
  },
  location: {
    opacity: 0.65,
  },
});
