import Foundation

/// One line of output of agent/setup.sh (or of `reelcreator pair`, which setup.sh runs).
public enum InstallLine: Equatable {
    case step(String)          // a bold heading
    case ok(String)            // ✓
    case info(String)          // ·
    case warn(String)          // !
    case fail(String)          // ✗
    case pairingCode(String)   // "Pairing code:  ABCD-EFGH"
    case verifyURL(String)     // "Approve it at: https://…"
    case other(String)
}

public enum InstallParser {
    static let ansi = try! NSRegularExpression(pattern: "\u{1B}\\[[0-9;]*[A-Za-z]")
    static let code = try! NSRegularExpression(pattern: "^Pairing code:\\s+([A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4})$")

    public static func parse(_ raw: String) -> InstallLine {
        let bold = raw.hasPrefix("\u{1B}[1m")
        let plain = ansi.stringByReplacingMatches(in: raw, range: NSRange(raw.startIndex..., in: raw), withTemplate: "")
        let t = plain.trimmingCharacters(in: .whitespaces)
        if t.isEmpty { return .other("") }
        if let m = code.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)), let r = Range(m.range(at: 1), in: t) { return .pairingCode(String(t[r])) }
        if t.hasPrefix("Approve it at:") { return .verifyURL(t.dropFirst("Approve it at:".count).trimmingCharacters(in: .whitespaces)) }
        if bold { return .step(t) }
        func rest() -> String { String(t.dropFirst()).trimmingCharacters(in: .whitespaces) }
        switch t.first! {
        case "✓": return .ok(rest())
        case "·": return .info(rest())
        case "!": return .warn(rest())
        case "✗": return .fail(rest())
        default: return .other(t)
        }
    }
}

/// A part of an install that the progress bar can see start and finish.
public struct Milestone {
    public let label: String
    public let weight: Double              // about the MB that this part downloads or writes
    public let start: [String]             // patterns for a heading or a "·" line
    public let done: [String]              // patterns for a "✓" line (or a "!" line, or a heading)
    public let partBytes: Int64            // size of its download when the script keeps a .part file, else 0
    public let fromZero: Bool              // a download that stopped starts again from zero (curl and the browser downloads; npm keeps a cache)
    public init(_ label: String, _ weight: Double, start: [String] = [], done: [String] = [], partBytes: Int64 = 0, fromZero: Bool = false) {
        self.label = label; self.weight = weight; self.start = start; self.done = done; self.partBytes = partBytes
        self.fromZero = fromZero || partBytes > 0
    }
    /// The text for a part that the installer loads a second time.
    public static func againText(_ label: String) -> String {
        let l = label.prefix(1).lowercased() + label.dropFirst()
        return "Downloading \(l) again"
    }
}

/// Follows the output of one setup.sh command. The order of the milestones is the order of the script.
public struct InstallTracker {
    public let milestones: [Milestone]
    public private(set) var current = 0            // index of the milestone that runs now (== count: all done)
    public private(set) var lastFail: String? = nil
    public private(set) var lastWarn: String? = nil
    public private(set) var activity: String

    public init(_ milestones: [Milestone]) { self.milestones = milestones; activity = milestones.first?.label ?? "" }

    static func matches(_ patterns: [String], _ text: String) -> Bool {
        patterns.contains { text.range(of: $0, options: .regularExpression) != nil }
    }

    public mutating func feed(_ line: InstallLine) {
        let text: String
        var isStart = false, isDone = false
        switch line {
        case .step(let s): text = s; isStart = true; isDone = true
        case .info(let s): text = s; isStart = true
        case .ok(let s): text = s; isDone = true
        case .warn(let s): text = s; isDone = true; lastWarn = s
        case .fail(let s): lastFail = s; return
        default: return
        }
        guard current < milestones.count else { return }
        for i in current..<milestones.count {
            let m = milestones[i]
            if isStart, InstallTracker.matches(m.start, text) { current = i; break }
            if isDone, InstallTracker.matches(m.done, text) { current = i + 1; break }
        }
        activity = current < milestones.count ? milestones[current].label : "Finishing"
    }

    /// The download that this line starts, when it is one that starts from zero. "continues at 252 MB" does not.
    public func downloadStarted(_ line: InstallLine) -> String? {
        guard case .info(let s) = line, !s.contains("(continues at "), current < milestones.count, milestones[current].fromZero, InstallTracker.matches(milestones[current].start, s) else { return nil }
        return milestones[current].label
    }

    /// The installer says itself that a download starts again: the source cannot continue it, or its part was damaged.
    public static func saysAgain(_ line: InstallLine) -> Bool {
        if case .info(let s) = line { return s.contains(" again from the start") }
        return false
    }

    public mutating func finish() { current = milestones.count; activity = "Finishing" }

    /// 0…1. `partBytes` is the size of the download that the script writes now (0 when there is none).
    public func fraction(partBytes: Int64 = 0) -> Double {
        let total = milestones.reduce(0) { $0 + $1.weight }
        guard total > 0 else { return 0 }
        var doneW = milestones.prefix(current).reduce(0) { $0 + $1.weight }
        if current < milestones.count, milestones[current].partBytes > 0, partBytes > 0 {
            doneW += milestones[current].weight * min(1, Double(partBytes) / Double(milestones[current].partBytes))
        }
        return min(1, doneW / total)
    }
}

/// Why a step stopped. The page shows one screen for each, and after a link the app tries `retries` again by itself.
public enum StopKind: String {
    case link        // the link was used, or it is too old
    case net         // this Mac does not reach the server
    case stopped     // a download stopped, the server answers
    case disk        // not enough free space
    case claudeSignin, claudeLimit, claudeQuiet
    case other
    public var retries: Bool { [.net, .stopped, .disk].contains(self) }
    static func claude(_ text: String) -> StopKind {
        if text.contains("at its limit") { return .claudeLimit }
        return text.contains("did not answer") ? .claudeQuiet : .claudeSignin
    }
}

/// Download sizes, measured on 2026-12-24 with HEAD requests (bytes). The app shows them before a download starts.
public enum InstallSizes {
    public static let bundle: Int64 = 186_514_270          // the agent and the engine, from the server
    public static let node: Int64 = 50_034_294
    public static let ffmpeg: Int64 = 28_623_086
    public static let ffprobe: Int64 = 28_541_295
    public static let whisper: Int64 = 3_401_125
    public static let voiceArm64: Int64 = 651_408_053
    public static let voiceX64: Int64 = 593_495_027
    /// All render tools on disk after the install, without the voice (measured: 2.5 GB with the voice, which is 640 MB).
    public static let toolsOnDisk: Int64 = 1_900_000_000
    /// The download of the tools step: about 1 GB that the installer gets (its own estimate).
    public static let toolsDownload: Int64 = 1_000_000_000
    /// Free space that the whole setup and one reel need. The pages of the panel say the same number.
    public static let freeSpace: Int64 = 8_000_000_000
    /// Free space that the free voice needs (VOICEBOX_MB in setup.sh).
    public static let voiceSpace: Int64 = 2_700_000_000
    /// The download of the connect step: the bundle and Node.
    public static let connectDownload: Int64 = bundle + node

    public static var voice: Int64 {
        var n: Int32 = 0; var size = MemoryLayout<Int32>.size
        sysctlbyname("hw.optional.arm64", &n, &size, nil, 0)
        return n == 1 ? voiceArm64 : voiceX64
    }

    public static func text(_ bytes: Int64) -> String {
        let mb = Double(bytes) / 1_000_000
        if mb >= 1000 { return String(format: "%.1f GB", mb / 1000) }
        return String(format: "%.0f MB", mb)
    }
}

public enum InstallPlans {
    /// `setup.sh install`
    public static var tools: [Milestone] { [
        Milestone("First tools", 50, start: ["^downloading Node"], done: ["^node v"], partBytes: InstallSizes.node),
        Milestone("Video tools", 29, start: ["^downloading ffmpeg "], partBytes: InstallSizes.ffmpeg),
        Milestone("Video tools, part 2", 29, start: ["^downloading ffprobe "], done: ["^ffmpeg "], partBytes: InstallSizes.ffprobe),
        Milestone("Claude", 70, start: ["^npm install -g"], done: ["^claude [0-9]"]),
        Milestone("Reel maker", 10, start: ["^Reel engine"], done: ["^engine v"]),
        Milestone("Reel maker, part 2", 20, start: ["\\(engine\\)$"], done: ["^engine node_modules"]),
        Milestone("Templates", 20, start: ["\\(studio\\)$"], done: ["^studio node_modules"]),
        Milestone("Picture tools", 95, start: ["^playwright-core install"], done: ["^Chromium headless shell"], fromZero: true),
        Milestone("Motion tools", 120, start: ["\\(second renderer\\)$", "lockfile-pinned\\)$"], done: ["node_modules up to date$", "installed from package-lock\\.json$"]),
        Milestone("Motion tools, part 2", 95, start: ["browser ensure"], done: ["^chrome-headless-shell"], fromZero: true),
        Milestone("Speech tools", 4, start: ["^whisper-cli \\(", "^downloading whisper-cli"], done: ["^whisper-cli"], partBytes: InstallSizes.whisper),
        Milestone("Finishing", 2, start: ["^Next steps"], done: ["^Done\\."]),
    ] }

    /// `setup.sh connect --server …`: Node, the agent code, then the pairing code.
    public static var connect: [Milestone] { [
        Milestone("First tools", 50, start: ["^downloading Node"], done: ["^node v"], partBytes: InstallSizes.node),
        Milestone("Your Mac and your account", 2, done: ["^reelcreator v", "^wrapper "]),
        Milestone("Waiting for your approval", 7, start: ["^Pair this Mac"], done: ["^paired \\(agent", "^already paired"]),
    ] }

    /// The same with the code of a link: no approval.
    public static var connectLink: [Milestone] { [
        connect[0], connect[1],
        Milestone("Connecting", 7, start: ["^Connect this Mac with your link"], done: ["^paired \\(agent", "^already paired"]),
    ] }

    /// `setup.sh claude-ready`: the sign-in in the browser when it is necessary, then one real question to Claude.
    public static var claude: [Milestone] { [
        Milestone("Opening your browser", 1, start: ["^Claude on this Mac"]),
        Milestone("Waiting for you: tap Allow in your browser", 4, start: ["^waiting for your Claude sign-in"], done: ["^signed in to Claude"]),
        Milestone("Asking Claude one time", 5, start: ["^asking Claude"], done: ["^Claude answers"]),
    ] }

    /// `setup.sh reelcreator-install --server …` for a Mac that is paired: it starts the agent.
    public static var startAgent: [Milestone] { [
        Milestone("Last parts", 2, start: ["^reelcreator -> "], done: ["^reelcreator v"]),
        Milestone("Check of the tools", 3, start: ["\\(second renderer\\)$"], done: ["^whisper-cli", "^Voicebox "]),
        Milestone("Start", 2, start: ["^already paired"], done: ["^LaunchAgent "]),
    ] }

    /// `setup.sh voicebox-install`
    public static var voice: [Milestone] { [
        Milestone("Free voice", 650, start: ["^downloading Voicebox", "^Voicebox [0-9]"], done: ["^Voicebox "], partBytes: InstallSizes.voice),
    ] }
}
