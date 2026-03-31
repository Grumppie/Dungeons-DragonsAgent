import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";

import { api } from "../../../convex/_generated/api";

import {
  selectDmThreadExchanges,
  selectPartyBroadcastMessages,
  selectSharedPartyExchanges,
} from "./chatSelectors";

export function useRuntimeChat({ sessionId, currentParticipant, sceneRuntime, setError, setBusy }) {
  const channels = useQuery(api.chat.listChannels, sessionId ? { sessionId } : "skip");
  const partyMessages = useQuery(api.chat.listPartyMessages, sessionId ? { sessionId } : "skip") || [];
  const directThreads = useQuery(api.chat.listDirectThreads, sessionId ? { sessionId } : "skip") || [];
  const [selectedDirectThreadId, setSelectedDirectThreadId] = useState("");
  const directMessages = useQuery(
    api.chat.listDirectMessages,
    selectedDirectThreadId ? { threadId: selectedDirectThreadId } : "skip",
  ) || [];

  const shareSceneExchange = useMutation(api.sceneRuntime.shareSceneExchange);
  const updateDmThreadPreference = useMutation(api.sceneRuntime.updateDmThreadPreference);
  const sendPartyMessage = useMutation(api.chat.sendPartyMessage);
  const ensureDirectThread = useMutation(api.chat.ensureDirectThread);
  const sendDirectMessage = useMutation(api.chat.sendDirectMessage);

  useEffect(() => {
    if (!directThreads.length) {
      setSelectedDirectThreadId("");
      return;
    }
    const selectedStillExists = directThreads.some((thread) => thread._id === selectedDirectThreadId);
    if (!selectedDirectThreadId || !selectedStillExists) {
      setSelectedDirectThreadId(directThreads[0]._id);
    }
  }, [directThreads, selectedDirectThreadId]);

  const dmExchanges = useMemo(
    () => selectDmThreadExchanges(sceneRuntime, currentParticipant?._id),
    [currentParticipant?._id, sceneRuntime],
  );
  const sharedPartyExchanges = useMemo(
    () => selectSharedPartyExchanges(sceneRuntime),
    [sceneRuntime],
  );
  const partyBroadcastMessages = useMemo(
    () => selectPartyBroadcastMessages(sceneRuntime),
    [sceneRuntime],
  );

  async function handleShareExchange(exchangeId) {
    if (!sessionId || !exchangeId) {
      return;
    }
    setBusy?.("scene:share");
    setError?.("");
    try {
      await shareSceneExchange({
        sessionId,
        exchangeId,
      });
    } catch (error) {
      setError?.(String(error));
    } finally {
      setBusy?.((current) => (current === "scene:share" ? "" : current));
    }
  }

  async function handleToggleAutoShare(nextValue) {
    if (!sessionId) {
      return;
    }
    setBusy?.("scene:share-default");
    setError?.("");
    try {
      await updateDmThreadPreference({
        sessionId,
        autoShareDmThreadToParty: nextValue,
      });
    } catch (error) {
      setError?.(String(error));
    } finally {
      setBusy?.((current) => (current === "scene:share-default" ? "" : current));
    }
  }

  async function handleSendPartyMessage(content) {
    if (!sessionId) {
      return;
    }
    setBusy?.("party:send");
    setError?.("");
    try {
      await sendPartyMessage({ sessionId, content });
    } catch (error) {
      setError?.(String(error));
    } finally {
      setBusy?.((current) => (current === "party:send" ? "" : current));
    }
  }

  async function handleOpenDirectThread(targetParticipantId) {
    if (!sessionId || !targetParticipantId) {
      return null;
    }
    setBusy?.("direct:open");
    setError?.("");
    try {
      return await ensureDirectThread({
        sessionId,
        targetParticipantId,
      });
    } catch (error) {
      setError?.(String(error));
      return null;
    } finally {
      setBusy?.((current) => (current === "direct:open" ? "" : current));
    }
  }

  async function handleSendDirectMessage({ threadId, content }) {
    if (!threadId) {
      return;
    }
    setBusy?.("direct:send");
    setError?.("");
    try {
      await sendDirectMessage({ threadId, content });
    } catch (error) {
      setError?.(String(error));
    } finally {
      setBusy?.((current) => (current === "direct:send" ? "" : current));
    }
  }

  return {
    participants: channels?.participants || [],
    currentParticipantId: channels?.currentParticipantId || currentParticipant?._id || null,
    dmExchanges,
    sharedPartyExchanges,
    partyBroadcastMessages,
    partyMessages,
    directThreads,
    selectedDirectThreadId,
    setSelectedDirectThreadId,
    directMessages,
    handleShareExchange,
    handleToggleAutoShare,
    handleSendPartyMessage,
    handleOpenDirectThread,
    handleSendDirectMessage,
  };
}
