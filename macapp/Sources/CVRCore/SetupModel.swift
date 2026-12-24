import Foundation

public enum StepID: String, CaseIterable, Codable { case signin, tools, connect, voice, ready }
public enum StepStatus: String, Codable { case pending, running, done, failed, skipped }

/// How far a step came that did not finish: it stopped, it failed, or the app closed. It goes away when the step is done.
public struct SavedProgress: Codable, Equatable {
    public var fraction = 0.0                  // the highest part of the step that the page showed (0…1)
    public var bundleShare = 0.0               // the part of the step that is the bundle download, when this step got the bundle
    public var bundleBytes: Int64 = 0          // the bytes of the bundle that were there
    public var started: [String] = []          // the downloads that the installer started (their labels)
    public init() {}
}

/// What the app keeps between two starts. The truth about the Mac comes from the disk (AgentDetector), not from here.
public struct PersistedSetup: Codable, Equatable {
    public var v = 1
    public var running: StepID? = nil          // the step that ran when the app wrote the file
    public var errors: [String: String] = [:]  // StepID -> the last error of that step
    public var toolsCompleted = false          // `setup.sh install` finished with success
    public var voiceSkipped = false
    public var finishedOnce = false            // the user saw "Ready"
    public var progress: [String: SavedProgress]? = nil   // StepID -> its progress. Optional: a file of app 1.0.0 does not have it
    public init() {}

    public static func load(_ url: URL) -> PersistedSetup {
        guard let d = try? Data(contentsOf: url), let p = try? JSONDecoder().decode(PersistedSetup.self, from: d) else { return PersistedSetup() }
        return p
    }
    public func save(_ url: URL) {
        let fm = FileManager.default
        try? fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        let e = JSONEncoder(); e.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let d = try? e.encode(self) else { return }
        let tmp = url.appendingPathExtension("tmp")
        do { try d.write(to: tmp, options: .atomic); _ = try? fm.removeItem(at: url); try fm.moveItem(at: tmp, to: url) } catch {}
    }
}

/// The live numbers of the step that runs now.
public struct StepRuntime: Equatable {
    public var step: StepID
    public var fraction: Double = 0
    public var activity: String = ""
    public var etaSeconds: Int? = nil
    public var bytesDone: Int64? = nil
    public var bytesTotal: Int64? = nil
    public var sizeLeft: Int64? = nil      // an estimate, when no single download is in progress
    public var totalIsExact = false        // true: the server gave the size. false: the size is the one measured for the pinned version
    public init(step: StepID) { self.step = step }
}

public struct StepView: Equatable {
    public let id: StepID
    public let title: String
    public var status: StepStatus
    public var percent: Int
    public var detail: String
    public var error: String?
    public var size: String?
    public var optional: Bool
    public var enabled: Bool           // the user can start it (or try it again) now
    public var interrupted: Bool       // it ran when the app closed
}

public struct SetupView: Equatable {
    public var steps: [StepView]
    public var overallPercent: Int
    public var next: StepID?           // the step that "Continue" starts
    public var complete: Bool
    public var existingAgent: Bool     // an agent was on this Mac before the app did any step
}

public enum SetupModel {
    public static let order: [StepID] = [.signin, .connect, .tools, .voice, .ready]
    public static let titles: [StepID: String] = [
        .signin: "Sign in", .connect: "Connect this Mac", .tools: "Download the render tools",
        .voice: "Add the free voice (optional)", .ready: "Ready",
    ]
    static let weights: [StepID: Double] = [.signin: 5, .connect: 20, .tools: 55, .voice: 20]

    /// A pure function: the same inputs give the same screen.
    public static func compute(snapshot s: AgentSnapshot, signedIn: Bool?, persisted p: PersistedSetup,
                               runtime: StepRuntime?, interrupted: StepID?) -> SetupView {
        func view(_ id: StepID, _ st: StepStatus, detail: String, size: String? = nil, optional: Bool = false, enabled: Bool = false) -> StepView {
            var status = st, det = detail, err: String? = nil
            // A step that stopped keeps its percent, so the percent of the setup does not go back.
            var pct = (st == .done || st == .skipped) ? 100 : Int((min(1, p.progress?[id.rawValue]?.fraction ?? 0) * 100).rounded(.down))
            if let r = runtime, r.step == id {
                status = .running; pct = Int((max(0, min(1, r.fraction)) * 100).rounded(.down)); det = runtimeText(r)
            } else if st == .pending, let e = p.errors[id.rawValue] { status = .failed; err = e }
            let intr = status != .running && status != .done && interrupted == id
            if intr && status == .pending { det = "This step stopped when the app closed. It continues from where it stopped." }
            return StepView(id: id, title: titles[id]!, status: status, percent: pct, detail: det, error: err, size: size,
                            optional: optional, enabled: enabled && status != .running && status != .done, interrupted: intr)
        }
        let busy = runtime != nil
        let connectDone = s.paired
        let toolsDone = s.toolsInstalled && s.connected          // the LaunchAgent is the last thing that the tools step makes
        let existing = s.connected && !p.toolsCompleted           // an agent that the app did not install

        let signin = view(.signin, signedIn == true ? .done : .pending,
                          detail: signedIn == true ? "You are signed in." : signedIn == nil ? "The app cannot reach the server now." : "Sign in to your Create Viral Reels account.",
                          enabled: signedIn != true)
        var connectDetail = "The Mac shows a code. You approve it in the panel."
        if connectDone { connectDetail = "This Mac is connected" + (s.agentName.map { " as “\($0)”." } ?? ".") }
        else if signedIn != true { connectDetail = "First sign in." }
        let connect = view(.connect, connectDone ? .done : .pending, detail: connectDetail,
                           size: "About \(InstallSizes.text(InstallSizes.connectDownload)) to download",
                           enabled: !busy && signedIn == true)
        let tools = view(.tools, toolsDone ? .done : .pending,
                         detail: toolsDone ? "The render tools are on this Mac." : connectDone ? "ffmpeg, headless Chromium, Claude Code and the libraries of the reel engine. They go into one folder in your Library." : "First connect this Mac.",
                         size: "About \(InstallSizes.text(InstallSizes.toolsDownload)) to download, about \(InstallSizes.text(InstallSizes.toolsOnDisk)) on disk",
                         enabled: !busy && connectDone)
        let voiceStatus: StepStatus = s.voiceInstalled ? .done : p.voiceSkipped ? .skipped : .pending
        let voice = view(.voice, voiceStatus,
                         detail: s.voiceInstalled ? "The free voice is on this Mac." : p.voiceSkipped ? "Not installed. You can add it later." : "A free voice that runs on this Mac, without an account. A voice model downloads at its first use (350 MB to 3.1 GB).",
                         size: "About \(InstallSizes.text(InstallSizes.voice)) to download", optional: true, enabled: !busy && toolsDone)
        let voiceSettled = voice.status == .done || voice.status == .skipped
        let complete = signin.status == .done && tools.status == .done && connect.status == .done && voiceSettled
        let ready = view(.ready, complete ? .done : .pending, detail: complete ? "This Mac makes your reels. You can close this window: the agent continues to run." : "")

        var steps = [signin, connect, tools, voice, ready]
        var next: StepID? = nil
        if !busy {
            if connect.status != .done { next = signedIn == true ? .connect : .signin }
            else if tools.status != .done { next = .tools }
            else if !voiceSettled { next = .voice }
            else if signin.status != .done { next = .signin }   // all is on this Mac, but the user is signed out
        }
        if existing { for i in steps.indices where steps[i].id == .tools || steps[i].id == .connect { steps[i].enabled = false } }
        var sum = 0.0, total = 0.0
        for st in steps { if let w = weights[st.id] { total += w; sum += w * Double(st.percent) / 100 } }
        return SetupView(steps: steps, overallPercent: Int((sum / total * 100).rounded(.down)), next: next, complete: complete, existingAgent: existing)
    }

    public static func runtimeText(_ r: StepRuntime) -> String {
        var parts: [String] = []
        if !r.activity.isEmpty { parts.append(r.activity) }
        if let d = r.bytesDone, let t = r.bytesTotal, t > 0 { parts.append("\(InstallSizes.text(min(d, t))) of \(r.totalIsExact ? "" : "about ")\(InstallSizes.text(t))") }
        else if let l = r.sizeLeft { parts.append("about \(InstallSizes.text(l)) left") }
        if let e = r.etaSeconds { parts.append(etaText(e)) }
        return parts.joined(separator: " · ")
    }

    public static func etaText(_ s: Int) -> String {
        if s < 60 { return "less than a minute left" }
        let m = Int((Double(s) / 60).rounded())
        return m == 1 ? "about 1 minute left" : "about \(m) minutes left"
    }
}

/// The server's description of what it serves for the install (deploy/install in the panel repository).
public struct Manifest: Equatable {
    public var bundleSHA256: String
    public var bundleBytes: Int64? = nil
    public var bundleVersion: String? = nil
    public var appVersion: String? = nil

    static func isSHA(_ s: String) -> Bool { s.range(of: "^[0-9a-f]{64}$", options: .regularExpression) != nil }

    /// /install/manifest.json
    public static func parse(json data: Data) -> Manifest? {
        guard let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let b = o["bundle"] as? [String: Any], let sha = b["sha256"] as? String, isSHA(sha) else { return nil }
        var m = Manifest(bundleSHA256: sha)
        if let n = b["bytes"] as? NSNumber, n.int64Value > 0 { m.bundleBytes = n.int64Value }
        if let v = b["version"] as? String, !v.isEmpty { m.bundleVersion = String(v.prefix(120)) }
        if let a = o["app"] as? [String: Any], let v = a["version"] as? String, !v.isEmpty { m.appVersion = String(v.prefix(40)) }
        return m
    }

    /// A server without the manifest still serves /install.sh, which holds the checksum of the bundle.
    public static func parse(installScript text: String) -> Manifest? {
        guard let r = text.range(of: "sha=\"[0-9a-f]{64}\"", options: .regularExpression) else { return nil }
        let sha = String(text[r].dropFirst(5).dropLast(1))
        return Manifest(bundleSHA256: sha)
    }

    /// "1.2.0" is newer than "1.1.9".
    public static func isNewer(_ a: String, than b: String) -> Bool {
        let x = a.split(separator: ".").map { Int($0) ?? 0 }, y = b.split(separator: ".").map { Int($0) ?? 0 }
        for i in 0..<max(x.count, y.count) {
            let p = i < x.count ? x[i] : 0, q = i < y.count ? y[i] : 0
            if p != q { return p > q }
        }
        return false
    }
}
