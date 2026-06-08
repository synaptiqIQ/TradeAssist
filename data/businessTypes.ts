import { BusinessType, TRADE_TYPES, TradeType } from '@/types';

export const BUSINESS_TYPES: BusinessType[] = [
  {
    id: 'plumber',
    name: 'Plumber',
    category: 'plumbing',
    formDefinition: {
      subtitle: 'Tell us about your plumbing issue and we will get back with next steps.',
      extensionFields: [
        { id: 'isEmergency', label: 'Emergency?', type: 'boolean', required: true },
        { id: 'hasWaterLeak', label: 'Water leak?', type: 'boolean' },
        { id: 'hasBlockedDrain', label: 'Blocked drain?', type: 'boolean' },
        { id: 'hotWaterService', label: 'Hot water service issue?', type: 'boolean' },
      ],
    },
  },
  {
    id: 'electrician',
    name: 'Electrician',
    category: 'electrical',
    formDefinition: {
      subtitle: 'Describe your electrical issue or installation request.',
      extensionFields: [
        { id: 'powerOutage', label: 'Partial power outage?', type: 'boolean' },
        { id: 'switchboardIssue', label: 'Switchboard issue?', type: 'boolean' },
      ],
    },
  },
  {
    id: 'landscaper',
    name: 'Landscaper',
    category: 'outdoor',
    formDefinition: {
      subtitle: 'Share your garden or landscaping goals.',
      extensionFields: [
        { id: 'serviceType', label: 'Service type', type: 'select', options: ['Design', 'Maintenance', 'Turf', 'Retaining wall'] },
      ],
    },
  },
  {
    id: 'builder',
    name: 'Builder',
    category: 'building',
    formDefinition: {
      subtitle: 'Tell us about your building or renovation project.',
      extensionFields: [{ id: 'projectStage', label: 'Project stage', type: 'select', options: ['Planning', 'Ready to quote', 'Ready to start'] }],
    },
  },
  { id: 'painter', name: 'Painter', category: 'finishing', formDefinition: { subtitle: 'Describe the painting work needed.', extensionFields: [] } },
  { id: 'roofer', name: 'Roofer', category: 'building', formDefinition: { subtitle: 'Describe the roofing issue or project.', extensionFields: [] } },
  { id: 'concreter', name: 'Concreter', category: 'building', formDefinition: { subtitle: 'Tell us about your concreting job.', extensionFields: [] } },
  { id: 'carpenter', name: 'Carpenter', category: 'building', formDefinition: { subtitle: 'Describe your carpentry request.', extensionFields: [] } },
  { id: 'tiler', name: 'Tiler', category: 'finishing', formDefinition: { subtitle: 'Describe your tiling job.', extensionFields: [] } },
  { id: 'fencer', name: 'Fencer', category: 'outdoor', formDefinition: { subtitle: 'Tell us about your fencing requirements.', extensionFields: [] } },
  { id: 'tree_lopper', name: 'Tree Lopper', category: 'outdoor', formDefinition: { subtitle: 'Tell us what tree work is needed.', extensionFields: [] } },
  { id: 'pool_builder', name: 'Pool Builder', category: 'specialist', formDefinition: { subtitle: 'Describe your pool project.', extensionFields: [] } },
  { id: 'pest_control', name: 'Pest Control', category: 'specialist', formDefinition: { subtitle: 'What pests are you dealing with?', extensionFields: [] } },
  { id: 'cleaner', name: 'Cleaner', category: 'maintenance', formDefinition: { subtitle: 'Tell us what cleaning service is required.', extensionFields: [] } },
  { id: 'removalist', name: 'Removalist', category: 'specialist', formDefinition: { subtitle: 'Describe your move details.', extensionFields: [] } },
  { id: 'locksmith', name: 'Locksmith', category: 'specialist', formDefinition: { subtitle: 'Tell us about your lock issue.', extensionFields: [] } },
  { id: 'hvac', name: 'HVAC', category: 'specialist', formDefinition: { subtitle: 'Describe your heating/cooling request.', extensionFields: [] } },
  { id: 'solar_installer', name: 'Solar Installer', category: 'specialist', formDefinition: { subtitle: 'Tell us about your solar project.', extensionFields: [] } },
  { id: 'handyman', name: 'Handyman', category: 'maintenance', formDefinition: { subtitle: 'Describe the odd jobs you need done.', extensionFields: [] } },
  { id: 'appliance_repair', name: 'Appliance Repair', category: 'maintenance', formDefinition: { subtitle: 'Which appliance needs repair?', extensionFields: [] } },
  { id: 'other', name: 'Other', category: 'other', formDefinition: { subtitle: 'Describe what you need and we will route it.', extensionFields: [] } },
];

export const BUSINESS_TYPE_BY_ID: Record<TradeType, BusinessType> = BUSINESS_TYPES.reduce(
  (acc, type) => {
    acc[type.id] = type;
    return acc;
  },
  {} as Record<TradeType, BusinessType>,
);

export const BUSINESS_TYPE_IDS: TradeType[] = TRADE_TYPES;

export function getBusinessTypeById(id: TradeType): BusinessType {
  return BUSINESS_TYPE_BY_ID[id] ?? BUSINESS_TYPE_BY_ID.other;
}
