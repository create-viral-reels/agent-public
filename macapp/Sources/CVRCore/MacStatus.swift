import Foundation

/// The state of this Mac, made by AgentDetector.status only.
public struct MacStatus: Equatable {
    public var main: MenuState
    public var updateWaits: Bool
    /// The Dock shows the percent of the reel that this Mac works on now.
    public var dockPercent: Int?
    public init(main: MenuState, updateWaits: Bool = false, dockPercent: Int? = nil) { self.main = main; self.updateWaits = updateWaits; self.dockPercent = dockPercent }

    public var title: String { main.title }
    private var isWorking: Bool { if case .working = main { return true }; return false }
    /// The line under "Offline" and "Working …" when an update waits.
    public var secondLine: String? { updateWaits && main != .needsUpdate ? MenuState.needsUpdate.title : nil }
    /// The update can start: not while a reel is in work.
    public var offersUpdate: Bool { updateWaits && !isWorking }
    /// `state` of window.cvrApp.setMac. An older panel knows only this value, so "update" is here only when it is the first line.
    public var panelState: String { switch main { case .notSetUp, .connectAgain: return "setup"; case .needsUpdate: return "update"; case .working("Setup in progress"): return "setup"; default: return "ready" } }
    public var key: String { switch main { case .notSetUp: return "setup"; case .connectAgain: return "again"; case .offline: return "offline"; case .working: return "working"; case .needsUpdate: return "update"; case .connected: return "connected" } }
}

/// The version of the agent and the engine: "agent sha256:<12>, engine sha256:<12>", two checksums of the content that a
/// Mac installs (deploy/install/build-bundle.sh of the panel repository makes them). It changes only when that content
/// changes. The old form was "agent <commit>, engine <commit>": it changed with each deploy of the panel.
public enum BundleVersion {
    /// What an old-form Mac has: its content version, not known yet, or no answer (an installer folder without its files).
    public enum Content: Equatable { case none, pending, version(String) }

    public static func isContentForm(_ v: String) -> Bool { v.range(of: "^agent sha256:[0-9a-f]{12}, engine sha256:[0-9a-f]{12}$", options: .regularExpression) != nil }

    public static func updateWaits(installed: String?, content: Content, server: String?) -> Bool {
        guard let sv = server, !sv.isEmpty, let iv = installed, !iv.isEmpty, sv != iv else { return false }
        switch (isContentForm(iv), isContentForm(sv)) {
        case (true, false): return false         // the server went back to an older build: that is not an update
        case (false, true):                      // an old-form Mac: its files give the answer
            if content == .pending { return false }
            return content != .version(sv)
        default: return true
        }
    }

    /// The same commands as content_id in build-bundle.sh, on the installer folder of this Mac.
    static let script = """
    export LC_ALL=C
    cid() { find . -type f "$@" ! -name .DS_Store -print0 | sort -z | xargs -0 shasum -a 256 | shasum -a 256 | cut -c1-12; }
    [ -f agent/setup.sh ] && [ -f engine/cli.mjs ] || exit 1
    a="$(cd agent && cid ! -path './macapp/*' ! -path './macapp-install/*' ! -path './README.md' ! -path './.gitignore' ! -path './reelcreator/test/*')"
    e="$(cd engine && cid ! -path './test/*')"
    printf 'agent sha256:%s, engine sha256:%s\\n' "$a" "$e"
    """

    public static func content(of setupDir: URL) -> Content {
        // An update that did not finish: the folder is newer than what is installed.
        if FileManager.default.fileExists(atPath: setupDir.appendingPathComponent("VERSION.next").path) { return .none }
        let p = Process(), out = Pipe()
        p.executableURL = URL(fileURLWithPath: "/bin/bash"); p.arguments = ["-c", script]
        p.currentDirectoryURL = setupDir
        p.environment = ["PATH": "/usr/bin:/bin:/usr/sbin:/sbin"]
        p.standardOutput = out; p.standardError = FileHandle.nullDevice
        guard let ended = try? p.start() else { return .none }
        let d = out.fileHandleForReading.readDataToEndOfFile()
        ended.wait()
        let t = (String(data: d, encoding: .utf8) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return p.terminationStatus == 0 && isContentForm(t) ? .version(t) : .none
    }

    /// The tools step ended: the version of the bundle is now the installed version.
    static func commit(_ setupDir: URL) {
        let fm = FileManager.default, next = setupDir.appendingPathComponent("VERSION.next"), ver = setupDir.appendingPathComponent("VERSION")
        guard fm.fileExists(atPath: next.path) else { return }
        try? fm.removeItem(at: ver)
        try? fm.moveItem(at: next, to: ver)
    }
}

/// The checksum of an old-form installer folder (about 200 MB) is made one time, away from the main thread.
final class ContentCache {
    private let wait: Bool
    private var key = "", value = BundleVersion.Content.none
    private let lock = NSLock()
    init(wait: Bool) { self.wait = wait }

    func get(_ dir: URL, version: String) -> BundleVersion.Content {
        let next = FileManager.default.fileExists(atPath: dir.appendingPathComponent("VERSION.next").path)
        let at = (try? FileManager.default.attributesOfItem(atPath: dir.appendingPathComponent("agent/setup.sh").path))?[.modificationDate] as? Date
        let k = "\(version)|\(next)|\(at?.timeIntervalSince1970 ?? 0)"
        lock.lock()
        if key == k { defer { lock.unlock() }; return value }
        if wait { lock.unlock(); return BundleVersion.content(of: dir) }
        key = k; value = .pending
        lock.unlock()
        DispatchQueue.global(qos: .utility).async {
            let v = BundleVersion.content(of: dir)
            self.lock.lock(); if self.key == k { self.value = v }; self.lock.unlock()
        }
        return .pending
    }
}
