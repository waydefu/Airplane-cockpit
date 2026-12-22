// SPDX-License-Identifier: GPL-2.0-only
// How the lines of src/chatter-*.mjs are spoken, for scripts/build-chatter.mjs. One entry per cue; a line that is missing
// here is spoken as its English subtitle reads. The spoken form adds and drops no word: tests/chatter.test.mjs compares.

// Numbers written out (flight numbers in pairs, the usual way in the United States), and between [[ ]] the
// sounds of words that the synthesiser reads wrongly. No exclamation mark after such a word: it would be read aloud.
const ENGLISH={
  "r-turtles-1":["American ten oh nine, there's a report of a turtle on the runway.",
    "Do you want to have it removed first?"],
  "r-turtles-3":["Be advised, thirty feet into the takeoff roll, left side of the centerline, there's another turtle."],
  "r-turtles-5":["Uh, well, he [[ wˈʌz ]] there."],
  "r-cat-3":["That is a new one.",
    "Have a good day. [[ mjˈaʊ ]]."],
  "r-pelican-1":["Twenty-one seventy-nine, sir.",
    "You're not going to believe this, but we are unable, because of a pelican sitting here on the taxiway.",
    "He's not moving."],
  "r-jetpack-1":["Tower, American nineteen ninety-seven, we just passed a guy in a jetpack."],
  "r-jetpack-2":["American nineteen ninety-seven, okay, thank you.",
    "Were they off to your left or right side?"],
  "r-jetpack-3":["Off the left side, maybe three hundred yards or so, about our altitude."],
  "r-jetpack-4":["Only in L.A."],
  "r-jetpack-6":["We've gotten no reports since the one, and that about four minutes ago."],
  "r-gator-1":["There's a, probably six foot gator, sitting on the taxiway."],
  "r-gator-4":["Affirmative, we have the alligator,",
    "and we're going to relocate it outside, the [[ ˌeɪˌoʊˈeɪ ]]."],
  "r-ufo-1":["Was anybody above us, that passed us like thirty seconds ago?"],
  "r-ufo-3":["Okay.",
    "Something did."],
  "r-ufo-6":["Yeah, something just passed over us.",
    "at least two, three thousand feet above us."],
  "r-ufo-8":["[[ dˈaʊtfəl ]]."],
  "r-baltimore-1":["Blue Streak fifty-four thirty-two, getting a T A, but no tag on it."],
  "r-baltimore-2":["Oh, yeah. No, sir. There is just a V F R that you passed, but he's at two thousand three hundred feet indicated.",
    "There's nobody around you at all."],
  "r-baltimore-4":["I mean, we have had alien sightings out there, so."],
  "r-ironman-1":["Connie three sixty-three, possible jet pack man in sight, at position Gate."],
  "r-ironman-4":["Sky West thirty-six twenty-six, use caution.",
    "The jet man is back, let me know if you see him."],
  "r-ironman-5":["Sky West thirty-six twenty-six, did you see the U F O?"],
  "r-ironman-6":["We were looking, but we did not see [[ ˈaɪɚn ]] Man."],
  "r-newdad-3":["Alright, we'll slow down here a little bit, let them go around.",
    "We heard, uh, labor. Piedmont fifty-eight twenty-seven. Congratulations!"],
  "c-boarding-1":["Good day and welcome on board. This flight is for [[ kˈɪnmˈɛn ]].",
    "Please put large bags in the overhead bins and small ones under the seat in front.",
    "Thank you."],
  "c-destination-1":["We would like to confirm once more: this flight is for [[ kˈɪnmˈɛn ]].",
    "If you were expecting [[ pˈʌŋ hˈuː ]], please tell us now.",
    "For the moment, we can all still laugh about it."],
  "c-turtle-plane-1":["A true story while we are here. In twenty twenty-one, a turtle walked onto a runway at [[ nəɹˈiːtə ]], in Japan.",
    "Among the aircraft waiting for it was one painted as a sea turtle.",
    "We like to think it waited politely. They are family."]
};
/** What the synthesiser gets for each cue of a line. */
export const spoken=line=>ENGLISH[line.id]||line.cues.map(c=>c.en.replaceAll("（略）","").trim());
