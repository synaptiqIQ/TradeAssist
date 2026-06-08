import { SuggestedResponse } from '@/types';

export const mockResponses: SuggestedResponse[] = [
  {
    enquiryId: 'enq-1',
    text:
      'Hi Sarah, thanks for reaching out — a burst pipe is urgent and we can have someone at your Richmond address today at 2pm. Our emergency call-out fee is $120 plus parts. Reply YES to confirm and we\'ll dispatch immediately.',
    channel: 'sms',
  },
  {
    enquiryId: 'enq-2',
    text:
      'Hi James, thanks for your enquiry about the tripping power points. We can inspect your South Yarra home office circuit this afternoon at 4:30pm. The inspection is $95, credited toward any repair work. Would that time work for you?',
    channel: 'email',
  },
  {
    enquiryId: 'enq-3',
    text:
      'Hi Emma, your native garden redesign sounds lovely! We\'d love to visit Fitzroy for a free on-site quote. We have availability next Tuesday or Thursday morning — which suits you better?',
    channel: 'email',
  },
  {
    enquiryId: 'enq-4',
    text:
      'Hi Michael, following up on your hot water system enquiry. We can inspect the unit tomorrow at 9am in Prahran. Inspection fee is $89, fully credited if you proceed with a replacement. Please confirm if that time works.',
    channel: 'sms',
  },
  {
    enquiryId: 'enq-5',
    text:
      'Hi Lisa, thanks for the deck extension details. A 3m x 4m timber deck with steps typically ranges from $8,000–$12,000 depending on materials. We\'d love to visit Carlton for a detailed quote — are you free next week?',
    channel: 'email',
  },
  {
    enquiryId: 'enq-6',
    text:
      'Hi James, we can install your two ceiling fans on the date you requested. The install is $180 per fan including wiring. Shall I lock in the booking?',
    channel: 'email',
  },
  {
    enquiryId: 'enq-7',
    text:
      'Hi Sarah, blocked stormwater drains can worsen quickly in wet weather. We can attend tomorrow at 8am with our drain camera. Call-out is $110 plus any clearing work. Reply to confirm.',
    channel: 'sms',
  },
  {
    enquiryId: 'enq-8',
    text:
      'Hi Emma, we can do the hedge trim and garden tidy before your inspection — our team has a slot this Thursday afternoon in Fitzroy. The tidy-up usually runs $250–$400 depending on scope. Interested?',
    channel: 'email',
  },
];

export function getSuggestedResponse(enquiryId: string): SuggestedResponse | undefined {
  return mockResponses.find((response) => response.enquiryId === enquiryId);
}
