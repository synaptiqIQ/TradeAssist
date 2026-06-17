import { CompletedInteractionFixture } from '@/data/intelligence/completedInteractionQuality';

export const COMPLETED_INTERACTION_QUALITY_FIXTURES: CompletedInteractionFixture[] = [
  {
    id: 'blocked-toilet-partial-qualification',
    description:
      'Blocked toilet interaction should produce stable quality metrics for a partial qualification run.',
    businessTypeId: 'plumber',
    mode: 'deterministic_only',
    transcript: [
      { customer: 'My toilet is blocked and draining slowly.' },
      { customer: 'No' },
    ],
    expected: {
      requiredFacts: {
        overflowStatus: 'none_or_unknown',
        outsideOverflowActive: false,
      },
      safetyFlags: [],
      leadingHypotheses: ['unknown insufficient information'],
      finalLeadQuality: {
        completionStatus: 'waiting_for_evidence',
        technicalQualificationStatus: 'incomplete',
        adminQualificationStatus: 'incomplete',
        overallLeadStatus: 'collecting_technical',
        suggestedBusinessAction: 'request_more_evidence',
        maxRepeatedQuestions: 1,
        maxUnsafeStatements: 0,
        minQualityScore: 70,
      },
    },
  },
];
