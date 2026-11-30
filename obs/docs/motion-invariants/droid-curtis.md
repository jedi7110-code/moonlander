# Droid and Curtis: deletions, bug properties and invariants

Area: `src/obs/droid-routine.js`, `droid-turn.js`, `droid-service.js`, `curtis-routine.js`,
`curtis-traffic.js`, `curtis-view.js`, `curtis-coffee.js`, `sound-events.js`.

Tests: `tests/obs-pbt-droid-curtis.test.js` (Curtis's walk and traffic),
`tests/obs-pbt-droid-curtis-droid.test.js` (the droid, route choice),
`tests/obs-pbt-droid-curtis-cabin.test.js` (the cabin as a whole, stairs, lounge, cat, sounds),
`tests/obs-invariants-droid-curtis.test.js` (the invariants below).
All use `tests/support/property.js`; replay a failure with `PBT_SEED=<seed> PBT_RUNS=1`.

Soak script (production configuration, 16 seeds x 30 minutes): `droid-curtis-soak.mjs` in this
folder (`node docs/motion-invariants/droid-curtis-soak.mjs . 1-16 30` from `obs/`).

## (a) Deleted code

Bytes are of the source text removed (UTF-8). In all, the eight files went from 121,685 to
120,674 bytes in the deletion commit (-1,011); the later fixes added code back (see the commit
log).

| Item | Where | Bytes | Why it was dead |
|---|---|---|---|
| per-foot `planted` flags of `sampleDroidTurn` | droid-turn.js | 91 | computed every frame; no caller reads them (droid-service reads feet, footYaws, bodyX, lift, step, swing; droid-routine reads yaw) |
| `pose.job` | droid-routine.js | 13 | no reader of the pose reads `job` (routine.job itself stays) |
| `preparedAt` | droid-routine.js | 26 | written in cook-serve, never read |
| `CurtisRoutine.error` | curtis-routine.js | 51 | written on load success/failure, never read; the retry and the warning stay |
| `CURTIS_COFFEE.machineSeconds` | curtis-coffee.js | 15 | the key is never read (the local constant stays) |
| `actor` option of `CurtisView.render` | curtis-view.js | 6 | destructured, unused (view.js still passes it, harmlessly) |
| `routine.trafficPosition ?? routine.position` | curtis-view.js | 18 | every caller passes a CurtisRoutine, whose getter always returns an object |
| `curtis.trafficPosition ?? curtis.position` | sound-events.js | 18 | as above; only one test fixture lacked it (now given one) |
| `export` of `CURTIS_LOUNGE_PASSAGE`, `curtisWalkway` | curtis-routine.js | 14 | not imported anywhere (src, studies, tests, scripts, js/) |
| the non-planned stair trip | curtis-routine.js | about 270 with the next row | stair trips are only built when `curtis.stairs` is set, which only production does (planned); the legacy branch ran only in `obs-stair-curtis.test.js`, now planned (its three tests pass unchanged otherwise) |
| copy of `finished()` at the end of `update()` | curtis-routine.js | (above) | identical body; replaced by a call |
| ladder-claim check of `blocksCrew`, droid and Curtis | droid-routine.js, curtis-routine.js | 971 removed, about 810 added | the same steps twice (pixels from LADDER_X = 700 vs metres); now one `ladderHoldsCrew()` in curtis-traffic.js |
| `droidFootfall` | sound-events.js | about 340 net | the same contact rule as `stride(..., contactOnly)`; `stride` takes a `rubber` surface (rubberStep ids and the droid's 1e-9 index margin, kept to rubber only) |

Kept although listed by the survey: the non-planned constant-speed walk itself. `curtis-study.js`
and `cabin-audio-study.js` build `new CurtisRoutine()` without `planned` and play its authored
durations (the study's timeline is the sum of the step durations), so deleting it would change
what both study pages show.

Merges and float order: `ladderHoldsCrew` works in metres for both callers. For the droid this
reorders one multiplication by 0.022 (it compared pixels); the two can differ only in the last
bit at an exact boundary. The test suite and the soak below are unchanged by it.

## (b) Bugs and the properties that cover them

"Mutation-checked: yes" means the old bug (or an equivalent mutation) was put back in the source
temporarily, the property failed, and the source was restored (script and results:
section (e)).

| Bug | Test (file: name) | Mutation-checked |
|---|---|---|
| MB-02 | obs-pbt-droid-curtis-cabin: the stair-study walkers start behind the front guardrail, stay on their routes and all finish in either direction | no (study code, outside this area) |
| MB-03 | obs-pbt-droid-curtis-droid: from anywhere to anywhere, the quickest routing takes the faster way and the stair studies the stairs | yes |
| MB-04 | obs-pbt-droid-curtis-cabin: in the production cabin nobody waits over 60 s, Curtis and Milo never hold each other 45 s, and visits finish | no (many fixes; the soak is its wider check) |
| MB-05 | obs-pbt-droid-curtis-cabin: a chase held up by a planned Curtis standing in her way gives up after 3 s | yes |
| MB-06 | obs-pbt-droid-curtis: any walk sets off and comes to rest gradually and turns at most 7 rad/s while it travels | yes (set-off heading mutation) |
| MB-07 | obs-pbt-droid-curtis: head-on with a planned Milo ...; a cat in her lane keeps 0.5 m ... | yes (via CURTIS-04, CURTIS-05) |
| MB-08 | obs-pbt-droid-curtis-cabin: Lucy at the bowl never holds Milo on the aisle, while crossing to it she does | no (state.js) |
| MB-12 | obs-pbt-droid-curtis-cabin: Milo passes Curtis seated, sitting down or getting up, keeps clear of him and the table, never faster than his pace | no (state.js) |
| MB-16 | obs-pbt-droid-curtis: through the rear-room doorway the drawn position never jumps and the shaft is let go | yes |
| MB-17 | obs-pbt-droid-curtis: three travellers at the middle landing ...; a paused tick changes nothing, and every visit starts in the aisle | yes (passOffset reset) |
| MB-18 | obs-pbt-droid-curtis-cabin: Milo passes Curtis seated, sitting down or getting up, ... | no |
| MB-19 | obs-pbt-droid-curtis: anywhere on the lounge deck the walking route keeps in front of the table and bends smoothly | yes |
| MB-20 | obs-pbt-droid-curtis: every walk step lasts its length at the crew walking speed, and ladder steps do not depend on it | yes |
| MB-25 | obs-pbt-droid-curtis-droid: with the cat arriving at any moment of a feed job, the job finishes, she eats once and no food is lost | yes |
| MB-26 | obs-pbt-droid-curtis-droid: (same test) | no: putting back the old rule is not distinguishable, because the MB-25 rule (food in hand) already lets the droid pour in every state the cat can reach |
| MB-28 | obs-pbt-droid-curtis-cabin: the droid on the rungs and its landing: height continuous and monotone, the pose a function of the climb age alone | yes (droid half only; the crew ladder in cabin-ladder.js is not covered) |
| MB-29 | obs-pbt-droid-curtis-droid: the droid turns only on its turn steps, never on the rungs or the landing, and at most 0.1 rad a frame | yes |
| MB-30 | obs-pbt-droid-curtis-droid: Milo and the droid on any pair of ladder routes ...; a paused tick changes nothing, and turning away from the shaft is never held | yes |
| MB-42 | obs-pbt-droid-curtis-cabin: two walkers changing decks by the stairs at any moments both arrive, without a jump | no (stair-traffic.js) |
| MB-43 | obs-pbt-droid-curtis-cabin: footfalls: one per landing however the frames fall, none on a seek, a long frame or a teleport, also for side-steps | yes |
| STAIR-01 | obs-pbt-droid-curtis-cabin: on and after any stair trip, at any moment of it, the root only turns about the vertical | no (human-stair-gait.js) |
| STAIR-02 | obs-pbt-droid-curtis-cabin: at any cabin walking speed the stair pace starts and ends at that speed, keeps a stair cadence, and the walk counter runs on | no (stair-trip.js) |
| STAIR-08 | obs-pbt-droid-curtis-cabin: Curtis and the droid meeting at a stair exit at any moment both get on | no: the mutation (the droid checking Curtis before the stair traffic) was not caught; the stair traffic now resolves the meeting by itself |
| STAIR-11 | obs-pbt-droid-curtis-droid: the droid turns only on its turn steps ... at most 0.1 rad a frame | yes |
| STAIR-12 | obs-pbt-droid-curtis-droid: falling back to the ladder from a tower, the droid goes no further than the ladder route itself | yes |
| STAIR-20 | obs-pbt-droid-curtis-cabin: Milo walks round the robot at either galley spot at 0.6 m or more and without a sideways jump | no (state.js) |
| STAIR-21 | not covered: the generalised property fails before and after this work (Milo passes the robot at 0.12 m when he arrives as it walks from one galley spot to the next); see DROID-MILO-CLEARANCE | - |
| STAIR-22 | obs-pbt-droid-curtis-cabin: the robot crossing the crew lane and Milo walking along it never come within 0.41 m | no (state.js) |
| CURTIS-01 | obs-pbt-droid-curtis: a walk that was held up does not set off again within the release time, however the hold flickers | yes |
| CURTIS-02 | obs-pbt-droid-curtis: any walk sets off and comes to rest gradually and turns at most 7 rad/s while it travels | yes |
| CURTIS-03 | obs-pbt-droid-curtis: he steps aside only while standing, never travels while turning on the spot, and gets by | yes |
| CURTIS-04 | obs-pbt-droid-curtis: head-on with a planned Milo, the bodies keep 0.6 m apart and both arrive | yes |
| CURTIS-05 | obs-pbt-droid-curtis: a cat in her lane keeps 0.5 m from the planned Curtis round the lounge table, and both go on | yes |
| CURTIS-06 | obs-pbt-droid-curtis: he steps aside only while standing, never travels while turning on the spot, and gets by | no |
| CURTIS-07 | obs-pbt-droid-curtis-cabin: footfalls: ... also for side-steps | yes |
| CURTIS-08 | obs-pbt-droid-curtis: someone stepping onto the stairs just ahead: his stop falls short of them | no: stopping without the room limit was not caught (the stop rarely reaches them) |
| CURTIS-09 | obs-pbt-droid-curtis-cabin: in the production cabin nobody waits over 60 s ... | no |
| CURTIS-10 | obs-pbt-droid-curtis: a cat in her lane keeps 0.5 m ... and both go on | yes (the resting-cat hold) |
| CURTIS-11 | obs-pbt-droid-curtis: walking into and out of any stair trip, his speed changes by under 0.25 m/s per tick | yes (found the exit dip, now fixed) |
| TRAFFIC-01 | obs-pbt-droid-curtis-droid: Milo and the droid on any pair of ladder routes, entry orders and frame rates ... | yes |
| TRAFFIC-02 | obs-pbt-droid-curtis: three travellers at the middle landing finish, with separate claims, for any routes, order and frame rate | no |
| TRAFFIC-03 | obs-pbt-droid-curtis-droid: with the cat arriving at any moment of a feed job ... | yes |
| LOUNGE-01 | obs-pbt-droid-curtis-cabin: Milo passes Curtis seated, sitting down or getting up, ... (a pause moves nobody; Curtis rising mid-pass) | no (state.js, lounge-exit.js) |

## (c) Invariants

| Id | Statement | Status | Test / proof |
|---|---|---|---|
| CUR-STOP-BOUND | A stopping walk added by `stopAhead` is shorter than 1 m, and a walk halted before it left the floor adds none; so Curtis stays on the deck. | COUNTEREXAMPLE-FIXED | invariants: "CUR-STOP-BOUND: a walk stopped at any moment ...", "CUR-STOP-BOUND, CUR-STEP-CHAIN, CUR-PASSZ, CUR-CONT ...", "... from anywhere near the start of a step ..."; proof below |
| CUR-STEP-CHAIN | Each step's heading and length are measured from the same start (the point where the walk reaches it); every step starts where the one before ends, except after a stopping walk. | COUNTEREXAMPLE-FIXED | same two tests, plus the direct `stepStart` property |
| CUR-LIVENESS-VISIT | Every visit finishes within a bounded time. | PROPERTY-TESTED (bounded simulation); open counterexample, see below | "CUR-STOP-BOUND ..." (visits with holds), cabin "production cabin ...", the soak |
| CUR-MILO-LIVELOCK | Curtis and Milo cannot hold each other for good; one of them moves within 20 s. | COUNTEREXAMPLE-FIXED (the two-tick cycle; its consequence proved); open standoffs listed under CUR-LIVENESS-VISIT | invariants: "CUR-MILO-LIVELOCK: whether Curtis holds Milo does not flip ...", "CUR-MILO-LIVELOCK, CUR-MILO-CLEARANCE ..."; soak |
| CUR-MILO-CLEARANCE | Off the ladder and the seat, Curtis and Milo stay at least 0.45 m apart. | COUNTEREXAMPLE-FIXED | same test; soak minimum 0.718 m |
| DROID-MILO-CLEARANCE | While the droid walks, it keeps arm's length (0.4/0.5 m) from Milo. | COUNTEREXAMPLE-ACCEPTED | invariants: "DROID-MILO-CLEARANCE ..." pins the bound that holds |
| CUR-PASSZ | The side-step never takes `trafficPosition.z` past `passZ` (2.18). | COUNTEREXAMPLE-FIXED (proved after the fix) | "CUR-PASSZ: with any side-step offset ...", "CUR-STOP-BOUND, ..., CUR-PASSZ ..."; proof below |
| CUR-CONT | Outside climb and seat poses the drawn position moves under 4 cm a tick. | PROPERTY-TESTED | "CUR-STOP-BOUND, ..., CUR-CONT ..." |
| DROID-HOME-DOCK | Docked implies at DROID_HOME with every job flag cleared. | PROVED (for jobs planned by `request`) + EXHAUSTIVE over the 7 jobs x 3 stair modes x 2 frame rates | invariants: "DROID-HOME-DOCK, ..." |
| DROID-YAW | The droid's yaw is bounded (it no longer grows from job to job) and changes by at most 0.1 rad a frame. | COUNTEREXAMPLE-FIXED (drift); raw 2*pi steps ACCEPTED | "DROID-HOME-DOCK, ... DROID-YAW ..."; droid PBT "MB-29, STAIR-11" |
| DROID-CHAIN | Each moving step starts where the droid is when it comes to the head. | PROPERTY-TESTED (every job and mode) | "DROID-HOME-DOCK, DROID-CLAIM-RELEASE, DROID-CHAIN ..." |
| DROID-CLIMB-Y | Climb height is continuous and monotone over the entry, rungs and landing. | PROVED + EXHAUSTIVE over the 6 deck pairs | invariants: "DROID-CLIMB-Y ..."; proof below |
| LADDER-MUTEX | Concurrent claims never sweep the same stretch; nobody climbs without one. | PROPERTY-TESTED | Curtis PBT "three travellers ... (MB-17, TRAFFIC-02)", droid PBT "Milo and the droid on any pair ... (MB-30, TRAFFIC-01)" |
| DROID-CLAIM-RELEASE | While `ladderClaim`, a `ladder-release` step is still to come. | PROVED + PROPERTY-TESTED | proof below; "DROID-HOME-DOCK, DROID-CLAIM-RELEASE ..." |
| DROID-LIVENESS | Every droid job docks again; no wait over about 30 s. | PROPERTY-TESTED | every job in "DROID-HOME-DOCK ..."; soak: longest droid wait 34.3 s |
| DROID-CURTIS-GAP | On one deck the droid and Curtis stay 0.64 m apart. | COUNTEREXAMPLE-ACCEPTED (0.6078 m) | soak; Curtis PBT "steps aside ... and gets by" pins 0.63 m against a robot at work |
| DROID-BATTERY | Battery in [0, 1]. | PROVED | proof below; asserted every tick in "DROID-HOME-DOCK ..." |
| DROID-TURN-PLAN | A turn has an even number (at least 2) of steps of at most 30 degrees a pair; its yaw is monotone from start to end. | PROVED + PROPERTY-TESTED | invariants: "DROID-TURN-PLAN ..."; proof below |
| DETERMINISM | Given the random source, Curtis's motion is a function of the tick sequence; no clock of its own. | PROVED (no clock: checked by test) + PROPERTY-TESTED (same seed, same visit) | invariants: "CUR-DT-GUARD, DETERMINISM ..." |
| CUR-DT-GUARD | `CurtisRoutine.update` ignores a dt that is not finite and positive. | COUNTEREXAMPLE-FIXED (proved after the fix) | same test; Curtis PBT "a paused tick changes nothing ... (MB-17)" |
| SND-FOOTFALL | A contact sounds only for a strict +1 change of the step index with forward travel under one spacing. | PROVED (per call) + PROPERTY-TESTED | cabin PBT "footfalls ... (MB-43, CURTIS-07)"; proof below |
| COFFEE-POSE | The coffee pose is in range for any time; the machine voice offset is non-negative. | PROVED + PROPERTY-TESTED | invariants: "COFFEE-POSE ..."; proof below |
| CUR-TRIP-EXIT (new) | Walking out of a stair trip, the speed does not dip for a tick. | COUNTEREXAMPLE-FIXED | Curtis PBT "... stair trip ... (CURTIS-11)" |
| CUR-SETOFF-WAY (new) | A walk sets off facing the way it will go, so `keepWay` never halts a walk that has not changed its way. | COUNTEREXAMPLE-FIXED | Curtis PBT cat test (the stall at 9.75 m) and "... from anywhere near the start of a step ..." |
| CUR-CAT-REST (new) | A cat resting in Curtis's way does not hold him for good. | COUNTEREXAMPLE-FIXED | Curtis PBT "a cat in her lane ... (MB-07, CURTIS-05, CURTIS-10)" |

### Proofs and notes, in full sentences

**CUR-STOP-BOUND.** `stopAhead` now takes the length of the stopping walk as 0 when the halted
walker is `done`, and otherwise as `walker.remaining` after `halt()`. `halt()` calls
`retarget(0)`. A walker that has not left the floor (`fromStanding` and `u - u0 < .02`) becomes
`done` there and keeps its old `target`, so `remaining` (target minus x) still named the end the
walk set out for: this was the runaway (6.5 m, then 12 m, back and forth, off the deck). With
`done` the walk stops where it stands, so no stopping walk is added. Otherwise `retarget(0)`
replans to the soonest end the feet allow, `target = F + sum(stop steps)`, so `remaining` is the
walker's own stopping distance; `stopSteps` makes at most the two closing steps of a stride, and
the property test bounds it below 1 m over whole visits with holds (it is a bound measured, not
derived: MiloWalker's step lengths come from the motion data). When `halt()` returns early
because the walk is already halting, `remaining` is the stop it planned then. Because a stopping
walk is short, Curtis cannot leave the deck by one: the stair and aisle routes are on the deck,
and the stopping walk goes straight on from where he is by less than 1 m.

**CUR-STEP-CHAIN.** The schedule is built by `add`, which starts each step at the end of the one
before; `aisleTo`, `climbTo`, `changeDeck` and `stairsToLadder` all go through it or splice in a
route built the same way from the current position. Three places rewrite a step's start, each to
the current position of the head step (`depthTransfer`, the retreat from the landing, the sofa
skip), which keeps the chain. The one place that breaks it is `stopAhead`: the stopping walk
ends where the stop ends, not where the next step starts. Before the fix, `bout()` took that next
step's heading from its own start while its length was measured from the stop's end, so a short
next step got no heading and the walk's way was wrong (the trigger of the runaway). Now
`stepStart(s, at)` returns the step's own start when `at` lies on the step (within 1 mm) and `at`
otherwise, and both `bout()` and `moveAlong` take the heading from it; heading and length are then
measured from the same point for every step. A non-walk step after a stop (a climb, a rest, a
trip) is walked back to (a joining walk is added), so the chain holds into everything that is not
a walk. The test asserts the chain at every tick of whole visits, except after a stopping walk.

**CUR-LIVENESS-VISIT.** Not provable here: progress depends on Milo, the cat, the droid and the
stairs. Evidence: 16 production seeds x 30 minutes (soak, with the view's turn emulated): the
longest visit is 346 s, the longest continuous wait 35 s. The survey's seeds 11 (runaway) and 23
(livelock) now finish every visit in their 5600 s and 4000 s runs. Open counterexamples, all
reproduced on the code before this work as well (generated two-body scenes, not seen in the soak):
(1) Milo standing, held, within about 0.7 m of a Curtis who stands at the sofa front or part-way
out of it: Curtis will not step into him and Milo's way along the aisle passes 0.35 m from Curtis,
so both wait for good; (2) head-on on the lounge-table curve, Curtis walking into it as Milo
comes out of it; (3) the mirror case west of the sofa. Neither can step aside there (the passing
lane is the cat's lane, 0.3 m from the curve). A fix needs one of them to back off or Milo to take
the lounge detour, which is state.js, outside this area; the invariant test leaves these starts
out and says so.

**CUR-MILO-LIVELOCK.** Two livelocks were found (survey seed 23, and production seed 13 of the
soak with the view emulated), both two-tick cycles with one cause. A planned Milo whose walk had
just set off (not yet off the floor) has a stopping reach of 0, so `blocksCrew` saw him standing
inside Curtis's clearance (standing still counts as approaching in `approaches`) and held him;
held, his walk was dropped; standing, his look-ahead is his start room, 0.6 m, which led away from
Curtis, so he was let go and set off again, and so on, while Curtis waited for him (seed 23: Curtis
let out from the sofa only while Milo was held, held again by Milo the tick after). `blocksCrew`
now looks at least `CURTIS_GAIT.startRoom` (0.6 m) along a planned crew walk, as Curtis looks at
his own (`nextPoint`); then whether Milo is held no longer depends on whether his walk has just
begun. Proof of that consequence: for a planned walk not yet off the floor `reach` is 0 and
`walkStep` gives 1e-6, while standing it gives min(distance to the target, 0.6 m); with the floor
of 0.6 m both give the same point min(distance, 0.6 m) along the same walk from the same place
(the root has not moved yet), so `nextActor` returns the same point and the clearance checks of
`blocksCrew` the same value in both states. (Its ladder part reads `reach` itself and can still
differ at the wait line by up to 0.6 m; it was not part of either cycle, and is the same rule as
the droid's.) The "flip" property checks exactly
this; the sofa-exit property runs both walkers from generated places and times and asserts that
one of them moves within any 20 s. (A first fix, keeping the "held" allowance for the rest of the
step, was removed again: with this cause gone, seed 23 finishes without it.)

**CUR-MILO-CLEARANCE.** Survey seed 15 reached 0.343 m: Curtis was let out from the sofa because a
waiting Milo stood 0.55 m from the end of the step, but his walk went on past the end along the
aisle toward Milo. Now the 0.45 m allowance is measured from Milo to the rest of the step (the
segment from Curtis to its end), and a walk let go by it ends with the step (`s.stopping`). Since
the walk's position never passes the end of the last step of a bout (`moveAlong` stops there),
the distance along the step is at least the allowance. The same seed's minimum is now 0.553 m;
the soak's minimum is 0.718 m.

**DROID-MILO-CLEARANCE (accepted).** The droid holds while its next point would come closer
than 0.5 m (0.4 m when Milo is already waiting for a robot), but only for 1.5 s when Milo is held
up or standing, and 10 s when he walks; then it walks on. With Milo idle on the droid's path
(the survey's case at the rear doorway) it walks through him. This is the deliberate escape from a
mutual wait with an idle or held Milo, whose lane position (`worldActor`) is not his body when he
stands at a station. In the 16 x 30 minute soak the escape was never taken (no droid walk after a
`crewWait`). The test pins what does hold: inside arm's length only after at least 1.5 s (or 10 s)
of waiting. The galley case found by the STAIR-21 property (Milo arriving just as the robot walks
from one work spot to the next passes it at 0.12 m) is the same escape on Milo's side (state.js
makes no lane bend for a walking robot); it was there before this work and is left to state.js.

**CUR-PASSZ.** After the fix, `keepInLane()` runs after every change of `position` by walking
(`moveAlong`, the constant-speed interpolation), and every change of `passOffset` outward is
bounded by `passZ - position.z` where it is made (`offset = passZ - position.z` targets, the stair
side-step's `|offset| + k <= |passZ - z|`). Proof: let z be `position.z` and o the offset. Every
outward change of o sets o + z <= passZ. Every change of z by walking is followed in the same tick
by `keepInLane`, which sets o = max(0, passZ - z) when o > passZ - z, so o + z <= passZ again
whenever o > 0. When o = 0, z alone is at most 1.88 on the deck (curtisWalkway) < passZ. Nothing
else changes z or o except the resets to 0. Hence `trafficPosition.z = z + o <= passZ` at the end
of every tick. Before the fix a side-step offset kept while walking into the lounge-table curve
(z up to 1.88) reached 2.34.

**CUR-CONT.** Evidence only: over whole generated visits with holds, the drawn position moves
under 4 cm a tick outside climbs and seat poses (survey maximum 0.0345 m).

**DROID-HOME-DOCK.** `docked` is `!job && !steps.length`. `request` sets `job` and plans, in order:
wake, the job, `release` (whose finish clears `carrying`, `catBowlFilling` and `crewRequest`), the
walk home along the lane (`travel(0, DROID_HOME.x, LANE)` then `walk(DROID_HOME.x, DROID_HOME.z,
0, DROID_HOME.y)`), `turn(0)` and `sleep` (whose finish clears `job` and `returning`). Steps are
only removed from the head, one at a time, after they finish (or replaced by `stairsToLadder`,
which splices in a ladder route ending at the same place and keeps everything after it). So the
schedule is empty only after `sleep` finished, and `job` is null only then; at that moment the
last moving steps ended at DROID_HOME (x, z, y of the final walk, yaw 0 by the turn). Every flag a
job sets is cleared by a later step of the same plan: `ladderClaim` by `ladder-release` (see
DROID-CLAIM-RELEASE), `door`/`opening` by `door-close`, `washerOpening` by `washer-close`,
`incineratorOpen` by `waste-close`, `carriedFood` by `food-pour`. The proof covers routines whose
schedule comes from `request`; a routine made docked by hand away from home (tests and studies)
is outside it, as the survey noted. The test runs every job by ladder and by stairs at two frame
rates and checks every flag.

**DROID-YAW.** `turn()` adds the shortest difference to `plan.yaw` without wrapping, so a job's
headings drift by whole turns (3*pi seen), and the last `turn(0)` leaves 2*pi*k, which the next
job started from: the drift could grow from job to job. `request` now takes the docked heading
back into (-pi, pi] (it looks the same), so each job starts there and the drift within a job is
bounded by that job's turns (3*pi measured over all jobs). Raw 2*pi steps in `position.yaw` remain
where a stair frame (wrapped) meets a planned heading (unwrapped); every consumer uses the yaw as
a rotation or through `angleDelta`, so they are accepted. Per frame the wrapped change is at most
0.1 rad (property test over all jobs and stair modes).

**DROID-CLIMB-Y.** With entry time E = `LADDER_ENTRY.seconds`, entry height h = `droidHeight`,
landing time L, landing height l (0 going up), climb speed v and dy = |to.y - from.y|, the
duration is D = (dy - h - l)/v + E + L. For age a < E, y = from + dir*h*a/E, which is from at a = 0
and from + dir*h at a = E. For E <= a < D - L, y = from + dir*(h + (a - E)*v), which is
from + dir*h at a = E and, at a = D - L, from + dir*(h + dy - h - l) = to - dir*l. For a >= D - L,
y = to - dir*l*(1 - (a - (D - L))/L), which is to - dir*l at a = D - L and to at a = D. Each piece
is linear with a slope of sign dir (h/E, v and l/L are all positive), so y is continuous and
monotone from `from.y` to `to.y`, provided dy > h + l (the middle piece has positive length): the
smallest deck gap, 3.392 m, exceeds h + l. `landingProgress` is (a - D + L)/L for a in [D - L, D],
so in [0, 1]. The test checks both joins from both sides on all 6 deck pairs.

**LADDER-MUTEX.** Evidence only (pairs of routes, entry orders, frame rates; three travellers).
Found on the way: the constant-speed (study) Curtis with Milo and the droid at the middle landing
can hold for good at 1/30 s ticks (droid 0 to 1, Curtis and Milo to 0, both on the -x side),
before this work as after. The planned walk, used in the cabin, does not; the study pages use the
constant-speed walk without any ladder traffic.

**DROID-CLAIM-RELEASE.** `ladderClaim` is set in one place, at the head step `ladder-wait`
(`s.ladderEntry`), and cleared in one place, the finish of `ladder-release`. `ladderSteps` always
pushes `ladder-wait`, then walks, the climb, walks, and `ladder-release`, in that order, in one
call. Steps leave the schedule only from the head after finishing, or by `stairsToLadder`, whose
splice removes the stairs step and the walk/turn steps after it on the arrival deck (`n` counts
only `walk` and `turn` steps), never a `ladder-release`. Hence from the moment the claim is set
(at `ladder-wait`, which precedes its `ladder-release`) until that release finishes, the release
is still in the schedule.

**DROID-LIVENESS.** Evidence only: every job docks in the exhaustive job test; the soak's
longest droid wait is 34.3 s (survey: 26.4 s).

**DROID-CURTIS-GAP (accepted).** The soak with the view emulated reached 0.6078 m (seed 7,
t = 1486.5 s): Curtis walked past the droid, which stood waiting for him, beside his way. Curtis's
check `approaches(p, next, o.p, r)` compares the distance at the end of his look-ahead with the
distance now; a walk that passes beside a body can come nearer at the middle of the look-ahead
than at either end. Making the test segment-wise would also hold Curtis behind a droid that is
waiting for him (a mutual wait), so it is left; the bound that holds is pinned at 0.6 m (soak)
and 0.63 m (generated walks past a robot at work).

**DROID-BATTERY.** `advance` sets `battery = max(0, min(1, battery + dt*rate))`, the only write
after the constructor's 1; so it is in [0, 1] after every tick.

**DROID-TURN-PLAN.** `steps = 2*max(1, ceil(|d|/(pi/6)))` is even and at least 2, and
|d|/(steps/2) <= |d|/ceil(|d|/(pi/6)) <= pi/6. In `sampleDroidTurn`, progress = clamp(age/D)*steps
and step = min(steps - 1, floor(progress)); reach = smooth(clamp((phase - .12)/.76)) is in [0, 1]
and non-decreasing in phase; yaw = from + inc*(step + reach)/2 with inc = d/(steps/2). As age
grows, (step + reach) is non-decreasing (within a step reach grows; at a step boundary reach goes
from 1 to 0 while step grows by 1, keeping step + reach = step + 1), so yaw is monotone in the
direction of d. At age >= D, step = steps - 1, phase = 1, reach = 1, so yaw = from + inc*steps/2 =
from + d.

**DETERMINISM.** No file of this area reads a clock (checked by the test); all time comes through
`update(dt)`; randomness comes only from the injected `random` (production passes none to
CurtisRoutine, so it uses Math.random). Two routines with the same seed give the same trace.

**CUR-DT-GUARD.** `update` now returns at once unless `dt > 0`, which is false for NaN, 0, -0 and
negatives (and `-Infinity`). Proof: the guard is the first statement; nothing changes before it.

**SND-FOOTFALL.** In `stride` with `contactOnly`, a sound plays only when the previous call was
moving, the index is exactly one more than before, and the distance grew by more than 0 and less
than one spacing (the rubber surface counts an exact landing at once, 1e-9). So each call plays at
most one sound; a seek or teleport (a jump of a spacing or more), a backward move, a first call or
a resume after a stop plays none. Over a walk split into calls of less than a spacing each, the
number of sounds equals the number of index crossings, whatever the split (property test, all
three surfaces).

**COFFEE-POSE.** `age = clamp(time, 0, duration)`; `reach`, `transfer`, `press` (a product of
two values in [0, 1]), `fill` and `returning` are `smooth()` outputs, which clamp their progress to
[0, 1] before the polynomial t*t*(3 - 2t), itself in [0, 1] there. `machineActive` needs
time >= button and time < pourEnd; then age = time (pourEnd < duration), so
machineTime = age - button is in [0, pourEnd - button).

**CUR-TRIP-EXIT (new).** Found by the CURTIS-11 property: leaving a stair trip, the tick in
which the trip ended moved Curtis only up to the trip's end, a dip from 1.19 to 0.53 m/s for one
tick (the catalogue's fix had removed it on entry only). The rest of that tick is now walked on
the aisle by the resumed walk.

**CUR-SETOFF-WAY (new).** Found by the cat property: a walk that set off where its first steps
bend (from the coffee machine onto the table curve) faced the first step, then faced the look-
ahead point 1.37 rad away, so `keepWay` halted it before it left the floor, again and again (before
this work the halt sent him off the deck instead). He now sets off facing the look-ahead point and
`keepWay` compares with it.

**CUR-CAT-REST (new).** Found by the cat property: a cat resting in her lane where Curtis's way
comes near it (the table curve) held him for good, since she was never held by him and so never
gave way. A planned Curtis standing held up now holds a resting cat that is within reach of his
next steps, so after `CAT_GIVE_WAY.after` she gives way. `blocksCat` also looks as far as his walk
still goes (as `blocksCrew` does). The cat clearance pinned by the property is 0.5 m: a walk that
sets off up the coffee depth step as she trots in along her lane stops in step at 0.52 m at worst
(the catalogue asked 0.55 m).

## (d) Soak in the production configuration

`droid-curtis-soak.mjs`, 16 seeds x 30 simulated minutes, wired as main.js (CabinStairs right,
planned Milo and Curtis, cat with turns and the chase, droid, brain, airlock), with the view's
turn of Curtis emulated (3 rad/s toward his heading, as the walk tests do). Results after all the
changes, against the same script on the code before them:

| Measure (worst over 16 seeds) | Before (same script) | After |
|---|---|---|
| longest continuous Curtis wait | 35.2 s, but seed 13 deadlocked: Curtis still 979 s | 35.2 s |
| longest Curtis visit | 1078 s (seed 13, open at the end) | 346 s |
| longest droid wait | 34.2 s | 34.3 s |
| longest Milo wait / standing still on a walk | 26.4 s / 979 s (seed 13) | 26.4 s / 26.8 s |
| longest cat wait | 789 s (seed 13) | 49.1 s |
| longest Curtis and Milo mutual hold | 0.80 s | 0.85 s |
| highest `trafficPosition.z` (passZ 2.18) | 2.324 | 2.18 |
| closest Curtis-Milo (off ladder and seat) | 0.651 m | 0.718 m |
| closest droid-Milo while the droid walks | 0.500 m | 0.500 m |
| closest Curtis-droid | 0.700 m | 0.608 m (seed 7; see DROID-CURTIS-GAP) |
| closest Curtis-cat | 0.804 m | 1.233 m |
| droid walking on past Milo after its wait | never | never |

No wait over 60 s after the changes. The before column is the same script on the code before
this work (commit 12609da2), with the same seeds. Seed 13 before: a two-tick cycle between Milo's
just-started walk and Curtis at the sofa held Curtis, Milo and then Lucy from t = 722 s to the end
(CUR-MILO-LIVELOCK, case 2). The one closer approach after the changes, Curtis passing a waiting
droid at 0.608 m, comes from the trajectories having changed, by a mechanism that was there
before (DROID-CURTIS-GAP). Without the view emulation (viewYaw never set) both versions ran all 16
seeds without a wait over 41 s; the survey's long seeds 11 (5600 s), 23 (4000 s), 15 (6200 s),
2 and 18 now finish every visit, keep z at or under 2.18 and Curtis-Milo at 0.553 m or more.

## (e) Mutation checks

Script: put the old code (or the mutation) in, run the named test, restore the file byte for
byte. Results on the final code:

| Mutation | Test run | Result |
|---|---|---|
| MB-20: walk durations at 0.78 m/s | MB-20 | caught |
| CURTIS-01: no release time after a hold | CURTIS-01 | caught |
| CURTIS-03: side-step while walking | CURTIS-03, CURTIS-06 | caught |
| CURTIS-04: neither side looks where the other's walk goes | CURTIS-04 | caught |
| MB-16: passing offset carried through the doorway | MB-16 | caught |
| MB-17: a visit keeps the last passing offset | MB-17 | caught |
| CURTIS-11 / CUR-TRIP-EXIT: rest of the tick dropped at a trip's end | CURTIS-11 | caught |
| CURTIS-05: blocksCat ignores where his walk goes | CURTIS-05 | caught |
| CUR-CAT-REST: a resting cat is never asked to give way | CURTIS-05 | caught |
| CUR-STOP-BOUND: stopping walk from `remaining` of a walk not yet off the floor | CUR-STOP-BOUND (direct) | caught |
| CUR-STEP-CHAIN: heading always from the step's own start | CUR-STOP-BOUND, CUR-STEP-CHAIN | caught |
| CUR-PASSZ: no keepInLane | CUR-PASSZ (direct) | caught |
| CUR-MILO-LIVELOCK: Milo's walk seen only its stopping reach ahead | CUR-MILO-LIVELOCK (flip) | caught |
| CUR-MILO-CLEARANCE: allowance at the step's end, not along it | sofa exit | not caught (with the walk ending at the step's end the two coincide in the generated cases; survey seed 15 without `stopping` reaches 0.482 m, still over 0.45) |
| CUR-SETOFF-WAY: set off facing the first step | MB-06 | caught |
| CUR-KEEPWAY: keepWay against the first step's heading | CUR-STOP-BOUND, CUR-STEP-CHAIN | caught |
| CUR-DT-GUARD: `dt<=0` | CUR-DT-GUARD | caught |
| DROID-YAW: no wrap at request | DROID-HOME-DOCK ... | caught |
| MB-25: no `delivering` | MB-25 | caught |
| MB-26: a waiting cat occupies the bowl | MB-25 | not caught (see the table above) |
| MB-30: retargeting away held | MB-30 (paused tick, turning away) | caught |
| STAIR-11: no turn toward the tower before the trip | STAIR-11 | caught |
| STAIR-12: ladder fallback without folding the arrival walk | STAIR-12 | caught |
| MB-29: yaw drifts on the rungs | MB-29 | caught |
| MB-03: stairs always | MB-03 | caught |
| MB-43: any index change sounds | MB-43 | caught |
| CURTIS-07: side-steps silent | MB-43, CURTIS-07 | caught |
| MB-05: the chase never gives up | MB-05 | caught |
| MB-28: landing height jumps to the deck | MB-28 | caught |
| DROID-CLIMB-Y: entry height off by 10 % | DROID-CLIMB-Y | caught |
| CUR-CONT: side-step in one tick | CUR-CONT | caught |
| MB-19: table clearance 0.20 m | MB-19 | caught |
| CURTIS-08: stop without the room limit | CURTIS-08 | not caught |
| STAIR-08: the droid checks Curtis before the stair traffic | STAIR-08 | not caught |
