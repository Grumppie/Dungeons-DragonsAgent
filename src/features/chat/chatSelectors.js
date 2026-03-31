import { CHAT_BUBBLE_COLLAPSE_LENGTH } from "@/contracts/chat";

function isSharedMessage(message) {
  return message?.visibility === "party" || Boolean(message?.sharedAt);
}

function buildExchangeFacts(sceneFacts, messageIds) {
  if (!messageIds.size) {
    return [];
  }
  return (sceneFacts || []).filter((fact) => fact?.sourceMessageId && messageIds.has(String(fact.sourceMessageId)));
}

function groupSceneExchanges(messages = [], sceneFacts = []) {
  const exchanges = new Map();

  for (const message of messages) {
    if (!message?.exchangeId || !message?.content?.trim()) {
      continue;
    }
    const key = message.exchangeId;
    if (!exchanges.has(key)) {
      exchanges.set(key, {
        exchangeId: key,
        messages: [],
      });
    }
    exchanges.get(key).messages.push(message);
  }

  return [...exchanges.values()]
    .map((exchange) => {
      const orderedMessages = [...exchange.messages].sort((left, right) => left.createdAt - right.createdAt);
      const playerMessage = orderedMessages.find((message) => message.speakerType === "player") || null;
      const dmReplies = orderedMessages.filter((message) => message.speakerType === "dm");
      const messageIds = new Set(orderedMessages.map((message) => String(message._id)));

      return {
        exchangeId: exchange.exchangeId,
        createdAt: playerMessage?.createdAt || orderedMessages[0]?.createdAt || 0,
        playerMessage,
        dmReplies,
        messages: orderedMessages,
        sceneFacts: buildExchangeFacts(sceneFacts, messageIds),
        isShared: orderedMessages.some(isSharedMessage),
      };
    })
    .filter((exchange) => exchange.playerMessage || exchange.dmReplies.length)
    .sort((left, right) => right.createdAt - left.createdAt);
}

export function selectDmThreadExchanges(sceneRuntime, currentParticipantId) {
  if (!currentParticipantId) {
    return [];
  }
  return groupSceneExchanges(sceneRuntime?.messages, sceneRuntime?.sceneFacts).filter(
    (exchange) => exchange.playerMessage?.participantId === currentParticipantId,
  );
}

export function selectSharedPartyExchanges(sceneRuntime) {
  return groupSceneExchanges(sceneRuntime?.messages, sceneRuntime?.sceneFacts).filter((exchange) => exchange.isShared);
}

export function selectPartyBroadcastMessages(sceneRuntime) {
  return (sceneRuntime?.messages || [])
    .filter((message) => !message?.exchangeId && message?.content?.trim() && isSharedMessage(message))
    .sort((left, right) => right.createdAt - left.createdAt);
}

export function buildExchangePlaybackMessage(exchange, currentParticipantName = "You") {
  if (!exchange) {
    return null;
  }

  const transcript = [];
  if (exchange.playerMessage?.content?.trim()) {
    transcript.push(`${currentParticipantName}: ${exchange.playerMessage.content.trim()}`);
  }
  for (const reply of exchange.dmReplies || []) {
    if (reply?.content?.trim()) {
      transcript.push(`${reply.speakerLabel || "DM"}: ${reply.content.trim()}`);
    }
  }
  if (!transcript.length) {
    return null;
  }
  return {
    _id: `exchange-${exchange.exchangeId}`,
    createdAt: exchange.createdAt,
    speakerLabel: "Conversation",
    content: transcript.join("\n\n"),
  };
}

export function shouldCollapseChatBubble(content) {
  const normalized = String(content || "").trim();
  return normalized.length > CHAT_BUBBLE_COLLAPSE_LENGTH || normalized.includes("\n");
}
