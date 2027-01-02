import Foundation
import SQLite3

public enum Pairing: String { case paired, notPaired, unknown }
public enum LaunchdState: String { case running, notRunning, unknown }

public struct AgentJob: Equatable {
    public let id: String
    public let type: String, status: String, stage: String
    public let pct: Int?
    public init(id: String = "", type: String, status: String, stage: String, pct: Int?) { self.id = id; self.type = type; self.status = status; self.stage = stage; self.pct = pct }
    public var isReel: Bool { AgentDetector.reelJobs.contains(type) }
}

/// What is on this Mac now. The detector only reads: it changes no file, no LaunchAgent and no Keychain item.
public struct AgentSnapshot: Equatable {
    public var toolsInstalled = false          // Node, the Claude wrapper and the engine
    public var agentInstalled = false          // reelcreator code and its wrapper
    public var launchAgentInstalled = false
    public var pairing: Pairing = .notPaired
    public var revoked = false
    public var agentName: String? = nil
    public var agentId: String = ""            // not a secret: the panel shows it to the workspace
    public var serverURL: String? = nil
    public var lastPollAt: Date? = nil
    public var pairedAt: Date? = nil
    public var unknownAt: Date? = nil          // the agent: since then the server does not know this Mac
    /// The server does not know this Mac (its database is new, for example). The pairing is there, but it is of no use.
    /// The agent says it, and SetupEngine asks the server too: an agent from before app 1.0.7 does not say it.
    public var forgotten = false
    public var launchd: LaunchdState = .unknown
    public var claudeSignedIn: Bool? = nil     // what the agent saw at its last look. nil: an older agent, or no look yet
    public var claudeAt: Double = 0            // the time of that look (ms)
    public var jobs: [AgentJob] = []
    public var voiceInstalled = false
    public var voiceState: String? = nil       // state/voicebox.json: installing | ready | failed | skipped
    public var voiceReason: String? = nil
    public var installedBundleVersion: String? = nil
    public var installedContent: BundleVersion.Content = .none     // only for a VERSION file in the old form
    public init() {}

    /// The last time that the server and this Mac spoke. A new pairing is a contact too.
    public var contactAt: Date? { [lastPollAt, pairedAt].compactMap { $0 }.max() }

    /// The Mac has an agent that is paired (or one whose database the app cannot read: the app leaves that one alone).
    public var connected: Bool { paired && launchAgentInstalled }

    /// The agent code is there and it has a pairing. The LaunchAgent can be missing: the tools step makes it.
    public var paired: Bool {
        guard agentInstalled, !revoked else { return false }
        return pairing == .paired || (pairing == .unknown && launchAgentInstalled)
    }
}

public enum MenuState: Equatable {
    case notSetUp
    case connectAgain
    case connected
    case working(String)
    case offline
    case needsUpdate

    public var title: String {
        switch self {
        case .notSetUp: return "This Mac is not connected"
        case .connectAgain: return "Connect this Mac again"
        case .connected: return "Connected"
        case .working(let s): return s
        case .offline: return "Offline"
        case .needsUpdate: return "Needs update"
        }
    }
}

public struct AgentDetector {
    public let env: AppEnvironment
    /// Gives the launchd state of the agent. A test gives its own.
    public var launchdProbe: () -> LaunchdState
    private let content: ContentCache

    public init(env: AppEnvironment, launchdProbe: (() -> LaunchdState)? = nil, waitForContent: Bool = false) {
        self.env = env
        content = ContentCache(wait: waitForContent)
        if let p = launchdProbe { self.launchdProbe = p }
        else if let tool = env.hooks["CVR_APP_LAUNCHCTL"] {
            // A test of the real way to ask, with a program that stands in for launchctl.
            self.launchdProbe = AgentDetector.cachedLaunchctl(tool)
        } else if env.isTestHome && !env.isLiveHook {
            // A test home has no real LaunchAgent. The stub installer writes this file.
            let f = env.home.appendingPathComponent("fake-launchd-state")
            self.launchdProbe = {
                guard let s = try? String(contentsOf: f, encoding: .utf8) else { return .notRunning }
                return s.trimmingCharacters(in: .whitespacesAndNewlines) == "running" ? .running : .notRunning
            }
        } else {
            // `launchctl print` starts a process: ask at most one time in 5 seconds.
            self.launchdProbe = AgentDetector.cachedLaunchctl("/bin/launchctl")
        }
    }

    private static func cachedLaunchctl(_ tool: String) -> () -> LaunchdState {
        let cache = ProbeCache()
        return { cache.get { launchctlState(label: agentLabel, tool: tool) } }
    }

    /// True in the app with a window. Its main thread must not read this Mac: a debug build stops there.
    public static var mainThreadMustNotRead = false

    /// Reads files, the database and launchd, so it can take some time.
    public func snapshot() -> AgentSnapshot {
        assert(!(AgentDetector.mainThreadMustNotRead && Thread.isMainThread), "the main thread reads the state of this Mac")
        let fm = FileManager.default
        let root = env.agentRoot
        func has(_ p: String) -> Bool { fm.fileExists(atPath: root.appendingPathComponent(p).path) }
        var s = AgentSnapshot()
        s.toolsInstalled = has("runtime/node/bin/node") && has("bin/cvr-claude") && has("engine/cli.mjs")
        s.agentInstalled = has("reelcreator/reelcreator.mjs") && has("bin/reelcreator")
        s.launchAgentInstalled = fm.fileExists(atPath: env.launchAgentPlist.path)
        s.voiceInstalled = has("runtime/voicebox/Voicebox.app/Contents/MacOS/voicebox-server")
        if let d = try? Data(contentsOf: root.appendingPathComponent("state/voicebox.json")),
           let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            s.voiceState = o["state"] as? String
            if let r = o["reason"] as? String, !r.isEmpty { s.voiceReason = r }
        }
        if let v = try? String(contentsOf: env.setupDir.appendingPathComponent("VERSION"), encoding: .utf8) {
            let t = v.trimmingCharacters(in: .whitespacesAndNewlines)
            if !t.isEmpty {
                s.installedBundleVersion = t
                if !BundleVersion.isContentForm(t) { s.installedContent = content.get(env.setupDir, version: t) }
            }
        }
        if fm.fileExists(atPath: env.agentDB.path) {
            if let db = AgentDB.read(env.agentDB) {
                s.pairing = (db.settings["agent_id"] ?? "").isEmpty ? .notPaired : .paired
                s.revoked = !(db.settings["revoked_at"] ?? "").isEmpty
                s.agentName = db.settings["name"]
                s.agentId = db.settings["agent_id"] ?? ""
                s.serverURL = db.settings["server_url"]
                if let t = db.settings["last_poll_at"], let ms = Double(t), ms > 0 { s.lastPollAt = Date(timeIntervalSince1970: ms / 1000) }
                if let t = db.settings["paired_at"] { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; s.pairedAt = f.date(from: t) }
                if let t = db.settings["unknown_at"], let ms = Double(t), ms > 0 { s.unknownAt = Date(timeIntervalSince1970: ms / 1000) }
                s.forgotten = s.unknownAt.map { $0 > s.contactAt ?? .distantPast } ?? false
                s.jobs = db.jobs
                if let c = db.settings["claude_signed_in"]?.split(separator: ":"), c.count == 2, let at = Double(c[1]) { s.claudeSignedIn = c[0] == "1"; s.claudeAt = at }
            } else { s.pairing = .unknown }
        }
        s.launchd = s.launchAgentInstalled ? launchdProbe() : .notRunning
        return s
    }

    /// The ONE state of this Mac. The order is fixed, and the panel uses the same order (agentState in app.js):
    ///   0. Connect this Mac again: the server does not know this Mac. Nothing else works before that.
    ///   1. Offline: the agent does not run, or it did not reach the server for 2 minutes.
    ///   2. Working on a reel (or a job).
    ///   3. Needs update.
    ///   4. Connected.
    /// An update that waits under "Offline" or "Working" is a second line. It never takes the place of the first.
    /// `serverBundleVersion` is the version that the server has now, when known.
    public static func status(_ s: AgentSnapshot, serverBundleVersion: String?, setupRuns: Bool = false, now: Date = Date()) -> MacStatus {
        guard s.connected, !s.forgotten else { return MacStatus(main: setupRuns ? .working("Setup in progress") : s.connected ? .connectAgain : .notSetUp) }
        let update = BundleVersion.updateWaits(installed: s.installedBundleVersion, content: s.installedContent, server: serverBundleVersion)
        // A database that the app cannot read tells no time of contact: then only launchd counts.
        let contact = s.contactAt.map { now.timeIntervalSince($0) < 120 } ?? (s.pairing == .unknown && s.launchd == .running)
        guard s.launchd != .notRunning, contact else { return MacStatus(main: .offline, updateWaits: update) }
        if let j = liveJob(s) {
            return MacStatus(main: .working(jobText(j, more: liveJobs(s).count - 1)), updateWaits: update, dockPercent: j.isReel ? max(0, min(100, j.pct ?? 0)) : nil)
        }
        return MacStatus(main: update ? .needsUpdate : .connected, updateWaits: update)
    }

    public static func menuState(_ s: AgentSnapshot, serverBundleVersion: String?, now: Date = Date()) -> MenuState {
        status(s, serverBundleVersion: serverBundleVersion, now: now).main
    }

    /// The status of one job (for "Your reel is ready"), or nil.
    public func jobStatus(_ id: String) -> String? { AgentDB.status(env.agentDB, id) }

    /// The job that the menu bar item and the Dock show: the first that runs.
    static func liveJobs(_ s: AgentSnapshot) -> [AgentJob] { s.jobs.filter { ["received", "running", "uploading", "reporting"].contains($0.status) } }
    public static func liveJob(_ s: AgentSnapshot) -> AgentJob? {
        let live = liveJobs(s)
        return live.first(where: { $0.status == "running" }) ?? live.first
    }

    public static let reelJobs: Set<String> = ["render", "hf_render", "face_prepare", "carousel_render", "template_create", "motion_preview"]

    public static func jobText(_ j: AgentJob, more: Int = 0) -> String {
        var t = reelJobs.contains(j.type) ? "Working on a reel" : "Working on a job"
        let stage = j.stage.replacingOccurrences(of: "_", with: " ").trimmingCharacters(in: .whitespaces)
        if !stage.isEmpty { t += ": " + String(stage.prefix(40)) }
        if let p = j.pct, p >= 0, p <= 100 { t += " \(p)%" }
        if more > 0 { t += " (+\(more))" }
        return t
    }

    /// `launchctl print` only reads the state of the service.
    public static func launchctlState(label: String, tool: String = "/bin/launchctl") -> LaunchdState {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: tool)
        p.arguments = ["print", "gui/\(getuid())/\(label)"]
        let out = Pipe(); p.standardOutput = out; p.standardError = FileHandle.nullDevice
        guard let ended = try? p.start() else { return .unknown }
        // A launchctl that hangs does not stop the state for ever.
        DispatchQueue.global().asyncAfter(deadline: .now() + 5) { if p.isRunning { p.terminate() } }
        let data = out.fileHandleForReading.readDataToEndOfFile()
        ended.wait()
        if p.terminationStatus != 0 { return .notRunning }
        let text = String(data: data, encoding: .utf8) ?? ""
        for line in text.split(separator: "\n") {
            let t = line.trimmingCharacters(in: .whitespaces)
            if t.hasPrefix("state = ") { return t == "state = running" ? .running : .notRunning }
        }
        return .unknown
    }
}

extension Process {
    /// Starts the program. `wait()` on the result blocks the thread until the program ends.
    /// Do not use `waitUntilExit`: on the main thread it runs the main loop, so other work of the app starts inside the wait.
    /// That work can ask for the same state, and then the app waits for its own lock and freezes.
    func start() throws -> DispatchSemaphore {
        let ended = DispatchSemaphore(value: 0)
        terminationHandler = { _ in ended.signal() }
        try run()
        return ended
    }
}

final class ProbeCache {
    private var value: LaunchdState = .unknown
    private var at = Date.distantPast
    private let lock = NSLock()
    private var asks = false
    /// The lock is free while `f` runs. A caller that comes in that time gets the last value and does not wait.
    func get(_ f: () -> LaunchdState) -> LaunchdState {
        lock.lock()
        if asks || Date().timeIntervalSince(at) <= 5 { defer { lock.unlock() }; return value }
        asks = true
        lock.unlock()
        let v = f()
        lock.lock(); defer { lock.unlock() }
        value = v; at = Date(); asks = false
        return v
    }
}

/// Reads the SQLite file of the agent with a read-only connection.
struct AgentDB {
    var settings: [String: String] = [:]
    var jobs: [AgentJob] = []

    static func status(_ url: URL, _ id: String) -> String? {
        var db: OpaquePointer?
        guard sqlite3_open_v2(url.path, &db, SQLITE_OPEN_READONLY, nil) == SQLITE_OK, let db else { sqlite3_close(db); return nil }
        defer { sqlite3_close(db) }
        sqlite3_busy_timeout(db, 400)
        var st: OpaquePointer?
        defer { sqlite3_finalize(st) }
        guard sqlite3_prepare_v2(db, "SELECT status FROM jobs WHERE id = ?", -1, &st, nil) == SQLITE_OK else { return nil }
        sqlite3_bind_text(st, 1, id, -1, unsafeBitCast(-1, to: sqlite3_destructor_type.self))
        guard sqlite3_step(st) == SQLITE_ROW, let t = sqlite3_column_text(st, 0) else { return nil }
        return String(cString: t)
    }

    static func read(_ url: URL) -> AgentDB? {
        if let r = read(url.path, SQLITE_OPEN_READONLY) { return r }
        // A stopped agent: its database is in WAL mode and has no -wal file. SQLite can then read it only as a file that
        // nobody changes. The app makes no file next to it.
        guard !FileManager.default.fileExists(atPath: url.path + "-wal") else { return nil }
        return read(url.absoluteString + "?immutable=1", SQLITE_OPEN_READONLY | SQLITE_OPEN_URI)
    }

    private static func read(_ name: String, _ flags: Int32) -> AgentDB? {
        var db: OpaquePointer?
        guard sqlite3_open_v2(name, &db, flags, nil) == SQLITE_OK, let db else { sqlite3_close(db); return nil }
        defer { sqlite3_close(db) }
        sqlite3_busy_timeout(db, 400)
        var r = AgentDB()
        var st: OpaquePointer?
        // The token and the identity key are not in this file (they are in the Keychain). The app reads only these keys.
        let q1 = "SELECT key, value FROM settings WHERE key IN ('agent_id','server_url','name','revoked_at','unknown_at','paired_at','last_poll_at','claude_signed_in')"
        guard sqlite3_prepare_v2(db, q1, -1, &st, nil) == SQLITE_OK else { sqlite3_finalize(st); return nil }
        while sqlite3_step(st) == SQLITE_ROW {
            if let k = sqlite3_column_text(st, 0), let v = sqlite3_column_text(st, 1) { r.settings[String(cString: k)] = String(cString: v) }
        }
        sqlite3_finalize(st); st = nil
        let q2 = "SELECT type, status, stage, pct, id FROM jobs WHERE status NOT IN ('done','failed','canceled') ORDER BY created_at LIMIT 20"
        if sqlite3_prepare_v2(db, q2, -1, &st, nil) == SQLITE_OK {
            while sqlite3_step(st) == SQLITE_ROW {
                func txt(_ i: Int32) -> String { sqlite3_column_text(st, i).map { String(cString: $0) } ?? "" }
                let pct: Int? = sqlite3_column_type(st, 3) == SQLITE_NULL ? nil : Int(sqlite3_column_int(st, 3))
                r.jobs.append(AgentJob(id: txt(4), type: txt(0), status: txt(1), stage: txt(2), pct: pct))
            }
        }
        sqlite3_finalize(st)
        return r
    }
}
