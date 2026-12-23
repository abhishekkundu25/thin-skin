/** The run of a day: the same jellies for everybody, by the date alone. A day is written as 2026-12-24. */
import { random } from "./random.ts";

/** The day it is for whoever plays, by their own clock. */
export const dayOf = (now: Date): string => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");

/** From which all of its jellies come. */
export const seedOf = (day: string): number => Math.floor(1e9 * random(...day.split("-").map(Number)).next());

/** The day that somebody was sent in the address of the page, or null. One that has not begun anywhere is none. */
export function dayIn(hash: string, now: Date): string | null {
  const day = /^#(\d{4}-\d\d-\d\d)$/.exec(hash)?.[1], time = day ? Date.parse(day) : NaN;
  // Nobody is more than a day ahead.
  return day && new Date(time).toJSON()?.startsWith(day) && time < now.getTime() + 864e5 ? day : null;
}

/** As people say it: 24 December. */
export const sayDay = (day: string): string => new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
