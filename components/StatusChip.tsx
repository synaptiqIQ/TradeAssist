import { StyleSheet } from 'react-native';
import { Chip } from 'react-native-paper';

import { BOOKING_STATUS_LABELS, BookingStatus } from '@/types';

const STATUS_COLORS: Record<BookingStatus, string> = {
  requested: '#1565C0',
  confirmed: '#2E7D32',
  needs_follow_up: '#EF6C00',
  completed: '#546E7A',
  cancelled: '#9E9E9E',
};

interface StatusChipProps {
  status: BookingStatus;
}

export function StatusChip({ status }: StatusChipProps) {
  return (
    <Chip
      compact
      mode="flat"
      style={[styles.chip, { backgroundColor: `${STATUS_COLORS[status]}22` }]}
      textStyle={[styles.text, { color: STATUS_COLORS[status] }]}>
      {BOOKING_STATUS_LABELS[status]}
    </Chip>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
  },
  text: {
    fontWeight: '600',
    fontSize: 11,
  },
});
