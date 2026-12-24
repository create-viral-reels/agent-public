import AppKit
import WebKit
import CVRCore

/// `--capture spec.json`: pictures and layout facts of pages, for the comparison of the app with a browser (rule R18).
/// It uses WKWebView.takeSnapshot, so macOS asks for no screen-recording permission.
final class CaptureRun: NSObject, WKScriptMessageHandler {
    let spec: [String: Any]
    let env: AppEnvironment
    let resources: URL
    var window: NSWindow!
    var webView: WKWebView!

    init(spec: [String: Any], env: AppEnvironment, resources: URL) { self.spec = spec; self.env = env; self.resources = resources }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {}   // the pages talk to nobody here

    struct Fail: Error { let text: String }

    /// The states of the setup page that a test can ask for by name.
    static func fixture(_ name: String, env: AppEnvironment) -> [String: Any]? {
        var s = AgentSnapshot(), p = PersistedSetup(), rt: StepRuntime? = nil
        var signedIn: Bool? = true, pairing: (code: String, url: String)? = nil
        func paired() { s.agentInstalled = true; s.pairing = .paired; s.agentName = "Studio Mac" }
        func tools() { paired(); s.toolsInstalled = true; s.launchAgentInstalled = true; p.toolsCompleted = true }
        switch name {
        case "new": signedIn = false
        case "signedin": break
        case "connect-running":
            var r = StepRuntime(step: .connect); r.fraction = 0.37; r.activity = "The agent and the reel engine"; r.bytesDone = 88_000_000; r.bytesTotal = InstallSizes.bundle; r.etaSeconds = 95; rt = r
        case "pairing":
            var r = StepRuntime(step: .connect); r.fraction = 0.88; r.activity = "Waiting for your approval"; rt = r
            pairing = ("WDJB-MJHT", env.serverOrigin + "/#/agents/pair?code=WDJB-MJHT")
        case "tools-running":
            paired(); var r = StepRuntime(step: .tools); r.fraction = 0.42; r.activity = "Headless Chromium"; r.sizeLeft = 330_000_000; r.etaSeconds = 260; rt = r
        case "failed": p.errors["connect"] = DownloadError.network("The network connection was lost.").message
        case "voice": tools()
        case "connected": tools(); p.toolsCompleted = false; s.voiceInstalled = true; signedIn = nil
        case "done": tools(); p.voiceSkipped = true
        default: return nil
        }
        let v = SetupModel.compute(snapshot: s, signedIn: signedIn, persisted: p, runtime: rt, interrupted: nil)
        return SetupEngine.json(v, env: env, signedIn: signedIn, email: signedIn == true ? "you@example.com" : "", busy: rt != nil, pairing: pairing)
    }

    @MainActor func js(_ body: String, _ args: [String: Any] = [:]) async throws -> Any? {
        try await webView.callAsyncJavaScript(body, arguments: args, in: nil, contentWorld: .page)
    }

    @MainActor func snapshot(_ w: Int, _ h: Int) async throws -> Data {
        let cfg = WKSnapshotConfiguration()
        cfg.rect = CGRect(x: 0, y: 0, width: w, height: h)
        cfg.snapshotWidth = NSNumber(value: w)
        let img: NSImage = try await withCheckedThrowingContinuation { c in
            webView.takeSnapshot(with: cfg) { i, e in if let i { c.resume(returning: i) } else { c.resume(throwing: e ?? Fail(text: "no picture")) } }
        }
        // Exactly w x h pixels, whatever the scale of the display.
        guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                                         isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { throw Fail(text: "no bitmap") }
        rep.size = NSSize(width: w, height: h)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        img.draw(in: NSRect(x: 0, y: 0, width: w, height: h), from: .zero, operation: .copy, fraction: 1)
        NSGraphicsContext.restoreGraphicsState()
        guard let png = rep.representation(using: .png, properties: [:]) else { throw Fail(text: "no PNG") }
        return png
    }

    @MainActor func run() async -> Bool {
        guard let outPath = spec["out"] as? String, outPath.hasPrefix("/"), let pages = spec["pages"] as? [[String: Any]] else {
            fputs("capture: the spec needs \"out\" (absolute) and \"pages\"\n", stderr); return false
        }
        let out = URL(fileURLWithPath: outPath, isDirectory: true)
        try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
        let w = spec["width"] as? Int ?? 1280, h = spec["height"] as? Int ?? 800
        let defReady = "document.readyState==='complete' && (!document.fonts || document.fonts.status==='loaded')"
        let timeout = Double(spec["readyTimeoutMs"] as? Int ?? 15000) / 1000, settle = UInt64(spec["settleMs"] as? Int ?? 300)
        guard let collector = try? String(contentsOf: resources.appendingPathComponent("capture.js"), encoding: .utf8) else { fputs("capture: capture.js is missing\n", stderr); return false }

        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        cfg.applicationNameForUserAgent = "Version/17.0 Safari/605.1.15 CreateViralReelsMac/\(appVersion)"
        if spec["desktopFlag"] as? Bool ?? true {
            cfg.userContentController.addUserScript(WKUserScript(source: "window.CVR_DESKTOP=Object.freeze({app:'mac',version:'\(appVersion)'});", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        if let s = spec["initScript"] as? String { cfg.userContentController.addUserScript(WKUserScript(source: s, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        cfg.userContentController.add(self, name: "cvr")
        Automation.keepAwake(cfg)
        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: w, height: h), configuration: cfg)
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: w, height: h), styleMask: [.titled], backing: .buffered, defer: false)
        window.appearance = NSAppearance(named: (spec["theme"] as? String) == "dark" ? .darkAqua : .aqua)
        window.contentView = webView
        window.setContentSize(NSSize(width: w, height: h))
        window.orderBack(nil)

        var results: [[String: Any]] = [], allOK = true
        for pg in pages {
            let name = (pg["name"] as? String ?? "page").replacingOccurrences(of: "/", with: "-")
            let t0 = Date()
            do {
                var isNative = false
                if let n = pg["native"] as? String {
                    isNative = true
                    let parts = n.split(separator: ":", maxSplits: 1).map(String.init)
                    if parts.first == "error" {
                        var c = URLComponents(url: resources.appendingPathComponent("error.html"), resolvingAgainstBaseURL: false)!
                        c.queryItems = [URLQueryItem(name: "why", value: "The Internet connection appears to be offline."), URLQueryItem(name: "kind", value: parts.count > 1 ? parts[1] : "net")]
                        webView.loadFileURL(c.url!, allowingReadAccessTo: resources)
                    } else {
                        guard parts.count == 2, let st = CaptureRun.fixture(parts[1], env: env) else { throw Fail(text: "unknown native page \(n)") }
                        webView.loadFileURL(resources.appendingPathComponent("setup.html"), allowingReadAccessTo: resources)
                        try await waitReady("typeof window.cvrSetup==='object'", timeout)
                        _ = try await js("window.cvrSetup.update(st)", ["st": st])
                    }
                } else if let us = pg["url"] as? String, let u = URL(string: us) {
                    let okHost = (u.scheme == "http" && ["127.0.0.1", "localhost"].contains(u.host ?? "")) || (u.scheme == env.server.scheme && u.host == env.server.host)
                    guard okHost else { throw Fail(text: "this address is not allowed: \(us)") }
                    if let cur = webView.url, cur.scheme == u.scheme, cur.host == u.host, cur.port == u.port, cur.path == u.path, cur.query == u.query, u.fragment != nil {
                        _ = try await js("location.hash = h", ["h": u.fragment!])
                    } else { webView.load(URLRequest(url: u)); try await Task.sleep(nanoseconds: 200_000_000) }
                } else { throw Fail(text: "a page needs \"url\" or \"native\"") }
                try await waitReady(pg["ready"] as? String ?? (isNative ? defReady : spec["ready"] as? String ?? defReady), timeout)
                try await Task.sleep(nanoseconds: settle * 1_000_000)
                if let b = pg["before"] as? String { _ = try await js(b); try await Task.sleep(nanoseconds: settle * 1_000_000) }
                let sels = pg["selectors"] as? [String] ?? spec["selectors"] as? [String] ?? []
                _ = try await js(collector)
                guard let facts = try await js("return window.cvrCollect(sels)", ["sels": sels]) as? String,
                      var o = try JSONSerialization.jsonObject(with: Data(facts.utf8)) as? [String: Any] else { throw Fail(text: "no layout facts") }
                o["name"] = name
                let png = try await snapshot(w, h)
                try png.write(to: out.appendingPathComponent(name + ".png"))
                try JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys]).write(to: out.appendingPathComponent(name + ".json"))
                results.append(["name": name, "ok": true, "error": NSNull(), "ms": Int(Date().timeIntervalSince(t0) * 1000)])
            } catch {
                allOK = false
                let text = (error as? Fail)?.text ?? "\(error)"
                results.append(["name": name, "ok": false, "error": text, "ms": Int(Date().timeIntervalSince(t0) * 1000)])
            }
        }
        let sum: [String: Any] = ["ok": allOK, "pages": results]
        try? JSONSerialization.data(withJSONObject: sum, options: [.prettyPrinted, .sortedKeys]).write(to: out.appendingPathComponent("capture.json"))
        return allOK
    }

    @MainActor func waitReady(_ expr: String, _ timeout: Double) async throws {
        let end = Date().addingTimeInterval(timeout)
        while Date() < end {
            if !webView.isLoading, let ok = try? await js("try { return !!(\(expr)) } catch (e) { return false }") as? Bool, ok { return }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        throw Fail(text: "the page was not ready in \(Int(timeout)) s")
    }
}

/// An automatic run has a window that nobody looks at, and often one that other windows cover. macOS then slows the
/// process (App Nap) and WebKit stops the page. A test and a capture switch both off. A normal start never does.
enum Automation {
    static var activity: NSObjectProtocol?
    static func keepAwake(_ cfg: WKWebViewConfiguration) {
        if activity == nil { activity = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .latencyCritical], reason: "automatic test of Create Viral Reels") }
        let p = cfg.preferences
        for name in ["_setPageVisibilityBasedProcessSuppressionEnabled:", "_setHiddenPageDOMTimerThrottlingEnabled:"] {
            let sel = NSSelectorFromString(name)
            if p.responds(to: sel) {
                typealias Fn = @convention(c) (AnyObject, Selector, Bool) -> Void
                unsafeBitCast(p.method(for: sel), to: Fn.self)(p, sel, false)
            }
        }
    }
}

/// Starts the capture when the app finished its launch.
final class CaptureStarter: NSObject, NSApplicationDelegate {
    let run: CaptureRun
    init(_ r: CaptureRun) { run = r }
    func applicationDidFinishLaunching(_ n: Notification) {
        let trace = ProcessInfo.processInfo.environment["CVR_CAPTURE_TRACE"] == "1"
        if trace { fputs("capture: start\n", stderr) }
        Task { @MainActor in
            let ok = await self.run.run()
            if trace { fputs("capture: end \(ok)\n", stderr) }
            exit(ok ? 0 : 1)
        }
    }
}
