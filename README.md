# murmur

Push-to-talk dictation that lives in your tray. Hold a key, speak, release, and clean text lands at your cursor in any app. Windows and macOS. Bring your own key: Groq Whisper by default, any OpenAI-compatible endpoint supported.

Website and docs: [murmurapp.app](https://murmurapp.app). A free, open source alternative to Wispr Flow: [how they compare](https://murmurapp.app/wispr-flow-alternative/).

The name is always lowercase: murmur.

## Why murmur

- **Push to talk, everywhere.** One hotkey (a combo, or modifiers alone like Ctrl+Alt) works in every app. A quiet waveform pill shows you are live; text arrives at your cursor when you release.
- **Bring your own key.** Your audio goes to the provider you configure and nowhere else. At Groq's rates, typical use costs cents per month, and the analytics tab shows the estimate live.
- **Formatting that fails open.** Filler removal, spoken punctuation, self-corrections, a custom dictionary, text expansions, and an AI cleanup pass that can only ever improve a transcript: any model failure inserts the deterministic text instead. A dictation is never lost.
- **Local by default.** History, analytics, and settings live on your machine. The API key is encrypted at rest, and by default so are the words in your history. No servers, no accounts, no telemetry.
- **Open source, GPL-3.0.** Read every line.

## Getting started

1. Download murmur: **[Download for Mac](https://github.com/lbwalton/murmur/releases/latest/download/murmur-mac.dmg)** (Apple silicon and Intel, macOS 13 or later) or **[Download for Windows](https://github.com/lbwalton/murmur/releases/latest/download/murmur-windows.exe)**. Both links always serve the newest release. On Windows, a blue Windows protected your PC screen is expected while the installer is unsigned: click More info, then Run anyway ([why, and what else to know](docs/download.md)). Every version is also on [Releases](https://github.com/lbwalton/murmur/releases), or build from source below. Installed builds keep themselves current automatically.
2. Launch it: a guided wizard walks you through the rest
3. Get a free key at [console.groq.com/keys](https://console.groq.com/keys) and paste it in
4. Grant the OS permissions the wizard asks for (macOS: microphone, accessibility, input monitoring)
5. Hold your hotkey, say something, release

## Documentation

- [Settings, explained](docs/settings.md): every control and scenario
- [Notes and brain dumps](docs/notes.md): speak a thought into your Obsidian vault or any folder, with your own file layout
- [Transform](docs/transform.md): select text anywhere, speak an edit, and the result replaces it, with the original one paste-last away
- [Connecting a provider](docs/providers.md): Groq (default), OpenAI, local servers, any OpenAI-compatible endpoint, and troubleshooting
- [Downloading and installing](docs/download.md): the two download links, the Windows protection screen, and which Macs are supported
- [Coworker quickstart](docs/quickstart.md): install to first dictation in five minutes
- [The journey](docs/journey.md): belts, achievements, and unlocks, BJJ style
- [murmur Pro](docs/pro.md): what Pro adds, license keys, deactivating and reactivating, and a lost key
- [Troubleshooting](docs/troubleshooting.md): retrying a failed dictation, sleep and wake, microphone recovery

## Privacy

Audio is recorded only while your hotkey is held, silence is trimmed locally, and recordings go only to the provider you configured. Silent takes never leave your machine at all. A dictation that fails to transcribe waits on the home tab with a retry button, its audio kept on your computer until you retry or discard it, so nothing you said disappears. Transcripts and usage numbers stay local.

## Build from source

Requires Node 22+. No compilers, no build tools: every native piece ships prebuilt.

```
git clone https://github.com/lbwalton/murmur.git
cd murmur
npm install
npm run dev
```

Quality gates: `npm run typecheck`, `npm run test`, and `npm run smoke` (boots the real app headless and checks every subsystem). All three must be green before any commit.

Packaging: `npm run dist:mac` or `npm run dist:win`.

What `npm install` makes, none of it tracked in the repo: the app and tray icons, drawn by `scripts/gen-icons.js`, and the share cards' display face, Bricolage Grotesque (SIL Open Font License 1.1), fetched by `scripts/fetch-display-face.js` into `src/renderer/public/fonts` with its license beside it. Offline, or with `MURMUR_OFFLINE=1`, the fetch is skipped and the share card sets its rank in the system face; everything else works. Release builds (`dist:mac`, `dist:win`) require the face and stop without it.

## murmur on iPhone

murmur for iPhone, a keyboard you talk to backed by the murmur app and running on your own key like the desktop app, is on its way to the App Store. How to use it is in [docs/iphone.md](docs/iphone.md). The code lives in [ios/](ios/), its plan is [ios/prd.json](ios/prd.json), and you can build it yourself with [ios/README.md](ios/README.md).

## Project process

`prd.json` is the spec: every change maps to a story with acceptance criteria and a verified flag. `ROADMAP.md` is generated from it. Before any push, an independent review agent examines the full diff; confirmed findings get fixed first.

## Contributing

murmur does not accept outside code; issues and ideas are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

GPL-3.0-only. Copyright (c) 2026 Eze Media LLC. See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
