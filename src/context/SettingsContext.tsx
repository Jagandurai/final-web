"use client";

import { createContext, useContext, type ReactNode } from "react";
import { defaults, type SiteSettings } from "@/src/content/defaults";

/** The parts of the settings that customer pages use. */
export type PublicSettings = Pick<SiteSettings, "business" | "gallery" | "messages" | "content" | "policies"> & {
  /** True only when the blog is enabled and set to appear in the menus. */
  blogNav?: boolean;
};

const SettingsContext = createContext<PublicSettings>(defaults);

export function SettingsProvider({ value, children }: { value?: PublicSettings; children: ReactNode }) {
  return <SettingsContext.Provider value={value ?? defaults}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
