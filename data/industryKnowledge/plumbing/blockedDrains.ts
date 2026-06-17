import { PlumbingScenarioKnowledge } from '@/types/industryKnowledge';

export const blockedDrainsKnowledgePack: PlumbingScenarioKnowledge = {
  scenarioId: 'plumbing_blocked_drains_sewer_blockages',
  scenarioName: 'Plumbing Blocked Drains / Sewer Blockages',
  typicalCustomerDescriptions: [
    'Toilet is blocked and the shower is backing up.',
    'Multiple drains are slow and we can hear gurgling.',
    'Outside gully is overflowing and it smells like sewage.',
    'Only happens after heavy rain and the yard pit fills up.',
    'Commercial kitchen floor waste keeps backing up.',
    'Septic alarm is on and there is soggy ground near the trench.',
    'Cleanout/test tee is overflowing and the neighbor has the same issue.',
    'Overflow keeps going even when we are not using water.',
    'ORG is under paving and we cannot access the inspection point.',
  ],
  systemClassificationSignals: [
    {
      signalId: 'single-fixture-trap',
      systemType: 'local_fixture_trap',
      keywords: ['one toilet blocked', 'sink blocked', 'single shower', 'one fixture'],
      contextClues: ['only one fixture affected', 'no outside overflow', 'no other drains affected'],
      interpretationNote: 'Likely local trap or immediate fixture obstruction.',
    },
    {
      signalId: 'branch-drain',
      systemType: 'branch_drain',
      keywords: ['bathroom group', 'laundry group', 'one side of house'],
      contextClues: ['cluster of fixtures affected', 'room-level grouping'],
      interpretationNote: 'Likely short branch drain blockage serving one zone.',
    },
    {
      signalId: 'private-main-sewer',
      systemType: 'private_main_sewer',
      keywords: ['multiple drains blocked', 'gurgling', 'outside overflow gully', 'sewer smell'],
      contextClues: ['multi-fixture back-up', 'relief point overflow', 'whole-property symptoms'],
      interpretationNote: 'Likely private sanitary main blockage or severe restriction.',
    },
    {
      signalId: 'stormwater-wet-weather',
      systemType: 'stormwater',
      keywords: ['after rain', 'stormwater pit', 'downpipe backing up', 'yard flooding'],
      contextClues: ['wet-weather only', 'pit overflow', 'external runoff linkage'],
      interpretationNote: 'Likely stormwater drainage pathway failure or inflow-driven event.',
    },
    {
      signalId: 'sewer-surcharge',
      systemType: 'sewer_wastewater',
      keywords: ['sewage smell', 'dirty water', 'wastewater', 'toilet backing up'],
      contextClues: ['ORG overflow', 'inspection shaft overflow', 'contamination exposure'],
      interpretationNote: 'Likely wastewater surcharge, sewer blockage, or overflow event.',
    },
    {
      signalId: 'septic-failure',
      systemType: 'septic_onsite_wastewater',
      keywords: ['septic alarm', 'soggy trench', 'drainfield', 'tank backing up'],
      contextClues: ['onsite system', 'pooling near disposal area', 'odour near septic zone'],
      interpretationNote: 'Likely onsite wastewater loading/failure rather than mains sewer.',
    },
    {
      signalId: 'utility-or-shared',
      systemType: 'utility_side_sewer',
      keywords: [
        'neighbors affected',
        'neighbours affected',
        'street overflow',
        'public area overflow',
        'manhole overflow',
      ],
      contextClues: [
        'shared drain',
        'party drain',
        'combined drain',
        'easement line',
        'overflow continues when no fixtures are used',
      ],
      interpretationNote: 'Possible utility-side or shared private drain failure.',
    },
    {
      signalId: 'commercial-trade-waste',
      systemType: 'commercial_trade_waste',
      keywords: ['commercial kitchen', 'grease trap', 'interceptor', 'trade waste'],
      contextClues: ['food prep area', 'floor waste in kitchen', 'pump-out history issue'],
      interpretationNote: 'Likely trade-waste or grease management related blockage.',
    },
  ],
  commonCauses: [
    'Local fixture solids, hair, paper, soap residue, or foreign objects',
    'Branch drain obstructions affecting grouped fixtures',
    'Private main sewer blockage by fats/oils/grease, wipes, or foreign material',
    'Tree root intrusion through joints/cracks and recurring partial collapse',
    'Collapsed or displaced buried drain sections',
    'Wet-weather inflow/infiltration or wrong stormwater connections',
    'Blocked ORG/boundary trap/inspection points',
    'Grease-trap or trade-waste maintenance failures in commercial sites',
    'Septic loading or drainfield saturation/failure after rain',
    'Shared private drain blockage between multiple properties before utility handoff',
    'Utility-side sewer surcharge or main overflow affecting multiple properties/public areas',
    'Blocked/inaccessible ORG, boundary trap, inspection shaft/opening, cleanout, or test tee',
  ],
  safetyCriticalHazards: [
    'Sewage overflow and contamination exposure',
    'Wastewater near electrical equipment',
    'Public-area or neighboring property contamination',
    'Food-premises contamination risk',
    'Healthcare/vulnerable-occupant sanitation disruption',
    'Confined-space and excavation hazards (no customer entry)',
  ],
  escalationConditions: [
    'Sewage overflowing inside home/business or from outside relief points',
    'No usable sanitation facilities available',
    'Multiple fixtures backing up with ongoing surcharge',
    'Overflow affecting public areas, neighbors, or waterways',
    'Food business contamination or operational hygiene breach risk',
    'Healthcare/vulnerable-occupant exposure context',
    'Sewage/wastewater near switchboards/outlets/appliances',
    'Persistent overflow even with no internal water use',
  ],
  quoteReadinessFields: [
    {
      fieldId: 'affectedFixtureScope',
      label: 'Affected fixture scope',
      required: true,
      rationale: 'Separates single fixture, branch, and whole-system hypotheses.',
    },
    {
      fieldId: 'overflowLocation',
      label: 'Overflow location',
      required: true,
      rationale: 'Identifies likely system and immediate contamination risk.',
    },
    {
      fieldId: 'rainLink',
      label: 'Rain-linked behavior',
      required: true,
      rationale: 'Differentiates stormwater/inflow from dry-weather sewer blockage.',
    },
    {
      fieldId: 'waterQualitySmell',
      label: 'Water quality and odour',
      required: true,
      rationale: 'Distinguishes clear rainwater from wastewater contamination pathways.',
    },
    {
      fieldId: 'toiletUsability',
      label: 'Any usable toilet available',
      required: true,
      rationale: 'Critical for urgency and habitability triage.',
    },
    {
      fieldId: 'systemTypeKnown',
      label: 'Mains sewer vs septic/onsite',
      required: true,
      rationale: 'Determines correct service pathway and likely root causes.',
    },
    {
      fieldId: 'accessPointAvailability',
      label: 'ORG/inspection/cleanout access availability',
      required: true,
      rationale: 'Required for realistic scope and attendance planning.',
    },
    {
      fieldId: 'siteRiskContext',
      label: 'Commercial/shared/public risk context',
      required: false,
      rationale: 'Affects escalation authority and dispatch route.',
    },
    {
      fieldId: 'sharedDrainArrangement',
      label: 'Shared/party/easement drain arrangement known',
      required: false,
      rationale: 'Shared private drains materially change ownership and routing assumptions.',
    },
    {
      fieldId: 'ownershipBoundaryKnown',
      label: 'Private-side vs utility-side boundary confidence',
      required: false,
      rationale:
        'Ownership handoff differs by jurisdiction and must be confirmed before responsibility statements.',
    },
    {
      fieldId: 'jurisdictionContext',
      label: 'Jurisdiction context (Australia/US/unknown)',
      required: false,
      rationale:
        'Terminology and system assumptions differ (ORG/BT/IS vs cleanout/test tee; separate vs possible combined systems).',
    },
  ],
  nextBestQuestionPatterns: [
    {
      trigger: 'Unclear single vs multiple fixture impact',
      question: 'How many fixtures are affected, and which fixtures are backing up right now?',
      reason: 'This quickly separates local fixture blockage from downstream blockage.',
      targetFieldIds: ['affectedFixtureScope'],
    },
    {
      trigger: 'Sewer vs stormwater ambiguity',
      question:
        'Does this happen only during/after rain, and does the water smell like sewage or look like clear/silty rainwater?',
      reason: 'Differentiates stormwater/wet-weather effects from sanitary surcharge.',
      targetFieldIds: ['rainLink', 'waterQualitySmell'],
    },
    {
      trigger: 'Possible utility-side or shared drain issue',
      question:
        'Does overflow continue when no fixtures are being used, and are nearby properties or street areas affected too? Is this a shared/party/easement drain arrangement?',
      reason: 'Separates private-side blockage from shared/public network involvement.',
      targetFieldIds: ['continuingWithoutUse', 'siteRiskContext', 'sharedDrainArrangement'],
    },
    {
      trigger: 'Ownership boundary unclear',
      question:
        'Do you know whether the issue is before or after the nearest inspection opening, boundary trap, ORG, cleanout, or test tee?',
      reason:
        'Improves private-side vs utility-side responsibility reasoning without overcommitting.',
      targetFieldIds: ['ownershipBoundaryKnown', 'accessPointAvailability'],
    },
    {
      trigger: 'Terminology mismatch AU vs US',
      question:
        'Is the nearest access point described as an ORG/inspection opening/boundary trap, or a cleanout/test tee?',
      reason:
        'Maps local terminology to correct system and access-point interpretation for dispatch planning.',
      targetFieldIds: ['jurisdictionContext', 'accessPointAvailability'],
    },
    {
      trigger: 'Commercial trade-waste context',
      question:
        'Is this in a commercial kitchen or food-prep area, and when was the grease trap/interceptor last serviced?',
      reason: 'Determines whether trade-waste pathway and specialist dispatch are required.',
      targetFieldIds: ['commercialAreaType', 'greaseTrapServiceRecency'],
    },
    {
      trigger: 'Septic suspicion',
      question:
        'Is the property on septic/onsite wastewater, and is there pooling, odour, or an alarm at the system?',
      reason: 'Redirects diagnosis from mains sewer to onsite wastewater failure pathway.',
      targetFieldIds: ['systemTypeKnown', 'septicWarningSignals'],
    },
  ],
  evidenceRequirements: [
    {
      evidenceId: 'affected-fixture-or-overflow-video',
      label: 'Affected fixture/overflow video',
      description: 'Short video of backup, gurgling, or overflow point if safe.',
      required: true,
      captureReason: 'Dynamic evidence improves branch-vs-main drain reasoning.',
    },
    {
      evidenceId: 'access-point-photo',
      label: 'Access-point photo (ORG/BT/inspection/cleanout/test tee/pit)',
      description: 'Photo of relevant diagnostic access point and any visible overflow.',
      required: true,
      captureReason: 'Shows diagnostic access condition and likely blockage zone.',
    },
    {
      evidenceId: 'rain-context-photo',
      label: 'Rain and external flow context photo',
      description: 'Photo of yard, pits, downpipes, or overflow path context.',
      required: false,
      captureReason: 'Helps distinguish stormwater and wet-weather inflow scenarios.',
      appliesToSystems: ['stormwater', 'sewer_wastewater'],
    },
    {
      evidenceId: 'commercial-grease-trap-record',
      label: 'Grease trap/interceptor evidence',
      description: 'Photo of trap area and latest service/pump-out details if commercial.',
      required: false,
      captureReason: 'Trade-waste maintenance status changes likely cause and routing.',
      appliesToSystems: ['commercial_trade_waste'],
    },
    {
      evidenceId: 'septic-system-evidence',
      label: 'Septic system warning evidence',
      description: 'Photo of pooling/trench/alarm panel and relevant maintenance details.',
      required: false,
      captureReason: 'Confirms onsite wastewater pathway and urgency implications.',
      appliesToSystems: ['septic_onsite_wastewater'],
    },
  ],
  confidenceRules: [
    {
      ruleId: 'high-single-system-consistency',
      level: 'high',
      when: 'Multiple consistent clues indicate one blockage pathway with minimal contradiction.',
      rationale: 'Strongly aligned symptom and context signals support confident routing.',
    },
    {
      ruleId: 'medium-partial-classification',
      level: 'medium',
      when: 'Likely system is indicated but key differentiators or ownership details are missing.',
      rationale: 'Reasonable classification is possible but confidence is not final.',
    },
    {
      ruleId: 'low-competing-pathways',
      level: 'low',
      when: 'Competing sewer/stormwater/utility/septic explanations remain plausible.',
      rationale: 'Insufficient certainty for narrow diagnosis without targeted follow-up evidence.',
    },
  ],
  urgencyRules: [
    {
      ruleId: 'emergency-sewage-inside',
      condition: 'Sewage overflow inside occupied area or active contamination exposure',
      urgencyLevel: 'emergency',
      reason: 'Immediate public-health hazard requiring urgent professional response.',
    },
    {
      ruleId: 'emergency-sanitation-loss',
      condition: 'No usable toilet/sanitation available with active backup',
      urgencyLevel: 'emergency',
      reason: 'Service interruption and health risk require immediate escalation.',
    },
    {
      ruleId: 'high-multi-fixture-overflow',
      condition: 'Multiple fixtures affected and outside relief points overflowing',
      urgencyLevel: 'high',
      reason: 'Likely main blockage or surcharge with escalating property risk.',
    },
    {
      ruleId: 'high-commercial-health-context',
      condition: 'Commercial food/healthcare contamination or hygiene impact risk',
      urgencyLevel: 'high',
      reason: 'Public-facing health consequences require rapid specialist triage.',
    },
    {
      ruleId: 'medium-local-contained',
      condition: 'Single fixture or contained branch issue with no contamination indicators',
      urgencyLevel: 'medium',
      reason: 'Still requires service but without immediate critical hazard indicators.',
    },
  ],
  customerSafetyTemplates: [
    {
      templateId: 'sewage-overflow-safety',
      scenario: 'Sewage overflow or contamination exposure',
      templateText:
        'Please avoid contact with wastewater, keep children and pets away, and stop using affected fixtures until assessed. If wastewater is near electrical equipment, keep clear and wait for urgent attendance.',
    },
    {
      templateId: 'multi-fixture-backup-safety',
      scenario: 'Multiple fixture backup without confirmed contamination',
      templateText:
        'Minimize fixture use to prevent further backup. If overflow begins, stop use immediately and keep clear of affected areas while arranging urgent inspection.',
    },
    {
      templateId: 'commercial-contamination-safety',
      scenario: 'Commercial food-prep area contamination risk',
      templateText:
        'Treat backed-up wastewater in food-prep/customer areas as a critical hygiene risk and escalate to urgent professional response before resuming normal operations.',
    },
    {
      templateId: 'septic-warning-safety',
      scenario: 'Septic/onsite wastewater warning signals',
      templateText:
        'Avoid contact with pooled effluent areas and reduce water use until the onsite wastewater system is assessed. Keep people and pets away from affected ground.',
    },
  ],
  commercialComplexityFactors: [
    'Food safety, hygiene, and operational continuity constraints',
    'Trade-waste agreements and grease-trap/interceptor service status',
    'Shared drains, strata/tenancy coordination, and utility handoff ambiguity',
    'Public-area contamination obligations and regulator notification thresholds',
    'Access limitations to ORG/inspection/cleanout points in dense sites',
    'AU/US terminology differences: ORG/boundary trap/inspection shaft vs cleanout/test tee',
    'Ownership handoff ambiguity between private lateral/main and utility main by jurisdiction',
    'Shared/party/easement drain responsibility uncertainty in strata/duplex/townhouse contexts',
  ],
  agentReasoningLoop: [
    {
      step: 1,
      label: 'Capture symptom scope',
      objective: 'Determine fixture count, locations, and overflow behavior.',
    },
    {
      step: 2,
      label: 'Run safety and contamination screen',
      objective: 'Identify immediate health/electrical/public-risk escalation needs.',
    },
    {
      step: 3,
      label: 'Classify likely system pathway',
      objective: 'Differentiate local, branch, main sewer, stormwater, septic, utility/shared, or trade-waste issues.',
    },
    {
      step: 4,
      label: 'Ask highest-impact differentiating question',
      objective: 'Reduce uncertainty between top competing blockage hypotheses.',
    },
    {
      step: 5,
      label: 'Request critical evidence',
      objective: 'Collect safe visual/context evidence needed for routing and quote-readiness.',
    },
    {
      step: 6,
      label: 'Assess quote readiness and next action',
      objective: 'Decide whether to quote, dispatch urgent attendance, or escalate to utility/specialist pathway.',
    },
  ],
  boundariesAndDisclaimers: [
    'Knowledge pack supports intake qualification and triage only.',
    'No DIY repair instructions should be provided.',
    'No legal/compliance determination is made by this pack.',
    'Ownership boundaries vary by utility and jurisdiction; confirm at dispatch.',
    'Do not present private-vs-utility responsibility as final until local handoff points are confirmed.',
    'Combined-sewer wet-weather reasoning may apply in some US jurisdictions but is not default Australian residential logic.',
    'Where contamination or safety context is unclear, prioritize escalation over certainty.',
  ],
};
