// SPDX-License-Identifier: GPL-2.0-only
// The developer switch ?depart: the aircraft has a place in the scene and can leave the stand. Not finished: without the
// switch nothing of it is used, and the page does not mention it. This module goes when the departure is released.

export const DEPART = new URLSearchParams(globalThis.location?.search || "").has("depart");
