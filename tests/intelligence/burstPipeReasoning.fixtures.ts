import { Urgency } from '@/types';

export interface BurstPipeReasoningFixture {
  id: string;
  input: string;
  expectedIssueType: string;
  expectedSystemType: string;
  expectedUrgency: Urgency;
  expectedConfidenceBand: 'low' | 'medium' | 'high' | 'unknown';
  minEvidenceSignals: number;
  expectedContradictionIds: string[];
  expectedAmbiguous: boolean;
  expectedNextQuestionTarget: string;
}

export const burstPipeReasoningFixtures: BurstPipeReasoningFixture[] = [
  {
    id: 'clear-burst-pipe-flooding',
    input: 'Burst pipe in laundry, water flooding now.',
    expectedIssueType: 'burst_pipe',
    expectedSystemType: 'potable_cold_water',
    expectedUrgency: 'emergency',
    expectedConfidenceBand: 'high',
    minEvidenceSignals: 3,
    expectedContradictionIds: [],
    expectedAmbiguous: false,
    expectedNextQuestionTarget: 'waterIsolated',
  },
  {
    id: 'wet-driveway-meter-spinning',
    input: 'Wet patch in the driveway and the meter keeps spinning.',
    expectedIssueType: 'burst_pipe',
    expectedSystemType: 'potable_cold_water',
    expectedUrgency: 'high',
    expectedConfidenceBand: 'medium',
    minEvidenceSignals: 2,
    expectedContradictionIds: [],
    expectedAmbiguous: false,
    expectedNextQuestionTarget: 'waterIsolated',
  },
  {
    id: 'water-near-retaining-wall-after-rain',
    input: 'Water near retaining wall after heavy rain.',
    expectedIssueType: 'unknown_ambiguous',
    expectedSystemType: 'unknown_ambiguous',
    expectedUrgency: 'medium',
    expectedConfidenceBand: 'unknown',
    minEvidenceSignals: 0,
    expectedContradictionIds: [],
    expectedAmbiguous: true,
    expectedNextQuestionTarget: 'issueType',
  },
  {
    id: 'sewage-smell-clear-water-contradiction',
    input: 'Sewage smell but the water looks clear and clean.',
    expectedIssueType: 'unknown_ambiguous',
    expectedSystemType: 'unknown_ambiguous',
    expectedUrgency: 'emergency',
    expectedConfidenceBand: 'low',
    minEvidenceSignals: 1,
    expectedContradictionIds: ['sewer-smell-clear-water'],
    expectedAmbiguous: true,
    expectedNextQuestionTarget: 'issueType',
  },
  {
    id: 'after-rain-only-vs-meter-spinning',
    input: 'After rain only, but the meter keeps spinning with all fixtures off.',
    expectedIssueType: 'unknown_ambiguous',
    expectedSystemType: 'unknown_ambiguous',
    expectedUrgency: 'high',
    expectedConfidenceBand: 'unknown',
    minEvidenceSignals: 1,
    expectedContradictionIds: ['rain-only-vs-meter-spin'],
    expectedAmbiguous: true,
    expectedNextQuestionTarget: 'issueType',
  },
  {
    id: 'hot-water-unit-leak',
    input: 'Hot water unit outside is leaking from a valve and there is no hot water.',
    expectedIssueType: 'no_hot_water',
    expectedSystemType: 'hot_water',
    expectedUrgency: 'medium',
    expectedConfidenceBand: 'high',
    minEvidenceSignals: 2,
    expectedContradictionIds: [],
    expectedAmbiguous: false,
    expectedNextQuestionTarget: 'hotWaterSystemType',
  },
  {
    id: 'hot-water-unit-leak-still-operational',
    input: 'Hot water unit leaking but hot water is still working.',
    expectedIssueType: 'hot_water_unit_leak',
    expectedSystemType: 'hot_water',
    expectedUrgency: 'medium',
    expectedConfidenceBand: 'medium',
    minEvidenceSignals: 1,
    expectedContradictionIds: [],
    expectedAmbiguous: true,
    expectedNextQuestionTarget: 'issueType',
  },
  {
    id: 'vague-pipe-problem-outside',
    input: 'Pipe problem outside.',
    expectedIssueType: 'unknown_ambiguous',
    expectedSystemType: 'unknown_ambiguous',
    expectedUrgency: 'medium',
    expectedConfidenceBand: 'unknown',
    minEvidenceSignals: 0,
    expectedContradictionIds: [],
    expectedAmbiguous: true,
    expectedNextQuestionTarget: 'issueType',
  },
];
