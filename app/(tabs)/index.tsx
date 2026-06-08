import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingCard } from '@/components/BookingCard';
import { DashboardSection } from '@/components/DashboardSection';
import { EmptyState } from '@/components/EmptyState';
import { EnquiryCard } from '@/components/EnquiryCard';
import { useAppStore } from '@/store/useAppStore';
import { getTodayString } from '@/utils/dates';

export default function HomeScreen() {
  const businessProfile = useAppStore((state) => state.businessProfile);
  const enquiries = useAppStore((state) => state.enquiries);
  const bookings = useAppStore((state) => state.bookings);
  const customers = useAppStore((state) => state.customers);

  const customerNameById = useMemo(() => {
    return new Map(customers.map((customer) => [customer.id, customer.name]));
  }, [customers]);

  const newEnquiries = useMemo(
    () =>
      enquiries
        .filter((enquiry) => enquiry.status === 'new')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [enquiries],
  );

  const urgentEnquiries = useMemo(
    () =>
      enquiries
        .filter((enquiry) => enquiry.urgency === 'high' || enquiry.urgency === 'emergency')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [enquiries],
  );

  const todaysBookings = useMemo(() => {
    const today = getTodayString();
    return bookings
      .filter((booking) => booking.date === today)
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [bookings]);

  const pendingConfirmations = useMemo(
    () =>
      bookings
        .filter(
          (booking) =>
            booking.status === 'requested' || booking.status === 'needs_follow_up',
        )
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [bookings],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text variant="headlineSmall" style={styles.greeting}>
          G&apos;day{businessProfile ? `, ${businessProfile.name}` : ''}
        </Text>
        <Text variant="bodyMedium" style={styles.subtitle}>
          Here&apos;s what needs your attention today.
        </Text>

        <DashboardSection title="New Enquiries" count={newEnquiries.length}>
          {newEnquiries.length === 0 ? (
            <EmptyState title="No new enquiries" message="You're all caught up." />
          ) : (
            newEnquiries.slice(0, 3).map((enquiry) => (
              <EnquiryCard
                key={enquiry.id}
                enquiry={enquiry}
                customerName={customerNameById.get(enquiry.customerId) ?? 'Unknown'}
                onPress={() => router.push(`/enquiry/${enquiry.id}`)}
              />
            ))
          )}
        </DashboardSection>

        <DashboardSection title="Urgent Jobs" count={urgentEnquiries.length}>
          {urgentEnquiries.length === 0 ? (
            <EmptyState title="No urgent jobs" icon="✅" />
          ) : (
            urgentEnquiries.slice(0, 3).map((enquiry) => (
              <EnquiryCard
                key={enquiry.id}
                enquiry={enquiry}
                customerName={customerNameById.get(enquiry.customerId) ?? 'Unknown'}
                onPress={() => router.push(`/enquiry/${enquiry.id}`)}
              />
            ))
          )}
        </DashboardSection>

        <DashboardSection title="Today's Bookings" count={todaysBookings.length}>
          {todaysBookings.length === 0 ? (
            <EmptyState title="No bookings today" message="Enjoy the quiet day." />
          ) : (
            todaysBookings.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                customerName={customerNameById.get(booking.customerId) ?? 'Unknown'}
                onPress={() => router.push(`/booking/${booking.id}`)}
              />
            ))
          )}
        </DashboardSection>

        <DashboardSection title="Pending Confirmations" count={pendingConfirmations.length}>
          {pendingConfirmations.length === 0 ? (
            <EmptyState title="All confirmed" icon="✅" />
          ) : (
            pendingConfirmations.slice(0, 3).map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                customerName={customerNameById.get(booking.customerId) ?? 'Unknown'}
                onPress={() => router.push(`/booking/${booking.id}`)}
              />
            ))
          )}
        </DashboardSection>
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
  greeting: {
    fontWeight: '700',
    color: '#0D7377',
    marginBottom: 4,
  },
  subtitle: {
    marginBottom: 20,
    opacity: 0.75,
  },
});
