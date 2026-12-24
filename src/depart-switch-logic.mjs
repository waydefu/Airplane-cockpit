// SPDX-License-Identifier: GPL-2.0-only
// The developer switch ?depart: a panel that puts the aircraft at any place of its way, for tests and pictures (depart.mjs). The
// page does not mention it, and flights begun there are not kept.

export const DEPART = new URLSearchParams(globalThis.location?.search || "").has("depart");
