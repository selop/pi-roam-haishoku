import { int } from "@earendil-works/pi-roam/v1";
import { colorsPlugin } from "../plugin.ts";

/**
 * The number of the pattern the person's pages wear, on all their devices: one of the book, or one of their own (own.ts),
 * whose numbers start far above those. 0 is none, Pi Roam's own colours.
 */
export const Worn = colorsPlugin.preference<number>("worn", { version: 1, schema: int({ min: 0 }), default: 0 });
