# Cat and mouse: dead code, bug properties and invariants

Area: Lucy's motion and routine (`CatMotion`, `CatRoutine` and the cat part of `advanceCabinTraffic` in
`src/obs/state.js`), the turn (`cat-turn.js`), the passages (`cat-ports.js`), the mouse chase
(`mouse-chase.js`, `lucy-run-motion.js`, `mouse-route.js`, `mouse-gait.js`, `mouse.js`) and the old
procedural cat. The live cat is the GLTF Lucy (`lucy.js`, `lucy-cabin.js`, `lucy-run-rig.js`).

Tests:

- `tests/obs-pbt-cat-mouse.test.js`, `tests/obs-pbt-cat-mouse-stairs.test.js` and
  `tests/obs-pbt-cat-mouse-render.test.js` turn every fixed bug into a property (test names carry
  `bug: <id>`).
- `tests/obs-invariants-cat-mouse.test.js` checks the invariants below (test names carry `CM-xx`).
- `docs/motion-invariants/cat-mouse-soak.mjs` is the whole-cabin soak in the production wiring of
  `src/obs/main.js` (CabinStairs `{right:true}`, planned Milo and Curtis, `CatRoutine(care,{turns:true,
  mouseChase:true})`, DroidRoutine, CabinBrain).

All randomised tests use `tests/support/property.js`. A failure prints its seed. Replay it with
`PBT_SEED=<seed> PBT_RUNS=1`, and widen a run with a larger `PBT_RUNS`.

## (a) Deleted code

No page renders the procedural cat. I checked `src/*.html`, `src/*.js`, every study under `studies/`,
`scripts/`, the root `js/`, the dynamic `import('./obs/characters.js')` in `src/hatch-door-study.js`
(it uses only Milo) and `/obs/@fs/` study imports. Only tests used it.

| Item | Bytes removed |
|---|---:|
| `src/obs/cat-anatomy.js` (whole file: procedural ears, tail, leg skins) | 9,760 |
| `src/obs/cat-face.js` (whole file: procedural skull, eyes, muzzle) | 8,666 |
| `src/obs/characters.js` `createCat`, `animateCat`, `coatBall` and their cat-only imports (`CAT_SCALE`, `CAT_BOWL`) | 5,399 |
| `src/obs/cat-groom.js` (whole file: `groomingSequence`, `applyCatGrooming`) | 2,652 |
| `src/obs/cat-walk.js` (whole file: `CAT_WALK`, `CAT_LIMBS`, `catFootfall`, `placeCatPaw`, `applyCatLegPose`) | 2,549 |
| `src/obs/cat-rest.js` `applyCatSitting`, `catLookDirection`, the `placeCatPaw` import, and the unused default `enter=1.8` of `restWeight` | 1,007 |
| `src/obs/cat-hop.js` (whole file: `applyCatHop`) | 796 |
| `src/obs/cat-turn.js`: its copies of `angleDelta` and the quintic ease (it now imports `heading.js` `angleDelta`/`headingEase` and re-exports `angleDelta`), and the unread `progress`/`twist` result fields | 158 |
| `src/obs/mouse-chase.js` write-only `preparing` flag | 95 |
| `src/obs/mouse.js` unused `body`, `head`, `setBounds` in the returned object | 80 |
| `studies/lucy/mouse-gait.js` re-export shim (only a test imported it) | 45 |
| `src/obs/state.js` `CatMotion.climbing` override (always equal to the base getter, see CM-12) | 32 |
| **Total, deletion commit** (`src` + `studies`) | **31,239** |

The fixes in step 3 add 1,034 bytes back. Net over the branch, the `src` and `studies` JavaScript and
HTML went from 3,130,694 to 3,100,489 bytes (−30,205). Restricted to `src studies`,
`git diff --shortstat` gives "14 files changed, 36 insertions(+), 516 deletions(-)".

Tests removed with that code: `obs-cat-walk.test.js` (6 tests; its passage-gait test protects
`CatMotion` and moved to `obs-cat-passages.test.js`), `obs-cat-face.test.js` (5), 4 pose tests of
`obs-cat-groom.test.js`, 1 of `obs-cat-hop.test.js`, 4 of `obs-cat-rest.test.js`, 1 of
`obs-cat-passages.test.js` and 2 of `obs.test.js` (ears and calico patches, tail tube). Three tests
lost only the procedural-cat assertions they contained. Their routine assertions stay:

- `obs-leisure` "leisure props only appear…"
- `obs-transitions` "a playing cat lowers its paw…"
- `obs.test` "the bowl is between the galley and water station", renamed from "…, with the cat eating
  beside it" because its mouth-position check used the procedural model.

`obs.test` "character limb surfaces…" now checks Milo only.

`obs-cat-walk.test.js` also held the only assertion that `CAT_SCALE` is 0.8. `CAT_SCALE` is still live:
it sets the cabin Lucy's root scale (`lucy.js`), `CAT_BOWL.approachX` (`layout.js`) and the stair-gait
stride (`cat-stair-gait.js`). Its first test now runs on the cabin Lucy instead:
`obs-lucy.test.js` "the cabin Lucy is uniformly eighty percent size and keeps that scale in every
activity" (mutation-checked: `CAT_SCALE` = 0.85 fails it).

**This deletion reverses an earlier documented decision. It needs the user's confirmation.** From
1cb175be (2026-09-13) until this branch, `README.md` said the old procedural cat (`cat-face.js` and the
rest) was kept for comparison and regression tests. This hardening task asked for the old procedural
cat to be deleted, and no page or study renders it, so it was deleted and the README line was
rewritten. The regression tests it kept were tests of the procedural model itself, so they went with
it. If the user still wants it for comparison, reverting commit d3bab75d restores it. That revert also
restores the other small deletions in the table above, which are harmless.

Kept on purpose:

- **`cat-ports.js` `catPort` / `animateCatPorts`, the `ship.js` branch and the `view.js` call.** They
  run only while `CAT_PORT.open` is true, and nothing sets it today. They are the drawing half of a
  documented design switch (`layout.js`: the passages are "closed and not shown for now"), and the
  passage motion itself is still live in studies. `catPortOpening` is used by `sound-events.js`.
- **The `if(!CAT_PORT.open)` guard in `CatMotion.plan`.** It belongs to the same switch.
- **The duplicate replan block in `CrewMotion.advanceLegacy`.** It is shared crew code, outside this
  area. For the cat it is unreachable (CM-12).

## (b) Bugs and their properties

"Mutation" means the old bug, or an equivalent mutation, was put back into the code temporarily and the
property failed. The mutations are listed in the last column.

| Bug | Test | Mutation-checked | Mutation that the property kills |
|---|---|---|---|
| MB-31 | `bug: MB-31 — every mouse route stays in its authored corridor and on the deck, with heading equal to its tangent` | yes | fillet radius cap 0.12 → 2 m (corners overshoot) |
| MB-31 | `bug: MB-31 — in a simulated crossing the gait distance is the travel, the heading follows the motion and stance paws stay put` | yes | route clipped at the study's ±4.12 m walls; stance paw stroke ×0.9 (paws slide) |
| MB-32 | `bug: MB-32 — a chase starts only on Lucy's own deck, never changes her deck, and never moves her faster than a run` | yes | deck guards removed from `appear`/`begin`; `sync` removed from `begin` (the overtaking chase then teleports her) |
| MB-33 | `bug: MB-33 — while grooming is unavailable no decision path ever grooms; once available it is chosen` | yes | groom weight ignores `groomAvailable` |
| MB-34 | `bug: MB-34 — cat headings stay continuous under any retarget timing and frame rate, and pauses freeze them` | yes | long-arc delta (`to-from`); travel allowed during a planted turn |
| HEAD-01 | `bug: HEAD-01 — rests, feeding orders and pauses at any moment keep the cat's rendered heading continuous` | yes | `rest()` sets the heading instead of turning; a rest during a turn restarts the arc |
| MB-35 | `bug: MB-35 — the bunk wake releases Lucy exactly once and her heading never snaps, at any frame rate` | yes | release guard removed (second release); landing heading set instead of turned |
| MB-38, MB-41 | `bug: MB-38, MB-41 — an order during a sofa jump lets it land first, then runs once, with continuous motion` | yes | an order in flight drops the jump |
| MB-38 | `bug: MB-38 — an order during a wall passage lets the passage finish in phase order, then runs exactly once` | yes | an order drops the passage and puts her back in the aisle |
| MB-39 | `bug: MB-39 — during any jump frame the ship alone places Lucy: the pose adds no forward travel and no extra lift` | yes | jump pose adds forward and upward root travel |
| MB-40 | `bug: MB-40 — every walk counter grows by exactly the travel it measures, whatever the speed, retargets or passages` | yes | walk counter adds the wanted step, not the step taken |
| STAIR-09 | `bug: STAIR-09 — whatever is ordered whenever, Lucy off the stairs stands on her deck and never uses a passage` | yes | `goTo` re-plans while on a stair trip |
| STAIR-10 | `bug: STAIR-10 — a mouse appearing at any moment of a stair trip never leaves Lucy between decks` | yes | `canReact` without the stair-trip guard |
| STAIR-14 | `bug: STAIR-14 — with the stairs free, a stair trip keeps about half a metre per second` | yes | stair pace ×0.56 |
| STAIR-17 | `bug: STAIR-17 — a cat and a crew walker anywhere on the towers, including the turn-back dead band, never stand past the patience and never deadlock` | yes | the dead band put back: the yield rule lets the earlier walker pass a stopped later one only from `enterLength` (1.73 m) instead of `min(enterLength, turnBack)` (1.0 m). This fails with and without `patience`. Disabling `patience` alone survives 400 runs: for a pair of walkers the current yield rule already closes the band, so `patience` is a backstop for longer rings and bystander holds, which this test does not build. |
| STAIR-17 | `bug: STAIR-17 — Milo and Lucy sharing the stairs never stand still longer than the traffic patience, and both arrive` | no | Whole `CatMotion` + `CrewMotion` walkers next to the left tower, on the same or the opposite flight. Both are on the stairs at once in more than half the runs (asserted). Neither mutation above fails it, because whole walkers rarely stop inside the band. It pins liveness of the real walkers. The test above is the one that reaches the band. |
| TRAFFIC-04 | `bug: TRAFFIC-04 — a cat at the bowl never holds the crew; a cat crossing the aisle does hold an approaching walker` | yes | `!this.atBowl` removed from `blocksCrew` |
| MOUSE-01 | `bug: MOUSE-01 — with crew walking past, every chase ends in bounded time, Lucy moves continuously, and no mouse respawns at once` | yes | the next mouse may come at once |
| CABIN-CAT-01 | `CABIN-CAT-01 — Lucy leaving the bowl never comes within 0.38 m of Milo walking the aisle, and both arrive` (obs-pbt-cat-cabin-traffic) | yes | `&&!this.atBowlSpot` removed from the depth crossing's `active` |
| CABIN-CAT-02 | `CABIN-CAT-02 — Lucy crosses past a crew member standing farther than CAT_CLEARANCE without waiting, …` | yes | the standing-crew rule in `crewInCrossing` removed (`if(false)`) |
| CABIN-CAT-02 | `CABIN-CAT-02 — on the way up to the sofa, Lucy waits for a crew member standing anywhere in her crossing band` | yes | `&&!crossing.sofa` removed (the standing rule applied at the sofa too) |
| CABIN-CAT-02 | `CABIN-CAT-02 — Lucy held on her way up to or down from the sofa settles again after CAT_GIVE_WAY.after; …` | yes | the settle-back in `CatRoutine.update` disabled |
| CABIN-CAT-03 | `CABIN-CAT-03 — a walker never steps into the lane just in front of another going the same way; both arrive` | yes | each separately: the look-ahead in `CabinStairs.blockers` removed; its `other.order>walker.order` guard removed; its "already in the other's way" exception removed |
| LUCY-SOFA-TAIL | `bug: LUCY-SOFA-TAIL - whichever way she rests or turns on the sofa, her tail lies along the backrest and past Milo, and she is in neither` (obs-lucy-sofa) | yes | the cabin before the change: her tail up to 42 cm in the backrest, her rump 8 cm, her head asleep 22 cm, her tail 20 cm in Milo. Now her tail goes along what she has close by (`walls` in lucy-ginger-motion.js, `CatMotion.seatWalls`), she is drawn 8 cm farther out at the far end (`seatOut`), lies there midway between Milo's two seats (`SOFA_FAR`) and only in ways that fit (`SOFA_WAYS`). Film: studies/lucy/preview/sofa-tail.mp4 |

MB-38 also covers Milo's authored transitions (lounge, capsule, gym, smoking). Those belong to the
crew units. Here it covers Lucy's jump and wall passage.

## (c) Invariants

| Id | Statement | Status | Test / proof |
|---|---|---|---|
| CM-01 | A give-way retreat keeps the plan's position preconditions: a jump starts at `floorX` (up) or `seatX` (down), and a depth step starts where the plan assumed. | COUNTEREXAMPLE-FIXED | `CM-01, CM-02 — …` |
| CM-02 | Outside the bunk wake, per tick: \|Δx\| ≤ RUN_SPEED·dt and \|Δy\|, \|Δz\|, \|Δelevation\| ≤ 3.6 m/s·dt. | COUNTEREXAMPLE-FIXED (randomised evidence and soak, not a proof) | `CM-01, CM-02 — …`, soak |
| CM-03 | `CatMotion.update` never throws, also with an empty queue and the visitor exactly level with her. | COUNTEREXAMPLE-FIXED | `CM-03 — …` |
| CM-04 | While Lucy is held in a chase, the visible mouse still advances every tick. Follow-up: a mouse that escapes while she is held mid-turn still lets the chase end. | COUNTEREXAMPLE-FIXED | `CM-04 — while a visitor holds Lucy…`; `CM-04 — a mouse that escapes while a visitor holds Lucy mid-turn…` (mutation-checked: the end of the turn always goes to `chase`) |
| CM-05 | `mode !== 'follow'` ⇒ `walkSpeed === CAT_WALK_SPEED`. | COUNTEREXAMPLE-FIXED | `CM-05 — …` |
| CM-06 | The rendered yaw (`poseYaw`) never jumps when a chase is given up during its turn. | COUNTEREXAMPLE-FIXED | `CM-06 — …` |
| CM-07 | The drawn chase turn goes the same way round as the simulated one (originally: the heading stays bounded). | COUNTEREXAMPLE-FIXED (the sign); the unbounded heading itself is accepted | `CM-07 — …` |
| CM-08 | A chasing cat that starts inside its stop never passes it. | COUNTEREXAMPLE-ACCEPTED (< 1 mm, pinned) | `CM-08 — …` |
| CM-09 | Never `actor.waitingForCat && cat.waitingForCrew`, nor `droid.waitingForCat && cat.waitingForDroid`. | PROVED | proof below; `CM-09 — …` and the soak are evidence |
| CM-10 | `controlled ⇔ mode==='chase' ⇔ motion.chase != null`; controlled ⇒ cat, mouse and Lucy share one deck. | PROVED | proof below; `CM-10, CM-11 — …` |
| CM-11 | In a chase, Lucy's floor, y, z (= lane) and elevation (= 0) do not change. | PROVED | proof below; `CM-10, CM-11 — …` |
| CM-12 | Lucy's queue holds only `walk`, `depth` and `stairs` segments, so she never climbs. | PROVED | proof below; `CM-12, CM-13, CM-15, CM-29 — …` |
| CM-13 | With the stairs attached and `CAT_PORT.open` false, `motion.portal` stays null. | PROVED (with an exhaustive lemma) | proof below; lemma test `CM-13, CM-15 — lemma …` |
| CM-14 | `onSofa` ⇒ deck = sofa deck, x ≥ seatX, elevation = seat top, z = seat depth (outside a jump); neither on the sofa nor jumping ⇒ elevation 0. | COUNTEREXAMPLE-FIXED | `CM-14 — …` |
| CM-15 | Neither on a stair trip nor in a passage ⇒ `y === FLOORS[floor].y` and floor ∈ {0,1,2}. | PROVED | proof below; tests of CM-12/13 |
| CM-16 | Every cat turn lasts a positive time (otherwise `sampleCatTurn` gives NaN). | PROVED | proof below; `CM-16, CM-17 — …` |
| CM-17 | `sampleCatTurn` starts exactly at `from` and ends at `from+delta` for body, head, tail and feet, with \|delta\| ≤ π and weight in [0,1]. | PROVED (the end equals within one rounding step) | proof below; `CM-16, CM-17 — …` |
| CM-18 | `catPortOpening` lies in [0,1] and is continuous across the passage's phase changes. | EXHAUSTIVE (every deck pair × level × phase seam) | `CM-18 — …` |
| CM-19 | An early release of an approved rest jumps the clip time between poses that already match (a plateau). | EXHAUSTIVE (over the current baked data) | `CM-19 — …` |
| CM-20 | `groomingSequence` is continuous at its 9.6 s wrap. | DROPPED | `cat-groom.js` deleted |
| CM-21 | `catFootfall` planted paws are fixed in the world. | DROPPED | `cat-walk.js` deleted |
| CM-22 | Mouse stance paws are fixed in the world; swings move only forward; all four paws are down at 3·stride. | PROVED | proof below; `CM-22 — …` |
| CM-23 | Mouse route fillets fit their segments; routes stay within 0.12 m of the authored corners and on the deck. | PROVED (with an exhaustive check of the authored points) | proof below; `CM-23, CM-24 — …`, `bug: MB-31 …` |
| CM-24 | One mouse route per deck; `appear` always picks a defined route. | PROVED | proof below; `CM-23, CM-24 — …` |
| CM-25 | The visible mouse's travel never decreases and never exceeds the route length; gait distance grows exactly with travel; speed ≥ 0. | PROVED | proof below; `CM-25 — …` |
| CM-26 | Given the injected random stream, the cat, her motion and the chase are deterministic and never call `Math.random`. | PROPERTY-TESTED | `CM-26 — …` (3 seeds × 6 simulated minutes, `Math.random` set to throw) |
| CM-27 | hunger, energy, groomNeed and curiosity stay in [0,100]. | PROVED | proof below; `CM-27 — …` |
| CM-28 | Lucy is never held without moving for an unbounded time. | PROPERTY-TESTED (production wiring) | `CM-28 — …` (planned visitor: ≤ max(2.5 s, 2.79 s turn) + 2 ticks); soak: longest waits below |
| CM-29 | `stairWait` is set only while the queue is empty, and a waiting cat asks again within `CAT_STAIR_RETRY`. | COUNTEREXAMPLE-ACCEPTED | `CM-12, CM-13, CM-15, CM-29 — …` |
| CM-30 | After any interruption, the give-way and turn state belong to the current plan: no stale `retreating`, and no `pendingHeading` without a turn. | COUNTEREXAMPLE-FIXED | `CM-30 — …` |
| CM-31 (new) | The routine starts a rest turn (`face()` from `rest`/`finishBunkWake`) only while neither a passage nor a jump runs. | PROVED | proof below; it is the precondition the HEAD-01 property respects |

### Counterexamples and fixes

**CM-01 and CM-02: give-way before a pending depth step.**

- *Defect.* The visitor give-way (`state.js` CatMotion.update) put a walk in front of an unstarted depth
  step without a way back. The plan had assumed she takes that step where she stands. She then walked
  1.4 m away and took the step there:
  - For the sofa jump, the flight starts from `floorX`, so x snapped back 1.388 m in one frame.
  - At the bowl, she ate 1.40 m beside it.
- *Fix.* A give-way before a depth step also queues the walk back to where she stood. The give-way walk
  is followed by `{type:'walk',x:<current x>}`.
- *Property.* Random plans (sofa up from the floor or at `floorX`, the bowl, a plain depth step, a
  walk), random hold start and length, either side, 30/60/120 Hz. Every jump starts at its take-off
  point, every arrival is at the goal x and z, and every tick is within the CM-02 bounds. The test
  fails on the pre-fix code.
- *Soak.* Before the fix, the 32 production soaks (seeds 1–32, 30 minutes each) hit CM-01 and CM-02
  on seeds 2, 19 and 25. In seed 25 Lucy then waited for the crew for 1,156 s, until the end of the
  run. After the fix: none.

**CM-03: TypeError with an empty queue.**

- *Defect.* With the visitor exactly level with her, the give-way direction read `s.x` of an empty
  queue.
- *Fix.* Read `s?.x`.
- *Property.* Random x, random offsets including exactly level, all queue kinds, 4 s of hold.

**CM-04: the mouse froze with Lucy.**

- *Defect.* A visitor holding Lucy in a chase returned before `sim.update`, which froze the mouse in
  mid-run too.
- *Fix.*
  - `CabinMouseChase.update` sets `sim.holdCat` and always steps the simulation.
  - `MouseChase.step` stops only the cat (speed 0, her clock stopped) while `holdCat`.
  - The planned visitor's 3 s cancel no longer skips that tick.
- *Follow-up defect, found by the CM-06 property and fixed.* With the mouse running on, it can now
  escape while Lucy is held in the middle of her turn. The old code then switched her to braking
  mid-turn, and her yaw snapped by up to 0.3 rad. Fix: a cat that is turning finishes the turn first
  (`phase` stays `turn`), and the turn's end leads to `braking` when the mouse has gone.
- *Property for that last branch* (added after review). `CM-04 — a mouse that escapes while a visitor
  holds Lucy mid-turn still lets the chase end in bounded time`: the chase reaches its turn, an
  unplanned visitor (who never makes her give up) holds her 6 to 10 s, the mouse escapes, and the
  visitor leaves. The chase must end within 10 s and hand her back to her routine. More than 40 of the
  160 runs must reach this case. With the turn's end always going to `chase`, the property fails: Lucy
  waits behind a mouse that has gone, and the chase never ends.
- The study's own `MouseChase` never sets `holdCat`, and in it the mouse cannot escape during the
  1.15 s turn. Study behaviour is therefore unchanged.

**CM-05: the follow pace leaked.**

- *Defect.* Following sets `walkSpeed` up to 1.6× and only `rest`, `fetch` and `finishBunkWake` reset
  it. A chase, an invitation or a yield that ended a follow kept the faster pace for the next walks and
  stair trips.
- *Fix.*
  - `CatRoutine.update` restores `CAT_WALK_SPEED` whenever the mode is not `follow`, before the
    motion advances.
  - `depart` restores it when it leaves `follow`.
- *Property.* Random interleavings of mouse appearances, feeding orders, Milo stopping, retargeting and
  resting during a follow. The invariant is checked after every call and every tick.

**CM-06: cancelling a chase mid-turn snapped the yaw.**

- *Defect.* `cancel` dropped the rendered turn, and the yaw fell back to the simulation's smoothstep
  yaw (0.35 rad in one frame).
- *Fix.* `cancel` keeps `motion.turn` and sets the heading to that turn's current yaw. `CatMotion`'s
  own `advanceTurn` finishes it.
- *Property.* Cancel by feeding order, by the planned visitor's 3 s limit, or by the bunk wake, at any
  moment of the turn. Per-tick \|Δyaw\| ≤ 7 rad/s·dt. The bound comes from the fastest turn, the chase's
  half turn in 1.15 s: π·1.875/0.77/1.15 ≈ 6.7 rad/s.

**CM-07: the chase turn could go the wrong way round.**

- *Defect.* The drawn chase turn was rebuilt as `createCatTurn(startYaw, startYaw+turnDelta)`, which
  takes `angleDelta` of that sum again. When the heading is wound to |yaw| ≳ 67 rad and the turn is a
  half turn, rounding can flip the sign. The drawn turn then went the opposite way round from the
  simulated one.
- *Fix.* Build it toward the same target as the simulation: `createCatTurn(startYaw, direction·π/2)`.
  `begin` computes `sim.turnDelta = angleDelta(c.yaw, direction·π/2)` with `startYaw = c.yaw`, so both
  deltas come from the same function on the same arguments. They are equal bit for bit, and the test
  asserts that equality for headings wound up to ±1e4 rad, including half turns perturbed by ±1e-12.
- *Accepted.* The heading itself remains unbounded: it is a random walk of turn deltas, at most 29.9 rad
  in an hour. Every other consumer uses it relatively (`angleDelta`, `root.rotation.y`). Doubles keep
  ~1e-12 rad resolution far beyond any reachable winding.

**CM-08: braking overruns the stop by < 1 mm (accepted).**

- The discrete braking law at 1/120 s passes the stop by at most 0.3 mm in the sweep.
- The test pins `≤ stopX + 1 mm` over random routes, start points, directions, overtakes and frame
  rates.
- 1 mm against a 0.65 m nose clearance is invisible.

**CM-14: give-way along the sofa seat.**

- *Defect.* The give-way accepted a walk segment while she was on the sofa. Held on the seat, she
  retreated 1.4 m off the seat's end and floated at seat height (`onSofa` stayed true): reproduced at
  x = 997 < seatX = 1035.
- *Fix.* No give-way while `onSofa`. On the seat she waits.
- *No new mutual wait.* A planned visitor stops waiting for her once she has been held for 0.5 s
  (`curtis-routine.js:501`). The soak shows no new wait (below).

**CM-29: a give-way walk can stand in the queue of a cat waiting by the stairs (accepted).**

- A planned visitor can make her give way while she waits by a crowded stair tower: the queue is empty
  and `lane` admits it.
- The retry countdown then pauses for the length of the give-way walk. Afterwards she asks again from
  1.4 m further away, which re-plans the walk to the entrance.
- This is harmless. The test pins the exact shape: while `stairWait` is set, the queue holds only
  give-way walks, and once it is empty she asks again within 1 s.

**CM-30: stale `retreating`.**

- *Defect.* `retreating` was a flag cleared only by an unblocked `CatMotion.update` whose head was not
  a give-way walk. If a chase, a new order or the bunk wake replaced her queue during a give-way, and
  the visitor kept holding her, the stale flag forbade any further give-way.
- *Fix.* `retreating` is now a getter: `queue[0]?.giveWay === true`. It also removes two assignments.
- *Behaviour change.* A cat still held after finishing a give-way may give way again after another
  2.5 s. Before, she stood until the visitor left.
- *Property.* Give-way in progress, then a chase, an order or the bunk wake, then a continuous hold: a
  new give-way within max(2.5 s, the longest turn) + 2 ticks. The test fails on the pre-fix code.

### Proofs

**CM-09 (no mutual wait).** Write `W_a` for `actor.waitingForCat`, `W_c` for
`cat.motion.waitingForCrew`, `W_d` for `droid.waitingForCat` and `W_cd` for
`cat.motion.waitingForDroid`. Use the tick order of `main.js`: `advanceCabinTraffic` (which sets `W_a`
and then runs `cat.update`), then `droid.update` (which sets `W_d`).

1. `W_a = blocksCrew(...)`, and `blocksCrew` returns true only if `crossing.active`. It is evaluated on
   the cat's state at the start of `cat.update`.
2. When `CatMotion.update` evaluates `W_c`, it computes
   `crossing && !crossing.active && !actor.waitingForCat && …`. Because `W_a` is assigned earlier in
   the same tick, a true `W_a` forces `W_c` false.
3. Ticks where `W_c` is not re-evaluated keep its old value. These are: the chase (`begin` sets it
   false and it stays so), the visitor hold, a turn in progress, and the tick a new turn starts.
4. Lemma Q: a true `W_c` implies the current crossing is inactive. When `W_c` is set true, the update
   returns at once, so the cat does not move that tick. A crossing becomes active only through one of
   these:
   - `segment.started` or `hop.started` being set;
   - a jump phase advancing;
   - `portal.age > 0`;
   - z moving off the lane;
   - a new jump created by an arrival callback.

   Every one of these happens in `CatMotion.update` after the waiting check has passed, which re-sets
   `W_c` false. The other writers between ticks keep the crossing inactive or make it null:
   - `goTo`/`plan` creates unstarted segments and never a jump;
   - `beginBunkWake` empties the queue and puts her on the lane;
   - the chase empties the queue and keeps z;
   - the sofa settle-back in `CatRoutine.update` (CABIN-CAT-02) drops the jump and the queue and sets
     `W_c` false.

   Standing at the bowl spot, an unstarted depth step is inactive (CABIN-CAT-01); `atBowlSpot`
   changes only when she moves, which again happens after the waiting check.
5. So in a tick where `W_c` is stale and true, the crossing at the start of `cat.update` is inactive,
   and `W_a` is false.
6. The droid is symmetric with the order reversed. `W_cd` is computed during `cat.update` from the
   previous tick's `W_d`. `W_d = blocksDroid`, which again needs `crossing.active`, is evaluated after
   the cat. A fresh `W_cd = true` means the cat stopped with an inactive crossing, so `W_d` evaluated
   after it is false. A stale `W_cd` is covered by Lemma Q.

The randomised test (crew walking against random cat plans including the bowl) and the soak (droid,
Milo and Curtis, 32 × 30 min) found no mutual wait.

**CM-10 (chase flags).**

1. `mode = 'chase'` is assigned only in `CabinMouseChase.begin`, together with `controlled = true` and
   `motion.chase = c`.
2. `controlled` and `motion.chase` are cleared together only in `cancel`, which also sets the mode to
   `idle`.
3. Every other place that changes the mode while chasing first calls `cancel`:
   - `depart` for any kind but `'mouse'`;
   - `beginBunkWake`;
   - `inviteLounge` and `fetch` (both through `depart`).
4. The remaining mode assignments in `CatRoutine.update` (`playHost`, yield, follow, choose and the
   pending move) come after `if(chasing)return`, which returns on every tick of a chase.
5. Arrival callbacks cannot fire, because `begin` empties the queue and `onArrive`.
6. `begin` requires `sim.mouse.floor === motion.floor`, and `sync` sets `sim.cat.floor = motion.floor`.
   Neither floor changes while controlled (CM-11; the simulation never changes floors).

**CM-11 (no deck or lane change in a chase).**

- `canReact` requires all of the following:
  - no jump, passage, turn or stair trip;
  - `elevation === 0`;
  - `|z - walkZ| < 0.001`.

  `begin` re-checks `canReact`.
- While controlled, `CatMotion.update` is never called, because `CatRoutine.update` returns after
  `mouseChase.update`.
- `CabinMouseChase.update` writes only `x`, `heading`, `facing`, `walkDistance` and `turn` of the
  motion. Floor, y, z and elevation therefore keep the values `canReact` checked. Since y is unchanged
  and CM-15 held at the start, y is the deck's y.

**CM-12 (queue contents).** These are all the writes to `CatMotion.queue`:

1. `plan()` pushes only `depth`, `walk` and `stairs`.
2. The visitor give-way unshifts `walk` segments.
3. `stairStep` (inherited) only shifts. On a jam it calls `stairsFallback`, which `CatMotion`
   overrides with `plan()`.
4. `mouse-chase` and `beginBunkWake` assign `[]`.

In `CrewMotion`, a `replan` segment is written only by `CrewMotion.goTo`, and a `climb` segment only
by `planRoute`. `planRoute` is called from four places: `CrewMotion.goTo`, `CrewMotion.stairsFallback`,
`CrewMotion.replan` and the `replan` branch of `CrewMotion.advanceLegacy`. `CatMotion` overrides
`goTo` and `stairsFallback`, so the first two never run for the cat. The last two run only when a
`replan` segment is at the head of the queue. `advanceLegacy` handles it for unplanned walkers (the
cat is one: `CatRoutine` creates `CatMotion({turns})` with `planned` false), and `replan()` handles it
for planned walkers. Neither can run for the cat, because the only writer of `replan` is overridden.
`leaveStairs` runs only for planned walkers, and it only passes on a `replan` that is already at the head of the queue. So no `climb` or `replan`
segment ever enters the cat's queue. The inherited `climbing` getter (`queue[0]?.type==='climb'`)
is therefore always false, which is why the override could be deleted. (An earlier version of this
proof said `replan` runs only for planned walkers. That was wrong: `advanceLegacy` runs it for
unplanned ones. The conclusion did not depend on that step.)

**CM-13 and CM-15 (no passage with stairs; standing on a deck).**

1. Every call of `plan()` happens with `y === FLOORS[floor].y`:
   - `goTo` defers to the trip's end while on a stair trip and does nothing during a passage or jump;
   - stair arrival sets `y = FLOORS[seg.floor].y` before `onArrive`;
   - the jump's end and the stair wait happen on a deck;
   - `stairsFallback` happens before entering (on the deck) or when stuck.

   "Stuck" happens only at `t < min(enterLength, 1)`, where `trip.frame(t).y = CABIN_FLOOR_Y[from]`,
   and `toPxY(CABIN_FLOOR_Y[f]) === FLOORS[f].y` exactly for all three decks. This lemma is checked
   exhaustively.
2. With `onSofa`, a deck change goes through the first (jump) branch, because `onSofa` ⇒ sofa deck
   (CM-14) and the destination is elsewhere.
3. Otherwise a crossing with the stairs attached either starts a trip or, with `CAT_PORT.open` false,
   waits at the entrance. The passage fallback is unreachable.
4. y changes only:
   - in `stairStep`, while on the trip;
   - at stair arrival, to the deck's y;
   - in the passage transit (no passage, see above);
   - in `beginBunkWake`, to the deck's y.

   Floors are written only from `destination.floor`, which `goTo` validates with `FLOORS[target.floor]`,
   or from the bunk station.

**CM-16.**

- `createCatTurn` defaults to `0.75 + 0.65|delta| ≥ 0.75`.
- The explicit durations are:
  - 1.15 (chase);
  - 4 (passage turns);
  - `BUNK_PHASE_SECONDS.waking − CAT_WAKE_RISE − 0.3` = 3.3 − 1.8 − 0.3 = 1.2 > 0, asserted in the
    test.

**CM-17.**

- At u = 0 every phase is clamped to 0 and the ease of 0 is 0, so all yaws equal `from`. Each foot
  uses `step = 0`, `within = 0`, so `t = 0` and its yaw is `at(0) = from`.
- At u = 1 every phase is clamped to 1 and the ease of 1 is 1, so the body yaws equal `from + delta`.
  Each foot has `step = steps − 1` and `within = 1`, so `t = 1` and its yaw is
  `at((steps−1)/steps) + (at(1) − at((steps−1)/steps))·1`. That equals `at(1)` up to one rounding
  step (the test allows 1e-12), and the lift `sin(π)²` is ~1e-32.
- `delta = atan2(…)` lies in [−π, π]. The weight `sin²(πu)` lies in [0,1].
- The test also checks that `from + delta` reaches the target modulo 2π.

**CM-22.**

- For a planted paw, local `z = S(D/2 − p)` with `p = distance/S − offset (mod 1)`. The world position
  is `distance + z`, whose derivative is 1 − 1 = 0.
- In swing, `z` adds `S·ease(u)` with `u = (p−D)/(1−D)`. The world derivative is
  `ease'(u)/(1−D) ≥ 0`.
- At the wrap (p → 1), `z → S(D/2 − 1) + S = S·D/2`, which equals the value at p = 0, so the position
  is continuous.
- At distance 3S the phase is 0. `wrap` maps values within 1e-9 of an integer to 0, and the test
  asserts that the phase is exactly 0. Offsets 0 and 0.5 give p = 0 and 0.5, both ≤ DUTY = 0.52, so
  all four paws are planted.

**CM-23 and CM-24.**

- Each corner's radius is `min(0.12, |before|/3, |after|/3)`. Two fillets on one segment therefore use
  at most 2/3 of it and never overlap.
- A quadratic Bézier lies in the convex hull of entry, corner and exit, so it stays within its radius
  (≤ 0.12 m) of the corner.
- Every route point is thus a convex combination of authored points. Its z lies within the authored z
  range, which the test checks against `[deckBack, deckFront]` for every authored point.
- `MOUSE_ROUTES` maps `POINTS` (3 entries) and `FLOORS` has 3 entries; the test pins the equality.
- `appear`'s default floor is `min(len−1, floor(random·len))` with `random ∈ [0,1)`, so it lies in
  `[0, len−1]`. The test includes random = 1 − 2⁻⁵³.
- An explicit floor is checked with `FLOORS[floor]`.
- Fragility, noted: a fourth deck needs a fourth route.

**CM-25.** These are the travel assignments:

- in emergence, `0.58·smooth(age/4)`, which increases with age;
- in survey and settle, the constant 0.58 (= smooth(1)·0.58);
- otherwise, `min(length, travel + speed·dt)`.

The speed is `approach(speed, desired, ·)` between non-negative values. Each desired speed is positive:

| Mouse state | Desired speed |
|---|---|
| walking | `MOUSE_WALK_SPEED` |
| overtaking | 1.25 |
| running, pause in the beat | 0.12·MOUSE_PACE |
| running | ≥ 1.70·MOUSE_PACE − 0.32·MOUSE_PACE > 0 |

The emergence speed `0.58·6u(1−u)/4` is ≥ 0 too. So travel never decreases and never exceeds
`length`. `distance += travel − previous` holds exactly. `holdCat` does not touch the mouse branch.

**CM-27.**

- Initial values come from `between(48,90)`, `(35,80)`, `(20,80)` and `(30,90)`.
- Every per-tick update passes through `bounded()`, which clamps to [0,100].
- The direct assignments are hunger = 100 (eat), energy = 100 (bunk wake) and
  groomNeed = min(100, groomNeed + 25) with groomNeed ≥ 0.

**CM-31 (new).** `rest()` is called from:

- the constructor;
- arrival callbacks (`goTo` callbacks of the walk, fetch, yield, joinPlay and bunk release). These fire
  only when the motion is no longer busy, so no passage or jump runs.
- `follow()`'s run, when `canFollow` is false. `canFollow` requires no passage and no jump, and
  `follow` is chosen only when she is not busy.
- `endFollow`, while following, which requires the same deck and therefore no passage.
- `choose`, which runs only when she is not busy.

`finishBunkWake` runs right after `beginBunkWake` cleared the passage and the jump. So `face()` is
never called from the routine during a passage or jump. (Calling `rest()` there by hand would let a
rest turn override the passage turn, and its end would snap the drawn yaw. The HEAD-01 property
therefore only issues rests where the routine can.)

### Randomised evidence only

- **CM-26.** Three seeds × 6 simulated minutes, run twice with `Math.random` throwing, gave identical
  traces of mode, x, z, deck, mouse travel, heading and hunger. A source search of the routine, motion
  and chase found no `Math.random`, `Date` or `performance` call. `MouseChase`'s default `random` is
  always overridden by `CabinMouseChase`.
- **CM-28.** With a planned visitor that holds her the way `CurtisRoutine.blocksCat` does (her next
  step ends within 0.62 m and no farther away), the longest stand-still is max(2.5 s, 2.79 s) + 2 ticks.
  2.79 s is the longest turn on the spot, which she finishes before giving way. There are three
  exceptions, by design: on the sofa (CM-14) she waits, with an unplanned visitor she waits as long as
  he blocks, and within 1.4 m of the lane's clamped ends she cannot retreat. In the production soak
  Lucy's longest waits are below 60 s on all 48 seeds (next section).

## Soak (production wiring)

The script is `docs/motion-invariants/cat-mouse-soak.mjs`. It ran 32 seeds × 30 simulated minutes at
60 Hz, once on the pre-fix code and once on the fixed code. On every tick it checks CM-01, -02, -04,
-05, -06, -08 to -15, -27 and -29. "Close approach" means centres closer than 0.30 m horizontally on
one level, counted as entries into that range.

| | Pre-fix | Fixed |
|---|---|---|
| Invariant violations | CM-01 / CM-02 on seeds 2, 19, 25 | none |
| Longest Lucy wait for crew or droid | 1,156 s (seed 25, after the CM-01 jump) | 46.9 s |
| Longest waits, others (Milo / Curtis / droid / Lucy visitor hold) | 26.6 / 51.1 / 37.7 / 45.3 s | 26.6 / 51.1 / 37.7 / 45.3 s |
| Close approaches, Milo / Curtis / droid | 4 / 1 / 0 | 3 / 1 / 0 |

In seeds 1–32, no wait exceeds 60 s with the fixes. No new close approaches appear: every one in the
fixed runs also occurs on the same seed before the fix.

After review, seeds 33–48 were run the same way on both versions (48 seeds in all). The fixed code
has no invariant violations there. The pre-fix code has CM-01 / CM-02 on seeds 35 and 36. Close
approaches are identical in both versions (Milo: one each on seeds 39 and 47). One seed breaks the
60 s bound in both versions, with identical numbers:

- **Seed 38: Milo and Curtis wait for each other until the end of the run.** From t ≈ 1,472 s, Milo
  stands on deck 1 at x ≈ 5.35 m with `waitingForVisitor` set, and Curtis stands at x ≈ 6.14 m with
  `waiting` set. At t = 1,800 s their waits are 327.3 s and 328.4 s. Lucy is not involved:
  `miloForCat` never appears in that run, and her longest visitor hold is 7.6 s. This is a crew–visitor
  deadlock in the Curtis traffic rules, outside this area. It is reported here and not fixed.

So the bound holds for 47 of 48 seeds, and the one exception is a crew–visitor wait that predates
these changes. Two remarks on seed 9:

- In both versions Curtis passes 0.07 m from Lucy, and she is held for 45 s.
- This predates the changes and is outside the scope of these fixes. It is reported here and not
  fixed.

## Lucy and the crew in the whole-cabin soak (CABIN-CAT-01 to -03)

The whole-cabin soak (`scripts/motion-soak.mjs`, [cabin.md](cabin.md)) reported on the merged
hardening branch, 64 seeds × 30 min: CLEARANCE Milo/Lucy in 8 seeds (worst 0.158 m, seed 11
t=140.35 s), STAIR-SPACING "Lucy behind Milo" 0.633 m against 0.65 m (seed 17 t=190.817 s), and
STALL-60/WAIT-60 for Lucy in seeds 28, 36 and 49 (worst 83.5 s, seed 36). The properties are in
`tests/obs-pbt-cat-cabin-traffic.test.js`; each builds the situation from generated positions and
timings, not from a soak seed. `obs-cabin-invariants.test.js` also replays the three soak seeds.

**CABIN-CAT-01: Lucy leaving the bowl walked through Milo.** Every Milo/Lucy clearance failure of the
merged branch was this one. Lucy eats at the bowl, behind the crew aisle (z −0.20). `atBowl` lets
Milo walk up to her while she eats. When she leaves, her depth step back to her lane counted as a
crossing already in progress from its first tick, because `z < catZ − .08` was read as "standing in
the aisle". An active crossing holds Milo (`blocksCrew`) but never holds her, so she walked across
the aisle through the place where he had just stopped (he stops in step, 0.16 m from her line).
*Fix* (`CatMotion.crossing`): standing at the bowl spot (`atBowlSpot`, the position part of
`atBowl`), her crossing is in progress only once she has stepped (`segment.started`). Until then it
is an unstarted crossing: she waits (`waitingForCrew`) while he is in it, as she does from her lane.
CM-09 still holds: the change only makes a crossing inactive in more states, and it becomes active
only by her stepping, after the waiting check (Lemma Q below).

**CABIN-CAT-02: a crew member standing still held Lucy for the whole crossing band.** In seeds 28, 36
and 49 Lucy stood 60-84 s at the start of her crossing to the bowl while Milo stood at the plant
(x −6.93 m, 0.95 m beside her crossing at −7.88 m) for a harvest delivery. `crewInCrossing` projects
the crew's walk; for someone standing still the projection is his own x, and that was compared with
the whole band (±48 px = ±1.06 m), which is the room an approaching walker needs to stop.
*Fix* (`crewInCrossing`): someone with no walk ahead is in her way only if he stands within
`CAT_CLEARANCE` (0.62 m, the distance the visitor keeps from her) of the crossing's span. If he sets
off towards her while she crosses, his first step (`reach`, at least the 0.6 m start room) reaches
into the band and `blocksCrew` holds him. The galley (0.92 m) and the plant (0.95 m) are both
farther than that from the bowl.

*Except at the sofa.* With that rule also applied to her way up to the sofa, the soak found Milo
leaving the lounge through her (seeds 7 and 8, 0.105 m): during the lounge entry and exit
(`brain.loungeEntry`/`loungeExit`) the brain moves him between his seat and the aisle by an authored
pose while `actor.x` stays at the lounge station (1080 px), and no hold stops it. So a crossing to or
from the sofa (`crossing.sofa`) keeps the whole band. That band contains the lounge seat, which makes
her wait as long as Milo lounges, about a minute (seed 21, 62.5 s on the seat; seed 23, 56.9 s in her
lane). *Fix* (`CatRoutine.update`): held by the crew before a sofa crossing for `CAT_GIVE_WAY.after`
(2.5 s), she drops that way and rests where she is (`look`, 6-13 s), then chooses again. On the seat
she could not give way (CM-14). The rest clears the jump and the queue, so the crossing is null and
`waitingForCrew` is false: Lemma Q's list of writers that keep the crossing inactive gains this one.

**CABIN-CAT-03: a walker stepped into the stair lane just in front of another.** In seed 17 Lucy was on
her trip from deck 1 when Milo set off on his. Their entry stretches (hers from her lane at z 2.20,
his from the crew lane at 0.78) meet the flight from opposite sides. `CabinStairs.blockers` keeps a
walker behind anyone *in front of it in its lane*, but nothing kept a walker from stepping into the
lane *in front of another*: Milo merged 0.633 m ahead of her. The property also found the mirror
case: the earlier walker's way crosses close in front of a later one that has just stepped on.
*Fix* (`blockers`): a walker also keeps its clearance from the next `STAIR_TRAFFIC.merge` (2.5 m) of
the way of an earlier walker (lower `order`) going the same way by the same tower, so at a merge the
later walker stops short and follows. The earlier walker goes first, as in the existing ring rule.
Two exceptions keep this from making new rings: not for a walker behind in its own lane (it follows),
and not when this walker already stands in the other's way (some point of that way has it in front
within the clearance and lane width): then the other will wait for it, so it walks on. Without the
second exception the soak found a waiting Lucy passed by the droid at 0.016 m in its lane (seed 21),
because the existing ring rule then lets the earlier walker go through the later one.

### Soak, merged branch → this change

`node scripts/motion-soak.mjs --seeds 1..64 --minutes 30` and `--seeds 1..16 --minutes 120`:

| | 64 × 30 min, merged branch | 64 × 30 min, this change | 16 × 120 min, merged branch | 16 × 120 min, this change |
|---|---|---|---|---|
| CLEARANCE Milo/Lucy | 8 seeds, worst 0.158 m (bowl) | 1 seed: 0.295 m (seed 12, smoking ledge, below) | 5 seeds / 8 episodes, worst 0.030 m (bowl) | 2 seeds: 0.295 m, 0.309 m (smoking ledge) |
| STAIR-SPACING | 0.633 m (seed 17) | holds; closest 0.697 m | holds | holds; closest 0.697 m |
| STALL-60 / WAIT-60 Lucy | seeds 28, 36, 49; worst 83.5 s | holds; longest 49.0 s | holds; longest 58.9 s | holds; longest 40.4 s |
| Closest droid/Lucy, Lucy/Curtis | 0.640 m, 0.620 m | 0.487 m, 0.523 m | 0.640 m, 0.586 m | 0.487 m, 0.620 m |
| Other failures | droid/Curtis deadlock (24, 43), milo-droid (11, 20), droid-curtis 0.613 m (50) | droid/Curtis deadlock (24), milo-droid (47), droid-curtis 0.613 m (50) | STALL-60 Curtis 64.0 s (10), milo-droid (10) | droid-curtis 0.611 m (6), milo-droid (7) |

The failures outside Lucy's are the same kinds as on the merged branch (other areas own them); they
move between seeds because any change of behaviour changes every later random draw. The closest
droid/Lucy and Lucy/Curtis distances are lower than before but keep the 0.38 m allowance.

### Not fixed here

- **Milo's walk to the smoking ledge passes Lucy at the foot of the left stair tower** (64 × 30 min:
  seed 12 t=1217.05 s, 0.295 m; 16 × 120 min: seeds 4 and 12, 0.309 m and 0.295 m). Milo, ahead of her off the stairs, walks to the
  smoking spot (x −11.75); Lucy, coming off the stairs to her lane, stops at the stair traffic's arm's
  length from him (`body.space`, 0.5 m). Then `SmokingVisit` walks him from the aisle to the ashtray
  ledge (z 0.78 → −0.50) whoever stands beside that path, 0.3 m from her. The cause is in the crew's
  authored approach (`smoking-visit.js` has no hold), not in the cat or the stair traffic. Suggested
  fix: the approach waits while a body is within the clearance of its remaining depth path (for
  example through `stairs.bodies`). `obs-cabin-invariants.test.js` keeps it as a `test.todo`.

