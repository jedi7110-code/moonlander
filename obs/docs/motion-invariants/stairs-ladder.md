# Stairs and ladder: dead code, bug properties and invariants

Unit "stairs-ladder": `src/obs/stair-route.js`, `stair-traffic.js`, `stair-trip.js`, `stair-tower.js`,
`human-stair-gait.js`, `cat-stair-gait.js`, `droid-stair-pose.js`, `cabin-ladder.js`, `ladder-entry.js`,
`ladder-traffic.js`, `ladder-pose.js`, `ladder-hand-fit.js`, `cabin-walkway.js` and `studies/stairs/`.

Tests:

- `tests/obs-pbt-stairs-ladder.test.js`: traffic, footfall schedule and stair-study bugs (pure functions).
- `tests/obs-pbt-stairs-ladder-rigs.test.js`: bugs that need the Lucy and Milo rigs (cat gait, the
  trip blend, the ladder, the bandage).
- `tests/obs-pbt-stairs-ladder-crew.test.js`: the crew's walk into and away from the stairs
  (`MiloWalker`, `CrewMotion`, `MiloPoseBlend`). Three `todo` tests in it show residual
  counterexamples in files outside this unit (see "Residuals outside this unit").
- `tests/obs-invariants-stairs-ladder.test.js` and `tests/obs-invariants-stairs-ladder-schedules.test.js`:
  the invariants SL-xx.

All properties use `tests/support/property.js`. A failure prints the seed and the shrunk input; replay
it with `PBT_SEED=<seed> PBT_RUNS=1`, or widen a run with `PBT_RUNS=<n>`.

## (a) Deleted code

The deletion commit (`Remove dead stair and ladder code and merge duplicated helpers`) removed
2931 bytes from the unit's sources. The bug fixes added 1522 bytes back, mostly in `stair-traffic.js`,
and the explicit contract check added after review (`humanSchedule`, below) added 197 more, so the
unit is 1212 bytes smaller in all (207,406 to 206,194 bytes). Production and study output were checked to be identical
before and after the deletions. A snapshot script compared every trip frame and pace, the route and
contacts, the study traffic, a random `CabinStairs` simulation with bystanders, the droid feet and pose,
the crew stair samples and schedules, the trip walk counter, the cat stair samples and poses on both
towers, the walkway, the ladder poses over whole climbs and the built ship's static children. Only the
trip cache key changed (it lost its constant `:0.32` lane suffix). The study robot's feet were compared
separately over 6836 poses and were identical.

| Item | File | Bytes | Why it was dead |
|---|---|---|---|
| `STAIRS.risers`, `STAIRS.headroom` | stair-route.js | ~25 | never read (the riser count is the literal 20 / 10) |
| `HUMAN_EXIT.*.run` | stair-route.js | ~13 | `humanExitPoint` reads `length` and `cross` only |
| `stairFoot` options `forward`, `phase`, `lane` | stair-route.js | ~30 | set only by the study's cat branch, which was itself dead (below); the lane is `STAIR_LANE` |
| cat branches of the study robot's `agentFeet` (now `robotFeet`) | studies/stairs/poses.js | 368 | `agentFeet` was only called by `poseRobot` (study.js calls it for the robot only); the cat uses `poseCatStairs` |
| `stairTrip` option `lane`, `flights[i].direction`, exports `laneFrame`, `STAIR_LANE`, `RIGHT_TOWER_FLOORS` | stair-trip.js | ~70 | every caller passes only `fromZ`/`toZ`; `trip.direction` is read instead; no importer |
| `CabinStairs.count` | stair-traffic.js | 45 | tests only; they now read `walkers.size` |
| `blocksBystander(..., small)` and its shrink arithmetic | stair-traffic.js | ~120 | every caller passes four arguments (the cat never asks) |
| `cabinBodies` default `crewDepth` | stair-traffic.js | 16 | main.js always passes one; the one test now does too |
| `DECKS` literal | stair-traffic.js | (merged) | now derived from `CABIN_FLOOR_Y`, so the crossings cannot drift from the decks (SL-08) |
| `buildSchedule` branch for a non-stop path without a walk | human-stair-gait.js | 153 | study paths always stop; trip paths always carry a walk. `humanSchedule` (and so the exported `sampleHumanPath`) now throws a `TypeError` for a cabin trip without its walk (197 bytes back, with its comment), instead of failing inside the schedule; no caller does this |
| `poseHumanSample` option `skipAnimate` | human-stair-gait.js | 40 | never passed |
| `soleExtremes` | human-stair-gait.js | 324 | test helper, moved into `obs-human-stair-gait.test.js` |
| exports `travelFrame`, `laneFrame`, `studyPath`, `poseHumanPath`, `groundAt` | human-stair-gait.js | ~40 | no importer |
| `flightByStart` maps | human/cat-stair-gait.js | ~110 | the trips' and study paths' flight entries are now the shared flight objects |
| `nearestFlight` and `flightGap` | cat-stair-gait.js | 219 | tests only; a local helper in the test |
| `sampleCatStairs` | cat-stair-gait.js | 296 | tests only; the test calls `sampleCatPath(root, catStudyPath(d), travel)` |
| `CAT_STAIR_GAIT.tread`, `leg.clipDuty`, `table.windows`, unused `userData` alias | cat-stair-gait.js | ~120 | written, never read |
| exports `catFrame`, `catPathPhase` | cat-stair-gait.js | ~15 | no importer |
| `droidStairPose` field `feetWorld`, the `cabinFeet` null fallback, export `DROID_STAIR_GAIT` | droid-stair-pose.js | ~50 | never read; droid-service.js always passes cabin feet |
| `placeLandingFoot` defaults and `entry?.` guards, export `ladderTimeAtHeight` | cabin-ladder.js | 55 | its one caller always passes the foot yaw and the entry |
| export `ladderHeight` | ladder-traffic.js | 7 | no importer |
| `LOUNGE_TABLE_PASSAGE.depth` recomputed inline | cabin-walkway.js | 13 | now read from the constant |
| `RIGHT_STAIR_TOWER`, `towerLevels().wallTop`, the `levels=3` default, export `guardedTubeLight`, a stray comment | stair-tower.js | ~200 | never read / duplicate value / no importer |

Duplicates merged into one function or table:

| Merged | Into | Bytes |
|---|---|---|
| `openStairTowerWall` and `openRightStairTowerWall` (the same five predicates, mirrored) | `openTowerWall(staticRoot, side, maxY)` in stair-tower.js | ~870 |
| `stairFoot` (study robot) and `droidStairFeet` (cabin droid): the same alternating step | `alternatingFoot` in stair-route.js | ~270 |
| four copies of the flight table, two of `treadHeight` and `flightX` | `STAIR_FLIGHTS`, `treadHeight`, `flightX` in stair-route.js | ~350 |
| six definitions of the 0.32 m lane | `STAIR_LANE` in stair-route.js | (small) |

Not deleted:

| Item | Reason |
|---|---|
| `CabinStairs` option `quickest` | the only seam tests have to keep routines off the ladder; removing it saves ~60 bytes and forces 39 test constructions onto monkey-patching |
| `CabinStairs` option `right` (default false) | production uses `right:true` (main.js:58); the default serves 27 test constructions whose expectations use the left tower only |
| `applyLadderEntry` return payload (`feet`, `reachError`) | the observability hook of the leg-length and planted-foot tests; deleting it removes coverage |
| `root.userData.stairRequests` (cat) | the per-paw reach errors before the blend: the limb-length test and CATSTAIR-03/05 read them; recomputing them afterwards measures something else |
| `ladderPose` option `easing:false` | the Milo study's before/after switch uses it |

## (b) Bugs and their properties

"Mutation-checked": the old bug, or a mutation equivalent to it, was put back temporarily and the
property failed; then the code was restored.

| Bug | Test | Mutation-checked |
|---|---|---|
| MB-01 | rigs: `bug: MB-01 - after any cabin walk, on either tower, the walk clip enters a trip in step and keeps running forward` | yes (no wrap of the entry offset) |
| MB-13 | crew: `bug: MB-13 - a walk retargeted farther under way gets there no later than a fresh walk ...`; crew: `bug: MB-13, WALK-01 - from anywhere on a deck to anywhere on another, the crew never turns back before a stair trip ...` | yes for the first (retarget keeps the old pace); no for the second |
| MB-24 | rigs: `bug: MB-24 - under any sequence of retargets mid-climb, the pose bounds keep the height between them ...` | yes (no reversal branch in `updateCabinClimb`) |
| MB-27 | rigs: `bug: MB-27, LADDER-01 - from any heading, boots turn the short way, no sole goes into a deck slab and no hand outruns its arm` | yes (boot yaw blended the long way) |
| MB-36 | rigs: `bug: MB-36 - on the ladder at any height and heading, and back in the cabin, the bandage stays on the forearm` | yes (bandage not refitted after the first fit) |
| CATSTAIR-01 | rigs: `bug: CATSTAIR-01 - on the stairs the trunk pitches no more than 42 deg and every standing paw stands on a tread top` | yes (trunk pitch x1.45) |
| CATSTAIR-02 | rigs: `bug: CATSTAIR-02 - a swinging paw target moves at most 10 m per metre of route` | yes (`stepTime` 0.06) |
| CATSTAIR-03 | rigs: `bug: CATSTAIR-03 - a standing paw is within 1.5 cm of its tread until 70% of its stance and within 7.5 cm until it lifts` | yes (the trunk's pull cut off at mid-stance) |
| CATSTAIR-04 | rigs: `bug: CATSTAIR-04 - the gait keeps one cycle per tread on a flight and per cabin stride on the floor, measured on the ground actually walked` | yes (cadence from route speed) |
| CATSTAIR-05 | rigs: `bug: CATSTAIR-05 - at every blend weight the paw stays on its leg, and the trunk pitches no faster than 170 deg/s` | yes (visible paw from the pose captured before the trunk moved) |
| HSTAIR-01 | pbt: `bug: HSTAIR-01 - on the stair study the pelvis rises and falls no faster than 0.7 m/s and no sole goes into a tread` | yes (pelvis jumps a riser at contact) |
| HSTAIR-02 | pbt: `bug: HSTAIR-02 - walked at any frame rate from anywhere on the route, the pelvis never changes speed faster than 4 m/s^2 ...` | yes (the crew exit path replaced by the route) |
| HSTAIR-03 | pbt: `bug: HSTAIR-03 - the boots never cut into each other and turn no more than 45 deg from the hips` | yes (same mutation) |
| HSTAIR-04 | pbt: `bug: HSTAIR-04 - along the route and the walk-off a standing leg reaches its foot and a swinging one falls at most 3.5 cm short` | yes (the last footfall 0.3 m further ahead) |
| STAIR-03 | rigs: `bug: STAIR-03 - Milo walks into, over and out of any trip at any health speed without a jump in any limb` | yes (hard switch between the cabin and stair walks) |
| STAIR-04 | pbt: `bug: STAIR-04 - the footfall schedule builds for every speed, arrival phase, trip and mirror ...` | yes (the arriving cabin footfall not dropped when it has no room) |
| STAIR-05 | pbt: `bug: STAIR-05, SL-15 - trip schedules depend only on their inputs ... and only the last 48 are kept` | yes (no eviction; key rounded to 3 decimals; a cache of 32, 47 or 49 instead of 48). The cache part makes 47 and then 48 other schedules with speeds distinct from each other and from the kept one, so it pins the size of 48 exactly (an earlier version reused the kept speed 0.8 by accident and passed for any size from 31 to 48) |
| STAIR-06 | not covered | - |
| STAIR-07 | pbt: `bug: STAIR-07 - in random traffic a deck crossing holds a walker no longer than crossingLimit, and never again before it is in the crossing`; pbt: `bug: STAIR-07 - a walker coming to a deck crossing that someone of another stream stands or walks in waits there at most crossingLimit, without creeping` | yes (no crossingLimit; counter reset on release = creeping) |
| STAIR-13 | pbt: `bug: STAIR-13 - two walkers on trips at the same height never come closer than 0.4 m ...`; pbt: `bug: STAIR-13 - a walker leaving the stairs does not pass through one held in its first metre at the entrance ...` | yes (no turn-back clause in the yield rule) |
| STAIR-15 | pbt: `bug: STAIR-15, SL-25 - a trip walker and someone who asks to pass stay 0.4 m apart, and a walker never steps closer than its spacing to anyone ...` | yes (walkers ignore bystanders) |
| STAIR-16 | pbt: `bug: STAIR-16 - a bystander crossing or passing a straight stretch of a trip and the walker on it never hold each other` | yes (no corridor rule and no "in the way" rule) |
| STAIR-17 | pbt: `bug: STAIR-17 - one setting off from the aisle waits for a walker coming the other way along the middle landing ...`; cabin replay of soak seed 73 | yes (without the rule for walkers that have not yet set off, the pbt and the seed 73 replay fail) |
| STAIR-18 | pbt: `bug: STAIR-18 - a bystander stopped at the edge of a walker's way stays there while the walker goes by ...` (120-min soak seed 25: the droid leaving its dock and Milo off the top of the left stairs, 0.187 m) | yes (the way measured at its samples, not its segments: 0.022 m) |
| STAIR-19 | pbt: `bug: STAIR-19 - after a pause of at least 0.25 s without being held, a new hold gets the whole limit ...` | yes (both stale counters) |
| STAIR-23 | crew: `bug: STAIR-23 - giving the stairs up for the ladder in the first half metre never moves the crew by 4 cm or more in a tick`, and `... anywhere in the first metre (T.turnBack) ...` (the residual, fixed in round 2) | yes (round 2) |
| SEAM-06 | crew: `bug: SEAM-06 - any joint swapped faster than a person can move is taken up over 0.28-0.75 s within its part limit ...` | yes (blend off) |
| WALK-01 | crew: `bug: WALK-01 - an open walk of any length ends where it was asked to, within 3 cm, at any frame rate` | yes (the open end moved to the planted footfall) |
| WALK-04 | crew: `bug: WALK-04 - setting off on a stair trip from standing anywhere on the cabin side of its entrance ...`; `todo` test for the residual | yes (no stair run-in) |
| WALK-05 | crew: `bug: WALK-05 - a walk stopped at any moment stays under 1.6 m/s ...`; `todo` test for the residual | no |
| LADDER-01 | rigs: `bug: MB-27, LADDER-01 - ...`; rigs: `bug: LADDER-01 - between the deck transfers the body only moves in the climbing direction` | yes (a 6 cm weight shift: the body dips) |
| SL-01, SL-15, SL-24, SL-25 | found here, fixed; see (c) | yes |

STAIR-06 (the planted boot skating in the cabin-walk blend zone before a trip) is not covered. A
stance-slide property needs to know which boot the motion-capture walk has planted, and
`applyMocapWalk` does not expose stance. The catalogue also records this bug as only partly fixed:
a residual of about 0.2 m remains at the sharp entrance turn.

### Residuals outside this unit (counterexamples, not fixed here)

These were found by generalising the original examples. The code that would need to change is in
`milo-gait.js` and `state.js`, which are outside this unit, so the properties are kept as `todo`
tests in `obs-pbt-stairs-ladder-crew.test.js`. They run with every test run and report a failure
without failing the suite.

- STAIR-23 (fixed in round 2, after the units were merged): a crew walker that got stuck later
  than about 0.55 m into a trip, at most 1 m in (`T.turnBack`), and gave up for the ladder stepped
  sideways back onto its aisle lane in one tick: 0.05 m at 0.6 m in, 0.16 m at 0.8 m and 0.28 m at
  0.95 m. The whole-cabin soak found the same jump (seed 1, 120 min, t=4853.683 s: 0.097 m).
  `CrewMotion.stairStep` now steps back along the entry stretch at half walking speed, still a
  stair walker, until the trip frame is on the aisle line (`inAisle`) or back where it joined the
  trip, and only then gives up. The property is no longer `todo`; with the step-back removed it
  fails again (0.0404 m in a tick).
- WALK-04: starting up to 0.6 m beyond the entrance, the walk back to it, the turn and the start of
  the trip change the root speed by up to 0.32 m/s in a tick. For example, pair 0 -> 2, offset
  +0.50 m, destination x 594.
- WALK-05: a single nearer end mid-walk, or a sequence of retargets and resumes, still reaches
  1.6-2.2 m/s and changes speed by up to 0.42 m/s in a tick, also at the production step of 1/60 s.
  For example, distance 0.754 m, retargeted to 8.616 m at 0.137 s and to 0.429 m at 5.067 s.
- The trip's end, observed while measuring WALK-04: when the destination lies behind the trip's way
  out, the root speed dips from 1.19 m/s to 0.95 m/s and back over two ticks where the trip hands
  back to the cabin walk. There is no test for this.

## (c) Invariants

Status meanings: PROVED, a written argument that holds for all inputs; EXHAUSTIVE, checked over a
complete finite domain; PROPERTY-TESTED, randomised evidence only; COUNTEREXAMPLE-FIXED, a defect
fixed at its root with a regression property; COUNTEREXAMPLE-ACCEPTED, a counterexample that is kept
on purpose, with its bound pinned in a test.

| Id | Statement | Status | Test / proof |
|---|---|---|---|
| SL-01 | A walker held on the stairs by someone who never moves still walks its trip: after `T.patience` it walks on at its own pace. | COUNTEREXAMPLE-FIXED | pbt `bug: SL-01 ...`; inv `SL-01, SL-05 ...`; proof below |
| SL-02 | Walkers of different streams are never in one deck crossing together. | COUNTEREXAMPLE-ACCEPTED | inv `SL-02 ...` |
| SL-03 | The droid steps one tread per foot placement, its feet alternating. | COUNTEREXAMPLE-ACCEPTED | inv `SL-03 ...` |
| SL-04 | A walker on a trip never comes closer than `T.body.space` to a bystander. | COUNTEREXAMPLE-ACCEPTED | inv `SL-04 ...` |
| SL-05 | No ring of walkers holding each other lasts: the earliest goes on after `T.yieldAfter`, or a later one inside its turn-back zone gives up. | PROPERTY-TESTED | inv `SL-01, SL-05 ...`; pbt `bug: STAIR-13 ...` (both); proof of the complement below |
| SL-06 | `advance` returns 0 <= travel <= max(0, want), so `t` never decreases and moves by at most `want`. | PROVED | inv `SL-06 ...`; proof below |
| SL-07 | `trip.frame(t)` is continuous, moves at most (R+lane)/R = 1.337 m per metre of travel, turns at most 2 rad per metre (0.5 m connector arcs), and meets the deck heights exactly. | PROPERTY-TESTED (the joins EXHAUSTIVE) | inv `SL-07 ...` |
| SL-08 | `CABIN_FLOOR_Y` = [2D, D, 0] with D = 20 risers, which the route, the trips and the deck crossings assume. | PROVED | inv `SL-08 ...`; proof below |
| SL-09 | `stairTrip` accepts exactly the six ordered pairs of distinct floors in {0,1,2}, and the right tower exactly 1 <-> 2. | EXHAUSTIVE | inv `SL-09 ...` |
| SL-10 | On the flights, the up and down lanes are lines along x whose z values differ by at least 2 x 0.32 = 0.64 m, more than the 0.42 m lane width, so `blockers` never pairs two opposite walkers who are both on flights. (An earlier version of this record claimed this for the whole stair route. That is false on the turn landings: see SL-29.) | PROVED | inv `SL-10 ...`; proof below |
| SL-11 | The crew exit path has non-negative straights and joins the route lane at both ends. | PROVED | inv `SL-11 ...`; proof below |
| SL-12 | The cat's study lane on the upper exit curve keeps a turning radius at least half the cat's body length. | COUNTEREXAMPLE-ACCEPTED | inv `SL-12 ...` |
| SL-13 | The cat's gait phase table strictly increases with travel. | PROPERTY-TESTED | inv `SL-13 ...` |
| SL-14 | For every reachable trip, health speed and arrival phase, the crew's footfalls are strictly later and strictly alternate. | EXHAUSTIVE | schedules `SL-14 ...` (both); proof of the mirror below |
| SL-15 | A trip's walk counter is a pure function of (trip, t, arrival). | COUNTEREXAMPLE-FIXED | pbt `bug: STAIR-05, SL-15 ...` |
| SL-16 | `ladderPathsConflict` is symmetric, true for a missing path, and monotone in both sweeps. | PROVED | inv `SL-16 ...`; proof below |
| SL-17 | After `updateCabinClimb` the pose bounds are at least two transfers apart. | COUNTEREXAMPLE-ACCEPTED | inv `SL-17 ...` |
| SL-18 | The ladder pose branches (entry, upward arrival, descending landing, climb) are mutually exclusive and cover every height. | PROVED | inv `SL-18 ...` (calls `applyCabinLadder`); proof below |
| SL-19 | The well-deck predicates agree: a deck is above the bottom one exactly when its approach depth is in the well stance. | PROVED | inv `SL-19 ...`; proof below |
| SL-20 | `crewWalkway` is continuous with a continuous slope (C1) in x, and its heading never jumps, including where the yaw is dropped beyond 1.90 m. | PROPERTY-TESTED | inv `SL-20 ...` |
| SL-21 | Every trip stays between the deck's back and front and at least 0.38 m inside the tower lining, with the boots set out. | PROPERTY-TESTED | inv `SL-21 ...` |
| SL-22 | The droid's feet, its root height and its hand-over weight are continuous in travel. | PROVED | inv `SL-22 ...`; proof below |
| SL-23 | Traffic is deterministic given the sequence of calls. | PROVED | inv `SL-23 ...`; proof below |
| SL-24 | The yield rule never lets a walker through a later walker that stopped for a reason other than this walker (found here). | COUNTEREXAMPLE-FIXED | pbt `bug: SL-24 ...`; pbt `bug: STAIR-13 - two walkers ...` |
| SL-25 | A walker on a trip never stops inside the distance that someone asking to pass keeps from it (found here). | COUNTEREXAMPLE-FIXED | pbt `bug: STAIR-15, SL-25 ...` |
| SL-26 | A trip walker and someone crossing its way never hold each other (found here). | COUNTEREXAMPLE-ACCEPTED | inv `SL-26 ...`; pbt `bug: STAIR-16 ...` |
| SL-27 | A standing cat paw stays on its tread for its whole stance (CATSTAIR-03 as stated). | COUNTEREXAMPLE-ACCEPTED | rigs `bug: CATSTAIR-03 ...` |
| SL-28 | The cat's trunk pitch changes by at most about 60 deg/s (CATSTAIR-05 as stated). | COUNTEREXAMPLE-ACCEPTED | rigs `bug: CATSTAIR-05 ...` |
| SL-29 | Opposite-direction walkers on the stair route never hold each other (found by review). | COUNTEREXAMPLE-ACCEPTED | inv `SL-29 ...` |

### Fixed counterexamples

**SL-01.** The counterexample: on `stairTrip(2,1)`, a walker E at t = 4.0, with walker L entered later at
t = 5.2 and never advancing, moved 11 mm every 20 s. After `T.patience` E is impatient and moves one
step, `advance` sets `waiting` back to 0 (it moved), and the next frame E is held again for another
20 s. A walker that stands for good is a real case: the crew keeps its stair walker registered while
`advanceCabinTraffic` holds it. Fix: `advance` now latches the escape (`walker.pushing`). It stays
impatient as long as one of the rules it overrides (a crossing in use, a walker ahead in its lane, a
bystander) would still have held it, and the latch is cleared on the first step that nothing would
have held. The latch only follows an escape that has already started, so it never adds a hold and
cannot create a ring. The 16-seed, 30-minute cabin soak produced identical traces, because the
patience escape never fires there. In random traffic, no walker that wants to move stands longer
than `T.patience` (inv `SL-01, SL-05`).

**SL-15.** The schedule cache key used `speed.toFixed(3)`, but each schedule was built with the exact
speed of whichever call came first. Two calls with speeds 0.8104 and 0.8096 therefore shared a
schedule, and the walk counter at t = 12.40 differed by 6.8e-4 m depending on call history. Fix:
`humanSchedule` keys walk schedules on exactly what `buildSchedule` reads: the path key and the
walk's speed, entry and mirror. Production passes the same exact speed for a whole trip, so its
output is unchanged. This was checked with the golden snapshot: every `humanTripDistance`,
`humanTripStride` and `humanTripWeight` value was identical. Cache sharing between speeds that differ
only below 1e-3 m/s is gone, and the LRU of 48 still bounds memory.

**SL-24.** The yield rule lets a walker that has entered the stairs earlier go on through one that
entered later, once the later one has stopped (`waiting >= T.yieldAfter`). The rule exists to break
rings. In a queue it also fired when the later walker had stopped behind a third walker standing in
the lane. The earliest walker then walked through it and came to stand on exactly the same spot,
0.00 m apart (crew on 2>0 at t = 14.57 and crew on 1>0 at t = 2.17, with a third crew paused ahead).
Fix: the rule now applies only when the stopped walker actually waits for this walker, either
directly or through others who have stopped (`CabinStairs.holds`). That waiting is found in the
stopped walker's lane blockers, judged for the step it last asked to take, and at a deck crossing
whose users include this walker. Two-walker and longer rings on landings are still broken after
`T.yieldAfter`, so the ring tests and STAIR-13 pass. Where a walker stops for an outside reason, such
as a walker standing for good or a hold by the cabin, others now wait for it up to `T.patience`
instead of walking through it after 0.5 s. One existing test assertion changed because of this; see
"Changed assertions". Evidence: the long cabin simulations (`obs-curtis-walk`,
`obs-curtis-cabin-traffic`, `obs-traffic`, the stair tests) pass. The 16 x 30-minute production soak
gives traces identical to the base. In 300 random traffic runs (120 s each, pauses up to 30 s) the
base and the fixed code both completed 1062 of 1073 trips, with the same worst stand of 20.01 s.

**SL-25.** A cat walking a trip stopped at `T.body.cat` (0.38 m) from anyone. Someone who asks to pass
keeps `T.body.brush` (0.40 m) from a walker on a trip while it is in that walker's way. Once the cat
had stopped at 0.38 m, that person could not take another step toward the cat, the cat could not
step either, and both stood for `T.body.limit` (10 s). Random traffic produced 599 frames of such
mutual holds in 80 runs. Fix: a walker of any kind keeps `T.body.space` from people who ask to
pass, and `T.body.cat` only from a small body (the cat, which never asks). After the fix, random
traffic shows no mutual hold, and asking bystanders stay at least 0.40 m from walkers.

### Accepted counterexamples

**SL-02.** Every trip starts inside its own deck's crossing band (|x| between 11.6 and 13.45 m, with the
start at x = -11.9). For such a walker `here === ahead`, so the crossing rule never applies to it, and
it can share a crossing with a walker of another stream from its first step. For example, A on
`stairTrip(2,0)` at t = 11.5 in crossing -1:1, while C enters `stairTrip(1,0)` there. Making the rule
apply at the start would add holds at the entrances, where `stuck` and give-up decisions already act,
and the lane blockers keep such pairs apart: in random runs, walkers at the same height stay at
least 0.4 m apart (pbt `STAIR-13`). What the code does guarantee is pinned by inv `SL-02`: a walker that steps into a crossing
from outside while another stream uses it has waited there `T.crossing` first, or is impatient. The
test also pins the exception, that every trip starts inside its own crossing.

One part of the start is now covered (STAIR-17, 2026-12-02). On the middle deck the up and the down
ways into the stairs, and out of them, run head-on along one landing line (x = -12.8). A walker that
has not yet taken a step of its trip (`CabinStairs.unstarted`) waits for anyone in its crossing going
the other way, entering or leaving; of two setting off at once the earlier goes. While that one is
moving, the wait does not count toward `stuck`; once it has stopped (for this walker, perhaps) the
usual give-up applies. Roles in a crossing also carry the direction now (`enter1` and `enter-1` are
different streams), which only changes the middle deck, the one deck with both directions.

**SL-03.** `DROID_STAIR_GAIT.cycle` (0.65 m of route) is a little shorter than two treads along the slope
(2 x 3.113/9 = 0.692 m). A foot therefore mostly advances two treads, and now and then one, onto the
tread the other foot is on. Over all trips, successive plants of one foot climb 0, 1 or 2 risers
(411 / 166 / 397 plants). Changing the cadence on the flights would need phase integration and would
change the droid's look, so the module's header comment was corrected instead. Inv `SL-03` pins that
a foot never climbs more than two risers in one placement.

**SL-04.** Behaviour by design ("for at most `limit` seconds: standing work can take longer than anyone
should wait"). Inv `SL-04` pins that the walker stays at least `T.body.space` away until
`T.body.limit` has run out, and then walks on past.

**SL-12.** Study only: cabin trips do not use `walkPoint`. Going up, the cat's lane offset of the exit
Bezier pinches to about a 0.1 m turning radius, and progress along it drops to 0.089 m per metre of
route. Inv `SL-12` pins that the lane always moves forward by at least 0.08 m per metre in both
directions.

**SL-17.** The only degenerate case found over the exhaustive domain (6 deck pairs x 6 heights x
3 retarget decks) is a climb that has not left its departure deck (height exactly at it) being sent
back to that deck. Then `startHeight === endHeight`. The cabin never produces it: `planRoute` queues
no climb when Milo is already at the target floor, so the view passes no route. If it were passed,
`applyCabinLadder` shows the rest pose (weight 0). Inv `SL-17` pins both the exact characterisation
and the rest pose.

**SL-26.** On curved connectors, someone crossing the way of a trip walker can still end up holding
it while being held by it. The way ahead sweeps sideways as the walker turns, so a bystander held at
the edge of the corridor becomes "in the way" and walks on to clear it toward the walker. With the
adversarial crossings of the test this happened in about 0.7 % of runs, and as often on the base
code. Resolving it needs one of the two to give way, which the 1-D path model cannot express without
new rules. The limit ends it; inv `SL-26` pins that a mutual hold never outlasts
`T.body.limit + 2 dt`. On straight stretches, at any crossing angle and for head-on passes beside the
way, there is no mutual hold (pbt `STAIR-16`).

**SL-27 (CATSTAIR-03 as stated).** Going up, standing paws late in their stance miss their tread by up
to 6.9 cm: 156 of 4131 standing-paw frames are over 2 cm, all at stance 0.7 or later. The trunk's pull
fades toward lift-off by design ("the paw rolls onto its toes instead of dragging the body down"),
and the existing test checks only stance < 0.5. The original bug was 9.1 cm, and 419 of 6578 frames
over 2 cm. The rigs test pins less than 1.5 cm up to 70 % of the stance and less than 7.5 cm to
lift-off.

**SL-28 (CATSTAIR-05 as stated).** At the study speed the trunk's pitch changes by up to 136 deg/s at
the top of a flight going up and 157 deg/s going down. The original bug was about 206 deg/s; the
catalogue's 60 deg/s is not met. The rigs test pins 170 deg/s. Both SL-27 and SL-28 would need a
retuned trunk model in `cat-stair-gait.js`, which is too large a change for this pass.

**SL-29 (found by review).** The turn landings between the flights are flat semicircles, so two
walkers on them are at the same height and the height skip in `blockers` (`|dy| > 0.05`) does not
apply. Their heading turns along the arc, so a walker in the other lane can be less than 0.42 m from
the line ahead of a walker and less than 1.0 m along it. `blockers` then pairs them, and the walker
waits. Example: an up walker on `stairTrip(2,0)` at route position 4.56 and a down walker on
`stairTrip(0,2)` at 5.14, both at height 1.696 m, 0.84 m apart. The down walker is held
(`advance` gives travel 0). The base code behaves the same. On a 3 cm grid of all positions of both
walkers on the route, every such pair has at least one walker on a turn (never two on flights, as
SL-10 proves), and their centres are at least 0.836 m apart. When two walkers meet on the turns and
both keep walking, the one held stands while the other walks past, never longer than 2.68 s on a
grid of 25,600 starting pairs. In these runs neither waits for the other in a ring (they pass
the same with the yield rule switched off), and both leave the stairs. In
the 16-seed, 30-minute production soak the longest stair wait was 0.7 s.

The hold is never needed for safety, because the lanes on a turn are concentric arcs 0.64 m apart. It
is kept because it is the base behaviour and costs at most a short pause. The fix would be to skip
opposite-direction walkers whenever both are on the route, whatever their heights. That changes who
waits for whom on every turn landing in production, so it would need its own analysis of rings and a
new soak. It is not made here. Inv `SL-29` pins the counterexample itself (so a later fix shows up
there and this record gets updated), that pairing needs a turn, a centre distance of at least 0.80 m,
and, over 150 random meetings on the turns, a stand of at most 3 s with both walkers leaving the stairs.
In 1000 random meetings, 121 had a hold, and the longest was 2.68 s.

### Proofs

**SL-01 (latch).** `impatient` is true when `waiting >= T.patience` or when `pushing` is set, and
`pushing` is set exactly when the walker was impatient and at least one rule was overridden that frame.
An impatient walker gets `travel = max(0, want)`, so it moves as asked every frame while it stays
impatient, and therefore while any rule would hold it. The first frame on which no rule would hold it
clears `pushing`, and from then on the ordinary rules apply. Liveness therefore no longer depends on
`waiting` building up again after every step.

**SL-05 (complement).** The yield rule skips a stopped later walker only if `other.t >=
min(other.trip.enterLength, T.turnBack)`. `stuck` is reported only while `walker.t <
min(walker.trip.enterLength, T.turnBack)`. For a given walker the two conditions are exact complements,
so every stopped later walker in a ring is either passed (it is beyond the turn-back zone) or reports
`stuck` to its owner after `T.stuck`. Every owner (`state.js`, `droid-routine.js`, `curtis-routine.js`)
answers `stuck` with `giveUp`. Liveness is evidence only, from random traffic: every trip ends, and no
walker stands longer than `T.patience`. A remaining effect is that a walker that has walked just past
its first metre is passed by the earliest walker of the ring at less than 0.4 m. This is the
ring-breaking design, and STAIR-13 pins the turn-back case.

**SL-06.** `travel` starts as `max(0, want)`. Afterwards it is only set to 0 (a crossing or bystander
hold) or replaced by `min(travel, max(0, travel - (clearance - gap)))`, which is at most the old value
and at least 0. Then `t += travel`. Hence 0 <= travel <= max(0, want).

**SL-08.** `CABIN_FLOOR_Y = FLOORS.map(f => (870 - f.y) * .016)` with y = 446, 658, 870, which gives the
doubles 6.784, 3.392 and 0 (compared exactly in the test). `STAIRS.rise` is defined as
(CABIN_FLOOR_Y[0] - CABIN_FLOOR_Y[1]) / 20. The route's flights are built from `level * rise * 20 + rise
* 10 * k`, so each climbs exactly ten risers. The deck crossings now take their heights from
`CABIN_FLOOR_Y` rather than from a copied literal, so they cannot drift from the decks.

**SL-10.** On the stair part, `laneFrame(s, d)` is the route point offset by `STAIR_LANE` along the
right-hand normal (dz·d, -dx·d) of the walking direction. The up (d = +1) and down (d = -1) lanes at
the same route position s are offset in opposite directions along the same unit normal. On a flight
the centre line is a straight segment along x at a constant z (z = 1.60 or -0.30), so a trip's frame
there has the heading (dx, dz) = (+-1, 0) and a lane at z = centre +- 0.32. The up lanes are therefore
at z = 1.92 and -0.62, and the down lanes at z = 1.28 and 0.02. The right tower is the left one
mirrored in x, which changes the sign of dx and keeps every z. `blockers` pairs a walker with another
only if `across` < `STAIR_TRAFFIC.width` = 0.42, where `across` = |dx_o·me.dz - dz_o·me.dx| is the distance
of the other from the line through the walker's target point along its heading. With me.dz = 0 and
|me.dx| = 1 this is |z_other - z_me|. For an up walker and a down walker, both on flights, this is the
distance between an up lane and a down lane, and the smallest such distance is
min(|1.92 - 1.28|, |1.92 - 0.02|, |-0.62 - 1.28|, |-0.62 - 0.02|) = 0.64 > 0.42. So `blockers` never
pairs them, whatever their heights and whichever flights or towers they are on. The proof does not
use the height skip in `blockers`. The test checks the facts it rests on (the heading and the lane z
values on every trip, both towers, at 5 mm steps) and calls `blockers` on 1500 random pairs on flights.

The earlier version of this record said the same for the whole route, but the turn landings are flat.
There the height skip in `blockers` does not apply, and the heading turns, so another walker in the
other lane can be less than 0.42 m from the walker's heading line and less than 1.0 m ahead of it.
That case is SL-29.

**SL-11.** Each path is a quarter arc (R = 0.70), a straight across of `|shift| - 2R`, a quarter arc and a
straight of `run - 2R`. Evaluating the constants gives non-negative straights for both directions
(the up run is 1.45 - 1.40 = 0.05 m, the margin the survey noted). The endpoints are the lane points
at `EXIT_START` and at the route's end, matched within 1e-9 by the test. The test also checks that
the arc-length parameter moves the point by at most 1 mm per 1 mm (constant speed).

**SL-14 (the mirror).** In `buildSchedule`, `walk.mirror` changes only which side label an arriving cabin
footfall gets (`side: mirror ? -side : side`) and which contact phase feeds the walk counter. The set of
arriving footfall distances `w`, their order, and every step time `t` are computed without it. The
mirrored schedule therefore has the same step times with the feet exchanged. The test checks this on
both right-tower trips x 5 speeds x 4 phases, and checks the step order exhaustively on the 6 left
trips x 5 health speeds x 32 phases (960 schedules; Curtis walks at the full crew speed).

**SL-16.** `gap = max(min a, min b) - min(max a, max b)` is symmetric in a and b because max and min are
commutative. A missing path returns true. Widening either interval lowers its min or raises its max,
which can only decrease `gap`, so a conflict (`gap < 2.10`) is kept.

**SL-18.** Entry requires `from < X`. The upward arrival and the descending landing both require
`from >= X`, so neither can coincide with entry. The arrival requires `start < end` and the landing
`start > end`, so they exclude each other. The final branch takes every remaining case. The test calls
`applyCabinLadder` itself and reads the branch from its result (`entry`, `arrival`, a non-null
`landing`, or none). It compares that with the rule written from distances alone on every deck pair at
65 heights, including the points one transfer from each end. It also covers climbs shorter than two
transfers (0.84, 0.6 and 0.3 m, starting or ending at height 0). No cabin route produces them, but the
function accepts them and the proof covers them. They are needed in the test because on the real decks (3.392 m apart) `to <= X` already implies
`from >= 3.392 - 0.42 > X`, so the `from >= X` clauses only matter on short climbs. The boundaries
`from == X` and `to == X` are hit exactly only where the deck is at height 0, because at the other
deck heights no double differs from them by exactly 0.42. Seven mutations of the branch conditions
were each caught (`from < X` to `<=`, `from < to` dropped, the landing's `to <=` to `<` and `from >=` to `>`,
the landing's direction flipped, the arrival's `from >=` to `>` and dropped, the arrival's `to <=` to `<`).

**SL-19.** `ladderStanceDepth(d) !== d` exactly when `d > 1 + ACCESS_LADDER.offset`. The callers
(view.js and curtis-view.js) pass `ladderApproachDepth(floor)`, whose three values lie on that side of
the threshold exactly for the two upper decks; the test checks this for all three floors. The test
also checks that `crewWalkway(0, floor).z` equals that depth, which is where the walkway meets the
ladder.

**SL-22.** `alternatingFoot` plants foot `side` at `contact(plant, 0)` for u < stance, and from u = stance
to 1 it moves it by `smooth(swing)` toward `contact(plant, cycle)`, with an arc of `sin(pi·swing)·lift`.
At u = stance, swing = 0, the foot is at the plant and the lift is 0. As u -> 1, swing -> 1, so the foot
reaches `contact(plant + cycle)` with zero lift. At the index change the next plant is exactly that
point. `contact` is evaluated only at plant positions, so its discontinuity between treads and
landings never reaches the feet. The feet are therefore continuous, and so is `root.y = min(feet.y)`.
The hand-over weight is a min of two smoothsteps of t.

**SL-23.** The unit calls no `Math.random`, `Date.now` or `performance.now` (grep). `CabinStairs`
iterates `Map`s in insertion order, and priority comes from an `order` counter that increases on
`enter`. All state changes happen in `update`, `available`, `enter`, `leave`, `giveUp`, `advance` and
`blocksBystander`, so the same calls in the same order give the same state. The test compares two
runs of the same random traffic.

### Changed assertions

- `obs-stair-crew.test.js` "a walker held outside a deck crossing for 3 s walks on into it instead of
  creeping": the waited time is now counted only until the crew has gone 0.35 m on, which is the
  crossing hold the test is about. Before SL-24 the crew went on to walk through the droid the test
  makes stand in the crossing. The droid stands for no reason related to the crew, so the crew now
  stops behind it. A new assertion in the same test checks that it does not walk into the droid.
- `stairs.count` became `stairs.walkers.size` in five stair tests, and `cabinBodies({actor})` became
  `cabinBodies({actor, crewDepth: () => .78})` in one. These are the same values after the deletions.
  The cat and human stair-gait tests import helpers that moved out of the sources (`sampleCatStairs`,
  `nearestFlight`, `soleExtremes`) as local test functions with identical code.

## Soak

The script was kept outside the repository (scratchpad `sl/soak.mjs`). It wires the cabin as
main.js:58-64 and :470-484 do: `CabinStairs({right:true})`, `CrewMotion({planned:true})`,
`CatRoutine(care,{turns:true,mouseChase:true})`, `DroidRoutine`, `CurtisRoutine({planned:true})`,
`CabinBrain`, and `cabinBodies` with `crewDepth`. It ran 16 seeds x 30 minutes on the base and on the
fixed code. All 16 trace hashes were identical. The longest stair wait was 0.7 s, there were no
patience escapes, and no two bodies came within 0.25 m when one of them was on a trip (closest 0.64 m).

## Merging entry stretches (whole-cabin soak, CABIN-CAT-03)

The whole-cabin soak (`scripts/motion-soak.mjs`) found Milo stepping on to his trip where his entry
stretch from the crew lane joins the flight 0.633 m in front of Lucy, who was already on hers
(STAIR-SPACING, seed 17 t=190.817 s). `blockers` kept a walker behind anyone in front of it in its
lane, but nothing kept a walker from stepping into the lane in front of another. `blockers` now also
keeps the clearance from the next `STAIR_TRAFFIC.merge` (2.5 m) of the way of an earlier walker
(lower `order`) going the same way by the same tower, except from a walker behind in its own lane
and except when it already stands in that way (then the other waits for it). Being in `blockers`,
these holds take part in the ring rule (`holds`). Property: `CABIN-CAT-03` in
`tests/obs-pbt-cat-cabin-traffic.test.js`; details and mutation checks in cat-mouse.md.
