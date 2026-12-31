# Cabin motion invariants (cross-actor)

These are the rules that the four moving actors (Milo, Curtis, the droid and Lucy) must keep
**towards each other** when the whole cabin runs in its production configuration. The other
motion areas are checked against them. `scripts/motion-soak.mjs` checks every rule on every
fixed 1/60 s tick, and `tests/obs-cabin-invariants.test.js` is a short version of it that runs in
the test suite.

## How the soak runs the cabin

The soak builds the cabin the way `src/obs/main.js` does: lines 58-64 and 117, then 386-409. It
uses `CabinStairs({right:true})`, `CrewMotion({planned:true})`,
`CatRoutine(care,{turns:true,mouseChase:true})`, `CabinBrain` with a scene stub, `DroidRoutine`,
and `CurtisRoutine({planned:true})` with the stairs and the shared `cabinBodies`. Each tick does
what the fixed step at main.js:476-481 does, in the same order:

1. the opening mouse check;
2. `stairs`, `care` and `airlock` update;
3. `curtis.update`;
4. `actor.waitingForVisitor = curtis.blocksCrew(...)`, then `actor.waitingForDroid = droid.blocksCrew(...)`;
5. `advanceCabinTraffic`;
6. `brain`, `droid` and `soundEvents` update;
7. the brain's delayed-call timers.

The soak has to stand in for some things the browser normally supplies:

- **Randomness.** `Math.random` is replaced by a seeded generator for the whole run. The same
  generator is also passed to `CatRoutine`, `CabinBrain`, `CurtisRoutine` and
  `CabinSoundEvents`. In production all of these default to `Math.random`, so this still gives a
  single random stream, as production has.
- **Start-up.** The scene is activated at t=0: `brain.beginWakeUp({waitForActivation:true})`
  then `releaseOpeningSleep()`. Curtis is `ready` at once, with no model download. The startup
  lighting counts as done, and Lucy's run rig exists from t=0, so the opening mouse can appear as
  it does in production.
- **The renderer's feedback.** The only state the view writes back that affects motion is the
  facing it reports (`actor.viewYaw` at view.js:486, `routine.viewYaw` at curtis-view.js:103).
  The soak replaces it with the yaw the figure turns toward (characters.js:248), without the
  view's smoothing. The turn-before-walk timings are therefore close to production but not
  identical. `--no-view-yaw` leaves this out.
- **Audio.** Audio is a silent stub. `CabinSoundEvents` still runs and still draws its random
  numbers.

Each actor's position is the one the traffic code itself uses:

| Actor | Position used |
| --- | --- |
| Milo | `worldActor` with `crewDepth` (the smoking depth); the lounge pose from `loungeWorldPose` while he lounges |
| Curtis | `trafficPosition` (his position plus the side-step `passOffset`) |
| The droid | `position` |
| Lucy | `worldCat` plus her `elevation` |
| Any walker on a stair trip | its stair position, `stairs.position(walker)` |

Some actors are left out of the checks at some times:

- Curtis is absent while he is not `active`.
- The droid is absent while it is docked.
- Lucy is absent while she is hidden in a wall passage or during the scripted bunk wake-up.

### Running and replaying

```
node scripts/motion-soak.mjs --seeds 1..32 --minutes 30          # summary table (parallel by seed)
node scripts/motion-soak.mjs --seeds 1..32 --minutes 30 --json   # full result, with the first and worst counterexample per seed
node scripts/motion-soak.mjs --seeds 11 --minutes 3 --trace 139..141 --every .0166667
                                                                 # replay one seed and print every actor each tick in a window
node --test tests/obs-cabin-invariants.test.js                   # short version, under 60 s
```

A counterexample is identified by its seed and its time. The run is deterministic: the test
checks that one seed gives the same result twice. Run with `--trace` from a few seconds before
the reported time to watch the counterexample happen.

## Status after round 2 (2026-12-02)

After the four units were merged, the soak found violations that no unit showed on its own. They
were fixed in a second round (branches `omh-r2-cat` and `omh-r2-droid-curtis`, then commit
0fe2312b). With those fixes **every invariant holds** in:

- 64 seeds × 30 min (seeds 1..64);
- 64 fresh seeds × 30 min (seeds 65..128, not used while fixing);
- 17 seeds × 120 min (seeds 1..16 and 25, which include every long-run counterexample below).

| Fix | Counterexample (before) | Cause | Regression test |
| --- | --- | --- | --- |
| CABIN-CAT-01..03 | Milo/Lucy 0.158 m (seed 11); Lucy stalled 60.25 s (seed 28); stair merge 0.633 m (seed 17) | see cat-mouse.md | replays of seeds 11, 17, 28 |
| CABIN-DC-01 | droid and Curtis hold each other for good (seeds 10, 24, 28) | Curtis, waiting for the shaft, stepped aside onto the droid's lane: only the droid's current walk step was kept clear, and a short step ended just before him while the next ran through him. He now keeps clear of the droid's next 2.5 m of walk across its following walk steps (`droidWayAhead`), and does not count as "at the landing" a droid he holds himself. | replays of seeds 10, 24, 28 (mutation-checked) |
| CABIN-DC-02 | droid walks through a held Milo (seed 11: 0.266 m; seed 25: 0.138 m) | the droid looked only at Milo's body, not at the way he walks to clear it | replay of seed 25 |
| CABIN-CAT-04 | droid and Lucy wait for each other 2.8 s (seed 39) | a tick that ended in Lucy's turn on the spot kept her wait from the tick before | unit test of the reset; replay of seed 39 |
| CABIN-CAT-05 | the same pair for one tick | Lucy's plan can change after her wait was decided in that tick | the droid does not wait for a cat that waits for it, so the two flags are exclusive after the droid's update (both directions now carry the guard) |
| STAIR-23 | Milo jumps 0.097 m in a tick (seed 1, 120 min) | giving the stairs up after stepping onto the entry stretch put him back on the aisle line at once | he steps back along the stretch first; STAIR-23 property in obs-pbt-stairs-ladder-crew (no longer todo) and a replay |
| STAIR-23 step-back (review) | in a planted case the step back came to 0.334 m of someone standing behind him, and to 0.438 m of a walker behind on the same trip | the step back had no clearance check | `CabinStairs.backHeld`: he steps back only where he comes no closer than the body space or the stair clearance, else stands, and after 10 s gives up from where he is; properties in obs-pbt-stairs-ladder and obs-pbt-stairs-ladder-crew (mutation-checked) |
| CABIN-DC-03 (review) | the droid claimed the shaft over Curtis queued 17 s for the same stretch (seed 8, t=775.23 s) | when a walk set off its look-ahead dropped, so for one tick he no longer counted as entering and his place in the queue was wiped | he keeps his place, since when he queued, while the shaft is still ahead of him; LADDER-QUEUE replay (mutation-checked) |

**Change to the checker (STAIR-SPACING).** Two counterexamples (seed 8: Milo 0.273 m behind Lucy;
seed 1: Lucy 0.494 m behind the droid) were a walker standing still at its entry while an earlier
walker, with the right of way, passed in front of it where an exit or entry stretch meets that
entry. The follower did not close the gap; the actual body distance stayed 0.53 m and 0.63 m, above
the crew/cat and droid/cat clearance of 0.38 m. STAIR-SPACING now counts a tick in which the gap is
closed: the follower's trip position advanced, or the walker in front stepped back (its position
fell, as when giving the stairs up). Being passed while standing is held to CLEARANCE. With the
stair spacing rule removed from the traffic, the checker still reports close following at once
(seed 4). A leader stepping back into a standing follower counts as closing by the rule's
definition; the first, follower-only version of this change missed that case (the review's planted
case: 23 ticks under the old rule, none under that version). This last case was not replayed
through the soak checker, because the step back no longer comes that close.

The status column of the table below is the first survey, before any fix.

## The busy-ladder change (2026-12-02)

Milo and the droid now take the stairs when the ladder they would wait for is in use (Curtis keeps
the quicker way; see obs/README.md). That put Milo on the stairs, and at the far ends of the decks,
in places and at moments the earlier soaks never reached, and the 128 × 30 min soak found three
failures that the change exposed rather than wrote:

| Fix | Counterexample (before) | Cause | Regression test |
| --- | --- | --- | --- |
| STAIR-17 | Milo/Lucy 0 m (seed 73, t=743.283 s) and 0.045 m (seed 75, t=386.6 s) at the left tower's middle-deck entrance | the up and the down ways into and out of the stairs run head-on along one landing line there, and a walker that had not yet set off never applied the crossing rule (every trip starts inside its crossing): Milo and Lucy held each other, and the earlier walked through him | a walker that has not yet set off waits for anyone in its crossing going the other way (`CabinStairs.unstarted`), not counted toward `stuck` while that one moves; roles in a crossing carry the direction. Pbt STAIR-17 and a replay of seed 73 (stairs-ladder.md; seed 75 no longer comes to the scene after Review R1) |
| CABIN-MC-01 | Milo and Curtis hold each other for good (seed 122, t≈176.5 s to the end of the run) | by the right tower Milo came to the lounge from the right and met Curtis head-on in front of the lounge table, where Milo's way bulges out to Curtis's passing lane, so Curtis's side-step does not clear him | held there by Curtis, who waits for him in turn, for `VISITOR_BACK_OFF.after` (1 s), Milo steps back the way he came (1.6 m) and then walks on (`visitorBackOff` in state.js). Unit test in obs-ladder-busy (seed 122 no longer comes to the scene after Review R1, so it is not replayed) |
| CABIN-CAT-06 | Milo/Lucy 0.32 m (seed 10, t=3360.217 s, 120-min run) | Milo's way bulges out in front of the lounge table to 0.32 m from Lucy's lane, and only her crossings held him: he walked past her standing there | he stops short of her standing or walking in her lane (`CAT_CROWD.pass` 0.45 m, as far ahead as he still goes), and after `CAT_CROWD.after` (0.6 s) she gives way along her lane, away from him. A scene test in obs-cabin-invariants, Lucy at five places and Milo from either side (fails without the rule: 0.329 m); seed 10 no longer comes to the scene |
| CABIN-CC-01 | Lucy and Curtis hold each other for good in front of the lounge table (seed 3, t≈82 s on; came to the scene when her way down from the berth changed) | giving way to Curtis along her lane, Lucy stopped short of Milo's place in the aisle (`crowdsCrew`) while he sat on the sofa behind the table; Curtis meanwhile waited for her | the brain marks him as `actor.settled` while he sits there, not on his way in or out, and she then walks by. Test `WAIT: Lucy walks by in front of the lounge table …` in obs-cabin-invariants |
| CABIN-CC-02 | Lucy and Curtis hold each other for good before the lounge seats (seed 103 of the 140 half-hours, t≈1564 s on) | she leapt off the sofa to 1.2 m from where she had sat, 0.2 m beside his way in to his seat, just as he set off again after waiting for Milo; on her way out she and he, stepping aside for her, then stood in one line | she gets down right before the seat (`SOFA_DESCENT` in lucy-descent.js), 0.3 m farther from his way in. That alone ends it wherever she waits for the one who holds him up (832 meetings, before: 390 standoffs). Where she does not, she now walks round him (`CAT_GIVE_WAY.open`/`.past` in state.js: a started step out to her lane is given up for a way round, where the cabin is open; 72 meetings, without it: 22). Tests in obs-lucy-sofa |
| CABIN-CC-03 | Lucy and Curtis hold each other for good before the coffee machine (seed 56 of 60 half-hours, t≈657 s on) | giving up following Milo she was told to stay where she was (`goTo` to her own x). In her lane before the sofa that x counted as a place on the sofa: she went back, hopped up and walked along the seat, on past its end, through the air to where she had stood, and met Curtis there | a `goTo` with `stay` keeps her where she is, on the seat or in her lane (`CatRoutine.endFollow`, and when she gets out of somebody's way); test in obs-lucy-sofa |
| CABIN-CC-04 | Lucy waits 62.9 s at the edge of the sofa for Curtis to get up (seed 105 of 120 half-hours, t=1041-1104 s; eight more waits of over 10 s in the 120), and Milo sits down into her meanwhile | Curtis kept the place she comes down to free of her as long as he was within 1.4 m of the edge of the seat, and where he sits is 1.32 m from it. He sits for 25-45 s, and as long as Milo sits there too | she gets down while he sits there: her way down leads away from him, never nearer than 0.9 m (`CurtisRoutine.blocksCat`), and he does not get up until she is off the seat (`leaving` in `update`; rising then he stopped her half way, and they met at 0.52 m). Property in obs-lucy-sofa (fails without either half); no such wait in the 120 half-hours after. Coming up onto the seat she still waits for him |
| Review R1 | Milo, switched to the stairs while held up for the ladder, still stood 10-15 s beside it (11 of 34 switches in 30 × 15 min; seed 23, t≈115.8-140 s) | the nearer tower was often beyond the ladder, and the way there passes it, where its user holds anyone going by (`ladderHoldsCrew`) | he rounds a busy ladder only by a tower on his side of it (`CabinStairs.tripBeside`), and otherwise waits for the ladder; property tests in obs-ladder-busy (0 of 34 after the fix) |
| Review R2 | the droid's feet moved 0.19-0.26 m in a tick when it turned for the stairs (36 of 71 switches) | the turn that replaced the head turn did not carry the last walking footprints (`entryWalk`) | it carries them over |
| STAIR-18 | Milo/droid 0.187 m (seed 25, t=5717.433 s, 120-min run) | the droid leaving its dock stopped at the edge of Milo's way off the top of the left stairs; that way was measured at samples 0.1 m apart which slid along it as he walked, so the droid read out of it and then in it, walked on in front of him, and the two held each other until he pushed by after `T.body.limit` | `blocksBystander` measures to the way's segments; pbt STAIR-18 (stairs-ladder.md) |
| CABIN-CAT-07 | Milo/Lucy 0.32 m (seed 25, t=7122.683 s, 120-min run) | after CABIN-CAT-06 Milo stopped short of her, but she walked on in her lane up to him | she does not walk within `CAT_CROWD.pass` of him either, and after `CAT_CROWD.after` turns back out of his way (`CatMotion.crowdsCrew`); the scene test of CABIN-CAT-06 covers both sides |
| CABIN-CAT-08 | Milo sits down beside Curtis right into Lucy: 0.2 m for 12.7 s (seed 18 of 120 half-hours, t=683 s); set up on purpose, in 71 of 72 arrangements with her on the sofa, for up to 40 s | his seat there (7.25 m) is at the edge where she gets up onto the sofa and down (7.37 m), and nothing told her that he was coming: she lay there, or went there to get down, was held by him before the way down and settled where she was | she makes room as he makes for that seat (`CatRoutine.makeRoom`, `actor.seatX`) and stays at the far end (7.92 m, since LUCY-SOFA-TAIL 7.79 m) until he has left it; called to her food she goes then. He waits, standing there, until she is out of his place, 4.5 s at most in the arrangements tried (`CabinBrain.waitsForLucy`, bounded at 10 s). Test in obs-lucy-sofa (each part taken out fails it); film in studies/lucy/preview/sofa-room.mp4. Beside Milo alone on his own seat (8.36 m) she lay 0.47 m from him: asleep, up to 15 cm in him; put right with LUCY-SOFA-TAIL (cat-mouse.md) |
| CABIN-MD-01, -02, -03 | Milo/droid 0.09 m behind the pilots' chairs (seeds 24 and 118 of 120 half-hours; in an earlier version seed 91, where the droid stood there for over 180 s), and at the top of the left stairs 0.369 m with the droid on its way into its dock (seeds 86, 98, 119), 0.275 m with it on its way out and 0.19 m with Milo sent elsewhere there (both found in a review, not in the soak) | behind the chairs (`CONSOLE_PASSAGE`) only one of them gets through at a time, and each waits outside while the other is in it. But the left stairs end at its very edge and nothing holds him on them, so Milo walked in while the droid, sent round by the ladder because he was on the stairs, was already inside; there it stopped for him, 9 cm from his line, and after `ROBOT_DETOUR.moment` (1.5 s) he pushed by. And between its dock and its lane the droid stopped half way across his lane, before the stairs, for a Milo who waited for it | the droid goes in only if it is through before a Milo coming up the stairs is there, and once inside walks on out (`DroidRoutine.crewHasPassage`); it does not cross his lane while he comes by there (`crewComesBy`); he does not wait for a droid that stands to let him by (`lettingCrewPass`), and carried a little way in he waits as he would outside (`blocksCrew`). Properties in obs-pbt-console-passage: all fail without the change, and with any one part of it taken out one of them does |
| CABIN-MD-04 | Milo, on his way down the left stairs, turns round at the top, walks 0.2 m back, turns again and only then goes down: 7 s (found on film; 2 of 121 stair trips in 24 half-hours, 7.4 and 6.9 s) | held for a moment as he walks into a trip (here for the robot beside him) he comes to his stop up to 0.69 m past its start, and that start then lay behind him | he sets off from where he stands (`CrewMotion.leadIn`), and past the start his lane is the trip's own line (`STAIR_LEAD` and `walkwayFor` in cabin-walkway.js, `laneAhead` for the feet), so that he neither steps to the side where it turns off the aisle nor when he is called away from there. Sent to another deck from there he first goes back into the aisle (`walksOn`; a review found him put 0.51 m to the side), and what the stair walk stands him on by where it takes over is eased in (`MiloPoseBlend.begin({walking})`, 0.05 m in one tick without). From farther in than `STAIR_LEAD.from`, held a second time, he still goes back. Tests in obs-stair-lead: with any one part taken out one of them fails |
| CABIN-ST-01 | the foot Milo or Curtis stands on slides as he walks into the stairs: 0.11 m on and back in 0.3 s, then 6 to 14 cm a step up to the first tread (0.32 m in all over 32 ways in; found on film) | where the walk of the aisle hands over to the stairs' own, the pose shown last was carried along with the body and faded out, standing foot and all; and between the two walks, mixed on the last metre of floor, a standing foot has two places | only what the two poses differ by is let go of, counted from where each joint was going (`MiloPoseBlend.begin({walking})`); while the two are mixed a standing foot is held to the deck and let go of as it swings, the heel coming up where the leg would be stretched (`StanceHold` in stance-hold.js, both men). 0.02 m in all after. Both go by the cabin's own clock (`passed`): a screen quicker than its 60 steps a second draws some moments twice, and by the screen's clock most of the slide was still there at 120 Hz. His legs are given back as the walk had them before the next pose (`StanceHold.release`), or a turn on the spot, as he waits there, tips his boots over. For the way out see CABIN-ST-02. Tests in obs-stance-hold |
| CABIN-ST-02 | on the way out of the stairs the foot he stands on slides about 0.1 m a step and turns under him by up to 60 degrees; up on LEVEL 1 his body turns ten degrees in one picture where the trip ends (measured on the page, going after what CABIN-ST-01 had left) | going up, the way out bends sharply twice, and the aisle's walk laid its feet out from the body, so they swept round with it; held to 0.08 m, a foot was let go of halfway. The lane he was laid along ended with the trip, though the aisle bends out behind the pilots' chairs right there. The walk planned anew in the aisle drew the foot just come down on by 0.04 m, and set both feet 9 mm to the side at once (`MiloWalker.adopt` counted the walking line's offset twice) | on a trip the aisle's walk is laid along the line as in the aisle (`cycleWalkState` with a `lane`: `laneOnTrip`, which runs on into the aisle, as `laneAhead` runs back onto the trip he came by, `gait.cameBy`); a foot is held up to 0.16 m, and the one he has on the floor as the trip ends until he lifts it, both men; the foot just come down keeps its place in the new plan (`retarget({down})`). Milo up to LEVEL 1 on the page: 99 mm to 7 mm on the way out (the same at 120 Hz), 59 to 33 mm in the first 1.2 m of the aisle (some 12 mm a step are the roll from heel to toe); Curtis 92 to 104 mm to 3 to 13 mm. Feet laid along so tight a bend would wring ankle and hip: there (`tight`) the foot left behind turns on its toes with the hips (`PIVOT` in lane-walk.js), the thigh takes most of a turned foot's angle, and a foot hanging toes down goes with the leg (`ANKLE_TURN`, `HANGING` in mocap-walk.js; tests in obs-leg-joints). A review found four faults of a first version, each with its test now: a foot held for a set way past the stairs slid 3 to 4 cm under him where he stopped there (every smoke); going on after a wait he turned 16 degrees at once (`laneFacing`, also while he waits); the heel, raised for the held foot, dropped at once (`StanceHold` lets it down over 0.09 s); on the bend a foot out of the leg's reach snapped the knee straight (`easeReach`). Tests in obs-stance-hold: with any one part taken out one of them fails. Left as it was: a foot is still dragged by some 0.25 m where he is stopped within 2 cm of 0.16 m off the stairs, and by 0.2 m at the corner of the lounge table (`MiloPoseBlend` takes a hand's movement for a jump and keeps his pose while he goes on); held up on the last metre of floor before the stairs, or going on from there, his legs change from walking to standing in one picture (twice in 43 trips) |

With these fixes every invariant holds in 128 seeds × 30 min (seeds 1..128) and in 17 seeds × 120 min
(seeds 1..16 and 25). Closest pairs over both: Milo/droid 0.403 m, Milo/Lucy 0.452 m, Milo/Curtis
0.562 m; longest mutual holds: Lucy/Curtis 2.5 s, Milo/Curtis 0.983 s, Milo/droid 0.883 s. Over 24 seeds
× 30 min, Milo's time held up for the ladder fell from 1787 s to 17 s and the droid's from 1379 s to
26 s (Curtis's from 463 s to 171 s, as the others leave the ladder to him).

## The invariants

Each check records one *episode* for each uninterrupted run of ticks in which a rule fails. For
every episode it keeps the first counterexample and the worst one.

The status column gives the result of 32 seeds × 30 minutes (seeds 1..32). The longer
32 × 120-minute run is described [further down](#longer-runs-32-seeds--120-minutes-first-survey-all-fixed-since).

| Id | Statement | Bound and its source | Status (32 × 30 min) |
| --- | --- | --- | --- |
| EXCEPTION | No tick throws. | — | holds |
| NAN | Every position (all four actors), every brain need, Lucy's needs, the clocks, the droid's battery and yaw, and Milo's and Lucy's headings stay finite. | — | holds |
| WAIT-60 | No actor keeps a waiting flag up for more than 60 s in a row (see [what counts as waiting](#what-counts-as-waiting)). | 60 s; the cabin traffic test uses 45 s for a mutual hold | holds; longest: Lucy 57.9 s (seed 28, t=472.6 s), Curtis 49.7 s, droid 31.9 s, Milo 28.0 s |
| STALL-60 | An actor with somewhere to go does not stay within 5 cm of one point for more than 60 s (see [what counts as somewhere to go](#what-counts-as-somewhere-to-go)). This also catches a hold that flickers on and off every tick, which WAIT-60 cannot see. | 60 s, 5 cm | holds; longest: Lucy 59.8 s (seed 28, t=472.7 s), Curtis 50.3 s, Milo 28.8 s, droid 15.5 s |
| MUTUAL-HOLD | Two actors never hold each other at the same time for longer than the pair allows (see [the pairs](#mutual-hold-pairs)). | Milo/Lucy 0 s and droid/Lucy 0 s (state.js:571-572, survey CM-09); Milo/Curtis 45 s (obs-curtis-cabin-traffic); Milo/droid 10 s (`ROBOT_DETOUR.limit`); droid/Curtis 45 s; Lucy/Curtis 45 s | holds; longest: Milo/Curtis 0.7 s |
| CLEARANCE | Two bodies on the same level (height difference under 1.0 m) keep a minimum horizontal centre-to-centre distance, which depends on the pair (see [the allowances](#clearance-allowances)). | per pair | **fails for Milo/Lucy** (5 seeds; the bowl case, fixed since: CABIN-CAT-01, see below); every other pair holds |
| TELEPORT | No body moves further in one tick than its speed allows (see [the step bounds](#teleport-step-bounds)). | per actor | **fails for Lucy** (6 seeds); Milo, Curtis and the droid hold |
| LADDER-MUTEX | Any two ladder users have remaining vertical sweeps that do not conflict (`ladderPathsConflict` is false, so they are at least `LADDER_BODY_CLEARANCE` = 2.10 m apart). Curtis and the droid never climb without a claim (`step.kind==='climb' && age>0` implies `ladderClaim`). Milo holds no claim; he counts as a user from the moment he may set off along a climb (`climbing`, and either he is off the deck or not held by Curtis or the droid). | ladder-traffic.js | holds |
| STAIR-SPACING | On one tower, a walker never comes closer than `STAIR_TRAFFIC.clearance` (1.0 m, or 0.7 m with Lucy) minus 5 cm to the walker in front of it going the same way in its lane (`across < width` 0.42 m, height difference under 1.2 m). This does not apply once either walker has been waiting for `patience` (20 s). | stair-traffic.js:33,152 | holds; closest gap 0.697 m (two walkers with Lucy, seed 4) |
| VISIT-FINISH | Every pending movement ends within its bound (see [the bounds](#visit-bounds)). | 600 s for a Curtis visit and a droid job; 300 s for a Milo trip and a Lucy trip | holds; longest: Curtis visit 323 s, droid job 265 s, Lucy trip 142 s, Milo trip 79 s |

### What counts as waiting

| Actor | Waiting when |
| --- | --- |
| Milo | he is busy and any of `waitingForHatch`, `waitingForCat`, `waitingForDroid`, `waitingForVisitor`, `waitingForStairs` or `stairWaiting` is set, or his stair walker is waiting |
| Curtis | he is active and `waiting` is set, or his stair walker is waiting |
| The droid | it is undocked and `waiting` is set, or its stair walker is waiting |
| Lucy | `waitingForCrew`, `waitingForDroid` or `visitorHold > 0` is set, she has a `stairWait`, or her stair walker is waiting |

### What counts as somewhere to go

| Actor | Has somewhere to go when |
| --- | --- |
| Milo | `busy` |
| Curtis | active, with a `walk`, `stairs` or `climb` step |
| The droid | undocked, with a `walk`, `stairs` or `climb` step |
| Lucy | `busy`, not hidden, and not in the bunk wake-up |

### Mutual-hold pairs

Each pair is "holding each other" when the condition below is true in the same tick. The code
attributes each of these holds to that particular other actor.

| Pair | Both conditions true at once |
| --- | --- |
| Milo/Lucy | `actor.waitingForCat` and `cat.waitingForCrew` |
| Droid/Lucy | `droid.waitingForCat` and `cat.waitingForDroid` |
| Milo/Curtis | Milo is busy and `waitingForVisitor`, and Curtis is `waiting` |
| Milo/droid | Milo is held by the droid (`waitingForDroid`, or `robotWait > 0`), and the droid is `waiting` with `crewWait > 0` |
| Droid/Curtis | `curtis.blocksDroid(droid)`, the droid is `waiting`, and Curtis is `waiting` |
| Lucy/Curtis | Lucy has `visitorHold > 0` and Curtis is `waiting` |

### Clearance allowances

The checks leave out:

- anyone on the ladder;
- Curtis in a seat step (`sit`, `relax` or `stand`) when paired with Milo or Lucy, because they
  share the sofa;
- Milo lounging with Lucy on the sofa.

| Pair | Minimum distance | Source |
| --- | --- | --- |
| Milo/Curtis | 0.45 m | the "short of touching" allowance at curtis-routine.js:563-566; the nominal `CREW_CLEARANCE` is 0.72 m |
| Milo/droid | 0.40 m | `ROBOT_DETOUR.brush`, and the droid's arm's-length stop with `robotWait` at droid-routine.js:346 |
| Droid/Curtis | 0.63 m | `blocksDroid` uses 0.64 m; obs-curtis-traffic tests use ≥ 0.63 m |
| Milo/Lucy, droid/Lucy, Lucy/Curtis | 0.38 m | `STAIR_TRAFFIC.body.cat`, the only body distance documented for the cat |

Closest distances seen in 32 × 30 min:

| Pair | Closest | Allowance |
| --- | --- | --- |
| Milo/Curtis | 0.713 m | 0.45 m |
| Milo/droid | 0.422 m | 0.40 m |
| Droid/Curtis | 0.640 m | 0.63 m |
| Droid/Lucy | 0.640 m | 0.38 m |
| Lucy/Curtis | 0.620 m | 0.38 m |
| Milo/Lucy | **0.145 m** | 0.38 m |

### TELEPORT step bounds

Each bound is about twice the actor's fastest authored speed:

| Actor | Bound per tick | Fastest authored speed | Largest step seen |
| --- | --- | --- | --- |
| Milo | 0.045 m | about 1.6 m/s, survey CREW-05 | 0.031 m |
| Curtis | 0.045 m | about 2 m/s, survey CUR-CONT | 0.032 m |
| The droid | 0.035 m | — | 0.015 m |
| Lucy | 0.075 m | `RUN_SPEED` 2.64 m/s plus 0.06 m/tick in y and z, survey CM-02 | **1.389 m** |

These moves are not checked, because a pose rather than the body position carries them, or
because the actor appears or disappears:

- Milo's and Curtis's ladder climbs;
- Curtis's seat steps (`sit`, `relax`, `stand`);
- Lucy appearing or hiding, and Curtis arriving or leaving.

### Visit bounds

| Movement | Bound | Counted while |
| --- | --- | --- |
| A Curtis visit | 600 s | he is `active` |
| A droid job | 600 s | it is undocked |
| A Milo trip | 300 s | he is `busy` |
| A Lucy trip | 300 s | she is `busy` (not during the bunk wake-up) |

## Failures found by the first survey (all fixed since, see the round-2 status above)

### CLEARANCE Milo/Lucy: Lucy leaves the bowl past Milo's feet (fixed, CABIN-CAT-01)

Lucy stands at the bowl (world x −7.883, depth −0.20), behind the crew aisle. Milo walks up the
aisle and stops close by (the bowl's `atBowl` exemption lets him). Her depth step back to her lane
counted as a crossing already in progress from its first tick (`z < catZ − .08`), so it held Milo
but never her, and she walked across the aisle through the place where he stood. On the merged
hardening branch this was every Milo/Lucy clearance failure of 64 × 30 min (8 seeds, worst 0.158 m,
seed 11 t=140.35 s) and of 16 × 120 min (5 seeds, worst 0.030 m, seed 16 t=2742.183 s).

Fixed in `CatMotion.crossing`: standing at the bowl spot, her crossing is in progress only once she
has stepped; until then she waits for whoever is in it. See cat-mouse.md, "Lucy and the crew in the
whole-cabin soak", which also has the two related fixes (CABIN-CAT-02: a crew member standing still
held her for the whole crossing band, up to 83.5 s; CABIN-CAT-03: a walker stepped into the stair
lane just in front of another, the STAIR-SPACING 0.633 m of seed 17). The test file replays seeds
11, 17 and 28.

Still failing for Milo/Lucy: **Milo's walk to the smoking ledge passes Lucy stopped at the foot of the
left stair tower** (64 × 30 min: seed 12 t=1217.05 s, 0.295 m; 16 × 120 min: seeds 4 and 12). She
has come off the stairs behind him and stopped at the stair traffic's arm's length (0.5 m); then the
smoking visit's authored approach walks him from the aisle to the ledge (z 0.78 → −0.50) 0.3 m from
her. `smoking-visit.js` has no hold. This is item 3 of the longer runs below; the test file keeps it
as a `test.todo`.

```
node scripts/motion-soak.mjs --seeds 12 --minutes 21 --trace 1210..1218
```

### TELEPORT Lucy: the sofa hop snaps her back to the hop point

This fails in 6 of 32 seeds:

| Seed | Time |
| --- | --- |
| 24 | 775.55 s |
| 16 | 872.583 s |
| 26 | 1326.8 s |
| 13 | 1720.783 s |
| 2 | 1733.15 s |
| 20 | 1739.433 s |

Every case is the same jump: 1.389 m in one tick, from (8.11, 3.392, 0.89) to
(6.722, 3.422, 0.872).

Curtis held Lucy on the way to the sofa. After `CAT_GIVE_WAY.after` (2.5 s), she was given a
give-way walk of 1.4 m (state.js:550-554). The queued depth step and hop were left as they were,
and they assume she stands at `CAT_SOFA.floorX` (1005 px). She steps in at 1068.6 px, and the
hop flight interpolates from `floorX` (state.js:579-581). The first flight frame therefore puts
her back by 63 px.

This is the survey's CM-01/CM-02.

Replay:

```
node scripts/motion-soak.mjs --seeds 24 --minutes 13 --trace 774..776
```

The test file has this as a `test.todo`, which runs seed 2 for 29 minutes.

## Longer runs (32 seeds × 120 minutes, first survey; all fixed since)

These runs were made with `node scripts/motion-soak.mjs --seeds 1..32 --minutes 120`. Each seed
took 50-90 s of wall time with all cores in use. They turn up failures that 30 minutes
does not reach:

| Invariant | Seeds | Episodes | Worst |
| --- | --- | --- | --- |
| EXCEPTION, NAN, LADDER-MUTEX | — | 0 | still hold |
| CLEARANCE milo-cat | 19 | 25 | 0.016 m (seed 4, t=5980.117 s) |
| CLEARANCE milo-droid | 25, 26 | 2 | 0.138 m (seed 25, t=2497.65 s) |
| TELEPORT cat | 12 | 16 | 1.389 m every time |
| STAIR-SPACING (Lucy behind Milo) | 3, 10 | 2 | 0.367 m against 0.65 m (seed 3, t=4640.433 s) |
| WAIT-60 / STALL-60 | 4, 6, 25, 29 | 7 | 1320 s (seed 6) |
| MUTUAL-HOLD droid-curtis, milo-curtis | 6 | 2 | 1320 s |
| VISIT-FINISH (Curtis, droid, Milo) | 6 | 3 | Curtis visit open 1553.7 s at the end of the run |

The failures found in the longer runs:

1. **Droid/Curtis deadlock at the deck-0 rear-room doorway (seed 6).** From t≈5879.5 s until the
   end of the run, nobody moves. Curtis is walking out of the rear room at (-1.880, 6.784, 0.851).
   The droid stands on its lane at (-2.006, 6.784, 1.480), going to the bowl with food. Their
   centres are 0.640 m apart, which is exactly `blocksDroid`'s radius. Curtis holds for the droid
   (it is an obstacle of r 0.64), and `curtis.blocksDroid` holds the droid. Neither ever moves.
   Milo arrives later and is held behind Curtis (`waitingForVisitor`). The droid's job and
   Curtis's visit never finish.
   - Survey's DROID-CURTIS-GAP holds, at exactly 0.640 m, but the pair can lock at that distance.
   - The Curtis/droid mutual hold (limit 45 s) first fails at t=5924.517 s.
   - Replay: `node scripts/motion-soak.mjs --seeds 6 --minutes 99 --trace 5875..5885`.
2. **The droid walks through Milo at the deck-2 rear-room doorway.** Seed 25 at t=2497.65 s:
   0.138 m. Seed 26 at t=3122.95 s: 0.257 m. In both, the droid walks the depth walk at x −1.88
   across the crew lane. Milo stands there, held for the stairs. This is the survey's
   DROID-MILO-CLEARANCE: after `crewWait` reaches 1.5 s, the droid walks on whatever the distance,
   because a held Milo counts as "not going to move".
   - Replay: `node scripts/motion-soak.mjs --seeds 25 --minutes 42 --trace 2485..2498`.
3. **Milo/Lucy clearance also fails at the foot of the left stair tower on deck 1.** This is
   separate from the bowl case. Seed 23 at t=4541.367 s: 0.109 m, with Milo held for the stairs
   at x −12.15 and Lucy walking at x −12.04. Seed 1 at t=3982.867 s: 0.331 m, with Milo smoking
   at the ledge at x −11.75 and Lucy passing at depth 0.29. The bowl case recurs in 17 more seeds,
   down to 0.016 m (seed 4, t=5980.117 s). The bowl case is fixed (CABIN-CAT-01); the smoking-ledge
   case is not (above).
4. **STAIR-SPACING: Lucy behind Milo in one lane.** Seed 3 at t=4640.433 s: 0.367 m against
   0.65 m. Seed 10 at t=6343.167 s: 0.525 m. In both, Milo is on a deck-1 or deck-2 trip by the
   left tower.
   - Replay: `node scripts/motion-soak.mjs --seeds 3 --minutes 78 --trace 4639..4641 --every .0166667`.
   - Fixed (CABIN-CAT-03): at a merge of two entry stretches the later walker now keeps its clearance
     from the earlier one's way ahead (`CabinStairs.blockers`), so it can no longer step into the
     lane just in front of it. No STAIR-SPACING failure in 64 × 30 or 16 × 120 min.
5. **Long one-sided waits that end by themselves.** These are not mutual. They are bounded only
   by the other actor's activity (survey CM-28):
   - Lucy waits 119.8 s at the bowl crossing while Milo stands at the plant during a harvest
     delivery (seed 29, t≈4688-4808 s). The same thing happens for 60 s in seed 6 at t≈3754 s.
     Fixed (CABIN-CAT-02): someone standing still holds her only within `CAT_CLEARANCE` (0.62 m)
     of her crossing; the plant is 0.95 m from it. Her waits for the lounge (sofa crossings) end
     after `CAT_GIVE_WAY.after` with a rest. Longest Lucy wait now: 49.0 s in 64 × 30 min, 40.4 s
     in 16 × 120 min.
   - Curtis waits 106.2 s near the sofa at (6.507, 3.392, 1.294) with Lucy resting in her lane
     beside him (seed 25, t≈2285-2391 s). The cause has not been diagnosed.
   - Curtis waits 60.65 s at the top of the ladder for his first climb while Milo is walking on
     deck 1 (seed 4, t≈2899-2960 s). This is just over the bound.

The survey's CUR-MILO-LIVELOCK and CUR-STOP-BOUND did not occur in these 32 × 120 minutes.
STALL-60 and VISIT-FINISH would report either of them. CUR-MILO-CLEARANCE also did not occur:
the closest Milo/Curtis distance was 0.649 m.

## Survey findings this harness has to catch

These were reported by the unit surveys. Their seeds come from survey scripts whose
construction order differs from production (no opening-mouse draw, no airlock, no sound events,
no timers, no view facing), so their seeds do not carry over to this harness.

| Survey id | Checked here as |
| --- | --- |
| CUR-MILO-LIVELOCK (survey seed 23: the two-tick alternation next to the sofa) | STALL-60 for Milo and Curtis. WAIT-60 and MUTUAL-HOLD reset every tick in an alternation. Not seen in 32 × 120 min. |
| CUR-MILO-CLEARANCE (survey seed 15, t≈6107 s, 0.343 m) | CLEARANCE milo-curtis, against 0.45 m. Not seen; the closest is 0.649 m. |
| DROID-MILO-CLEARANCE (a unit repro: an idle Milo at the rear-room doorway, 0.005 m) | CLEARANCE milo-droid, against 0.40 m. Holds in 32 × 30 min (closest 0.422 m). **Reproduced** in 120-minute runs: seed 25, 0.138 m. |
| CUR-STOP-BOUND / CUR-LIVENESS-VISIT (survey seed 11, t≈5434 s) | VISIT-FINISH for Curtis (600 s) and STALL-60. The runaway was not seen. VISIT-FINISH does fail, through the new droid/Curtis deadlock (seed 6). |
| CM-01 / CM-02 (the sofa hop jump) | TELEPORT cat. Reproduced here. |
| CM-09 (no mutual crew/cat or droid/cat wait) | MUTUAL-HOLD with a bound of 0 s. Holds. |
| LADDER-MUTEX | LADDER-MUTEX. Holds. |
