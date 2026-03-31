## Chat Feature

Owns:
- private DM thread projections and channel UI
- party chat and shared-DM exchange surfaces
- direct player-to-player thread UI
- chat-focused selectors and lightweight client chat hooks

Does not own:
- authoritative world message persistence rules
- room/session lifecycle
- browser audio playback queue internals

Canonical files:
- `chatSelectors.js` for exchange projection helpers
- `useRuntimeChat.js` for runtime-scoped chat queries and mutations
- `DmThreadPanel.jsx`, `PartyChannelPanel.jsx`, `DirectChannelPanel.jsx` for channel surfaces

Forbidden patterns:
- rebuilding message visibility policy in the client
- adding Convex schema logic inside JSX components
- duplicating exchange grouping logic across multiple channel panels
