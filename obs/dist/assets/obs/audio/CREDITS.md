# TARAIRON cabin sound effects

Original library selected on 2026-10-05. There are 27 clips under **CC0 1.0 Universal**.
License: https://creativecommons.org/publicdomain/zero/1.0/
The bed lid is under the **Pixabay Content License**, not CC0.
The user-supplied power-on edit below has an unverified license.
No remotely streamed audio. Do not describe the complete library as CC0.
Attribution is retained here voluntarily, including the exact source and edit recipe.

## Coffee machine — approved A, 2026-10-27

- Author: bassimat, **Nespresso Machine Making Coffee and Coffee Drops**, #832445.
- Source and explicit CC0: https://freesound.org/people/bassimat/sounds/832445/
- Public preview: https://cdn.freesound.org/previews/832/832445_15636277-hq.mp3
- Source MP3 SHA-256: `f5310446a82c685432bd4d047b505d86dfbb6e17f1be0536d3d698bbfd70978e`.
- The user selected audition A, then requested its first 20 seconds. The audition
  recipe and hash are in `studies/audio/coffee-samples/SOURCES.md`.
- `coffee-machine-a-20s.wav`: exactly 20 seconds, mono 22,050 Hz PCM16,
  882,044 bytes, SHA-256 `3755c641df7fa0343607b9de0b0901f334433b80d4d3e0b8c26fc87dfc6504d4`.
- Preserve the audition's pitch, speed and level; add only an 80 ms end fade.
  No repeating loop, stretched extraction or synthetic layer. Playback gain .18,
  reduced from .24 at the user's request (25% lower, approximately -2.5 dB).
- One continuous coffee section includes 3.6 seconds of cup preparation, then
  exactly 20 seconds from button contact to extraction finishing. The cup remains
  under the spout until extraction and its sound stop. A 0.4-second settling pause
  leads into 11.6 seconds of drinking and returning the cup, without a section
  change or a grip reset. Drinking is silent. Sound originates at the machine,
  not the drinker's moving hand.
- Initial OBS loading skips this clip. It is loaded alongside Curtis's appearance
  before his visit. Pause/mute stop the voice; resuming an active operation uses
  its current source offset, never a replay from the button. Leaving or completing
  the section stops it. Normal camera/deck attenuation applies.
- Rebuild: `node studies/audio/pack-coffee.mjs [APPROVED_A_WAV]`.
- Preview: `curtis-study.html`, select the combined coffee section and enable sound;
  or `cabin-audio-study.html?scenario=curtisCoffee` for the audio-only scenario.

## Factory Warning Buzzer — qubodup / Freesound, 2026-10-10

- User-selected **Factory Warning Buzzer**, sound #832414, a recorded bridge-crane warning.
- Source and explicit CC0 license, checked 2026-10-10:
  https://freesound.org/people/qubodup/sounds/832414/
- Public HQ preview: https://cdn.freesound.org/previews/832/832414_71257-hq.mp3
- `factory-warning-buzzer.mp3` SHA-256: `36b798f34ec06999ff8de1377055516f1ad4b7423733fdc1db2474f0ad7e69aa`.
- Full 0–3.000 s → `factory-warning-buzzer.wav`: 132,344 bytes.
  Mono 22,050 Hz PCM16, 4 ms attack / 45 ms release, -9 dBFS peak.
  Original speed and pitch, no added layer, filtering or time stretching.
  Playback gain 0.38; one repeating voice heard throughout the cabin.
- Active only while the interior-hatch fault exists; verified recovery stops it.
  Existing mute, pause, hidden-tab and disposal controls stop the voice.
  Late loading starts the current warning without replaying old events.
- Rebuild: `node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY factory-warning-buzzer`.
- Preview: `/obs/emergency-lighting-study.html`, then enable the warning sound.

## Gentle pot simmer — Joseph SARDIN / BigSoundBank, 2026-10-09

- **Small Broth in a Pot**, sound #0492: a real pot simmering gently.
- Source and explicit CC0 license, checked 2026-10-09:
  https://bigsoundbank.com/small-broth-in-a-pot-s0492.html
- Public MP3: https://bigsoundbank.com/UPLOAD/mp3/0492.mp3
- `pot-simmer.mp3` SHA-256: `b7f11e07c5ab3e7f173556b3ac65365ce8a2d62bc93f0e7696f10195d1bfb3a5`.
- Source 2.000–6.120 s → `pot-simmer.wav`: 4.0-second loop, 176,444 bytes.
  Mono 22,050 Hz PCM16, high-pass 90 Hz / low-pass 5,000 Hz, 120 ms cosine
  crossfade at the join, -9 dBFS peak. Original speed and pitch; no synthetic
  bubbling, pitch sweep, time stretching or live filters. Playback gain 0.18.
- Only the existing `cook-stir` work phase enables the loop. It stops during
  waiting, serving, cleanup and cancellation. The source stays at the saucepan's
  liquid surface (-10.56, 1.305, -0.17), with normal camera/deck attenuation.
  One reused buffer/voice, independent of hand revolutions. Mute, pause and
  hidden tabs use the existing mixer cleanup; finished cooking never replays.
- Rebuild: `node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY pot-simmer`.
  Preview: `/obs/cabin-audio-study.html?scenario=simmer` uses the real droid
  action speed (16 authored seconds / DROID_PACE 1.6 = 10 seconds of stirring).

## Mouse chase — recorded rat squeaks and cat chirp, 2026-10-09

- Rat: Zabuhailo — **ratSqueak.wav**, recorded pet rat, not a synthesizer or mouth imitation.
  Source and CC0 license: https://freesound.org/people/Zabuhailo/sounds/143125/
  Public HQ preview: https://cdn.freesound.org/previews/143/143125_2580450-hq.mp3
  `rat-squeaks.mp3` SHA-256: `2f6d2447616474a89617db231600ed1d3947da499cde8a2304ba127667491937`.
  These rat recordings represent the fictional cabin mouse; not a house-mouse recording.
  - 6.840–7.180 s → `mouse-squeak-1.wav`: 0.34 s, 15,038 bytes, gain 0.12.
  - 7.780–8.160 s → `mouse-squeak-2.wav`: 0.38 s, 16,802 bytes, gain 0.10.
  High-pass 1,000 Hz / low-pass 9,000 Hz to reduce handling and background noise.
- Cat: dreamstobecome — **cat chirp.wav**, Queen Felicia's quiet chirping.
  Source and CC0 license: https://freesound.org/people/dreamstobecome/sounds/451250/
  Public HQ preview: https://cdn.freesound.org/previews/451/451250_7758073-hq.mp3
  `cat-chirps.mp3` SHA-256: `be493a43c91b5078eeaf8d08010382e7dec64e2d96197132bf2c26af048c6ab4`.
  6.320–6.960 s → `cat-chase-chirp.wav`: 0.64 s, 28,268 bytes, gain 0.18.
  High-pass 180 Hz / low-pass 7,500 Hz. A contented domestic-cat voice adapted
  for Lucy noticing the mouse, not a recording of an actual hunt.
- Both source pages declare CC0, checked 2026-10-09. Three short edits total
  60,108 bytes; originals remain outside the repository. Mono 22,050 Hz PCM16,
  4 ms attack / 45 ms release, -9 dBFS peak. No stretching, pitch change,
  synthetic layer, repeated syllables or live audio filters.
- One cat chirp at `notice`, two different squeaks at 0.65 and 2.8 seconds of
  the visible mouse's `run` phase. Cancellation and mouse-only crossings stay
  silent. Calls use each animal's own position and the existing distance/deck
  attenuation. Mute, late loading, pauses and seeks cannot queue old calls.
- Rebuild (the packer checks both source hashes):
  `node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY mouse-squeak-1 mouse-squeak-2 cat-chase-chirp`.
  Preview: `/obs/cabin-audio-study.html?scenario=mouseChase`.

## User-supplied Glitch 13 — cabin lighting starter, 2026-10-09

- User-provided local file: `Glitch 13.wav` from their `sounds` directory.
- Original author/pack/license: **not supplied / unverified**, not assumed CC0.
  Confirm the source pack's game-use and distribution terms before public release.
- Source SHA-256: `fa4f44b765b02483a070f48e2f8430dd4ad2b01d13295a6c7193ddc6d789272e`.
- `power-on-glitch.wav`: 1.05 s, mono 22,050 Hz PCM16, 46,350 bytes.
  Three source fragments, without synthetic oscillators, added reverb or loops:
  - 0.320–0.445 s placed at 0 s, relative gain 1, 8 ms attack / 45 ms release,
    high-pass 650 Hz / low-pass 5,400 Hz.
  - 0.620–0.750 s placed at 0.25 s, relative gain 0.82, 8 ms attack / 50 ms release,
    high-pass 650 Hz / low-pass 4,800 Hz.
  - 1.100–1.700 s placed at 0.45 s, relative gain 0.36, 35 ms attack / 280 ms release,
    high-pass 650 Hz / low-pass 2,600 Hz.
- Cosine fades and -9 dBFS peak normalization are baked into one file.
  Playback gain 0.24. One voice only when the dark cabin first powers up;
  muted/not-yet-loaded activations are not replayed later.
- Rebuild: `node studies/audio/pack-power-on.mjs SOURCE_DIRECTORY`.
  The full 12-second source stays outside the repository; the source is not edited.

## Bed movement: user-selected gas strut and pneumatic tray

- Revised 2026-10-09 from the user's specific reference around second 2.
  The generic air hiss is no longer used; the sliding tray is unchanged.
- Lid: Gavin Mogensen / Fronbondi_Skegs —
  **FOLEY - A Gas Strut Being Compressed, then Expanding Sound Effect** (#255504).
  Source: https://pixabay.com/ja/sound-effects/映画と特殊効果-foley-a-gas-strut-being-compressed-then-expanding-sound-effect-255504/
  License: **Pixabay Content License**, verified on the source page on 2026-10-09.
  https://pixabay.com/service/license-summary/ and https://pixabay.com/service/terms/
  This is not CC0. Use this derivative as part of TARAIRON's bed mechanism;
  do not redistribute it as a standalone sound library or downloadable SFX pack.
  The local study is an internal implementation preview, not a stock-audio service.
  Original download: `fronbondi_skegs-foley-a-gas-strut-being-compressed-then-expanding-sound-effect-255504.mp3`.
  SHA-256: `c8959326b07b18ccbb1d5d3d859afe0a53ae8a6c5990c485842efd925e1bcf59`.
  The 7.824-second original remains outside the repository.
- Tray: Joseph SARDIN / BigSoundBank — Pneumatic cylinder, small #3.
- Source and explicit CC0 license: https://bigsoundbank.com/pneumatic-cylinder-small-3-s1493.html
- Public preview used: https://bigsoundbank.com/UPLOAD/mp3/1493.mp3
- Source SHA-256: `d86d898453e835d6030b140add2a5f8e8b3bd1ab1906ab4c61800b6f89b799dd`.
- Actual seat-table pneumatic cylinder, edited to suggest the bed's mechanism;
  this is not a recording of this fictional bed. No synthetic motor, beep or added impact.
- `bed-piston.wav`: one extension, source 1.740–2.260 s (the user's roughly
  2-second reference), excluding adjacent handling, silence and contact clacks.
  The earlier 1.580–1.740 s onset was removed after the user reported it sounded
  like a voice. This is an edit description, not a claim of recorded speech.
  High-pass 180 Hz / low-pass 6,500 Hz; original speed, pitch and duration.
  No time stretching, varispeed, padding, repeated strokes, runtime loop,
  added hiss or synthetic motor.
  0.52 s, 22,976 bytes, 45 ms attack / 65 ms release, gain **0.18**.
  Playback rate is always 1 for opening, closing, waking and sealing, even
  with custom phase durations. The clip plays once at motion start and ends
  naturally; the 2.4–2.7-second lid animation is unchanged.
- `bed-slide.wav`: 1.4 s, 61,784 bytes, 120 ms attack / 200 ms release, gain 0.30.
  Unchanged: source 0.400–1.450 s, pitch 0.90, two equal tempo passes,
  high-pass 160 Hz / low-pass 3,200 Hz.
  Extending, entering, leaving and retracting follow the actual tray phases.
- Mono 22,050 Hz PCM16, cosine fades, normalized to -9 dBFS. One finite buffer
  per movement, stopped when the phase changes; no loops or runtime filtering.
  Sleeping, sitting/rising, cancelled approaches, seeks and stale events are silent.
  Bed-position distance attenuation uses the existing camera-aware mixer.
- Rebuild: `node studies/audio/pack-bed-piston.mjs pneumatic-cylinder-1493.mp3 GAS_STRUT_MP3`.
  The packer verifies the specified gas-strut source hash before writing.

## Historical source, no longer used — Kenney / Sci-fi Sounds 1.0

- Author: Kenney (https://kenney.nl)
- Source and license: https://kenney.nl/assets/sci-fi-sounds
- Commercial-use clarification: https://kenney.nl/support
- Download: https://kenney.nl/media/pages/assets/sci-fi-sounds/6b296f9ecf-1677589334/kenney_sci-fi-sounds.zip
- The low `Audio/spaceEngineLow_000.ogg` motor layers were removed from both
  hatch clips on 2026-10-09. The legacy filenames still contain `air-motor`,
  but the files now contain only the Vehicle compressed-air burst.
- The earlier `Audio/engineCircular_000.ogg` engine loop was removed on 2026-10-08.

## Nox_Sound — Foley_Object_Toolbox_Metal_Drop_Mono.wav

- Replaces the Kenney `impactMetal_medium_000.ogg` edit on 2026-10-09.
- Source and explicit CC0 license: https://freesound.org/people/Nox_Sound/sounds/556648/
- Public HQ preview used: https://cdn.freesound.org/previews/556/556648_9250976-hq.mp3
- Source SHA-256: `5d8ff98f449eddaa5a219514368d4fba9f7d74ca12ea60a7b100d0cc2f44fd6a`.
- The recording contains real metal-toolbox drops onto concrete, wood, gravel
  and grass. This edit uses one of the initial concrete contacts, not a recording
  of the ship's cases or metal floor.
- `toolbox-drop.mp3` 2.555–2.855 s → `metal.wav`: one 0.30-second contact,
  high-pass 45 Hz / low-pass 1,800 Hz, 3 ms attack / 100 ms release.
  Original speed and pitch; no oscillator, pitch slide, reverb or layered hit.
  The trailing shell rattle is excluded. Mono 22,050 Hz PCM16, -9 dBFS peak.
- Playback gain 0.20, supply landings at 0.85 relative volume, shelf placement
  at 0.45. Only cases use this clip: greens and served meals no longer trigger it.
  Shelf contact follows the visible halfway placement, not the end of the job.
- Rebuild: `node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY metal`.

## alec_mackay — footsteps boots metal 2.wav

- Source and CC0 license: https://freesound.org/people/alec_mackay/sounds/463666/
- Public HQ preview used: https://cdn.freesound.org/previews/463/463666_6551032-hq.mp3
- `boots-metal.mp3` 6.665–7.185 s → `step-metal-boots-1.wav`
- `boots-metal.mp3` 7.625–8.145 s → `step-metal-boots-2.wav`
- `boots-metal.mp3` 8.455–8.975 s → `step-metal-boots-3.wav`
- Three distinct recorded footsteps, preserving heel/toe contacts and the metal
  surface's own decay; 4 ms attack / 45 ms end fade, high-pass 75 Hz / low-pass
  8 kHz. No synthetic impact layer or added reverb; source WAVs retain their pitch.
- Playback tuning, 2026-10-08: boot gains halved to 0.20 / 0.185 / 0.20
  (about -6 dB), with a fixed 0.84 playback rate (about three semitones down).
  Preview and OBS share this tuning. Movement/contact timing is unchanged;
  rubber soles and cargo retain their existing tuning. Ladders now use the separate edits below.
- Replaces the previous short Kenney concrete footstep edits on 2026-10-05.
  Only short cuts ship, not the full two-minute recording.

### Milo ladder contacts — 2026-10-08

- `step-metal-boots-1.wav` (0–0.30 s) → `step-ladder-boots-1.wav`.
- `step-metal-boots-2.wav` (0–0.30 s) → `step-ladder-boots-2.wav`.
- `step-metal-boots-3.wav` (0–0.30 s) → `step-ladder-boots-3.wav`.
- These are edited boots-on-metal recordings used to suggest a rung contact,
  not a recording of a ladder climb. High-pass 75 Hz / low-pass 2,400 Hz,
  4 ms attack / 45 ms release, normalized to -9 dBFS. No synthetic thump,
  added clang or artificial reverb. The small room/metal decay is from the source.
- Playback rate 0.88, gains 0.13 / 0.12 / 0.13. Three distinct contacts alternate
  instead of repeatedly pitching one generic metal impact. Finished duration
  is about 0.341 s, shorter than the normal 0.384 s between rung events.
- Rebuild offline from the existing boot WAVs:
  `node studies/audio/pack-cabin-audio.mjs . step-ladder-boots-1 step-ladder-boots-2 step-ladder-boots-3`.
  The original floor boots, robot soles and cargo buffers are not changed.

## Aerny — Shoes 02 | rubber sole.wav

- Added 2026-10-08 for the droid's rubber soles; human boots remain unchanged.
- Source and CC0 license: https://freesound.org/people/Aerny/sounds/578706/
- Public HQ preview used: https://cdn.freesound.org/previews/578/578706_1071564-hq.mp3
- Source is real soft rubber-soled shoes on stone tile, not a metal-floor recording.
- `rubber-sole.mp3` 0.615–1.035 s → `step-rubber-1.wav`
- `rubber-sole.mp3` 1.270–1.690 s → `step-rubber-2.wav`
- `rubber-sole.mp3` 2.555–2.975 s → `step-rubber-3.wav`
- Three separate contacts, high-pass 70 Hz / low-pass 4,200 Hz, 4 ms attack /
  45 ms end fade. Short, subdued contact with no added metallic ring, squeak,
  reverb or pitch shift. One buffer per footfall, reusing the existing voice cap.

## Burningmonkey — Servo motor

- Source and CC0 license: https://freesound.org/people/Burningmonkey/sounds/322021/
- Public HQ preview used: https://cdn.freesound.org/previews/322/322021_813260-hq.mp3
- `servo-sweep.mp3` 4.675–4.875 s → `servo-stroke.wav`.
- Actual servo sweep, high-pass 100 Hz / low-pass 1,800 Hz, 20 ms attack /
  80 ms release. No added oscillator or engine layer. One 0.20 s stroke at
  gain 0.055 per pivot pair or ladder rung; a single quiet stroke during wake.
  No loop. Waiting, stationary and muted motion cannot replay a backlog.

## Vehicle / Jan Schupke — Tinysized SFX

- Author: Vehicle / Jan Schupke
- Source and explicit CC0 notice: https://opengameart.org/content/fantasy-sound-effects-tinysized-sfx
- Download: https://opengameart.org/sites/default/files/tinysized.zip
- `sfx-cc0/handcuffs-metal-lock-01.wav` → `latch.wav`, revised 2026-10-09:
  0.065–0.225 s, first engagement only, excluding the second separated impact.
  High-pass 180 Hz / low-pass 3,800 Hz, 4 ms attack / 45 ms release, gain 0.20
  (previously 0.38). No pitch change, added reverb or synthetic layer.
  Hatch locks and quiet appliance unlocking only; lid contact is separate below.
- `sfx-cc0/plastic-bag-pickup-01.wav` → `bag.wav`: cat-food packet handling and pouring rustle (not fabricated pellet impacts).
- `sfx-cc0/apple-cut-01.wav` → `chop.wav`: droid food preparation.
- `sfx-cc0/compressed-air-spray-02.wav` (decode 0.15–0.58 s; retain 0.15–0.53 s,
  high-pass 320 Hz / low-pass 5,800 Hz) → sole source of `door-open-air-motor.wav` /
  `door-close-air-motor.wav`. Actual compressed-air foley, not a synthesized beep.

### Air-only hatch revision — 2026-10-09

Opening and closing now contain only the original 0.38-second air burst.
Both keep an 8 ms attack / 200 ms release, normalized to -9 dBFS. The motor
layer is removed entirely, not merely quieted or filtered. No later rumble,
extra layers, pitch changes or runtime voices. Each file is 16,802 bytes,
down from 45,908 / 49,436 bytes. Playback gains remain 0.65 / 0.58.
The legacy filenames are retained for all existing hatch consumers.
The cat elevator reuses these buffers at 40% of the cabin hatch gain, plus a
quiet latch at full closure; entrance and destination emit from their own decks.
The separate closure latch and animation/event timing are unchanged.
Rebuild only these clips:
`node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY door-open-air-motor door-close-air-motor`.

## Fabrizio84 — Shower

- Source and CC0 license: https://freesound.org/people/Fabrizio84/sounds/457603/
- Public HQ preview used: https://cdn.freesound.org/previews/457/457603_2841496-hq.mp3
- 30–34 s → `shower.wav`: stable running water while Milo is using the shower.

## simosco — toilet flushing.wav

- Source and CC0 license: https://freesound.org/people/simosco/sounds/235554/
- Public HQ preview used: https://cdn.freesound.org/previews/235/235554_4258636-hq.mp3
- 0–5 s → `flush.wav`: one subdued drain cycle after use, not repeatedly while occupied.

## ANARKYA — Washing machine [wash cycle]

- Source and CC0 license: https://freesound.org/people/ANARKYA/sounds/423210/
- Public HQ preview used: https://cdn.freesound.org/previews/423/423210_4448255-hq.mp3
- 2–6 s → `washer.wav`: drum operation only while the simulation's washer is running.

## samplecat — washmachine close2.WAV

- Added 2026-10-09. Actual AEG washing-machine door closing.
- Source and CC0 license: https://freesound.org/people/samplecat/sounds/11574/
- Public HQ preview used: https://cdn.freesound.org/previews/11/11574_31600-hq.mp3
- `washer-door.mp3` 0.460–0.680 s → `appliance-lid.wav`: the central contact,
  excluding the preceding handling and later bounce. High-pass 60 Hz / low-pass
  1,800 Hz, 4 ms attack / 45 ms release, gain 0.24, original speed and pitch.
- No extra ringing, reverb or synthetic thump. Mono 22,050 Hz PCM16, -9 dBFS peak.
  Washer closure follows its actual hinge position, not a subsequent job token.
  The waste-box lid reuses this contact at 75% volume; it is not a waste-box recording.
- Rebuild these two short clips only:
  `node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY latch appliance-lid`.

## tuberatanka — cat meow

- Added 2026-10-08. Source and CC0 license:
  https://freesound.org/people/tuberatanka/sounds/110011/
- Public HQ preview used: https://cdn.freesound.org/previews/110/110011_1537422-hq.mp3
- The author describes an actual hungry cat, not a human imitation.
- `cat-meow.mp3` 0–1.544 s → `cat-meow.wav`: one complete recorded cry,
  high-pass 100 Hz / low-pass 6,500 Hz, 4 ms attack / 45 ms end fade,
  mono 22,050 Hz PCM16, normalized to -9 dBFS. No synthetic layer,
  pitch shift, time stretch or added reverb. Playback gain 0.14, with the
  existing camera/distance attenuation; no additional runtime filters.
- Lucy only cries while hungry and awake: fullness at most 35, initial wait
  8–18 seconds, then randomized 45–90 second gaps. Sleeping, eating,
  grooming, playing, hopping and cat-lift travel suppress the sound.
  Suppressed/muted calls are never queued. Sound timing has its own random
  source, separate from the cat's behaviour/feeding decisions.

## Caitlin_100 — Pouring cat biscuit into a bowl.mp3

- Added 2026-10-09 alongside the approved bag rustle, which is unchanged.
- Actual dry cat-food biscuits poured into a cat bowl; the author does not
  identify the bowl material, so this is not labelled a metal-bowl recording.
- Source and explicit CC0 license: https://freesound.org/people/Caitlin_100/sounds/365654/
- Public HQ preview used: https://cdn.freesound.org/previews/365/365654_5407590-hq.mp3
- Source SHA-256: `0e2f877f3f7faf3d03669fd766f275a990b5e83e5cc2ef3b11c27af2805ccac5`.
- `cat-biscuit-pour.mp3` 0.600–3.720 s → `kibble-pour.wav`: 3.0 seconds,
  132,344 bytes after a 120 ms seam crossfade, mono 22,050 Hz PCM16.
  High-pass 140 Hz / low-pass 6,000 Hz, -9 dBFS peak, playback gain 0.23.
  Original pitch/speed, without synthetic grains, added reverberation or layers.
- A single source follows the shared visible pouring interval, with an approximate
  0.24 authored-second delay for the grains to reach the bowl (0.15 seconds at
  the normal 1.6 action rate). No per-particle audio or extra live filters.
  Sound originates at the bowl, stops at pour end, on waiting, cancellation or
  loss of food, and follows the existing mute/pause and camera-distance mixer.
  The source is longer than the normal 2.19-second pour, so that pour does not
  repeat a short burst. Only extended pours or the four-second solo preview loop.
- Rebuild only this new clip:
  `node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY kibble-pour`.

## simosco — spoon clanking in ceramic bowl.wav

- Added 2026-10-11. Source and explicit CC0 license:
  https://freesound.org/people/simosco/sounds/235573/
- Public HQ preview: https://cdn.freesound.org/previews/235/235573_4258636-hq.mp3
- Source SHA-256: `7e3d57e4af1e71628bdb94389942ae5f8f364ccbf9243aeff8ca88a03e4b2a89`.
- Recorded spoon touching a ceramic bowl; this is not labelled a recording of
  the metal bowl shown in OBS. Three short contacts without the adjacent clanks:
  0.480–0.750 s → `meal-cutlery-1.wav` (0.27 s),
  3.580–3.940 s → `meal-cutlery-2.wav` (0.36 s),
  7.645–7.985 s → `meal-cutlery-3.wav` (0.34 s).
- Mono 22,050 Hz PCM16, high-pass 180 Hz / low-pass 6,000 Hz, -9 dBFS peak,
  4 ms attack / 45 ms release. Native speed/pitch, without added layers or reverb.
  Quiet playback gains 0.13 / 0.12 / 0.11; alternate takes in sequence.
- Contacts follow the same two-spoonful clock as the meal animation, at the
  initial scoop and both returns to the bowl. The sound originates at the held
  bowl, with the existing camera/deck attenuation and mute/pause behaviour.
  Walking, drinking, cancelled meals, seeks and first snapshots never emit or
  replay past contacts. Only the three edited clips ship (about 43 KB total).
- Rebuild: `node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY meal-cutlery-1 meal-cutlery-2 meal-cutlery-3`
  with the verified preview named `spoon-bowl.mp3` in the scratch directory.

## AdrianoAnjos — hair clipper trimmer / maquina cortar cabelo

- Added 2026-10-11. Source and explicit CC0 license:
  https://freesound.org/people/AdrianoAnjos/sounds/440997/
- Actual hair clipper, recorded with a Zoom H1. Public HQ preview:
  https://cdn.freesound.org/previews/440/440997_6801313-hq.mp3
- Source SHA-256: `529ea7aebaa7460c20f9dde1aff22629449eec4a9917bce29ae97b311ee21f20`.
- `hair-clipper.mp3` 2.000–4.120 s → `hair-clipper.wav`: 2-second motor loop
  after a 120 ms seam crossfade. Playback gain 0.12; native speed and pitch.

## vandale — electric razor shaver

- Added 2026-10-11. Source and explicit CC0 license:
  https://freesound.org/people/vandale/sounds/512289/
- Actual electric shaver. Public HQ preview:
  https://cdn.freesound.org/previews/512/512289_1934086-hq.mp3
- Source SHA-256: `2ab3e064ae79816fc0241554821edd572131f83463890b60a41b70b9770f167d`.
- `electric-shaver.mp3` 3.000–5.120 s → `electric-shaver.wav`: separate
  2-second loop after a 120 ms seam crossfade. Playback gain 0.10, native speed/pitch.
- Both grooming clips are mono 22,050 Hz PCM16, -9 dBFS peak, high-pass 100 Hz /
  low-pass 5,000 Hz, with no added reverb, synthetic layers or time stretch.
  Only the edited loops ship (176,488 bytes combined).
- The real GroomingVisit pose controls the motors: the clipper runs through
  cutRight, transfer and cutLeft; the shaver runs only during shave. Taking tools,
  returning them, checking the mirror and leaving are silent. The entry turn and
  slowed clipper return are already included in that animation clock.
  One voice per motor, positioned near the head in the washbasin room; the existing
  mixer handles camera/deck attenuation, mute, pause and late loading. Removal,
  cancellation and completed visits stop both loops.
- Rebuild only these clips:
  `node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY hair-clipper electric-shaver`
  with the previews saved under the verified filenames above.

## Processing / reproduction

`node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY` (Node 20+, ffmpeg).
Extract the Tinysized SFX ZIP into `foley/` (Kenney's ZIP is no longer needed); name recordings
`shower.mp3`, `flush.mp3`, `washer.mp3`, `boots-metal.mp3`, `rubber-sole.mp3`, `servo-sweep.mp3`, `cat-meow.mp3`, `washer-door.mp3`, `toolbox-drop.mp3`, `cat-biscuit-pour.mp3` in that scratch directory.
To rebuild only selected clips, append their names, for example:
`node studies/audio/pack-cabin-audio.mjs SOURCE_DIRECTORY step-rubber-1 step-rubber-2 step-rubber-3`.

Files are mono 22,050 Hz PCM WAV for predictable Web Audio decoding and gapless
loops. Except for the hatch, ladder, rubber-sole, servo and cat recipes above, they use high-pass 75 Hz /
low-pass 8 kHz. One-shots use silence-trimming and edge fades except the recorded
footsteps and cat cry, whose complete contact/decay or vocalization is preserved as described above.
Loops use a 120 ms cosine crossfade at their seam. Peak normalization
is -9 dBFS before per-effect gain, spatial attenuation and the master bus.
No human voices/music were intentionally selected. Only these small edited clips ship;
the original full recordings/packs are not bundled. Existing synthetic ventilation
and notification tones remain separate from these sourced sounds. Synthesized
condensate plips were removed on 2026-10-08; the visual droplets/ripples remain.


## Lounge conversation — user-provided, 2026-11-03

Six recordings created and supplied by the user for Milo and Curtis. Takes 02 and 03 were replaced, and take 06 was added, on 2026-11-04. These are not part of the CC0 library.

- `lounge-voice-01.wav`: 10 seconds; source SHA-256 `7ea40df61d1d783b488964739f2160882e8d3cae721917548ffba82d3eae1fe3`; level adjustment +3.35 dB.
- `lounge-voice-02.wav`: 8.4 seconds; source SHA-256 `9101b55858a7b73dcd6b97d8f97c46f74b64584dd48786bd77ab41e00182212b`; level adjustment +11.51 dB; replaced 2026-11-04.
- `lounge-voice-03.wav`: 5 seconds; source SHA-256 `0cc68b064939dd2a36b9e2df9f306c3643aeb99b2fb29de44210732522137a46`; level adjustment +7.73 dB; replaced 2026-11-04.
- `lounge-voice-04.wav`: 5 seconds; source SHA-256 `9c109f6b03343ba6cad2c1979d8546e3a93fbe8c5660dc74fe352fc42f7f2134`; level adjustment +9.04 dB.
- `lounge-voice-05.wav`: 5 seconds; source SHA-256 `cf703ffc4e664f1ba33b083f9b96d0a36f8345511cc076c50a696fee296dccd3`; level adjustment +7.55 dB.
- `lounge-voice-06.wav`: 5 seconds; source SHA-256 `3628179a2f19dcc6837fd322511390f55bb168cb4982b6d52e61479500b13dac`; level adjustment +11.98 dB; added 2026-11-04.

Runtime copies: mono 24,000 Hz MP3 at 64 kbps, original pitch and duration. Each `lounge-voice-01.wav` through `lounge-voice-06.wav` source above maps to the corresponding `.mp3` runtime file. The six runtime files total 311,502 bytes. Match the six average levels to approximately -25 dBFS, with 40 ms leading and 60 ms trailing fades; cabin playback gain .40 (reduced 20% on 2026-11-04) plus normal camera/deck attenuation. The original files remain on the user's Desktop.

Clips load only when a shared lounge visit approaches, outside initial loading. Each visit shuffles the six clips without adjacent repeats, inserts small pauses, and fits the available seated time. Pause/mute/visibility stop the sources; resuming uses the current clip offset, never replays earlier clips. Leaving either seat stops the conversation.


## Droid power cues — user-provided, 2026-11-06

Provided by the user for the robot's wake-up and start of sleep. These are not CC0 library assets; original WAVs remain on the user's Desktop.

- `ロボットが起動.wav` → `droid-startup.mp3`; source SHA-256 `b49c3ba39560f2d6e6d073cfa6502835dbdcb19a4f68a202013bd6790f4533bc`; mono level adjustment -13.3 dB.
- `ロボットが眠る音.wav` → `droid-sleep.mp3`; source SHA-256 `0e430510a3028d1d85adf18785ca338c9fdde6f93976c01f092bfe790ffa1d7e`; mono level adjustment -7.4 dB.

Both sources: 3.000 seconds, 48 kHz stereo WAV. Runtime copies: 3.000 seconds, mono 24 kHz MP3 at 64 kbps, 24,621 bytes each (49,242 bytes total). Downmix before level adjustment; target mean about -25 dBFS, 10 ms leading / 40 ms trailing fades, no trimming, pitch change, time stretch, or looping. Playback gain .24 with the normal robot-position, camera/deck attenuation, and master mix.

Reproduce with ffmpeg: `-af "aformat=channel_layouts=mono,volume=GAINdB,afade=t=in:d=0.01,afade=t=out:st=2.96:d=0.04" -ar 24000 -c:a libmp3lame -b:a 64k -id3v2_version 3 -map_metadata -1`, substituting the adjustment above. The cue starts once at the actual `wake` or `sleep` step boundary. Muted or late-loaded events never replay; interrupted steps stop their sound. Sleep's natural tail can finish after its two-second pose settles. The old generic wake servo is replaced; walking/turning/climbing servo sounds are unchanged.

These two MP3s are deferred outside the initial loading bar. The first live robot snapshot requests them once, three simulation seconds before the first scheduled wake-up; a missed cue is never queued or replayed later.


## Droid work melodies — user-provided Firefly recordings, 2026-11-06

Supplied by the user for intermittent humming while the robot works. These are not CC0 library assets; original WAVs remain on the Desktop.

- `Firefly_audio_お手伝いロボの作業中のかわいい鼻歌メロディー_beep音で_variation1.wav` → `droid-hum-1.mp3`; 8 seconds, 64,749 bytes, level adjustment -10.6 dB; source SHA-256 `3666e67aa655f3319c8353f78b13e57548fe73fc7f23028bf1cb8804dc972d1f`.
- `Firefly_audio_お手伝いロボの作業中のかわいい鼻歌メロディー_beep音で_variation2.wav` → `droid-hum-2.mp3`; 8 seconds, 64,749 bytes, level adjustment -7.6 dB; source SHA-256 `7de7cf944b5bfacae2792990d575401b10319ee668b5105f258e3132984115c3`.
- `Firefly_audio_お手伝いロボの作業中の鼻歌メロディー_variation2.wav` → `droid-hum-3.mp3`; 5 seconds, 40,749 bytes, level adjustment -3.6 dB; source SHA-256 `39f7efab01660bc7471d193b924ad7d5fed1484e06e85fabddf9877b4b1ab85b`.

Runtime copies: mono 24 kHz MP3, 64 kbps, 170,247 bytes combined. Mean decoded levels -25.5 / -25.4 / -25.4 dBFS. Downmix to float mono before gain; 30 ms leading / 80 ms trailing fades, original duration and pitch, no stretching or loops. Reproduce with ffmpeg `-af "aformat=sample_fmts=fltp:channel_layouts=mono,volume=GAINdB,afade=t=in:d=0.03,afade=t=out:st=DURATION_MINUS_0.08:d=0.08" -ar 24000 -c:a libmp3lame -b:a 64k -id3v2_version 3 -map_metadata -1` using the adjustments above.

Playback gain .14, quieter than the .24 startup/sleep cues, plus the existing robot-position/camera/deck attenuation. The three clips load on first actual work, outside initial loading. Each working period waits 1–3 simulation seconds, selects a random melody that fits the remaining action without repeating the previous melody, and leaves 18–40 seconds after its end before another is allowed. Travel, ladders, charging, wake/sleep, blocked work, mechanical door transitions, interruption and removal stop humming. Pause/mute/late loading never queue or replay missed songs.

## Curtis and Milo — infection and combat, 2026-12-17

Three CC0 recordings from OpenGameArt, edited for this sequence.

- [Grunts of male death and pain](https://lpc.opengameart.org/node/4089) by thebardofblasphemy. [WAV](https://opengameart.org/sites/default/files/death%20pain%20grunts.wav) SHA-256 `3f00fba827f20ff9ccea1bc07d2c21ab8d3a36e81b48a6005cf8459f02779586`.
- [Monster Sound Pack, Volume 1](https://opengameart.org/content/monster-sound-pack-volume-1) by Ogrebane. [ZIP](https://opengameart.org/sites/default/files/monster-sounds-volume-2.zip) SHA-256 `f23b5691ac502cf03b58a353cb31f53e3cb93aeb65e654efc8482fd1829d7ef6`.
- [Monster snarls](https://opengameart.org/content/monster-snarls) by Darsycho. [OGG](https://opengameart.org/sites/default/files/monster-snarls.ogg) SHA-256 `7401193d0cc5eb193379cf326c8868d6823a284ebc32ffaa298c1a94d2e25994`.

The 5.65 s transformation starts on an untreated human groan at 0.464 s in the WAV. The scream at 3.914 s enters at 1.08 s, dropping from 1.02× to 0.43× speed. A second pass at 0.78× to 0.34× and the OGG snarl swell under it, followed by the 14.418 s cry and slowed monster clips 2, 1 and 3. Short room reflections, saturation, DC removal and individual fades were applied to the mix.

Milo uses separate human takes from the WAV at 38.776, 40.358, 29.816 and 35.918 seconds. Playback ratios are 1.02, 1.03, 0.99 and 1.085. Only short fades and quiet 27 ms and 52 ms reflections were mixed into the individual takes. No creature layers or synthetic vocals are used for Milo.

`incident-voices.mp3` contains two pain takes, the transformation, a lunge, three attacks, three hit reactions and a final collapse for Curtis, plus three hit reactions and a collapse for Milo. Clip offsets are in `incident-audio.js`. The cries take up the first 21.45 seconds.

The spoken lines, 17 of Milo's and seven of Curtis's, follow them, in English in every language of the cabin. They are synthetic: made by the project's owner from 2026-12-28 to 31 in Google AI Studio (Gemini speech generation, voices designed there), and carry Google's inaudible SynthID mark. `studies/audio/gemini-lines.py` trimmed them, softened sharp s sounds, matched their levels, and wrote the times into `src/obs/milo-voice.js`. What Curtis says as the creature it also joined from parts and doubled an octave and more below; where "help me" breaks into a scream, his recorded cries at the head of this reel, slowed down, go on with it. The terms for publishing them are for the owner to check. (Before that the lines were spoken by Kokoro-82M; see `studies/audio/milo-lines.py`. None of that is in the file any more.)

Whole reel: mono 24 kHz, 96 kbps, 90.53 seconds, 1,087,532 bytes. SHA-256 `31cca3ff5e948d914358f0e09622ac1a2faac39461dc51d19a14ebd8dea10161`.

## Curtis — bandaged forearm, 2026-12-18

`curtis-groan.mp3` uses two short breaths from the same CC0 recording by thebardofblasphemy credited above. The first starts at 9.970 s in the source and plays at native speed. The second starts at 7.005 s and plays at 0.92× speed. Both have gentle fades and band limiting. The runtime alternates the takes at offsets 0 and 1 s when Curtis grips his arm during a visit.

Mono 24 kHz, 80 kbps, 1.85 seconds, 19,485 bytes. SHA-256 `97d55e054dd16a8d677b69a5334b23ea9009619e4098bf22b6dd454a9974e3ea`.

## Incident effects reel — 2026-12-31

- `incident-effects.mp3`: the steps of the changed Curtis (deck, stairs down, stairs up), the service robot he breaks and
  the sparks it throws, and the capsules set down on the trolley and locked. Made by `studies/audio/incident-effects.py` from recordings already listed above, all CC0:
  `step-metal-boots-*.wav`, `step-rubber-*.wav`, `metal.wav`, `latch.wav`, `appliance-lid.wav`,
  `door-close-air-motor.wav` and `bed-slide.wav` (the CC0 cylinder, not the Pixabay strut of the bed lid); for the robot
  also `chop.wav`, `step-ladder-boots-*.wav`, `meal-cutlery-*.wav`, `hair-clipper.wav`, `electric-shaver.wav` and
  `kibble-pour.wav`; for the cables his head heaves up, `bed-slide.wav`, `step-rubber-*.wav`, `latch.wav`
  and `metal.wav`.
- Where Curtis comes to himself for a moment (`gasp`, `strain`, `cry`, `breath`, `roar`) it is his own recorded voice, slower and
  shaken: `curtis-groan.mp3` and `incident-voices.mp3`, listed above. No other voice is used.
- The recordings are played 0.3 to 1.7 times as fast and layered; a falling low tone (the weight) and the tones of a
  steel plate are synthesized under them. Nothing was downloaded for it. Mono 44.1 kHz, 128 kbit/s, 31.3 s.
  The discharges of the sparks are shaped noise under the clipper, the shaver and the poured food.
- Replaces the oscillator-only `stomp`, `tread`, `scrape` and `smash` and the `impact`/`pickup` of the loading in
  `src/obs/incident-audio.js`.

