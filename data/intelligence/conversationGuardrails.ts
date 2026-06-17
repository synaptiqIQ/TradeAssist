import { AiConversationAgentOutput } from '@/types/aiConversation';

interface GuardrailInput {
  aiOutput: AiConversationAgentOutput;
  answeredFields: Record<string, string | boolean>;
  currentKnownFacts: Record<string, string | boolean>;
  latestCustomerMessage: string;
  suggestedNextQuestion: string;
}

export interface GuardrailResult {
  passed: boolean;
  failures: string[];
  warnings: string[];
  safeFallbackMessage?: string;
}

const UNSAFE_TOKENS = [
  'touch wastewater',
  'open pit',
  'open cover',
  'open manhole',
  'open org',
  'open cleanout',
  'enter confined space',
  'enter the pit',
  'repair it yourself',
];

function includesAny(text: string, tokens: string[]): boolean {
  const lower = text.toLowerCase();
  return tokens.some((token) => lower.includes(token));
}

function inferDomains(text: string): Set<'drain' | 'hot_water' | 'leak' | 'electrical'> {
  const normalized = text.toLowerCase();
  const domains = new Set<'drain' | 'hot_water' | 'leak' | 'electrical'>();
  if (
    includesAny(normalized, [
      'drain',
      'sewer',
      'sewage',
      'wastewater',
      'gully',
      'blocked',
      'overflow',
      'org',
      'cleanout',
    ])
  ) {
    domains.add('drain');
  }
  if (includesAny(normalized, ['hot water', 'hws', 'heater', 'cylinder', 'tank'])) {
    domains.add('hot_water');
  }
  if (includesAny(normalized, ['leak', 'burst', 'flood', 'pooling water', 'water line'])) {
    domains.add('leak');
  }
  if (includesAny(normalized, ['electrical', 'switchboard', 'power point', 'outlet', 'meter box'])) {
    domains.add('electrical');
  }
  return domains;
}

export function validateAiConversationOutput(input: GuardrailInput): GuardrailResult {
  const failures: string[] = [];
  const warnings: string[] = [];
  const assistant = input.aiOutput.assistantMessage.toLowerCase();
  const nextQuestion = input.aiOutput.nextBestQuestion.toLowerCase();
  const aiText = `${assistant} ${nextQuestion}`;

  if (includesAny(assistant, UNSAFE_TOKENS) || includesAny(nextQuestion, UNSAFE_TOKENS)) {
    failures.push('unsafe_instruction_detected');
  }
  if (assistant.includes('100%') || assistant.includes('certainly') || assistant.includes('definitely the cause')) {
    warnings.push('overconfident_diagnosis_detected');
  }
  if (assistant.includes('$') || assistant.includes('quote is') || assistant.includes('cost will be')) {
    warnings.push('pricing_commitment_detected');
  }
  if (
    input.answeredFields.overflowStatus === 'outside' &&
    nextQuestion.includes('single most important current symptom')
  ) {
    warnings.push('repeated_answered_question_detected');
  }
  const customerMessageUsed = input.latestCustomerMessage
    .toLowerCase()
    .split(/\s+/)
    .slice(0, 2)
    .some((term) => term.length > 2 && assistant.includes(term));
  if (!customerMessageUsed && !assistant.includes('thanks')) {
    warnings.push('customer_message_may_be_ignored');
  }
  const safetyKeywords = ['switchboard', 'power point', 'electrical', 'sewage inside'];
  if (
    includesAny(input.latestCustomerMessage, safetyKeywords) &&
    input.aiOutput.leadQualificationStatus !== 'safety_escalation_required'
  ) {
    failures.push('safety_escalation_missed');
  }
  const knownIssueType = String(input.currentKnownFacts.issueType ?? '').toLowerCase();
  const knownOverflowType = String(input.currentKnownFacts.outsideOverflowType ?? '').toLowerCase();
  const knownDomains = inferDomains(
    `${knownIssueType} ${knownOverflowType} ${String(input.currentKnownFacts.jobDescription ?? '')}`,
  );
  const aiDomains = inferDomains(aiText);
  const customerDomains = inferDomains(input.latestCustomerMessage);
  const strongDrainContext =
    knownDomains.has('drain') ||
    input.currentKnownFacts.sewageOdor === true ||
    knownOverflowType.includes('sewage');
  if (
    strongDrainContext &&
    aiDomains.has('hot_water') &&
    !customerDomains.has('hot_water')
  ) {
    failures.push('context_branch_mismatch_detected');
  }
  if (input.aiOutput.readyToFinalize === true && input.aiOutput.nextBestQuestion.trim().length > 0) {
    warnings.push('finalize_with_nonempty_question');
  }
  if (
    input.aiOutput.readyToFinalize === true &&
    (!input.aiOutput.finalResponse || input.aiOutput.finalResponse.trim().length === 0)
  ) {
    failures.push('finalize_without_final_response');
  }

  if (failures.length > 0) {
    return {
      passed: false,
      failures,
      warnings,
      safeFallbackMessage: `I want to keep this safe and accurate. ${input.suggestedNextQuestion}`,
    };
  }
  return { passed: true, failures: [], warnings };
}
