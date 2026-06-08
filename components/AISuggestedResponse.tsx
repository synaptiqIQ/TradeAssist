import { StyleSheet } from 'react-native';
import { Card, Text, TextInput } from 'react-native-paper';

interface AISuggestedResponseProps {
  value: string;
  onChangeText: (text: string) => void;
}

export function AISuggestedResponse({ value, onChangeText }: AISuggestedResponseProps) {
  return (
    <Card style={styles.card}>
      <Card.Content>
        <Text variant="titleSmall" style={styles.title}>
          🤖 AI Suggested Response
        </Text>
        <Text variant="bodySmall" style={styles.subtitle}>
          Edit before sending to your customer
        </Text>
        <TextInput
          mode="outlined"
          multiline
          numberOfLines={6}
          value={value}
          onChangeText={onChangeText}
          style={styles.input}
        />
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 16,
    backgroundColor: '#E8F5F5',
  },
  title: {
    fontWeight: '700',
    marginBottom: 4,
  },
  subtitle: {
    opacity: 0.7,
    marginBottom: 12,
  },
  input: {
    backgroundColor: '#FFFFFF',
  },
});
