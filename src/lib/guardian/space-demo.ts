import { eventCanonical, fingerprint } from "./hash.ts";

export type SpaceEventKind = "session_started" | "sos" | "session_sealed";

export type SpaceEvent = {
  id: string;
  at: number;
  kind: SpaceEventKind;
  label: string;
  detail: string;
};

export type SpaceSession = {
  id: string;
  title: string;
  startedAt: number;
  events: SpaceEvent[];
};

export type SpaceCapsule = {
  id: string;
  title: string;
  sealedAt: number;
  events: SpaceEvent[];
  integrityHash: string;
  locationRecorded: false;
  dispatched: false;
};

const SOS_DETAIL =
  "SOS recorded in this demo. Emergency services were not contacted. Call 911 or local emergency services if you need help now.";

function event(
  sessionId: string,
  at: number,
  kind: SpaceEventKind,
  label: string,
  detail: string,
): SpaceEvent {
  return {
    id: `${sessionId}-${kind}-${at}`,
    at,
    kind,
    label,
    detail,
  };
}

export function startSpaceDemo(title: string, now = Date.now()): SpaceSession {
  const clean = title.trim() || "Public Space demo";
  const id = `space-${now}`;
  return {
    id,
    title: clean,
    startedAt: now,
    events: [
      event(
        id,
        now,
        "session_started",
        "Session started",
        `${clean}. Device-local demo. Location is not recorded.`,
      ),
    ],
  };
}

export function recordSpaceSos(session: SpaceSession, now = Date.now()): SpaceSession {
  if (session.events.some((item) => item.kind === "sos")) return session;
  return {
    ...session,
    events: [
      ...session.events,
      event(session.id, now, "sos", "SOS recorded in this demo", SOS_DETAIL),
    ],
  };
}

/** Browser-storage key for the sealed public-demo capsule. */
export const SPACE_CAPSULE_STORAGE_KEY = "digitalguardian.space-demo.capsule.v1";

/** Refuse to persist or restore anything larger; the demo capsule is tiny. */
export const MAX_SPACE_CAPSULE_STORAGE_CHARS = 256_000;

const MAX_SPACE_CAPSULE_EVENTS = 100;
const SPACE_EVENT_KINDS: ReadonlySet<string> = new Set([
  "session_started",
  "sos",
  "session_sealed",
]);

/** Minimal storage surface so persistence is testable without a browser. */
export type SpaceCapsuleStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

function isBoundedString(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}

function parseSpaceEvent(value: unknown): SpaceEvent | null {
  if (typeof value !== "object" || value === null) return null;
  const event = value as Record<string, unknown>;
  if (!isBoundedString(event.id, 200)) return null;
  if (typeof event.at !== "number" || !Number.isFinite(event.at)) return null;
  if (typeof event.kind !== "string" || !SPACE_EVENT_KINDS.has(event.kind)) {
    return null;
  }
  if (!isBoundedString(event.label, 500)) return null;
  if (typeof event.detail !== "string" || event.detail.length > 2_000) return null;
  return {
    id: event.id,
    at: event.at,
    kind: event.kind as SpaceEventKind,
    label: event.label,
    detail: event.detail,
  };
}

/**
 * Parse a stored capsule, returning null for anything corrupt, oversized, or
 * not shaped like a demo capsule. Restored data is never trusted to upgrade
 * the demo's claims: locationRecorded/dispatched must still be false.
 */
export function parseSpaceCapsule(raw: string | null): SpaceCapsule | null {
  if (!raw || raw.length > MAX_SPACE_CAPSULE_STORAGE_CHARS) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const capsule = value as Record<string, unknown>;
  if (!isBoundedString(capsule.id, 200)) return null;
  if (!isBoundedString(capsule.title, 200)) return null;
  if (typeof capsule.sealedAt !== "number" || !Number.isFinite(capsule.sealedAt)) {
    return null;
  }
  if (!isBoundedString(capsule.integrityHash, 128)) return null;
  if (capsule.locationRecorded !== false || capsule.dispatched !== false) {
    return null;
  }
  if (
    !Array.isArray(capsule.events) ||
    capsule.events.length === 0 ||
    capsule.events.length > MAX_SPACE_CAPSULE_EVENTS
  ) {
    return null;
  }
  const events: SpaceEvent[] = [];
  for (const item of capsule.events) {
    const event = parseSpaceEvent(item);
    if (!event) return null;
    events.push(event);
  }
  if (!events.some((event) => event.kind === "session_sealed")) return null;
  return {
    id: capsule.id,
    title: capsule.title,
    sealedAt: capsule.sealedAt,
    events,
    integrityHash: capsule.integrityHash,
    locationRecorded: false,
    dispatched: false,
  };
}

/** Persist the sealed capsule on this device. False if storage refuses. */
export function saveSpaceCapsule(
  storage: SpaceCapsuleStorage,
  capsule: SpaceCapsule,
): boolean {
  try {
    const raw = JSON.stringify(capsule);
    if (raw.length > MAX_SPACE_CAPSULE_STORAGE_CHARS) return false;
    storage.setItem(SPACE_CAPSULE_STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

/** Restore the sealed capsule, clearing anything corrupt or oversized. */
export function loadSpaceCapsule(
  storage: SpaceCapsuleStorage,
): SpaceCapsule | null {
  let raw: string | null;
  try {
    raw = storage.getItem(SPACE_CAPSULE_STORAGE_KEY);
  } catch {
    return null;
  }
  const capsule = parseSpaceCapsule(raw);
  if (raw !== null && capsule === null) {
    try {
      storage.removeItem(SPACE_CAPSULE_STORAGE_KEY);
    } catch {
      // Storage is unavailable; there is nothing else to clean up.
    }
  }
  return capsule;
}

export function clearSpaceCapsule(storage: SpaceCapsuleStorage): void {
  try {
    storage.removeItem(SPACE_CAPSULE_STORAGE_KEY);
  } catch {
    // Storage is unavailable; the in-memory state still resets.
  }
}

export function sealSpaceDemo(session: SpaceSession, now = Date.now()): SpaceCapsule {
  const sealed = event(
    session.id,
    now,
    "session_sealed",
    "Session sealed",
    "Capsule stays on this device. Nothing was dispatched.",
  );
  const events = [...session.events, sealed];
  const integrityHash = fingerprint(
    session.id + events.map((item) => fingerprint(eventCanonical(item))).join(""),
  );
  return {
    id: `capsule-${session.id}`,
    title: session.title,
    sealedAt: now,
    events,
    integrityHash,
    locationRecorded: false,
    dispatched: false,
  };
}
