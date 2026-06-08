import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Button, Chip } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { EnquiryCard } from '@/components/EnquiryCard';
import { isUrgent, useAppStore } from '@/store/useAppStore';
import { Enquiry } from '@/types';

type Filter = 'all' | 'urgent' | 'new';

export default function EnquiriesScreen() {
  const enquiries = useAppStore((state) => state.enquiries);
  const getCustomerById = useAppStore((state) => state.getCustomerById);
  const [filter, setFilter] = useState<Filter>('all');

  const filteredEnquiries = useMemo(() => {
    const sorted = [...enquiries].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    if (filter === 'urgent') {
      return sorted.filter((enquiry) => isUrgent(enquiry.urgency));
    }

    if (filter === 'new') {
      return sorted.filter((enquiry) => enquiry.status === 'new');
    }

    return sorted;
  }, [enquiries, filter]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.filters}>
        {(['all', 'urgent', 'new'] as Filter[]).map((value) => (
          <Chip
            key={value}
            selected={filter === value}
            onPress={() => setFilter(value)}
            style={styles.chip}>
            {value === 'all' ? 'All' : value === 'urgent' ? 'Urgent' : 'New'}
          </Chip>
        ))}
      </View>
      <View style={styles.intakeAction}>
        <Button
          mode="outlined"
          icon="robot"
          onPress={() => router.push('/intake/index' as never)}>
          Open Mock Intake Flow
        </Button>
      </View>

      <FlatList
        data={filteredEnquiries}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <EmptyState
            title="No enquiries found"
            message="Try a different filter or check back later."
          />
        }
        renderItem={({ item }: { item: Enquiry }) => (
          <EnquiryCard
            enquiry={item}
            customerName={getCustomerById(item.customerId)?.name ?? 'Unknown'}
            onPress={() => router.push(`/enquiry/${item.id}`)}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  filters: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  chip: {
    marginRight: 4,
  },
  list: {
    padding: 16,
    paddingBottom: 32,
  },
  intakeAction: {
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
});
