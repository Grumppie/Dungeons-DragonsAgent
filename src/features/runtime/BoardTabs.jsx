import React from "react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BOARD_VIEW_OPTIONS } from "@/contracts/runtime";

export function BoardTabs({ value, onValueChange }) {
  return (
    <Tabs value={value} onValueChange={onValueChange}>
      <TabsList className="runtime-tabs-list">
        {BOARD_VIEW_OPTIONS.map((option) => (
          <TabsTrigger key={option.value} value={option.value} className="rounded-xl">
            {option.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
