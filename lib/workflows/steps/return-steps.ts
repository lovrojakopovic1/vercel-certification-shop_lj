/**
 * Steps used by the return workflow (lib/workflows/return-flow.ts).
 *
 * Each exported function is its own durable step: it runs once, its result is
 * saved, and a retry of a DIFFERENT step replays this saved result instead of
 * running it again. That is what keeps "notify the customer" and "pre-authorize
 * the refund" from repeating when "file the return" has to be retried.
 *
 * Retry rules: transient store API failures (network, 429, 5xx) are thrown as
 * normal errors so the step retries. Anything else (400, 404, 422) is
 * deterministic, so it becomes a FatalError and retrying stops.
 *
 * Nothing here puts raw error text, URLs or customer e-mail addresses into the
 * workflow log: errors become fixed messages and only the fields later steps
 * need are returned.
 *
 * No `server-only` import: steps are bundled outside Next.js.
 */
import { FatalError, getWritable } from "workflow";
import {
  createReturn,
  getOrder,
  getReturn,
  notifyReturnInProcess,
  preauthorizeRefund,
} from "@/lib/api";
import { isTransientError } from "@/lib/tool-errors";
import type { ReturnOrderItem } from "@/lib/shop/types";

function failStep(err: unknown, what: string): never {
  if (isTransientError(err)) {
    throw new Error(`${what} failed temporarily`);
  }
  throw new FatalError(`${what} was rejected`);
}

/** Step 1: load the order again inside the workflow (the source of truth). */
export async function loadOrderStep(orderId: string) {
  "use step";
  try {
    const order = await getOrder(orderId);
    return { id: order.id, total: order.total, currency: order.currency };
  } catch (err) {
    return failStep(err, "Looking up the order");
  }
}

/** Step 2: tell the customer the return is being processed. */
export async function notifyCustomerStep(orderId: string) {
  "use step";
  try {
    await notifyReturnInProcess(orderId);
  } catch (err) {
    failStep(err, "Notifying the customer");
  }
}

/** Step 3: pre-authorize the refund. Returns only what later steps need. */
export async function preauthorizeRefundStep(orderId: string) {
  "use step";
  try {
    const auth = await preauthorizeRefund(orderId);
    return { id: auth.id, amount: auth.amount, currency: auth.currency };
  } catch (err) {
    return failStep(err, "Pre-authorizing the refund");
  }
}

/**
 * The workflow library builds the webhook URL from VERCEL_URL, the
 * per-deployment host, which Vercel Authentication may protect, so the store's
 * callback would never arrive. In production, use the public production domain
 * instead. Previews and local runs keep the library's URL. If the callback
 * never arrives the workflow falls back to polling, so this only speeds it up.
 */
function publicCallbackUrl(callback: string): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.VERCEL_ENV !== "production" || !host) return callback;
  const url = new URL(callback);
  url.protocol = "https:";
  url.host = host;
  return url.toString();
}

/**
 * Step 4: file the return with the store. `callback` is the workflow webhook
 * the store calls when it has decided.
 *
 * Known limit: the store API has no idempotency key and no way to look up a
 * return by order (returns created through the API are not in the back-office
 * list, they can only be read by id). So if the store creates the return and
 * the response is lost, a retry of THIS step files a second one. What the
 * workflow does guarantee: this is the only step with that risk. Notification
 * and refund pre-authorization are separate steps whose saved results are
 * replayed on a retry, never run again.
 */
export async function fileReturnStep(input: {
  orderId: string;
  items: ReturnOrderItem[];
  reason: string;
  callback: string;
}) {
  "use step";
  try {
    const ret = await createReturn({
      ...input,
      callback: publicCallbackUrl(input.callback),
    });
    return { id: ret.id, status: ret.status };
  } catch (err) {
    return failStep(err, "Filing the return");
  }
}

/** Publishes "filed" so the progress route can show "waiting for a decision". */
export async function publishFiledStep(returnId: string) {
  "use step";
  const writer = getWritable<{ returnId: string }>({
    namespace: "progress",
  }).getWriter();
  try {
    await writer.write({ returnId });
  } finally {
    writer.releaseLock();
  }
}

/** Reads the return's current state (the webhook is only a nudge, never trusted). */
export async function checkReturnStep(returnId: string) {
  "use step";
  try {
    const ret = await getReturn(returnId);
    return {
      decision: ret.decision,
      refundAmount: ret.refundAmount,
      notes: ret.notes,
    };
  } catch (err) {
    return failStep(err, "Checking the return");
  }
}
