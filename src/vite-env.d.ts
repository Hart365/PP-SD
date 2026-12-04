/// <reference types="vite/client" />

import type { PpsdApi } from "./types/ipc";

declare global {
  interface Window {
    ppsd: PpsdApi;
  }
}

export {};
