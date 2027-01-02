# Mac app: install by one command

This folder installs and updates the Mac app "Create Viral Reels" with one command, the same way as the agent.

```bash
curl -fsSL https://<server>/install-app.sh | bash
```

The same command installs the app the first time and updates it later.

A link from the phone (the page `#/mac/<code>`) gives the line with a one-time code. The code works one time, for 30 minutes:

```bash
curl -fsSL https://<server>/install-app.sh | CVR_LINK_CODE=<code> bash
```

The script writes the code to `~/Library/Application Support/CreateViralReelsApp/link-code` (mode 600). The app reads it,
connects the Mac with no sign-in, and deletes the file. An older app ignores the file: the user signs in, as before.

| File | What it does |
|---|---|
| `install-app.sh` | The script behind the command. The release step fills in its values. |
| `package-app.sh` | Makes the release files from a built `Create Viral Reels.app`. |
| `make-stub-app.sh` | Makes a small stub app for the tests. It is never released. |
| `test-install.sh` | The automatic tests (about 30 seconds). |

## What the installer does

- It checks macOS, the macOS version and the CPU type. It refuses `sudo`.
- It downloads `cvr-app.zip` and compares the SHA-256 with the value in the script.
- It unpacks the archive in a temporary folder and checks the bundle and its signature.
- It copies the app to a hidden name in the Applications folder, then renames it. The old version stays until that rename.
- It stops an open app with a stop signal (the normal quit of the app) and starts it again after the update.
- It opens the app and asks no question.
- It prints one message and exits with a code that is not 0 when a step fails. The Applications folder then holds the old app, or no app.

The app goes to `/Applications`. When that folder is not writable, the app goes to `~/Applications`. An app that is
already in `~/Applications` gets its update there.

The installer writes only the app bundle and its own temporary folder. It does not read or change
`~/Library/Application Support/CreateViralReels*`, `~/Library/LaunchAgents`, the Keychain or the logs of the agent.
Thus the connection of the Mac survives an update.

An Intel Mac gets the app when the build holds `x86_64`. The installer then says that the 3D styles do not work there.
A build for Apple Silicon only is refused on an Intel Mac with a clear message.

## Options (environment variables)

| Variable | Use |
|---|---|
| `CVR_APP_BASE_URL` | The folder URL of `cvr-app.zip` and `cvr-app.json` (https, or http on 127.0.0.1 and localhost). |
| `CVR_APP_INSTALL_DIR` | The folder that gets the app. It must exist. |
| `CVR_APP_NO_OPEN=1` | Do not open the app at the end. |
| `CVR_APP_FORCE=1` | Install again when the same version is there. |
| `CVR_APP_SYSTEM_APPS`, `CVR_APP_OPEN_CMD` | Tests only: a folder in place of `/Applications`, a program in place of `open`. |

## Release

```bash
bash macapp/scripts/build-app.sh                                   # the app builder's command
bash macapp-install/package-app.sh "macapp/dist/Create Viral Reels.app"   # writes macapp-install/dist/
```

Upload the four files of `dist/` to the panel server:

| File | URL |
|---|---|
| `install-app.sh` | `https://<server>/install-app.sh` |
| `cvr-app.zip` | `https://<server>/install/cvr-app.zip` |
| `cvr-app.zip.sha256` | `https://<server>/install/cvr-app.zip.sha256` |
| `cvr-app.json` | `https://<server>/install/cvr-app.json` |

`install-app.sh` holds `__CVR_SERVER__/install` as its download address. nginx must write the server address into
`__CVR_SERVER__`, as it does for `install.sh`. To serve the files from a different place, set
`CVR_APP_BASE_URL=https://…` when you run `package-app.sh`. Always upload the four files of one run together,
because the installer holds the checksum of its archive.

`cvr-app.json` is the version file. The update check of the app can read `version`, `build` and `sha256` from it.

The archive is a `.zip` made with `ditto -c -k --keepParent`. It keeps the signature, the attributes and the links in
the bundle. A `.dmg` gives nothing more to an install by script.

### Developer ID and notarization (optional, for later)

| Variable | Use |
|---|---|
| `CVR_SIGN_IDENTITY` | `Developer ID Application: … (TEAMID)`. Signs the copy with the hardened runtime and a timestamp. |
| `CVR_SIGN_ENTITLEMENTS` | The entitlements file for that signature. |
| `CVR_NOTARY_PROFILE` | A keychain profile of `xcrun notarytool store-credentials`. Notarizes, then staples the ticket. |

Without these variables, a valid signature of the built app stays. An app with no signature gets an ad-hoc signature.

## The macOS warning on the first open

macOS shows the warning only for a file that has the download mark `com.apple.quarantine`. A browser adds that mark.
`curl` does not add it, so an app that this command installs opens with no warning, also with an ad-hoc signature.
`spctl --assess` says "rejected" for an ad-hoc build. That answer is the result for a file with the mark, for
example the same `.zip` from a browser download. Such a download needs a Developer ID signature and notarization.

## Tests

```bash
bash macapp-install/test-install.sh
bash macapp-install/test-install.sh --real "macapp/dist/Create Viral Reels.app"
```

The tests use one temporary folder with its own home, a local server on a free port of 8771-8779 and a recorder in
place of `open`. They never write `/Applications`, `~/Applications` or the real agent. They compare checksums of
the real agent's files, launch agent and Keychain item attributes before and after the run.
