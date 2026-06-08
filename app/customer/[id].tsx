import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Divider, List, Text } from 'react-native-paper';

import { BookingCard } from '@/components/BookingCard';
import { EnquiryCard } from '@/components/EnquiryCard';
import { EmptyState } from '@/components/EmptyState';
import { useAppStore } from '@/store/useAppStore';

export default function CustomerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const getCustomerById = useAppStore((state) => state.getCustomerById);
  const enquiries = useAppStore((state) => state.enquiries);
  const bookings = useAppStore((state) => state.bookings);

  const customer = getCustomerById(id);

  if (!customer) {
    return (
      <View style={styles.centered}>
        <Text>Customer not found.</Text>
      </View>
    );
  }

  const customerEnquiries = enquiries.filter((enquiry) => enquiry.customerId === customer.id);
  const customerBookings = bookings.filter((booking) => booking.customerId === customer.id);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="headlineSmall" style={styles.name}>
            {customer.name}
          </Text>
          <List.Item
            title="Phone"
            description={customer.phone}
            left={(props) => <List.Icon {...props} icon="phone" />}
          />
          <List.Item
            title="Email"
            description={customer.email}
            left={(props) => <List.Icon {...props} icon="email" />}
          />
          <List.Item
            title="Address"
            description={customer.address}
            left={(props) => <List.Icon {...props} icon="map-marker" />}
          />
        </Card.Content>
      </Card>

      <Text variant="titleMedium" style={styles.sectionTitle}>
        Enquiries ({customerEnquiries.length})
      </Text>
      {customerEnquiries.length === 0 ? (
        <EmptyState title="No enquiries" />
      ) : (
        customerEnquiries.map((enquiry) => (
          <EnquiryCard
            key={enquiry.id}
            enquiry={enquiry}
            customerName={customer.name}
            onPress={() => router.push(`/enquiry/${enquiry.id}`)}
          />
        ))
      )}

      <Divider style={styles.divider} />

      <Text variant="titleMedium" style={styles.sectionTitle}>
        Bookings ({customerBookings.length})
      </Text>
      {customerBookings.length === 0 ? (
        <EmptyState title="No bookings" />
      ) : (
        customerBookings.map((booking) => (
          <BookingCard
            key={booking.id}
            booking={booking}
            customerName={customer.name}
            onPress={() => router.push(`/booking/${booking.id}`)}
          />
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 32,
    backgroundColor: '#F5F7FA',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    marginBottom: 20,
  },
  name: {
    fontWeight: '700',
    color: '#0D7377',
    marginBottom: 8,
  },
  sectionTitle: {
    fontWeight: '700',
    marginBottom: 12,
  },
  divider: {
    marginVertical: 20,
  },
});
