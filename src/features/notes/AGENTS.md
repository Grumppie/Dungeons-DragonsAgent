## Notes Feature

Owns:
- private player note UI
- lightweight session-scoped note editing state

Does not own:
- runtime shell composition
- session membership checks
- DM/world message logic

Canonical files:
- `useSessionNotes.js` for note query/mutation wiring
- `NotesPanel.jsx` for presentation and local note editing
