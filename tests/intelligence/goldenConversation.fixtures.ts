export type GoldenConversationFixture = {
  id: string;
  description: string;
  customerMessages: string[];
  expectations: {
    maxRepeatedFingerprints?: number;
    maxIntentAsks?: Partial<
      Record<
        | 'confirm_outside_overflow'
        | 'check_electrical_proximity'
        | 'check_sanitation_available'
        | 'identify_affected_fixtures'
        | 'classify_outside_overflow_type'
        | 'clarify_rain_link'
        | 'check_utility_involvement'
        | 'check_access_point'
        | 'check_service_type'
        | 'generic_clarification'
        | 'generic_classification',
        number
      >
    >;
    confirmedFields?: Record<string, string | boolean>;
    interpretedFields?: Record<string, string | boolean>;
    mustNotAskContaining?: string[];
    maxQuestionsContaining?: Array<{ substring: string; max: number }>;
  };
};

export const GOLDEN_CONVERSATION_FIXTURES: GoldenConversationFixture[] = [
  {
    id: 'blocked-toilet-gurgling-shower',
    description: 'Blocked toilet with gurgling shower should not loop fixture-scope questions.',
    customerMessages: [
      "I seem to have a blocked toilet, it won't flush",
      'The shower is also gurgling',
      'Not that I can see',
      'Yes in other toilets',
    ],
    expectations: {
      maxIntentAsks: { identify_affected_fixtures: 1 },
      interpretedFields: { crossFixtureBackflow: true, outsideOverflowActive: false },
      maxQuestionsContaining: [{ substring: 'one fixture, or are multiple', max: 1 }],
    },
  },
  {
    id: 'inside-overflow-denial',
    description: 'Inside overflow safety question should not repeat after customer denies overflow.',
    customerMessages: [
      "I seem to have a blocked toilet, it won't flush",
      'Other toilets are also backing up',
      'Its not overflowing yet, the toilets just wont flush',
      'No overflow externally that I can see',
    ],
    expectations: {
      confirmedFields: { overflowStatus: 'none_or_unknown' },
      maxQuestionsContaining: [{ substring: 'overflowing inside', max: 1 }],
    },
  },
  {
    id: 'outside-drain-sewage-gurgling',
    description: 'Outside blocked drain with sewage smell should progress without broad repeats.',
    customerMessages: [
      'Blocked drain outside.',
      'It smells like sewage and the toilet is gurgling.',
    ],
    expectations: {
      maxIntentAsks: { classify_outside_overflow_type: 1 },
      interpretedFields: { sewageOdor: true },
    },
  },
  {
    id: 'fixture-correction-multiple',
    description: 'Customer correction from single to multiple fixtures should update scope.',
    customerMessages: ['Toilet blocked.', 'Actually the shower is backing up too.'],
    expectations: {
      interpretedFields: { affectedFixtureCount: 'multiple' },
    },
  },
  {
    id: 'no-external-overflow-denial',
    description: 'External overflow denial should close overflow slot.',
    customerMessages: [
      'Toilet blocked and slow to drain',
      'No water coming out of the gully',
    ],
    expectations: {
      maxIntentAsks: { confirm_outside_overflow: 1 },
    },
  },
  {
    id: 'sanitation-no-all-toilets-backing-up',
    description: 'Sanitation question should not repeat after customer says all toilets are blocked.',
    customerMessages: [
      'I seem to have a blocked toilet',
      "I don't see any outside blockage - my toilet just won't flush",
      'No, all toilets are backing up / wont flush',
    ],
    expectations: {
      confirmedFields: { sanitationAvailable: false },
      maxIntentAsks: { check_sanitation_available: 1 },
      maxQuestionsContaining: [{ substring: 'working toilet available', max: 1 }],
    },
  },
  {
    id: 'sewer-service-mains-sewer',
    description: 'Mains sewer answer should close service type slot and not repeat on yes please.',
    customerMessages: [
      'My toilet seems to be blocked',
      "I don't know, I just know my toilet won't flush",
      'Yes, my bathroom basin gurgles',
      'On mains sewer',
      'Yes please',
    ],
    expectations: {
      confirmedFields: { sewerServiceType: 'mains_sewer' },
      maxIntentAsks: { check_service_type: 1 },
      maxQuestionsContaining: [{ substring: 'mains sewer or an onsite septic', max: 1 }],
    },
  },
  {
    id: 'inside-sewage-denial-then-wont-drain',
    description:
      'Inside sewage denial then "things just won\'t drain" should close overflow without repeating the consumer overflow question.',
    customerMessages: [
      'I seem to have a blocked toilet',
      'Its completely unable to flush',
      'Yes, The bathroom basin drains slowly',
      'No, not that I can see',
      "Things just won't drain",
    ],
    expectations: {
      confirmedFields: { overflowStatus: 'none_or_unknown' },
      maxIntentAsks: { confirm_outside_overflow: 2 },
      maxQuestionsContaining: [
        { substring: "won't drain", max: 1 },
        { substring: 'water or sewage overflowing', max: 1 },
      ],
    },
  },
  {
    id: 'blocked-toilet-partial-usability',
    description:
      'Partial toilet usability answer should bind to sanitation and skip broad issue classifier.',
    customerMessages: [
      'My toilet seems blocked',
      "The level rises and then it won't drain, or does so over hours and even then not completely",
      'It can be flushed but drains over hours',
    ],
    expectations: {
      confirmedFields: { overflowStatus: 'none_or_unknown' },
      mustNotAskContaining: ['classify this correctly'],
    },
  },
];
