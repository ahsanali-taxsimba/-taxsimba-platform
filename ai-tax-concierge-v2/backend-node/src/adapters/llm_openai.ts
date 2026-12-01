/** Secure server-side OpenAI adapter with retries, tools loop and cost controls. */

import OpenAI from "openai";
import type { ChatCompletionTool } from "openai/resources/chat/completions";
import { packConversationHistory } from "../ai/conversation_context.js";
import { ConciergeError, LLMUnavailableError } from "../core/errors.js";
import type {
  CompleteWithToolsResult,
  LLMAdapter,
  ToolCallExecution,
} from "./base.js";
import type { ChatMessage } from "../models/schemas.js";
import type { ToolResult } from "../tools/types.js";
import { toolResultForModel } from "../tools/execute_validated.js";

export type OpenAIAdapterOptions = {
  apiKey: string;
  model: string;
  timeoutSeconds?: number;
  maxRetries?: number;
  maxTokens?: number;
  dailyTokenBudget?: number;
};

export class OpenAIAdapter implements LLMAdapter {
  mode = "openai";
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly maxRetries: number;
  private readonly maxTokens: number;
  private readonly dailyTokenBudget: number;
  private tokensUsedToday = 0;
  private promptTokensUsedToday = 0;
  private completionTokensUsedToday = 0;
  private budgetDay: string;
  private readonly apiKeyFingerprint: string;

  constructor(options: OpenAIAdapterOptions) {
    const { apiKey, model } = options;
    if (!apiKey) {
      throw new Error("OpenAIAdapter requires a non-empty api_key");
    }
    const timeoutSeconds = options.timeoutSeconds ?? 30;
    this.client = new OpenAI({
      apiKey,
      timeout: Math.round(timeoutSeconds * 1000),
    });
    this.model = model;
    this.maxRetries = options.maxRetries ?? 2;
    this.maxTokens = options.maxTokens ?? 700;
    this.dailyTokenBudget = options.dailyTokenBudget ?? 250_000;
    this.budgetDay = new Date().toISOString().slice(0, 10);
    this.apiKeyFingerprint =
      apiKey.length > 4 ? `sk-...${apiKey.slice(-4)}` : "sk-...";
  }

  private rollBudgetDay(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== this.budgetDay) {
      this.budgetDay = today;
      this.tokensUsedToday = 0;
      this.promptTokensUsedToday = 0;
      this.completionTokensUsedToday = 0;
    }
  }

  private assertBudget(): void {
    this.rollBudgetDay();
    if (
      this.dailyTokenBudget > 0 &&
      this.tokensUsedToday >= this.dailyTokenBudget
    ) {
      throw new ConciergeError(
        "AI usage limit reached for today. Please try again later or speak to TaxSimba.",
        { code: "usage_limit", statusCode: 429 },
      );
    }
  }

  private trackUsage(
    usage?: {
      total_tokens?: number;
      prompt_tokens?: number;
      completion_tokens?: number;
    } | null,
  ): void {
    if (usage?.prompt_tokens) this.promptTokensUsedToday += usage.prompt_tokens;
    if (usage?.completion_tokens) {
      this.completionTokensUsedToday += usage.completion_tokens;
    }
    if (usage?.total_tokens) {
      this.tokensUsedToday += usage.total_tokens;
    } else {
      this.tokensUsedToday =
        this.promptTokensUsedToday + this.completionTokensUsedToday;
    }
  }

  usageSnapshot(): Record<string, unknown> {
    this.rollBudgetDay();
    return {
      model: this.model,
      tokens_used_today: this.tokensUsedToday,
      prompt_tokens_used_today: this.promptTokensUsedToday,
      completion_tokens_used_today: this.completionTokensUsedToday,
      daily_token_budget: this.dailyTokenBudget,
      llm_mode: "openai",
      api_key_fingerprint: this.apiKeyFingerprint,
    };
  }

  private baseMessages(args: {
    system_prompt: string;
    messages: ChatMessage[];
    user_message: string;
  }): OpenAI.Chat.ChatCompletionMessageParam[] {
    const packed = packConversationHistory(args.messages);
    const payload: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: args.system_prompt },
    ];
    for (const msg of packed) {
      payload.push({ role: msg.role, content: msg.content });
    }
    payload.push({ role: "user", content: args.user_message });
    return payload;
  }

  async complete(args: {
    system_prompt: string;
    messages: ChatMessage[];
    user_message: string;
  }): Promise<string> {
    this.assertBudget();
    const payload = this.baseMessages(args);

    let lastExc: unknown = null;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await this.client.chat.completions.create({
          model: this.model,
          messages: payload,
          temperature: 0.2,
          max_tokens: this.maxTokens,
        });
        this.trackUsage(response.usage);
        const choice = response.choices[0]?.message?.content;
        if (!choice) {
          throw new LLMUnavailableError("Empty response from AI service");
        }
        return choice.trim();
      } catch (exc) {
        if (exc instanceof ConciergeError) throw exc;
        lastExc = exc;
        if (attempt < this.maxRetries) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }
      }
    }
    throw new LLMUnavailableError(
      lastExc instanceof Error ? lastExc.message : undefined,
    );
  }

  /**
   * Validated multi-round function-calling loop.
   * Tool results are executed server-side and fed back into composition.
   */
  async completeWithTools(args: {
    system_prompt: string;
    messages: ChatMessage[];
    user_message: string;
    tools: ChatCompletionTool[];
    executeTool: (
      name: string,
      args: Record<string, unknown>,
    ) => Promise<ToolResult>;
    maxRounds?: number;
  }): Promise<CompleteWithToolsResult> {
    this.assertBudget();
    const maxRounds = Math.min(Math.max(args.maxRounds ?? 4, 1), 6);
    const messages = this.baseMessages(args);
    const toolCalls: ToolCallExecution[] = [];
    const toolResults: ToolResult[] = [];
    let finishReason = "stop";
    let content = "";

    for (let round = 0; round < maxRounds; round++) {
      let response: OpenAI.Chat.ChatCompletion | null = null;
      let lastExc: unknown = null;
      for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
        try {
          response = await this.client.chat.completions.create({
            model: this.model,
            messages,
            tools: args.tools,
            tool_choice: "auto",
            temperature: 0.2,
            max_tokens: this.maxTokens,
          });
          this.trackUsage(response.usage);
          break;
        } catch (exc) {
          if (exc instanceof ConciergeError) throw exc;
          lastExc = exc;
          if (attempt < this.maxRetries) {
            await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
            continue;
          }
        }
      }
      if (!response) {
        throw new LLMUnavailableError(
          lastExc instanceof Error ? lastExc.message : undefined,
        );
      }

      const choice = response.choices[0];
      const message = choice?.message;
      finishReason = choice?.finish_reason || "stop";
      if (!message) {
        throw new LLMUnavailableError("Empty response from AI service");
      }

      const calls = message.tool_calls || [];
      if (!calls.length) {
        content = (message.content || "").trim();
        if (!content && toolResults.length) {
          content = toolResults.map((t) => t.summary).join("\n");
        }
        if (!content) {
          throw new LLMUnavailableError("Empty response from AI service");
        }
        return {
          content,
          tool_results: toolResults,
          tool_calls: toolCalls,
          rounds: round + 1,
          finish_reason: finishReason,
          model: this.model,
        };
      }

      // Append assistant tool-call message then tool outputs.
      messages.push({
        role: "assistant",
        content: message.content || null,
        tool_calls: calls,
      });

      for (const call of calls) {
        if (call.type !== "function") continue;
        const name = call.function?.name || "";
        let parsedArgs: Record<string, unknown> = {};
        try {
          const raw = call.function?.arguments || "{}";
          if (raw.length > 4000) {
            parsedArgs = {};
          } else {
            parsedArgs = JSON.parse(raw) as Record<string, unknown>;
          }
        } catch {
          parsedArgs = {};
        }
        const result = await args.executeTool(name, parsedArgs);
        toolResults.push(result);
        toolCalls.push({
          id: call.id,
          name,
          arguments: parsedArgs,
          result,
        });
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: toolResultForModel(result),
        });
      }
    }

    // Exhausted rounds — compose from last tool summaries rather than inventing.
    content =
      toolResults.map((t) => t.summary).filter(Boolean).join("\n") ||
      "I reached a safe stop while gathering tool results. Please rephrase your question or try again.";
    return {
      content,
      tool_results: toolResults,
      tool_calls: toolCalls,
      rounds: maxRounds,
      finish_reason: "max_rounds",
      model: this.model,
    };
  }
}
