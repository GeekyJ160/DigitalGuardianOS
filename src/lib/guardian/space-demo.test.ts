import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clearSpaceCapsule,
  loadSpaceCapsule,
  MAX_SPACE_CAPSULE_STORAGE_CHARS,
  parseSpaceCapsule,
  recordSpaceSos,
  saveSpaceCapsule,
  sealSpaceDemo,
  SPACE_CAPSULE_STORAGE_KEY,
  startSpaceDemo,
  type SpaceCapsuleStorage,
} from "./space-demo.ts";

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: SpaceCapsuleStorage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  return { map, storage };
}

function sealedCapsule() {
  return sealSpaceDemo(
    recordSpaceSos(startSpaceDemo("Downtown walk", 1_700_000_000_000), 1_700_000_060_000),
    1_700_000_180_000,
  );
}

describe("public space demo", () => {
  it("starts a session without a location claim", () => {
    const session = startSpaceDemo("Downtown walk", 1_700_000_000_000);
    assert.equal(session.events[0]?.kind, "session_started");
    assert.match(session.events[0]?.detail ?? "", /Location is not recorded/);
    assert.equal(JSON.stringify(session).includes("lat"), false);
  });

  it("records SOS once and does not claim dispatch", () => {
    const session = startSpaceDemo("Downtown walk", 1_700_000_000_000);
    const once = recordSpaceSos(session, 1_700_000_060_000);
    const twice = recordSpaceSos(once, 1_700_000_120_000);
    const sos = twice.events.filter((event) => event.kind === "sos");
    assert.equal(sos.length, 1);
    assert.match(sos[0]?.detail ?? "", /not contacted/i);
    assert.equal(/dispatched help|calling 911/i.test(sos[0]?.detail ?? ""), false);
  });

  it("seals a device-local capsule with a fingerprint and no dispatch", () => {
    const session = recordSpaceSos(
      startSpaceDemo("Downtown walk", 1_700_000_000_000),
      1_700_000_060_000,
    );
    const capsule = sealSpaceDemo(session, 1_700_000_180_000);
    assert.equal(capsule.locationRecorded, false);
    assert.equal(capsule.dispatched, false);
    assert.equal(capsule.integrityHash.length, 64);
    assert.equal(capsule.events.some((event) => event.kind === "session_sealed"), true);
    assert.equal(capsule.events.some((event) => event.kind === "sos"), true);
  });
});

describe("sealed capsule persistence", () => {
  it("round-trips a sealed capsule through browser storage", () => {
    const { storage } = fakeStorage();
    const capsule = sealedCapsule();
    assert.equal(saveSpaceCapsule(storage, capsule), true);
    assert.deepEqual(loadSpaceCapsule(storage), capsule);
  });

  it("returns null when nothing was saved", () => {
    const { storage } = fakeStorage();
    assert.equal(loadSpaceCapsule(storage), null);
  });

  it("clears corrupt stored data instead of restoring it", () => {
    const { map, storage } = fakeStorage({
      [SPACE_CAPSULE_STORAGE_KEY]: "{not json",
    });
    assert.equal(loadSpaceCapsule(storage), null);
    assert.equal(map.has(SPACE_CAPSULE_STORAGE_KEY), false);
  });

  it("rejects stored data that upgrades the demo's claims", () => {
    const capsule = { ...sealedCapsule(), dispatched: true };
    assert.equal(parseSpaceCapsule(JSON.stringify(capsule)), null);
    const located = { ...sealedCapsule(), locationRecorded: true };
    assert.equal(parseSpaceCapsule(JSON.stringify(located)), null);
  });

  it("rejects oversized stored data and refuses to save oversized capsules", () => {
    const { map, storage } = fakeStorage({
      [SPACE_CAPSULE_STORAGE_KEY]: "x".repeat(MAX_SPACE_CAPSULE_STORAGE_CHARS + 1),
    });
    assert.equal(loadSpaceCapsule(storage), null);
    assert.equal(map.has(SPACE_CAPSULE_STORAGE_KEY), false);

    const huge = {
      ...sealedCapsule(),
      title: "x".repeat(MAX_SPACE_CAPSULE_STORAGE_CHARS + 1),
    };
    assert.equal(saveSpaceCapsule(storage, huge), false);
    assert.equal(map.has(SPACE_CAPSULE_STORAGE_KEY), false);
  });

  it("reports failure when storage throws, e.g. quota exceeded", () => {
    const storage: SpaceCapsuleStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    assert.equal(saveSpaceCapsule(storage, sealedCapsule()), false);
    assert.equal(loadSpaceCapsule(storage), null);
    clearSpaceCapsule(storage);
  });

  it("clearing removes the saved capsule", () => {
    const { storage } = fakeStorage();
    assert.equal(saveSpaceCapsule(storage, sealedCapsule()), true);
    clearSpaceCapsule(storage);
    assert.equal(loadSpaceCapsule(storage), null);
  });
});
