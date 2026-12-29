![Puter — a desktop companion for Codex](docs/header.png)

[Download Puter](https://github.com/Jxke/Puter/releases) · [Build from source](#build-from-source)

Puter puts Codex allowance, reset forecasts, and conversation usage next to a little CRT pet on your desktop. Click to check your allowance. Drag and release to fling him.

## Install

Sign in to Codex on the same computer before launching Puter. If Puter cannot find Codex, install the Codex CLI and sign in there, or launch Puter with `CODEX_BIN` set to the full path of your Codex executable.

| Platform | Download from Releases |
| --- | --- |
| Windows 64-bit | Run the `.exe` installer, then launch Puter from the desktop or Start menu. |
| macOS | Open the `.dmg` for Apple silicon (`arm64`) or Intel (`x64`), drag Puter to Applications, then open it. |

These builds are unsigned. Windows SmartScreen and macOS Gatekeeper may require approval. Only open installers you obtained from this repository.

![Puter's allowance panel](docs/allowance.png)

## Using Puter

- Click Puter to see your remaining allowance. The reset signal refresh icon fetches the latest forecast from [codex-reset.com](https://codex-reset.com/).
- Right-click Puter or its notification area or menu bar icon for **Dashboard & settings**, avatar and motion controls, and **Quit**.
- The dashboard has completion alerts, wandering, and phone pairing on the same Wi-Fi.

Conversation percentages show each chat's share of tokens measured in local logs during the active allowance window. Codex reports official allowance at the account level.

## Build from source

Install Node.js 22.12 or newer, then run:

```sh
npm ci
npm test
npm run desktop
```

Run `npm run dist:win` on Windows or `npm run dist:mac` on macOS to build installers in `dist/`. Windows helper scripts, including the source installer and shortcut creator, live in [scripts/](scripts/).

## Local data

Puter connects to your local, signed-in Codex app server. Its dashboard listens on port 4783 and requires a pairing code. Use phone pairing on trusted networks. Set `MOTE_HOST=127.0.0.1` before launching Puter for PC-only access. Development data lives in `.local/`. Installed builds use the OS application data directory.
