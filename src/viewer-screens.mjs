// SPDX-License-Identifier: GPL-2.0-only
// The small instrument windows and the tablets in the 3D view: brings their registers (screens-logic.mjs,
// tablet-logic.mjs) onto two meshes, repaints what has changed, and finds out what a tap on them means.
// A window or page that fails is left dark and reported; the others go on.
import * as THREE from "three";
import {createGlass} from "./glass.mjs";
import {liftPane, packCells, paneHit} from "./glass-logic.mjs";
import {LIFT, SCREENS, SHEET, paintScreen, screenChanged, screenText} from "./screens-logic.mjs";
import {TABLET, TABLETS, paintTabletView, tabletView, touchTabletView} from "./tablet-logic.mjs";
import {partText} from "./panel-names-logic.mjs";

const SMALL = "small windows", TABLET_GLASS = "tablets";
const TABLET_WIDTH = {low: 768}, ASLEEP_WIDTH = 512;

/** onBroken(what, error): something could not be shown. */
export function createScreens({tier, anisotropy, onBroken}) {
  const cells = packCells(SCREENS, ...SHEET);
  const windows = SCREENS.flatMap(row => row.places.map(place => ({row, cell: cells.get(row.id), corners: liftPane(place.corners, place.lift ?? LIFT)})));
  const tablets = TABLETS.map(({corners}) => ({cell: {x: 0, y: 0, w: TABLET[0], h: TABLET[1]}, corners: liftPane(corners, LIFT)}));
  const small = windows.length ? createGlass({name: SMALL, panes: windows, sheet: SHEET, anisotropy}) : null;
  const large = createGlass({name: TABLET_GLASS, panes: tablets, sheet: TABLET, anisotropy});
  const seen = new Map(SCREENS.map(row => [row, []])), broken = new Set();
  let shown = null; // the picture on the tablets, as text
  large.resize(ASLEEP_WIDTH, ASLEEP_WIDTH * TABLET[1] / TABLET[0]);
  small?.resize(...SHEET);
  if (small) { small.context.fillStyle = "#030405"; small.context.fillRect(0, 0, ...SHEET); }

  function guarded(what, run) {
    if (broken.has(what)) return false;
    try { return run(); } catch (error) { broken.add(what); onBroken(what, error); return false; }
  }
  function updateWindow(row, state) {
    if (!screenChanged(row, state, seen.get(row))) return false;
    paintScreen(small.context, row, state, cells.get(row.id));
    return true;
  }
  function updateTablets(state) {
    const view = tabletView(state), width = view.on ? TABLET_WIDTH[tier] || TABLET[0] : ASLEEP_WIDTH, text = width + JSON.stringify(view);
    if (text === shown) return false;
    large.resize(width, width * TABLET[1] / TABLET[0]);
    paintTabletView(large.context, view, width);
    large.painted(); shown = text;
    return true;
  }
  const eye = new THREE.Vector3(), ray = new THREE.Vector3();
  return {
    meshes: small ? [small.mesh, large.mesh] : [large.mesh],
    /** Repaints what differs from the last call. True if a new picture is needed. Cheap enough to call often. */
    update(state) {
      let some = false;
      for (const row of SCREENS) if (guarded(row.id, () => updateWindow(row, state))) some = true;
      if (some) small.painted();
      return guarded("tablet", () => updateTablets(state)) || some;
    },
    /**
     * What a tap means; x and y from -1 to 1. part: the name the picker found there.
     * {say} a sentence, {touch} for operateTablet(), {go, title} the way to a control, or null.
     */
    tap(camera, x, y, part, state) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      ray.set(x, y, .5).unproject(camera).sub(eye).normalize();
      const from = eye.toArray(), along = ray.toArray(), hits = list => list.find(pane => (pane.hit = paneHit(from, along, pane.corners)));
      if (part === TABLET_GLASS) {
        const {hit} = hits(tablets) || {}, touch = hit && touchTabletView(tabletView(state), hit.u, hit.v);
        return !touch ? null : touch.go ? touch : {touch};
      }
      if (part === SMALL) { const pane = hits(windows); return pane ? {say: screenText(pane.row, state)} : null; }
      const say = partText(part, from, along);
      return say ? {say} : null;
    },
    setTier(next) { tier = next; },
    /** GPU bytes in use. */
    get bytes() { return (small?.bytes || 0) + large.bytes; },
    dispose() { small?.dispose(); large.dispose(); }
  };
}
