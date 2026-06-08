import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Divider, List, Text, TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/useAppStore';
import { TRADE_LABELS } from '@/types';

export default function SettingsScreen() {
  const businessProfile = useAppStore((state) => state.businessProfile);
  const updateBusinessProfile = useAppStore((state) => state.updateBusinessProfile);
  const resetOnboarding = useAppStore((state) => state.resetOnboarding);

  const [name, setName] = useState(businessProfile?.name ?? '');
  const [phone, setPhone] = useState(businessProfile?.phone ?? '');
  const [email, setEmail] = useState(businessProfile?.email ?? '');
  const [serviceArea, setServiceArea] = useState(businessProfile?.serviceArea ?? '');

  const handleSave = () => {
    updateBusinessProfile({
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      serviceArea: serviceArea.trim(),
    });
  };

  const handleReset = () => {
    resetOnboarding();
    router.replace('/onboarding');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text variant="titleMedium" style={styles.sectionTitle}>
          Business Details
        </Text>
        {businessProfile ? (
          <Text variant="bodySmall" style={styles.tradeLabel}>
            Primary trade: {TRADE_LABELS[businessProfile.trade]}
          </Text>
        ) : null}

        <TextInput
          label="Business name"
          mode="outlined"
          value={name}
          onChangeText={setName}
          style={styles.input}
        />
        <TextInput
          label="Phone"
          mode="outlined"
          value={phone}
          onChangeText={setPhone}
          style={styles.input}
        />
        <TextInput
          label="Email"
          mode="outlined"
          value={email}
          onChangeText={setEmail}
          style={styles.input}
        />
        <TextInput
          label="Service area"
          mode="outlined"
          value={serviceArea}
          onChangeText={setServiceArea}
          style={styles.input}
        />

        <Button mode="contained" onPress={handleSave} style={styles.saveButton}>
          Save changes
        </Button>

        <Divider style={styles.divider} />

        <Text variant="titleMedium" style={styles.sectionTitle}>
          Integrations
        </Text>
        <List.Section>
          <List.Item
            title="Connect email"
            description="Coming soon"
            left={(props) => <List.Icon {...props} icon="email" />}
            disabled
          />
          <List.Item
            title="Connect SMS"
            description="Coming soon"
            left={(props) => <List.Icon {...props} icon="message-text" />}
            disabled
          />
          <List.Item
            title="Connect calendar"
            description="Coming soon"
            left={(props) => <List.Icon {...props} icon="calendar" />}
            disabled
          />
        </List.Section>

        <Divider style={styles.divider} />

        <Button mode="outlined" onPress={handleReset} textColor="#C62828">
          Reset onboarding (demo)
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
    padding: 16,
    paddingBottom: 32,
  },
  sectionTitle: {
    fontWeight: '700',
    marginBottom: 8,
    color: '#0D7377',
  },
  tradeLabel: {
    marginBottom: 12,
    opacity: 0.7,
  },
  input: {
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  saveButton: {
    marginTop: 4,
    marginBottom: 8,
  },
  divider: {
    marginVertical: 20,
  },
});
