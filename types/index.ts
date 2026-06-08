export type TradeType =
  | 'plumber'
  | 'electrician'
  | 'landscaper'
  | 'builder'
  | 'painter'
  | 'roofer'
  | 'concreter'
  | 'carpenter'
  | 'tiler'
  | 'fencer'
  | 'tree_lopper'
  | 'pool_builder'
  | 'pest_control'
  | 'cleaner'
  | 'removalist'
  | 'locksmith'
  | 'hvac'
  | 'solar_installer'
  | 'handyman'
  | 'appliance_repair'
  | 'other';
export type Urgency = 'low' | 'medium' | 'high' | 'emergency';
export type EnquiryStatus = 'new' | 'responded' | 'converted' | 'archived';
export type BookingStatus =
  | 'requested'
  | 'confirmed'
  | 'needs_follow_up'
  | 'completed'
  | 'cancelled';

export interface BusinessProfile {
  name: string;
  trade: TradeType;
  phone: string;
  email: string;
  serviceArea: string;
  onboardingComplete: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
}

export interface Enquiry {
  id: string;
  customerId: string;
  trade: TradeType;
  urgency: Urgency;
  preferredDateTime: string;
  description: string;
  photoUrls: string[];
  extensionAnswers?: Record<string, string | boolean>;
  status: EnquiryStatus;
  createdAt: string;
}

export interface Booking {
  id: string;
  customerId: string;
  enquiryId?: string;
  trade: TradeType;
  urgency: Urgency;
  date: string;
  time: string;
  location: string;
  status: BookingStatus;
  notes: string;
}

export interface SuggestedResponse {
  enquiryId: string;
  text: string;
  channel: 'email' | 'sms';
}

export interface WebEnquiryPayload {
  name: string;
  phone: string;
  email: string;
  address: string;
  trade: TradeType;
  urgency: Urgency;
  preferredDateTime: string;
  description: string;
  photoNames: string[];
  extensionAnswers: Record<string, string | boolean>;
}

export type TradeCategory =
  | 'plumbing'
  | 'electrical'
  | 'outdoor'
  | 'building'
  | 'finishing'
  | 'specialist'
  | 'maintenance'
  | 'other';

export type DynamicFieldType = 'boolean' | 'select' | 'text';

export interface DynamicFormFieldDefinition {
  id: string;
  label: string;
  type: DynamicFieldType;
  required?: boolean;
  options?: string[];
  helperText?: string;
}

export interface BusinessType {
  id: TradeType;
  name: string;
  category: TradeCategory;
  formDefinition: {
    subtitle: string;
    extensionFields: DynamicFormFieldDefinition[];
  };
}

export const TRADE_TYPES: TradeType[] = [
  'plumber',
  'electrician',
  'landscaper',
  'builder',
  'painter',
  'roofer',
  'concreter',
  'carpenter',
  'tiler',
  'fencer',
  'tree_lopper',
  'pool_builder',
  'pest_control',
  'cleaner',
  'removalist',
  'locksmith',
  'hvac',
  'solar_installer',
  'handyman',
  'appliance_repair',
  'other',
];

export const TRADE_LABELS: Record<TradeType, string> = {
  plumber: 'Plumber',
  electrician: 'Electrician',
  landscaper: 'Landscaper',
  builder: 'Builder',
  painter: 'Painter',
  roofer: 'Roofer',
  concreter: 'Concreter',
  carpenter: 'Carpenter',
  tiler: 'Tiler',
  fencer: 'Fencer',
  tree_lopper: 'Tree Lopper',
  pool_builder: 'Pool Builder',
  pest_control: 'Pest Control',
  cleaner: 'Cleaner',
  removalist: 'Removalist',
  locksmith: 'Locksmith',
  hvac: 'HVAC',
  solar_installer: 'Solar Installer',
  handyman: 'Handyman',
  appliance_repair: 'Appliance Repair',
  other: 'Other',
};

export const URGENCY_LABELS: Record<Urgency, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  emergency: 'Emergency',
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  requested: 'Requested',
  confirmed: 'Confirmed',
  needs_follow_up: 'Needs Follow-up',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
