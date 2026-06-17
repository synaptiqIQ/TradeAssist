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
export type RecommendedNextAction =
  | 'accept'
  | 'reject'
  | 'follow_up'
  | 'book_site_visit'
  | 'request_more_info';
export type EvidenceType = 'photo' | 'video' | 'document';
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
  servicesOffered: string;
  jobsNotAccepted: string;
  minimumJobValue: string;
  websiteUrl: string;
  onboardingComplete: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
}

export interface QualifiedJobSummary {
  headline: string;
  summary: string;
  urgencyScore: number;
  urgencyLabel: Urgency;
  missingInformationWarnings: string[];
  recommendedNextAction: RecommendedNextAction;
  suggestedResponse: string;
  highlights: string[];
}

export interface CustomerEnquiry {
  id: string;
  customerId: string;
  trade: TradeType;
  tradeCategory?: TradeCategory;
  urgency: Urgency;
  preferredDateTime: string;
  description: string;
  photoUrls: string[];
  rawAnswers: Record<string, string | boolean>;
  extensionAnswers?: Record<string, string | boolean>; // Backward-compatible alias
  originalCustomerDescription?: string;
  interpretedFields?: Record<string, string | boolean>;
  followUpAnswers?: Array<{ fieldId: string; question: string; answer: string }>;
  additionalContext?: string[];
  evidenceItems?: EnquiryEvidenceItem[];
  photosSkippedForNow?: boolean;
  evidenceMissingWarnings?: string[];
  interpretationConfidence?: 'low' | 'medium' | 'high';
  understandingSummary?: string;
  customerConfirmedUnderstanding?: boolean;
  intakeSessionId?: string;
  serviceType?: string;
  qualifiedSummary?: QualifiedJobSummary;
  status: EnquiryStatus;
  createdAt: string;
}

export type Enquiry = CustomerEnquiry;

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

export interface EnquiryEvidenceItem {
  evidenceId: string;
  type: EvidenceType;
  label: string;
  description: string;
  captureReason: string;
  requiredForQuote: boolean;
  provided: boolean;
  mockUri?: string;
}

export interface IntakeSession {
  id: string;
  businessId: string;
  businessName: string;
  trade: TradeType;
  serviceType?: string;
  answers: Record<string, string | boolean>;
  originalCustomerDescription?: string;
  interpretedFields?: Record<string, string | boolean>;
  followUpAnswers?: Array<{ fieldId: string; question: string; answer: string }>;
  additionalContext?: string[];
  evidenceItems?: EnquiryEvidenceItem[];
  photosSkippedForNow?: boolean;
  evidenceMissingWarnings?: string[];
  interpretationConfidence?: 'low' | 'medium' | 'high';
  understandingSummary?: string;
  customerConfirmedUnderstanding?: boolean;
  photoNames: string[];
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  preferredDateTime: string;
  notes: string;
  submittedAt?: string;
}

export interface WebEnquiryPayload {
  businessId?: string;
  businessName?: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  trade: TradeType;
  serviceType?: string;
  urgency: Urgency;
  preferredDateTime: string;
  description: string;
  photoNames: string[];
  extensionAnswers?: Record<string, string | boolean>;
  rawAnswers?: Record<string, string | boolean>;
  originalCustomerDescription?: string;
  interpretedFields?: Record<string, string | boolean>;
  followUpAnswers?: Array<{ fieldId: string; question: string; answer: string }>;
  additionalContext?: string[];
  evidenceItems?: EnquiryEvidenceItem[];
  photosSkippedForNow?: boolean;
  evidenceMissingWarnings?: string[];
  interpretationConfidence?: 'low' | 'medium' | 'high';
  understandingSummary?: string;
  customerConfirmedUnderstanding?: boolean;
  qualifiedSummary?: QualifiedJobSummary;
  intakeSessionId?: string;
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

export interface DynamicFieldDefinition {
  id: string;
  label: string;
  inputType: DynamicFieldType;
  required?: boolean;
  options?: string[];
  helperText?: string;
  placeholder?: string;
  appliesTo?: 'common' | 'trade';
}

export type DynamicFormFieldDefinition = DynamicFieldDefinition;

export interface BusinessType {
  id: TradeType;
  name: string;
  category: TradeCategory;
  servicesPerformed: string[];
  commonFields: DynamicFieldDefinition[];
  tradeFields: DynamicFieldDefinition[];
  urgencyRules: Array<{
    ifField: string;
    equals: string | boolean;
    scoreDelta: number;
    reason: string;
  }>;
  photoHints: string[];
  suggestedResponseTemplates: {
    emergency: string;
    standard: string;
  };
  summaryRules: string[];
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

export * from './intelligence';
export * from './hypothesis';
export * from './knowledgeRetrieval';
export * from './aiConversation';
export * from './conversation';
export * from './orchestration';
