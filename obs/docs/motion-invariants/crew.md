# Crew motion: deleted code, bug properties and invariants

Area: the crew (Milo). Files: `state.js` (CrewMotion, Supplies, planRoute, the crew's part of
`advanceCabinTraffic`), `brain.js`, `milo-gait.js`, `station-step.js`, the visit classes and the
other crew modules listed in the hardening task. Tests:

- `tests/obs-pbt-crew-walk.test.js`: bug properties of the walk (MiloWalker, planned CrewMotion).
- `tests/obs-pbt-crew.test.js`: bug properties of the station visits and the schedule.
- `tests/obs-invariants-crew.test.js`: the invariants CREW-01..23.

All generated tests use `tests/support/property.js`; a failure prints `PBT_SEED=<seed> PBT_RUNS=1`
to replay it, and `PBT_RUNS=<n>` widens every run.

## (a) Deleted code

Measured on `obs/src` against the branch base (12609da2). The deletion commit takes 2,297 bytes out
of 15 files and adds 179 (the shared easing in `heading.js`, an import in `milo-pose-blend.js`):
2,118 bytes net. The later bug fixes add 2,992 bytes (code and their comments; 371 of them from the
review follow-up below), so `obs/src` ends 874 bytes larger than the base. Byte counts per file are
exact; where a file holds several items they are listed together.

| Item | File | Bytes removed (net) |
|---|---|---|
| `limbOrientation` (never called) | mocap-walk.js | 116 |
| `applyMiloTurn` option `weight` and its `originals` blend (no caller passes it) | milo-turn.js | 390 |
| `planMiloWalk` options `stepLength` and `bout` (no caller passes them); local `smooth`/`smoother` copies replaced by `heading.js`; `export` on `MILO_WALKER` | milo-gait.js | 297 |
| CrewMotion `symbol` and `knockTime` (written, never read; `setSymbol`/`knock` stay as no-ops for the 2D base brain); Supplies `fillCatBowl` (tests only) and the `'music'` supply case (unreachable in the cabin: the stereo is not a 3D station and CabinBrain answers music chats itself); the duplicated replan body in `advanceLegacy` and three idempotent `getStation` re-resolutions; the two copies of the walkway bisection merged into `walkwayDx`; `export` on `CAT_GIVE_WAY` | state.js | 599 |
| `walkWeight` and `walkDistance` pose fields nobody reads | smoking-visit.js (also its `smooth` copy and two `export`s), hatch-repair.js (also its `smooth` copy), grooming.js | 211, 226, 115 |
| stationStep result field `leaving`; `export` on `STATION_APPROACH`, `STATION_STEP` | station-step.js | 32 |
| `export` on `GROOMING`, `SMOKING`, `AIRLOCK`, `INNER_HATCH` | layout.js | 28 |
| local cubic `smooth` copies → `heading.js` `smooth` | bunk-visit.js, delivery.js, walking.js, gym-visit.js, grooming-visit.js (also two `export`s) | 30, 77, 33, 56, 57 |
| local quintic `ease` copies → `heading.js` `headingEase` | lounge-exit.js, milo-pose-blend.js | 30, −11 |
| shared `smooth` added | heading.js | −168 |

Tests changed with the deleted code: `obs.test.js` lost the assertion that `take('music')` always
succeeds; `obs-droid-service.test.js` lost `fillCatBowl()`; `obs-eva-leak.test.js` lost
`pose.walkDistance===0` for the outer hatch (the field no longer exists and nothing read it; the
footfall sounds come from the actor and the bathroom pose).

Not deleted, with the reason:

- **The non-planned (legacy) crew walk.** Production uses `CrewMotion({planned:true})`, but study
  pages construct and drive the plain crew: `studies/pov/study.js`, `studies/pov/windows.js`,
  `studies/cabin/study.js`, `studies/milo/mirror-study.js`, `studies/droid/service-study.js` and
  `src/cabin-audio-study.js` (all loaded from `.html` pages), and the production cat (`CatMotion`)
  inherits `advanceLegacy` for its walks, stair trips and climbs. Deleting it would change those
  pages, so its tests stay as they are.

## (b) Bug properties

Every test names its bug ids. "Mutation-checked" means the old bug (or a mutation equivalent to
it) was put back temporarily, the property failed, and the file was restored byte for byte.

| Bug | Test | Mutation-checked |
|---|---|---|
| MB-09, SEAM-01 | `bug: MB-09, SEAM-01 — any walk with halts and retargets starts and ends standing, without pose jumps or backward root motion` | yes (no standing blend: "starts in the standing pose") |
| WALK-07 | `bug: WALK-07 — from standing, a swinging foot never hangs or moves back, and the body sets off before the first landing` | yes (first foot held in place while it lifts) |
| WALK-02 | `bug: WALK-02 — after a retarget, the walk arrives in about the time a fresh walk of that distance takes` | yes (retarget keeps the old pace and aim) |
| SEAM-02 | `bug: SEAM-02 — held as soon as his reach touches a line, the planned crew never crosses it and does not flicker` | yes (reach 0 while walking) |
| SEAM-03 | `bug: SEAM-03 — every planned walk ends up facing the way it goes, from wherever he faced` (since 2026-12-31 he no longer turns on the spot first but comes round with his first two steps: studies/milo/turn-research.md) | yes (turn-before-walk disabled) |
| SEAM-08 | `bug: SEAM-08 — on curved lanes the root never moves faster than the walk itself` | yes (arc-length solve removed: 4.98 m/s) |
| WALK-06 | `bug: WALK-06 — under any walk the spine follows the chest and the head stays on the neck` | yes (spine refit skipped) |
| (lounge, 2027-01-01) | `tests/obs-lounge-reach.test.js` — sitting or at work he takes no notice of a hold; he turns to the seat the short way; reaching over the table is no jump, on a quick or uneven screen neither (both men's poses are blended by the time the cabin went on by, never by the screen's own); neck and shoulders stay on the bent trunk; his feet stay where they stand | yes (all of them fail on the version before) |
| MB-10, SEAM-05 | `bug: MB-10, SEAM-05 — station steps and passages move only while stepping, continuously, without sliding a planted foot` | yes (station step posed standing) |
| MB-14, WALK-03 | `bug: MB-14, WALK-03 — work at the shelf broken off at any moment turns back from where he is and harvests nothing` | yes (old `performT=min(performT,tail)`: jump of 0.76 m) |
| MB-11, SEAM-04 | `bug: MB-11, SEAM-04 — bathroom passages are walked at walking pace, from standing to standing` | yes (passage clock 1.6× faster) |
| MB-15, SEAM-07 | `bug: MB-15, SEAM-07 — the gym visit keeps every limb continuous in the world across the root-frame change` | yes (root kept in the aisle frame: 43 m/s) |
| MB-21 | `bug: MB-21 — after a natural conversation departure, Milo always starts a new activity` | yes (fallback `_choose` removed) |
| MB-22 | `bug: MB-22 — the rise pose is a function of its age and starting state only` | yes (arms blended from the shown pose) |
| MB-23 | `bug: MB-23 — outer-hatch repairs stay at the door, verify only when equalised, and go to the faulty hatch` | yes (outer hatch given the inner hatch's poses) |
| MB-37 | `bug: MB-37 — orders during the opening standby wait for the release, and the latest one is carried out` | yes (standby deferral removed) |
| STAIR-18 | `bug: STAIR-18 — the traffic sees a smoking Milo where his pose puts him` (reads `crewDepth` from `main.js`) | yes (`crewDepth` back to the aisle depth) |

Notes on how each original example was generalised: the walk properties draw distances, first foot,
facing, routes on both straight and curved lanes, lines, hold windows and up to three halts or
retargets; the visit properties draw visit lengths, moments, frame steps, exit-request times,
need vectors and order sequences. Two bounds were set from the code rather than the bug report and
are stated in the tests: SEAM-02 bounds the overrun by how far the reach was already past the line
when the hold came (see CREW-23); MB-11 bounds the passage by the free planned walk's own peak
(1.39 m/s within a step) and its duration by the cabin walk speed, because a planned walk's root
speed varies within each step.

## (c) Invariants

Statuses: PROVED (argument below, all inputs), EXHAUSTIVE (complete finite domain),
PROPERTY-TESTED (random evidence only), COUNTEREXAMPLE-FIXED (defect fixed, regression property
added and mutation-checked), COUNTEREXAMPLE-ACCEPTED (bound pinned in a test).

| Id | Statement | Status | Test / proof |
|---|---|---|---|
| CREW-01 | `floor` ∈ {0,1,2}; off an entered stair trip or a climb, `y === FLOORS[floor].y` | PROVED (floor), PROPERTY-TESTED (height) | proof P1; `CREW-01..04, CREW-19` |
| CREW-02 | Queue grammar: at most one stair trip, an entered one only at the head, a replan only last; while a gait runs the head is a walk or an unentered trip | PROPERTY-TESTED | `CREW-01..04, CREW-19` |
| CREW-03 | After the last `goTo`, the crew stops within bounded time exactly at the target, and only the newest callback reports arrival, once | PROPERTY-TESTED | `CREW-01..04, CREW-19` |
| CREW-04 | During one walk the root never goes back from tick to tick; within a tick the only correction of where the walk took it is the arrival snap, at most `CREW_GAIT.arrive` (0.5 px) | COUNTEREXAMPLE-FIXED (the waypoint snap went back up to 0.89 px), PROVED (arrival snap ≤ 0.5 px), COUNTEREXAMPLE-ACCEPTED (the arrival snap can go back, ≤ 0.5 px) | proof P7; `CREW-04: a waypoint is walked through without a snap …`; monotonicity in `CREW-01..04` |
| CREW-05 | The root's speed after a new end under way stays near the walk's own speed | COUNTEREXAMPLE-FIXED (nearer ends), ACCEPTED (farther end while the feet close) | `CREW-05: …` |
| CREW-06 | A stair trip ends at its station without walking past it | COUNTEREXAMPLE-ACCEPTED, EXHAUSTIVE over station pairs | `CREW-06: …` |
| CREW-07 | A CabinBrain run depends only on its injected `random` | COUNTEREXAMPLE-FIXED | `CREW-07: the cabin brain run …`, `CREW-07: the play or social want and the idle delay …` |
| CREW-08 | A harvest parked with the robot is always delivered; an order given meanwhile runs after it | COUNTEREXAMPLE-FIXED | `CREW-08: …` |
| CREW-09 | At most one visit object is live; `performing` has a station | PROPERTY-TESTED | `CREW-09, CREW-10` |
| CREW-10 | Every need and `exercise` stays in [0,100] | PROVED | proof P2; `CREW-09, CREW-10` |
| CREW-11 | A bunk visit ends exactly once whenever the exit comes, enters at most once and never after it; pose channels continuous | EXHAUSTIVE (termination, over phase × flags), PROPERTY-TESTED (continuity) | proof P3; `CREW-11: …` |
| CREW-12 | A gym visit ends exactly once, enters at most once and not after an exit during the mount; pedal time non-decreasing at most 1 s/s | PROPERTY-TESTED | `CREW-12: …` |
| CREW-13 | Smoking gesture channels are continuous through every phase change, early exits included | COUNTEREXAMPLE-FIXED | `CREW-13: …` |
| CREW-14 | The station step is 0 at both ends and continuous; breaking it off leaves it where it is | PROVED | proof P4; `CREW-14: …` |
| CREW-15 | A standing Milo's lane depth does not change under a robot bend | COUNTEREXAMPLE-FIXED | `CREW-15: …` |
| CREW-16 | A walk held up by the robot goes on after `ROBOT_DETOUR.limit` (`moment` if the robot waits) | COUNTEREXAMPLE-ACCEPTED | `CREW-16: …` and `CREW-16 (pinned counterexample)` |
| CREW-17 | On the stair tower only the stair traffic holds the crew | COUNTEREXAMPLE-FIXED | `CREW-17: …` |
| CREW-18 | Writes of the crew's place from outside CrewMotion leave no walk, turn, stair registration or lounge lane behind | COUNTEREXAMPLE-FIXED (latent) | `CREW-18: …` |
| CREW-19 | The table-access lane is only taken on deck 1, and a lounge-access errand always takes it, also when jammed stairs send it to the ladder | COUNTEREXAMPLE-FIXED (latent, twice: see the review follow-up) | `CREW-19: … also by the ladder when the stairs jam`, `CREW-01..04, CREW-19` |
| CREW-20 | MiloWalker ends in bounded time under any halts/retargets; pose channels finite, weights in [0,1], `u` non-decreasing; at the end `remaining` is 0 | COUNTEREXAMPLE-FIXED (`remaining`), PROPERTY-TESTED (the rest) | `CREW-20, CREW-21: …` |
| CREW-21 | `stopReach ≥ stopDistance` (the traffic never looks shorter than the stop) | PROVED | proof P5; `CREW-20, CREW-21: …` |
| CREW-22 | He sets off at once and comes round with his first steps; only with too little room for that (`turnsFirst`) he first turns on the spot, for `turnSeconds(Δ)+turnSettle`, without restarting or moving | PROVED | proof P6; `CREW-22: …` |
| CREW-23 (new) | While one walk goes on, its look-ahead front `x+reach` steps forward at most 0.2 m more than the walk's own travel in a tick | COUNTEREXAMPLE-ACCEPTED | `CREW-23: …` |

### Proofs

**P1 (CREW-01, floor).** `floor` is written in five places: the constructor (its default is a
station's floor, and every caller passes 0, 1 or 2), the end of a stair trip (`seg.floor`), the
end of a climb (`seg.floor`), `beginWakeUp` (the bunk's floor) and the page's previews (deck 1).
A stair or climb segment is only created by `planRoute(target)`, and `planRoute` is only reached
from `goTo`, `replan`, `stairsFallback` and `leaveStairs`, all with a target that `goTo` accepted;
`goTo` returns at once when `FLOORS[target.floor]` is undefined. So every value written is a valid
deck index. The exact height is only property-tested: it holds because the stair trip and the climb
end by assigning `FLOORS[seg.floor].y` and every other move changes `x` only, but a jam that sends
a trip to the ladder mid-flight is not covered by an argument here, only by the generated runs.

**P2 (CREW-10).** Premises: the brain is stepped with finite `dt ≥ 0` (the page uses 1/60 s) and
every visit length `curDurSec` is positive (station durations are). The writes of a need in the
cabin are (found by searching `obs/src` and `js/obs` for assignments to `needs[...]`/`needs.x`):
the random start `35+⌊r·56⌋` with `r∈[0,1)`, in [35,90]; the opening sleep's `energy=100`; the
page's previews' constant 90; decays `max(0, v − c·dt)` with `c ≥ 0` (js brain line 66, brain.js
line 133), which can only lower a value and never below 0; recoveries `min(100, v + c·dt)` with
`c ≥ 0` (js brain line 85, brain.js line 137, the page's game result `+25`), which can only raise a
value and never above 100. `exercise` is written only by its random start and by
`max(0, min(100, …))`. By induction over the writes every value stays in [0,100], and under the
premises every operand is finite, so no write yields NaN.

**P3 (CREW-11, termination).** BunkVisit's transitions depend only on `(phase, exitRequested)`, apart from two
delays: `leaving` is left out unless Lucy lies on him (`withCat`), and at the start of `departing` he
waits while the aisle is not `clear()`, for `BUNK_PATIENCE` seconds in all at most (`waited` only grows):
the table `next` leads every phase except `sleeping` to its successor after a finite duration, and
`cancelled` maps every phase before the bed to the leaving branch. Every path through `next` from
the leaving phases (`waking, leaving, uncovering, rising, seated, folding, standing, departing`)
reaches `done` without passing `sleeping` again. `sleeping` is left only by `requestExit`, which
sets `waking`. `exited` is called only when the phase becomes `done`, which happens once because
`update` stops at `done`. `entered` is called only on the transition into `sleeping` with no
request; after a request the `cancelled` mapping is used and the request flag is never cleared, so
`entered` cannot follow a request. The test enumerates every phase in which the request can come,
at its start, middle and end, for both `sequential` values and both starts, which covers every
`(phase, exitRequested)` pair the machine can be in; that makes the termination part exhaustive.

**P4 (CREW-14).** (In real arithmetic; the test allows 1e-9 for rounding.) `stationStep` computes `t = clamp(min(into, back), 0, plan.duration)` with
`into=(time-delay/scale)·scale` and `back=(duration-time)·scale`. At `time=0`, `into<0` so `t=0`;
at `time=duration`, `back=0` so `t=0`; and `miloWalkState(plan,0).x=0`, so the offset is 0 at both
ends. `t` is a composition of continuous functions of `time`, and `miloWalkState(plan,·).x` is
continuous, so the offset is continuous. The abort sets `performT' = min(performT, walked)` with
`walked = t/scale`. If `performT ≤ walked` nothing changes. Otherwise the new visit time is
`time' = duration - t/scale`, for which `back' = t`, and since `t ≤ into` also `into' ≥ into ≥ t`,
so `t' = min(into', back') = t`: the offset is the same. (The test checks this to 1e-9.)

**P5 (CREW-21).** `stopReach` returns `stop = stopDistance` in its early cases, and otherwise
`max(stop, …)`. In every branch the result is therefore at least `stopDistance`. `CrewMotion.reach`
returns `stopReach/.022` while a gait exists, so the traffic's look-ahead in pixels is never shorter
than the walk's own stopping distance. (Continuity of the look-ahead is a different matter: CREW-23.)

**P6 (CREW-22).** In `advancePlanned`, a turn is created only when `this.turn` is null, `viewYaw`
is finite, and `turnsFirst(Δ, way to go, into a stair trip)` holds (`milo-gait.js`: too little room to come
round as he goes), with `left = turnSeconds(Δ)+turnSettle`; else the gait starts in the same tick, with `turn = Δ`. While it exists, each tick
subtracts `dt` and returns before any gait is created, so `x` does not change. It is cleared early
only if the wanted yaw moves by more than 0.05 rad, which requires the walk's direction or lane to
change. When `left ≤ 0` the code sets `viewYaw = yaw` itself; on the next pass `|Δ| = 0 ≤ turnFrom`,
so no second turn starts and the gait starts in the same tick, straight on. The number of ticks is
`⌈left/dt⌉`, so the turn ends within one tick of `turnSeconds(Δ)+turnSettle`.

**P7 (CREW-04, the size of a correction).** Inside `CrewMotion`, `x` is written in six places: the
constructor; `moveAlong` (the walk's own step); the stair trip's frames and its end (on the stair
tower, not a walk on a deck); the gait-end snap in `walkOn`, which runs only when
`|seg.x − x| ≤ CREW_GAIT.arrive` and then sets `x = seg.x`; and the standing snap in
`advancePlanned`, under the same guard and with no gait running. Since the review follow-up removed
`x = seg.x` from the replan waypoint, those two guarded snaps are the only writes during a walk on a
deck other than the step itself, and each moves `x` by exactly `|seg.x − x| ≤ 0.5 px`. Writes from
outside the class (`beginWakeUp`, the brain's lounge seating, the page's previews) are not walk
corrections and are covered by CREW-18. The argument says nothing about the sign of a snap; the
sign is the accepted counterexample below.

### Counterexamples: what was fixed and how

- **CREW-05** (survey: nearer end at 1.5 s → 2.17–2.22 m/s). Two causes in `milo-gait.js`. A
  one-step stop could be planned further than the hips' braking distance, so they sped up to get
  there; `stopSteps` now refuses that option (it takes one more step instead). And the step under
  way could be lengthened by 12 cm however soon the foot would land; the lengthening is now capped
  at `MILO_WALKER.surge` (0.1 m/s) times the time left to the landing. Over 12,000 sampled cases a
  nearer end now peaks at 1.73 m/s (pinned < 1.8); a walk left alone peaks at 1.51 m/s.
  **Accepted:** a farther end given while the feet are closing (the closing foot steps out again)
  still peaks at 1.85 m/s (pinned < 1.95). Refusing it would mean stopping and restarting from
  standing, a larger behaviour change than this task should make.
- **CREW-07.** `CrewHealth` was built without the brain's `random`, and the 2D base brain drew the
  idle delay and the play/social want from `Math.random`. The brain now passes `random` to its
  health and, when its random is not `Math.random`, redraws those two values from it. On the page
  (`random === Math.random`) the draws are exactly as before. Four study pages inject a constant
  random, and for them the fix is a deliberate behaviour change (see the review follow-up).
- **CREW-08.** An order during the harvest's wait (chat, a critical-health trip to the medical bed,
  a hatch repair) called `reserveForCrew` for another station, which cleared the robot's hand-over
  callback: the harvest waited for ever and the order was never run. `_go` no longer asks the
  robot while a harvest delivery is live; the order is deferred by `deferDeparture` and runs after
  the delivery.
- **CREW-13.** An early exit set `reach = 1 - release`, so the hand jumped from wherever it was
  (0.04 at 5.85 s, 0 for a seated start) to the ashtray. The extinguish now carries the reach from
  where it was to 1 over the same 0.55 s the reach-in uses; at the natural end (`reach` 1) the
  values are bit-identical to before.
- **CREW-15.** The bend drifted towards a robot's new work spot every tick while Milo was inside it,
  sliding a standing Milo sideways at up to 0.85 m/s. The drift (`robotBendDrift`) now runs after
  his own update and only in a tick in which he moved.
- **CREW-17.** Cabin holds (cat, Curtis, robot, hatch) could freeze an entered stair trip, which is
  the cat's own rule's opposite. `advanceCabinTraffic` now clears those holds on the stair tower;
  the stair traffic keeps holding him there.
- **CREW-18.** `beginWakeUp` moved Milo to the bunk without clearing a running gait, a turn, a stair
  registration or the lounge lane. It now clears all four. (Only the page's start calls it today.)
- **CREW-19.** A lounge-access errand given on a stair trip lost its access lane, and one given from
  another deck set the lane there (where a later errand would first walk to the lounge passage's
  x on the wrong deck). The access lane is now taken by a replan on the lounge's deck, and a
  non-access errand off deck 1 drops a stale flag. (Unreachable from the brain today.) The first
  version of this fix lost the lane again when jammed stairs sent such an errand to the ladder; see
  the review follow-up.
- **CREW-20.** A walk cancelled before its first foot left the floor kept its old `target`, so
  `remaining` reported the old distance after `done`. It now ends with `target = x`.
- **CREW-04 (waypoint).** Walking on through the lounge-exit replan waypoint, the root was put back
  onto the waypoint after the step had passed it (up to 0.89 px backwards within the tick). The
  route is now re-planned from where the step took him; see the review follow-up.

### Counterexamples accepted, and why

- **CREW-04.** When a walk ends, the root is put exactly on its end if the walker stopped within
  `CREW_GAIT.arrive` (0.5 px, 1.1 cm) of it. That correction is at most 0.5 px by its guard (P7),
  but it is not always forward: when Milo walks on through the lounge-exit waypoint into an end
  just beyond it, closer than his stopping distance, the walker stops a little past the end and the
  snap puts him back. 6,000 sampled walks on deck 1 show it in about one walk in 2,000, by up to
  0.45 px (1 cm); the base branch shows the same (up to 0.28 px in the same samples). Not snapping
  would leave him off the station by that much, and stopping at the waypoint first would add a
  visible stop-and-start, so the snap stays; the test pins it at 0.5 px and allows it only as the
  walk ends.
- **CREW-06.** Coming out of a stair trip in stride, a station that lies closer to the trip's end
  than the stopping distance (only the smoking station, from the galley or the console) is passed
  by up to 0.45 m; Milo stops, turns round and walks back. The test checks every
  station-to-station deck change with the production stairs: all arrive exactly, the overshoot is
  pinned at 0.5 m and at most four pairs overshoot. A fix belongs to the stair planner's choice of
  exit (`stair-traffic.js`, outside this area) or needs a backward step primitive.
- **CREW-16.** The survey's proof was wrong. When the robot stands within the room a first step
  takes (0.6 m ahead), a standing Milo's look-ahead reaches past it, so he is not "approaching" and
  starts; one tick later his walk's own look-ahead is short, he is blocked and halts before lifting
  a foot, and `robotWait` restarts from zero every other tick. His patience never runs out (the
  pinned test shows 30 s without moving). A fix that keeps the count was tried: it let Milo walk
  through a waiting robot at 3.5 cm in the whole-cabin soak, a new close approach, so it was
  reverted. In the cabin the robot's own give-way (`droid-routine.js`, `crewWait`, 10 s or 1.5 s)
  ends the standoff: the soak's longest standstill is 27.5 s.
- **CREW-23 (new).** While a walk gets going again after a hold, a footfall can make the stopping
  distance (and so the look-ahead) step forward by up to 0.18 m in one tick (sampled over 3,000
  routes with holds), so a hold can come late by that much. It is pinned at 0.2 m. Obstacle
  clearances are 0.5 m and more.

### Found outside this area (not changed)

- The traffic body of a seated or rising Milo in the lounge is his aisle-lane position
  (`main.js` `crewDepth` only corrects the smoking depth), so Curtis walking the lane in front of
  the table registers as within a few millimetres of Milo: every Milo–Curtis "close approach" in the
  soaks is this case (Milo `performing` or `leavingLounge` at the lounge). The same holds for the
  plant shelf, hatch repair and bathroom depths. STAIR-18 generalised to every station action would
  fail; the fix is in `main.js`.
- Curtis waits up to 62 s in one of 64 soak runs (seed 14), on the base branch as well.

### Review follow-up

An independent review found four problems in the first version of this work. Each was reproduced
before it was acted on.

1. **CREW-19, the stair-to-ladder fallback lost the access lane (real, fixed).** The first fix
   queued `[...planRoute(target).slice(0,-1), replan]` for a lounge-access errand from another
   deck, but `stairsFallback` replaced the whole queue with `planRoute(target,{ladder:true})`, so
   the replan that takes the lane was dropped. The reviewer's script showed all 26 stair routes
   arriving with `loungeTableAccess=false`. Both now build their route with one method,
   `routeTo(target, options)`, which ends a lounge-access errand from another deck with the replan
   whatever the way (stairs or ladder); all 26 routes now arrive on the lane. The CREW-19 property
   now also jams the stairs: someone stands at the entrance from a generated moment on (the check
   while walking up, and the check before stepping on), or the stair traffic gives up near the
   entrance once entered (`stuck`). Putting the old `stairsFallback` back fails it in both modes.
   The statement "unreachable from the brain today" still holds for the errand itself.
2. **CREW-07, the want draw was not covered (real, test added).** The 240 s brain traces never
   idle the 30 s the 2D base brain waits before it asks for company. A second CREW-07 test keeps a
   contented Milo idle for 170 s (about three wants), runs it under two different `Math.random`
   seeds, and requires the same wants at the same times; across its seeds both `play` and `social`
   must occur, and the idle delay after `_toIdle` must not depend on `Math.random`. Renaming the
   `_setWant` override or the `_toIdle` override each makes it fail.
3. **CREW-07 changes study pages that inject a constant random (real; kept as a deliberate
   change).** `studies/cabin/study.js` passes `()=>.5`; `studies/pov/study.js`,
   `studies/pov/windows.js` and `studies/milo/mirror-study.js` pass `()=>.9`. Their brains now draw
   the incident time, the illness roll, the idle delay and the play/social want from that constant
   (`()=>.5`: first incident at 2,700 s, idle delay 2.60 s, want `social`; `()=>.9`: 3,420 s,
   3.56 s, `social`, and a roll of 0.9 never starts an illness). Only the POV study steps its brain
   (`brain.update` is called in `main.js` and `studies/pov/study.js` only), so the cabin, windows
   and mirror studies show no difference: their brains are built and drawn, never advanced, and
   nothing reads those values without an update. On the POV study the differences are a constant
   idle delay (it was 1.4–3.8 s), a call for company that is always `social` (the two kinds differ
   only when someone answers the call, which that page cannot do), and, after 57 minutes, no
   illness where there was a 35 % chance of a fever. That page already took its leisure and smoking
   choices from the same constant, so it now gets the reproducibility the fix is for. Keeping the
   old draws there would need a second random option only for study pages. The earlier report's
   "page behaviour is unchanged" held only for `main.js`.
4. **CREW-04, the snap's sign was not asserted (real; it also hid a defect).** Asserting the sign
   found what the reviewer's measurement (gait ends only) could not: at the lounge-exit replan
   waypoint the root was put back onto the waypoint after the step had already passed it, up to
   0.89 px backwards in 196 of 600 sampled walks, with the walk going on. The net move of that tick
   stayed forward, so the per-tick monotonicity check could not see it. The waypoint no longer
   snaps: the route is re-planned from where the step took him, a fraction of a step past it,
   where both lanes have the same depth. The arrival snap at a walk's end can still go back by up to
   0.5 px (seen up to 0.45 px, on the base too); that is now stated and pinned (see CREW-04 above).
   The test measures each correction on its own, signed along the walk's last move, and allows a
   backward one only as the walk ends; putting the waypoint snap back fails it.

### Whole-cabin soak

Script: `crew-soak.mjs` (below; production wiring as `main.js`: CabinStairs
({right:true}), CrewMotion({planned:true}), CurtisRoutine({planned:true}), CatRoutine(care,
{turns:true,mouseChase:true}), DroidRoutine, CabinBrain, 60 Hz). 30 minutes × 16 seeds (3, 5, 7, 8,
10–14, 23, 25, 29, 36, 39, 41, 47) plus 48 more seeds (100–147), on the base and on this branch:

| Run | Milo longest wait | Milo longest standstill | close approaches |
|---|---|---|---|
| base, 16 seeds | 26.9 s | 26.7 s | 8 |
| this branch, 16 seeds | 26.9 s | 26.7 s | 6 |
| base, 48 seeds | 27.5 s | 27.3 s | 16 |
| this branch, 48 seeds | 27.5 s | 27.2 s | 13 |
| after the review follow-up, 16 seeds | 26.9 s | 26.7 s | 6 |

After the review follow-up the 16 runs print exactly the same JSON lines as before it. A counting
copy of the script shows the lounge-exit waypoint walked through in 4 of the 16 runs (seeds 3, 10,
36 and 47, once each) and the stairs fallback in none, so the fallback change is covered by the
tests only. No Milo wait reaches 60 s. Every close approach on this branch is of a kind the base also has
(Milo–Curtis at the lounge, see above; Milo–robot while the robot crosses his lane; Milo–cat), and
the closest Milo–robot and Milo–cat distances are larger than on the base (0.24 m against 0.16 m,
0.08 m against 0.001 m). Individual events move in time because the walk's timing changed.

Run it as `node crew-soak.mjs "$PWD/src/obs" <seed> 30` from `obs/` (the module directory must be an
absolute path; it prints one JSON line per seed):

```js
// Whole-cabin soak in production configuration (obs/src/obs/main.js:58,386-388,470-484):
// CabinStairs({right:true}), CrewMotion({planned:true}), CurtisRoutine({planned:true}),
// CatRoutine(care,{turns:true,mouseChase:true}), DroidRoutine, CabinBrain, fixed 60 Hz step.
// usage: node crew-soak.mjs <obs/src/obs dir> <seed> [minutes]
// Prints one JSON line: the longest waits per agent and every close approach between bodies.
const R=process.argv[2].replace(/\/?$/,'/'),seed=+process.argv[3],minutes=+(process.argv[4]??30);
const {CrewMotion,Supplies,CatRoutine,advanceCabinTraffic,FLOORS}=await import(R+'state.js');
const {CurtisRoutine}=await import(R+'curtis-routine.js');
const {DroidRoutine}=await import(R+'droid-routine.js');
const {CabinBrain}=await import(R+'brain.js');
const {CabinStairs,cabinBodies}=await import(R+'stair-traffic.js');
const {worldActor}=await import(R+'curtis-traffic.js');
const {AirlockPassage}=await import(R+'airlock.js');
const {actorWalkway}=await import(R+'cabin-walkway.js');

let rng=seed;const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);Math.random=random;
const care=new Supplies(),stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true}),cat=new CatRoutine(care,{random,turns:true,mouseChase:true});
actor.stairs=stairs;cat.motion.stairs=stairs;
const timers=[];let elapsed=0;
const scene={time:{delayedCall(ms,cb){timers.push({at:elapsed+ms/1000,cb});}},sound:{add:()=>({play(){},once(){},destroy(){}})},obsUI:new Proxy({},{get:()=>()=>{}})};
const brain=new CabinBrain(scene,actor,{care,name:'MILO',random});
const crewDepth=a=>brain.smokingVisit?.pose?.depth??worldActor(a).z;
const droid=new DroidRoutine({care,brain,actor,cat});droid.stairs=stairs;brain.droidRoutine=droid;
const curtis=new CurtisRoutine({random,planned:true});curtis.ready=true;curtis.stairs=stairs;
stairs.bodies=cabinBodies({actor,droid,catMotion:cat.motion,curtis,crewDepth});
droid.visitor=curtis;cat.motion.visitor=curtis;brain.catRoutine=cat;
const airlock=new AirlockPassage();
brain.beginWakeUp({waitForActivation:true});brain.releaseOpeningSleep();
const bodies=stairs.bodies,dt=1/60,steps=minutes*3600;
const names=new Map([[actor,'milo'],[droid,'droid'],[cat.motion,'cat'],[curtis,'curtis']]);
const wait={milo:0,curtis:0,droid:0,cat:0,miloStill:0},longest={milo:0,curtis:0,droid:0,cat:0,miloStill:0},at={};
const close=new Map(),events=[];let minimum={d:Infinity};
let lastX=actor.x,lastY=actor.y,error=null;
for(let i=0;i<steps;i++){
  elapsed+=dt;
  // the view reports where Milo faces (view.js); without a view it faces his lane
  const w=actorWalkway(actor);if(!actor.turn)actor.viewYaw=w.yaw??actor.facing*Math.PI/2;
  try{
    stairs.update(dt);care.update(dt);airlock.update(dt,actor,brain.environment);
    curtis.update(dt,{actor,droid,cat,brain});
    actor.waitingForVisitor=curtis.blocksCrew(actor,dt);
    actor.waitingForDroid=droid.blocksCrew(actor,dt);advanceCabinTraffic(actor,cat,dt,droid);brain.update(dt);droid.update(dt);
    for(let k=timers.length-1;k>=0;k--)if(timers[k].at<=elapsed){const t=timers.splice(k,1)[0];t.cb();}
  }catch(e){error=`t=${elapsed.toFixed(1)} ${e.stack.split('\n').slice(0,4).join(' | ')}`;break;}
  const m=cat.motion;
  const holds={
    milo:actor.busy&&Boolean(actor.waitingForHatch||actor.waitingForCat||actor.waitingForDroid||actor.waitingForVisitor||actor.waitingForStairs||actor.stairWaiting),
    curtis:Boolean(curtis.active&&curtis.waiting),
    droid:Boolean(!droid.docked&&droid.waiting),
    cat:Boolean(m.waitingForCrew||m.waitingForDroid||m.stairWaiting||m.stairWait!=null),
  };
  const moved=actor.x!==lastX||actor.y!==lastY;lastX=actor.x;lastY=actor.y;
  holds.miloStill=actor.busy&&!moved&&!actor.turn&&!actor.climbing;
  for(const k of Object.keys(holds)){
    wait[k]=holds[k]?wait[k]+dt:0;
    if(wait[k]>longest[k]){longest[k]=wait[k];at[k]=+elapsed.toFixed(1);}
  }
  // close approaches: two bodies on one level nearer than a person's width (a cat: half that)
  const list=bodies();
  for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){
    const p=list[a],q=list[b];if(Math.abs(p.y-q.y)>1)continue;
    const d=Math.hypot(p.x-q.x,p.z-q.z),limit=p.small||q.small?.25:.4,key=names.get(p.agent)+'-'+names.get(q.agent);
    if(d<minimum.d&&!(p.small||q.small))minimum={d:+d.toFixed(3),key,t:+elapsed.toFixed(1)};
    const was=close.get(key)??false,now=d<limit;
    if(now&&!was)events.push({key,t:+elapsed.toFixed(1),d:+d.toFixed(3),milo:brain.state,curtis:curtis.step?.kind??null,droid:droid.step?.kind??null});
    if(now&&was){const e=events.findLast(e=>e.key===key);if(e&&d<e.d)e.d=+d.toFixed(3);}
    close.set(key,now);
  }
  if(![0,1,2].includes(actor.floor)){error='floor out of range';break;}
}
console.log(JSON.stringify({seed,minutes,error,longest:Object.fromEntries(Object.entries(longest).map(([k,v])=>[k,+v.toFixed(2)])),at,
  visits:curtis.visits,droidJobs:droid.completed,minimum,close:events}));
```
