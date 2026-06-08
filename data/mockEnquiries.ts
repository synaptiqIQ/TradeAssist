import { Enquiry } from '@/types';
import { getDateOffsetString, getTomorrowString } from '@/utils/dates';

const today = getDateOffsetString(0);
const tomorrow = getTomorrowString();
const yesterday = getDateOffsetString(-1);

export const mockEnquiries: Enquiry[] = [
  {
    id: 'enq-1',
    customerId: 'cust-1',
    trade: 'plumber',
    urgency: 'emergency',
    preferredDateTime: `${today}T14:00:00.000Z`,
    description:
      'Burst pipe under the kitchen sink — water spreading across the floor. Need someone ASAP.',
    photoUrls: [
      'https://picsum.photos/seed/enq1a/200',
      'https://picsum.photos/seed/enq1b/200',
    ],
    rawAnswers: {
      isEmergency: true,
      hasWaterLeak: true,
      hasBlockedDrain: false,
      hotWaterServiceIssue: false,
    },
    qualifiedSummary: {
      headline: 'Plumber emergency qualification',
      summary:
        'Burst pipe with active leakage reported in kitchen. Immediate containment and urgent attendance likely required.',
      urgencyScore: 95,
      urgencyLabel: 'emergency',
      missingInformationWarnings: [],
      recommendedNextAction: 'book_site_visit',
      suggestedResponse:
        'Thanks for your urgent plumbing enquiry. We can prioritise emergency attendance and confirm the earliest available slot.',
      highlights: ['Customer marked emergency', 'Active leak risk'],
    },
    status: 'new',
    createdAt: `${today}T08:15:00.000Z`,
  },
  {
    id: 'enq-2',
    customerId: 'cust-2',
    trade: 'electrician',
    urgency: 'high',
    preferredDateTime: `${today}T16:30:00.000Z`,
    description:
      'Power points in the home office keep tripping the breaker. Need inspection before Monday.',
    photoUrls: ['https://picsum.photos/seed/enq2/200'],
    rawAnswers: {
      powerOutage: true,
      burningSmell: false,
      switchboardIssue: true,
      serviceType: 'Repair',
    },
    status: 'new',
    createdAt: `${today}T07:40:00.000Z`,
  },
  {
    id: 'enq-3',
    customerId: 'cust-3',
    trade: 'landscaper',
    urgency: 'low',
    preferredDateTime: `${getDateOffsetString(5)}T10:00:00.000Z`,
    description:
      'Looking for a quote to redesign the front yard with native plants and a small paved path.',
    photoUrls: [
      'https://picsum.photos/seed/enq3a/200',
      'https://picsum.photos/seed/enq3b/200',
      'https://picsum.photos/seed/enq3c/200',
    ],
    rawAnswers: {
      serviceType: 'Design',
      siteAccess: true,
      hasDeadline: false,
      budgetBand: '10k+',
    },
    status: 'new',
    createdAt: `${yesterday}T15:20:00.000Z`,
  },
  {
    id: 'enq-4',
    customerId: 'cust-4',
    trade: 'plumber',
    urgency: 'medium',
    preferredDateTime: `${tomorrow}T09:00:00.000Z`,
    description:
      'Hot water system making loud banging noises. Would like a quote for repair or replacement.',
    photoUrls: ['https://picsum.photos/seed/enq4/200'],
    rawAnswers: {
      isEmergency: false,
      hotWaterServiceIssue: true,
    },
    status: 'responded',
    createdAt: `${yesterday}T11:00:00.000Z`,
  },
  {
    id: 'enq-5',
    customerId: 'cust-5',
    trade: 'builder',
    urgency: 'medium',
    preferredDateTime: `${getDateOffsetString(7)}T13:00:00.000Z`,
    description:
      'Small deck extension off the back of the house — approx 3m x 4m with steps down to the yard.',
    photoUrls: ['https://picsum.photos/seed/enq5/200'],
    rawAnswers: {},
    status: 'new',
    createdAt: `${today}T06:30:00.000Z`,
  },
  {
    id: 'enq-6',
    customerId: 'cust-2',
    trade: 'electrician',
    urgency: 'low',
    preferredDateTime: `${getDateOffsetString(10)}T11:00:00.000Z`,
    description:
      'Install two new ceiling fans in the bedrooms. Already purchased the fans.',
    photoUrls: [],
    rawAnswers: {
      serviceType: 'Install',
    },
    status: 'converted',
    createdAt: `${getDateOffsetString(-3)}T09:00:00.000Z`,
  },
  {
    id: 'enq-7',
    customerId: 'cust-1',
    trade: 'plumber',
    urgency: 'high',
    preferredDateTime: `${tomorrow}T08:00:00.000Z`,
    description:
      'Blocked stormwater drain causing flooding in the driveway when it rains.',
    photoUrls: ['https://picsum.photos/seed/enq7/200'],
    rawAnswers: {
      isEmergency: true,
      hasBlockedDrain: true,
    },
    status: 'new',
    createdAt: `${today}T09:50:00.000Z`,
  },
  {
    id: 'enq-8',
    customerId: 'cust-3',
    trade: 'landscaper',
    urgency: 'medium',
    preferredDateTime: `${getDateOffsetString(3)}T14:00:00.000Z`,
    description:
      'Need hedge trimming and general garden tidy-up before a property inspection next week.',
    photoUrls: ['https://picsum.photos/seed/enq8/200'],
    rawAnswers: {
      serviceType: 'Maintenance',
      hasDeadline: true,
    },
    status: 'new',
    createdAt: `${today}T10:05:00.000Z`,
  },
];
