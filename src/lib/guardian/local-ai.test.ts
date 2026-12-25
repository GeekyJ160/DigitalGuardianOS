import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assessFacts,
  buildChronology,
  clipPrompt,
  MAX_REMOTE_CHRONOLOGY_EVENTS,
  planChronology,
  replyToGuardian,
  type ChronologyRecord,
} from "./local-ai.ts";

describe("buildChronology", () => {
  it("writes observed-event lines without inference", () => {
    const text = buildChronology([
      { at: "10:42 PM", label: "Session started" },
      { at: "11:38 PM", label: "Scheduled check-in missed" },
    ]);
    assert.equal(
      text,
      "10:42 PM — Session started\n11:38 PM — Scheduled check-in missed",
    );
    assert.doesNotMatch(text, /abduct|danger|assault|guilty/i);
  });

  it("handles an empty record", () => {
    assert.equal(buildChronology([]), "No observed events were recorded.");
  });
});

describe("planChronology", () => {
  const record = (i: number, kind = "checkin", label = `Event ${i}`): ChronologyRecord => ({
    at: `T${i}`,
    kind,
    label,
  });

  it("keeps late SOS and sealing events in the local chronology past the remote cap", () => {
    const events = Array.from({ length: 55 }, (_, i) => record(i));
    events[50] = record(50, "sos", "SOS recorded");
    events[54] = record(54, "session_sealed", "Session sealed");
    const plan = planChronology(events);
    assert.equal(plan.totalEvents, 55);
    assert.equal(plan.remoteSkipped, true);
    assert.deepEqual(plan.remoteEvents, []);
    const lines = plan.localText.split("\n");
    assert.equal(lines.length, 55);
    assert.equal(lines[0], "T0 — Event 0");
    assert.equal(lines[50], "T50 — SOS recorded");
    assert.equal(lines[54], "T54 — Session sealed");
  });

  it("sends every event to the remote model at exactly the cap", () => {
    const events = Array.from({ length: MAX_REMOTE_CHRONOLOGY_EVENTS }, (_, i) =>
      record(i),
    );
    const plan = planChronology(events);
    assert.equal(plan.remoteSkipped, false);
    assert.equal(plan.remoteEvents.length, MAX_REMOTE_CHRONOLOGY_EVENTS);
    assert.equal(plan.localText.split("\n").length, MAX_REMOTE_CHRONOLOGY_EVENTS);
  });

  it("skips the remote model one event past the cap instead of truncating", () => {
    const events = Array.from(
      { length: MAX_REMOTE_CHRONOLOGY_EVENTS + 1 },
      (_, i) => record(i),
    );
    const plan = planChronology(events);
    assert.equal(plan.remoteSkipped, true);
    assert.equal(plan.localText.split("\n").length, MAX_REMOTE_CHRONOLOGY_EVENTS + 1);
  });

  it("clips remote labels but keeps local labels whole", () => {
    const long = "x".repeat(200);
    const plan = planChronology([record(0, "note", long)]);
    assert.equal(plan.remoteEvents[0]?.label.length, 120);
    assert.match(plan.localText, new RegExp(long));
  });
});

describe("assessFacts", () => {
  it("lists measurable differences and asks if the user is okay", () => {
    const text = assessFacts({
      title: "Guardian Date — West 7th",
      expectedEnd: "Sat 11:30 PM",
      facts: [
        "Status: alert",
        "Route deviation: yes",
        "Missed check-ins: 2",
        "Online: no",
        "Battery: 12%",
      ],
    });
    assert.match(text, /Path no longer matches/);
    assert.match(text, /2 scheduled check-in/);
    assert.match(text, /offline/i);
    assert.match(text, /low band \(12%\)/);
    assert.match(text, /Are you okay\?/);
    assert.doesNotMatch(text, /you are unsafe|abduct|in danger/i);
  });
});

describe("replyToGuardian", () => {
  it("does not diagnose a date as unsafe", () => {
    const text = replyToGuardian("I have a Facebook date tonight");
    assert.match(text, /Date session/i);
    assert.doesNotMatch(text, /he is dangerous|you are in danger/i);
  });

  it("refuses to dispatch emergency services", () => {
    const text = replyToGuardian("I feel unsafe");
    assert.match(text, /does not dispatch 911/);
    assert.match(text, /local emergency services/);
  });

  it("prioritizes distress language over date setup", () => {
    const text = replyToGuardian("I'm on a date and I feel unsafe");
    assert.match(text, /local emergency services/);
    assert.match(text, /does not dispatch 911/);
    assert.doesNotMatch(text, /Start a Date Session/i);
  });
});

describe("clipPrompt", () => {
  it("trims and bounds visitor text", () => {
    assert.equal(clipPrompt("  hi  "), "hi");
    assert.equal(clipPrompt("a".repeat(500)).length, 480);
  });
});
