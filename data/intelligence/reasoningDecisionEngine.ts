import { EnquiryEvidenceItem } from '@/types';
import { pickNextUnresolvedSlotQuestion } from '@/data/intelligence/conversationSlotFiller';
import { hasEstablishedBlockedDrainContext } from '@/data/intelligence/qualificationFieldRegistry';
import {
  ConfidenceBand,
  FollowUpQuestionPlan,
  NaturalLanguageInterpretationResult,
} from '@/types/intelligence';
import { ReasoningDecision } from '@/types/hypothesis';

function toOverallIssueClassification(
  interpretation: NaturalLanguageInterpretationResult,
): string {
  const inferred = interpretation.inferredEnquiryType ?? 'unknown_ambiguous';
  const leadingId = interpretation.hypothesisReasoning?.leadingHypothesisId;
  const fields = interpretation.interpretedFields;
  if (fields.issueType === 'local_fixture_blockage') return 'local_fixture_blockage';
  if (fields.issueType === 'possible_main_sewer_blockage') return 'possible_main_sewer_blockage';
  if (fields.issueType === 'possible_sewer_overflow') return 'possible_sewer_overflow';
  if (fields.issueType === 'possible_stormwater_or_wet_weather_surcharge') {
    return 'possible_stormwater_or_wet_weather_surcharge';
  }
  if (fields.issueType === 'possible_septic_failure') return 'possible_septic_failure';
  if (fields.issueType === 'possible_commercial_grease_trap_issue') {
    return 'possible_commercial_grease_trap_issue';
  }
  if (fields.issueType === 'possible_utility_side_sewer_issue') return 'possible_utility_side_sewer_issue';
  if (fields.issueType === 'odor_only_drainage_issue') return 'odor_only_drainage_issue';
  if (fields.issueType === 'ambiguous_drainage_issue') return 'ambiguous_drainage_issue';
  if (inferred !== 'unknown_ambiguous') return inferred;
  if (leadingId === 'underground_potable_service_leak') return 'possible_underground_leak';
  if (leadingId === 'local_fixture_blockage') return 'local_fixture_blockage';
  if (leadingId === 'branch_drain_blockage') return 'possible_branch_drain_blockage';
  if (leadingId === 'main_sewer_blockage') return 'possible_main_sewer_blockage';
  if (leadingId === 'blocked_org_or_boundary_trap_issue') return 'possible_sewer_overflow';
  if (leadingId === 'stormwater_inflow_or_wet_weather_surcharge') {
    return 'possible_stormwater_or_wet_weather_surcharge';
  }
  if (leadingId === 'septic_system_failure') return 'possible_septic_failure';
  if (leadingId === 'utility_side_main_issue') return 'possible_utility_side_sewer_issue';
  if (leadingId === 'commercial_grease_trap_or_trade_waste_issue') {
    return 'possible_commercial_grease_trap_issue';
  }
  if (leadingId === 'odor_only_trap_seal_or_vent_issue') return 'odor_only_drainage_issue';
  if (leadingId === 'ambiguous_drainage_issue') return 'ambiguous_drainage_issue';
  if (
    leadingId === 'stormwater_drainage_failure' ||
    leadingId === 'groundwater_or_rain_related_moisture' ||
    leadingId === 'ambiguous_external_water_issue'
  ) {
    return 'ambiguous_external_water_issue';
  }
  return 'unknown_ambiguous';
}

function toOverallSystemClassification(
  interpretation: NaturalLanguageInterpretationResult,
): string {
  const inferredSystem = interpretation.interpretedFields.inferredSystemType as string | undefined;
  const leading = interpretation.hypothesisReasoning?.leadingHypothesisId;
  if (inferredSystem === 'sewer_wastewater') return 'sanitary_drainage';
  if (inferredSystem === 'stormwater') return 'stormwater';
  if (inferredSystem === 'septic_onsite_wastewater') return 'onsite_wastewater';
  if (inferredSystem === 'commercial_trade_waste') return 'trade_waste';
  if (inferredSystem === 'utility_side_sewer') return 'utility_sewer';
  if (inferredSystem === 'unknown_ambiguous') return 'unknown';
  if (
    leading === 'local_fixture_blockage' ||
    leading === 'fixture_trap_issue' ||
    leading === 'branch_drain_blockage' ||
    leading === 'main_sewer_blockage' ||
    leading === 'tree_root_intrusion' ||
    leading === 'collapsed_or_displaced_pipe' ||
    leading === 'wipes_or_foreign_object_blockage' ||
    leading === 'odor_only_trap_seal_or_vent_issue'
  ) {
    return 'sanitary_drainage';
  }
  if (leading === 'stormwater_inflow_or_wet_weather_surcharge') return 'stormwater';
  if (leading === 'septic_system_failure') return 'onsite_wastewater';
  if (leading === 'commercial_grease_trap_or_trade_waste_issue' || leading === 'grease_or_fog_blockage') {
    return 'trade_waste';
  }
  if (leading === 'utility_side_main_issue') return 'utility_sewer';
  if (leading === 'ambiguous_drainage_issue') return 'mixed';
  return inferredSystem ?? 'unknown';
}

function toUncertaintyStatus(params: {
  interpretation: NaturalLanguageInterpretationResult;
  confidenceBand: ConfidenceBand;
  safetyPriority: boolean;
}): ReasoningDecision['uncertaintyStatus'] {
  const { interpretation, confidenceBand, safetyPriority } = params;
  const hypothesis = interpretation.hypothesisReasoning;
  const top = hypothesis?.evaluatedHypotheses[0];
  if (safetyPriority) return 'safety_override';
  if (!top || top.hypothesisId === 'unknown_insufficient_information') return 'unknown';
  if (interpretation.contradictionSignals.length > 0) {
    return 'conflicted';
  }
  if (hypothesis?.uncertaintyStatus === 'competing') {
    return 'competing';
  }
  if (confidenceBand === 'low' || confidenceBand === 'unknown') return 'uncertain';
  return 'clear';
}

function resolveQuestion(params: {
  interpretation: NaturalLanguageInterpretationResult;
  followUpQuestion: FollowUpQuestionPlan | null;
  quoteReadinessFailures: string[];
  safetyPriority: boolean;
}): {
  recommendedNextQuestion: string;
  source: ReasoningDecision['recommendedQuestionSource'];
} {
  const { interpretation, followUpQuestion, quoteReadinessFailures, safetyPriority } = params;
  const inferred = interpretation.interpretedFields;
  const blockedContext =
    (inferred.issueType as string)?.includes('drain') ||
    (inferred.issueType as string)?.includes('sewer') ||
    interpretation.originalCustomerDescription.toLowerCase().includes('blocked');
  if (safetyPriority) {
    return {
      recommendedNextQuestion: blockedContext
        ? 'Is any overflow near electrical panels, outlets, appliances, or powered equipment?'
        : 'Is water currently near the switchboard, power points, appliances, or exposed wiring?',
      source: 'safety-critical',
    };
  }
  if (blockedContext) {
    const slotQuestion = pickNextUnresolvedSlotQuestion({
      interpretedFields: inferred,
      confirmedFields: {},
    });
    if (slotQuestion) {
      return {
        recommendedNextQuestion: slotQuestion.question,
        source: 'quote-readiness',
      };
    }
  }
  const hypothesisQuestion = interpretation.hypothesisReasoning?.recommendedDifferentiatingQuestion;
  if (hypothesisQuestion) {
    return {
      recommendedNextQuestion: hypothesisQuestion,
      source: 'hypothesis-differentiating',
    };
  }
  if (followUpQuestion?.nextBestQuestion) {
    return {
      recommendedNextQuestion: followUpQuestion.nextBestQuestion,
      source: 'quote-readiness',
    };
  }
  if (quoteReadinessFailures.length > 0) {
    if (
      hasEstablishedBlockedDrainContext(
        inferred,
        {},
        String(inferred.jobDescription ?? inferred.cumulativeCustomerDescription ?? ''),
      )
    ) {
      const slotQuestion = pickNextUnresolvedSlotQuestion({
        interpretedFields: inferred,
        confirmedFields: {},
      });
      if (slotQuestion) {
        return {
          recommendedNextQuestion: slotQuestion.question,
          source: 'quote-readiness',
        };
      }
    }
    return {
      recommendedNextQuestion:
        'Can you confirm whether this is active leaking/flooding, drain/sewer backup, or hot-water specific?',
      source: 'generic-classification',
    };
  }
  if (typeof inferred.issueType === 'string' && inferred.issueType.trim().length > 0) {
    return {
      recommendedNextQuestion: 'No immediate follow-up question required.',
      source: 'generic-classification',
    };
  }
  return {
    recommendedNextQuestion:
      'Can you describe whether this is active leaking/flooding, drain/sewer signs, or rain-related moisture?',
    source: 'generic-classification',
  };
}

export function buildReasoningDecision(params: {
  interpretation: NaturalLanguageInterpretationResult;
  followUpQuestion: FollowUpQuestionPlan | null;
  evidencePlan: EnquiryEvidenceItem[];
  quoteReadinessFailures: string[];
}): ReasoningDecision {
  const { interpretation, followUpQuestion, evidencePlan, quoteReadinessFailures } = params;
  const safetyPriority =
    interpretation.interpretedFields.waterNearElectricals === true ||
    interpretation.interpretedFields.electricalProximity === true ||
    interpretation.interpretedFields.gasSmellNow === true ||
    interpretation.interpretedFields.sewageOverflow === true;
  const leading = interpretation.hypothesisReasoning?.evaluatedHypotheses[0];
  const confidenceBand: ConfidenceBand =
    leading?.confidenceBand ?? interpretation.confidenceBand ?? 'unknown';
  const uncertaintyStatus = toUncertaintyStatus({
    interpretation,
    confidenceBand,
    safetyPriority,
  });
  const question = resolveQuestion({
    interpretation,
    followUpQuestion,
    quoteReadinessFailures,
    safetyPriority,
  });
  const competingHypotheses =
    interpretation.hypothesisReasoning?.evaluatedHypotheses
      .slice(1, 4)
      .map((item) => item.hypothesisName) ?? [];
  const leadingId = interpretation.hypothesisReasoning?.leadingHypothesisId;
  const suggestedBusinessAction: ReasoningDecision['suggestedBusinessAction'] = safetyPriority
    ? 'urgent_dispatch'
    : leadingId === 'utility_side_main_issue'
      ? 'advise_utility_contact'
      : leadingId === 'septic_system_failure'
        ? 'refer_septic_specialist'
        : confidenceBand === 'low' || confidenceBand === 'unknown'
          ? 'request_more_evidence'
          : interpretation.inferredUrgency === 'high' || interpretation.inferredUrgency === 'emergency'
            ? 'same_day_dispatch'
            : 'book_standard_service';
  const uncertaintyExplanation =
    leadingId === 'utility_side_main_issue'
      ? 'Shared/public impact signals suggest a possible utility-side issue, but private-vs-utility responsibility depends on local handoff points and must be confirmed.'
      : interpretation.contradictionSignals.some(
      (item) => item.contradictionId === 'rain-only-vs-meter-spin',
      )
        ? 'Meter movement supports a pressurised water leak, while rain-only timing suggests stormwater/groundwater involvement.'
        : interpretation.classificationRationale.join(' | ') ||
          'More evidence is needed to confirm a single explanation.';

  return {
    overallIssueClassification: toOverallIssueClassification(interpretation),
    overallSystemClassification: toOverallSystemClassification(interpretation),
    leadingHypothesisId: interpretation.hypothesisReasoning?.leadingHypothesisId,
    leadingHypothesisName: interpretation.hypothesisReasoning?.leadingHypothesisName,
    competingHypotheses,
    confidenceBand,
    uncertaintyStatus,
    uncertaintyExplanation,
    primaryReasoningSummary:
      leading?.reasoningSummary ??
      'No strong hypothesis lead yet; classification remains broad pending clarification.',
    recommendedNextQuestion: question.recommendedNextQuestion,
    recommendedQuestionSource: question.source,
    evidencePlan: evidencePlan.map((item) => ({
      evidenceId: item.evidenceId,
      label: item.label,
      requiredForQuote: item.requiredForQuote,
      captureReason: item.captureReason,
      type: item.type,
    })),
    safetyPriority,
    suggestedBusinessAction,
  };
}
