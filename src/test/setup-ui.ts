// Setup for the `ui` test project (jsdom): DOM matchers such as
// `toBeInTheDocument()` and unmounting rendered components after each test.
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
});
