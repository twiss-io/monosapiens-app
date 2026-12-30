# Pair an iPhone or Android phone with your Mac

Your Mac runs Monosapiens and holds your records. Each phone connects to the same workspace through its browser. Keep the Mac awake and connected. You can pair more than one phone.

[See the screens for each step](beta/pairing.md) · [Browse all twelve rooms](beta/README.md)

## Get the update on your Mac

- **Already installed** — Finish your current conversation. With Monosapiens running, open **Update Monosapiens.command** from a separate, updated checkout of the feature branch or a fully extracted branch ZIP. Type **y** when asked. It backs up the files it changes, adds the QR dependency if needed, briefly restarts the voice service and opens the pairing screen. It leaves the vault, account configuration and agent in place. The dashboard-only updater cannot add server features.
- **Installing for the first time** — Use Monosapiens Setup built from this branch. After installation, choose **Open Monosapiens**. On a Mac without a paired device the browser offers phone setup automatically. Choose **Continue on Mac without pairing** to skip. To add another phone later, use **Pair a phone**. A previously downloaded Setup app does not include this change.
- **Already updated** — Open [Paired devices on this Mac](http://localhost:8765/hud/cockpit/?open=devices) or select your initials → **Paired devices** in the local cockpit. Sign in on your Mac if prompted.

The updater checks the server and dashboard before replacing anything. It recognizes the original server and dashboards from `38a0490`, `6adccb5`, `c5a29ca`, `58296d6`, `551351b`, `2777b40` and matching managed dashboard installs. If it reports local edits, keep your changes and review them with the person who set up your Mac. The original files are backed up under `~/.monosapiens/cockpit-versions/before-phone-…`.

## Voice on an existing Mac

Finish any conversation first. In a separate Git checkout of the updated feature branch, double-click **app → Update Voice.command**. Keep Monosapiens running, confirm the update with **y**, then wait for the dashboard to open. Reload the page on paired phones. This updates the server and dashboard together without changing your profile or pairing the phone again.

### Meet your assistant

After saving your profile, watch the sculpture lead you through your day and the twelve pillars. A thread of light carries a suggested walk into Health. This example leaves your records unchanged. Devices with reduced motion or without WebGL use a shorter tour. You can pause or skip. If you choose **Answer by voice after tour**, the microphone starts after the first question. Otherwise it stays off until you tap the waveform. Say “More time with my kids”, type “Deep work” or tap a suggestion. Review the proposed time before saving. Choose **Name your assistant** to go straight to naming. You can also choose **Ideas** or **Later**. On the Mac, the third step offers a practice request and optional app permissions. The fourth opens your day, pillars or chat. A paired phone skips the Mac lesson and goes directly to that last choice. You can come back through your initials → **Show me around**, or say “Show me around” in Overview or Chat.

The assistant starts as Monosapiens. At “What would you like to call me?” type a name of your choice, say “I’ll call you” followed by the name, or choose **Keep Monosapiens**. The choice follows you into chat. Your own profile and the Monosapiens logo stay the same. The Mac saves the name in your vault’s `.system/assistant-name.json`. Paired devices share it. Use **Assistant name** in your profile to change it or restore Monosapiens.

When you say just a name during the tour, check the spelling and confirm before saving. You can also say “Change your appearance to gold”, “Change your lighting to platinum” or “Reset your appearance”. Lighting applies to the current browser. Your original sculpture stays intact.

Once the Mac has the transcript, it can handle common greetings, names, time and date questions locally. These still appear in Chat. Transcribing, speaking and more involved requests can take longer depending on your device and providers.

### Try a request on your Mac

1. Open [the local dashboard](http://localhost:8765/hud/cockpit/) on the Mac running Monosapiens. Sign in and choose **Voice & text** for spoken replies. Say “Show me around” or choose your initials → **Show me around**. You can also go directly to **Mac control** from your initials.
2. Try **Open Calculator**. Review the app and choose **Allow once**. It comes to the front. Switch back to Monosapiens to continue. Choose **Deny** or let the request expire to leave things as they were.
3. Try “Open a new Safari tab and search for coffee in Singapore.” Check the words that will go to Google before approving. macOS may ask for [Automation permission](https://support.apple.com/en-hk/guide/mac-help/mchl108e1718/mac) the first time you ask for a new tab. You can review this under **System Settings → Privacy & Security → Automation**.
4. Other requests include “Open YouTube in Chrome” and “Open Notes on my Mac”. Use “my notes” to stay inside Monosapiens. Tap the waveform again to start another conversation when you return.

These shortcuts work for supported apps, selected websites, new tabs and Google searches in Safari or Chrome. Each request needs a fresh approval on the local Mac dashboard. Success means your Mac accepted the request. Check the browser to see the results. These shortcuts cannot close a tab, send messages or submit forms. They are unavailable on paired phones.

#### Optional help inside apps

Opening Calculator and searching the web work without screen access. For tasks that need clicks or typing, select **Set up app control** in the tour. This uses the existing Hermes computer-use tool when available.

- **Accessibility** lets the CuaDriver helper click and type. Turn it on yourself if you want this, then return to the dashboard.
- **Screen Recording** allows the helper to see what’s on screen, including private content. Close sensitive windows first. Review the setting in **Screen & System Audio Recording**. Return here and choose **Check again** if needed.
- To skip, choose **Continue without access**. To revoke either permission, open **System Settings → Privacy & Security** and switch off CuaDriver under the relevant permission.

### Start a conversation

1. In **Overview** or **Chat**, tap the waveform beside an empty message or press **⌘ Shift Space** with the page active. You can also use **Ctrl Shift Space**. Allow microphone access if the browser asks.
2. Speak naturally. With **Hands-free voice chat** on, a short, clear question can send after half a second of silence. Other turns wait about a second. The microphone pauses during the reply. It listens again after successful playback while the page stays in front. For long pauses, turn hands-free off and use the send arrow.
3. Tap **Back to chat** or repeat the shortcut. A recording you haven’t sent is discarded. If you already sent it, the reply can finish as text while you draft a follow-up.

On the first visit, **Voice & text** lets the sculpture introduce the first step after you save your profile. If your browser blocks the recording, use the speaker on the first-day card. **Text only** keeps it quiet. The introduction never starts the microphone.

### Make voice your own

Select your initials → **Profile**. Check **Spoken replies** first. **Test speaker** checks the Mac audio path on your current device. It always uses the Mac sample.

Open **Voice & listening** to see what handles each part of the conversation.

- **Listening** converts speech into text. The default Mac setup uses local Whisper. For Singapore English, try adding names and spellings you use often, such as Tampines or kopi. These hints are saved in this browser and sent to your Mac for the final local transcription. Avoid sensitive words on a shared browser. Clear the field to remove your hints. An English-only recognition model can still struggle when you switch languages.
- **Replies** use the configured voice model. When the Mac has a different chat model, you can turn on **Use my chat model for voice replies**. Changing this setting may start a different model session. It does not change speech recognition.
- **Reply voice** controls how you hear the answer. Automatic uses an existing ElevenLabs connection if configured, with Mac speech as a fallback. Choose **Mac system voice** to bypass ElevenLabs on this device. If the browser offers installed English voices, choosing one reads the completed response locally. These choices apply on your next turn.
- **Stream while I speak** is optional on a Mac using local transcription. It streams microphone audio to [Soniox](https://docs.soniox.com/api-reference/stt/websocket-api) during capture, including audio you later discard. This tab option excludes vault names and spelling hints. The key stays on the Mac. Use **Switch back to local listening** to stop streaming for future turns. If streaming fails, the server tries local transcription. A Mac already using a workspace-wide speech service keeps that configuration.
- **Set up ElevenLabs** on the Mac uses your own key and optional voice ID. This enables [streamed speech](https://elevenlabs.io/docs/api-reference/text-to-speech/stream) from reply text for devices using Automatic. The key stays on the Mac. A saved key does not guarantee that the account or voice works. Both optional providers can charge for use.

For a quick check, ask “How does my afternoon look?” Watch the transcript first. Wrong words point to recognition. Correct words with a slow answer point to model or tool time. An answer that appears promptly but takes time to hear points to speech playback. Only use real microphone tests with information you’re comfortable sharing with the configured services.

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

## Open your rooms on a paired phone

Use the browser in which you approved the request. From Overview, choose **Atrium** or say “Visit my Learning room.” Tap the dashboard control to see insights. Tap the scene outside the panels to go back. **Records** opens the searchable list. Tap the surrounding room or use the close control. Moving your finger to scroll or pan keeps the dashboard open.

Approve your phone only if you trust it with the whole personal workspace, including private contact details, room attachments, conversation boards, and voice. Account settings, permission grants and pairing other devices stay on the Mac. On a foldable, try a single pane if the browser places its hinge across the view. If the QR scanner opens an in-app browser, use the manual entry option in your preferred browser.

## Disconnect a browser

On the Mac, open **Paired devices**, locate the browser and choose **Revoke**. A paired phone can also sign out of its browser. A new approval is required after revocation, sign-out, clearing site data or 90 days. If you lose a phone, revoke it on your Mac. The device list is stored under `~/.monosapiens/devices/phones.sqlite3`.
