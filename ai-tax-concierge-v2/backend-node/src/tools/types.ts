/** Shared contracts for deterministic SIMBA tools. */

export type ToolStatus = "ok" | "needs_clarification" | "unavailable" | "error";

export type ToolResult<T = Record<string, unknown>> = {
  tool_id: string;
  status: ToolStatus;
  tax_year?: string | null;
  data: T;
  summary: string;
  sources: Array<{
    id: string;
    title: string;
    url: string;
    publisher?: string;
  }>;
  assumptions: string[];
  clarification?: string | null;
  /** True when figures are illustrative/conditional, not a confirmed liability. */
  conditional: boolean;
};

export type ResponseTrace = {
  openai_called: boolean;
  path:
    | "openai_tool_loop"
    | "openai_with_tools"
    | "openai_only"
    | "tool_compose"
    | "policy_clarify"
    | "security_block"
    | "journey"
    | "consultation"
    | "service_model";
  tools_used: string[];
  policy_mode?: string | null;
  reason: string;
  model?: string | null;
  tool_rounds?: number | null;
};
