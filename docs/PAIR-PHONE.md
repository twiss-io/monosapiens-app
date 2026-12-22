# Pair an iPhone or Android phone with your Mac

Your Mac runs Monosapiens and holds your records. Each phone connects to the same workspace through its browser. Keep the Mac awake and connected. You can pair more than one phone.

## Get the update on your Mac

- **Already installed** — Finish your current conversation. With Monosapiens running, open **app → Pair a Phone.command** in a separate Git checkout of the updated feature branch. Type **y** when asked. It backs up the files it changes, adds the QR dependency if needed, briefly restarts the voice service and opens the pairing screen. It leaves the vault, account configuration and agent in place. The dashboard-only updater cannot add server features.
- **Installing for the first time** — Use Monosapiens Setup built from this branch. Finish the desktop setup and select **Pair a phone**. A previously downloaded Setup app does not include this change.
- **Already updated** — Open [Paired devices on this Mac](http://localhost:8765/hud/cockpit/?open=devices) or select your initials → **Paired devices** in the local cockpit. Sign in on your Mac if prompted.

The updater checks the server and dashboard before replacing anything. It recognizes the original server and dashboards from `38a0490`, `6adccb5`, `c5a29ca` and matching managed dashboard installs. If it reports local edits, keep your changes and review them with the person who set up your Mac. The original files are backed up under `~/.monosapiens/cockpit-versions/before-phone-…`.

## Connect the first phone

1. Keep the pairing window open on your Mac. Follow the private access prompts. For Tailscale, sign in on both devices on the same private network, turn it on and choose **Turn on private access** on your Mac. If prompted, enable HTTPS. If you already use the supported custom domain, the panel can use that address.
2. Select **Create QR code**. Scan it with your phone camera and open it in Safari on iPhone or Chrome on Android. Use a regular browser tab so the connection survives closing the tab. If scanning fails, open the address shown under the QR code and enter the eight digits instead. The invitation is valid once, for five minutes.
3. Check the device name and tap **Request pairing**. Compare the **six digits** on the phone with the Mac. Only select **Approve** on your Mac when they match and you started this request. Choose **Deny** for an unexpected request. You have two minutes.
4. The phone opens your overview automatically. Bookmark this page after approval. For another phone, create a fresh code and repeat.

Keep invitations private. The QR contains a one-time invitation, never the desktop sign-in code. Opening the panel alone does not enable remote access. Only pair a personal browser you trust with your records, messages and voice. The phone can work with your data and send requests to the agent. Manage device access and review sensitive approvals on the Mac.

## Have a conversation

Tap your initials and look under **On this device**. Turn on **Spoken replies** and **Hands-free voice chat**. Use **Test speaker** to hear a short sample from the built-in Mac voice on this device. This checks playback without recording, sending a chat or calling a paid voice provider.

Return to Overview or Chat. Leave the message box empty, tap the **waveform**, allow microphone access and start talking. Pause at the end of your thought. Monosapiens sends it, reads the answer on this device, then listens again. End the voice session when finished. The controls apply separately to each browser. With manual voice mode, choose **Voice & text** before starting.

If you only see text, check the media volume, Bluetooth output, browser microphone permission and the speaker test. Keep the conversation in the foreground. Check whether typed chat works to rule out an account or connectivity problem. If configured, the voice service tries ElevenLabs first. For spoken cockpit replies it can render speech locally using [the Mac’s built-in voice](https://www.manpagez.com/man/1/say/). When no audio arrives, the browser tries an installed local voice. Text remains available in Chat.

## Disconnect a browser

On the Mac, open **Paired devices**, locate the browser and choose **Revoke**. A paired phone can also sign out of its browser. A new approval is required after revocation, sign-out, clearing site data or 90 days. If you lose a phone, revoke it on your Mac. The device list is stored under `~/.monosapiens/devices/phones.sqlite3`.
