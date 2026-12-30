// Monosapiens Setup: a one-window installer. Choose Install Monosapiens, it copies the bundled
// Monosapiens files to ~/.monosapiens/app and runs install/install.sh stage by stage.
// Build with app/build.sh (needs only the Xcode command-line tools).
import SwiftUI
import AppKit
import CoreImage.CIFilterBuiltins
import UniformTypeIdentifiers

// MARK: - theme
extension Color {
    static let obsidian = Color(red: 0.028, green: 0.028, blue: 0.034)
    static let surface = Color(red: 0.095, green: 0.095, blue: 0.107)
    static let gold = Color(red: 0.91, green: 0.79, blue: 0.62)
    static let ink = Color(red: 0.955, green: 0.945, blue: 0.925)
    static let dim = Color(red: 0.735, green: 0.725, blue: 0.705)
    static let confirmed = Color(red: 0.84, green: 0.87, blue: 0.80)
    static let bad = Color(red: 1, green: 0.64, blue: 0.56)
}

// MARK: - model
enum StageState: Equatable { case waiting, running, done, failed }

// The four ways to give Monosapiens a brain. Sign-in itself is Hermes's; the app only drives it.
enum SignInOption: String, CaseIterable, Identifiable {
    case chatgpt, claude, apiKey, nous
    var id: String { rawValue }
    var title: String {
        switch self {
        case .chatgpt: return "Sign in with ChatGPT"
        case .claude: return "Sign in with Claude"
        case .apiKey: return "Use an API key"
        case .nous: return "Nous Portal (free tier)"
        }
    }
    var subtitle: String {
        switch self {
        case .chatgpt: return "Uses your ChatGPT Plus or Pro plan"
        case .claude: return "Uses your Claude Pro or Max plan"
        case .apiKey: return "Anthropic, OpenAI or OpenRouter"
        case .nous: return "Free account from the makers of Hermes"
        }
    }
    var icon: String {
        switch self {
        case .chatgpt: return "bubble.left.and.bubble.right.fill"
        case .claude: return "sparkle"
        case .apiKey: return "key.fill"
        case .nous: return "gift.fill"
        }
    }
}

struct APIProvider: Identifiable, Hashable { let id: String; let name: String }
let apiProviders = [APIProvider(id: "anthropic", name: "Anthropic"),
                    APIProvider(id: "openai-api", name: "OpenAI"),
                    APIProvider(id: "openrouter", name: "OpenRouter")]

struct Stage: Identifiable {
    let id: String
    let title: String
    var state: StageState = .waiting
    var message = ""
}

/// One signed-in subscription and the models it offers (from install/models.sh list).
struct ModelSub: Decodable, Identifiable, Hashable { let provider: String; let label: String; let models: [String]; var id: String { provider } }
struct ModelPick: Decodable, Equatable { var provider: String; var model: String }

@MainActor
final class Installer: ObservableObject {
    enum Phase { case welcome, installing, signin, finished, failed, telegram, google, prefs, apps, remote }
    enum GoogleStatus: Equatable { case checking, guide, file, signingIn, paste, done, failed }
    enum TelegramStatus: Equatable { case starting, scan, token, waitStart, done, failed }
    enum SignInStatus: Equatable { case choosing, working, needsPaste, checking }

    @Published var phase: Phase = .welcome
    @Published var stages: [Stage] = []
    @Published var liveLine = ""
    @Published var elevenKey = ""
    @Published var voiceID = ""
    @Published var moveOldVault = false
    @Published var replacePort = false
    @Published var hudCode = ""
    // Your preferences (saved through the voice server's settings API; all editable later in Settings)
    // Offer the six optional connections from Ready, after the required setup.
    private var offerPhone = false
    @Published var guided = false
    let flow: [Phase] = [.signin, .google, .telegram, .apps, .remote, .prefs]
    var stepIndex: Int? { guided ? flow.firstIndex(of: phase) : nil }
    func stepTitle(_ p: Phase) -> String {
        switch p { case .signin: return "AI models"; case .google: return "Google"; case .telegram: return "Telegram"
                   case .apps: return "Your Mac's apps"; case .remote: return "From anywhere"
                   case .prefs: return "Preferences"; default: return "" }
    }
    /// Leave the current page: the next step when guided, else back to the Ready screen.
    func advance() {
        if guided, let i = flow.firstIndex(of: phase), i + 1 < flow.count { go(flow[i + 1]) }
        else { guided = false; phase = .finished }
    }
    func startTour() {
        guided = true
        go(.signin)
    }
    func go(_ p: Phase) {
        switch p {
        case .signin: manageModels()
        case .google: connectGoogle()
        case .telegram:
            if tgStatus == .done { phase = .telegram } else { connectTelegram() }
        case .apps: openApps()
        case .remote: openRemote()
        case .prefs: openPrefs()
        default: phase = p
        }
    }
    @Published var axOn = false
    @Published var srOn = false
    @Published var appsReady = false
    @Published var appsBusy = false
    @Published var appsMsg = ""
    // Use from anywhere (Tailscale): install → log in → turn on; checked every two seconds while the page is open
    @Published var rmInstalled = false
    @Published var rmSignedIn = false
    @Published var rmReady = false
    @Published var rmURL = ""
    @Published var rmBusy = false
    @Published var rmMsg = ""
    // Your own domain (Cloudflare Tunnel), the other way to reach the HUD from elsewhere: install/cloudflare.sh
    @Published var rmMode = "tailscale"        // which one the From anywhere page shows: tailscale | cloudflare
    @Published var cfInstalled = false
    @Published var cfSignedIn = false
    @Published var cfReady = false
    @Published var cfURL = ""
    @Published var cfHost = ""
    @Published var cfMsg = ""
    @Published var prefStt = "local"
    @Published var sonioxKey = ""
    @Published var quietOn = true
    @Published var quietFrom = "23:00"
    @Published var quietTo = "07:00"
    @Published var alertsOn = true
    @Published var briefOn = false
    @Published var briefTime = "07:30"
    @Published var checkinOn = false
    @Published var checkinTime = "21:30"
    @Published var backupOn = true
    @Published var prefsSaved = false
    @Published var prefsBusy = false
    @Published var prefsMsg = ""
    // sign-in screen
    @Published var signStatus: SignInStatus = .choosing
    @Published var signOption: SignInOption?
    @Published var signURL = ""
    @Published var signCode = ""
    @Published var signError = ""
    @Published var pasteText = ""
    @Published var apiProvider = apiProviders[0]
    @Published var apiKey = ""
    var modelProvider = ""           // passed to the model step once signed in
    @Published var connectedModels: [String] = []   // Hermes provider ids; the first is the main model
    @Published var addingModelLater = false         // opened from the Ready screen, not mid-install
    @Published var catalog: [ModelSub] = []
    @Published var loadingModels = false
    @Published var typing = ModelPick(provider: "", model: "")
    @Published var voice = ModelPick(provider: "", model: "")   // "" provider = same as typing
    // Telegram screen (optional, after Ready)
    @Published var tgStatus: TelegramStatus = .starting
    @Published var tgLink = ""          // what the QR encodes
    @Published var tgDeepLink = ""      // opens Telegram on this Mac
    @Published var tgWarning = ""
    @Published var tgMessage = ""
    @Published var tgBot = ""
    @Published var tgToken = ""
    @Published var tgBotLink = ""
    private var tgProc: Process?
    // Google screen (optional, after Ready): Hermes's google-workspace add-on does the work
    @Published var gStatus: GoogleStatus = .checking
    @Published var gConnected = false
    @Published var gFoundFile = ""
    @Published var gMessage = ""
    @Published var gStep: Int?
    @Published var gURL = ""
    @Published var gToday: Int?
    @Published var gPaste = ""
    private var gProc: Process?
    private var gIn: FileHandle?
    private var gBuffer = ""
    private var signProc: Process?
    private var signIn: FileHandle?
    private var signBuffer = ""
    private var answeredPrompts = 0
    private var keySent = false
    private var openedURL = false

    static weak var current: Installer?
    init() {
        Installer.current = self
        // Already installed: open on the Ready screen (connect Google/Telegram, change models)
        // instead of the welcome screen, so Setup doubles as the place to manage connections.
        let installed = FileManager.default.fileExists(atPath: home.appendingPathComponent(".monosapiens/app/server/.env").path)
        if installed && !dryRun && ProcessInfo.processInfo.environment["MS_FRESH"] == nil {
            phase = .finished
            hudCode = readHudCode()
            rememberSetupPath()
            DispatchQueue.main.async {
                self.refreshModels(); self.refreshTelegramStatus()
                // The HUD's Connections page opens Setup with --screen models|google|telegram
                let args = CommandLine.arguments
                switch args.firstIndex(of: "--screen").flatMap({ args.indices.contains($0 + 1) ? args[$0 + 1] : nil }) {
                case "models": self.manageModels()
                case "google": self.connectGoogle()
                case "telegram": self.connectTelegram()
                default: break
                }
            }
        }
    }

    /// Lets the HUD's Connections page find and open this app.
    func rememberSetupPath() {
        let f = home.appendingPathComponent(".monosapiens/setup-app")
        try? Bundle.main.bundlePath.write(to: f, atomically: true, encoding: .utf8)
    }

    /// Telegram card on the Ready screen: show "connected" if the profile already has a bot.
    func refreshTelegramStatus() {
        guard !dryRun else { return }
        if dryRun { return }
        let env = (try? String(contentsOf: home.appendingPathComponent(".hermes/profiles/monosapiens/.env"), encoding: .utf8)) ?? ""
        if env.split(separator: "\n").contains(where: { $0.hasPrefix("TELEGRAM_BOT_TOKEN=") && $0.count > 20 }) {
            tgStatus = .done; if tgBot.isEmpty { tgBot = "your bot" }
        }
    }

    /// Quitting mid-flow must not leave a helper holding a port or polling Telegram.
    func stopHelpers() {
        tgProc?.terminate(); tgProc = nil
        gProc?.terminate(); gProc = nil; gIn = nil
        signProc?.terminate(); signProc = nil
    }

    /// The Ready screen's Google card: check quietly whether Google is already connected.
    // MARK: Your Mac's apps (computer use)
    // Opening apps and websites needs nothing; acting inside apps needs CuaDriver switched on in two System Settings
    // lists. Each has its own button; the page checks both every two seconds while it's open.
    private func runAppsScript(_ args: [String]) async -> [String: Any] { await runJSONScript("install/computer-use.sh", args) }
    /// Run one of install/*.sh and read its last line as JSON.
    private func runJSONScript(_ name: String, _ args: [String]) async -> [String: Any] {
        let script = appDir.appendingPathComponent(name).path, env = hermesEnv
        return await Task.detached { () -> [String: Any] in
            let p = Process(), out = Pipe()
            p.executableURL = URL(fileURLWithPath: "/bin/bash"); p.arguments = [script] + args; p.environment = env
            p.standardOutput = out; p.standardError = FileHandle.nullDevice
            guard (try? p.run()) != nil else { return [:] }
            let data = out.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
            let line = String(decoding: data, as: UTF8.self).split(separator: "\n").last.map(String.init) ?? ""
            return (try? JSONSerialization.jsonObject(with: Data(line.utf8))) as? [String: Any] ?? [:]
        }.value
    }
    @MainActor private func applyApps(_ d: [String: Any]) {
        axOn = (d["accessibility"] as? Bool) ?? false
        srOn = (d["screen_recording"] as? Bool) ?? false
        appsReady = axOn && srOn
        if let msg = d["message"] as? String, !appsBusy { appsMsg = msg }
    }
    func refreshAppsStatus() {
        if dryRun { return }
        Task { @MainActor in applyApps(await runAppsScript(["status"])) }
    }
    func openApps() {
        phase = .apps; refreshAppsStatus()
        Task { @MainActor in                       // poll while the page is open
            while phase == .apps {
                try? await Task.sleep(nanoseconds: 2_000_000_000)
                if phase == .apps && !dryRun { applyApps(await runAppsScript(["status"])) }
            }
        }
    }
    func openPermission(_ which: String) {
        if dryRun || appsBusy { return }
        appsBusy = true
        appsMsg = which == "accessibility" ? "Opening Accessibility… switch on CuaDriver." : "Opening Screen Recording… switch on CuaDriver."
        Task { @MainActor in
            let d = await runAppsScript(["open", which])
            appsBusy = false; applyApps(d)
        }
    }

    // MARK: Use from anywhere (Tailscale)
    // A private network between the person's own devices: the HUD gets https://<mac>.<tailnet>.ts.net:8443 with a real
    // certificate, reachable only from devices signed in to their Tailscale. Nothing goes on the public internet.
    @MainActor private func applyRemote(_ d: [String: Any]) {
        rmInstalled = (d["installed"] as? Bool) ?? false
        rmSignedIn = (d["signed_in"] as? Bool) ?? false
        rmReady = (d["ready"] as? Bool) ?? false
        rmURL = (d["url"] as? String) ?? ""
        if let msg = d["message"] as? String, !rmBusy { rmMsg = msg }
    }
    @MainActor private func applyCloudflare(_ d: [String: Any]) {
        cfInstalled = (d["installed"] as? Bool) ?? false
        cfSignedIn = (d["signed_in"] as? Bool) ?? false
        cfReady = (d["ready"] as? Bool) ?? false
        cfURL = (d["url"] as? String) ?? ""
        if let h = d["host"] as? String, !h.isEmpty, cfHost.isEmpty { cfHost = h }
        if let msg = d["message"] as? String, !rmBusy { cfMsg = msg }
    }
    func refreshRemoteStatus() {
        if dryRun { return }
        Task { @MainActor in
            applyRemote(await runJSONScript("install/remote.sh", ["status"]))
            applyCloudflare(await runJSONScript("install/cloudflare.sh", ["status"]))
        }
    }
    func openRemote() {
        phase = .remote
        Task { @MainActor in                       // open on whichever one is already on
            applyRemote(await runJSONScript("install/remote.sh", ["status"]))
            applyCloudflare(await runJSONScript("install/cloudflare.sh", ["status"]))
            if cfReady && !rmReady { rmMode = "cloudflare" }
        }
        Task { @MainActor in
            while phase == .remote {
                try? await Task.sleep(nanoseconds: 2_000_000_000)
                if phase == .remote && !dryRun && !rmBusy {
                    if rmMode == "cloudflare" { applyCloudflare(await runJSONScript("install/cloudflare.sh", ["status"])) }
                    else { applyRemote(await runJSONScript("install/remote.sh", ["status"])) }
                }
            }
        }
    }
    func cloudflareAction(_ which: String) {
        if dryRun || rmBusy { return }
        let host = cfHost.trimmingCharacters(in: .whitespacesAndNewlines)
        if which == "enable" && host.isEmpty { cfMsg = "Type the address to use first, for example hud.yourdomain.com."; return }
        rmBusy = true
        cfMsg = ["get": "Downloading Cloudflare's tunnel app…",
                 "signin": "Opening Cloudflare in your browser… pick your domain, then press Authorize.",
                 "enable": "Pointing \(host) at this Mac… this takes about a minute.", "disable": "Turning it off…"][which] ?? ""
        Task { @MainActor in
            let d = await runJSONScript("install/cloudflare.sh", which == "enable" ? [which, host] : [which])
            rmBusy = false
            if d["installed"] == nil {
                if let msg = d["message"] as? String { cfMsg = msg }
                refreshRemoteStatus()
            }
            else { applyCloudflare(d) }
        }
    }
    func copyCloudflareURL() {
        NSPasteboard.general.clearContents(); NSPasteboard.general.setString(cfURL, forType: .string)
        cfMsg = "Copied. Open it on any computer and enter your HUD access code."
    }
    func remoteAction(_ which: String) {
        if dryRun || rmBusy { return }
        rmBusy = true
        rmMsg = ["get": "Opening the App Store… install Tailscale, then open it.",
                 "signin": "Opening Tailscale… log in from its icon in the menu bar.",
                 "enable": "Turning on access from anywhere…", "disable": "Turning it off…"][which] ?? ""
        Task { @MainActor in
            let d = await runJSONScript("install/remote.sh", [which])
            rmBusy = false
            if d["installed"] == nil {
                if let msg = d["message"] as? String { rmMsg = msg }
                refreshRemoteStatus()
            }
            else { applyRemote(d) }
        }
    }
    func copyRemoteURL() {
        NSPasteboard.general.clearContents(); NSPasteboard.general.setString(rmURL, forType: .string)
        rmMsg = "Copied. Open it on your other device and enter your HUD access code."
    }

    func refreshGoogleStatus() {
        if dryRun { return }
        let script = appDir.appendingPathComponent("install/connect-google.sh").path, env = hermesEnv
        Task.detached {
            let p = Process(), out = Pipe()
            p.executableURL = URL(fileURLWithPath: "/bin/bash")
            p.arguments = [script, "status", "--json"]; p.environment = env
            p.standardOutput = out; p.standardError = FileHandle.nullDevice
            guard (try? p.run()) != nil else { return }
            let text = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
            p.waitUntilExit()
            let connected = text.contains("\"state\": \"connected\"")
            await MainActor.run { if connected { self.gConnected = true } }
        }
    }

    let home = FileManager.default.homeDirectoryForCurrentUser
    var appDir: URL { home.appendingPathComponent(".monosapiens/app") }
    var script: URL {
        let base = dryRun ? (payload ?? appDir) : appDir
        return base.appendingPathComponent("install/install.sh")
    }
    var payload: URL? { Bundle.main.resourceURL?.appendingPathComponent("payload") }
    let dryRun = ProcessInfo.processInfo.environment["MS_DRY_RUN"] == "1"

    var progress: Double {
        guard !stages.isEmpty else { return 0 }
        return Double(stages.filter { $0.state == .done }.count) / Double(stages.count)
    }

    // Copy the bundled files, keeping anything the person already set up.
    func syncPayload() throws {
        guard let payload else { throw err("This app is missing its Monosapiens files. Rebuild it with app/build.sh.") }
        try FileManager.default.createDirectory(at: appDir, withIntermediateDirectories: true)
        let keep = [".venv", ".env", "config/server.yaml", "certs", "logs", "hud/jarvis.cer", "__pycache__"]
        var args = ["-a", "--delete"]
        keep.forEach { args += ["--exclude", $0] }
        args += [payload.path + "/", appDir.path + "/"]
        let (code, out) = run("/usr/bin/rsync", args)
        if code != 0 { throw err("Couldn't copy files: \(out.suffix(300))") }
    }

    func loadManifest() throws {
        let (code, out) = run("/bin/bash", [script.path, "--manifest"])
        struct M: Decodable { struct S: Decodable { let id: String; let title: String }; let stages: [S] }
        guard code == 0, let data = out.data(using: .utf8), let m = try? JSONDecoder().decode(M.self, from: data), !m.stages.isEmpty
        else { throw err("Installer didn't list its steps.") }
        stages = m.stages.map { Stage(id: $0.id, title: $0.title) }
    }

    func start() {
        guard phase == .welcome || phase == .failed else { return }
        phase = .installing
        Task {
            do {
                liveLine = "Copying Monosapiens files…"
                if !dryRun { try syncPayload() }
                if stages.isEmpty { try loadManifest() }
                await runStages()
            } catch {
                liveLine = error.localizedDescription
                phase = .failed
            }
        }
    }

    func retry() {
        guard phase == .failed else { return }
        guard !stages.isEmpty else { start(); return }
        liveLine = ""
        phase = .installing
        Task { await runStages() }
    }

    private func runStages() async {
        for i in stages.indices where stages[i].state != .done {
            stages[i].state = .running
            stages[i].message = ""
            let result = await runStage(stages[i].id)
            stages[i].message = result.message
            if result.needs == "signin" {            // not an error: the person has a choice to make
                stages[i].state = .waiting
                stages[i].message = "Waiting for you to sign in"
                signStatus = .choosing
                if modelProvider.isEmpty { signError = "" } else { signError = result.message }
                addingModelLater = false; refreshModels()
                phase = .signin
                return
            }
            stages[i].state = result.ok ? .done : .failed
            if !result.ok { phase = .failed; return }
        }
        hudCode = readHudCode()
        if !dryRun { rememberSetupPath(); offerPhone = true }
        guided = false
        phase = .finished
    }

    private func runStage(_ id: String) async -> (ok: Bool, message: String, needs: String) {
        // The preview reads the bundled manifest and simulates each step in
        // memory, without syncing over an existing installation or starting services.
        if dryRun {
            try? await Task.sleep(nanoseconds: 900_000_000)
            if id == "model" && modelProvider.isEmpty { return (false, "", "signin") }
            return (true, "Preview", "")
        }
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = "\(home.path)/.monosapiens/bin:\(home.path)/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        if !elevenKey.isEmpty { env["MS_ELEVENLABS_API_KEY"] = elevenKey }
        if !voiceID.isEmpty { env["MS_ELEVENLABS_VOICE_ID"] = voiceID.trimmingCharacters(in: .whitespaces) }
        // Permission is specific to one retry. Never inherit it from a launch environment.
        env["MS_MOVE_OLD_VAULT"] = id == "vault" && moveOldVault ? "1" : nil
        env["MS_REPLACE_PORT"] = id == "service" && replacePort ? "1" : nil
        moveOldVault = false
        replacePort = false
        if !modelProvider.isEmpty { env["MS_MODEL_PROVIDER"] = modelProvider }
        if !typing.model.isEmpty && typing.provider == modelProvider { env["MS_MODEL"] = typing.model }
        if !catalog.isEmpty { env["MS_VOICE_PROVIDER"] = voice.provider; env["MS_VOICE_MODEL"] = voice.model }
        let scriptPath = script.path
        return await withCheckedContinuation { cont in
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/bin/bash")
            p.arguments = [scriptPath, "--stage", id, "--json", "--non-interactive"]
            p.environment = env
            let out = Pipe(), errp = Pipe()
            p.standardOutput = out
            p.standardError = errp
            // stderr carries the human log: show its newest line live
            errp.fileHandleForReading.readabilityHandler = { h in
                let chunk = String(decoding: h.availableData, as: UTF8.self)
                if let last = chunk.split(separator: "\n").last(where: { !$0.trimmingCharacters(in: .whitespaces).isEmpty }) {
                    let line = String(last).replacingOccurrences(of: #"^\d\d:\d\d:\d\d\s+"#, with: "", options: .regularExpression)
                    Task { @MainActor in self.liveLine = line }
                }
            }
            p.terminationHandler = { proc in
                errp.fileHandleForReading.readabilityHandler = nil
                let text = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
                struct R: Decodable { let ok: Bool; let message: String; let needs: String? }
                let last = text.split(separator: "\n").last.map(String.init) ?? ""
                if let r = try? JSONDecoder().decode(R.self, from: Data(last.utf8)) {
                    cont.resume(returning: (r.ok, r.message, r.needs ?? ""))
                } else {
                    cont.resume(returning: (proc.terminationStatus == 0, proc.terminationStatus == 0 ? "Done." : "Step failed (exit \(proc.terminationStatus)).", ""))
                }
            }
            do { try p.run() } catch { cont.resume(returning: (false, "Couldn't start the installer: \(error.localizedDescription)", "")) }
        }
    }

    // MARK: sign-in
    // Hermes's sign-in is a terminal program. We run it inside `script` so it gets a
    // pseudo-terminal (unbuffered output, working paste prompts), read what it prints,
    // and type answers back: the pasted code, the API key, or Enter for "keep defaults".
    var hermesEnv: [String: String] {
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = "\(home.path)/.monosapiens/bin:\(home.path)/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        env["COLUMNS"] = "400"                   // keep long sign-in links on one line
        return env
    }

    func providerID(_ o: SignInOption) -> String {
        switch o {
        case .chatgpt: return "openai-codex"
        case .claude: return "anthropic"
        case .nous: return "nous"
        case .apiKey: return apiProvider.id
        }
    }

    func beginSignIn(_ o: SignInOption) {
        if o == .apiKey && apiKey.trimmingCharacters(in: .whitespaces).isEmpty { signError = "Paste your API key first."; return }
        signOption = o; signStatus = .working; signError = ""; signURL = ""; signCode = ""; pasteText = ""
        signBuffer = ""; answeredPrompts = 0; keySent = false; openedURL = false
        if dryRun { simulateSignIn(o); return }
        var args = ["-p", "monosapiens", "auth", "add", providerID(o)]
        switch o {
        case .chatgpt: args += ["--no-browser"]
        case .claude, .nous: args += ["--type", "oauth", "--no-browser"]
        case .apiKey: args += ["--type", "api-key"]  // key is typed into Hermes's hidden prompt, never put on the command line
        }
        let p = Process(), out = Pipe(), inp = Pipe()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/script")
        p.arguments = ["-q", "/dev/null", "/bin/bash", "-c", "exec hermes \"$@\"", "hermes"] + args
        p.environment = hermesEnv
        p.standardOutput = out; p.standardError = out; p.standardInput = inp
        out.fileHandleForReading.readabilityHandler = { h in
            let chunk = String(decoding: h.availableData, as: UTF8.self)
            if chunk.isEmpty { return }
            Task { @MainActor in self.onSignOutput(chunk) }
        }
        p.terminationHandler = { proc in
            out.fileHandleForReading.readabilityHandler = nil
            // read what Hermes printed last, so success or the real error isn't lost
            let rest = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
            Task { @MainActor in
                if !rest.isEmpty { self.onSignOutput(rest) }
                self.onSignExit(proc.terminationStatus)
            }
        }
        do { try p.run(); signProc = p; signIn = inp.fileHandleForWriting }
        catch { signStatus = .choosing; signError = "Couldn't start Hermes: \(error.localizedDescription)" }
    }

    private func type(_ s: String) { signIn?.write(Data((s + "\n").utf8)) }

    private func onSignOutput(_ chunk: String) {
        let clean = chunk.replacingOccurrences(of: "\u{1B}\\[[0-9;?]*[A-Za-z]", with: "", options: .regularExpression)
        signBuffer += clean
        let urls = signBuffer.matches(#"https://[^\s│╯╮]+"#)
        if let u = urls.first(where: { $0.contains("code") || $0.contains("oauth") || $0.contains("device") }) ?? urls.last { signURL = u }
        if let c = signBuffer.matches(#"\b[A-Z0-9]{4}-[A-Z0-9]{4,5}\b"#).last { signCode = c }
        if !signURL.isEmpty && !openedURL && !signBuffer.contains("Browser opened") {
            openedURL = true; openSignURL()
        }
        if signOption == .claude && signBuffer.contains("Paste it below") && signStatus == .working { signStatus = .needsPaste }
        if signOption == .apiKey && !keySent && signBuffer.contains("Paste your API key") {
            keySent = true; type(apiKey.trimmingCharacters(in: .whitespacesAndNewlines)); apiKey = ""
        }
        // Hermes may offer to switch models or ask y/N questions: Enter keeps its defaults
        let prompts = signBuffer.matches(#"(\[y/N\]|\[Y/n\]|Choice \[[^\]]*\][^\n]*):\s*"#).count
        while answeredPrompts < prompts { answeredPrompts += 1; type("") }
    }

    func openSignURL() { if !dryRun, let u = URL(string: signURL) { NSWorkspace.shared.open(u) } }

    func submitPaste() {
        let code = pasteText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !code.isEmpty else { return }
        type(code); pasteText = ""; signStatus = .checking
    }

    func cancelSignIn() {
        signProc?.terminate(); signProc = nil
        signStatus = .choosing; signOption = nil
    }

    private func onSignExit(_ code: Int32) {
        guard signProc != nil else { return }      // cancelled
        signProc = nil; signIn = nil
        guard let o = signOption else { return }
        signStatus = .checking
        let pid = providerID(o)
        let (_, list) = run("/bin/bash", ["-c", "PATH=\"\(hermesEnv["PATH"]!)\" hermes -p monosapiens auth list"])
        if list.contains("\(pid) (") {
            signedIn(pid)
        } else {
            let tail = signBuffer.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }
                .last { !$0.isEmpty && !$0.hasPrefix("^D") && !$0.hasPrefix("Waiting") } ?? ""
            signStatus = .choosing; signOption = nil
            signError = "That sign-in didn't finish\(tail.isEmpty ? "." : ": " + tail)"
        }
    }

    /// One sign-in worked: stay on the screen so the person can add another, or continue.
    private func signedIn(_ provider: String) {
        if !connectedModels.contains(provider) { connectedModels.append(provider) }
        signStatus = .choosing; signOption = nil; signError = ""
        loadModels()
        if dryRun, let wait = Double(ProcessInfo.processInfo.environment["MS_AUTOCONTINUE"] ?? "") {   // test hook
            DispatchQueue.main.asyncAfter(deadline: .now() + wait) { self.continueWithModels() }
        }
    }

    func refreshModels() {
        if dryRun { return }
        let (_, list) = run("/bin/bash", ["-c", "PATH=\"\(hermesEnv["PATH"]!)\" hermes -p monosapiens auth list"])
        let ids = list.matches(#"(?m)^[a-z0-9-]+(?= \([0-9]+ credentials?\))"#)
        connectedModels = connectedModels.filter(ids.contains) + ids.filter { !connectedModels.contains($0) }
        loadModels()
    }

    /// Fetch each subscription's models from Hermes, and the current typing/voice choice.
    func loadModels() {
        if dryRun {
            catalog = connectedModels.map { id in
                ModelSub(provider: id, label: Installer.modelLabel(id),
                         models: id == "anthropic" ? ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"]
                                                   : ["gpt-6.2-sol", "gpt-6.2-astra", "gpt-6.1-terra"]) }
            pickDefaults(); return
        }
        loadingModels = true
        let script = appDir.appendingPathComponent("install/models.sh").path, env = hermesEnv
        Task.detached {
            let p = Process(), out = Pipe()
            p.executableURL = URL(fileURLWithPath: "/bin/bash")
            p.arguments = [script, "list", "--json"]; p.environment = env
            p.standardOutput = out; p.standardError = FileHandle.nullDevice
            guard (try? p.run()) != nil else { await MainActor.run { self.loadingModels = false }; return }
            let data = out.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
            struct L: Decodable { let subscriptions: [ModelSub]; let typing: ModelPick; let voice: ModelPick }
            let line = String(decoding: data, as: UTF8.self).split(separator: "\n").last.map(String.init) ?? ""
            let list = try? JSONDecoder().decode(L.self, from: Data(line.utf8))
            await MainActor.run {
                self.loadingModels = false
                guard let list else { return }
                self.catalog = list.subscriptions
                if !list.typing.provider.isEmpty && list.typing.provider != "auto" { self.typing = list.typing }
                if !list.voice.provider.isEmpty { self.voice = list.voice }
                self.pickDefaults()
            }
        }
    }

    /// The model we recommend for typing on each provider (the strongest; voice uses a faster one).
    static let recommended: [String: String] = ["anthropic": "claude-opus-5-5", "openai-codex": "gpt-6.2-sol",
                                                "openai-api": "gpt-6.2-sol", "openrouter": "anthropic/claude-opus-5.5"]
    /// Fill any empty choice: typing = the recommended model of the first connected provider; voice = Claude Sonnet if
    /// connected (faster for speech), else same as typing.
    func pickDefaults() {
        func first(_ p: String) -> String {
            let ms = catalog.first { $0.provider == p }?.models ?? []
            if let r = Installer.recommended[p], ms.contains(r) { return r }
            return ms.first ?? ""
        }
        if !catalog.contains(where: { $0.provider == typing.provider }), let main = connectedModels.first(where: { id in catalog.contains { $0.provider == id } }) {
            typing = ModelPick(provider: main, model: first(main))
        }
        if voice.provider.isEmpty && !addingModelLater && catalog.contains(where: { $0.provider == "anthropic" }) && typing.provider != "anthropic" {
            voice = ModelPick(provider: "anthropic", model: catalog.first { $0.provider == "anthropic" }!.models.contains("claude-sonnet-5-5") ? "claude-sonnet-5-5" : first("anthropic"))
        }
        if !voice.provider.isEmpty && !catalog.contains(where: { $0.provider == voice.provider }) { voice = ModelPick(provider: "", model: "") }
    }

    func models(for provider: String) -> [String] { catalog.first { $0.provider == provider }?.models ?? [] }

    func continueWithModels() {
        let main = typing.provider.isEmpty ? (connectedModels.first ?? "") : typing.provider
        guard !main.isEmpty else { return }
        if addingModelLater { Task { await applyModelsLater() } } else { finishSignIn(main) }
    }

    /// From the Ready screen: the main model stays as it is. Settings are rewritten (voice moves
    /// to Claude if Claude is now connected) and the voice server restarts to pick them up.
    private func applyModelsLater() async {
        signStatus = .checking
        if !dryRun {
            let sh = appDir.appendingPathComponent("install/models.sh").path, t = typing, v = voice
            let results = await Task.detached { () -> [(Int32, String)] in
                func call(_ a: [String]) -> (Int32, String) {
                    let p = Process(), out = Pipe()
                    p.executableURL = URL(fileURLWithPath: "/bin/bash"); p.arguments = [sh] + a
                    p.standardOutput = out; p.standardError = FileHandle.nullDevice
                    guard (try? p.run()) != nil else { return (1, "") }
                    let o = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
                    p.waitUntilExit(); return (p.terminationStatus, o)
                }
                return [call(["set", "typing", t.provider, t.model]), call(["set", "voice", v.provider, v.model])]
            }.value
            if let bad = results.first(where: { $0.0 != 0 }) {
                signStatus = .choosing; signError = "Couldn't save the model choice: \(bad.1.trimmingCharacters(in: .whitespacesAndNewlines))"; return
            }
        } else { try? await Task.sleep(nanoseconds: 1_000_000_000) }
        signStatus = .choosing; addingModelLater = false; advance()
    }

    /// The Ready screen's "AI models" card.
    func manageModels() {
        addingModelLater = true; signError = ""; signStatus = .choosing; signOption = nil
        refreshModels(); phase = .signin
    }

    static func modelLabel(_ id: String) -> String {
        switch id {
        case "openai-codex": return "ChatGPT"
        case "anthropic": return "Claude"
        case "nous": return "Nous Portal"
        case "openrouter": return "OpenRouter"
        case "openai-api": return "OpenAI API"
        default: return id
        }
    }

    private func finishSignIn(_ provider: String) {
        modelProvider = provider
        signStatus = .choosing; signOption = nil
        phase = .installing
        Task { await runStages() }
    }

    private func simulateSignIn(_ o: SignInOption) {   // dry run: walk the screens, sign in to nothing
        Task {
            try? await Task.sleep(nanoseconds: 900_000_000)
            switch o {
            case .claude: signURL = "https://claude.ai/oauth/authorize?code=true"; signStatus = .needsPaste; return
            case .apiKey: break
            default: signURL = o == .nous ? "https://portal.nousresearch.com/manage-subscription?user_code=ABCD-1234" : "https://auth.openai.com/codex/device"
                     signCode = "ABCD-1234"
            }
            if ProcessInfo.processInfo.environment["MS_HOLD_SIGNIN"] == "1" { return }
            try? await Task.sleep(nanoseconds: 3_000_000_000)
            signedIn(providerID(o))
        }
    }

    func dryRunPasteDone() { if dryRun, let o = signOption { signedIn(providerID(o)) } }

    private func readHudCode() -> String {
        if dryRun { return "ms-demo-code" }
        let env = (try? String(contentsOf: appDir.appendingPathComponent("server/.env"), encoding: .utf8)) ?? ""
        return env.split(separator: "\n").first { $0.hasPrefix("JARVIS_HUD_TOKEN=") }
            .map { String($0.dropFirst("JARVIS_HUD_TOKEN=".count)) } ?? ""
    }

    /// Copies the HUD code (the HUD asks for it once), opens the HUD, then quits: Monosapiens
    /// itself runs as a background service that starts at login, so Setup has nothing left to do.
    func openHUD() {
        if dryRun { NSApp.terminate(nil); return }
        if !hudCode.isEmpty { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(hudCode, forType: .string) }
        let index = appDir.appendingPathComponent("server/hud/cockpit/index.html")
        let dashboard = offerPhone ? "/hud/cockpit/?open=devices&setup=phone" : "/hud/cockpit/"
        offerPhone = false
        let path = FileManager.default.fileExists(atPath: index.path) ? dashboard : "/hud/"
        NSWorkspace.shared.open(URL(string: "http://localhost:8765" + path)!)
        if ProcessInfo.processInfo.environment["MS_AUTOSTART"] == nil {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { NSApp.terminate(nil) }
        }
    }
    /// The signed bundle also upgrades older installations. Its check is read-only.
    @Published var phoneBusy = false
    @Published var phoneMessage = ""
    @Published var confirmPhoneUpdate = false
    func pairPhone(install: Bool = false) {
        guard !dryRun, !phoneBusy, !rmBusy, let payload else { return }
        phoneBusy = true
        phoneMessage = install ? "Updating this Mac. Keep Setup open…" : "Checking this Mac…"
        let helper = payload.appendingPathComponent("install/pair_phone.py").path
        let python = appDir.appendingPathComponent("server/.venv/bin/python")
        Task { @MainActor in
            let (status, text) = await Task.detached { () -> (Int32, String) in
                let task = Process(), pipe = Pipe()
                task.executableURL = python
                task.arguments = ["-I", "-B", "-X", "utf8", helper, install ? "--install" : "--check"]
                task.standardOutput = pipe
                task.standardError = FileHandle.nullDevice
                do { try task.run() } catch { return (1, "Reopen the latest Monosapiens Setup on this Mac.") }
                let data = pipe.fileHandleForReading.readDataToEndOfFile()
                task.waitUntilExit()
                return (task.terminationStatus, String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines))
            }.value
            phoneBusy = false
            phoneMessage = ""
            if status == 3 {
                confirmPhoneUpdate = true
            } else if status == 0 {
                phoneMessage = "If asked, sign in on this Mac with your private access code. Follow the steps in Paired devices, then match the numbers on both screens."
                if !NSWorkspace.shared.open(URL(string: "http://localhost:8765/hud/cockpit/?open=devices")!) {
                    phoneMessage = "Open Monosapiens on this Mac and choose Paired devices in your profile."
                }
            } else {
                phoneMessage = text.isEmpty ? "Couldn’t open pairing. Check this Mac and try again." : text
            }
        }
    }

    // MARK: Telegram
    // connect-telegram.sh asks Hermes's pairing service for a link, prints it as JSON, then
    // waits until the person taps "Create Bot" in Telegram and saves the bot to the profile.
    func connectTelegram() {
        phase = .telegram; tgStatus = .starting; tgMessage = ""; tgLink = ""
        if dryRun {
            Task {
                try? await Task.sleep(nanoseconds: 800_000_000); tgLink = "https://t.me/example_bot?start=demo"; tgStatus = .scan
                if ProcessInfo.processInfo.environment["MS_HOLD_TELEGRAM"] == "1" { return }
                try? await Task.sleep(nanoseconds: 4_000_000_000); tgBot = "@monosapiens_demo_bot"; tgStatus = .done
            }
            return
        }
        runTelegram(["--json"], input: nil)
    }

    /// "I already have a bot": stop the QR pairing and ask for the bot's key instead.
    func showTelegramToken() {
        let p = tgProc; tgProc = nil; p?.terminate()
        tgToken = ""; tgMessage = ""; tgStatus = .token
    }

    func connectTelegramToken() {
        let token = tgToken.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !token.isEmpty else { tgMessage = "Paste your bot's key first."; return }
        tgToken = ""; tgMessage = ""; tgStatus = .starting
        if dryRun {
            Task {
                try? await Task.sleep(nanoseconds: 800_000_000)
                tgBot = "@my_existing_bot"; tgBotLink = "https://t.me/my_existing_bot"; tgStatus = .waitStart
                if ProcessInfo.processInfo.environment["MS_HOLD_TELEGRAM"] == "1" { return }
                try? await Task.sleep(nanoseconds: 4_000_000_000); tgStatus = .done
            }
            return
        }
        runTelegram(["token", "--json"], input: token)   // the key goes in on stdin, never the command line
    }

    private func runTelegram(_ args: [String], input: String?) {
        let p = Process(), out = Pipe(), inp = Pipe()
        var buffer = ""                     // per process, so a stopped run's late output can't mix in
        p.executableURL = URL(fileURLWithPath: "/bin/bash")
        p.arguments = [appDir.appendingPathComponent("install/connect-telegram.sh").path] + args
        p.environment = hermesEnv
        p.standardOutput = out; p.standardError = FileHandle.nullDevice; p.standardInput = inp
        out.fileHandleForReading.readabilityHandler = { h in
            let chunk = String(decoding: h.availableData, as: UTF8.self)
            if chunk.isEmpty { return }
            Task { @MainActor in
                guard self.tgProc === p else { return }
                buffer += chunk
                while let nl = buffer.firstIndex(of: "\n") {
                    let line = String(buffer[..<nl]); buffer.removeSubrange(...nl)
                    self.onTelegramLine(line)
                }
            }
        }
        p.terminationHandler = { proc in
            out.fileHandleForReading.readabilityHandler = nil
            Task { @MainActor in
                guard self.tgProc === proc else { return }      // cancelled
                self.tgProc = nil
                if [.starting, .scan, .waitStart].contains(self.tgStatus) {
                    self.tgStatus = .failed; self.tgMessage = "Telegram setup stopped unexpectedly. Try again."
                }
            }
        }
        do {
            try p.run(); tgProc = p
            if let input { inp.fileHandleForWriting.write(Data((input + "\n").utf8)) }
            try? inp.fileHandleForWriting.close()
        } catch { tgStatus = .failed; tgMessage = "Couldn't start: \(error.localizedDescription)" }
    }

    private func onTelegramLine(_ line: String) {
        struct E: Decodable { let event: String; let link: String?; let qr: String?; let bot: String?; let message: String?; let warning: String? }
        guard let e = try? JSONDecoder().decode(E.self, from: Data(line.utf8)) else { return }
        switch e.event {
        case "qr": tgLink = e.qr ?? e.link ?? ""; tgDeepLink = e.link ?? tgLink; tgStatus = .scan
        case "waiting_start": tgBot = e.bot ?? ""; tgBotLink = e.link ?? ""; tgStatus = .waitStart
        case "done": tgBot = e.bot ?? ""; tgWarning = e.warning ?? ""; tgStatus = .done
        default: tgMessage = e.message ?? "Something went wrong."; tgStatus = .failed
        }
    }

    func leaveTelegram() {
        let p = tgProc; tgProc = nil; p?.terminate()
        advance()
    }

    // MARK: Google
    // connect-google.sh drives Hermes's Google setup and prints one JSON event per line.
    private func runGoogle(_ args: [String]) {
        gProc?.terminate(); gBuffer = ""
        let p = Process(), out = Pipe(), inp = Pipe()
        p.executableURL = URL(fileURLWithPath: "/bin/bash")
        p.arguments = [appDir.appendingPathComponent("install/connect-google.sh").path] + args + ["--json"]
        p.environment = hermesEnv
        p.standardOutput = out; p.standardError = FileHandle.nullDevice; p.standardInput = inp
        out.fileHandleForReading.readabilityHandler = { h in
            let chunk = String(decoding: h.availableData, as: UTF8.self)
            if chunk.isEmpty { return }
            Task { @MainActor in
                guard self.gProc === p else { return }      // a replaced process's late output is ignored
                self.onGoogleOutput(chunk)
            }
        }
        p.terminationHandler = { proc in
            out.fileHandleForReading.readabilityHandler = nil
            let rest = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
            Task { @MainActor in
                guard self.gProc === proc else { return }
                if !rest.isEmpty { self.onGoogleOutput(rest + "\n") }
                self.gProc = nil; self.gIn = nil
                if self.gStatus == .checking || self.gStatus == .signingIn || self.gStatus == .paste {
                    self.gStatus = .failed; self.gMessage = "Google setup stopped unexpectedly. Try again."
                }
            }
        }
        do { try p.run(); gProc = p; gIn = inp.fileHandleForWriting }
        catch { gStatus = .failed; gMessage = "Couldn't start: \(error.localizedDescription)" }
    }

    private func onGoogleOutput(_ chunk: String) {
        gBuffer += chunk
        while let nl = gBuffer.firstIndex(of: "\n") {
            let line = String(gBuffer[..<nl]); gBuffer.removeSubrange(...nl)
            struct E: Decodable { let event: String; let state: String?; let path: String?; let url: String?
                                  let today: Int?; let message: String?; let step: Int? }
            guard let e = try? JSONDecoder().decode(E.self, from: Data(line.utf8)) else { continue }
            switch e.event {
            case "status":
                switch e.state {
                case "connected": gConnected = true; gStatus = .done
                case "has_client": signInGoogle()
                default: gStatus = .guide
                }
            case "file": gFoundFile = e.path ?? ""
            case "stored": signInGoogle()
            case "open": gURL = e.url ?? ""; if let u = URL(string: gURL) { NSWorkspace.shared.open(u) }
            case "paste_needed": gStatus = .paste
            case "done": gToday = e.today; gConnected = true; gStatus = .done
            default:
                gMessage = e.message ?? "Something went wrong."; gStep = e.step
                if gStatus != .file { gStatus = .failed }
            }
        }
    }

    func connectGoogle() {
        phase = .google; gMessage = ""; gStep = nil; gStatus = .checking
        if dryRun { Task { try? await Task.sleep(nanoseconds: 600_000_000); gStatus = .guide }; return }
        runGoogle(["status"])
    }

    func showGoogleFile() {
        let p = gProc; gProc = nil; gIn = nil; p?.terminate()
        gStatus = .file; gMessage = ""; gStep = nil; gFoundFile = ""
        if dryRun { gFoundFile = "\(home.path)/Downloads/client_secret_demo.apps.googleusercontent.com.json"; return }
        runGoogle(["find-file"])
    }

    func storeGoogleFile(_ path: String) {
        gMessage = ""; gStep = nil
        if dryRun { signInGoogle(); return }
        runGoogle(["store", path])
    }

    func signInGoogle() {
        gStatus = .signingIn; gMessage = ""; gStep = nil; gURL = ""
        if dryRun {
            Task { try? await Task.sleep(nanoseconds: 3_000_000_000); gToday = 3; gConnected = true; gStatus = .done }
            return
        }
        runGoogle(["sign-in"])
    }

    func submitGooglePaste() {
        let line = gPaste.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !line.isEmpty else { return }
        gIn?.write(Data((line + "\n").utf8)); gPaste = ""; gStatus = .signingIn
    }

    func openGoogleStep(_ n: Int) { if let u = URL(string: googleSteps[n - 1].url) { NSWorkspace.shared.open(u) } }

    func leaveGoogle() {
        let p = gProc; gProc = nil; gIn = nil; p?.terminate()
        advance()
    }

    // MARK: Preferences
    func openPrefs() { prefsMsg = ""; phase = .prefs }

    private func api(_ method: String, _ path: String, _ body: [String: Any]?) async -> (Bool, String) {
        guard let url = URL(string: "http://127.0.0.1:8765" + path) else { return (false, "bad address") }
        var req = URLRequest(url: url); req.httpMethod = method; req.timeoutInterval = 60
        req.setValue(hudCode, forHTTPHeaderField: "x-jarvis-token")
        if let body { req.setValue("application/json", forHTTPHeaderField: "Content-Type"); req.httpBody = try? JSONSerialization.data(withJSONObject: body) }
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            let msg = ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["message"] as? String ?? ""
            return (code < 400, msg)
        } catch { return (false, "Monosapiens isn't answering yet") }
    }

    func savePrefs() {
        if dryRun { prefsSaved = true; advance(); return }
        prefsBusy = true; prefsMsg = ""
        Task { @MainActor in
            var problems: [String] = []
            func set(_ key: String, _ value: Any) async { let (ok, msg) = await api("PUT", "/api/settings/app", ["key": key, "value": value]); if !ok { problems.append(msg.isEmpty ? key : msg) } }
            let useSoniox = prefStt == "soniox" && !sonioxKey.trimmingCharacters(in: .whitespaces).isEmpty
            if useSoniox {
                let (ok, msg) = await api("PUT", "/api/settings/keys", ["name": "SONIOX_API_KEY", "value": sonioxKey.trimmingCharacters(in: .whitespaces)])
                if !ok { problems.append(msg.isEmpty ? "Soniox key" : msg) }
            }
            await set("stt.provider", useSoniox ? "soniox" : "local")
            await set("notify.quiet_hours", quietOn)
            await set("notify.quiet_start", quietFrom)
            await set("notify.quiet_end", quietTo)
            await set("notify.desktop", alertsOn)
            await set("backup.auto", backupOn)
            let deliver = tgStatus == .done ? "telegram" : "local"
            for (id, on, time) in [("b71ef0000001", briefOn, briefTime), ("c7ec1a000001", checkinOn, checkinTime)] {
                let (ok, msg) = await api("PATCH", "/api/automations/\(id)", ["preset": ["kind": "daily", "time": time], "deliver": deliver])
                if !ok { problems.append(msg.isEmpty ? "schedule" : msg); continue }
                _ = await api("POST", "/api/automations/\(id)/\(on ? "resume" : "pause")", [:])
            }
            prefsBusy = false
            if problems.isEmpty { prefsSaved = true; advance() }
            else { prefsMsg = "Some didn't save: " + problems.joined(separator: "; ") + ". You can set them in Settings later." }
        }
    }

    func openLog() { NSWorkspace.shared.open(home.appendingPathComponent("Library/Logs/monosapiens-install.log")) }

    func err(_ s: String) -> NSError { NSError(domain: "Monosapiens", code: 1, userInfo: [NSLocalizedDescriptionKey: s]) }
    private func run(_ exe: String, _ args: [String]) -> (Int32, String) {
        let p = Process(), pipe = Pipe()
        p.executableURL = URL(fileURLWithPath: exe)
        p.arguments = args
        p.standardOutput = pipe
        p.standardError = pipe
        do { try p.run() } catch { return (1, error.localizedDescription) }
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        return (p.terminationStatus, String(decoding: data, as: UTF8.self))
    }
}

extension String {
    func matches(_ pattern: String) -> [String] {
        guard let re = try? NSRegularExpression(pattern: pattern) else { return [] }
        return re.matches(in: self, range: NSRange(startIndex..., in: self)).compactMap { Range($0.range, in: self).map { String(self[$0]) } }
    }
}

// MARK: - views
struct Backdrop: View {
    var body: some View {
        ZStack {
            Color.obsidian
            RadialGradient(colors: [Color.white.opacity(0.064), .clear],
                           center: UnitPoint(x: 0.5, y: 0.27), startRadius: 0, endRadius: 335)
        }.ignoresSafeArea()
    }
}

// Same twelve ellipses as the dashboard wordmark in planning/day/craft.ts.
struct SetupMark: View {
    var body: some View {
        ZStack {
            ForEach(0..<12, id: \.self) { i in
                Ellipse().stroke(Color.ink, lineWidth: 0.63)
                    .frame(width: 13.33, height: 28.53)
                    .rotationEffect(.degrees(15 * Double(i)))
            }
        }.frame(width: 32, height: 32).accessibilityHidden(true)
    }
}

struct SetupHeader: View {
    @ObservedObject var m: Installer
    var caption: String {
        if let i = m.stepIndex { return "\(i + 1) / \(m.flow.count)   ·   \(m.stepTitle(m.phase))" }
        switch m.phase {
        case .welcome: return "Mac setup"
        case .installing: return "Installing"
        case .failed: return "Setup paused"
        case .finished: return "Ready"
        case .signin: return "AI account"
        default: return "Optional setup"
        }
    }

    var body: some View {
        HStack(spacing: 9) {
            SetupMark()
            Text("MONOSAPIENS").font(.system(size: 11, weight: .semibold)).tracking(2.1).foregroundColor(.ink)
            Spacer()
            Text(caption.uppercased()).font(.system(size: 10, weight: .medium)).tracking(1.25)
                .foregroundColor(.gold)
        }
        .padding(.horizontal, 28).padding(.top, 14).padding(.bottom, 10)
    }
}

struct SetupPortrait: View {
    var height: CGFloat = 274
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var visible = false
    private static let artwork = Bundle.main.url(forResource: "F-home", withExtension: "png")
        .flatMap { NSImage(contentsOf: $0) }

    var body: some View {
        ZStack {
            Canvas { context, size in
                for i in 0..<19 {
                    let t = CGFloat(i) / 18
                    let w = size.width, h = size.height
                    var line = Path()
                    line.move(to: CGPoint(x: 0, y: h * (0.31 + t * 0.29)))
                    line.addCurve(to: CGPoint(x: w, y: h * (0.4 + t * 0.37)),
                                  control1: CGPoint(x: w * 0.22, y: h * (1.55 - t * 0.85)),
                                  control2: CGPoint(x: w * 0.8, y: h * (t - 0.26)))
                    context.stroke(line, with: .color(.gold.opacity(0.115)), lineWidth: 0.6)
                }
            }
            if let image = Self.artwork {
                Image(nsImage: image).resizable().scaledToFit().frame(height: height * 1.18)
                    .offset(x: height * 0.038, y: height * 0.035)
                    .blendMode(.screen)
                    .mask(LinearGradient(stops: [
                        .init(color: .black, location: 0.70),
                        .init(color: .clear, location: 0.895)
                    ], startPoint: .top, endPoint: .bottom))
            } else {
                SetupMark().scaleEffect(3)
            }
        }
        .frame(height: height).clipped().accessibilityHidden(true)
        .opacity(reduceMotion || visible ? 1 : 0.45)
        .onAppear { withAnimation(reduceMotion ? nil : .easeOut(duration: 0.85)) { visible = true } }
    }
}

struct SetupTitle: View {
    let lead: String, accent: String
    var body: some View {
        (Text(lead).foregroundColor(.ink) + Text(accent).italic().foregroundColor(.gold))
            .font(.system(size: 35, weight: .regular, design: .serif)).tracking(-1.1)
            .multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
    }
}

struct SetupAction: View {
    let title: String, action: () -> Void
    @State private var hover = false
    var body: some View {
        Button(action: action) {
            HStack(spacing: 14) {
                Text(title).font(.system(size: 14, weight: .medium))
                Image(systemName: "arrow.right").font(.system(size: 13, weight: .medium))
            }
            .foregroundColor(.obsidian).frame(maxWidth: .infinity).padding(.vertical, 14)
            .background(Capsule().fill(LinearGradient(
                colors: [Color(white: 0.79), .ink, .white, .ink, Color(white: 0.81)],
                startPoint: .topLeading, endPoint: .bottomTrailing)))
            .padding(3).overlay(Capsule().stroke(Color.gold.opacity(hover ? 0.76 : 0.33)))
            .contentShape(Capsule())
        }.buttonStyle(.plain).onHover { hover = $0 }
    }
}

struct WelcomeView: View {
    @ObservedObject var m: Installer
    @State private var showVoice = false
    var body: some View {
        VStack(spacing: 0) {
            SetupPortrait()
            VStack(spacing: 15) {
                SetupTitle(lead: "A home for ", accent: "your alter ego.")
                Text("Monosapiens runs on this Mac and starts when you log in. If you need an AI account, I’ll guide you through sign-in.")
                    .font(.system(size: 14)).foregroundColor(.dim).lineSpacing(4)
                    .multilineTextAlignment(.center).frame(maxWidth: 380)
                Text("5–10 min   ·   1.5 GB download   ·   5 GB free space")
                    .font(.system(size: 12)).foregroundColor(.gold).padding(.vertical, 5)
                SetupAction(title: m.dryRun ? "Preview setup" : "Install Monosapiens") { m.start() }
                    .frame(maxWidth: 310)
                DisclosureGroup("Custom voice (optional)", isExpanded: $showVoice) {
                    VStack(spacing: 12) {
                        Field(label: "ElevenLabs API key", hint: "Paste your key for spoken replies", text: $m.elevenKey, secure: true)
                        Field(label: "ElevenLabs voice ID", hint: "From your ElevenLabs voice page", text: $m.voiceID)
                    }.padding(.top, 10)
                }
                .font(.system(size: 12)).foregroundColor(.dim).frame(maxWidth: showVoice ? 385 : 172)
            }.padding(.horizontal, 28)
        }.padding(.bottom, 24)
    }
}


struct Field: View {
    let label: String, hint: String
    @Binding var text: String
    var secure = false
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label).font(.system(size: 12, weight: .semibold)).foregroundColor(.gold)
            Group {
                if secure { SecureField(hint, text: $text) } else { TextField(hint, text: $text) }
            }
            .accessibilityLabel(Text(label))
            .textFieldStyle(.plain).font(.system(size: 13)).foregroundColor(.ink)
            .padding(.horizontal, 12).padding(.vertical, 9)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color.white.opacity(0.06)))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.gold.opacity(0.22)))
        }
    }
}

struct StageRow: View {
    let s: Stage
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            ZStack {
                switch s.state {
                case .waiting: Circle().stroke(Color.dim.opacity(0.35), lineWidth: 1.5)
                case .running: ProgressView().controlSize(.small).tint(.gold)
                case .done: Circle().fill(Color.confirmed.opacity(0.18)); Image(systemName: "checkmark").font(.system(size: 10, weight: .bold)).foregroundColor(.confirmed)
                case .failed: Circle().fill(Color.bad.opacity(0.2)); Image(systemName: "xmark").font(.system(size: 10, weight: .bold)).foregroundColor(.bad)
                }
            }.frame(width: 20, height: 20)
            VStack(alignment: .leading, spacing: 2) {
                Text(s.title).font(.system(size: 13, weight: s.state == .running ? .semibold : .regular))
                    .foregroundColor(s.state == .waiting ? .dim.opacity(0.7) : .ink)
                if !s.message.isEmpty {
                    Text(s.message).font(.system(size: 12)).foregroundColor(s.state == .failed ? .bad : .dim).textSelection(.enabled)
                }
            }
            Spacer(minLength: 0)
        }.padding(.vertical, 3)
        .accessibilityElement(children: .combine)
        .accessibilityValue(Text(String(describing: s.state)))
    }
}

struct ProgressViewScreen: View {
    @ObservedObject var m: Installer
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var details = false
    private var failed: Bool { m.phase == .failed }
    private var stage: Stage? { m.stages.first { $0.state == .running || $0.state == .failed } }
    private var completed: Int { m.stages.filter { $0.state == .done }.count }
    private var vaultConflict: Bool {
        failed && stage?.id == "vault" && stage?.message.contains("MS_MOVE_OLD_VAULT=1") == true
    }
    private var portConflict: Bool {
        failed && stage?.id == "service" && stage?.message.hasPrefix("Port 8765 is in use by:") == true
    }
    private var status: String {
        if vaultConflict {
            return "There’s already a folder where your private space goes. Move it yourself or let Setup rename it with today’s date."
        }
        if portConflict {
            return "Another app is using port 8765. Close it yourself, or review Technical details before allowing Setup to stop it."
        }
        if failed {
            guard let stage else { return "I couldn’t prepare the installation files. Check the details below, then try again." }
            return "I paused at “\(stage.title)”. Check the details below. Trying again keeps your completed steps."
        }
        switch stage?.id ?? "" {
        case "preflight", "uv", "python", "packages": return "Preparing your Mac…"
        case "hermes", "profile", "model", "gateway", "config": return "Setting up your AI…"
        case "voice", "certs", "whisper": return "Setting up voice…"
        case "vault": return "Creating your private space…"
        case "service", "verify": return "Checking your connection…"
        default: return "Preparing your Mac…"
        }
    }

    var body: some View {
        VStack(spacing: 16) {
            SetupPortrait(height: failed ? 138 : 212)
            SetupTitle(lead: failed ? "Let’s " : "Getting things ", accent: failed ? "try again." : "ready.")
            Text(status).font(.system(size: 14)).foregroundColor(failed ? .bad : .dim)
                .multilineTextAlignment(.center).lineSpacing(3).frame(maxWidth: 390)
            VStack(alignment: .leading, spacing: 12) {
                if !m.stages.isEmpty {
                    HStack {
                        Text("\(completed) of \(m.stages.count) steps complete").foregroundColor(.dim)
                        Spacer()
                        Text("\(Int((100 * m.progress).rounded()))%").foregroundColor(.gold).monospacedDigit()
                    }.font(.system(size: 13))
                    ProgressView(value: m.progress)
                        .progressViewStyle(.linear).tint(.gold)
                        .accessibilityLabel("Installation progress")
                        .animation(reduceMotion ? nil : .easeOut(duration: 0.25), value: m.progress)
                }
                if vaultConflict {
                    Toggle("Rename my existing folder on this attempt", isOn: $m.moveOldVault)
                }
                if portConflict {
                    Toggle("Stop the app on port 8765 and unload old voice services on this attempt", isOn: $m.replacePort)
                }
                if failed {
                    SetupAction(title: "Try again") { m.retry() }.frame(maxWidth: 310).frame(maxWidth: .infinity)
                }
                DisclosureGroup("Technical details", isExpanded: $details) {
                    VStack(alignment: .leading, spacing: 8) {
                        if !m.liveLine.isEmpty && (!failed || m.stages.isEmpty) {
                            Text(m.liveLine).font(.system(size: 12, design: .monospaced)).textSelection(.enabled)
                        }
                        if failed, let stage {
                            StageRow(s: stage)
                            Divider()
                        }
                        ForEach(m.stages.filter { $0.state != .failed }) { StageRow(s: $0) }
                        Button("Show install log") { m.openLog() }.buttonStyle(.link).foregroundColor(.gold)
                    }.padding(.vertical, 10)
                }
                .font(.system(size: 13)).foregroundColor(.dim)
            }.frame(maxWidth: 394)
        }
        .padding(.bottom, 30)
    }
}

/// "Typing  [ChatGPT ▾] [gpt-6.2-sol ▾]": pick a subscription, then one of its models.
struct ModelRow: View {
    let title: String, icon: String
    @Binding var pick: ModelPick
    let subs: [ModelSub], allowSame: Bool, models: (String) -> [String]
    var body: some View {
        HStack(spacing: 8) {
            Label(title, systemImage: icon).font(.system(size: 12.5, weight: .semibold)).foregroundColor(.gold).frame(width: 82, alignment: .leading)
            Picker("\(title) provider", selection: Binding(get: { pick.provider }, set: { p in
                let ms = models(p)
                pick = ModelPick(provider: p, model: Installer.recommended[p].flatMap { ms.contains($0) ? $0 : nil } ?? ms.first ?? "") })) {
                if allowSame { Text("Same as typing").tag("") }
                ForEach(subs) { Text($0.label).tag($0.provider) }
            }.labelsHidden().frame(width: 140)
            if !pick.provider.isEmpty {
                Picker("\(title) model", selection: $pick.model) {
                    ForEach(models(pick.provider), id: \.self) { mo in
                        Text(mo == Installer.recommended[pick.provider] && !allowSame ? "\(mo) (recommended)" : mo).tag(mo) }
                }.labelsHidden()
            } else { Spacer() }
        }
    }
}

struct Tag: View {
    let text: String
    var body: some View {
        Text(text).font(.system(size: 10.5, weight: .bold)).foregroundColor(.gold)
            .padding(.horizontal, 7).padding(.vertical, 2)
            .background(Capsule().fill(Color.gold.opacity(0.14)))
    }
}

struct OptionCard: View {
    let o: SignInOption, action: () -> Void
    @State private var hover = false
    var body: some View {
        Button(action: action) {
            HStack(spacing: 14) {
                Image(systemName: o.icon).font(.system(size: 17, weight: .semibold)).foregroundColor(.gold)
                    .frame(width: 38, height: 38).background(Circle().fill(Color.gold.opacity(0.12)))
                VStack(alignment: .leading, spacing: 2) {
                    Text(o.title).font(.system(size: 14, weight: .semibold)).foregroundColor(.ink)
                    Text(o.subtitle).font(.system(size: 11.5)).foregroundColor(.dim)
                }
                Spacer()
                Image(systemName: "chevron.right").font(.system(size: 12, weight: .bold)).foregroundColor(.dim.opacity(0.7))
            }
            .padding(.horizontal, 14).padding(.vertical, 11)
            .background(RoundedRectangle(cornerRadius: 14).fill(Color.surface.opacity(hover ? 1 : 0.8)))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.gold.opacity(hover ? 0.5 : 0.18)))
        }.buttonStyle(.plain).onHover { hover = $0 }
    }
}

struct SignInView: View {
    @ObservedObject var m: Installer
    @State private var showKey = false
    @State private var copied = false
    var body: some View {
        VStack(spacing: 16) {
            if m.connectedModels.isEmpty {
                SetupTitle(lead: "Choose your ", accent: "AI.")
                Text("Sign in once with an account you already use, or choose a new one.")
                    .font(.system(size: 14)).foregroundColor(.dim).multilineTextAlignment(.center).frame(maxWidth: 360)
            } else {
                SetupTitle(lead: "Your AI ", accent: "models.")
                Text("Choose a model for typing and voice. You can change these later.")
                    .font(.system(size: 14)).foregroundColor(.dim).multilineTextAlignment(.center)
            }
            if !m.signError.isEmpty {
                Text(m.signError).font(.system(size: 12)).foregroundColor(.bad).multilineTextAlignment(.center).lineLimit(3)
            }
            if m.signStatus == .choosing { chooser } else { working }
            Spacer(minLength: 0)
        }.padding(.horizontal, 34).padding(.vertical, 22)
    }

    func has(_ o: SignInOption) -> Bool { o != .apiKey && m.connectedModels.contains(m.providerID(o)) }

    var connected: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Text("Signed in:").font(.system(size: 11.5, weight: .semibold)).foregroundColor(.dim)
                ForEach(m.connectedModels, id: \.self) { id in
                    Label(Installer.modelLabel(id), systemImage: "checkmark.circle.fill").font(.system(size: 12, weight: .semibold)).foregroundColor(.confirmed)
                }
                Spacer()
            }
            Divider().overlay(Color.gold.opacity(0.15))
            if m.loadingModels && m.catalog.isEmpty {
                HStack(spacing: 8) { ProgressView().controlSize(.small).tint(.gold); Text("Getting the model lists…").foregroundColor(.dim) }.font(.system(size: 12))
            } else {
                ModelRow(title: "Typing", icon: "keyboard", pick: $m.typing, subs: m.catalog, allowSame: false, models: m.models)
                ModelRow(title: "Voice", icon: "waveform", pick: $m.voice, subs: m.catalog, allowSame: true, models: m.models)
            }
        }
        .padding(14).background(RoundedRectangle(cornerRadius: 14).fill(Color.surface.opacity(0.85)))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.confirmed.opacity(0.25)))
    }

    var chooser: some View {
        VStack(spacing: 10) {
            if !m.connectedModels.isEmpty {
                connected
                SetupAction(title: "Continue") { m.continueWithModels() }
                Text("Add another").font(.system(size: 11.5, weight: .semibold)).foregroundColor(.dim).padding(.top, 4)
            }
            if !has(.chatgpt) { OptionCard(o: .chatgpt) { m.beginSignIn(.chatgpt) } }
            if !has(.claude) { OptionCard(o: .claude) { m.beginSignIn(.claude) } }
            OptionCard(o: .apiKey) { withAnimation { showKey.toggle() } }
            if showKey {
                VStack(spacing: 10) {
                    Picker("API provider", selection: $m.apiProvider) { ForEach(apiProviders) { Text($0.name).tag($0) } }
                        .pickerStyle(.segmented).labelsHidden()
                    Field(label: "\(m.apiProvider.name) API key", hint: "Paste it here. It goes straight to Hermes.", text: $m.apiKey, secure: true)
                    SetupAction(title: "Connect") { m.beginSignIn(.apiKey) }
                }
                .padding(14).background(RoundedRectangle(cornerRadius: 14).fill(Color.black.opacity(0.18)))
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
            if !has(.nous) { OptionCard(o: .nous) { m.beginSignIn(.nous) } }
            if m.addingModelLater {
                Button(m.guided ? "Skip for now" : "Back") { m.addingModelLater = false; m.advance() }
                    .buttonStyle(.link).foregroundColor(.dim).font(.system(size: 12))
            }
        }
    }

    var working: some View {
        VStack(spacing: 14) {
            if let o = m.signOption {
                Label(o.title, systemImage: o.icon).font(.system(size: 14, weight: .semibold)).foregroundColor(.gold)
            }
            if m.signOption == .apiKey || m.signStatus == .checking {
                HStack(spacing: 10) { ProgressView().controlSize(.small).tint(.gold); Text("Checking with Hermes…").foregroundColor(.dim) }
                    .font(.system(size: 13)).padding(.top, 10)
            } else {
                VStack(spacing: 12) {
                    Text(m.signStatus == .needsPaste
                         ? "Approve in your browser. Claude then shows a code: paste it here."
                         : "Approve in your browser\(m.signCode.isEmpty ? "." : ", and enter this code if asked:")")
                        .font(.system(size: 13)).foregroundColor(.ink).multilineTextAlignment(.center)
                    if !m.signCode.isEmpty && m.signStatus != .needsPaste {
                        HStack(spacing: 12) {
                            Text(m.signCode).font(.system(size: 30, weight: .bold, design: .monospaced)).foregroundColor(.gold)
                                .textSelection(.enabled)
                            Button(copied ? "Copied" : "Copy") {
                                NSPasteboard.general.clearContents(); NSPasteboard.general.setString(m.signCode, forType: .string); copied = true
                            }.buttonStyle(.link).foregroundColor(.gold)
                        }
                    }
                    if m.signStatus == .needsPaste {
                        Field(label: "Code from Claude", hint: "Paste the code here", text: $m.pasteText)
                        SetupAction(title: "Finish sign-in") { m.dryRun ? m.dryRunPasteDone() : m.submitPaste() }
                    } else {
                        HStack(spacing: 10) { ProgressView().controlSize(.small).tint(.gold); Text("Waiting for you to approve…").foregroundColor(.dim) }
                            .font(.system(size: 12))
                    }
                    if !m.signURL.isEmpty {
                        Button("Open the sign-in page again") { m.openSignURL() }.buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12))
                    }
                }
                .padding(18).frame(maxWidth: .infinity)
                .background(RoundedRectangle(cornerRadius: 16).fill(Color.surface.opacity(0.85)))
                .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.gold.opacity(0.2)))
            }
            if m.signStatus != .checking {
                Button("Choose another way") { m.cancelSignIn() }.buttonStyle(.link).foregroundColor(.dim).font(.system(size: 12))
            }
        }
    }
}

private struct PhoneAction: View {
    @ObservedObject var m: Installer

    var body: some View {
        VStack(spacing: 6) {
            Button { m.pairPhone() } label: {
                Label("Pair a phone", systemImage: "qrcode.viewfinder")
            }
            .buttonStyle(.link).foregroundColor(.gold)
            .disabled(m.phoneBusy || m.rmBusy)
            if !m.phoneMessage.isEmpty {
                Text(m.phoneMessage).font(.system(size: 12)).foregroundColor(.dim)
                    .multilineTextAlignment(.center).frame(maxWidth: 380).fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

struct DoneView: View {
    @ObservedObject var m: Installer
    @State private var copied = false
    @State private var showCode = false
    @State private var showConnections = false

    var body: some View {
        VStack(spacing: 14) {
            SetupPortrait(height: 184)
            SetupTitle(lead: "You’re ", accent: "all set.")
            Text(m.hudCode.isEmpty
                 ? "Monosapiens runs on this Mac. You can return to Setup any time to manage your connections."
                 : "When you open Monosapiens, I’ll copy your private access code. Paste it in your browser if asked.")
                .font(.system(size: 14)).foregroundColor(.dim).lineSpacing(4)
                .multilineTextAlignment(.center).frame(maxWidth: 370)
            SetupAction(title: m.dryRun ? "Finish preview" : "Open Monosapiens") { m.openHUD() }
                .frame(maxWidth: 310)
            if !m.dryRun { PhoneAction(m: m) }
            VStack(alignment: .leading, spacing: 14) {
                if !m.hudCode.isEmpty {
                    DisclosureGroup("Private access code", isExpanded: $showCode) {
                        if showCode {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Keep this code private. Anyone with access to the dashboard and this code can sign in.")
                                    .font(.system(size: 12)).foregroundColor(.dim)
                                Text(m.hudCode).font(.system(size: 13, design: .monospaced))
                                    .foregroundColor(.ink).textSelection(.enabled)
                                Button(copied ? "Copied" : "Copy access code") {
                                    NSPasteboard.general.clearContents()
                                    copied = NSPasteboard.general.setString(m.hudCode, forType: .string)
                                }.buttonStyle(.link).foregroundColor(.gold)
                            }
                            .padding(14).background(RoundedRectangle(cornerRadius: 12).fill(Color.surface))
                        }
                    }
                    Divider()
                }
                DisclosureGroup("Connections & preferences", isExpanded: $showConnections) {
                    connections.padding(.top, 10)
                }
            }
            .font(.system(size: 13)).foregroundColor(.dim).frame(maxWidth: 398).padding(.top, 8)
        }
        .padding(.bottom, 30)
        .onAppear { m.refreshGoogleStatus(); m.refreshTelegramStatus(); m.refreshAppsStatus(); m.refreshRemoteStatus() }
    }

    private var connections: some View {
        VStack(spacing: 10) {
            Text("Choose what you need, or take a guided tour. You can skip any of the six steps.")
                .font(.system(size: 13)).foregroundColor(.dim).lineSpacing(3)
            Button("Guide me through setup") { m.startTour() }
                .buttonStyle(.link).foregroundColor(.gold).padding(.vertical, 5)
            ConnectCard(icon: "brain.head.profile", done: false, title: "AI models",
                        subtitle: "Choose models for typing and voice or add a subscription.") { m.manageModels() }
            ConnectCard(icon: "envelope.badge.fill", done: m.gConnected,
                        title: m.gConnected ? "Google connected" : "Connect Google",
                        subtitle: m.gConnected ? (m.gToday.map { "\($0) events today" } ?? "Calendar, Gmail and Drive")
                                               : "Calendar, Gmail and Drive. Allow about 10 minutes.") { m.connectGoogle() }
            ConnectCard(icon: "paperplane.fill", done: m.tgStatus == .done,
                        title: m.tgStatus == .done ? "Telegram connected" : "Connect Telegram",
                        subtitle: m.tgStatus == .done ? "Message \(m.tgBot) from your phone"
                                                     : "Talk to Monosapiens on your phone.") { m.connectTelegram() }
            ConnectCard(icon: "macwindow.on.rectangle", done: m.appsReady,
                        title: m.appsReady ? "Monosapiens can use your apps" : "Let Monosapiens use your apps",
                        subtitle: m.appsBusy ? m.appsMsg : (m.appsReady ? "Each action inside an app still asks you first."
                                  : "Review two permissions for apps like Mail, Notes and Safari.")) { m.openApps() }
            ConnectCard(icon: "globe", done: m.rmReady || m.cfReady,
                        title: m.rmReady || m.cfReady ? "Reachable from your other devices" : "Use from anywhere",
                        subtitle: m.rmReady || m.cfReady ? [m.rmURL, m.cfURL].filter { !$0.isEmpty }.joined(separator: " · ")
                            : "Connect through Tailscale or your own domain with Cloudflare.") { m.openRemote() }
            ConnectCard(icon: "slider.horizontal.3", done: false, title: "Your preferences",
                        subtitle: "Manage speech, quiet hours, daily check-ins and backups.") { m.openPrefs() }
            Button("Show install log") { m.openLog() }.buttonStyle(.link).foregroundColor(.dim)
        }
    }
}

struct GoogleStep { let text: String; let url: String }
let googleSteps = [
    GoogleStep(text: "Create a project named **Monosapiens**.", url: "https://console.cloud.google.com/projectcreate"),
    GoogleStep(text: "Switch on Gmail, Calendar, Drive, Docs, Sheets and Contacts.",
               url: "https://console.cloud.google.com/flows/enableapi?apiid=gmail.googleapis.com,calendar-json.googleapis.com,drive.googleapis.com,docs.googleapis.com,sheets.googleapis.com,people.googleapis.com"),
    GoogleStep(text: "Set up the sign-in screen: app name **Monosapiens**, your email, audience **External**.",
               url: "https://console.cloud.google.com/auth/branding"),
    GoogleStep(text: "**Publish** it, so you aren't logged out every week.", url: "https://console.cloud.google.com/auth/audience"),
    GoogleStep(text: "Create a client: type **Desktop app**. Download its file.", url: "https://console.cloud.google.com/auth/clients/create"),
]

// MARK: Google picture guide
// Drawings of Google Cloud's pages (not screenshots, so no one's account is shown), each with the
// thing to press ringed in gold. Google sometimes moves buttons; the words stay the same.
enum MockItem {
    case title(String), text(String), field(String, String), dropdown(String, String)
    case radio(String, Bool), check(String), button(String, Bool)
}
struct GuideShot { let url: String; let items: [MockItem]; let focus: Int; let caption: String }

let googleShots: [[GuideShot]] = [
    [GuideShot(url: "console.cloud.google.com/projectcreate",
               items: [.title("New Project"), .field("Project name *", "Monosapiens"), .field("Location *", "No organization"), .button("Create", true)],
               focus: 1, caption: "Type **Monosapiens** as the project name."),
     GuideShot(url: "console.cloud.google.com/projectcreate",
               items: [.title("New Project"), .field("Project name *", "Monosapiens"), .field("Location *", "No organization"), .button("Create", true)],
               focus: 3, caption: "Press **Create**. Wait a few seconds until it's made.")],
    [GuideShot(url: "console.cloud.google.com/flows/enableapi",
               items: [.title("Confirm project"), .dropdown("Project", "Monosapiens"), .button("Next", true)],
               focus: 1, caption: "Check the project says **Monosapiens**, then press **Next**."),
     GuideShot(url: "console.cloud.google.com/flows/enableapi",
               items: [.title("Enable access to API"), .text("Gmail API · Google Calendar API · Google Drive API · Google Docs API · Google Sheets API · People API"), .button("Enable", true)],
               focus: 2, caption: "Press **Enable**. All six switch on at once.")],
    [GuideShot(url: "console.cloud.google.com/auth/overview",
               items: [.title("Google Auth Platform not configured yet"), .button("Get started", true)],
               focus: 1, caption: "Press **Get started**."),
     GuideShot(url: "console.cloud.google.com/auth/overview/create",
               items: [.title("1  App information"), .field("App name *", "Monosapiens"), .dropdown("User support email *", "you@gmail.com"), .button("Next", true)],
               focus: 1, caption: "App name **Monosapiens**, pick your email, press **Next**."),
     GuideShot(url: "console.cloud.google.com/auth/overview/create",
               items: [.title("2  Audience"), .radio("Internal", false), .radio("External", true), .button("Next", true)],
               focus: 2, caption: "Choose **External**, press **Next**."),
     GuideShot(url: "console.cloud.google.com/auth/overview/create",
               items: [.title("3  Contact information"), .field("Email addresses *", "you@gmail.com"), .button("Next", true)],
               focus: 1, caption: "Type your email again, press **Next**."),
     GuideShot(url: "console.cloud.google.com/auth/overview/create",
               items: [.title("4  Finish"), .check("I agree to the Google API Services: User Data Policy."), .button("Continue", false), .button("Create", true)],
               focus: 3, caption: "Tick the box, press **Continue**, then **Create**.")],
    [GuideShot(url: "console.cloud.google.com/auth/audience",
               items: [.title("Audience"), .text("Publishing status:  Testing"), .button("Publish app", false)],
               focus: 2, caption: "Under Publishing status, press **Publish app**."),
     GuideShot(url: "console.cloud.google.com/auth/audience",
               items: [.title("Push to production?"), .text("Your app will be available to any user with a Google Account."), .button("Cancel", false), .button("Confirm", true)],
               focus: 3, caption: "Press **Confirm**. You don't need Google's review: it's just for you.")],
    [GuideShot(url: "console.cloud.google.com/auth/clients/create",
               items: [.title("Create OAuth client ID"), .dropdown("Application type *", "Desktop app"), .field("Name *", "Monosapiens"), .button("Create", true)],
               focus: 1, caption: "Application type: choose **Desktop app**. Not Web application."),
     GuideShot(url: "console.cloud.google.com/auth/clients/create",
               items: [.title("Create OAuth client ID"), .dropdown("Application type *", "Desktop app"), .field("Name *", "Monosapiens"), .button("Create", true)],
               focus: 3, caption: "Press **Create**."),
     GuideShot(url: "console.cloud.google.com/auth/clients",
               items: [.title("OAuth client created"), .text("Client ID  ·  Client secret"), .button("Download JSON", false), .button("OK", true)],
               focus: 2, caption: "Press **Download JSON**. That's the file Monosapiens needs.")],
]

struct MockPage: View {
    let shot: GuideShot
    let blue = Color(red: 0.10, green: 0.45, blue: 0.91), grey = Color(white: 0.42), line = Color(white: 0.80)
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 6) {
                ForEach([Color.red, .yellow, .green], id: \.self) { Circle().fill($0.opacity(0.7)).frame(width: 7, height: 7) }
                Text(shot.url).font(.system(size: 9.5)).foregroundColor(grey).lineLimit(1)
                    .padding(.horizontal, 8).padding(.vertical, 3).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Capsule().fill(Color.white))
            }.padding(.horizontal, 10).padding(.vertical, 7).background(Color(white: 0.91))
            VStack(alignment: .leading, spacing: 9) {
                ForEach(Array(shot.items.enumerated()), id: \.offset) { i, item in
                    row(item).overlay(alignment: .bottomTrailing) {
                        if i == shot.focus {
                            Image(systemName: "hand.point.up.left.fill").font(.system(size: 18)).foregroundColor(.gold)
                                .shadow(color: .black.opacity(0.35), radius: 2).offset(x: 14, y: 14)
                        }
                    }
                    .padding(3)
                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color.gold, lineWidth: i == shot.focus ? 2.5 : 0))
                }
            }.padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Color.white)
        }
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.black.opacity(0.25)))
    }

    @ViewBuilder func row(_ item: MockItem) -> some View {
        switch item {
        case .title(let t): Text(t).font(.system(size: 14, weight: .semibold)).foregroundColor(Color(white: 0.13))
        case .text(let t): Text(t).font(.system(size: 11)).foregroundColor(grey).fixedSize(horizontal: false, vertical: true)
        case .field(let l, let v), .dropdown(let l, let v):
            VStack(alignment: .leading, spacing: 1) {
                Text(l).font(.system(size: 8.5)).foregroundColor(grey)
                HStack {
                    Text(v).font(.system(size: 12)).foregroundColor(Color(white: 0.13)); Spacer()
                    if case .dropdown = item { Image(systemName: "arrowtriangle.down.fill").font(.system(size: 7)).foregroundColor(grey) }
                }
            }.padding(.horizontal, 9).padding(.vertical, 5).frame(width: 250, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 4).stroke(line))
        case .radio(let l, let on):
            HStack(spacing: 7) {
                ZStack { Circle().stroke(on ? blue : grey, lineWidth: 1.5); if on { Circle().fill(blue).padding(3) } }.frame(width: 13, height: 13)
                Text(l).font(.system(size: 12)).foregroundColor(Color(white: 0.13))
            }
        case .check(let l):
            HStack(alignment: .top, spacing: 7) {
                Image(systemName: "checkmark.square.fill").font(.system(size: 13)).foregroundColor(blue)
                Text(l).font(.system(size: 11)).foregroundColor(Color(white: 0.13)).fixedSize(horizontal: false, vertical: true)
            }
        case .button(let l, let primary):
            Text(l).font(.system(size: 11.5, weight: .semibold)).foregroundColor(primary ? .white : blue)
                .padding(.horizontal, 14).padding(.vertical, 6)
                .background(RoundedRectangle(cornerRadius: 16).fill(primary ? blue : Color.clear))
                .overlay(RoundedRectangle(cornerRadius: 16).stroke(primary ? Color.clear : line))
        }
    }
}

/// One step's pictures, with arrows, the caption, and the step's Open button.
struct PictureGuide: View {
    let step: Int, open: () -> Void, close: () -> Void
    @State private var i = 0
    var shots: [GuideShot] { googleShots[step - 1] }
    var body: some View {
        VStack(spacing: 11) {
            HStack {
                Text("Step \(step) · picture \(i + 1) of \(shots.count)").font(.system(size: 11.5, weight: .semibold)).foregroundColor(.gold)
                Spacer()
                Button("All steps") { close() }.buttonStyle(.link).foregroundColor(.dim).font(.system(size: 11.5))
            }
            MockPage(shot: shots[i]).id("\(step)-\(i)").transition(.opacity)
            Text(.init(shots[i].caption)).font(.system(size: 13)).foregroundColor(.ink)
                .multilineTextAlignment(.center).frame(minHeight: 34)
            HStack(spacing: 14) {
                Button { withAnimation { i -= 1 } } label: { Image(systemName: "chevron.left.circle.fill").font(.system(size: 22)) }.accessibilityLabel("Previous illustration")
                    .buttonStyle(.plain).foregroundColor(i > 0 ? .gold : .dim.opacity(0.3)).disabled(i == 0)
                Button("Open this page in Google") { open() }.buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12.5, weight: .semibold))
                Button { withAnimation { i += 1 } } label: { Image(systemName: "chevron.right.circle.fill").font(.system(size: 22)) }.accessibilityLabel("Next illustration")
                    .buttonStyle(.plain).foregroundColor(i < shots.count - 1 ? .gold : .dim.opacity(0.3)).disabled(i == shots.count - 1)
            }
            Text("Drawings of Google's pages. If a button moved, look for the same words.")
                .font(.system(size: 10)).foregroundColor(.dim.opacity(0.8))
        }
    }
}

struct AppsView: View {
    @ObservedObject var m: Installer
    private func step(_ n: Int, _ title: String, _ sub: String, on: Bool, enabled: Bool, button: String, _ which: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: on ? "checkmark.circle.fill" : "\(n).circle")
                .font(.system(size: 22, weight: .semibold)).foregroundColor(on ? .confirmed : (enabled ? .gold : .dim))
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.system(size: 14, weight: .semibold)).foregroundColor(.ink)
                Text(on ? "On." : sub).font(.system(size: 11.5)).foregroundColor(.dim).fixedSize(horizontal: false, vertical: true)
            }
            Spacer()
            if !on {
                Button(button) { m.openPermission(which) }.buttonStyle(.borderedProminent).tint(.gold)
                    .disabled(!enabled || m.appsBusy)
            }
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 14).fill(Color.surface.opacity(0.8)))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke((on ? Color.confirmed : Color.gold).opacity(0.25)))
        .opacity(enabled || on ? 1 : 0.55)
    }
    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "macwindow.on.rectangle").font(.system(size: 34)).foregroundColor(.gold).padding(.top, 22)
            Text("Let Monosapiens use your apps").font(.system(size: 24, weight: .regular, design: .serif)).foregroundColor(.ink)
            Text("Monosapiens can already open apps and websites for you. To act inside them (Mail, Notes, Safari…) macOS needs two switches for its helper, CuaDriver. Every action still asks you first, and it never types passwords or pays.")
                .font(.system(size: 12.5)).foregroundColor(.dim).multilineTextAlignment(.center)
            step(1, "Accessibility", "Lets CuaDriver click and type for you.", on: m.axOn, enabled: true,
                 button: "Open Accessibility", "accessibility")
            step(2, "Screen Recording", "Lets CuaDriver see the app it's working in.", on: m.srOn, enabled: m.axOn,
                 button: "Open Screen Recording", "screen-recording")
            Text(m.appsReady ? "All set." : "In System Settings, switch on CuaDriver. Not in the list? Click +, then choose Applications → CuaDriver. This page notices by itself.")
                .font(.system(size: 11.5)).foregroundColor(m.appsReady ? .confirmed : .dim).multilineTextAlignment(.center)
            SetupAction(title: m.guided ? (m.appsReady ? "Continue" : "Skip for now") : "Back") { m.advance() }
            Spacer()
        }.padding(.horizontal, 40)
    }
}

struct RemoteView: View {
    @ObservedObject var m: Installer
    private var cf: Bool { m.rmMode == "cloudflare" }
    private func step<Extra: View>(_ n: Int, _ title: String, _ sub: String, on: Bool, enabled: Bool, button: String, _ which: String,
                                   @ViewBuilder extra: () -> Extra = { EmptyView() }) -> some View {
        HStack(spacing: 12) {
            Image(systemName: on ? "checkmark.circle.fill" : "\(n).circle")
                .font(.system(size: 22, weight: .semibold)).foregroundColor(on ? .confirmed : (enabled ? .gold : .dim))
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(.system(size: 14, weight: .semibold)).foregroundColor(.ink)
                Text(on ? "Done." : sub).font(.system(size: 11.5)).foregroundColor(.dim).fixedSize(horizontal: false, vertical: true)
                if !on { extra() }
            }
            Spacer()
            if !on {
                Button(button) { cf ? m.cloudflareAction(which) : m.remoteAction(which) }.buttonStyle(.borderedProminent).tint(.gold)
                    .disabled(!enabled || m.rmBusy)
            }
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 14).fill(Color.surface.opacity(0.8)))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke((on ? Color.confirmed : Color.gold).opacity(0.25)))
        .opacity(enabled || on ? 1 : 0.55)
    }
    private var ready: Bool { cf ? m.cfReady : m.rmReady }
    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "globe").font(.system(size: 30)).foregroundColor(.gold).padding(.top, 16)
            Text("Use Monosapiens from anywhere").font(.system(size: 24, weight: .regular, design: .serif)).foregroundColor(.ink)
            Picker("Remote connection", selection: $m.rmMode) {
                Text("Tailscale · private").tag("tailscale")
                Text("Your own domain · Cloudflare").tag("cloudflare")
            }.pickerStyle(.segmented).labelsHidden().frame(maxWidth: 420)
                .onChange(of: m.rmMode) { _, _ in m.refreshRemoteStatus() }
            if cf {
                Text("Open your HUD at an address like hud.yourdomain.com from any computer, with nothing to install there. Uses your own Cloudflare account and a domain in it. It is on the public internet: your HUD access code is the lock, so also add Cloudflare Access (an email login) in your Cloudflare dashboard.")
                    .font(.system(size: 12.5)).foregroundColor(.dim).multilineTextAlignment(.center)
                step(1, "Get Cloudflare's tunnel app", "One download, signed by Cloudflare.", on: m.cfInstalled, enabled: true,
                     button: "Get it", "get")
                step(2, "Sign in to Cloudflare", "Your browser opens Cloudflare: pick your domain, then press Authorize.", on: m.cfSignedIn,
                     enabled: m.cfInstalled, button: "Sign in", "signin")
                step(3, "Choose the address and turn on", "A name under your domain. This Mac's HUD answers there.", on: m.cfReady,
                     enabled: m.cfSignedIn, button: "Turn on", "enable") {
                    TextField("hud.yourdomain.com", text: $m.cfHost).textFieldStyle(.plain)
                        .font(.system(size: 13, design: .monospaced)).foregroundColor(.ink)
                        .padding(.horizontal, 8).padding(.vertical, 5).frame(maxWidth: 260)
                        .background(RoundedRectangle(cornerRadius: 8).fill(Color.white.opacity(0.06)))
                        .disabled(!m.cfSignedIn)
                }
            } else {
                Text("Sign in to Tailscale on this Mac and your phone with the same account. Turn on private access here, then choose Pair a phone to scan a QR code. Keep this Mac awake while you use your phone.")
                    .font(.system(size: 12.5)).foregroundColor(.dim).multilineTextAlignment(.center)
                step(1, "Install Tailscale", "Free for personal use, from the App Store.", on: m.rmInstalled, enabled: true,
                     button: "Get Tailscale", "get")
                step(2, "Log in", "Open Tailscale and log in from its icon in the menu bar.", on: m.rmSignedIn, enabled: m.rmInstalled,
                     button: "Open Tailscale", "signin")
                step(3, "Turn on", "Gives this Mac a private https address for the HUD.", on: m.rmReady, enabled: m.rmSignedIn,
                     button: "Turn on", "enable")
            }
            if ready {
                HStack(spacing: 8) {
                    Text(cf ? m.cfURL : m.rmURL).font(.system(size: 13, weight: .semibold, design: .monospaced)).foregroundColor(.ink).textSelection(.enabled)
                    Button("Copy") { cf ? m.copyCloudflareURL() : m.copyRemoteURL() }.buttonStyle(.bordered)
                }
            }
            Text((cf ? m.cfMsg : m.rmMsg) + (ready ? " Keep this Mac awake (plugged in) so it can answer." : ""))
                .font(.system(size: 11.5)).foregroundColor(ready ? .confirmed : .dim).multilineTextAlignment(.center)
            SetupAction(title: m.guided ? (m.rmReady || m.cfReady ? "Continue" : "Skip for now") : "Back") { m.advance() }
            if ready && !m.guided && !m.dryRun { PhoneAction(m: m) }
            if ready { Button("Turn off") { cf ? m.cloudflareAction("disable") : m.remoteAction("disable") }.buttonStyle(.link).foregroundColor(.dim) }
            Spacer()
        }.padding(.horizontal, 40)
    }
}

struct PrefsView: View {
    @ObservedObject var m: Installer
    private func row<C: View>(_ title: String, _ sub: String, @ViewBuilder _ control: () -> C) -> some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.system(size: 13.5, weight: .semibold)).foregroundColor(.ink)
                Text(sub).font(.system(size: 11.5)).foregroundColor(.dim).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(); control()
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .background(RoundedRectangle(cornerRadius: 14).fill(Color.surface.opacity(0.8)))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.gold.opacity(0.18)))
    }
    private func time(_ t: Binding<String>, _ label: String) -> some View {
        TextField("HH:MM", text: t).accessibilityLabel(Text(label)).textFieldStyle(.plain).font(.system(size: 13, design: .monospaced)).foregroundColor(.ink)
            .frame(width: 56).padding(.horizontal, 8).padding(.vertical, 6)
            .background(RoundedRectangle(cornerRadius: 8).fill(Color.white.opacity(0.06)))
    }
    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                Text("Your preferences").font(.system(size: 24, weight: .regular, design: .serif)).foregroundColor(.ink).padding(.top, 18)
                Text("Everything here can be changed later in Settings → Monosapiens.").font(.system(size: 12.5)).foregroundColor(.dim)
                row("Speech recognition", m.prefStt == "soniox" ? "Soniox: most accurate, streamed while you speak. Your audio goes to Soniox." : "Whisper on this Mac: private, a little slower.") {
                    Picker("Speech recognition", selection: $m.prefStt) { Text("This Mac").tag("local"); Text("Soniox").tag("soniox") }.pickerStyle(.segmented).labelsHidden().frame(width: 170)
                }
                if m.prefStt == "soniox" { Field(label: "Soniox API key", hint: "From soniox.com → API keys", text: $m.sonioxKey, secure: true) }
                row("Quiet hours", "No messages to your phone and no alerts; anything non-urgent waits until morning.") {
                    HStack(spacing: 6) { Toggle("Quiet hours", isOn: $m.quietOn).toggleStyle(.switch).labelsHidden()
                        if m.quietOn { time($m.quietFrom, "Start quiet hours"); Text("to").foregroundColor(.dim); time($m.quietTo, "End quiet hours") } }
                }
                row("Morning brief", "Your day ahead" + (m.tgStatus == .done ? ", sent to Telegram." : ", on the HUD (connect Telegram to get it on your phone).")) {
                    HStack(spacing: 6) { Toggle("Morning brief", isOn: $m.briefOn).toggleStyle(.switch).labelsHidden(); if m.briefOn { time($m.briefTime, "Morning brief time") } }
                }
                row("Evening check-in", "A short look back at the day, filed into your pillars.") {
                    HStack(spacing: 6) { Toggle("Evening check-in", isOn: $m.checkinOn).toggleStyle(.switch).labelsHidden(); if m.checkinOn { time($m.checkinTime, "Evening check-in time") } }
                }
                row("Desktop alerts", "A Mac notification when Monosapiens notices something or needs your OK.") {
                    Toggle("Desktop alerts", isOn: $m.alertsOn).toggleStyle(.switch).labelsHidden()
                }
                row("Nightly backup", "At 23:55 your vault's changes are saved to its history, so any day can be brought back.") {
                    Toggle("Nightly backup", isOn: $m.backupOn).toggleStyle(.switch).labelsHidden()
                }
                if !m.prefsMsg.isEmpty { Text(m.prefsMsg).font(.system(size: 12)).foregroundColor(.orange).multilineTextAlignment(.center) }
                SetupAction(title: m.prefsBusy ? "Saving…" : "Save") { m.savePrefs() }.disabled(m.prefsBusy)
                Button(m.guided ? "Skip for now" : "Back") { m.advance() }.buttonStyle(.link).foregroundColor(.dim).disabled(m.prefsBusy)
            }.padding(.horizontal, 40).padding(.bottom, 20)
        }
    }
}

struct ConnectCard: View {
    let icon: String, done: Bool, title: String, subtitle: String, action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: done ? "checkmark.circle.fill" : icon)
                    .font(.system(size: 16, weight: .semibold)).foregroundColor(done ? .confirmed : .gold)
                    .frame(width: 34, height: 34).background(Circle().fill(Color.gold.opacity(0.12)))
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.system(size: 13.5, weight: .semibold)).foregroundColor(.ink)
                    Text(subtitle).font(.system(size: 11.5)).foregroundColor(.dim)
                }
                Spacer()
                if !done { Image(systemName: "chevron.right").font(.system(size: 12, weight: .bold)).foregroundColor(.dim.opacity(0.7)) }
            }
            .padding(.horizontal, 14).padding(.vertical, 10)
            .background(RoundedRectangle(cornerRadius: 14).fill(Color.surface.opacity(0.8)))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.gold.opacity(0.18)))
        }.buttonStyle(.plain).disabled(done)
    }
}

struct GoogleView: View {
    @ObservedObject var m: Installer
    @State private var ticked = Set<Int>()
    @State private var pictures: Int? = Int(ProcessInfo.processInfo.environment["MS_GOOGLE_PICTURES"] ?? "")
    @State private var dropHover = false
    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "envelope.badge.fill").font(.system(size: 30))
                .foregroundStyle(LinearGradient(colors: [.white, .gold], startPoint: .top, endPoint: .bottom))
                .padding(.top, 6)
            VStack(spacing: 5) {
                Text("Connect Google").font(.system(size: 24, weight: .regular, design: .serif)).foregroundColor(.ink)
                Text(subtitle).font(.system(size: 12.5)).foregroundColor(.dim).multilineTextAlignment(.center)
            }
            content
            Button(m.guided ? (m.gStatus == .done ? "Continue" : "Skip for now") : "Back") { m.leaveGoogle() }
                .buttonStyle(.link).foregroundColor(.dim).font(.system(size: 12))
            Spacer(minLength: 0)
        }.padding(.horizontal, 30).padding(.vertical, 18)
    }

    var subtitle: String {
        switch m.gStatus {
        case .guide: return "You make your own private Google sign-in for Monosapiens.\nGoogle asks for this once. About 10 minutes."
        case .file: return "Add the file you downloaded in step 5."
        default: return "Monosapiens reads your calendar and mail through Hermes."
        }
    }

    @ViewBuilder var content: some View {
        switch m.gStatus {
        case .checking:
            panel { HStack(spacing: 10) { ProgressView().controlSize(.small).tint(.gold); Text("Checking…").foregroundColor(.dim) }.font(.system(size: 13)).padding(20) }
        case .guide where pictures != nil:
            panel { PictureGuide(step: pictures!, open: { m.openGoogleStep(pictures!); ticked.insert(pictures!) },
                                 close: { withAnimation { pictures = nil } }).id(pictures!) }
        case .guide:
            panel {
                VStack(alignment: .leading, spacing: 9) {
                    ForEach(1...googleSteps.count, id: \.self) { n in
                        HStack(alignment: .top, spacing: 10) {
                            Button { if ticked.contains(n) { ticked.remove(n) } else { ticked.insert(n) } } label: {
                                ZStack {
                                    Circle().fill(ticked.contains(n) ? Color.confirmed.opacity(0.22) : Color.gold.opacity(0.14))
                                    if ticked.contains(n) { Image(systemName: "checkmark").font(.system(size: 10, weight: .bold)).foregroundColor(.confirmed) }
                                    else { Text("\(n)").font(.system(size: 11, weight: .bold)).foregroundColor(.gold) }
                                }.frame(width: 22, height: 22)
                            }.buttonStyle(.plain)
                            Text(.init(googleSteps[n - 1].text)).font(.system(size: 12.5)).foregroundColor(.ink)
                                .fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 6)
                            Button("Show me") { withAnimation { pictures = n } }.buttonStyle(.link).foregroundColor(.dim).font(.system(size: 12))
                            Button("Open") { m.openGoogleStep(n); ticked.insert(n) }.buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12, weight: .semibold))
                        }
                    }
                }
            }
            SetupAction(title: "I have the file") { m.showGoogleFile() }
        case .file:
            panel {
                VStack(spacing: 12) {
                    VStack(spacing: 6) {
                        Image(systemName: "doc.badge.arrow.up").font(.system(size: 24)).foregroundColor(.gold)
                        Text("Drop the client_secret….json file here").font(.system(size: 12.5)).foregroundColor(.ink)
                        Button("Choose file…") { chooseFile() }.buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12))
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 18)
                    .background(RoundedRectangle(cornerRadius: 12).strokeBorder(Color.gold.opacity(dropHover ? 0.8 : 0.3), style: StrokeStyle(lineWidth: 1.5, dash: [6, 5])))
                    .dropDestination(for: URL.self) { urls, _ in
                        guard let u = urls.first else { return false }; m.storeGoogleFile(u.path); return true
                    } isTargeted: { dropHover = $0 }
                    if !m.gFoundFile.isEmpty {
                        HStack(spacing: 8) {
                            Text("Found **\((m.gFoundFile as NSString).lastPathComponent)** in Downloads.")
                                .font(.system(size: 11.5)).foregroundColor(.dim).lineLimit(2).truncationMode(.middle)
                            Spacer()
                            Button("Use it") { m.storeGoogleFile(m.gFoundFile) }.buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12, weight: .semibold))
                        }
                    }
                    errorLine
                }
            }
            Button("Back to the steps") { m.gStatus = .guide }.buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12))
        case .signingIn, .paste:
            panel {
                VStack(spacing: 12) {
                    Text("Google will say it **hasn't verified this app**. That's your own app: click **Advanced**, then **Go to Monosapiens**, and allow access.")
                        .font(.system(size: 12.5)).foregroundColor(.ink).multilineTextAlignment(.center)
                    if m.gStatus == .paste {
                        Field(label: "Address from your browser", hint: "Copy it from the address bar after you allow access", text: $m.gPaste)
                        SetupAction(title: "Finish") { m.submitGooglePaste() }
                    } else {
                        HStack(spacing: 10) { ProgressView().controlSize(.small).tint(.gold); Text("Waiting for Google…").foregroundColor(.dim) }.font(.system(size: 12))
                    }
                    if !m.gURL.isEmpty {
                        Button("Open the sign-in page again") { if let u = URL(string: m.gURL) { NSWorkspace.shared.open(u) } }
                            .buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12))
                    }
                    HStack(spacing: 4) {
                        Text("Google says Access blocked?").foregroundColor(.dim)
                        Button("Open step 4") { m.openGoogleStep(4) }.buttonStyle(.link).foregroundColor(.gold)
                    }.font(.system(size: 11.5))
                }
            }
            differentFile
        case .done:
            panel {
                VStack(spacing: 10) {
                    Image(systemName: "checkmark.circle.fill").font(.system(size: 40)).foregroundColor(.confirmed)
                    Text(m.gToday.map { "Connected. \($0) event\($0 == 1 ? "" : "s") on your calendar today." } ?? "Google is connected.")
                        .font(.system(size: 13.5, weight: .semibold)).foregroundColor(.ink).multilineTextAlignment(.center)
                    Text("Ask Monosapiens about your day, your mail or a file.").font(.system(size: 12)).foregroundColor(.dim)
                }
            }
        case .failed:
            panel { VStack(spacing: 12) { errorLine; SetupAction(title: "Try again") { m.connectGoogle() } } }
            differentFile
        }
    }

    var differentFile: some View {
        Button("Use a different client file") { m.showGoogleFile() }.buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12))
    }

    @ViewBuilder var errorLine: some View {
        if !m.gMessage.isEmpty {
            VStack(spacing: 6) {
                Text(m.gMessage).font(.system(size: 12)).foregroundColor(.bad).multilineTextAlignment(.center).lineLimit(4)
                if let n = m.gStep, (1...googleSteps.count).contains(n) {
                    Button("Open step \(n) to fix it") { m.openGoogleStep(n) }.buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12))
                }
            }
        }
    }

    func panel<C: View>(@ViewBuilder _ c: () -> C) -> some View {
        c().padding(16).frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: 16).fill(Color.surface.opacity(0.85)))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.gold.opacity(0.2)))
    }

    func chooseFile() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]; panel.allowsMultipleSelection = false
        panel.directoryURL = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Downloads")
        if panel.runModal() == .OK, let u = panel.url { m.storeGoogleFile(u.path) }
    }
}

/// A crisp QR code for a link, drawn by Core Image (no download, no library).
func qrImage(_ text: String, size: CGFloat) -> NSImage? {
    let f = CIFilter.qrCodeGenerator()
    f.message = Data(text.utf8); f.correctionLevel = "M"
    guard let ci = f.outputImage else { return nil }
    let scaled = ci.transformed(by: CGAffineTransform(scaleX: size / ci.extent.width, y: size / ci.extent.height))
    let rep = NSCIImageRep(ciImage: scaled)
    let img = NSImage(size: rep.size); img.addRepresentation(rep)
    return img
}

struct TelegramView: View {
    @ObservedObject var m: Installer
    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "paperplane.fill").font(.system(size: 32))
                .foregroundStyle(LinearGradient(colors: [.white, .gold], startPoint: .top, endPoint: .bottom))
                .padding(.top, 8)
            VStack(spacing: 5) {
                Text("Connect Telegram").font(.system(size: 24, weight: .regular, design: .serif)).foregroundColor(.ink)
                Text("Monosapiens gets its own Telegram bot that only answers you.")
                    .font(.system(size: 12.5)).foregroundColor(.dim).multilineTextAlignment(.center)
            }
            VStack(spacing: 14) {
                switch m.tgStatus {
                case .starting:
                    HStack(spacing: 10) { ProgressView().controlSize(.small).tint(.gold); Text("Getting your code…").foregroundColor(.dim) }
                        .font(.system(size: 13)).padding(30)
                case .scan:
                    if let img = qrImage(m.tgLink, size: 200) {
                        Image(nsImage: img).interpolation(.none).resizable().frame(width: 200, height: 200)
                            .padding(12).background(RoundedRectangle(cornerRadius: 14).fill(Color.white))
                    }
                    Text("Scan with your phone's camera, then tap **Create Bot** in Telegram.")
                        .font(.system(size: 13)).foregroundColor(.ink).multilineTextAlignment(.center)
                    HStack(spacing: 10) { ProgressView().controlSize(.small).tint(.gold); Text("Waiting for Telegram…").foregroundColor(.dim) }
                        .font(.system(size: 12))
                    Button("Telegram is on this Mac? Open it here") { if let u = URL(string: m.tgDeepLink) { NSWorkspace.shared.open(u) } }
                        .buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12))
                    Divider().overlay(Color.gold.opacity(0.15))
                    Button("I already have a bot") { m.showTelegramToken() }
                        .buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12.5, weight: .semibold))
                case .token:
                    Text("Use a bot you made in **@BotFather**.").font(.system(size: 13)).foregroundColor(.ink)
                    Field(label: "Bot key", hint: "Looks like 123456789:ABC… (from @BotFather)", text: $m.tgToken, secure: true)
                    if !m.tgMessage.isEmpty {
                        Text(m.tgMessage).font(.system(size: 12)).foregroundColor(.bad).multilineTextAlignment(.center)
                    }
                    SetupAction(title: "Connect") { m.connectTelegramToken() }
                    Text("The bot must not be running anywhere else: Telegram lets only one program run a bot.")
                        .font(.system(size: 11)).foregroundColor(.dim).multilineTextAlignment(.center)
                    Button("Make a new bot with a QR code instead") { m.connectTelegram() }
                        .buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12))
                case .waitStart:
                    Image(systemName: "hand.tap.fill").font(.system(size: 30)).foregroundColor(.gold)
                    Text("Open **\(m.tgBot)** in Telegram and send **/start**.")
                        .font(.system(size: 13.5)).foregroundColor(.ink).multilineTextAlignment(.center)
                    Text("That tells Monosapiens it's you, so the bot answers only you.")
                        .font(.system(size: 12)).foregroundColor(.dim).multilineTextAlignment(.center)
                    if let img = qrImage(m.tgBotLink, size: 130) {
                        Image(nsImage: img).interpolation(.none).resizable().frame(width: 130, height: 130)
                            .padding(8).background(RoundedRectangle(cornerRadius: 12).fill(Color.white))
                    }
                    SetupAction(title: "Open \(m.tgBot)") { if let u = URL(string: m.tgBotLink) { NSWorkspace.shared.open(u) } }
                    HStack(spacing: 10) { ProgressView().controlSize(.small).tint(.gold); Text("Waiting for /start…").foregroundColor(.dim) }
                        .font(.system(size: 12))
                case .done:
                    Image(systemName: "checkmark.circle.fill").font(.system(size: 40)).foregroundColor(.confirmed)
                    Text("Connected. Message \(m.tgBot) on Telegram to talk to Monosapiens.")
                        .font(.system(size: 13.5, weight: .semibold)).foregroundColor(.ink).multilineTextAlignment(.center)
                    if !m.tgWarning.isEmpty {
                        Text(m.tgWarning).font(.system(size: 12)).foregroundColor(.gold).multilineTextAlignment(.center)
                    }
                case .failed:
                    Text(m.tgMessage).font(.system(size: 12.5)).foregroundColor(.bad).multilineTextAlignment(.center)
                    SetupAction(title: "Try again") { m.connectTelegram() }
                    Button("I already have a bot") { m.showTelegramToken() }
                        .buttonStyle(.link).foregroundColor(.gold).font(.system(size: 12))
                }
            }
            .padding(18).frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: 16).fill(Color.surface.opacity(0.85)))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.gold.opacity(0.2)))
            Text(m.tgStatus == .token || m.tgStatus == .waitStart
                 ? "Your bot's key is saved only on this Mac, in the Monosapiens profile."
                 : "The pairing goes through Hermes's setup service, which hands the new bot's key to this Mac once. Your messages don't pass through it.")
                .font(.system(size: 10.5)).foregroundColor(.dim.opacity(0.8)).multilineTextAlignment(.center)
            Button(m.guided ? (m.tgStatus == .done ? "Continue" : "Skip for now") : "Back") { m.leaveTelegram() }
                .buttonStyle(.link).foregroundColor(.dim).font(.system(size: 12))
            Spacer(minLength: 0)
        }.padding(.horizontal, 34).padding(.vertical, 20)
    }
}

struct RootView: View {
    @StateObject var m = Installer()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Backdrop()
            VStack(spacing: 0) {
                SetupHeader(m: m)
                if m.phase == .prefs {
                    PrefsView(m: m)
                } else {
                    ScrollView {
                        page.frame(maxWidth: .infinity)
                    }
                    .id(m.phase)
                }
            }
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.24), value: m.phase)
            .transaction { if reduceMotion { $0.disablesAnimations = true; $0.animation = nil } }
        }
        .disabled(m.phoneBusy)
        .alert("Add phone pairing to this Mac?", isPresented: $m.confirmPhoneUpdate) {
            Button("Update and continue") { m.pairPhone(install: true) }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Finish any conversation first. Setup will update the dashboard, install the QR package and briefly restart Monosapiens. Your vault and sign-ins stay in place.")
        }
        .frame(width: 540, height: 640)
        .preferredColorScheme(.dark)
        .tint(.gold)
    }

    @ViewBuilder private var page: some View {
        switch m.phase {
        case .welcome: WelcomeView(m: m)
            .onAppear { if ProcessInfo.processInfo.environment["MS_AUTOSTART"] == "1" { DispatchQueue.main.asyncAfter(deadline: .now() + 1) { m.start() } } }
        case .installing, .failed: ProgressViewScreen(m: m)
        case .signin: SignInView(m: m)
            .onAppear {   // test hook: MS_AUTOSIGNIN=chatgpt|claude|nous presses that option
                if let o = ProcessInfo.processInfo.environment["MS_AUTOSIGNIN"].flatMap(SignInOption.init(rawValue:)) {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { m.beginSignIn(o) }
                }
            }
        case .prefs: EmptyView()
        case .apps: AppsView(m: m)
        case .remote: RemoteView(m: m)
        case .finished: DoneView(m: m)
            .onAppear {
                if ProcessInfo.processInfo.environment["MS_AUTOREMOTE"] == "1" && !m.rmReady {   // test hook
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { m.openRemote() }
                }   // test hook: MS_AUTOTELEGRAM=1 opens the Telegram screen
                if ProcessInfo.processInfo.environment["MS_AUTOTELEGRAM"] == "1" && m.tgStatus == .starting {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { m.connectTelegram() }
                }
                // test hook: MS_AUTOTELEGRAM=token walks "I already have a bot"
                if ProcessInfo.processInfo.environment["MS_AUTOTELEGRAM"] == "token" && m.tgStatus == .starting {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { m.connectTelegram() }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 5) { m.showTelegramToken() }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 9) { m.tgToken = "123:demo"; m.connectTelegramToken() }
                }
                // test hook: MS_AUTOGOOGLE=1 walks the Google screens (guide → file → sign-in → done)
                if ProcessInfo.processInfo.environment["MS_AUTOGOOGLE"] == "1" && !m.gConnected {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { m.connectGoogle() }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 8) { m.showGoogleFile() }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 13) { m.storeGoogleFile(m.gFoundFile) }
                }
            }
        case .telegram: TelegramView(m: m)
        case .google: GoogleView(m: m)
        }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationWillTerminate(_ notification: Notification) {
        MainActor.assumeIsolated { Installer.current?.stopHelpers() }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

@main
struct MonosapiensSetupApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) var delegate
    var body: some Scene {
        WindowGroup("Monosapiens Setup") { RootView() }
            .windowResizability(.contentSize)
            .windowStyle(.hiddenTitleBar)
    }
}
