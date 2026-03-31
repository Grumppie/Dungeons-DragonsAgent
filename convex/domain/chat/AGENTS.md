## Chat Domain

Owns:
- party chat persistence and projection
- direct thread creation and message persistence
- participant-scoped chat access policy

Does not own:
- DM scene exchange generation
- session lifecycle
- UI rendering

Canonical files:
- `helpers.js` for participant/thread access and projections

Forbidden patterns:
- mixing direct-message access checks into root entrypoints
- storing DM scene exchanges in party/direct chat tables
