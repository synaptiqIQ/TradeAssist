import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingCard } from '@/components/BookingCard';
import { EmptyState } from '@/components/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { Booking } from '@/types';
import { getTodayString, getTomorrowString } from '@/utils/dates';

interface BookingGroup {
  title: string;
  bookings: Booking[];
}

export default function BookingsScreen() {
  const bookings = useAppStore((state) => state.bookings);
  const getCustomerById = useAppStore((state) => state.getCustomerById);

  const groups = useMemo(() => {
    const today = getTodayString();
    const tomorrow = getTomorrowString();
    const sorted = [...bookings].sort((a, b) =>
      `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`),
    );

    const result: BookingGroup[] = [
      { title: 'Today', bookings: sorted.filter((b) => b.date === today) },
      { title: 'Tomorrow', bookings: sorted.filter((b) => b.date === tomorrow) },
      {
        title: 'Upcoming',
        bookings: sorted.filter((b) => b.date !== today && b.date !== tomorrow),
      },
    ];

    return result.filter((group) => group.bookings.length > 0);
  }, [bookings]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        {groups.length === 0 ? (
          <EmptyState title="No bookings scheduled" message="Bookings will appear here." />
        ) : (
          groups.map((group) => (
            <View key={group.title} style={styles.section}>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                {group.title}
              </Text>
              {group.bookings.map((booking) => (
                <BookingCard
                  key={booking.id}
                  booking={booking}
                  customerName={getCustomerById(booking.customerId)?.name ?? 'Unknown'}
                  onPress={() => router.push(`/booking/${booking.id}`)}
                />
              ))}
            </View>
          ))
        )}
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
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontWeight: '700',
    marginBottom: 12,
    color: '#0D7377',
  },
});
