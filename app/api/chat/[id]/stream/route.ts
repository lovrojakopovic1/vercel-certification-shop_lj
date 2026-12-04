/**
 * Reconnect to a shopping chat run (page refresh, dropped connection).
 *
 * Only `chatFlow` runs are served here: an unknown run id, or the id of any
 * other workflow (for example a return), is a 404, so this route can't be used
 * to read other runs. The run's stream is replayed from the start and the first
 * `startIndex` UI chunks are skipped, so the client continues where it stopped
 * without duplicated output.
 */
import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";

const RUN_ID = /^[A-Za-z0-9_-]{1,128}$/;
const noStore = { "cache-control": "no-store" };

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!RUN_ID.test(id)) {
    return Response.json(
      { error: "invalid_request", message: "That run id isn't valid." },
      { status: 400, headers: noStore },
    );
  }

  const raw = new URL(request.url).searchParams.get("startIndex") ?? "0";
  const startIndex = Number(raw);
  if (!Number.isSafeInteger(startIndex) || startIndex < 0) {
    return Response.json(
      {
        error: "invalid_request",
        message: "startIndex must be a non-negative integer.",
      },
      { status: 400, headers: noStore },
    );
  }

  const run = getRun(id);
  const known = await run.exists.catch(() => false);
  const name = known ? await run.workflowName.catch(() => "") : "";
  if (!known || !name.includes("chatFlow")) {
    return Response.json(
      { error: "not_found", message: "No such chat run." },
      { status: 404, headers: noStore },
    );
  }

  const stream = run
    .getReadable({ startIndex: 0 })
    .pipeThrough(
      createModelCallToUIChunkTransform({ uiStartIndex: startIndex }),
    );

  return createUIMessageStreamResponse({
    stream,
    headers: { "x-workflow-run-id": id, ...noStore },
  });
}
