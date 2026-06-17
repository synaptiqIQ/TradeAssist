import { BusinessIntelligenceConfig } from '@/types/intelligence';
import { EnquiryEvidenceItem } from '@/types';
import { burstPipesKnowledgePack } from '@/data/industryKnowledge/plumbing/BURST_PIPES';
import { blockedDrainsKnowledgePack } from '@/data/industryKnowledge/plumbing/BLOCKED_DRAINS';

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function buildRequestedEvidence(params: {
  config: BusinessIntelligenceConfig;
  issueType?: string;
  existing?: EnquiryEvidenceItem[];
  interpretedFields?: Record<string, string | boolean>;
}): EnquiryEvidenceItem[] {
  const { config, issueType, existing = [], interpretedFields = {} } = params;
  const existingMap = existing.reduce(
    (acc, item) => {
      acc[item.evidenceId] = item;
      return acc;
    },
    {} as Record<string, EnquiryEvidenceItem>,
  );

  const baseItems = config.photoCaptureGuidelines.map((guideline, index) => {
    const evidenceId = `evidence-base-${index + 1}`;
    const existingItem = existingMap[evidenceId];
    return {
      evidenceId,
      type: 'photo' as const,
      label: `Photo ${index + 1}`,
      description: guideline,
      captureReason: 'Supports issue verification and scope clarity.',
      requiredForQuote: index < 2,
      provided: existingItem?.provided ?? false,
      mockUri: existingItem?.mockUri,
    };
  });

  const inferredSystemType = interpretedFields.inferredSystemType as string | undefined;
  const serviceType = interpretedFields.serviceType as string | undefined;
  const blockedDrainContext =
    config.businessTypeId === 'plumber' &&
    ((issueType ?? '').includes('drain') ||
      (serviceType ?? '').includes('drain') ||
      (issueType ?? '').includes('sewer') ||
      (serviceType ?? '').includes('sewer') ||
      issueType === 'local_fixture_blockage' ||
      issueType === 'possible_main_sewer_blockage' ||
      issueType === 'possible_stormwater_or_wet_weather_surcharge' ||
      issueType === 'possible_septic_failure' ||
      issueType === 'possible_commercial_grease_trap_issue' ||
      issueType === 'ambiguous_drainage_issue');
  const ambiguousExternalScenario =
    config.businessTypeId === 'plumber' &&
    (issueType === 'unknown_ambiguous' ||
      serviceType === 'possible_external_water_issue' ||
      serviceType === 'possible_underground_leak');
  const hasVisibleLeakSource =
    interpretedFields.hasActiveLeak === true ||
    interpretedFields.floodingNow === true ||
    typeof interpretedFields.burstLeakLocation === 'string';

  if (blockedDrainContext) {
    const affectedFixtureCount = interpretedFields.affectedFixtureCount as string | undefined;
    const overflowStatus = interpretedFields.overflowStatus as string | undefined;
    const outsideOverflowType = interpretedFields.outsideOverflowType as string | undefined;
    const rainLinked = interpretedFields.rainLinked === true;
    const commercialKitchen =
      (interpretedFields.commercialSiteType as string) === 'food_premises' ||
      (interpretedFields.vulnerableSiteType as string) === 'high_risk_occupancy';
    const septicSignals =
      interpretedFields.sewerServiceType === 'septic' ||
      interpretedFields.septicPonding === true ||
      interpretedFields.septicTankAlarm === true;
    const odorOnly =
      interpretedFields.sewageOdor === true &&
      (overflowStatus === 'none_or_unknown' || overflowStatus === undefined) &&
      interpretedFields.crossFixtureBackflow !== true &&
      interpretedFields.affectedFixtureCount !== 'multiple';

    const blockedEvidence: EnquiryEvidenceItem[] = [];
    const addItem = (item: EnquiryEvidenceItem) => {
      if (!blockedEvidence.some((existingItem) => existingItem.evidenceId === item.evidenceId)) {
        blockedEvidence.push(item);
      }
    };

    if (issueType === 'local_fixture_blockage' || affectedFixtureCount === 'single') {
      addItem({
        evidenceId: 'blocked-toilet-bowl-photo',
        type: 'photo',
        label: 'Blocked fixture level photo',
        description: 'Photo showing fixture water level (for example bowl/sink/shower waste).',
        captureReason: 'Confirms local blockage behavior and severity.',
        requiredForQuote: true,
        provided: existingMap['blocked-toilet-bowl-photo']?.provided ?? false,
        mockUri: existingMap['blocked-toilet-bowl-photo']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-single-fixture-note',
        type: 'document',
        label: 'Other fixtures status note',
        description: 'Short note confirming whether other fixtures are normal.',
        captureReason: 'Differentiates local fixture blockage from shared-line issue.',
        requiredForQuote: true,
        provided: existingMap['blocked-single-fixture-note']?.provided ?? false,
        mockUri: existingMap['blocked-single-fixture-note']?.mockUri,
      });
      if (overflowStatus === 'inside' || overflowStatus === 'both') {
        addItem({
          evidenceId: 'blocked-contamination-floor-photo',
          type: 'photo',
          label: 'Overflow contamination area photo',
          description: 'Photo of floor contamination area if overflow occurred.',
          captureReason: 'Supports contamination risk triage and urgency.',
          requiredForQuote: false,
          provided: existingMap['blocked-contamination-floor-photo']?.provided ?? false,
          mockUri: existingMap['blocked-contamination-floor-photo']?.mockUri,
        });
      }
    }

    if (affectedFixtureCount === 'multiple' || interpretedFields.crossFixtureBackflow === true) {
      addItem({
        evidenceId: 'blocked-cross-fixture-video',
        type: 'video',
        label: 'Cross-fixture behavior video',
        description: 'Short video showing gurgling/backflow behavior if safe to capture.',
        captureReason: 'Strongly differentiates shared branch/main sewer involvement.',
        requiredForQuote: true,
        provided: existingMap['blocked-cross-fixture-video']?.provided ?? false,
        mockUri: existingMap['blocked-cross-fixture-video']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-affected-fixtures-list',
        type: 'document',
        label: 'Affected fixtures list',
        description: 'List of all affected fixtures and what each does.',
        captureReason: 'Required to scope likely branch vs main pathway.',
        requiredForQuote: true,
        provided: existingMap['blocked-affected-fixtures-list']?.provided ?? false,
        mockUri: existingMap['blocked-affected-fixtures-list']?.mockUri,
      });
    }

    if (
      overflowStatus === 'outside' ||
      overflowStatus === 'both' ||
      outsideOverflowType !== 'none_or_unknown'
    ) {
      addItem({
        evidenceId: 'blocked-outside-gully-wide',
        type: 'photo',
        label: 'Outside gully/ORG wide photo',
        description: 'Wide photo/video of gully/ORG and nearby ground context.',
        captureReason: 'Differentiates sanitary overflow from stormwater behavior.',
        requiredForQuote: true,
        provided: existingMap['blocked-outside-gully-wide']?.provided ?? false,
        mockUri: existingMap['blocked-outside-gully-wide']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-outside-context-photo',
        type: 'photo',
        label: 'Outside context photo',
        description: 'Context photo showing house wall/downpipes and overflow area.',
        captureReason: 'Supports rain-linked and system-pathway reasoning.',
        requiredForQuote: false,
        provided: existingMap['blocked-outside-context-photo']?.provided ?? false,
        mockUri: existingMap['blocked-outside-context-photo']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-weather-timing-note',
        type: 'document',
        label: 'Weather and timing note',
        description: 'Note whether symptoms occur after rain or in dry weather.',
        captureReason: 'Critical for stormwater vs sewer differentiation.',
        requiredForQuote: true,
        provided: existingMap['blocked-weather-timing-note']?.provided ?? false,
        mockUri: existingMap['blocked-weather-timing-note']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-smell-water-quality-note',
        type: 'document',
        label: 'Smell and water-quality note',
        description: 'Note whether overflow smells like sewage or appears dirty wastewater.',
        captureReason: 'Distinguishes sanitary overflow from cleaner rainwater.',
        requiredForQuote: true,
        provided: existingMap['blocked-smell-water-quality-note']?.provided ?? false,
        mockUri: existingMap['blocked-smell-water-quality-note']?.mockUri,
      });
    }

    if (odorOnly) {
      addItem({
        evidenceId: 'blocked-odor-location-photo',
        type: 'photo',
        label: 'Odor source area photo',
        description: 'Photo of the area where sewer odor is strongest.',
        captureReason: 'Supports odor-only pathway classification.',
        requiredForQuote: false,
        provided: existingMap['blocked-odor-location-photo']?.provided ?? false,
        mockUri: existingMap['blocked-odor-location-photo']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-odor-pattern-note',
        type: 'document',
        label: 'Odor timing note',
        description: 'Note timing patterns (unused drains, rain/wind timing, intermittency).',
        captureReason: 'Improves odor-only trap/vent reasoning quality.',
        requiredForQuote: true,
        provided: existingMap['blocked-odor-pattern-note']?.provided ?? false,
        mockUri: existingMap['blocked-odor-pattern-note']?.mockUri,
      });
    }

    if (commercialKitchen) {
      addItem({
        evidenceId: 'blocked-commercial-floor-drain-photo',
        type: 'photo',
        label: 'Commercial floor drain photo',
        description: 'Photo of affected floor drain/fixture area if safe.',
        captureReason: 'Supports commercial contamination and grease-path triage.',
        requiredForQuote: true,
        provided: existingMap['blocked-commercial-floor-drain-photo']?.provided ?? false,
        mockUri: existingMap['blocked-commercial-floor-drain-photo']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-grease-trap-alarm-photo',
        type: 'photo',
        label: 'Grease trap alarm/service sticker',
        description: 'Photo of alarm panel or service sticker if safely visible.',
        captureReason: 'High-value commercial trade-waste signal.',
        requiredForQuote: true,
        provided: existingMap['blocked-grease-trap-alarm-photo']?.provided ?? false,
        mockUri: existingMap['blocked-grease-trap-alarm-photo']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-grease-service-note',
        type: 'document',
        label: 'Last grease trap service date note',
        description: 'Note the most recent service/pump date if known.',
        captureReason: 'Supports trade-waste pathway confidence and dispatch prep.',
        requiredForQuote: true,
        provided: existingMap['blocked-grease-service-note']?.provided ?? false,
        mockUri: existingMap['blocked-grease-service-note']?.mockUri,
      });
    }

    if (septicSignals) {
      addItem({
        evidenceId: 'blocked-septic-wet-area-photo',
        type: 'photo',
        label: 'Septic wet area photo',
        description: 'Photo of wet drainfield/tank area from a safe distance.',
        captureReason: 'Supports septic failure pathway.',
        requiredForQuote: true,
        provided: existingMap['blocked-septic-wet-area-photo']?.provided ?? false,
        mockUri: existingMap['blocked-septic-wet-area-photo']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-septic-alarm-photo',
        type: 'photo',
        label: 'Septic alarm photo',
        description: 'Photo of tank alarm if present.',
        captureReason: 'Confirms active septic warning state.',
        requiredForQuote: false,
        provided: existingMap['blocked-septic-alarm-photo']?.provided ?? false,
        mockUri: existingMap['blocked-septic-alarm-photo']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-septic-service-note',
        type: 'document',
        label: 'Last septic pump/service date',
        description: 'Customer note of last pump/service date if known.',
        captureReason: 'Improves septic triage and specialist routing.',
        requiredForQuote: true,
        provided: existingMap['blocked-septic-service-note']?.provided ?? false,
        mockUri: existingMap['blocked-septic-service-note']?.mockUri,
      });
      addItem({
        evidenceId: 'blocked-septic-dry-weather-note',
        type: 'document',
        label: 'Dry-weather ponding note',
        description: 'Note whether ponding also occurs in dry weather.',
        captureReason: 'Differentiates rain overload from persistent septic failure.',
        requiredForQuote: true,
        provided: existingMap['blocked-septic-dry-weather-note']?.provided ?? false,
        mockUri: existingMap['blocked-septic-dry-weather-note']?.mockUri,
      });
    }

    addItem({
      evidenceId: 'blocked-prior-cctv-report',
      type: 'document',
      label: 'Prior CCTV or blockage report',
      description: 'Any prior CCTV report/video, blockage location note, or utility reference.',
      captureReason: 'High-value prior evidence accelerates reliable diagnosis.',
      requiredForQuote: false,
      provided: existingMap['blocked-prior-cctv-report']?.provided ?? false,
      mockUri: existingMap['blocked-prior-cctv-report']?.mockUri,
    });

    // Safety guardrails: we never request unsafe DIY actions.
    const safeOnly = blockedEvidence.filter((item) => {
      const lower = `${item.description} ${item.captureReason}`.toLowerCase();
      return !(
        lower.includes('open covers') ||
        lower.includes('enter pits') ||
        lower.includes('confined spaces') ||
        lower.includes('touch wastewater')
      );
    });
    return safeOnly.length > 0
      ? safeOnly
      : blockedDrainsKnowledgePack.evidenceRequirements.slice(0, 3).map((item) => ({
          evidenceId: item.evidenceId,
          type: item.evidenceId.includes('video')
            ? ('video' as const)
            : item.evidenceId.includes('note')
              ? ('document' as const)
              : ('photo' as const),
          label: item.label,
          description: item.description,
          captureReason: item.captureReason,
          requiredForQuote: item.required,
          provided: existingMap[item.evidenceId]?.provided ?? false,
          mockUri: existingMap[item.evidenceId]?.mockUri,
        }));
  }
  if (ambiguousExternalScenario) {
    const customEvidence: EnquiryEvidenceItem[] = [
      {
        evidenceId: 'external-wet-area-context-photo',
        type: 'photo',
        label: 'Wet area context photo',
        description: 'Wide photo of wet driveway/ground area and surrounding context.',
        captureReason: 'Helps differentiate external moisture from localized leak source.',
        requiredForQuote: true,
        provided: existingMap['external-wet-area-context-photo']?.provided ?? false,
        mockUri: existingMap['external-wet-area-context-photo']?.mockUri,
      },
      {
        evidenceId: 'meter-movement-evidence-video',
        type: 'video',
        label: 'Meter movement video',
        description: 'Short video of meter moving while fixtures are off.',
        captureReason: 'Confirms pressurised water-loss signal.',
        requiredForQuote: true,
        provided: existingMap['meter-movement-evidence-video']?.provided ?? false,
        mockUri: existingMap['meter-movement-evidence-video']?.mockUri,
      },
      {
        evidenceId: 'irrigation-isolation-note',
        type: 'document',
        label: 'Irrigation isolation note',
        description: 'Note confirming irrigation controller/valve on or off during meter check.',
        captureReason: 'Separates irrigation leakage from potable service leakage.',
        requiredForQuote: true,
        provided: existingMap['irrigation-isolation-note']?.provided ?? false,
        mockUri: existingMap['irrigation-isolation-note']?.mockUri,
      },
      {
        evidenceId: 'irrigation-controller-photo',
        type: 'photo',
        label: 'Irrigation controller/valve photo',
        description: 'Photo of irrigation controller or isolation valve position, if present.',
        captureReason: 'Supports irrigation differentiation pathway.',
        requiredForQuote: false,
        provided: existingMap['irrigation-controller-photo']?.provided ?? false,
        mockUri: existingMap['irrigation-controller-photo']?.mockUri,
      },
      {
        evidenceId: 'site-structure-context-photo',
        type: 'photo',
        label: 'Site structure context photo',
        description: 'Photo showing driveway/paving/retaining wall/subfloor context.',
        captureReason: 'Assesses rain/stormwater/groundwater context and affected assets.',
        requiredForQuote: true,
        provided: existingMap['site-structure-context-photo']?.provided ?? false,
        mockUri: existingMap['site-structure-context-photo']?.mockUri,
      },
    ];
    if (hasVisibleLeakSource) {
      customEvidence.push({
        evidenceId: 'close-leak-photo',
        type: 'photo',
        label: 'Close leak source photo',
        description: 'Close-up of the visible leak source.',
        captureReason: 'Useful only when a leak point is visibly identifiable.',
        requiredForQuote: false,
        provided: existingMap['close-leak-photo']?.provided ?? false,
        mockUri: existingMap['close-leak-photo']?.mockUri,
      });
    }
    return customEvidence;
  }
  const useBurstEvidencePack =
    config.businessTypeId === 'plumber' &&
    (issueType === 'burst_pipe' || inferredSystemType !== undefined);

  if (useBurstEvidencePack) {
    return burstPipesKnowledgePack.evidenceRequirements
      .filter((item) => {
        if (!item.appliesToSystems || item.appliesToSystems.length === 0) return true;
        if (!inferredSystemType) return false;
        return item.appliesToSystems.includes(inferredSystemType);
      })
      .map((item) => {
        const existingItem = existingMap[item.evidenceId];
        return {
          evidenceId: item.evidenceId,
          type:
            item.evidenceId.includes('video')
              ? ('video' as const)
              : item.evidenceId.includes('note')
                ? ('document' as const)
                : ('photo' as const),
          label: item.label,
          description: item.description,
          captureReason: item.captureReason,
          requiredForQuote: item.required,
          provided: existingItem?.provided ?? false,
          mockUri: existingItem?.mockUri,
        };
      });
  }

  const playbook = config.issueTypePlaybooks?.find((item) => item.issueType === issueType);
  const issueItems =
    playbook?.photoGuidance.map((item, index) => {
      const evidenceId = `evidence-${slugify(playbook.issueType)}-${index + 1}`;
      const existingItem = existingMap[evidenceId];
      return {
        evidenceId,
        type: 'photo' as const,
        label: `${playbook.displayName} evidence ${index + 1}`,
        description: item,
        captureReason: `Requested for ${playbook.displayName} qualification.`,
        requiredForQuote: index < 2,
        provided: existingItem?.provided ?? false,
        mockUri: existingItem?.mockUri,
      };
    }) ?? [];

  const combined = [...baseItems, ...issueItems];
  const deduped = combined.filter(
    (item, idx, arr) => arr.findIndex((other) => other.description === item.description) === idx,
  );
  return deduped;
}

export function getMissingEvidenceWarnings(
  evidenceItems: EnquiryEvidenceItem[],
  photosSkippedForNow: boolean,
): string[] {
  if (photosSkippedForNow) {
    return ['Customer skipped photos for now; follow up before quoting if needed.'];
  }

  return evidenceItems
    .filter((item) => item.requiredForQuote && !item.provided)
    .map((item) => `${item.label} missing: ${item.captureReason}`);
}
