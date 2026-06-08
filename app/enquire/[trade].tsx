import { useLocalSearchParams } from 'expo-router';
import { ChangeEvent, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Text, TextInput } from 'react-native-paper';

import { getBusinessTypeById } from '@/data/businessTypes';
import { parseTradeParam, useAppStore } from '@/store/useAppStore';
import { TRADE_LABELS, Urgency, URGENCY_LABELS } from '@/types';

const URGENCY_OPTIONS: Urgency[] = ['low', 'medium', 'high', 'emergency'];

export default function WebEnquiryFormScreen() {
  const { trade: tradeParam } = useLocalSearchParams<{ trade: string }>();
  const trade = parseTradeParam(tradeParam);
  const businessType = getBusinessTypeById(trade);
  const extensionFields = businessType.tradeFields;
  const addEnquiryFromWebForm = useAppStore((state) => state.addEnquiryFromWebForm);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [preferredDateTime, setPreferredDateTime] = useState('');
  const [description, setDescription] = useState('');
  const [urgency, setUrgency] = useState<Urgency>('medium');
  const [photoNames, setPhotoNames] = useState<string[]>([]);
  const [extensionAnswers, setExtensionAnswers] = useState<Record<string, string | boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [success, setSuccess] = useState(false);

  const requiredDynamicMissing = useMemo(
    () =>
      extensionFields.some((field) => {
        if (!field.required) return false;
        const value = extensionAnswers[field.id];
        if (field.inputType === 'boolean') return typeof value !== 'boolean';
        return typeof value !== 'string' || value.trim() === '';
      }),
    [extensionAnswers, extensionFields],
  );

  const isValid =
    name.trim() &&
    phone.trim() &&
    email.trim() &&
    address.trim() &&
    description.trim() &&
    !requiredDynamicMissing;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;
    setPhotoNames(Array.from(files).map((file) => file.name));
  };

  const handleSubmit = () => {
    setSubmitted(true);
    if (!isValid) return;

    addEnquiryFromWebForm({
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      trade,
      urgency,
      preferredDateTime: preferredDateTime.trim() || new Date().toISOString(),
      description: description.trim(),
      photoNames,
      extensionAnswers,
      rawAnswers: extensionAnswers,
      serviceType:
        typeof extensionAnswers.serviceType === 'string'
          ? extensionAnswers.serviceType
          : undefined,
    });
    setSuccess(true);
  };

  const handleDynamicTextChange = (fieldId: string, value: string) => {
    setExtensionAnswers((prev) => ({ ...prev, [fieldId]: value }));
  };

  const handleDynamicBooleanChange = (fieldId: string, value: boolean) => {
    setExtensionAnswers((prev) => ({ ...prev, [fieldId]: value }));
  };

  if (success) {
    return (
      <View style={styles.successContainer}>
        <Text variant="headlineSmall" style={styles.successTitle}>
          Thanks, {name}!
        </Text>
        <Text variant="bodyLarge" style={styles.successMessage}>
          Your {TRADE_LABELS[trade].toLowerCase()} enquiry has been received. We&apos;ll be in
          touch shortly with a personalised response.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.form}>
        <Text variant="headlineMedium" style={styles.title}>
          {businessType.name} Enquiry
        </Text>
        <Text variant="bodyLarge" style={styles.subtitle}>
          Share the details below so we can qualify the job before we respond.
        </Text>

        <TextInput label="Full name" mode="outlined" value={name} onChangeText={setName} style={styles.input} />
        {submitted && !name.trim() ? <HelperText type="error">Name is required</HelperText> : null}

        <TextInput label="Phone" mode="outlined" keyboardType="phone-pad" value={phone} onChangeText={setPhone} style={styles.input} />
        {submitted && !phone.trim() ? <HelperText type="error">Phone is required</HelperText> : null}

        <TextInput label="Email" mode="outlined" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} style={styles.input} />
        {submitted && !email.trim() ? <HelperText type="error">Email is required</HelperText> : null}

        <TextInput label="Address" mode="outlined" value={address} onChangeText={setAddress} style={styles.input} />
        {submitted && !address.trim() ? <HelperText type="error">Address is required</HelperText> : null}

        <TextInput
          label="Preferred date/time"
          mode="outlined"
          placeholder="e.g. Tomorrow morning"
          value={preferredDateTime}
          onChangeText={setPreferredDateTime}
          style={styles.input}
        />

        <Text variant="titleSmall" style={styles.sectionLabel}>
          Urgency
        </Text>
        <View style={styles.chipRow}>
          {URGENCY_OPTIONS.map((option) => (
            <Chip
              key={option}
              selected={urgency === option}
              onPress={() => setUrgency(option)}
              style={styles.chip}>
              {URGENCY_LABELS[option]}
            </Chip>
          ))}
        </View>

        <TextInput
          label="Job description"
          mode="outlined"
          multiline
          numberOfLines={5}
          value={description}
          onChangeText={setDescription}
          style={styles.input}
        />
        {submitted && !description.trim() ? (
          <HelperText type="error">Description is required</HelperText>
        ) : null}

        {extensionFields.length > 0 ? (
          <>
            <Text variant="titleSmall" style={styles.sectionLabel}>
              Trade-specific details
            </Text>
            {extensionFields.map((field) => {
              const value = extensionAnswers[field.id];
              const showError =
                submitted &&
                field.required &&
                (field.inputType === 'boolean'
                  ? typeof value !== 'boolean'
                  : typeof value !== 'string' || value.trim() === '');

              if (field.inputType === 'boolean') {
                return (
                  <View key={field.id} style={styles.dynamicFieldBlock}>
                    <Text variant="bodyMedium" style={styles.dynamicFieldLabel}>
                      {field.label}
                      {field.required ? ' *' : ''}
                    </Text>
                    <View style={styles.chipRow}>
                      <Chip
                        selected={value === true}
                        onPress={() => handleDynamicBooleanChange(field.id, true)}
                        style={styles.chip}>
                        Yes
                      </Chip>
                      <Chip
                        selected={value === false}
                        onPress={() => handleDynamicBooleanChange(field.id, false)}
                        style={styles.chip}>
                        No
                      </Chip>
                    </View>
                    {showError ? (
                      <HelperText type="error">Please choose Yes or No</HelperText>
                    ) : null}
                  </View>
                );
              }

              if (field.inputType === 'select') {
                return (
                  <View key={field.id} style={styles.dynamicFieldBlock}>
                    <Text variant="bodyMedium" style={styles.dynamicFieldLabel}>
                      {field.label}
                      {field.required ? ' *' : ''}
                    </Text>
                    <View style={styles.chipRow}>
                      {(field.options ?? []).map((option) => (
                        <Chip
                          key={option}
                          selected={value === option}
                          onPress={() => handleDynamicTextChange(field.id, option)}
                          style={styles.chip}>
                          {option}
                        </Chip>
                      ))}
                    </View>
                    {showError ? (
                      <HelperText type="error">Please select an option</HelperText>
                    ) : null}
                  </View>
                );
              }

              return (
                <View key={field.id} style={styles.dynamicFieldBlock}>
                  <TextInput
                    label={`${field.label}${field.required ? ' *' : ''}`}
                    mode="outlined"
                    value={typeof value === 'string' ? value : ''}
                    onChangeText={(text) => handleDynamicTextChange(field.id, text)}
                    style={styles.input}
                  />
                  {showError ? (
                    <HelperText type="error">This field is required</HelperText>
                  ) : null}
                </View>
              );
            })}
          </>
        ) : null}

        {Platform.OS === 'web' ? (
          <View style={styles.uploadSection}>
            <Text variant="titleSmall" style={styles.sectionLabel}>
              Upload photos (optional)
            </Text>
            <Text variant="bodySmall" style={styles.uploadNote}>
              Upload is simulated in this prototype — filenames are stored only.
            </Text>
            <input type="file" accept="image/*" multiple onChange={handleFileChange} />
            {photoNames.length > 0 ? (
              <Text variant="bodySmall" style={styles.fileList}>
                {photoNames.join(', ')}
              </Text>
            ) : null}
          </View>
        ) : (
          <Text variant="bodySmall" style={styles.uploadNote}>
            Photo upload is available on the web enquiry form.
          </Text>
        )}

        <Button mode="contained" onPress={handleSubmit} style={styles.submitButton}>
          Submit Enquiry
        </Button>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#F5F7FA',
    alignItems: 'center',
    padding: 24,
  },
  form: {
    width: '100%',
    maxWidth: 600,
  },
  title: {
    fontWeight: '700',
    color: '#0D7377',
    marginBottom: 8,
  },
  subtitle: {
    marginBottom: 24,
    opacity: 0.8,
  },
  sectionLabel: {
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    marginBottom: 4,
  },
  input: {
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  uploadSection: {
    marginBottom: 16,
  },
  dynamicFieldBlock: {
    marginBottom: 8,
  },
  dynamicFieldLabel: {
    marginBottom: 8,
    fontWeight: '500',
  },
  uploadNote: {
    opacity: 0.7,
    marginBottom: 8,
  },
  fileList: {
    marginTop: 8,
    opacity: 0.7,
  },
  submitButton: {
    marginTop: 8,
    paddingVertical: 4,
  },
  successContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: '#F5F7FA',
  },
  successTitle: {
    fontWeight: '700',
    color: '#0D7377',
    marginBottom: 12,
    textAlign: 'center',
  },
  successMessage: {
    textAlign: 'center',
    opacity: 0.85,
    maxWidth: 480,
  },
});
