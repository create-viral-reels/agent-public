# Create Viral Reels for Mac

A small native app (Swift, AppKit, WKWebView). Its window shows the real panel, so the look is the look of the
panel. It also does the setup of the Mac agent without Terminal, and it has a menu bar item with the state of the agent.

The agent and its Terminal command stay as they are. The app uses the same installer (`agent/setup.sh`), the same
folders and the same LaunchAgent.

| Path | What it is |
|---|---|
| `Sources/CVRCore/` | Logic without a window: setup state machine, parser of the installer output, read-only detector of an agent, downloader, script runner |
| `Sources/CreateViralReels/` | The app: window and web view (`Browser.swift`), menus and menu bar item (`App.swift`), capture mode (`Capture.swift`) |
| `Resources/` | The setup page and the offline page (`ui.css` holds the tokens and the component rules of the panel's `app.css`), fonts, icon |
| `Tests/CVRCoreTests/` | Unit tests (`swift test`) |
| `apptests/` | Tests that start the built app in a test home with a stub server |
| `scripts/` | `build-app.sh`, `check-app.sh`, `test-all.sh`, `make-icon.swift` |

## Build

Needs macOS 13 or newer and the Swift command line tools (`xcode-select --install`). Xcode is not necessary.

```bash
bash macapp/scripts/build-app.sh
```

Result: `macapp/dist/Create Viral Reels.app` (Apple Silicon and Intel, ad-hoc signed) and the four release files in
`macapp/dist/release/`: `cvr-app.zip`, `cvr-app.zip.sha256`, `cvr-app.json`, `install-app.sh`. The build script calls
`macapp-install/package-app.sh` for them. `bash macapp-install/test-install.sh --real "<app>"` tests the install of the result.

Signing for a release outside this project (optional, not necessary for the curl install):

```bash
CVR_SIGN_IDENTITY="Developer ID Application: NAME (TEAMID)" \
CVR_NOTARY_PROFILE="profile-of-notarytool" CVR_MAKE_DMG=1 bash macapp/scripts/build-app.sh
```

- `CVR_SIGN_IDENTITY`: signs with that identity and the hardened runtime (microphone entitlement for voice recordings).
- `CVR_NOTARY_PROFILE`: sends the archive to the Apple notary service (`xcrun notarytool store-credentials` makes the profile), then staples the ticket.
- `CVR_MAKE_DMG=1`: also makes a `.dmg` with a link to Applications.
- `CVR_UNIVERSAL=0`: builds only for the CPU of this Mac.

## What macOS shows at the first open

- Installed with the curl command: `curl` sets no quarantine flag, so the ad-hoc signed app opens without a warning.
- Downloaded with a browser (a `.zip` or `.dmg` from a web page): the file gets the quarantine flag. macOS then says
  that it cannot check the app for malicious software. The user opens System Settings > Privacy & Security, then
  clicks "Open Anyway". A Developer ID signature and notarization remove this message.

## What the app does

1. **Window**: the live panel (`https://createviralreels.articleinnovator.com`). The sign-in stays (website data on disk).
   Copy and paste, file window for uploads, downloads to `~/Downloads` with "Show in Finder", links to other sites
   open in the browser, an offline page with "Try again" that also tries again by itself.
2. **Setup** (Create Viral Reels > Setup of this Mac…, Cmd-Shift-S): Sign in, Connect this Mac, Get the tools, Add the free
   voice (optional), Sign in to Claude, Ready. Each step shows the percent and the size or the time that stays, can be tried
   again, and continues after a quit. "Ready" comes only after a real answer of Claude.
   **After a link from the phone** (`link-code`, from the install line) the page shows one screen at a time: no sign-in, the
   tools and the voice come by themselves, Claude is last. A download that stops, no internet and too little space
   (8 GB for all, 2.7 GB for the voice) have their own screens, and the app tries again by itself (`StopKind`, `retryNow`).
   The words are in `Resources/words.js`, in English and Hindi (the language of macOS first, then the choice of the user).
   Claude signed out later: the agent writes `claude_signed_in` in its settings, and the app shows "Sign in to Claude again".
3. **Connect**: the app runs `setup.sh connect`, shows the pairing code and opens the approval page of the panel in
   its window. The user clicks "Approve". The token goes where the agent puts it (login Keychain). The app does not read it.
4. **A Mac that has an agent**: the app only reads (see `AgentDetector.swift`). It shows "This Mac is connected" and
   starts no installer.
5. **Menu bar item**: one state, in a fixed order: Offline, Working on a reel (step and percent), Needs update, Connected. An update that waits under Offline or Working is a second line. Open, Setup,
   Start at login, Quit. A quit of the app does not stop the agent.
6. **Sync**: the app keeps no copy of data. A new panel build loads by itself when the page is idle.
7. **Desktop**: Cmd-N "Make a Reel", Cmd-, settings, Cmd-R, Cmd-[ and Cmd-], Dock progress while a reel renders,
   a notification "Your reel is ready" that opens the page of that reel, a video dropped on the window starts
   "Add a video" (a file that is not a video gets one message), the window keeps its size and position.
8. **This Mac in the panel**: the app calls `window.cvrApp.setMac({state, agentId, update})`, so the panel marks the card of this Mac.

Not in version 1: "Pause rendering" in the menu (the agent has no pause of its own, the panel has one in Your Macs),
3D styles in the setup (the engine keeps them off), an update of the app from inside the app (the install command
updates it).

### When the server does not know this Mac

A server with a new database does not know the pairing of this Mac. The agent saves this (`unknown_at`) and keeps the
pairing, because the old database can come back. An agent from before app 1.0.7 does not save it, so the app asks the server
itself (`GET /api/agent/v1/known`, no key). The app then shows "Connect this Mac again" with one button. The button gets a
one-time code with the sign-in of the window, and `setup.sh connect` replaces the pairing only after the answer "unknown".
Each other answer keeps the old pairing. The tools, the voice and the Claude sign-in stay.

## Tests

```bash
bash macapp/scripts/test-all.sh          # unit tests, build, bundle checks, 4 app tests, the rule table
python3 macapp/apptests/test_setup.py    # one test file alone (the app must be built)
```

| Test | Rules | What it does |
|---|---|---|
| `swift test` | logic | parser, progress, state machine, detector (it writes nothing), manifest, script runner |
| `scripts/check-app.sh` | bundle | files, Info.plist, signature, both CPUs, `--version` and `--self-check` without a window |
| `apptests/test_design.py` | R4 | tokens and component rules equal to `app.css`, computed styles of the pages drawn by the app (light and dark) |
| `apptests/test_setup.py` | R3 R5 R6 R7 R8 R11 | the whole setup with clicks only: no internet, a download that stops, pairing, quit and continue, voice, the agent after the quit |
| `apptests/test_existing.py` | R9 R10 R17, notification, Dock | a home with a paired agent: nothing changes (checksums), all menu states, Dock, notification |
| `apptests/test_states.py` | R7 R10 R17 | all 32 combinations of paired, running, contact, reel and update; the version of the bundle (web-only, engine, agent, old form, a stopped update); the free voice continues after a cut |
| `apptests/test_window.py` | R14 R15 R16 R17, drop, shortcuts, window frame, offline | sign-in stays, file window, downloads, a change in a browser shows in the app, new panel build, offline and recovery, menus |
| `apptests/test_real.py` | the link, the first run, the new pages | the real server code of a SaaS checkout, the real agent and Claude check, with a fake Claude and small downloads. Run it by hand: the variables are in its first lines |
| `apptests/test_freeze.py` | the app never freezes | the main thread answers in less than 1 second while launchctl, the database and an unpack are slow, and at a quit |
| `apptests/long_run.py` | the same, for 20 minutes or more | run it by hand before a release: all state changes, pauses and page loads, with a watchdog |

`test_design.py` reads the panel's `app.css` from `../saas/app.css` next to the agent repository, or from `CVR_PANEL_CSS`.

How the app tests work: they drive a test build of the app (`CVR_APP_VARIANT=test bash scripts/build-app.sh`, a debug
build in `dist/test/`; `test-all.sh` makes it). It has its own bundle id (`….test`). Only a test build has the test hooks: `CVR_APP_HOME` (a test home),
`CVR_APP_SERVER` (the stub server of `apptests/harness.py`), `CVR_APP_RESOURCES` and the other `CVR_APP_*` variables.
In a test home the app writes its state to `app-state.json` and runs the commands that a test writes to
`test-cmd.js`. `apptests/stub-setup.sh` stands in for `agent/setup.sh`: it prints the same lines and makes the same
files, but it downloads nothing and refuses a home that is not a test home. Nothing touches the real agent, launchd,
the Keychain or the live server.

A release build ignores all those variables: it always uses the real home and the server of the product. It has one
test switch, the live hook `CVR_APP_LIVE_TEST=1` (the live test of a release drives the installed app with it). The
test driver is then on with the real paths and the default server. The window title and the menu bar item say "Test
mode". The app keeps the sign-in of the user, reads the real launchd state, and never downloads or runs the
installer. `--self-check` shows `"liveHook": true`.

Pictures and layout facts for a comparison with a browser: `CreateViralReels --capture spec.json`
(see `Capture.swift`; `Resources/capture.js` is the collector).

## Third-party parts

- Lato font files (`Resources/fonts`, SIL Open Font License 1.1, `OFL.txt`), the same files as the panel.
- No other third-party code. The app uses only frameworks of macOS (AppKit, WebKit, CryptoKit, SQLite, Network, ServiceManagement, UserNotifications).
