import { StyleSheet } from 'react-native';
import { Chip } from 'react-native-paper';

import { Urgency, URGENCY_LABELS } from '@/types';

const URGENCY_COLORS: Record<Urgency, string> = {
  emergency: '#C62828',
  high: '#EF6C00',
  medium: '#F9A825',
  low: '#558B2F',
};

interface UrgencyBadgeProps {
  urgency: Urgency;
  compact?: boolean;
}

export function UrgencyBadge({ urgency, compact }: UrgencyBadgeProps) {
  return (
    <Chip
      compact={compact}
      mode="flat"
      style={[styles.chip, { backgroundColor: `${URGENCY_COLORS[urgency]}22` }]}
      textStyle={[
        styles.text,
        compact && styles.compactText,
        { color: URGENCY_COLORS[urgency] },
      ]}>
      {URGENCY_LABELS[urgency]}
    </Chip>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
  },
  text: {
    fontWeight: '600',
  },
  compactText: {
    fontSize: 11,
  },
});
