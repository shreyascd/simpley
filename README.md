# Simpley

Make a short MP4 locally with optional clips, photos, soundtrack, reference video and prompt. Start with a template or use an MCP client to design a timeline. The same renderer handles both.

[![Watch Simpley in action](public/example.jpg)][demo]

**[▶ Watch Simpley in 60 seconds][demo]** · Indian English narration · English captions

[demo]: https://raw.githubusercontent.com/shreyascd/simpley/main/docs/simpley-ad.mp4

## Run locally

Install Node.js 22 or newer and FFmpeg with ffprobe and libx264 on your PATH. From the folder containing package.json, run

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173 in your browser. The app binds to this computer only. The first launch prepares the Beyond sample. Use New project for a blank workspace. Click the project name to rename it.

## Make a video

1. Click or drop files onto their media slots. Use MP4 or MOV clips, JPEG, PNG or WebP photos, and one soundtrack such as MP3 or WAV. A reference is for AI inspection only. Individual files are limited to 1 GiB.
2. Choose a style, aspect ratio and length. Save brief keeps your settings without rebuilding scenes.
3. Generate video replaces the timeline with a **local template**. It divides the duration across visuals in import order, with one second minimum per shot, up to 20 shots. Prompt sentences become titles in sequence, so try “First light. Into the city. Home.” Without visuals, the app draws landscapes. No AI call is made by this button.
4. Click a scene to change its title, subtitle, source, trim point, length or order. Save & render updates the preview. Each scene lasts 1–30 seconds. The whole timeline can last up to two minutes.
5. Export downloads the current rendered timeline as H.264 MP4 at 24 fps, with AAC audio. Landscape is 1280 × 720, portrait is 720 × 1280 and square is 960 × 960. Visuals fill the frame with centered cropping. Short clips freeze on their last frame. A soundtrack starts at zero and plays once underneath clip audio.

## Use your AI editor

Choose Connect AI to save the brief and get a command for your installation. Alternatively, register the local stdio server with **one** of these commands, substituting the absolute path on your machine.

```sh
codex mcp add simpley -- node "/absolute/path/to/simpley/mcp.js"
claude mcp add --transport stdio simpley -- node "/absolute/path/to/simpley/mcp.js"
```

Open a new session in your client. Copy the project-specific instruction from Connect AI. For example, ask it to read your project, inspect a few frames of the reference and clips, choose trim points, write short titles, call set_scenes and then render_video. Click Load latest edit in Simpley when the client finishes. Avoid editing the same project concurrently in multiple windows.

The server exposes list_projects, read_project, inspect_frame, set_scenes and render_video. Frame inspection returns a single small JPEG per request. The AI client decides which frames to request. It may send these frames and project details to its provider. Usage depends on your client and plan. Simpley does not transcribe speech, detect beats or generate new camera footage.

## Storage

Simpley stores its projects, copied media and rendered versions under .simpley in this checkout. Removing a media item from a project detaches it. Copies and older renders can still occupy disk space. To remove a project permanently, stop the app and MCP client, back up any wanted exports and remove the corresponding UUID folder under .simpley. Project names are recorded in each project.json.

The app is intended for a single user on a trusted machine. Keep the local server private. It has no user authentication. No database service or API key is needed for the local workflow.
