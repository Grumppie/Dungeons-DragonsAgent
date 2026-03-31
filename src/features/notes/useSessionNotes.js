import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";

import { api } from "../../../convex/_generated/api";

function buildDefaultDraft() {
  return {
    noteId: "",
    title: "",
    body: "",
  };
}

export function useSessionNotes({ sessionId, setError, setBusy }) {
  const notes = useQuery(api.notes.listForSession, sessionId ? { sessionId } : "skip") || [];
  const upsertNote = useMutation(api.notes.upsert);
  const removeNote = useMutation(api.notes.remove);
  const [draft, setDraft] = useState(buildDefaultDraft);

  useEffect(() => {
    if (!notes.length) {
      setDraft(buildDefaultDraft());
      return;
    }
    const selectedStillExists = notes.some((note) => note._id === draft.noteId);
    if (!draft.noteId || !selectedStillExists) {
      const latest = [...notes].sort((left, right) => right.updatedAt - left.updatedAt)[0];
      setDraft({
        noteId: latest._id,
        title: latest.title || "",
        body: latest.body || "",
      });
    }
  }, [draft.noteId, notes]);

  const orderedNotes = useMemo(
    () => [...notes].sort((left, right) => right.updatedAt - left.updatedAt),
    [notes],
  );

  function selectNote(note) {
    if (!note) {
      setDraft(buildDefaultDraft());
      return;
    }
    setDraft({
      noteId: note._id,
      title: note.title || "",
      body: note.body || "",
    });
  }

  async function saveDraft() {
    if (!sessionId) {
      return;
    }
    setBusy?.("notes:save");
    setError?.("");
    try {
      const saved = await upsertNote({
        sessionId,
        noteId: draft.noteId || undefined,
        title: draft.title,
        body: draft.body,
      });
      if (saved?._id) {
        selectNote(saved);
      }
    } catch (error) {
      setError?.(String(error));
    } finally {
      setBusy?.((current) => (current === "notes:save" ? "" : current));
    }
  }

  async function deleteDraft() {
    if (!draft.noteId) {
      return;
    }
    setBusy?.("notes:delete");
    setError?.("");
    try {
      await removeNote({
        noteId: draft.noteId,
      });
      setDraft(buildDefaultDraft());
    } catch (error) {
      setError?.(String(error));
    } finally {
      setBusy?.((current) => (current === "notes:delete" ? "" : current));
    }
  }

  return {
    notes: orderedNotes,
    draft,
    setDraft,
    selectNote,
    saveDraft,
    deleteDraft,
  };
}
