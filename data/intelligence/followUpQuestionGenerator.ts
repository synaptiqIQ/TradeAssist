import {
  BusinessIntelligenceConfig,
  ConfidenceBand,
  FollowUpQuestionPlan,
  IndustryId,
} from '@/types/intelligence';
import { Urgency } from '@/types';
import { burstPipesKnowledgePack } from '@/data/industryKnowledge/plumbing/BURST_PIPES';
import { getConsumerQuestionForField, hasEstablishedBlockedDrainContext } from '@/data/intelligence/qualificationFieldRegistry';

function registryQuestion(
  fieldId: string,
  fields: Record<string, string | boolean>,
): string {
  return (
    getConsumerQuestionForField(fieldId, {
      interpretedFields: fields,
      confirmedFields: {},
    }) ?? 'Can you share a bit more detail?'
  );
}

const SAFETY_FIELD_IDS = new Set([
  'gasSmellNow',
  'gasLocation',
  'floodingNow',
  'waterNearElectricals',
  'waterNearElectrics',
  'sewageOverflow',
  'hasBurningSmell',
  'hasActiveLeak',
]);

function toWeight(priority: FollowUpQuestionPlan['priority']): number {
  if (priority === 'critical') return 4;
  if (priority === 'high') return 3;
  if (priority === 'normal') return 2;
  return 1;
}

function createFriendlyQuestion(fieldLabel: string, businessTypeId: IndustryId): string {
  if (businessTypeId === 'plumber' && fieldLabel.toLowerCase().includes('pilot light')) {
    return 'Thanks, that helps. Can you see whether the pilot light is on, off, or will not stay lit?';
  }
  return `Thanks, that helps. ${fieldLabel}?`;
}

function getReason(
  fieldId: string,
  urgency: Urgency,
  capturePriority: FollowUpQuestionPlan['priority'],
): string {
  if (SAFETY_FIELD_IDS.has(fieldId)) {
    return 'Safety-critical detail required before continuing.';
  }
  if (urgency === 'high' || urgency === 'emergency') {
    return 'Needed to safely prioritize urgent scheduling.';
  }
  if (capturePriority === 'critical' || capturePriority === 'high') {
    return 'Required to produce a reliable qualification outcome.';
  }
  return 'Helpful to complete quote-readiness details.';
}

interface FollowUpCandidate {
  fieldId: string;
  field: BusinessIntelligenceConfig['baseQualificationFields'][number];
  safetyCritical: boolean;
  priority: FollowUpQuestionPlan['priority'];
  score: number;
  forcedQuestion?: string;
  forcedReason?: string;
}

interface BlockedDrainQuestion {
  id: string;
  question: string;
  reason: string;
  priority: FollowUpQuestionPlan['priority'];
  safetyCritical: boolean;
  score: number;
  targetFieldId: string;
  answered: (fields: Record<string, string | boolean>, text: string) => boolean;
  relevant: (fields: Record<string, string | boolean>, text: string) => boolean;
}

export function generateNextFollowUpQuestion(params: {
  businessTypeId: IndustryId;
  inferredEnquiryType?: string;
  interpretedFields: Record<string, string | boolean>;
  missingInformation: string[];
  missingFieldIds: string[];
  urgencyLevel: Urgency;
  config: BusinessIntelligenceConfig;
  confidenceBand?: ConfidenceBand;
  ambiguityNotes?: string[];
  contradictionSignals?: { contradictionId: string }[];
}): FollowUpQuestionPlan | null {
  const {
    businessTypeId,
    inferredEnquiryType,
    interpretedFields,
    missingFieldIds,
    urgencyLevel,
    config,
    confidenceBand = 'medium',
    ambiguityNotes = [],
    contradictionSignals = [],
  } = params;
  const normalizedDescription =
    ((interpretedFields.jobDescription as string) || '').toLowerCase();
  const hasText = (tokens: string[]) => tokens.some((token) => normalizedDescription.includes(token));
  const hasValue = (fieldId: string) => {
    const value = interpretedFields[fieldId];
    if (typeof value === 'boolean') return true;
    return typeof value === 'string' && value.trim().length > 0 && value !== 'unknown';
  };
  const fieldMap = [...config.baseQualificationFields, ...config.tradeSpecificQualificationFields].reduce(
    (acc, field) => {
      acc[field.id] = field;
      return acc;
    },
    {} as Record<string, BusinessIntelligenceConfig['baseQualificationFields'][number]>,
  );

  const burstPipeTargetMap: Record<string, string[]> = {
    isolationStatus: ['waterIsolated'],
    systemType: ['issueType', 'serviceType'],
    exactLocation: ['burstLeakLocation', 'jobAddress'],
    contaminationRisk: ['sewageOverflow'],
    excavationRisk: ['propertyType'],
    depth: ['jobDescription'],
    adjacentServices: ['jobDescription'],
    accessConstraints: ['propertyType'],
    evidenceOnHand: ['jobDescription'],
    equipmentModel: ['hotWaterSystemType', 'jobDescription'],
    leakPoint: ['burstLeakLocation'],
  };

  const baseCandidates: FollowUpCandidate[] = [];
  missingFieldIds
    .filter((fieldId) => interpretedFields[fieldId] === undefined || interpretedFields[fieldId] === '')
    .forEach((fieldId) => {
      const field = fieldMap[fieldId];
      if (!field) return;
      const safetyCritical = SAFETY_FIELD_IDS.has(fieldId);
      const priority = field.capturePriority;
      baseCandidates.push({
        fieldId,
        field,
        safetyCritical,
        priority,
        score:
          (safetyCritical ? 100 : 0) +
          toWeight(priority) * 10 +
          (urgencyLevel === 'high' || urgencyLevel === 'emergency' ? 5 : 0) +
          (confidenceBand === 'high' ? 10 : confidenceBand === 'medium' ? 4 : 0),
      });
    });

  if (
    businessTypeId === 'plumber' &&
    (confidenceBand === 'unknown' || confidenceBand === 'low' || ambiguityNotes.length > 0) &&
    !hasEstablishedBlockedDrainContext(interpretedFields, {}, normalizedDescription)
  ) {
    const broadFieldId = fieldMap.issueType ? 'issueType' : missingFieldIds[0];
    if (broadFieldId && fieldMap[broadFieldId]) {
      const blockedDrainOrSewageContext =
        inferredEnquiryType === 'blocked_drain' ||
        interpretedFields.sewageOdor === true ||
        interpretedFields.outsideOverflowType === 'sewage_or_dirty_wastewater' ||
        hasText(['blocked drain', 'outside gully', 'sewage', 'sewer']);
      baseCandidates.push({
        fieldId: broadFieldId,
        field: fieldMap[broadFieldId],
        safetyCritical: false,
        priority: 'critical',
        score: 250,
        forcedQuestion: blockedDrainOrSewageContext
          ? 'To classify this correctly, is this primarily a blocked drain/sewer backup, or a separate active leak/flooding issue?'
          : 'To classify this correctly, is the main problem active leaking/flooding, a blocked drain/sewage issue, or hot water failure?',
        forcedReason:
          'Confidence is low/unknown or evidence is ambiguous, so a broad classification question comes first.',
      });
    }
  }

  if (
    businessTypeId === 'plumber' &&
    confidenceBand === 'medium' &&
    contradictionSignals.length > 0
  ) {
    const clarifyFieldId = fieldMap.waterIsolated ? 'waterIsolated' : 'issueType';
    if (fieldMap[clarifyFieldId]) {
      baseCandidates.push({
        fieldId: clarifyFieldId,
        field: fieldMap[clarifyFieldId],
        safetyCritical: true,
        priority: 'high',
        score: 220,
        forcedQuestion:
          'Quick check: have you isolated the water and confirmed whether the meter is still moving with all fixtures off?',
        forcedReason:
          'Contradictory signals were detected, so a differentiating confirmation question is needed.',
      });
    }
  }

  const knowledgeCandidates: FollowUpCandidate[] = [];
  if (businessTypeId === 'plumber') {
    const blockedDrainQuestions: BlockedDrainQuestion[] = [
      {
        id: 'overflow-status',
        question: registryQuestion('overflowStatus', interpretedFields),
        reason: 'Safety-critical contamination triage comes first.',
        priority: 'critical',
        safetyCritical: true,
        score: 420,
        targetFieldId: 'overflowStatus',
        answered: (fields, text) =>
          (typeof fields.overflowStatus === 'string' &&
            fields.overflowStatus !== 'none_or_unknown') ||
          fields.outsideOverflowActive === false ||
          typeof fields.outsideOverflowActive === 'boolean' ||
          hasText(['overflowing inside', 'overflowing outside', 'sewage is backing up']),
        relevant: (fields, text) =>
          hasText(['overflow', 'backing up', 'sewage', 'dirty water']) ||
          fields.crossFixtureBackflow === true ||
          fields.sewageOdor === true,
      },
      {
        id: 'electrical-proximity',
        question: registryQuestion('electricalProximity', interpretedFields),
        reason: 'Electrical proximity materially changes safety response.',
        priority: 'critical',
        safetyCritical: true,
        score: 410,
        targetFieldId: 'electricalProximity',
        answered: (fields, text) =>
          typeof fields.electricalProximity === 'boolean' ||
          text.includes('switchboard') ||
          text.includes('electrical'),
        relevant: (fields) => fields.overflowStatus !== 'none_or_unknown',
      },
      {
        id: 'sanitation-available',
        question: registryQuestion('sanitationAvailable', interpretedFields),
        reason: 'Sanitation loss drives urgency and dispatch pathway.',
        priority: 'critical',
        safetyCritical: true,
        score: 400,
        targetFieldId: 'sanitationAvailable',
        answered: (fields, text) =>
          typeof fields.sanitationAvailable === 'boolean' ||
          hasText([
            'no working toilet',
            'toilet available',
            'all toilets',
            'every toilet',
            'all backing up',
            'all wont flush',
          ]),
        relevant: () => true,
      },
      {
        id: 'vulnerable-site',
        question:
          'Is this a food business, healthcare site, aged-care, child-care, or similar high-risk site?',
        reason: 'High-risk occupancies may require immediate escalation.',
        priority: 'high',
        safetyCritical: true,
        score: 380,
        targetFieldId: 'vulnerableSiteType',
        answered: (fields, text) =>
          hasValue('vulnerableSiteType') ||
          hasText(['food business', 'healthcare', 'aged-care', 'child-care', 'childcare']),
        relevant: () => true,
      },
      {
        id: 'fixture-scope',
        question: 'Is the problem just one fixture, or are multiple fixtures affected?',
        reason: 'This is the highest-value split between local and shared-line causes.',
        priority: 'high',
        safetyCritical: false,
        score: 350,
        targetFieldId: 'affectedFixtureCount',
        answered: (fields, text) =>
          hasValue('affectedFixtureCount') ||
          hasValue('crossFixtureBackflow') ||
          hasText([
            'multiple fixtures',
            'single fixture',
            'sinks are fine',
            'gurgling',
            'also gurgling',
            'shower backs up',
            'other toilets',
          ]),
        relevant: () => true,
      },
      {
        id: 'cross-fixture',
        question:
          'When one fixture is used or flushed, does water rise, gurgle, or back up somewhere else?',
        reason: 'Cross-fixture response strongly differentiates branch/main involvement.',
        priority: 'high',
        safetyCritical: false,
        score: 340,
        targetFieldId: 'crossFixtureBackflow',
        answered: (fields, text) =>
          typeof fields.crossFixtureBackflow === 'boolean' ||
          fields.affectedFixtureCount === 'multiple' ||
          hasText([
            'water comes up in the shower',
            'floor waste gurgles',
            'gurgling',
            'also gurgling',
            'other toilets',
          ]),
        relevant: () => true,
      },
      {
        id: 'rain-linked',
        question: 'Does this happen only during or just after rain, or also in dry weather?',
        reason: 'This separates wet-weather surcharge from persistent blockage pathways.',
        priority: 'high',
        safetyCritical: false,
        score: 330,
        targetFieldId: 'rainLinked',
        answered: (fields, text) =>
          typeof fields.rainLinked === 'boolean' || hasText(['only after rain', 'dry weather']),
        relevant: () => true,
      },
      {
        id: 'outside-overflow-type',
        question: 'Does the outside overflow smell like sewage or look like dirty wastewater?',
        reason: 'Distinguishes sanitary overflow from cleaner rainwater pathways.',
        priority: 'high',
        safetyCritical: false,
        score: 320,
        targetFieldId: 'outsideOverflowType',
        answered: (fields, text) =>
          hasValue('outsideOverflowType') && hasValue('sewageOdor') ||
          hasText(['dirty water', 'sewer smell', 'clear rainwater']),
        relevant: (fields, text) =>
          fields.overflowStatus === 'outside' ||
          fields.overflowStatus === 'both' ||
          hasText(['outside gully', 'outside drain', 'org']),
      },
      {
        id: 'utility-side',
        question:
          'Are neighbours affected, or is there overflow from the street, footpath, or manhole?',
        reason: 'Distinguishes private-side issue from utility/shared network involvement.',
        priority: 'high',
        safetyCritical: false,
        score: 315,
        targetFieldId: 'utilityMainSuspected',
        answered: (fields, text) =>
          typeof fields.utilityMainSuspected === 'boolean' ||
          hasText(['neighbours affected', 'street overflow', 'manhole']),
        relevant: () => true,
      },
      {
        id: 'shared-drain-arrangement',
        question:
          'Is this on a shared/party/easement drain (for example strata, duplex, or townhouse shared line)?',
        reason:
          'Shared private drains can change ownership and dispatch routing assumptions.',
        priority: 'high',
        safetyCritical: false,
        score: 312,
        targetFieldId: 'sharedDrainArrangement',
        answered: (fields, text) =>
          hasValue('sharedDrainArrangement') ||
          hasText(['shared drain', 'party drain', 'easement drain', 'strata']),
        relevant: () => true,
      },
      {
        id: 'septic-service-type',
        question: 'Are you on mains sewer or an onsite septic/wastewater system?',
        reason: 'Separates mains-sewer from onsite-septic reasoning pathways.',
        priority: 'high',
        safetyCritical: false,
        score: 310,
        targetFieldId: 'sewerServiceType',
        answered: (fields, text) =>
          hasValue('sewerServiceType') || hasText(['mains sewer', 'septic']),
        relevant: () => true,
      },
      {
        id: 'access-term-mapping',
        question:
          'Is the nearest access point described as an ORG/inspection opening/boundary trap, or a cleanout/test tee?',
        reason:
          'AU vs US terminology mapping improves access-point and ownership-boundary reasoning.',
        priority: 'normal',
        safetyCritical: false,
        score: 275,
        targetFieldId: 'accessPointAvailable',
        answered: (fields, text) =>
          hasValue('accessPointAvailable') ||
          hasText(['org', 'inspection opening', 'boundary trap', 'cleanout', 'test tee']),
        relevant: () => true,
      },
      {
        id: 'septic-detail',
        question:
          'If septic, is there ponding, soggy ground, odour, or an alarm near the tank or drainfield?',
        reason: 'Confirms onsite failure and helps urgency determination.',
        priority: 'high',
        safetyCritical: false,
        score: 300,
        targetFieldId: 'septicPonding',
        answered: (fields, text) =>
          typeof fields.septicPonding === 'boolean' ||
          typeof fields.septicTankAlarm === 'boolean' ||
          hasText(['soggy drainfield', 'tank alarm']),
        relevant: (fields, text) =>
          fields.sewerServiceType === 'septic' || hasText(['septic']),
      },
      {
        id: 'commercial-grease',
        question:
          'Is this a commercial kitchen or food premises, and has any prep or service area been contaminated?',
        reason: 'Food-premises contamination changes risk classification and action.',
        priority: 'high',
        safetyCritical: true,
        score: 395,
        targetFieldId: 'commercialSiteType',
        answered: (fields, text) =>
          hasValue('commercialSiteType') && hasValue('vulnerableSiteType'),
        relevant: (fields, text) =>
          hasText(['commercial kitchen', 'food premises', 'grease trap']),
      },
      {
        id: 'grease-trap-status',
        question:
          'Is there a grease trap/interceptor, and is it alarmed, overdue, or recently serviced?',
        reason: 'Grease-trap status is key evidence for commercial trade-waste pathways.',
        priority: 'normal',
        safetyCritical: false,
        score: 280,
        targetFieldId: 'greaseTrapStatus',
        answered: (fields, text) => hasValue('greaseTrapStatus') || hasText(['grease trap alarm']),
        relevant: (fields, text) =>
          hasText(['commercial kitchen', 'food premises', 'grease trap', 'trade waste']),
      },
    ];

    const shouldUseBlockedFlow =
      inferredEnquiryType === 'blocked_drain' ||
      hasText([
        'blocked drain',
        'toilet blocked',
        'gurgling',
        'outside gully',
        'org',
        'septic',
        'grease trap',
      ]);
    if (shouldUseBlockedFlow) {
      blockedDrainQuestions
        .filter((item) => item.relevant(interpretedFields, normalizedDescription))
        .filter((item) => !item.answered(interpretedFields, normalizedDescription))
        .forEach((item) => {
          knowledgeCandidates.push({
            fieldId: item.targetFieldId,
            field:
              fieldMap[item.targetFieldId] ??
              ({
                id: item.targetFieldId,
                label: item.targetFieldId,
                section: 'trade_specific',
                fieldType: 'text',
                required: false,
                capturePriority: item.priority,
              } as BusinessIntelligenceConfig['baseQualificationFields'][number]),
            safetyCritical: item.safetyCritical,
            priority: item.priority,
            score: item.score,
            forcedQuestion: registryQuestion(item.targetFieldId, interpretedFields),
            forcedReason: item.reason,
          });
        });
    }

    burstPipesKnowledgePack.nextBestQuestionPatterns.forEach((pattern) => {
      const triggerLower = pattern.trigger.toLowerCase();
      const isRelevant =
        (triggerLower.includes('active leak') &&
          (inferredEnquiryType === 'burst_pipe' || interpretedFields.hasActiveLeak === true)) ||
        (triggerLower.includes('wet area') &&
          (normalizedDescription.includes('wet patch') ||
            normalizedDescription.includes('meter keeps spinning'))) ||
        (triggerLower.includes('sewer') &&
          (interpretedFields.sewageOverflow === true ||
            normalizedDescription.includes('sewer') ||
            normalizedDescription.includes('sewage'))) ||
        (triggerLower.includes('underground') &&
          (interpretedFields.excavationRisk === true ||
            normalizedDescription.includes('underground') ||
            normalizedDescription.includes('deep'))) ||
        (triggerLower.includes('hot-water') &&
          (inferredEnquiryType === 'no_hot_water' ||
            interpretedFields.inferredSystemType === 'hot_water')) ||
        (triggerLower.includes('commercial') &&
          (interpretedFields.propertyType === 'commercial' ||
            normalizedDescription.includes('commercial')));

      if (!isRelevant) return;

      const mappedTargetFieldId = pattern.targetFieldIds
        .flatMap((target) => burstPipeTargetMap[target] ?? [])
        .find((fieldId) => {
          const value = interpretedFields[fieldId];
          if (typeof value === 'boolean') return false;
          return !value || `${value}`.trim() === '';
        });
      if (!mappedTargetFieldId || !fieldMap[mappedTargetFieldId]) return;
      const safetyCritical =
        pattern.trigger.toLowerCase().includes('sewer') ||
        pattern.trigger.toLowerCase().includes('active leak') ||
        pattern.trigger.toLowerCase().includes('underground');
      const priority = fieldMap[mappedTargetFieldId].capturePriority;
      knowledgeCandidates.push({
        fieldId: mappedTargetFieldId,
        field: fieldMap[mappedTargetFieldId],
        safetyCritical,
        priority,
        score: (safetyCritical ? 120 : 40) + toWeight(priority) * 10,
        forcedQuestion: pattern.question,
        forcedReason: pattern.reason,
      });
    });
  }

  const candidates = [...knowledgeCandidates, ...baseCandidates].sort(
    (a, b) => (b?.score ?? 0) - (a?.score ?? 0),
  );

  const selected = candidates[0];
  if (!selected) return null;

  return {
    nextBestQuestion:
      selected.forcedQuestion ??
      createFriendlyQuestion(selected.field.label, businessTypeId),
    reasonForQuestion:
      selected.forcedReason ??
      getReason(selected.fieldId, urgencyLevel, selected.priority),
    targetFieldId: selected.fieldId,
    priority: selected.priority,
    safetyCritical: selected.safetyCritical,
  };
}
