import {
  BusinessType,
  DynamicFieldDefinition,
  TRADE_TYPES,
  TradeType,
} from '@/types';

export const COMMON_ENQUIRY_FIELDS: DynamicFieldDefinition[] = [
  {
    id: 'jobDescription',
    label: 'Job description',
    inputType: 'text',
    required: true,
    appliesTo: 'common',
  },
  {
    id: 'urgency',
    label: 'Urgency',
    inputType: 'select',
    required: true,
    options: ['low', 'medium', 'high', 'emergency'],
    appliesTo: 'common',
  },
];

export const BUSINESS_TYPES: BusinessType[] = [
  {
    id: 'plumber',
    name: 'Plumber',
    category: 'plumbing',
    servicesPerformed: [
      'Burst pipe repairs',
      'Blocked drain clearing',
      'Hot water service repairs',
      'Tap/toilet installations',
    ],
    commonFields: COMMON_ENQUIRY_FIELDS,
    tradeFields: [
      { id: 'isEmergency', label: 'Emergency?', inputType: 'boolean', required: true, appliesTo: 'trade' },
      { id: 'hasWaterLeak', label: 'Water leak?', inputType: 'boolean', appliesTo: 'trade' },
      { id: 'hasBlockedDrain', label: 'Blocked drain?', inputType: 'boolean', appliesTo: 'trade' },
      { id: 'hotWaterServiceIssue', label: 'Hot water service issue?', inputType: 'boolean', appliesTo: 'trade' },
      { id: 'propertyType', label: 'Property type', inputType: 'select', options: ['House', 'Apartment', 'Commercial'], appliesTo: 'trade' },
    ],
    urgencyRules: [
      { ifField: 'isEmergency', equals: true, scoreDelta: 45, reason: 'Customer marked emergency' },
      { ifField: 'hasWaterLeak', equals: true, scoreDelta: 30, reason: 'Active leak risk' },
      { ifField: 'hasBlockedDrain', equals: true, scoreDelta: 18, reason: 'Drain blockage can escalate' },
    ],
    photoHints: [
      'Photo of leak source or affected area',
      'Photo of shutoff valve / meter if visible',
      'Photo of hot water unit compliance sticker',
    ],
    suggestedResponseTemplates: {
      emergency:
        'Thanks for your plumbing enquiry. We can prioritise this as urgent and confirm the earliest emergency attendance window.',
      standard:
        'Thanks for your plumbing enquiry. We can provide a quote window and next steps based on the details and photos shared.',
    },
    summaryRules: [
      'Highlight safety risks (flooding, no hot water, sewer smell)',
      'Call out whether emergency attendance is likely required',
    ],
  },
  {
    id: 'electrician',
    name: 'Electrician',
    category: 'electrical',
    servicesPerformed: [
      'Fault finding',
      'Power point/light installs',
      'Switchboard upgrades',
      'Safety checks',
    ],
    commonFields: COMMON_ENQUIRY_FIELDS,
    tradeFields: [
      { id: 'powerOutage', label: 'Partial power outage?', inputType: 'boolean', appliesTo: 'trade' },
      { id: 'burningSmell', label: 'Burning smell or sparks?', inputType: 'boolean', appliesTo: 'trade' },
      { id: 'switchboardIssue', label: 'Switchboard issue?', inputType: 'boolean', appliesTo: 'trade' },
      { id: 'serviceType', label: 'Service type', inputType: 'select', options: ['Repair', 'Install', 'Safety inspection'], required: true, appliesTo: 'trade' },
    ],
    urgencyRules: [
      { ifField: 'burningSmell', equals: true, scoreDelta: 50, reason: 'Electrical fire risk indicator' },
      { ifField: 'powerOutage', equals: true, scoreDelta: 28, reason: 'Loss of power' },
      { ifField: 'switchboardIssue', equals: true, scoreDelta: 20, reason: 'Switchboard concern' },
    ],
    photoHints: [
      'Photo of switchboard and tripped breakers',
      'Photo of affected outlet/light fitting',
      'Photo of appliance involved (if safe)',
    ],
    suggestedResponseTemplates: {
      emergency:
        'Thanks for your electrical enquiry. For safety, avoid using affected circuits and we can prioritise urgent attendance.',
      standard:
        'Thanks for your electrical enquiry. We can review your details and confirm a suitable inspection/quote window.',
    },
    summaryRules: [
      'Flag any electrical safety hazards immediately',
      'Prioritise service type and outage scope',
    ],
  },
  {
    id: 'landscaper',
    name: 'Landscaper',
    category: 'outdoor',
    servicesPerformed: [
      'Garden cleanups',
      'Planting and design',
      'Turf and irrigation',
      'Retaining and edging',
    ],
    commonFields: COMMON_ENQUIRY_FIELDS,
    tradeFields: [
      { id: 'serviceType', label: 'Service type', inputType: 'select', options: ['Design', 'Maintenance', 'Turf', 'Retaining wall'], required: true, appliesTo: 'trade' },
      { id: 'siteAccess', label: 'Easy site access?', inputType: 'boolean', appliesTo: 'trade' },
      { id: 'hasDeadline', label: 'Fixed completion deadline?', inputType: 'boolean', appliesTo: 'trade' },
      { id: 'budgetBand', label: 'Budget band', inputType: 'select', options: ['<2k', '2k-10k', '10k+'], appliesTo: 'trade' },
    ],
    urgencyRules: [
      { ifField: 'hasDeadline', equals: true, scoreDelta: 16, reason: 'Customer has deadline' },
    ],
    photoHints: [
      'Wide photo of current yard/site',
      'Photos of problem zones (drainage/slope)',
      'Inspiration/reference style photos (optional)',
    ],
    suggestedResponseTemplates: {
      emergency:
        'Thanks for your landscaping enquiry. We can prioritise this request and confirm a suitable site visit slot.',
      standard:
        'Thanks for your landscaping enquiry. We can review scope, photos and timeline, then provide a quote visit.',
    },
    summaryRules: [
      'Identify scope complexity and access constraints',
      'Note if quote should include design + implementation',
    ],
  },
];

export const BUSINESS_TYPE_BY_ID: Partial<Record<TradeType, BusinessType>> =
  BUSINESS_TYPES.reduce((acc, businessType) => {
    acc[businessType.id] = businessType;
    return acc;
  }, {} as Partial<Record<TradeType, BusinessType>>);

export const BUSINESS_TYPE_IDS: TradeType[] = TRADE_TYPES;

export const MOCK_BUSINESSES = [
  { id: 'biz-1', name: 'Troy Plumbing Co', trade: 'plumber' as const },
  { id: 'biz-2', name: 'Sparkline Electrical', trade: 'electrician' as const },
  { id: 'biz-3', name: 'Greenline Landscapes', trade: 'landscaper' as const },
];

export function getBusinessTypeById(id: TradeType): BusinessType {
  return BUSINESS_TYPE_BY_ID[id] ?? BUSINESS_TYPES[0];
}
