import { useState } from "react";

import {
  DEFAULT_RUNTIME_BOARD_VIEW,
  DEFAULT_RUNTIME_CHANNEL_VIEW,
} from "@/contracts/runtime";

export function useRuntimeShellState() {
  const [boardView, setBoardView] = useState(DEFAULT_RUNTIME_BOARD_VIEW);
  const [channelView, setChannelView] = useState(DEFAULT_RUNTIME_CHANNEL_VIEW);
  const [sheetMode, setSheetMode] = useState("");
  const [audioPaused, setAudioPaused] = useState(false);
  const [playRequest, setPlayRequest] = useState(null);
  const [controlRequest, setControlRequest] = useState(null);
  const [combatPreview, setCombatPreview] = useState(null);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [interactionChoices, setInteractionChoices] = useState([]);

  function requestPlayback(request) {
    if (!request) {
      return;
    }

    const normalizedRequest =
      request.type === "queue" || request.type === "message"
        ? request
        : {
            type: "message",
            message: request,
          };

    if (
      normalizedRequest.type === "message" &&
      !normalizedRequest.message?.content?.trim()
    ) {
      return;
    }
    if (
      normalizedRequest.type === "queue" &&
      !normalizedRequest.entries?.some((entry) => entry?.audioUrl)
    ) {
      return;
    }

    setPlayRequest({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...normalizedRequest,
    });
    if (audioPaused) {
      setAudioPaused(false);
      setControlRequest({
        id: `resume-${Date.now()}`,
        type: "resume",
      });
    }
  }

  function pauseAudio() {
    setAudioPaused(true);
    setControlRequest({
      id: `pause-${Date.now()}`,
      type: "pause",
    });
  }

  function resumeAudio() {
    setAudioPaused(false);
    setControlRequest({
      id: `resume-${Date.now()}`,
      type: "resume",
    });
  }

  return {
    boardView,
    channelView,
    sheetMode,
    audioPaused,
    playRequest,
    controlRequest,
    combatPreview,
    railCollapsed,
    interactionChoices,
    setBoardView,
    setChannelView,
    setSheetMode,
    setCombatPreview,
    setRailCollapsed,
    setInteractionChoices,
    requestPlayback,
    pauseAudio,
    resumeAudio,
  };
}
