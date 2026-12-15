import { EventEmitter } from "node:events";

/** One shared bus per server process, kept across dev hot reloads. */
const g = globalThis as unknown as { __enquiryBus?: EventEmitter };
export const enquiryBus = (g.__enquiryBus ??= new EventEmitter().setMaxListeners(0));

export const announceEnquiry = (kind: string) => enquiryBus.emit("change", kind);
