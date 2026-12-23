// SPDX-License-Identifier: GPL-2.0-only
// The small instrument windows and the tablets in the 3D view: brings their registers (screens-logic.mjs,
// tablet-logic.mjs) onto two meshes, repaints what has changed, and finds out what a tap on them means.
// A window or page that fails is left dark or says so, and is reported; the others go on.
import * as THREE from "three";
import {createGlass} from "./glass.mjs";
import {liftPane, paneHit} from "./glass-logic.mjs";
import {repaint} from "./displays-logic.mjs";
import {LIFT, SCREENS, SHEET, createWindows, darken} from "./screens-logic.mjs";
import {TABLET, TABLETS, paintTabletView, tabletView, touchTabletView} from "./tablet-logic.mjs";
import {partText} from "./panel-names-logic.mjs";

const SMALL = "small windows", TABLET_GLASS = "tablets";
const TABLET_WIDTH = {low: 768}, ASLEEP_WIDTH = 512;

/** onBroken(what, error): something could not be shown. */
export function createScreens({tier, anisotropy, onBroken}) {
  const windows = createWindows(SCREENS, SHEET, onBroken);
  const panes = SCREENS.flatMap(row => row.places.map(place => ({row, cell: windows.cells.get(row.id), corners: liftPane(place.corners, place.lift ?? LIFT)})));
  const tablets = TABLETS.map(({corners}) => ({cell: {x: 0, y: 0, w: TABLET[0], h: TABLET[1]}, corners: liftPane(corners, LIFT)}));
  const small = panes.length ? createGlass({name: SMALL, panes, sheet: SHEET, anisotropy}) : null;
  const large = tablets.length ? createGlass({name: TABLET_GLASS, panes: tablets, sheet: TABLET, anisotropy}) : null;
  const reported = new Set();
  let shown = null; // the picture on the tablets, as text
  large?.resize(ASLEEP_WIDTH, ASLEEP_WIDTH * TABLET[1] / TABLET[0]);
  small?.resize(...SHEET);
  if (small) darken(small.context, {x: 0, y: 0, w: SHEET[0], h: SHEET[1]});

  /** Tablet pages are tried again every time, so that one of them can come back; it is reported once. */
  function report(what, error) { if (!reported.has(what)) { reported.add(what); onBroken(what, error); } }
  const viewOf = state => tabletView(state, undefined, report);
  function updateTablets(state) {
    const view = viewOf(state), width = view.on ? TABLET_WIDTH[tier] || TABLET[0] : ASLEEP_WIDTH, text = width + JSON.stringify(view);
    if (text === shown) return false;
    const height = width * TABLET[1] / TABLET[0];
    large.resize(width, height); shown = text;
    try { paintTabletView(large.context, view, width); }
    catch (error) { report("tablet", error); darken(large.context, {x: 0, y: 0, w: width, h: height}); }
    large.painted();
    return true;
  }
  function updateWindows(state) {
    const some = !!small && windows.update(small.context, state);
    if (some) small.painted();
    return some;
  }
  // Rows for repaint() of displays-logic.mjs; all windows are one sheet, which follows the pace of its fastest one.
  const rows = [{kind: "ISIS", at: -Infinity, paint: updateWindows}, {kind: "TABLET", at: -Infinity, paint: state => !!large && updateTablets(state)}];
  const eye = new THREE.Vector3(), ray = new THREE.Vector3();
  return {
    meshes: [small, large].filter(Boolean).map(glass => glass.mesh),
    /** While the aircraft moves: to be handed to update() of the display set, so that all pictures take turns. */
    rows,
    /** Repaints what differs from the last call. True if a new picture is needed. Cheap enough to call often. */
    update(state, now = performance.now()) { return repaint(rows, state, now); },
    /**
     * What a tap means; x and y from -1 to 1. part: the name the picker found there.
     * {say} a sentence, {touch} for operateTablet(), {go, title} the way to a control, {missed} a place on a tablet where
     * nothing happens, or null.
     */
    tap(camera, x, y, part, state) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      ray.set(x, y, .5).unproject(camera).sub(eye).normalize();
      const from = eye.toArray(), along = ray.toArray(), hits = list => list.find(pane => (pane.hit = paneHit(from, along, pane.corners)));
      if (part === TABLET_GLASS) {
        const {hit} = hits(tablets) || {}, touch = hit && touchTabletView(viewOf(state), hit.u, hit.v);
        return !touch ? {missed: true} : touch.go ? touch : {touch};
      }
      if (part === SMALL) { const pane = hits(panes); return pane ? {say: windows.text(pane.row, state)} : null; }
      const say = partText(part, from, along);
      return say ? {say} : null;
    },
    setTier(next) { tier = next; },
    /** GPU bytes in use. */
    get bytes() { return (small?.bytes || 0) + (large?.bytes || 0); },
    dispose() { small?.dispose(); large?.dispose(); }
  };
}
