// SPDX-License-Identifier: GPL-2.0-only
// When the screen of the phone should stay on. Pure rules.

/** Without a touch for this long the screen may go dark: a phone that was put down should not drain its battery. */
export const IDLE_SECONDS = 600;

/** inCockpit: past the start screen. busy: a procedure runs that the user waits for with the hands off the screen. */
export const wantsScreen = ({on, inCockpit, visible, idle, busy}) => on && inCockpit && visible && (busy || idle < IDLE_SECONDS);
