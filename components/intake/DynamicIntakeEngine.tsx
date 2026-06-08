import { StyleSheet, View } from 'react-native';
import { Chip, HelperText, Text, TextInput } from 'react-native-paper';

import { DynamicQualificationField } from '@/types/intelligence';

interface DynamicIntakeEngineProps {
  fields: DynamicQualificationField[];
  answers: Record<string, string | boolean>;
  submitted: boolean;
  onChange: (fieldId: string, value: string | boolean) => void;
}

function isMissing(field: DynamicQualificationField, value: string | boolean | undefined): boolean {
  if (!field.required) return false;
  if (field.fieldType === 'boolean') return typeof value !== 'boolean';
  return typeof value !== 'string' || value.trim() === '';
}

export function DynamicIntakeEngine({
  fields,
  answers,
  submitted,
  onChange,
}: DynamicIntakeEngineProps) {
  return (
    <>
      {fields.map((field) => {
        const value = answers[field.id];
        const showError = submitted && isMissing(field, value);

        if (field.fieldType === 'boolean') {
          return (
            <View key={field.id} style={styles.block}>
              <Text style={styles.label}>
                {field.label}
                {field.required ? ' *' : ''}
              </Text>
              <View style={styles.chipRow}>
                <Chip selected={value === true} onPress={() => onChange(field.id, true)}>
                  Yes
                </Chip>
                <Chip selected={value === false} onPress={() => onChange(field.id, false)}>
                  No
                </Chip>
              </View>
              {showError ? <HelperText type="error">Required</HelperText> : null}
            </View>
          );
        }

        if (field.fieldType === 'select') {
          return (
            <View key={field.id} style={styles.block}>
              <Text style={styles.label}>
                {field.label}
                {field.required ? ' *' : ''}
              </Text>
              <View style={styles.chipRow}>
                {(field.options ?? []).map((option) => (
                  <Chip
                    key={option.value}
                    selected={value === option.value}
                    onPress={() => onChange(field.id, option.value)}>
                    {option.label}
                  </Chip>
                ))}
              </View>
              {showError ? <HelperText type="error">Required</HelperText> : null}
            </View>
          );
        }

        return (
          <View key={field.id} style={styles.block}>
            <TextInput
              label={`${field.label}${field.required ? ' *' : ''}`}
              mode="outlined"
              value={typeof value === 'string' ? value : ''}
              onChangeText={(text) => onChange(field.id, text)}
              style={styles.input}
              multiline={field.fieldType === 'textarea'}
              numberOfLines={field.fieldType === 'textarea' ? 4 : 1}
            />
            {showError ? <HelperText type="error">Required</HelperText> : null}
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  block: {
    marginBottom: 8,
  },
  label: {
    marginBottom: 6,
    fontWeight: '500',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
  },
});
