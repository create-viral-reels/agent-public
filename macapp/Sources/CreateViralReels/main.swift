import AppKit
import WebKit
import CVRCore

let args = CommandLine.arguments.dropFirst()
let environment = AppEnvironment.fromProcess()

if args.contains("--version") { print("Create Viral Reels \(appVersion)"); exit(0) }

if args.contains("--self-check") {
    // No window: says that the bundle is complete and what the app sees on this Mac. It writes nothing.
    let res = AppDelegate.resourcesDir()
    // One read of the version of the server, so the state is the same as in the menu bar. --no-server: no network.
    var s = AgentDetector(env: environment, waitForContent: true).snapshot()
    if !args.contains("--no-server") { SetupEngine.addServerAnswer(environment, &s) }
    let st = AgentDetector.status(s, serverBundleVersion: args.contains("--no-server") ? nil : SetupEngine.serverBundleVersion(environment))
    let o: [String: Any] = [
        "version": appVersion, "bundleID": Bundle.main.bundleIdentifier ?? "", "resources": res != nil,
        "server": environment.serverOrigin, "testHome": environment.isTestHome, "liveHook": environment.isLiveHook,
        "agent": ["toolsInstalled": s.toolsInstalled, "agentInstalled": s.agentInstalled, "launchAgentInstalled": s.launchAgentInstalled,
                  "pairing": s.pairing.rawValue, "connected": s.connected, "serverForgotThisMac": s.forgotten, "launchd": s.launchd.rawValue, "voiceInstalled": s.voiceInstalled,
                  "menu": st.title, "secondLine": st.secondLine ?? "", "update": st.updateWaits],
    ]
    let d = try! JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys])
    print(String(data: d, encoding: .utf8)!)
    exit(res != nil ? 0 : 2)
}

if let i = args.firstIndex(of: "--remove-test-store"), args.indices.contains(i + 1), let id = UUID(uuidString: args[i + 1]) {
    // Removes the website data of a test (cookies of a stub server).
    if #available(macOS 14.0, *) {
        var done = false
        WKWebsiteDataStore.remove(forIdentifier: id) { _ in done = true }
        let end = Date().addingTimeInterval(10)
        while !done && Date() < end { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
        exit(done ? 0 : 1)
    }
    exit(0)
}

if let i = args.firstIndex(of: "--capture"), args.indices.contains(i + 1) {
    guard let d = FileManager.default.contents(atPath: args[i + 1]), let spec = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
          let res = AppDelegate.resourcesDir() else { fputs("capture: the spec cannot be read\n", stderr); exit(2) }
    let capApp = NSApplication.shared
    capApp.setActivationPolicy(.accessory)      // no Dock icon, and the window stays behind
    let run = CaptureRun(spec: spec, env: environment, resources: res)
    let starter = CaptureStarter(run)
    capApp.delegate = starter
    capApp.run()
}

// One copy of the app at a time (a test home can run next to it).
if !environment.isTestHome, let id = Bundle.main.bundleIdentifier {
    let others = NSRunningApplication.runningApplications(withBundleIdentifier: id).filter { $0.processIdentifier != ProcessInfo.processInfo.processIdentifier }
    if let o = others.first { o.activate(options: [.activateAllWindows]); exit(0) }
}

let app = NSApplication.shared
let delegate = AppDelegate(env: environment)
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
