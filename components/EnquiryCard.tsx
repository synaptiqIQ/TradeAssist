import { StyleSheet, View } from 'react-native';
import { Card, Text } from 'react-native-paper';

import { UrgencyBadge } from '@/components/UrgencyBadge';
import { Enquiry, TRADE_LABELS } from '@/types';
import { formatDisplayDateTime } from '@/utils/dates';

interface EnquiryCardProps {
  enquiry: Enquiry;
  customerName: string;
  onPress: () => void;
}

export function EnquiryCard({ enquiry, customerName, onPress }: EnquiryCardProps) {
  return (
    <Card style={styles.card} onPress={onPress}>
      <Card.Content>
        <View style={styles.header}>
          <Text variant="titleSmall" numberOfLines={1} style={styles.name}>
            {customerName}
          </Text>
          <UrgencyBadge urgency={enquiry.urgency} compact />
        </View>
        <Text variant="labelMedium" style={styles.trade}>
          {TRADE_LABELS[enquiry.trade]}
        </Text>
        <Text variant="bodyMedium" numberOfLines={2} style={styles.description}>
          {enquiry.description}
        </Text>
        <Text variant="bodySmall" style={styles.meta}>
          Preferred: {formatDisplayDateTime(enquiry.preferredDateTime)}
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
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  name: {
    flex: 1,
    fontWeight: '600',
  },
  trade: {
    color: '#0D7377',
    marginBottom: 4,
  },
  description: {
    marginBottom: 6,
  },
  meta: {
    opacity: 0.65,
  },
});
