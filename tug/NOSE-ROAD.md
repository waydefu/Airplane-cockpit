# Nose road and waiting places at stand 88 (final, from lane t-airport, 2026-12-23)
Runway frame of src/airport-logic.mjs: u along runway 10, v south, metres. Heading in radians/degrees clockwise, 0 = east (+u), 90 = south.
Aircraft frame of ground-layout.mjs: u = 1392.9 + z, v = 278.34 - x.

- **The road at v 217 is gone.** The push-back and the way to N1 cross no road. Remove `serviceRoad: [211.5, 222.5]` and everything that waits for it.
- **Nose road**: centre v 290.0, 8 m wide, so v 286 to 294, from u 1296 to 1613. In the aircraft frame x -7.7 to -15.7. Vehicles drive on it in both
  directions, on the right: east on v 292, west on v 288. New name in the table: `ROADS.nose` of src/airport-logic.mjs; `noseRoad: [286, 294]` is the pair of edges.
- **Tractor waits before the push-back, final**: middle **u 1384.5, v 298.2, heading 0 (east)**; in ground-layout x -19.86, z -8.4, 90 degrees. South of the
  road, 2.8 m clear of its edge, 27 m west of the line of stand 73, 47 m east of 74. Nothing baked is within 20 m.
  For tug-drive-logic: `ARRIVAL = [[35.2, -8.4], [35.2, 0, 4, EASE], [COUPLED, 0]]` (metres ahead of the main wheels, metres to the left).
- **It crosses the nose road at a right angle, on the line of the stand (u 1392.9)**, and stands with its rear 0.5 m on the road only while it is
  coupled, and at the trial stop 8 m before the nose. That is work: traffic has to wait then. The bar on the ground (v 275.6 to 282.3) is not on the road.
- **After the push-back, final `tugPark`**: middle **u 1379, v 298.2, heading 180 (west)**, bar behind it to the east (to about u 1387.5). Way: from the
  waiting place beside the aircraft (about 1414, 209.5) west to u 1392.9, south along the empty stand 88, over the nose road at a right angle, right turn.
  Corners: [1414, 209.5], [1392.9, 209.5, 5, EASE], [1392.9, 298.2, 5, EASE], [1379, 298.2]. `needsRoad` while any part of tractor or bar is between v 284 and 296.
  Your old place 1398, 236 is free of baked things too, but it blocks stand 88: only a stop on the way.
- **Other vehicles while they wait** (aircraft frame, x of all their corners is -7.5 or more, so all are north of the road):
  stairs -3.2, 21.4; catering -3.3, -33.5; forward loader 13.6, -29.4; baggage tractor -6.5, -19.6 facing left, its cart 3.3 behind;
  ground power unit -5.6, -4.7. The strip |z| < 3.8 along the stand is free except for cones and chocks.
- **Marshaller**: now x -17.2, z 3.2 (u 1396.1, v 295.5), south of the road. Your left watcher starts at 26.7 m ahead, 5.5 left = v 289.7: on the road.
  Better 34 m ahead (v 297).
- The moving vehicles of environment.mjs do not know the tractor. While `needsRoad` is true: `environment.traffic.hold(true)`, wait for
  `environment.traffic.clear` (7 s at most, also with reduced motion), cross, `hold(false)`. They turn round at the west end of the road,
  u 1269 to 1296, v 277.6 to 301.7: keep the tractor away from there.
