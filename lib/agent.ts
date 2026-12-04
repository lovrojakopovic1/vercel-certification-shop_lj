import { WorkflowAgent } from "@ai-sdk/workflow";
import { isStepCount } from "ai";
import { SHOP_AGENT_INSTRUCTIONS } from "@/lib/prompts";
import { shopTools } from "@/lib/tools";

/**
 * Model for the shopping agent. A plain string is routed through Vercel AI
 * Gateway (credentials come from AI_GATEWAY_API_KEY or the OIDC token), so no
 * provider key is handled in application code.
 */
export const SHOP_MODEL = "nvidia/nemotron-3.5-lightning-free";

/** Hard cap on model/tool rounds per answer, so a loop can't run away. */
const MAX_STEPS = 8;

/** Built inside the chat workflow (lib/workflows/chat-flow.ts). */
export function createShopAgent() {
  return new WorkflowAgent({
    model: SHOP_MODEL,
    instructions: SHOP_AGENT_INSTRUCTIONS,
    tools: shopTools,
    stopWhen: isStepCount(MAX_STEPS),
    // Retries for transient model-call failures (default is 2).
    maxRetries: 3,
  });
}
