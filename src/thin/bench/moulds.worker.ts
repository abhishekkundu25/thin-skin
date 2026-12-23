import type { MouldId } from "../../core/types";
import { make, type Made } from "./moulds";

const page = globalThis as unknown as { postMessage(message: Made): void; onmessage: ((event: MessageEvent<readonly MouldId[]>) => void) | null };
page.onmessage = ({ data }) => {
  for (const mould of data) page.postMessage(make(mould));
};
