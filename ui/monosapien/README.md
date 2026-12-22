# Monosapiens cockpit

The redesigned dashboard is available alongside the original dashboard at `/hud/cockpit/`. The classic entry point is still `/hud/`. The update channel is unchanged.

For Mac pairing and spoken replies, [update both the cockpit and server](../../docs/PAIR-PHONE.md). Run **app/Pair a Phone.command** in a separate Git checkout, or choose **Pair a phone** in Setup built from this branch.

For dashboard-only changes on an existing Mac installation, run **Update Dashboard.command** in the top-level **app** folder after pulling this branch. For the new installer UI, rebuild **Monosapiens Setup.app** with the top-level **app/build.sh**. It opens the cockpit when available.

## Rebuild from this directory

Use the locked dependencies and a Node version supported by Vite. The tested version was Node 26.13.1.

```sh
npm ci --prefix cockpit
node build.mjs
```

The build runs the release packager, updates the dashboard served by the app at `server/hud/cockpit/index.html` and prepares both standalone clients in `planning/`. The inventory with SHA-256 checksums and the separate Mac package are under `planning/release-review/`. The build never installs a service, uploads a client, opens a vault or signs in. The dashboard package only ships the client. Mac pairing runs in the Mac server and is independent of the Windows relay.

## Desktop and phone

On Windows, the existing launcher requires a separately provisioned Monosapiens-Full environment, vault, local models, Hermes profile and private relay. Install `planning/integration/requirements-pairing.txt` in that app's Python environment. Keep secrets and runtime state outside the checkout. The Windows adapter wraps the already installed upstream server and restricts approval to sessions created by the desktop launcher.

For the Windows desktop window on a provisioned PC, run **planning/integration/desktop/install-desktop.ps1** after building the clients. Use **Open Monosapien on PC.cmd** for browser setup. Choose a name, reply preferences and a model. Use **Pair your phone** on the last page, or **Your space → Paired devices** any time. **Pair a phone.cmd** opens the same panel. The phone browser uses the same PC profile and skips the setup questions. Browser preferences such as spoken replies are local. The ChatGPT picker asks the signed-in Hermes profile for its model catalog and marks the fallback list when discovery is unavailable.

The owner-only private Site and a running native relay are prerequisites. The worker source in `planning/sites/` assumes owner authentication, a private bucket and a separately provisioned service secret. It must never be deployed publicly. The Windows relay uses the current authenticated Site origin, keeps the original absolute expiry on resume and makes outbound requests. No inbound Windows port is exposed.

- Creating the first invitation turns on approval for every remote browser, including existing owner sessions. The owner sign-in still applies. Until that action the existing private preview retains its owner-only access.
- The QR and eight digits share a five-minute lifetime and one claim. The desktop user compares the six digits and approves or denies within two minutes. A label is supplied by the browser and cannot prove identity.
- A paired browser stores a random credential in origin-specific storage. The PC keeps its digest, status, label and activity in `%LOCALAPPDATA%/Monosapiens-Full/companion.sqlite3`. Clearing browser data requires pairing again. The adjacent required marker prevents a lost registry from silently disabling approvals.
- Revocation blocks subsequent requests. A visible tab checks every 20 seconds and on return. Revocation cannot erase information already delivered or undo queued work. Pairing only controls the private relay. Management and account setup stay on the PC.
- Future releases need installer and update integration, provisioning and renewal for the private connection, a production security review, and physical iOS and Android validation. A trusted owner-only trial Site is intended for testing.

## Validation

Run from this directory after building on the provisioned Windows test machine. Use the app Python environment for the Python tests. The paired browser test imports the existing trial relay libraries. Install `Pillow==13.0.0` and `zxing-cpp==3.2.2` under `planning/release-review/qr-test-deps` to decode QR screenshots. Install Chrome for the browser checks.

```sh
python -I -B planning/integration/test_device_pairing.py
python -I -B planning/integration/test-session-host.py
python -I -B planning/integration/test-chat-models.py
python -I -B planning/integration/test-subscription-login.py
node planning/integration/test-pair-browser.mjs
node planning/integration/test-model-picker.mjs
```

These use isolated data. The optional `test-native-ui.mjs --release --models` instead reads the running PC through the encrypted transport. It does not change the model or send a chat prompt.
