import React from "react";
import { Route, Routes } from "react-router";
import { ConnectionSettings, ConsentScreen } from "@app-builder/core/react";
import { FoodProgressCard, JournalCard, NamesCard } from "./view/cards";
import { Workspace } from "./view/workspace";

/** The whole app: the same screen in the browser and inside an assistant's view. */
export function BloomScreen() {
  return <Workspace />;
}

/** Cards for the app's show_* tools. Anything else in an assistant draws the whole app. */
export const viewCards = { show_baby_names: NamesCard, show_bloom_journal: JournalCard, show_food_progress: FoodProgressCard };

export function AppScreens() {
  return <Routes>
    <Route path="/settings" element={<ConnectionSettings />} />
    <Route path="/oauth/consent" element={<ConsentScreen />} />
    <Route path="*" element={<BloomScreen />} />
  </Routes>;
}
