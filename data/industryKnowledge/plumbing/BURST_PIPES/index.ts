import { BurstPipeScenarioKnowledge } from '@/types/industryKnowledge';

export const burstPipesKnowledgePack: BurstPipeScenarioKnowledge = {
  scenarioId: 'plumbing_burst_pipes',
  scenarioName: 'Plumbing Burst Pipes',
  typicalCustomerDescriptions: [
    "Water is gushing from a pipe and flooding the room.",
    'There is a wet patch in the yard that keeps getting bigger.',
    'Our toilet and shower are backing up and it smells like sewage.',
    'The hot water unit is leaking near the relief valve.',
    'The meter keeps spinning even when everything is off.',
    'The side path is sinking and the paving is uneven.',
  ],
  systemClassificationSignals: [
    {
      signalId: 'pressurised-water',
      systemType: 'potable_cold_water',
      keywords: ['gushing', 'spraying', 'burst', 'flooding', 'meter spinning', 'low pressure'],
      contextClues: ['indoor wall leak', 'yard wet patch', 'service line', 'meter area'],
      interpretationNote:
        'Likely pressurised potable line failure; isolate status and location precision are critical.',
    },
    {
      signalId: 'hot-water-system',
      systemType: 'hot_water',
      keywords: ['hot water unit', 'cylinder', 'ptr', 'tpr', 'overflow pipe', 'no hot water'],
      contextClues: ['unit label', 'valve discharge', 'rust at base', 'hot line leak'],
      interpretationNote:
        'Likely equipment-side failure; unit model and valve/discharge evidence improve triage confidence.',
    },
    {
      signalId: 'sewer-overflow',
      systemType: 'sewer_wastewater',
      keywords: ['sewage smell', 'gurgling', 'outside gully', 'dirty water', 'backing up'],
      contextClues: ['toilet not flushing', 'overflow after rain', 'house wastewater exposure'],
      interpretationNote:
        'Likely sewer blockage/collapse/overflow; contamination risk and stop-use instructions apply.',
    },
    {
      signalId: 'stormwater-failure',
      systemType: 'stormwater',
      keywords: ['pit overflow', 'downpipe backing up', 'yard flooding', 'after rain'],
      contextClues: ['drain path flooding', 'surface collapse', 'rain dependence'],
      interpretationNote:
        'Likely stormwater path failure requiring drainage context and safe-access controls.',
    },
    {
      signalId: 'irrigation-main',
      systemType: 'irrigation',
      keywords: ['retic', 'sprinklers', 'solenoid', 'zone keeps running'],
      contextClues: ['controller', 'master valve', 'continual flow'],
      interpretationNote:
        'Likely irrigation valve or line fault; isolate irrigation supply and classify separately.',
    },
    {
      signalId: 'gas-adjacent-override',
      systemType: 'gas_adjacent',
      keywords: ['smell gas', 'near gas meter', 'gas service trench', 'lpg'],
      contextClues: ['excavation near service', 'odour near meter', 'utility corridor'],
      interpretationNote:
        'Gas-adjacent cases override normal plumbing flow and trigger emergency safety escalation.',
    },
  ],
  commonCauses: [
    'Ageing pipes and fittings',
    'Joint/fitting failures rather than pipe-wall rupture',
    'Corrosion and water-chemistry related degradation',
    'Ground movement and external loading on buried services',
    'Thermal expansion and pressure transients (water hammer/surge)',
    'Tree-root intrusion and sewer line collapse',
    'Faulty irrigation valves or solenoids',
  ],
  safetyCriticalHazards: [
    'Water near switchboards, outlets, or electrical appliances',
    'Uncontrolled indoor flooding or ceiling collapse risk',
    'Sewage overflow and wastewater contamination exposure',
    'Gas smell or excavation near gas service infrastructure',
    'Open trench, unstable excavation, or ground collapse',
    'Inability to isolate flow while property damage escalates',
  ],
  escalationConditions: [
    'Uncontrolled flooding that cannot be isolated',
    'Water entering electrics, walls, ceilings, or structural zones',
    'Sewer overflow inside or under occupied building areas',
    'Foul wastewater exposure to people, pets, or public areas',
    'Smell of gas or active work near gas services',
    'Road/footpath collapse or public-land service failures',
    'Commercial contamination or public-health exposure risk',
    'Vulnerable occupants impacted by water/sanitation outage',
  ],
  quoteReadinessFields: [
    {
      fieldId: 'systemType',
      label: 'Likely system type',
      required: true,
      rationale: 'Determines safety pathway and trade response.',
    },
    {
      fieldId: 'exactLocation',
      label: 'Exact leak/overflow location',
      required: true,
      rationale: 'Location drives access method and repair complexity.',
    },
    {
      fieldId: 'isolationStatus',
      label: 'Isolation attempt outcome',
      required: true,
      rationale: 'Confirms whether flow is controlled and urgency is reducing.',
    },
    {
      fieldId: 'activeFlowStatus',
      label: 'Active flow state',
      required: true,
      rationale: 'Distinguishes emergency dispatch versus planned attendance.',
    },
    {
      fieldId: 'affectedServices',
      label: 'Services currently impacted',
      required: true,
      rationale: 'Captures business/household continuity impact.',
    },
    {
      fieldId: 'accessConstraints',
      label: 'Access and excavation constraints',
      required: true,
      rationale: 'Underground or constrained access lowers remote quote confidence.',
    },
    {
      fieldId: 'evidenceOnHand',
      label: 'Evidence available now',
      required: true,
      rationale: 'Photos/video/model details are needed for responsible scoping.',
    },
    {
      fieldId: 'boundaryOwnershipClue',
      label: 'Private/public asset boundary clue',
      required: false,
      rationale: 'Impacts referral pathway and authority involvement.',
    },
  ],
  nextBestQuestionPatterns: [
    {
      trigger: 'Active leak but isolation status unknown',
      question:
        'Can you turn the water off at the meter now, and tell me whether the flow stops completely?',
      reason: 'Confirms containment and changes urgency classification quickly.',
      targetFieldIds: ['isolationStatus', 'activeFlowStatus'],
    },
    {
      trigger: 'Hidden leak indicators (wet patch/meter movement)',
      question:
        'Is the wet patch getting bigger, and is your water meter still moving with everything off?',
      reason: 'Raises concealed underground leak confidence.',
      targetFieldIds: ['concealedLeakLikelihood', 'meterMovement'],
    },
    {
      trigger: 'Sewer indicators present',
      question:
        'Are toilets or the outside overflow gully backing up, and is there a sewage smell?',
      reason: 'Separates wastewater overflow from clean-water burst response.',
      targetFieldIds: ['systemType', 'contaminationRisk'],
    },
    {
      trigger: 'Underground complaint',
      question:
        'Has anyone dug it up yet, and if so how deep is it and what services are nearby?',
      reason: 'Captures excavation risk and quote confidence constraints.',
      targetFieldIds: ['excavationRisk', 'depth', 'adjacentServices'],
    },
    {
      trigger: 'Hot-water clues present',
      question:
        "Can you send a photo of the unit label and the exact valve or pipe it's leaking from?",
      reason: 'Improves model-specific diagnosis and parts confidence.',
      targetFieldIds: ['equipmentModel', 'leakPoint'],
    },
    {
      trigger: 'Commercial site context',
      question:
        'Can this zone be isolated without shutting the whole site, and what area use is affected?',
      reason: 'Captures continuity and contamination implications.',
      targetFieldIds: ['zoneIsolation', 'siteHazard', 'operationalImpact'],
    },
  ],
  evidenceRequirements: [
    {
      evidenceId: 'wide-context-photo',
      label: 'Wide context photo',
      description: 'One wide shot showing surrounding area and leak context.',
      required: true,
      captureReason: 'Supports location and safety context classification.',
    },
    {
      evidenceId: 'close-leak-photo',
      label: 'Close-up leak photo',
      description: 'Close image of leak point, overflow point, or affected fitting.',
      required: true,
      captureReason: 'Improves likely failure-mode inference.',
    },
    {
      evidenceId: 'active-flow-video',
      label: 'Short active-flow video',
      description: 'Short clip if active flow can be safely recorded.',
      required: false,
      captureReason: 'Helps verify severity and containment state.',
    },
    {
      evidenceId: 'isolation-result-note',
      label: 'Isolation result note',
      description: 'Customer note whether flow changed after isolation attempt.',
      required: true,
      captureReason: 'Critical for urgency and dispatch planning.',
    },
    {
      evidenceId: 'hot-water-data-plate',
      label: 'Hot-water unit data plate and valve photo',
      description: 'Model plate and valve/discharge point when hot-water system involved.',
      required: false,
      captureReason: 'Enables equipment-specific diagnosis and parts planning.',
      appliesToSystems: ['hot_water'],
    },
    {
      evidenceId: 'cctv-or-collapse-proof',
      label: 'Sewer CCTV/collapse proof',
      description: 'CCTV or collapse evidence if sewer failure suspected.',
      required: false,
      captureReason: 'Improves sewer repair-path confidence and escalation quality.',
      appliesToSystems: ['sewer_wastewater'],
    },
  ],
  confidenceRules: [
    {
      ruleId: 'high-confidence-system',
      level: 'high',
      when:
        'Text includes both strong symptom keywords and location/context clues for one system.',
      rationale: 'Combined symptom + context gives reliable classification direction.',
    },
    {
      ruleId: 'medium-confidence-missing-context',
      level: 'medium',
      when: 'System appears likely but isolation status or exact location is missing.',
      rationale: 'Core classification is probable but operational constraints remain unknown.',
    },
    {
      ruleId: 'low-confidence-multi-system',
      level: 'low',
      when:
        'Complaint could fit multiple systems or includes underground/public-land/utility ambiguity.',
      rationale: 'Unsafe to over-commit without more evidence and targeted follow-up.',
    },
  ],
  urgencyRules: [
    {
      ruleId: 'emergency-uncontrolled-flooding',
      condition: 'Uncontrolled flooding, leak near electrics, or structural collapse risk present',
      urgencyLevel: 'emergency',
      reason: 'Immediate life-safety or severe property-risk conditions.',
    },
    {
      ruleId: 'emergency-sewer-or-gas',
      condition: 'Sewer overflow exposure or gas-adjacent warning signals present',
      urgencyLevel: 'emergency',
      reason: 'Public-health or ignition hazards override normal pathway.',
    },
    {
      ruleId: 'high-underground-or-storm-failure',
      condition: 'Underground service burst or stormwater failure with active flooding',
      urgencyLevel: 'high',
      reason: 'Likely escalating damage and access complexity requiring rapid attendance.',
    },
    {
      ruleId: 'medium-irrigation-or-contained',
      condition: 'Contained irrigation leak or isolated non-hazard leak with minimal impact',
      urgencyLevel: 'medium',
      reason: 'Still requires service but no immediate critical hazard.',
    },
  ],
  customerSafetyTemplates: [
    {
      templateId: 'active-clean-water-burst',
      scenario: 'Active clean-water burst',
      templateText:
        'If it is safe, shut water at the meter or nearest isolation valve. If water is near electrics or inside walls/ceilings, do not re-energise affected circuits. Keep people away from flooding paths and sagging ceilings. Send one wide and one close photo if safe.',
    },
    {
      templateId: 'sewer-overflow',
      scenario: 'Sewer overflow or foul-water back-up',
      templateText:
        'Please stop using toilets, showers, sinks, and laundry fixtures until confirmed safe. Keep people and pets away from wastewater. If safe, send photos of overflow points and outside gully evidence.',
    },
    {
      templateId: 'gas-adjacent',
      scenario: 'Gas smell or gas-adjacent excavation',
      templateText:
        'If you smell gas, keep clear of flames, sparks, and appliances. Turn gas off only if safe and known. Do not continue excavation until services are located and made safe.',
    },
    {
      templateId: 'hot-water-leak',
      scenario: 'Hot-water leak',
      templateText:
        'Avoid contact with hot discharge. Isolate the unit if safe and send a wide photo, model label photo, and valve/discharge-point photo. Do not re-energise if nearby controls are wet.',
    },
  ],
  commercialComplexityFactors: [
    'Ability to isolate only the affected zone versus whole-site shutdown',
    'Operational impact during business hours and after-hours access constraints',
    'Backflow hazard context in food, healthcare, industrial, or public-facing sites',
    'Potential contamination exposure and sanitation obligations',
    'Multi-tenant/strata coordination and asset-boundary responsibilities',
    'Road/footpath permits, reinstatement standards, and utility coordination',
  ],
  agentReasoningLoop: [
    {
      step: 1,
      label: 'Interpret free text',
      objective: 'Map customer language to likely systems and symptom clusters.',
    },
    {
      step: 2,
      label: 'Run safety check',
      objective: 'Detect hazards that require immediate escalation and safety messaging.',
    },
    {
      step: 3,
      label: 'Infer likely system and causes',
      objective: 'Estimate highest-probability classification without over-claiming certainty.',
    },
    {
      step: 4,
      label: 'Ask next-best question',
      objective: 'Fill the single most important missing field for safe progression.',
    },
    {
      step: 5,
      label: 'Capture answer and update confidence',
      objective: 'Refine structured fields and confidence level incrementally.',
    },
    {
      step: 6,
      label: 'Check quote readiness',
      objective: 'Decide between quote-ready output or attendance/assessment pathway.',
    },
  ],
  boundariesAndDisclaimers: [
    'Mock knowledge pack for qualification and service coordination only.',
    'Not legal, engineering, or compliance certification advice.',
    'Jurisdiction and utility rules vary and must be validated at dispatch.',
    'No live pricing automation; cost references remain indicative only.',
    'No DIY repair instructions should be generated from this pack.',
    'Where safety context is uncertain, escalate to urgent professional attendance.',
  ],
};
