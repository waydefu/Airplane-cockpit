// SPDX-License-Identifier: GPL-2.0-only
// Lets the crew and the tower be heard on the speech player of the page. When: tower-logic.mjs; what: tower-calls.mjs.
import {TOWER_FILE, TOWER_ROLES} from "./tower-calls.mjs";
import {createTowerTalk} from "./tower-logic.mjs";

const HEADING = "示意通話・合成語音";
/** player: of createAtc(), the only one of the page, so that nobody speaks over another voice. */
export function createTower({player, baseUrl = new URL("../public/audio/tower/", import.meta.url).href}) {
  const talk = createTowerTalk();
  let saying = false;
  return {
    /** Call it several times a second. inHurry: time runs fast. isHidden: nobody is at the page, which then stops every voice: what was cut off comes when it is seen again. */
    tick(state, inHurry, isHidden = false) {
      if (!player.playing) {
        if (saying && isHidden) talk.again();
        saying = false;
      }
      const item = talk.next(state, {free: !player.playing && !inHurry && !isHidden});
      saying ||= !!item;
      if (item) player.play(item, {baseUrl, manifestFile: TOWER_FILE, bus: "atc", roles: TOWER_ROLES, heading: HEADING});
    }
  };
}
