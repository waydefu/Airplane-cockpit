# t-clean: air sound and card replaced

Branch `lane/t-clean`, one commit (b225dcb) on 2abe710. Not pushed.

## How to join

Take the one commit (`git cherry-pick lane/t-clean`). Checked with merge-tree, not joined for real:

| With | Conflicts | What to do |
| --- | --- | --- |
| integrate-outside (e270ae7) | ARCHITECTURE, aircraft.json, verify-assets.sh | Keep both table rows. Keep the lane's aircraft.json and only change `sourceSha256` to `75dfabdaa70406a2cbc33be782ff183d9d3424f770ecf1046d9bf6662a64ef43`: no Fuselage file changed, so aircraft.glb stays. Then write the new hash of aircraft.json into verify-assets.sh (`git hash-object`). |
| t-senses-sound (1a9eae1) | LICENSE-REVIEW, audio NOTICE, build-audio.sh, verify-assets.sh | For build-audio.sh, tests/audio.test.mjs and public/audio/a320 use `sound-join.patch` from this folder on the sound lane (applies to `sound` and `t-senses-sound`). With it 39 of 39 tests of audio and licence tags pass there, and aircond.mp3 has the same bytes. For LICENSE-REVIEW keep both sides. |

- If another lane changes cockpit.glb's optimizer or the bakes, run `node scripts/rebuild-models.mjs cockpit hashes` after joining instead of choosing one side of the made files.
- `$S/sources/MOVE.md` (moving the sources to their own repository) has the old hashes. New SHA-256: archive `75dfabda…64ef43`, cockpit.glb `c01af908…8af0c5`.

## What is left

- The old files are still in the git history and in versions already published. Taking them out needs a history rewrite, which only the owner can decide.
- `docs/images` and `public/share/preview.jpg` were not taken again.
- Doubtful items that stay are listed in docs/LICENSE-REVIEW.zh-TW.md, section 2026-12-23.
- Nobody has listened to the new sound; it was compared by measurement only. `aircond.mp4` plays old, new, old, new (10 s each, both 8 dB louder than on the site).
- Browser smoke test not run.

## Files here

- `before-after.jpg`: the card in the cockpit, before and after
- `aircond.mp4`: old and new air sound
- `sound-join.patch`: for the sound lanes

`clean-sources.mjs` needs upstream's archive as input: `git show 2abe710:public/assets/a320/flightgear-source.tar.gz`, or `upstream.tar.gz` here.
