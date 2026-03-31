import React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { useSessionNotes } from "./useSessionNotes";

export function NotesPanel({ sessionId, busy, setError, setBusy }) {
  const {
    notes,
    draft,
    setDraft,
    selectNote,
    saveDraft,
    deleteDraft,
  } = useSessionNotes({ sessionId, setError, setBusy });

  return (
    <section className="runtime-notes-panel">
      <div className="runtime-channel-head">
        <div>
          <p className="eyebrow">Personal Notes</p>
          <h3>Private session notebook</h3>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => selectNote(null)}
        >
          New note
        </Button>
      </div>

      <div className="runtime-notes-layout">
        <aside className="runtime-notes-list">
          {notes.length ? notes.map((note) => (
            <button
              key={note._id}
              type="button"
              className={`runtime-note-card ${draft.noteId === note._id ? "active" : ""}`}
              onClick={() => selectNote(note)}
            >
              <strong>{note.title || "Untitled note"}</strong>
              <span>{new Date(note.updatedAt).toLocaleString()}</span>
              <p>{note.body || "Empty note."}</p>
            </button>
          )) : (
            <article className="runtime-empty-card">
              <p>No notes yet. Keep private reminders, clues, and plans here.</p>
            </article>
          )}
        </aside>

        <div className="runtime-note-editor">
          <label className="memory-field">
            <span>Title</span>
            <Input
              value={draft.title}
              onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              placeholder="Untitled note"
            />
          </label>

          <label className="memory-field">
            <span>Body</span>
            <Textarea
              rows={16}
              value={draft.body}
              onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))}
              placeholder="Track clues, suspicions, spell ideas, or private plans."
            />
          </label>

          <div className="runtime-note-actions">
            <Button type="button" onClick={() => void saveDraft()} disabled={busy === "notes:save"}>
              {busy === "notes:save" ? "Saving..." : draft.noteId ? "Save changes" : "Create note"}
            </Button>
            {draft.noteId ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => void deleteDraft()}
                disabled={busy === "notes:delete"}
              >
                {busy === "notes:delete" ? "Deleting..." : "Delete note"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
