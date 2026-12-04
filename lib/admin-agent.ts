import { WorkflowAgent } from "@ai-sdk/workflow";
import { isStepCount } from "ai";
import { adminTools } from "@/lib/admin-tools";
import { buildAdminInstructions } from "@/lib/admin/prompts";
import type { AdminContext } from "@/lib/admin/types";

/**
 * Model for the admin agent: a free-tier model from Vercel AI Gateway (no
 * credit needed). It has to plan multi-tool analysis and write shell scripts,
 * so it is chosen separately from the shopping agent's model.
 */
export const ADMIN_MODEL = "nvidia/nemotron-3.5-lightning-free";

/** Admin analysis needs more rounds: fetch two datasets, compute, answer. */
const MAX_STEPS = 14;

/**
 * The store admin agent. Separate from the shopping agent in lib/agent.ts: its
 * own prompt and tools (back-office data, sandbox, memory). Shopping code never
 * imports this file.
 */
export function createAdminAgent(context: AdminContext) {
  return new WorkflowAgent({
    model: ADMIN_MODEL,
    instructions: buildAdminInstructions(context),
    tools: adminTools,
    stopWhen: isStepCount(MAX_STEPS),
    // Retries for transient model-call failures (default is 2).
    maxRetries: 3,
  });
}
