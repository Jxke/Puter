![Puter — a desktop companion for Codex](docs/header.png)

[Download Puter](https://github.com/Jxke/Puter/releases/latest) · [Avatar Studio](#avatar-studio) · [Build from source](#build-from-source)

Puter shows your Codex allowance, reset forecasts, and conversation usage beside a desktop pet. Click to check your allowance. Drag and release to fling him. Choose the original CRT, switch to Thor, or bring your own character.

## Install

Sign in to Codex on the same computer before launching Puter. If Puter cannot find Codex, install the Codex CLI and sign in there, or launch Puter with `CODEX_BIN` set to the full path of your Codex executable.

| Download v0.1.2 | Installation |
| --- | --- |
| [Windows x64](https://github.com/Jxke/Puter/releases/download/v0.1.2/Puter-0.1.2-win-x64.exe) | Run the installer, then launch Puter from the desktop or Start menu. |
| [Mac with Apple silicon](https://github.com/Jxke/Puter/releases/download/v0.1.2/Puter-0.1.2-mac-arm64.dmg) | Open the disk image and drag Puter to Applications. |
| [Mac with Intel](https://github.com/Jxke/Puter/releases/download/v0.1.2/Puter-0.1.2-mac-x64.dmg) | Open the disk image and drag Puter to Applications. |

These builds are unsigned. Windows SmartScreen and macOS Gatekeeper may require approval. Only open installers you obtained from this repository.

![Puter's allowance panel](docs/allowance.png)

## Using Puter

- Click Puter to see your remaining allowance. The weekly pace compares allowance used with time elapsed since the weekly window began. Above 1×, the estimated empty time assumes your average usage continues. The reset signal refresh icon fetches the latest forecast from [codex-reset.com](https://codex-reset.com/).
- Right-click Puter or its notification area or menu bar icon for **Dashboard & settings**, avatar and motion controls, and **Quit**.
- The dashboard has completion alerts, wandering, and phone pairing on the same Wi-Fi.

Conversation percentages show each chat's share of tokens measured in local logs during the active allowance window. Codex reports official allowance at the account level.

## Avatar Studio

Right-click Puter or the tray or menu bar icon and choose **Avatar Studio…**. Select **Thor** to preview the included skin beside Puter. Try **Wave**, **Jump**, or **Look**, then click **Use avatar** to put Thor on your desktop.

![Avatar Studio showing Thor waving beside the original Puter on the same baseline](docs/avatar-studio.png)

### Make a custom avatar

1. Describe your character in **Make a chibi pet**. Click **Copy ChatGPT prompt** and **Save Puter reference PNG**.
2. Attach the PNG and paste the prompt in your own ChatGPT chat. Approve the idle design and check both runs against it. Puter never uploads your files.
3. Choose **Import sheet** to preview the finished PNG or WebP at desktop size. Use **Next frame** to check foot contact and jump clearance. Click **Use avatar** to save and activate it.

### Manage your library

Select a saved skin and choose **Rename** or **Delete**. After confirmation, Puter moves only the library copy to the system trash. Removing the active avatar restores **Puter · original CRT**. If you remove Thor, you can [download the Thor sheet](https://raw.githubusercontent.com/Jxke/Puter/v0.1.2/desktop/skins/Thor.png) and import it again.

<img src="docs/rename-avatar.png" width="530" alt="Renaming Thor in Avatar Studio">

### Sprite sheet format

Use transparent PNG or WebP up to 20 MiB, with eight 192 × 208 cells per row. The first nine rows hold idle, run right, run left, wave, jump, error, waiting, working and review (6, 8, 8, 4, 5, 8, 6, 6, 6 frames). Two optional rows add 16 clockwise looks starting at twelve o’clock. The studio checks the grid, visible content and transparency. Check alignment and style in the preview yourself.

Puter measures the idle silhouette once per load and fits the whole sheet to a common scale and floor, leaving room for wide poses and jumps. It preserves differences between drawings within the sheet. Custom avatars reuse jump poses for holding and flight, waiting for low allowance and still idle for sleep. The CRT's special screen effects and hand animations stay with the original.

See the [design rules](design-rules.md) for typography, spacing and panel states.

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
