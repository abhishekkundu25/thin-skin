import type { MouldId } from "../../core/types";
import { CORES } from "../../geometry/core";

/** All moulds that hold honey. */
export const FILLED: readonly MouldId[] = (Object.keys(CORES) as MouldId[]).filter((mould) => CORES[mould].length > 0);
