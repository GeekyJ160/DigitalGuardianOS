# GuardianOS

GuardianOS exists to empower individuals with the technology, intelligence and resources necessary to protect their safety, privacy, dignity and civil liberties.

Through environmental awareness, defensive cybersecurity, intelligent threat assessment and secure evidence preservation, GuardianOS seeks to reduce the technological imbalance between individuals and entities capable of monitoring them.

GuardianOS is not designed to facilitate criminal activity, evade lawful accountability or interfere with legitimate law enforcement. Its purpose is to promote transparency, personal autonomy, responsible protection and accountability, regardless of the source of a potential privacy violation.

**Privacy is a right, not an indication of wrongdoing.**

---

A prototype personal safety black box: authorize a session, record observed facts, notify a Circle you named, and seal a capsule. It does not decide if anyone is in danger, monitor you live, encrypt a cloud vault, or dispatch emergency services.

## What it does

- **Sessions** — Date, ride, showing, stay, nightlife, work, or custom windows with shortened preview timers.
- **Check-ins** — Prompt, confirm, or miss. Missed checks follow only the protocol you authorized.
- **Guardian Circle** — Named people, per-event permissions, a notice log.
- **Capsules** — Device-local records with event fingerprints and a fact-package export. Not encrypted cloud storage.
- **GuardianAI** — Prepares, explains, and reconstructs chronologies from labels. Falls back to on-device reconstruction if a model key is missing.
- **Covert triggers** — Phrase, decoy calculator PIN, key gesture, watch test. Preview-only.
- **Public demo** — `/digitalguardian` records an SOS fact and seals a device-local capsule. No live location. Nothing is dispatched.

## Run

```bash
npm install
npm run dev
```

Preview binds `0.0.0.0:8080`. Capsules and Circle data persist in this browser via `localStorage`.

```bash
npm test
npm run typecheck
npm run build
```
