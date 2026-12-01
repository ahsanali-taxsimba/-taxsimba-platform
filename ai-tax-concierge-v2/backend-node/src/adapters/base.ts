/** Adapter interfaces for external systems. */

import type { ChatCompletionTool } from "openai/resources/chat/completions";
import type { ChatMessage, SourceReference } from "../models/schemas.js";
import type { ToolResult } from "../tools/types.js";

export type ToolCallExecution = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  result: ToolResult;
};

export type CompleteWithToolsResult = {
  content: string;
  tool_results: ToolResult[];
  tool_calls: ToolCallExecution[];
  rounds: number;
  finish_reason: string;
  model?: string | null;
};

export interface LLMAdapter {
  mode: string;
  complete(args: {
    system_prompt: string;
    messages: ChatMessage[];
    user_message: string;
  }): Promise<string>;

  /**
   * Optional OpenAI-style tool-calling loop.
   * Implementations must execute tools via the provided callback (never client-side).
   */
  completeWithTools?(args: {
    system_prompt: string;
    messages: ChatMessage[];
    user_message: string;
    tools: ChatCompletionTool[];
    executeTool: (
      name: string,
      args: Record<string, unknown>,
    ) => Promise<ToolResult>;
    maxRounds?: number;
  }): Promise<CompleteWithToolsResult>;
}

export interface WebsiteNavAdapter {
  suggestPaths(intent: string): Array<Record<string, string>>;
}

export interface PaymentAdapter {
  createCheckout(packageCode: string): Record<string, unknown>;
}

export interface CalendlyAdapter {
  consultationLink(priceGbp?: number): Record<string, unknown>;
}

export interface ClientPortalAdapter {
  accountStatus(externalRef: string | null): Record<string, unknown>;
}

export class GroundingContext {
  sources: SourceReference[];
  taxYear: string;

  constructor(sources: SourceReference[], taxYear: string) {
    this.sources = sources;
    this.taxYear = taxYear;
  }
}
