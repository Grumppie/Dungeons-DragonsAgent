import React from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function ChatComposer({
  label,
  placeholder,
  value,
  busy = false,
  submitLabel = "Send",
  onChange,
  onSubmit,
}) {
  return (
    <form
      className="runtime-chat-composer"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
    >
      <label className="memory-field">
        <span>{label}</span>
        <Textarea
          rows={3}
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          placeholder={placeholder}
        />
      </label>
      <Button type="submit" disabled={busy || !String(value || "").trim()}>
        {busy ? "Sending..." : submitLabel}
      </Button>
    </form>
  );
}
