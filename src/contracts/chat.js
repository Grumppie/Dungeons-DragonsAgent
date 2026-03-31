export const DM_THREAD_PREVIEW_LIMIT = 3;
export const CHAT_BUBBLE_COLLAPSE_LENGTH = 220;

export function formatChatTime(timestamp) {
  if (!timestamp) {
    return "";
  }
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
}
