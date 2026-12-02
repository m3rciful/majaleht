"use client";

import { useLayoutEffect } from "react";
import {
  applyTheme,
  getStoredTheme,
  subscribeDeviceTheme,
  subscribeTheme,
} from "./theme-store";

/**
 * Keeps data-theme on <html> right after the first paint (the inline script
 * in the root layout sets it before): follows the device while the choice is
 * "system", picks up a choice made in another tab, and puts the attribute
 * back after React's development remount clears it.
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    const update = () => applyTheme(getStoredTheme());
    update();
    const offDevice = subscribeDeviceTheme(update);
    const offChoice = subscribeTheme(update);
    return () => {
      offDevice();
      offChoice();
    };
  }, []);
  return null;
}
