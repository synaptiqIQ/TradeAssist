import {
  ConfidenceBand,
  ContradictionSignal,
  EvidenceSignal,
} from '@/types/intelligence';

function downgradeBand(band: ConfidenceBand): ConfidenceBand {
  if (band === 'high') return 'medium';
  if (band === 'medium') return 'low';
  if (band === 'low') return 'unknown';
  return 'unknown';
}

export function deriveConfidenceFromEvidence(params: {
  evidenceSignals: EvidenceSignal[];
  contradictionSignals: ContradictionSignal[];
  ambiguityNotes: string[];
  safetyCriticalFlags: string[];
}): {
  confidenceBand: ConfidenceBand;
  supportScore: number;
  contradictionScore: number;
  rationale: string[];
} {
  const { evidenceSignals, contradictionSignals, ambiguityNotes, safetyCriticalFlags } = params;
  const supportScore = evidenceSignals.reduce((sum, item) => sum + item.weight, 0);
  const contradictionScore = contradictionSignals.reduce((sum, item) => sum + item.weight, 0);
  const confidenceNeutralAmbiguityNotes = ambiguityNotes.filter((note) =>
    note.toLowerCase().includes('service still operational'),
  );
  const penalizingAmbiguityNotes = ambiguityNotes.filter(
    (note) => !confidenceNeutralAmbiguityNotes.includes(note),
  );
  const netScore = supportScore - contradictionScore;

  let confidenceBand: ConfidenceBand = 'unknown';
  if (supportScore === 0) {
    confidenceBand = 'unknown';
  } else if (netScore >= 6 && contradictionScore === 0) {
    confidenceBand = 'high';
  } else if (netScore >= 3) {
    confidenceBand = 'medium';
  } else if (netScore > 0) {
    confidenceBand = 'low';
  } else {
    confidenceBand = supportScore > 0 ? 'low' : 'unknown';
  }

  if (safetyCriticalFlags.length > 0 && confidenceBand === 'unknown' && supportScore >= 2) {
    confidenceBand = 'low';
  }

  if (penalizingAmbiguityNotes.length > 0) {
    confidenceBand = downgradeBand(confidenceBand);
  }

  const rationale = [
    ...evidenceSignals.slice(0, 4).map((item) => `${item.label} supports ${item.supports}.`),
    ...contradictionSignals.slice(0, 3).map((item) => `Contradiction: ${item.label}.`),
    ...(ambiguityNotes.length > 0 ? [`Ambiguity: ${ambiguityNotes.join(' | ')}`] : []),
    supportScore === 0 ? 'No strong evidence signals detected.' : '',
    contradictionScore > 0 ? 'Conflicting signals reduce confidence.' : '',
  ].filter(Boolean);

  return {
    confidenceBand,
    supportScore,
    contradictionScore,
    rationale,
  };
}
