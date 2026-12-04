/**
 * Browser-side persistence for the admin chat (sessionStorage).
 *
 * Same idea as lib/shop/client-storage.ts, under its own key so the two chats
 * never touch each other:
 * - `messages`    COMPLETED conversation state only. Partial assistant output is
 *                 never stored; it is rebuilt by replaying the active run.
 * - `activeRunId` workflow run id of the turn still in flight (from the
 *                 `x-workflow-run-id` header), so a refreshed page reconnects to
 *                 the SAME run instead of sending the message again.
 *
 * Messages can hold store figures the employee already sees. Nothing secret is
 * stored, and every access is wrapped in try/catch because storage can be
 * unavailable or full; the chat must keep working without it.
 *
 * Client-only module. Do not import from server code.
 */
import type { UIMessage } from "ai";

const STORAGE_KEY = "ship-it-shop:admin-chat:v1";
/** Ignore stored runs older than this: they are finished or long gone. */
const MAX_RUN_AGE_MS = 30 * 60 * 1000;
const MAX_STORED_MESSAGES = 40;
const RUN_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export interface StoredAdminChat {
  version: 1;
  chatId: string;
  messages: UIMessage[];
  activeRunId: string | null;
  activeRunStartedAt: number | null;
  updatedAt: number;
}

export function createChatId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return `admin_${crypto.randomUUID()}`;
    }
  } catch {
    // fall through
  }
  return `admin_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function isValidRunId(value: unknown): value is string {
  return typeof value === "string" && RUN_ID_PATTERN.test(value);
}

function isStoredMessage(value: unknown): value is UIMessage {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === "string" &&
    (m.role === "user" || m.role === "assistant" || m.role === "system") &&
    Array.isArray(m.parts)
  );
}

function readRaw(): StoredAdminChat | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Record<string, unknown> | null;
    if (!p || p.version !== 1 || typeof p.chatId !== "string" || !p.chatId) {
      return null;
    }
    const runId = isValidRunId(p.activeRunId) ? p.activeRunId : null;
    return {
      version: 1,
      chatId: p.chatId,
      messages: Array.isArray(p.messages) ? p.messages.filter(isStoredMessage) : [],
      activeRunId: runId,
      activeRunStartedAt:
        runId && typeof p.activeRunStartedAt === "number"
          ? p.activeRunStartedAt
          : null,
      updatedAt: typeof p.updatedAt === "number" ? p.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function writeRaw(value: StoredAdminChat): void {
  const attempt = (messages: UIMessage[]) => {
    window.sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...value, messages, updatedAt: Date.now() }),
    );
  };
  try {
    attempt(value.messages.slice(-MAX_STORED_MESSAGES));
  } catch {
    try {
      attempt(value.messages.slice(-8));
    } catch {
      // Storage unavailable: the chat works, it just won't survive a refresh.
    }
  }
}

/** Loads the stored chat, or creates and stores an empty one. */
export function loadOrCreateAdminChat(): StoredAdminChat {
  const existing = readRaw();
  if (existing) return existing;
  const fresh: StoredAdminChat = {
    version: 1,
    chatId: createChatId(),
    messages: [],
    activeRunId: null,
    activeRunStartedAt: null,
    updatedAt: Date.now(),
  };
  writeRaw(fresh);
  return fresh;
}

/** The run id that is safe to resume, or null when it is missing or stale. */
export function getResumableRunId(chat: StoredAdminChat): string | null {
  if (!chat.activeRunId || chat.activeRunStartedAt == null) return null;
  if (Date.now() - chat.activeRunStartedAt > MAX_RUN_AGE_MS) return null;
  return chat.activeRunId;
}

export function readActiveRunId(): string | null {
  const chat = readRaw();
  return chat ? getResumableRunId(chat) : null;
}

/** A turn started: persist the history (with the new message) and its run id. */
export function saveTurnStarted(
  chatId: string,
  messages: UIMessage[],
  runId: string | null,
): void {
  writeRaw({
    version: 1,
    chatId,
    messages,
    activeRunId: isValidRunId(runId) ? runId : null,
    activeRunStartedAt: isValidRunId(runId) ? Date.now() : null,
    updatedAt: Date.now(),
  });
}

/** Persists settled messages; `clearRun` also forgets the active run. */
export function saveMessages(
  chatId: string,
  messages: UIMessage[],
  options: { clearRun: boolean },
): void {
  const current = readRaw();
  const keepRun = !options.clearRun && current?.chatId === chatId;
  writeRaw({
    version: 1,
    chatId,
    messages,
    activeRunId: keepRun ? (current?.activeRunId ?? null) : null,
    activeRunStartedAt: keepRun ? (current?.activeRunStartedAt ?? null) : null,
    updatedAt: Date.now(),
  });
}

export function clearActiveRun(chatId: string): void {
  const current = readRaw();
  if (!current || current.chatId !== chatId) return;
  writeRaw({ ...current, activeRunId: null, activeRunStartedAt: null });
}

export function clearAdminChat(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
