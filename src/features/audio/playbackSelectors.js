import { buildExchangePlaybackMessage } from "../chat/chatSelectors";

function sortAudioEntries(entries = []) {
  return [...entries]
    .filter((entry) => entry?.audioUrl)
    .sort((left, right) => (left.createdAt || 0) - (right.createdAt || 0));
}

function buildQueuePlayback(entries) {
  const orderedEntries = sortAudioEntries(entries);
  if (!orderedEntries.length) {
    return null;
  }
  return {
    type: "queue",
    entries: orderedEntries,
  };
}

export function buildReplyPlaybackRequest({ message, transcriptAudioHistory }) {
  if (!message) {
    return null;
  }

  const audioQueue = buildQueuePlayback(
    (transcriptAudioHistory || []).filter(
      (entry) => String(entry.sceneMessageId || "") === String(message._id || ""),
    ),
  );
  if (audioQueue) {
    return audioQueue;
  }

  if (!message.content?.trim()) {
    return null;
  }
  return {
    type: "message",
    message: {
      _id: message._id,
      createdAt: message.createdAt,
      speakerLabel: message.speakerLabel || "DM",
      content: message.content,
    },
  };
}

export function buildExchangePlaybackRequest({
  exchange,
  transcriptAudioHistory,
  currentParticipantName = "You",
}) {
  if (!exchange) {
    return null;
  }

  const replyIds = new Set((exchange.dmReplies || []).map((reply) => String(reply._id)));
  const audioQueue = buildQueuePlayback(
    (transcriptAudioHistory || []).filter((entry) => {
      if (exchange.exchangeId && String(entry.exchangeId || "") === String(exchange.exchangeId)) {
        return true;
      }
      return replyIds.has(String(entry.sceneMessageId || ""));
    }),
  );
  if (audioQueue) {
    return audioQueue;
  }

  const playbackMessage = buildExchangePlaybackMessage(exchange, currentParticipantName);
  if (!playbackMessage) {
    return null;
  }
  return {
    type: "message",
    message: playbackMessage,
  };
}
