import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { ChangeEvent, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Text, TextInput } from 'react-native-paper';

import { DynamicQualificationField } from '@/types/intelligence';
import { isFieldVisible } from '@/data/intelligence/engine';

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
  const [timeWindowDrafts, setTimeWindowDrafts] = useState<
    Record<string, { date: string; time: string }>
  >({});
  const [activePicker, setActivePicker] = useState<{
    fieldId: string;
    mode: 'date' | 'time';
    value: Date;
  } | null>(null);

  const parseDateValue = (value: string | boolean | undefined): Date => {
    if (typeof value !== 'string' || !value.trim()) {
      return new Date();
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return new Date();
    }
    return parsed;
  };

  const formatDateTimeLabel = (value: string | boolean | undefined): string => {
    if (typeof value !== 'string' || !value.trim()) {
      return 'Not selected';
    }
    const parsed = parseDateValue(value);
    return parsed.toLocaleString();
  };

  const formatDateForDisplay = (dateValue: string): string => {
    if (!dateValue) return '';
    const parsed = new Date(`${dateValue}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return dateValue;
    return parsed.toLocaleDateString(undefined, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const formatTimeForDisplay = (timeValue: string): string => {
    if (!timeValue) return '';
    const parsed = new Date(`2000-01-01T${timeValue}:00`);
    if (Number.isNaN(parsed.getTime())) return timeValue;
    return parsed.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const toDateInputValue = (value: string | boolean | undefined): string => {
    const date = parseDateValue(value);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const toTimeInputValue = (value: string | boolean | undefined): string => {
    const date = parseDateValue(value);
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const getTimeWindowDraft = (fieldId: string, value: string | boolean | undefined) => {
    const existing = timeWindowDrafts[fieldId];
    if (existing) return existing;
    return {
      date: toDateInputValue(value),
      time: toTimeInputValue(value),
    };
  };

  const setTimeWindowDraft = (
    fieldId: string,
    value: string | boolean | undefined,
    next: Partial<{ date: string; time: string }>,
  ) => {
    const current = getTimeWindowDraft(fieldId, value);
    const updated = { ...current, ...next };
    setTimeWindowDrafts((prev) => ({
      ...prev,
      [fieldId]: updated,
    }));
    return updated;
  };

  const applyTimeWindowDraft = (fieldId: string, draft: { date: string; time: string }) => {
    if (!draft.date) return;

    let effectiveTime = draft.time;
    if (!effectiveTime) {
      const currentValue = answers[fieldId];
      if (typeof currentValue === 'string' && currentValue.trim()) {
        effectiveTime = toTimeInputValue(currentValue);
      } else {
        effectiveTime = '09:00';
      }
    }

    const combined = new Date(`${draft.date}T${effectiveTime}:00`);
    if (Number.isNaN(combined.getTime())) return;
    onChange(fieldId, combined.toISOString());
    setTimeWindowDrafts((prev) => ({
      ...prev,
      [fieldId]: { date: draft.date, time: effectiveTime },
    }));
  };

  const updateDatePart = (
    existing: Date,
    incoming: Date,
    mode: 'date' | 'time',
  ): Date => {
    const next = new Date(existing);
    if (mode === 'date') {
      next.setFullYear(incoming.getFullYear(), incoming.getMonth(), incoming.getDate());
      return next;
    }
    next.setHours(incoming.getHours(), incoming.getMinutes(), 0, 0);
    return next;
  };

  return (
    <>
      {fields.map((field) => {
        if (!isFieldVisible(field, answers)) {
          return null;
        }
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

        if (field.fieldType === 'time_window' || field.fieldType === 'date') {
          const currentDate = parseDateValue(value);
          const draft = getTimeWindowDraft(field.id, value);
          const showError = submitted && isMissing(field, value);

          return (
            <View key={field.id} style={styles.block}>
              <Text style={styles.label}>
                {field.label}
                {field.required ? ' *' : ''}
              </Text>

              {Platform.OS === 'web' ? (
                <>
                  <Text variant="bodySmall" style={styles.timeHint}>
                    Preferred date
                  </Text>
                  <View style={styles.webDateWrapper}>
                    <input
                      type="date"
                      value={draft.date}
                      onChange={(event: ChangeEvent<HTMLInputElement>) => {
                        const nextDraft = setTimeWindowDraft(field.id, value, {
                          date: event.target.value,
                        });
                        applyTimeWindowDraft(field.id, nextDraft);
                        event.target.blur();
                      }}
                    />
                  </View>
                  <Text variant="bodySmall" style={styles.timeHint}>
                    Preferred time
                  </Text>
                  <View style={styles.webDateWrapper}>
                    <input
                      type="time"
                      value={draft.time}
                      onChange={(event: ChangeEvent<HTMLInputElement>) => {
                        const nextDraft = setTimeWindowDraft(field.id, value, {
                          time: event.target.value,
                        });
                        applyTimeWindowDraft(field.id, nextDraft);
                        event.target.blur();
                      }}
                    />
                  </View>
                  <Button
                    mode="text"
                    onPress={() => {
                      setTimeWindowDrafts((prev) => ({
                        ...prev,
                        [field.id]: { date: '', time: '' },
                      }));
                      onChange(field.id, '');
                    }}>
                    Clear
                  </Button>
                </>
              ) : (
                <>
                  <Text variant="bodySmall" style={styles.timeHint}>
                    Preferred date
                  </Text>
                  <TextInput
                    mode="outlined"
                    value={formatDateForDisplay(draft.date)}
                    editable={false}
                    style={styles.input}
                  />
                  <Text variant="bodySmall" style={styles.timeHint}>
                    Preferred time
                  </Text>
                  <TextInput
                    mode="outlined"
                    value={formatTimeForDisplay(draft.time)}
                    editable={false}
                    style={styles.input}
                  />
                  <View style={styles.pickerActions}>
                    <Button
                      mode="outlined"
                      onPress={() =>
                        setActivePicker({
                          fieldId: field.id,
                          mode: 'date',
                          value: parseDateValue(`${draft.date}T${draft.time || '09:00'}:00`),
                        })
                      }>
                      Select Date
                    </Button>
                    <Button
                      mode="outlined"
                      onPress={() =>
                        setActivePicker({
                          fieldId: field.id,
                          mode: 'time',
                          value: parseDateValue(`${draft.date}T${draft.time || '09:00'}:00`),
                        })
                      }>
                      Select Time
                    </Button>
                  </View>
                  {activePicker?.fieldId === field.id ? (
                    <DateTimePicker
                      value={activePicker.value}
                      mode={activePicker.mode}
                      is24Hour={false}
                      onChange={(event: DateTimePickerEvent, selectedDate?: Date) => {
                        if (event.type === 'dismissed' || !selectedDate) {
                          setActivePicker(null);
                          return;
                        }
                        const updated = updateDatePart(
                          currentDate,
                          selectedDate,
                          activePicker.mode,
                        );
                        const nextDraft = setTimeWindowDraft(field.id, value, {
                          date: toDateInputValue(updated.toISOString()),
                          time: toTimeInputValue(updated.toISOString()),
                        });
                        applyTimeWindowDraft(field.id, nextDraft);
                        setActivePicker(null);
                      }}
                    />
                  ) : null}
                  <Button
                    mode="text"
                    onPress={() => {
                      setTimeWindowDrafts((prev) => ({
                        ...prev,
                        [field.id]: { date: '', time: '' },
                      }));
                      onChange(field.id, '');
                    }}>
                    Clear
                  </Button>
                </>
              )}
              <Text variant="bodySmall" style={styles.currentValue}>
                Selected: {formatDateTimeLabel(value)}
              </Text>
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
  pickerActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
  },
  webDateWrapper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d6d6d6',
    padding: 10,
    marginBottom: 8,
  },
  timeHint: {
    marginTop: 4,
    marginBottom: 4,
    opacity: 0.7,
  },
  currentValue: {
    marginTop: 6,
    opacity: 0.7,
  },
});
