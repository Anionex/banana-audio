# Banana Audio Workbench

A browser-based multitrack spectrogram workstation with image editing through Gemini generateContent or the OpenAI-compatible Images API. Built with React, Vite, Tailwind CSS, Iconoir, Radix Slider and FFT.js.

Run `npm ci`, `npm test` and `npm run dev`. For a deployment use `npm run build` and serve `dist`. Run `npm run clean` to remove build output.

Each track has an independent prompt, current and previous image, duration, frequency mapping and audition band. Click a spectrum to audition at that position. The upper handle seeks in time. After editing, the lower handle moves a visual wipe and the A/B buttons select the audio version. The transport mixes unmuted tracks on a common clock. Export the selected image, a track WAV or the mix.

Images, prompts and track settings are saved in IndexedDB on this browser. On loopback origins, Remember key is checked by default. Saving remembers the key, model, protocol and Base URL in this browser’s localStorage. Unchecking it and saving keeps only the opt-out preference across reloads. On other origins keys live in page memory. Clearing the key removes the saved connection. The browser calls the configured Base URL directly. Gemini defaults to Nano Banana 3 on the official Google Gemini Developer API. A previously saved AIHubMix key is never reused for Google. The OpenAI format uses /images/generations for prompts and /images/edits for reference images. Both endpoints and image download hosts must allow browser cross-origin requests. Local audio import, reconstruction, playback and export require no key. Audio is reconstructed using Griffin–Lim. The frequency selector masks bins in an overlap-add STFT of the reconstructed PCM. Audition and WAV export use the same samples. Project time starts at zero for each track.

The workspace follows the user’s DAW sketch. Component references on 21st include [Image Comparison Slider](https://21st.dev/@wensity/components/before-after-card) for the clipped image overlay and [Slider](https://21st.dev/@originui/components/slider) for the range control. They are adapted to independent time, comparison and frequency gestures.

### Play a color spectrogram

Import a painted PNG, JPEG or WebP as an image track. The track keeps the original color. Audio uses the rounded Rec. 709 luma of the canvas sRGB bytes (0.2126 R + 0.7152 G + 0.0722 B). Transparency blends toward silence, including for inverted spectra. No palette lookup or access to the source recording is needed for an imported painting. A false-color scientific plot whose energy is encoded only in hue needs its own colormap to be inverted first.

The regular PNG export keeps the image in color. **Selected track PNG (grayscale)** exports the scalar image at the decoder's analysis resolution. Both PNG exports carry the track's existing time/frequency calibration. Import the tagged PNG for the same sound, or set the correct duration and spectrum settings manually for an untagged image. A WAV export follows the selected frequency band. The grayscale PNG represents the full image. Original audio imports may play their retained PCM until the image is edited.

The default generation prompt allows painting when explicitly requested. It continues to request grayscale by default and preserves custom prompt templates. For a painting, use the current image as a reference and ask for colors and brushwork that preserve its positions and brightness.
