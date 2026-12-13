# Musika user and developer guide

[Back to Musika](../README.md)

## World controls

Start with **World** and open **Effects → Pixel world**. Choose **Auto** to follow the music or lock a world to keep its scenery. The six original abstract environments are also available manually. **1–6** change the musical effect inside the landscape. Choose **World** again to clear it.

| Control | Effect |
| --- | --- |
| Pixel size | Larger values use fewer pixels with crisp nearest-neighbour scaling. |
| World motion | Controls travel, cloud drift, water and particle animation independently of effect speed. |
| Weather | Sets precipitation, wind-driven clouds and particles. Set it to zero to suppress lightning. |
| Camera movement | Changes framing drift, travel and storm shake. Set it to zero to suppress shake. |
| Transition sensitivity | Higher values shorten the analysis window and response time. Lower values smooth over brief musical changes. |

The Aggressive world includes local lightning with a cooldown and light camera shake. For a calmer experience, lock Peaceful or Ambient and reduce movement.

## Playback and controls

Select one or more browser-supported files using Upload audio or drag them onto the window. MP3 and WAV are good starting points. AAC, M4A, FLAC, Opus and Ogg support varies. The queue button opens the playlist. Use Add audio there while playing to append without interrupting the current track. Previous restarts after three seconds. Next wraps around. Automatic playback stops at the end of the list.

| Shortcut | Action |
| --- | --- |
| Space, M | Play or pause, mute or unmute |
| Left / Right, 0 | Seek five seconds, restart |
| 1–6 | Switch scenes and disable automatic switching |
| Q, E | Open queue or effects |
| F, H | Toggle fullscreen or hide controls |
| X | Open Export world |
| S, R | Save PNG or start and stop recording |
| Escape | Dismiss a panel or restore controls |

Tap the canvas to restore hidden controls. On narrow screens tap the volume icon to reveal the slider. Effects includes five editable colour stops, separate world and instrument controls, graphics quality, a performance monitor, automatic scene changes and four local preset slots. Choose a slot before saving or loading. The most recent settings persist separately when local storage is available. Uploaded tracks stay in memory for the session. The app sends no audio, images or analytics to a server.

### Adaptive atmosphere

![The continuous railway landscape](Journey.png)

Open **Effects → Pixel world → Auto · Journey**. The light and rain readouts show the current animation values. The strip below them maps the duration and average energy of musical sections. Hover for timestamps or click to seek. These markers only control navigation. Changes to the scenery follow continuous signals throughout playback.

The train, bridge, mountain range and lake remain in view. Warmer, brighter passages can reveal the sunset. Soft, darker passages can bring rain. Building pressure pushes the clouds and accelerates the foreground. Windows and stars respond gently to individual transients. The railway continues from its existing position on seek, while the weather gradually catches up to the new sound.

### Manual alternatives

![Optional manual worlds](Musika-pixels.png)

| Manual environment | Scenery |
| --- | --- |
| Melancholic | Rain, lit windows, streetlights and reflections |
| Peaceful | A moonlit lake and layered mountain ridges |
| Dreamlike | Floating islands under flowing auroras |
| Energetic | Neon buildings, a moving grid and rotating signs |
| Aggressive | Rushing red highway, heavy storm clouds, diagonal rain and beat-triggered lightning |
| Epic | Ringed planet, light clouds and rocky peaks |
| Mysterious | Layered pines, drifting mist and fireflies |
| Nostalgic | A train window, layered sunset fields and power lines |
| Ambient | A drifting constellation over rippling contours |

The names describe artistic choices. They are approximate and cannot determine how a listener feels. Auto never uses these names to classify a song. **B** cycles through Auto, these nine landscapes and six earlier styles.

#### How it follows a song

When metadata becomes available, Musika tries to decode tracks up to 12 minutes and 64 MiB locally at 12 kHz. A dedicated worker computes 2048-point FFT snapshots five times a second, onset patterns at 20 Hz, local tempo, spectral balance, brightness, approximate major/minor template scores, energy and dynamic range. Pitch-class entropy, rhythmic regularity and local changes in intensity add information about texture and momentum. A fingerprint of the acoustic contour gently offsets the sky.

The full scan produces one feature vector per second. Musika combines raw and song-relative measurements, compares preceding and upcoming windows, and interpolates between neighbouring samples with a slope-limited cubic curve. The resulting controls have different response times. Wind and travel change sooner than mist and lighting. Integrating speed over time keeps terrain and weather moving continuously. These artistic mappings are approximate and do not measure an emotional state.

Playback can begin during analysis. Longer files, unsupported decoding, or a blocked worker use a rolling eight-second live estimate. Live estimates cannot anticipate changes and may differ from the full scan. Section data stays in memory with the queue. Scan results are discarded with the track. Choosing a manual background leaves the analysis visible as a suggestion.

### Other live backgrounds

Choose **Effects → Pixel world** or press **B** to cycle through Auto, the nine pixel presets and the six abstract environments. This setting works independently of the main visualizer and its auto-switch. Each preset remembers both choices. The Auto option shows the current environment.

![Nebula with six different backgrounds](Musika-backgrounds.png)

| Environment | What changes with the music |
| --- | --- |
| Cosmos | Bass expands the star field, mids move the clouds and treble brightens individual stars. |
| Pixelscape | A layered mountain skyline shifts above a lake. Clouds drift and reflections shimmer. |
| Fluid | A WebGL fragment shader bends coloured currents around the low and mid bands. A CPU pixel routine handles devices without WebGL. |
| Geometric | Two families of nested polygons rotate and flex at the edges. |
| Terrain | Bass raises the ridges of a moving perspective mesh. Treble highlights the grid. |
| Minimal | Monochrome light drifts over a faint moving grain. |

Auto opens on the railway. Selecting a different world manually starts a crossfade. Bass, mids, treble and overall intensity are smoothed independently. A slower colour blend stays within the selected palette. All graphics are generated on device. The preview PNGs in this repository are documentation only.

The renderer targets up to 60 Hz for the railway and two highways and 30 Hz for other worlds, with a reduced-detail budget of 21 Hz. Actual rates vary. Foreground rendering and the audio meter run independently. Pixel art uses a deliberately coarse grid. Fluid uses a smaller shading surface for smooth playback.

## Six instruments in one world

Press **1–6** to switch instruments during playback. The landscape keeps its own position and weather through each 850 ms transition. Press **W** for scenery alone.

![Six modes on the railway, in keyboard order](Musika-scenes.png)

| Key | Mode | Interaction |
| --- | --- | --- |
| 1 | Nebula | A cloud of glimmering dust catches local light behind the weather. Treble lifts individual sparks. |
| 2 | Tunnel | A vortex bends the existing sky and distant terrain toward the beat while nearby scenery holds its shape. |
| 3 | Pulse | A breathing core sends ripples through the valley. Its outline responds to the spectrum. |
| 4 | Waveform | A musical ribbon threads through the mountains, skyline or forest. |
| 5 | Storm | Wind sweeps through the scene. Strong onsets can redirect lightning after a cooldown. The Weather slider controls the lightning. |
| 6 | Aurora | Spectral bands shape curtains of light between cloud banks and ridges. |

Background light sets scenery exposure before instruments are composited. A separate premultiplied colour layer keeps thin strokes and particles visible even at zero background light. Pixel scenes composite this layer at the native pixel scale. Later scenery can cover them and water can reflect the visible result. The available layers vary by world. Abstract environments composite the effect in their own palette alongside their mesh, stars or fluid field. To add an instrument, register its painter in `src/render.js` and choose the sky or valley pass. Reserve mode 6 for bare scenery, then wire the new mode into the selector and tests.

### Waveform

Choose **Waveform** or press **4** during playback. Use **B** to cycle through worlds while the ribbon plays. Try Peaceful to see the reflection on the lake or Melancholic to see the waveform behind streetlights in the rain. **W** returns to the bare scenery.

The ribbon follows the audio waveform. Musika aligns the trace to a rising crossing and smooths adjacent samples to steady sustained notes. In pixel worlds the ribbon picks up nearby sky colors and highlights before nearer scenery, water and weather are drawn. The abstract styles use their own palettes and line work. In Effects, adjust Audio sensitivity for amplitude, Motion for drift, Glow for light scatter and Particle density for the flecks along the pixel ribbon.

## Export a video or still

1. Load a track and set the world, palette, pixel size, camera and weather. Press **X** or choose **Export**. Playback pauses while the dialog is open.
2. Choose **WebM**, **MP4** or **PNG frame**. Pick landscape, portrait or square. The export summary shows the exact dimensions and, for video, the tested codec and a rough file size.
3. For video, choose 30 or 60 fps. Leave **Include audio** checked for the original soundtrack, independent of speaker volume. Select **Full song** or **Selected range**. Enter seconds or minutes and seconds, for example `46` to `0:54.000`. For PNG, set **Frame at** to the desired time.
4. Start the export and keep the tab open. Time remaining appears once rendering is underway. **Cancel export** or **Esc** discards the job. If the automatic download is blocked, use the download link before changing settings or closing the dialog.

| Short edge | Landscape | Portrait | Square |
| --- | --- | --- | --- |
| 720p | 1280 × 720 | 720 × 1280 | 720 × 720 |
| 1080p | 1920 × 1080 | 1080 × 1920 | 1080 × 1080 |
| 4K | 3840 × 2160 | 2160 × 3840 | 2160 × 2160 |

The **Include** checkbox names the current instrument. Leave it checked to include that effect in videos and PNGs or clear it for bare scenery. Offline export uses one selected mode for the whole job. Use live recording to capture mode changes during playback. Both options exclude the controls. Each job rebuilds the song from the start with the current settings, including for a mid-song selection. The worker runs FFT and environmental simulation at 60 steps per second on a 48 kHz sample clock, drawing only requested frames. It scales pixel worlds with nearest-neighbor sampling. Compression can soften colors along pixel edges. Use PNG for a lossless still. The live preview can differ after a seek, idle motion, live adjustments or adaptive quality changes.

**Compatibility.** Use a current desktop browser with WebCodecs, OffscreenCanvas and local audio decoding. Each video configuration must pass a trial encode. WebM uses VP8 or VP9 with optional Opus. MP4 uses H.264 with AAC where available. If only Opus is available, the dialog warns about compatibility with editors and players. Codec padding can extend the audio tail by about one packet. Try a silent video if audio encoding is unavailable. PNG needs no video encoder. The existing live capture controls remain available separately.

**Memory.** All processing stays on the device. The entire source is decoded, including for short selections. Mono is duplicated and multichannel tracks use the first two channels. The file is assembled in memory with a 950 MiB encoded payload ceiling. Some devices can run out of memory earlier. For long tracks, use smaller frames or shorter selections. Export speed depends on the device and may be slower than playback. Cancelling terminates the worker. Any browser decode already underway may finish in the background and its result is discarded.

### Live capture

The camera saves the visual canvas at its current resolution. Effects → 4K wallpaper redraws the scene at 3840 × 2160 with centered framing. Recording uses canvas capture at up to 30 fps and the Web Audio signal before volume adjustment. Muting your speakers in the app does not mute the exported music. Press R again to save the recording. The browser selects a supported format, typically WebM. Keep the tab visible and avoid resizing during recording. Recordings accumulate in memory, so keep clips short. Some mobile browsers limit fullscreen, playback and recording.

## Implementation

The app uses plain JavaScript, Canvas 2D, Web Audio and optional WebGL with two bundled container writers. A quiet ambient drift previews the geometry before playback. Spectrum-driven changes use the current track. The analyser measures 35–190 Hz, 190–2200 Hz and 2200–13000 Hz bands, a moving RMS reference and positive spectral flux with an adaptive threshold and 235 ms cooldown. Onsets can include subdivisions and melodic attacks. The median of recent intervals sets a smoothed animation tempo. Syncopation and subdivisions can still produce half-time or double-time estimates.

| File | Responsibility |
| --- | --- |
| src/audio.js | Audio graph, FFT and smoothed features |
| src/atmosphere.js | Local audio scan, feature analysis, section rules and live fallback |
| src/landscapes.js | Continuous railway and nine manual pixel environments, terrain, weather and parallax |
| src/environments.js | Background rendering, responsive palette, fluid shaders and automatic selection |
| src/render.js | Shared lighting, effect placement, sky and valley instruments, transitions |
| src/app.js | Playback, files, state, frame scheduling, shortcuts and exports |
| src/style.css | Desktop and mobile layouts |
| tools/compose.py | Optional demo synthesis with NumPy and FFmpeg |
| vite.config.mjs | GitHub project base and production entry assembly |
| src/export.js, src/encode.js | Export controls, capability checks, offline rendering and encoding |
| tools/entry.mjs | Shared source order for Vite and standalone builds |
| tools/build.mjs | Self-contained HTML release builder |
| tests/pages.mjs | Production asset, browser, playback, shader and upload checks |
| .github/workflows/pages.yml | Automated build, verification and Pages deployment |

Auto quality reduces resolution after sustained low frame rates, then reduces geometry detail. It gradually recovers when the measured frame rate improves. For a slower device try Low quality, lower Complexity and reduced Glow. Performance depends on screen size, rendering support and recording load. Queue changes use ordinary media loading, so there may be a short gap between songs.

## Stability notes

After playback starts, pause holds the scene. You can still adjust effects or switch modes. Before first playback, the idle scene continues to move. Seeking clears transient audio history and updates the atmosphere at the destination. To preserve continuity the live train keeps its position. Offline renders reconstruct the journey from the beginning. The same timestamp can therefore look different after a live seek.

For regression checks, run `npm test`, `npm run build`, then `npm run test:stability`. Run browser tests separately when comparing timing. The stability test generates quiet, percussive and changing WAV fixtures locally. It also checks for console diagnostics and requests WebGL context loss and recovery when the browser supports it. The test prints animation callback intervals. These include automation and track changes and do not measure physical display refresh or GPU memory.

## Verification

The regression suite checks all 42 directed mode changes at five frame schedules, including uneven intervals. It compares each settled effect with the same scenery alone across 480 lighting, world and orientation cases. At least 0.6% of the upper 68% of each frame must change by an average of 30 or more RGB levels per pixel. This catches disappearing effects even when the UI still shows the right mode.

The Chrome test checks the production asset prefix, exact demo bytes, nonzero FFT frames, real worker analysis, canvas frames, Fluid shader linking and drawing, mode changes, local file input, seeking, PNG download and narrow-screen layout. The optional export test requires FFmpeg and FFprobe on PATH and a browser capable of WebM through 4K. It checks decoded frame counts, output dimensions, playback, cancellation, selected-range alignment and a complete uploaded WAV. Set `EFFECT=Tunnel` or another mode name to include an instrument and compare the same frame with it switched off. Set `OFFLINE=1` to test the standalone build or `QUICK=1` for a shorter WebM and PNG check. Run `python tests/demo.py` with NumPy and FFmpeg for the optional full-track analysis test. See [PROGRESS.md](../PROGRESS.md) for release checks.
