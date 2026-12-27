// SPDX-License-Identifier: GPL-2.0-only
// Lets the crew and the tower be heard on the speech player of the page. When: tower-logic.mjs and crew-talk-logic.mjs;
// what: tower-calls.mjs and crew-calls.mjs.
import {CREW_FILE, CREW_ROLES} from "./crew-calls.mjs";
import {answerWaits} from "./cabin-door-logic.mjs";
import {createCrewTalk} from "./crew-talk-logic.mjs";
import {TOWER_FILE, TOWER_ROLES} from "./tower-calls.mjs";
import {createTowerTalk} from "./tower-logic.mjs";

const HEADING = "示意通話・合成語音";
const audio = name => new URL("../public/audio/" + name + "/", import.meta.url).href;
/** player: of createAtc(), the only one of the page, so that nobody speaks over another voice. */
export function createTower({player, towerUrl = audio("tower"), crewUrl = audio("crew")}) {
  const set = {bus: "atc", heading: HEADING};
  // Whoever is nearer to the user first: a speed that is called in the take-off cannot wait.
  const crew = createCrewTalk(), voices = [
    {talk: crew, set: {...set, baseUrl: crewUrl, manifestFile: CREW_FILE, roles: CREW_ROLES}},
    {talk: createTowerTalk(), set: {...set, baseUrl: towerUrl, manifestFile: TOWER_FILE, roles: TOWER_ROLES}}
  ];
  let speaker = null;
  return {
    /** Call it several times a second; seconds: since the last time. inHurry: time runs fast. isHidden: nobody is at the page, which then stops every voice: what was cut off comes when it is seen again. */
    tick(state, inHurry, isHidden = false, seconds = 0) {
      if (!player.playing) {
        if (speaker && isHidden) speaker.talk.again();
        speaker = null;
      }
      let free = !player.playing && !inHurry && !isHidden;
      for (const voice of voices) {
        const lines = voice.talk.ahead?.(state);
        if (lines?.length && !isHidden) player.prepare?.(lines, voice.set);
        const item = voice.talk.next(state, {free, seconds});
        if (!item) continue;
        free = false; speaker = voice;
        player.play(item, {...voice.set, least: item.least});
      }
      answerWaits(state, crew.waits && !inHurry && !isHidden);
    }
  };
}
