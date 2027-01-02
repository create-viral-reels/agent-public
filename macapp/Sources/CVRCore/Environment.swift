import Foundation

public let appVersion = "1.0.7"
public let appBundleID = "com.articleinnovator.createviralreels.mac"
public let defaultServer = "https://createviralreels.articleinnovator.com"
/// The LaunchAgent label that agent/setup.sh writes. The app reads it. The app never writes it.
public let agentLabel = "com.createviralreels.reelcreator"

/// All locations that the app reads or writes. A test gives a different home folder and a local server.
public struct AppEnvironment {
    public let home: URL
    public let isTestHome: Bool
    public let server: URL
    /// The live hook (the live test of a release): the test driver is on, on the REAL home folder of the user and the
    /// default server. The app keeps the sign-in (the default website data store), reads the real launchd state, and
    /// never downloads or runs the installer: the agent of the user stays as it is. The window title and the menu
    /// bar item say "Test mode". It is the only test hook of a release build: CVR_APP_LIVE_TEST=1.
    public let isLiveHook: Bool
    /// The CVR_APP_* variables of a test (a test build with a test home only). Empty in all other cases.
    public let hooks: [String: String]

    public init(home: URL, isTestHome: Bool, server: URL, isLiveHook: Bool = false, hooks: [String: String] = [:]) {
        self.home = home; self.isTestHome = isTestHome; self.server = server; self.isLiveHook = isTestHome && isLiveHook
        self.hooks = isTestHome && !isLiveHook ? hooks : [:]
    }

    /// The home folder of the user account (the passwd entry, not the HOME variable).
    public static var accountHome: String {
        if let pw = getpwuid(getuid()), let d = pw.pointee.pw_dir { return String(cString: d) }
        return FileManager.default.homeDirectoryForCurrentUser.path
    }

    /// True in a test build (debug, compiled with CVR_TEST_HOOKS). A release build has no test home, no other server
    /// and no other pages: CVR_APP_HOME, CVR_APP_SERVER, CVR_APP_RESOURCES and the other CVR_APP_* variables do nothing.
    public static let testHooksCompiled: Bool = {
        #if CVR_TEST_HOOKS
        return true
        #else
        return false
        #endif
    }()

    /// A release build: the real home and the default server, always. CVR_APP_LIVE_TEST=1 turns the live hook on.
    /// A test build: CVR_APP_HOME (a test home), CVR_APP_SERVER (https, or http on this Mac). When CVR_APP_HOME names
    /// the real home, that is the live hook too, and the server stays the default one.
    public static func fromProcess(_ env: [String: String] = ProcessInfo.processInfo.environment, testHooks: Bool = testHooksCompiled) -> AppEnvironment {
        let account = URL(fileURLWithPath: accountHome, isDirectory: true)
        let server = URL(string: defaultServer)!
        if env["CVR_APP_LIVE_TEST"] == "1" { return AppEnvironment(home: account, isTestHome: true, server: server, isLiveHook: true) }
        guard testHooks, let h = env["CVR_APP_HOME"], h.hasPrefix("/") else {
            return AppEnvironment(home: FileManager.default.homeDirectoryForCurrentUser, isTestHome: false, server: server)
        }
        let home = URL(fileURLWithPath: h, isDirectory: true)
        if home.standardizedFileURL.path == account.standardizedFileURL.path {
            return AppEnvironment(home: account, isTestHome: true, server: server, isLiveHook: true)
        }
        var s = server
        if let v = env["CVR_APP_SERVER"], let u = AppEnvironment.validServer(v) { s = u }
        return AppEnvironment(home: home, isTestHome: true, server: s, hooks: env.filter { $0.key.hasPrefix("CVR_APP_") })
    }

    /// https for a remote server. http only for a server on this Mac.
    public static func validServer(_ s: String) -> URL? {
        guard let u = URL(string: s), let scheme = u.scheme, let host = u.host else { return nil }
        if scheme == "https" { return u }
        if scheme == "http", ["127.0.0.1", "localhost"].contains(host) { return u }
        return nil
    }

    var appSupportBase: URL { home.appendingPathComponent("Library/Application Support", isDirectory: true) }
    /// The runtime folder of the agent (agent/setup.sh ROOT).
    public var agentRoot: URL { appSupportBase.appendingPathComponent("CreateViralReels", isDirectory: true) }
    /// Where the Terminal command unpacks the agent and the engine (deploy/install/install.sh).
    public var setupDir: URL { appSupportBase.appendingPathComponent("CreateViralReels-Setup", isDirectory: true) }
    public var setupScript: URL { setupDir.appendingPathComponent("agent/setup.sh") }
    public var launchAgentPlist: URL { home.appendingPathComponent("Library/LaunchAgents/\(agentLabel).plist") }
    public var agentDB: URL { agentRoot.appendingPathComponent("reelcreator-state/reelcreator.db") }
    /// The folder of the app itself: its setup state, its downloads and its log.
    public var appDir: URL { appSupportBase.appendingPathComponent("CreateViralReelsApp", isDirectory: true) }
    /// The one-time code of the install line (install-app.sh writes it, mode 600). LinkCode reads and deletes it.
    public var linkFile: URL { appDir.appendingPathComponent("link-code") }
    public var stateFile: URL { appDir.appendingPathComponent("setup.json") }
    public var downloadsDir: URL { appDir.appendingPathComponent("downloads", isDirectory: true) }
    public var logFile: URL { appDir.appendingPathComponent("app.log") }
    public var userDownloads: URL { home.appendingPathComponent("Downloads", isDirectory: true) }

    public func serverURL(_ path: String) -> URL { URL(string: path, relativeTo: server)!.absoluteURL }
    public var serverOrigin: String {
        var s = "\(server.scheme ?? "https")://\(server.host ?? "")"
        if let p = server.port { s += ":\(p)" }
        return s
    }
}

/// The code of a link from the phone: it connects this Mac with no sign-in, one time, for 30 minutes.
public enum LinkCode {
    static let maxAge: TimeInterval = 30 * 60
    /// The code that waits, or nil. A file that is too old or has a wrong form goes away.
    public static func read(_ f: URL, now: Date = Date()) -> String? {
        let fm = FileManager.default
        guard let a = try? fm.attributesOfItem(atPath: f.path) else { return nil }
        if (a[.type] as? FileAttributeType) == .typeRegular, let at = a[.modificationDate] as? Date, now.timeIntervalSince(at) < maxAge,
           let n = a[.size] as? Int, n < 100, let s = try? String(contentsOf: f, encoding: .utf8) {
            let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
            if t.range(of: "^rc_ml_[A-Za-z0-9]{32}$", options: .regularExpression) != nil { return t }
        }
        drop(f)
        return nil
    }
    public static func drop(_ f: URL) { try? FileManager.default.removeItem(at: f) }
}

/// A small log file of the app. It never gets a token, a key or a cookie: callers give it plain status text only.
public final class AppLog {
    private let url: URL
    private let q = DispatchQueue(label: "cvr.log")
    public init(_ url: URL) { self.url = url }
    public func write(_ s: String) {
        let line = ISO8601DateFormatter().string(from: Date()) + " " + s + "\n"
        q.async {
            let fm = FileManager.default
            try? fm.createDirectory(at: self.url.deletingLastPathComponent(), withIntermediateDirectories: true)
            if let a = try? fm.attributesOfItem(atPath: self.url.path), let n = a[.size] as? Int, n > 1_000_000 {
                try? fm.removeItem(at: self.url)
            }
            if !fm.fileExists(atPath: self.url.path) { fm.createFile(atPath: self.url.path, contents: nil, attributes: [.posixPermissions: 0o600]) }
            if let h = try? FileHandle(forWritingTo: self.url) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); try? h.close() }
        }
    }
    public func flush() { q.sync {} }
}
