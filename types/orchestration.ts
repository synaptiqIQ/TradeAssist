export interface AgentRole {
  roleId: string;
  displayName: string;
  purpose: string;
  capabilities: string[];
  safetyBoundaries: string[];
}

export interface AgentTask {
  taskId: string;
  roleId: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  requiredContextKeys: string[];
  acceptanceCriteria: string[];
}

export interface AgentContext {
  sessionId: string;
  enquiryId?: string;
  customerMessage?: string;
  structuredFields: Record<string, string | boolean | number | null>;
  additionalContext: string[];
  metadata: Record<string, string | number | boolean>;
}

export interface AgentDecision {
  decisionId: string;
  taskId: string;
  status: 'approved' | 'rejected' | 'needs_more_info' | 'escalate';
  confidence: 'low' | 'medium' | 'high';
  rationale: string;
  nextActions: string[];
}

export interface AgentToolCall {
  toolCallId: string;
  toolName: string;
  purpose: string;
  input: Record<string, unknown>;
  output?: Record<string, unknown>;
  success?: boolean;
  errorMessage?: string;
}

export interface OrchestrationProvider {
  providerId: string;
  providerName: string;
  version?: string;
  executeTask: (params: {
    task: AgentTask;
    role: AgentRole;
    context: AgentContext;
  }) => Promise<AgentDecision>;
  invokeTool?: (toolCall: AgentToolCall) => Promise<AgentToolCall>;
}
