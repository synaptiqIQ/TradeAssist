import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Text, TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BUSINESS_TYPES } from '@/data/businessTypes';
import { useAppStore } from '@/store/useAppStore';
import { TRADE_LABELS, TradeType } from '@/types';

const ONBOARDING_TRADES: TradeType[] = BUSINESS_TYPES.map((item) => item.id);

export default function OnboardingScreen() {
  const onboardingComplete = useAppStore(
    (state) => state.businessProfile?.onboardingComplete,
  );
  const completeOnboarding = useAppStore((state) => state.completeOnboarding);
  const [name, setName] = useState('');
  const [trade, setTrade] = useState<TradeType>('plumber');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [serviceArea, setServiceArea] = useState('');
  const [servicesOffered, setServicesOffered] = useState('');
  const [jobsNotAccepted, setJobsNotAccepted] = useState('');
  const [minimumJobValue, setMinimumJobValue] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const isValid =
    name.trim() &&
    phone.trim() &&
    email.trim() &&
    serviceArea.trim() &&
    servicesOffered.trim();

  useEffect(() => {
    if (onboardingComplete) {
      router.replace('/(tabs)');
    }
  }, [onboardingComplete]);

  const handleSubmit = () => {
    setSubmitted(true);
    if (!isValid) return;

    completeOnboarding({
      name: name.trim(),
      trade,
      phone: phone.trim(),
      email: email.trim(),
      serviceArea: serviceArea.trim(),
      servicesOffered: servicesOffered.trim(),
      jobsNotAccepted: jobsNotAccepted.trim(),
      minimumJobValue: minimumJobValue.trim(),
      websiteUrl: websiteUrl.trim(),
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text variant="headlineMedium" style={styles.title}>
          Welcome to TradeAssist
        </Text>
        <Text variant="bodyLarge" style={styles.subtitle}>
          Set up your business profile to start managing enquiries and bookings.
        </Text>

        <TextInput
          label="Business name"
          mode="outlined"
          value={name}
          onChangeText={setName}
          style={styles.input}
        />
        {submitted && !name.trim() ? (
          <HelperText type="error">Business name is required</HelperText>
        ) : null}

        <Text variant="titleSmall" style={styles.sectionLabel}>
          Primary trade
        </Text>
        <View style={styles.chipRow}>
          {ONBOARDING_TRADES.map((tradeType) => (
            <Chip
              key={tradeType}
              selected={trade === tradeType}
              onPress={() => setTrade(tradeType)}
              style={styles.chip}>
              {TRADE_LABELS[tradeType]}
            </Chip>
          ))}
        </View>

        <TextInput
          label="Phone"
          mode="outlined"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
          style={styles.input}
        />
        {submitted && !phone.trim() ? (
          <HelperText type="error">Phone is required</HelperText>
        ) : null}

        <TextInput
          label="Email"
          mode="outlined"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
          style={styles.input}
        />
        {submitted && !email.trim() ? (
          <HelperText type="error">Email is required</HelperText>
        ) : null}

        <TextInput
          label="Service area"
          mode="outlined"
          placeholder="e.g. Melbourne inner suburbs"
          value={serviceArea}
          onChangeText={setServiceArea}
          style={styles.input}
        />
        {submitted && !serviceArea.trim() ? (
          <HelperText type="error">Service area is required</HelperText>
        ) : null}

        <TextInput
          label="Services offered"
          mode="outlined"
          placeholder="e.g. burst pipes, blocked drains, hot water"
          value={servicesOffered}
          onChangeText={setServicesOffered}
          style={styles.input}
        />
        {submitted && !servicesOffered.trim() ? (
          <HelperText type="error">Services offered is required</HelperText>
        ) : null}

        <TextInput
          label="Jobs not accepted"
          mode="outlined"
          placeholder="e.g. no gas fitting"
          value={jobsNotAccepted}
          onChangeText={setJobsNotAccepted}
          style={styles.input}
        />

        <TextInput
          label="Minimum job value (placeholder)"
          mode="outlined"
          placeholder="e.g. 150"
          value={minimumJobValue}
          onChangeText={setMinimumJobValue}
          style={styles.input}
        />

        <TextInput
          label="Website URL (future analysis)"
          mode="outlined"
          autoCapitalize="none"
          placeholder="https://example.com"
          value={websiteUrl}
          onChangeText={setWebsiteUrl}
          style={styles.input}
        />

        <Button mode="contained" onPress={handleSubmit} style={styles.button}>
          Get started
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  container: {
    padding: 24,
    paddingBottom: 40,
  },
  title: {
    fontWeight: '700',
    marginBottom: 8,
    color: '#0D7377',
  },
  subtitle: {
    marginBottom: 24,
    opacity: 0.8,
  },
  sectionLabel: {
    marginBottom: 8,
    fontWeight: '600',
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
  button: {
    marginTop: 16,
    paddingVertical: 4,
  },
});
