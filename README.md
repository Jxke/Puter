# Puter

![Puter, a smiling CRT desktop companion](public/puter.png)

Puter is a Windows desktop companion for Codex. Click the pet to see remaining allowance, reset times, and the conversations using the most tokens in the current window. Drag and release to fling it.

![Puter's allowance panel](docs/allowance.png)

## Install on Windows

1. Install [Node.js 22.12 or newer](https://nodejs.org/) and sign in to Codex on this PC.
2. Clone this repository or download and extract the source ZIP.
3. Open PowerShell in the extracted folder and run:

   ```powershell
   .\Install-Puter.ps1 -Launch
   ```

4. Use the **Puter** desktop shortcut to launch it again. Keep the extracted folder in place because the shortcut points to it.

The PowerShell installer installs Electron and creates the shortcut. You can also launch from the source folder with `./Start-Puter.ps1`.

## Using Puter

- **Click** Puter to open the allowance panel. The forecast icon refreshes the third-party reset signal.
- **Right-click** Puter or its tray icon for Dashboard & settings, avatar options, motion settings, and Quit.
- **Open Dashboard & settings** to change completion alerts, toggle wandering, or pair a phone on your Wi-Fi.

Conversation percentages are shares of the tokens measured in local Codex logs during the current allowance window. Codex reports official allowance at the account level. The reset signal is a third-party forecast from [codex-reset.com](https://codex-reset.com/).

## Local data

Puter connects to the signed-in Codex app server on your PC. Its web dashboard runs on port 4783 and requires the local pairing code. Use phone pairing on trusted networks. To bind the dashboard to this PC only, set `MOTE_HOST` to `127.0.0.1` before starting Puter. Keep the `.local` folder private.

## Development

Run `npm.cmd test` from the repository root.
