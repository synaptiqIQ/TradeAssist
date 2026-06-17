import { create } from 'zustand';

import { mockBookings } from '@/data/mockBookings';
import { mockCustomers } from '@/data/mockCustomers';
import { mockEnquiries } from '@/data/mockEnquiries';
import { generateMockQualifiedSummary } from '@/data/mockIntakeAgent';
import { getSuggestedResponse } from '@/data/mockResponses';
import {
  Booking,
  BookingStatus,
  BusinessProfile,
  Customer,
  Enquiry,
  IntakeSession,
  TradeType,
  TRADE_TYPES,
  Urgency,
  WebEnquiryPayload,
} from '@/types';
import { getTodayString } from '@/utils/dates';

interface AppState {
  businessProfile: BusinessProfile | null;
  enquiries: Enquiry[];
  bookings: Booking[];
  customers: Customer[];
  intakeSessions: IntakeSession[];
  completeOnboarding: (profile: Omit<BusinessProfile, 'onboardingComplete'>) => void;
  resetOnboarding: () => void;
  updateBusinessProfile: (updates: Partial<Omit<BusinessProfile, 'onboardingComplete'>>) => void;
  markEnquiryResponded: (id: string) => void;
  updateBookingStatus: (id: string, status: BookingStatus) => void;
  addEnquiryFromWebForm: (payload: WebEnquiryPayload) => string;
  getCustomerById: (id: string) => Customer | undefined;
  getEnquiryById: (id: string) => Enquiry | undefined;
  getBookingById: (id: string) => Booking | undefined;
  getSuggestedResponseText: (enquiryId: string) => string;
  getNewEnquiries: () => Enquiry[];
  getUrgentEnquiries: () => Enquiry[];
  getTodaysBookings: () => Booking[];
  getPendingConfirmations: () => Booking[];
}

export const useAppStore = create<AppState>((set, get) => ({
  businessProfile: null,
  enquiries: mockEnquiries,
  bookings: mockBookings,
  customers: mockCustomers,
  intakeSessions: [],

  completeOnboarding: (profile) => {
    set({
      businessProfile: {
        ...profile,
        onboardingComplete: true,
      },
    });
  },

  resetOnboarding: () => {
    set({ businessProfile: null });
  },

  updateBusinessProfile: (updates) => {
    const current = get().businessProfile;
    if (!current) return;
    set({
      businessProfile: {
        ...current,
        ...updates,
      },
    });
  },

  markEnquiryResponded: (id) => {
    set((state) => ({
      enquiries: state.enquiries.map((enquiry) =>
        enquiry.id === id ? { ...enquiry, status: 'responded' } : enquiry,
      ),
    }));
  },

  updateBookingStatus: (id, status) => {
    set((state) => ({
      bookings: state.bookings.map((booking) =>
        booking.id === id ? { ...booking, status } : booking,
      ),
    }));
  },

  addEnquiryFromWebForm: (payload) => {
    const customerId = `cust-${Date.now()}`;
    const enquiryId = `enq-${Date.now()}`;
    const intakeSessionId = payload.intakeSessionId ?? `session-${Date.now()}`;
    const rawAnswers = payload.rawAnswers ?? payload.extensionAnswers ?? {};
    const evidenceItems = payload.evidenceItems ?? [];
    const evidencePhotoUris = evidenceItems
      .filter((item) => item.provided && item.mockUri && item.type === 'photo')
      .map((item) => item.mockUri as string);
    const qualifiedSummary =
      payload.qualifiedSummary ??
      generateMockQualifiedSummary({
        trade: payload.trade,
        urgency: payload.urgency,
        serviceType: payload.serviceType,
        description: payload.description,
        rawAnswers,
      });

    const customer: Customer = {
      id: customerId,
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      address: payload.address,
    };
    const enquiry: Enquiry = {
      id: enquiryId,
      customerId,
      trade: payload.trade,
      urgency: payload.urgency,
      preferredDateTime: payload.preferredDateTime,
      description: payload.description,
      photoUrls:
        evidencePhotoUris.length > 0
          ? evidencePhotoUris
          : payload.photoNames.map(
              (name, index) => `https://picsum.photos/seed/${name}-${index}/200`,
            ),
      rawAnswers,
      extensionAnswers: payload.extensionAnswers ?? rawAnswers,
      originalCustomerDescription: payload.originalCustomerDescription,
      interpretedFields: payload.interpretedFields,
      followUpAnswers: payload.followUpAnswers,
      additionalContext: payload.additionalContext,
      evidenceItems,
      photosSkippedForNow: payload.photosSkippedForNow,
      evidenceMissingWarnings: payload.evidenceMissingWarnings,
      interpretationConfidence: payload.interpretationConfidence,
      understandingSummary: payload.understandingSummary,
      customerConfirmedUnderstanding: payload.customerConfirmedUnderstanding,
      intakeSessionId,
      serviceType: payload.serviceType,
      qualifiedSummary,
      tradeCategory: undefined,
      status: 'new',
      createdAt: new Date().toISOString(),
    };

    const intakeSession: IntakeSession = {
      id: intakeSessionId,
      businessId: payload.businessId ?? 'biz-1',
      businessName: payload.businessName ?? 'TradeAssist Demo Business',
      trade: payload.trade,
      serviceType: payload.serviceType,
      answers: rawAnswers,
      originalCustomerDescription: payload.originalCustomerDescription,
      interpretedFields: payload.interpretedFields,
      followUpAnswers: payload.followUpAnswers,
      additionalContext: payload.additionalContext,
      evidenceItems,
      photosSkippedForNow: payload.photosSkippedForNow,
      evidenceMissingWarnings: payload.evidenceMissingWarnings,
      interpretationConfidence: payload.interpretationConfidence,
      understandingSummary: payload.understandingSummary,
      customerConfirmedUnderstanding: payload.customerConfirmedUnderstanding,
      photoNames: payload.photoNames,
      customerName: payload.name,
      customerPhone: payload.phone,
      customerEmail: payload.email,
      customerAddress: payload.address,
      preferredDateTime: payload.preferredDateTime,
      notes: payload.description,
      submittedAt: new Date().toISOString(),
    };

    set((state) => ({
      customers: [...state.customers, customer],
      enquiries: [enquiry, ...state.enquiries],
      intakeSessions: [intakeSession, ...state.intakeSessions],
    }));

    return enquiryId;
  },

  getCustomerById: (id) => get().customers.find((customer) => customer.id === id),

  getEnquiryById: (id) => get().enquiries.find((enquiry) => enquiry.id === id),

  getBookingById: (id) => get().bookings.find((booking) => booking.id === id),

  getSuggestedResponseText: (enquiryId) => {
    const enquiry = get().enquiries.find((item) => item.id === enquiryId);
    return (
      enquiry?.qualifiedSummary?.suggestedResponse ??
      getSuggestedResponse(enquiryId)?.text ??
      'Thanks for your enquiry. We will be in touch shortly.'
    );
  },

  getNewEnquiries: () =>
    get()
      .enquiries.filter((enquiry) => enquiry.status === 'new')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),

  getUrgentEnquiries: () =>
    get()
      .enquiries.filter(
        (enquiry) => enquiry.urgency === 'high' || enquiry.urgency === 'emergency',
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),

  getTodaysBookings: () => {
    const today = getTodayString();
    return get()
      .bookings.filter((booking) => booking.date === today)
      .sort((a, b) => a.time.localeCompare(b.time));
  },

  getPendingConfirmations: () =>
    get()
      .bookings.filter(
        (booking) =>
          booking.status === 'requested' || booking.status === 'needs_follow_up',
      )
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
}));

export function parseTradeParam(value: string | string[] | undefined): TradeType {
  const trade = Array.isArray(value) ? value[0] : value;
  const valid: TradeType[] = TRADE_TYPES;
  return valid.includes(trade as TradeType) ? (trade as TradeType) : 'other';
}

export function isUrgent(urgency: Urgency): boolean {
  return urgency === 'high' || urgency === 'emergency';
}
