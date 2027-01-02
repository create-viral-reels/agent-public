import AppKit
import WebKit
import CVRCore

enum Page: String { case setup, panel, error }

/// The main window: one web view that shows the real panel, the setup page or the offline page.
final class Browser: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate, NSWindowDelegate {
    let env: AppEnvironment
    let engine: SetupEngine
    let log: AppLog
    let resources: URL
    private(set) var window: NSWindow!
    private(set) var webView: WKWebView!
    private(set) var page: Page = .panel
    private var lastPanelURL: URL?
    private var returnWhen: String?            // "signin" | "approve": go back to the setup page when that is done
    private var authTimer: Timer?
    private var firstAuth = true
    private var titleObs: NSKeyValueObservation?
    private var downloadTargets: [ObjectIdentifier: URL] = [:]
    // facts for the state file of a test home
    private(set) var savedDownloads: [String] = []
    private(set) var filePanels = 0
    private(set) var externalOpens: [String] = []
    var onStateChange: (() -> Void)?

    init(env: AppEnvironment, engine: SetupEngine, log: AppLog, resources: URL) {
        self.env = env; self.engine = engine; self.log = log; self.resources = resources
        super.init()
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = Browser.dataStore(env)
        cfg.applicationNameForUserAgent = "Version/17.0 Safari/605.1.15 CreateViralReelsMac/\(appVersion)"
        // The panel reads this flag: inside the app it offers the native setup, not a command.
        let flag = "window.CVR_DESKTOP=Object.freeze({app:'mac',version:'\(appVersion)'});"
        cfg.userContentController.addUserScript(WKUserScript(source: flag, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController.addUserScript(WKUserScript(source: Browser.panelScript(env.serverOrigin), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController.add(self, name: "cvr")
        if env.isTestHome { Automation.keepAwake(cfg) }
        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 820), configuration: cfg)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = baseTitle
        window.minSize = NSSize(width: 720, height: 520)
        window.contentView = webView
        window.isReleasedWhenClosed = false
        window.delegate = self
        // The saved place is used when a part of it is on a display that is there now. Else the window goes to the middle.
        let n = ((try? String(contentsOf: frameFile, encoding: .utf8)) ?? "").split(separator: " ").compactMap { Double($0) }
        let saved = n.count == 4 ? NSRect(x: n[0], y: n[1], width: max(720, n[2]), height: max(520, n[3])) : .zero
        if n.count == 4, NSScreen.screens.contains(where: { $0.visibleFrame.intersection(saved).width >= 120 && $0.visibleFrame.intersection(saved).height >= 80 }) {
            window.setFrame(saved, display: false)
        } else { window.center() }
        frameReady = true
        window.tabbingMode = .disallowed
        window.collectionBehavior.insert(.fullScreenPrimary)
        if !env.isTestHome, let t = UserDefaults.standard.string(forKey: "panelTheme") { window.appearance = NSAppearance(named: t == "dark" ? .darkAqua : .aqua) }
        titleObs = webView.observe(\.title) { [weak self] wv, _ in
            let t = (wv.title ?? "").trimmingCharacters(in: .whitespaces)
            guard let self else { return }
            self.window.title = t.isEmpty ? self.baseTitle : self.env.isLiveHook ? t + " (Test mode)" : t
        }
        authTimer = Timer.scheduledTimer(withTimeInterval: 3, repeats: true) { [weak self] _ in self?.authTick() }
    }

    /// Runs in the panel only. It tells the app the theme of the panel (for the window frame), and it counts the
    /// requests that change data and are not finished, so the app does not load a new panel build in the middle of one.
    static func panelScript(_ origin: String) -> String {
        """
        (function(){ if (location.origin !== '\(origin)') return;
          var n = 0; window.__cvrPending = function(){ return n; };
          var f = window.fetch;
          if (f) window.fetch = function(i, o){ var m = String((o && o.method) || (i && i.method) || 'GET').toUpperCase();
            if (m === 'GET' || m === 'HEAD') return f.apply(this, arguments);
            n++; var p = f.apply(this, arguments); p.then(function(){ n--; }, function(){ n--; }); return p; };
          var X = XMLHttpRequest.prototype, op = X.open, se = X.send;
          X.open = function(m){ this.__cvrM = String(m || 'GET').toUpperCase(); return op.apply(this, arguments); };
          X.send = function(){ if (this.__cvrM !== 'GET' && this.__cvrM !== 'HEAD') { n++; this.addEventListener('loadend', function(){ n--; }); } return se.apply(this, arguments); };

          // A video file that the user drops on the window starts "Add a video" (the panel's "Edit my video").
          function hasFiles(e){ var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
          function say(text){ var o = document.getElementById('cvr-toast'); if (o) o.remove(); var e = document.createElement('div'); e.id = 'cvr-toast'; e.setAttribute('role', 'alert'); e.textContent = text;
            e.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--toast-bg,#0F0F0F);color:var(--toast-ink,#fff);font:700 13px/1.4 var(--sans,system-ui);padding:10px 14px;border-radius:8px;z-index:2147483647;box-shadow:0 4px 16px rgba(0,0,0,.25)';
            document.body.appendChild(e); setTimeout(function(){ e.remove(); }, 6000); }
          function isVideo(f){ return /^video\\/(mp4|quicktime|webm)$/.test(f.type || '') || /\\.(mp4|mov|webm)$/i.test(f.name || ''); }
          function give(input, file){ var dt = new DataTransfer(); dt.items.add(file); input.files = dt.files; input.dispatchEvent(new Event('change', {bubbles: true})); }
          document.addEventListener('dragover', function(e){ if (hasFiles(e)) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; } }, true);
          document.addEventListener('drop', function(e){
            if (!hasFiles(e)) return;
            var files = e.dataTransfer.files, own = e.target && e.target.closest && e.target.closest('#crmdrop,#insdrop,#pacard,#brlogo,#brfont,[data-ph-drop],[data-kit-drop],input[type=file]');
            if (own) return;                                   // a drop area of the panel: the panel takes the file
            e.preventDefault(); e.stopPropagation();
            if (!files || files.length !== 1 || !isVideo(files[0])) { say('This file is not a video. Drop one MP4, MOV or WebM file.'); return; }
            var file = files[0], now = document.querySelector('input[data-fv-file]');
            if (now) { give(now, file); return; }
            var m = location.hash.match(/^#\\/p\\/([0-9a-zA-Z-]+)(\\/|$)/), link = document.querySelector('a[data-qm="video"]');
            if (m) location.hash = '#/p/' + m[1] + '/inspire/new?mode=face';
            else if (link) link.click();
            else { var l = document.querySelector('.logo'); if (l) l.click(); }
            var n = 0, clicked = !!m || !!link;
            (function wait(){
              var i = document.querySelector('input[data-fv-file]');
              if (i) { give(i, file); return; }
              if (!clicked) { var a = document.querySelector('a[data-qm="video"]'); if (a) { clicked = true; a.click(); } }
              if (n++ < 50) setTimeout(wait, 200); else say('The app could not open "Add a video". Open it in the panel, then drop the video there.');
            })();
          }, true);
          var last = null;
          function theme(){ var d = document.documentElement.getAttribute('data-theme') === 'dark'; if (d !== last) { last = d;
            try { window.webkit.messageHandlers.cvr.postMessage({action: 'theme', dark: d}); } catch (e) {} } }
          new MutationObserver(theme).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
          document.addEventListener('DOMContentLoaded', theme); theme();
        })();
        """
    }

    /// True when the panel can load again without a loss: no field has the focus and nothing is on its way to the server.
    static let idleScript = "(function(){var a=document.activeElement;var typing=!!a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.tagName==='SELECT'||a.isContentEditable);var chip=document.getElementById('syncchip');var unsaved=!!chip&&!chip.hidden;var pending=typeof window.__cvrPending==='function'&&window.__cvrPending()>0;var busy=typeof window.cvrBusy==='function'&&!!window.cvrBusy();return !(typing||unsaved||pending||busy)})()"

    // ---------------------------------------------------------------- a new panel build on the server

    private var loggedLoad = false
    private var panelSignature: String?
    private var reloadPending = false
    private(set) var reloads = 0

    /// The validators of the two files that make the panel. They change when the server gets a new build.
    private func fetchSignature(_ done: @escaping (String?) -> Void) {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = 15; cfg.urlCache = nil
        let s = URLSession(configuration: cfg)
        var parts: [String] = [], left = 2, failed = false
        for path in ["/index.html", "/app.js"] {
            var r = URLRequest(url: env.serverURL(path)); r.httpMethod = "HEAD"; r.cachePolicy = .reloadIgnoringLocalCacheData
            s.dataTask(with: r) { _, resp, _ in
                DispatchQueue.main.async {
                    if let h = resp as? HTTPURLResponse, h.statusCode == 200 {
                        parts.append([path, h.value(forHTTPHeaderField: "ETag") ?? "", h.value(forHTTPHeaderField: "Last-Modified") ?? "", h.value(forHTTPHeaderField: "Content-Length") ?? ""].joined(separator: "|"))
                    } else { failed = true }
                    left -= 1
                    if left == 0 { done(failed ? nil : parts.sorted().joined(separator: "\n")) }
                }
            }.resume()
        }
    }

    /// Asks the server if the panel changed after this page loaded.
    func checkPanelVersion() {
        guard page == .panel else { return }
        fetchSignature { [weak self] sig in
            guard let self, let sig, self.page == .panel else { return }
            if let old = self.panelSignature, old != sig { self.reloadPending = true; self.reloadWhenIdle() }
            else if self.panelSignature == nil { self.panelSignature = sig }
        }
    }

    /// Loads the new build when the user does not type and nothing is on its way to the server. Else the next tick tries again.
    func reloadWhenIdle() {
        guard reloadPending, page == .panel, !webView.isLoading else { return }
        let ask = "(function(){if(window.cvrApp&&typeof window.cvrApp.checkVersion==='function'){window.cvrApp.checkVersion();return 'panel'}return \(Browser.idleScript)})()"
        webView.evaluateJavaScript(ask) { [weak self] v, _ in
            guard let self, self.reloadPending else { return }
            if (v as? String) == "panel" {
                // The panel has its own, stricter rule for the moment of the reload. The app only tells it to look now.
                self.reloadPending = false; self.panelSignature = nil
                self.log.write("panel: a new build is on the server, the panel was told")
                return
            }
            guard (v as? Bool) == true else { return }
            self.reloadPending = false; self.panelSignature = nil; self.reloads += 1
            self.log.write("panel: a new build is on the server, load it")
            self.webView.reloadFromOrigin()
            self.onStateChange?()
        }
    }

    // ---------------------------------------------------------------- "This Mac" in the panel

    /// What the panel must know about this Mac: `ready`, `setup` or `update`, the id of its agent, and if an update waits
    /// (also under Offline and Working: the panel then shows it as a second line).
    var macInfo: (state: String, agentId: String, update: Bool) = ("setup", "", false)
    private var toldPanel = ""

    /// Calls window.cvrApp.setMac of the panel, after each load of the panel and when the state changes.
    func tellPanel(force: Bool = false) {
        guard page == .panel, let u = webView.url, isServer(u) else { toldPanel = ""; return }
        let id = macInfo.agentId.range(of: "^[0-9a-fA-F-]{1,64}$", options: .regularExpression) != nil ? macInfo.agentId : ""
        let key = macInfo.state + "|" + id + "|\(macInfo.update)"
        if !force && key == toldPanel { return }
        toldPanel = key
        webView.evaluateJavaScript("window.cvrApp&&typeof window.cvrApp.setMac==='function'&&window.cvrApp.setMac({state:'\(macInfo.state)',agentId:'\(id)',update:\(macInfo.update)})")
    }

    /// The network came back, or the Mac woke up.
    func recover() {
        probeAuth()
        if page == .error { retryLoad() } else { checkPanelVersion() }
    }

    /// The sign-in stays between two starts: the default store of the app is on disk. A test gives its own store.
    static func dataStore(_ env: AppEnvironment) -> WKWebsiteDataStore {
        guard env.isTestHome, !env.isLiveHook else { return .default() }   // the live hook keeps the sign-in of the user
        if #available(macOS 14.0, *), let s = env.hooks["CVR_APP_TEST_STORE"], let id = UUID(uuidString: s) {
            return WKWebsiteDataStore(forIdentifier: id)
        }
        return .nonPersistent()
    }

    // ---------------------------------------------------------------- size and position of the window

    /// The window comes back where the user left it. The app writes the frame when it changes and at the quit.
    var frameFile: URL { env.appDir.appendingPathComponent("window-frame") }
    private var frameReady = false       // false while the window gets its first place: that move is not a move of the user
    func saveFrame() {
        guard frameReady, !window.styleMask.contains(.fullScreen) else { return }
        try? FileManager.default.createDirectory(at: env.appDir, withIntermediateDirectories: true)
        let f = window.frame
        try? "\(Int(f.origin.x)) \(Int(f.origin.y)) \(Int(f.size.width)) \(Int(f.size.height))".write(to: frameFile, atomically: true, encoding: .utf8)
    }
    func windowDidMove(_ n: Notification) { saveFrame(); onStateChange?() }
    func windowDidEndLiveResize(_ n: Notification) { saveFrame(); onStateChange?() }

    // ---------------------------------------------------------------- pages

    var homeURL: URL { env.serverURL("/") }
    var setupFile: URL { resources.appendingPathComponent("setup.html") }

    func showSetup() {
        page = .setup; returnWhen = nil
        webView.loadFileURL(setupFile, allowingReadAccessTo: resources)
        probeAuth()
        onStateChange?()
    }

    func showPanel(_ url: URL? = nil) {
        page = .panel
        let u = url ?? homeURL
        lastPanelURL = u
        // A change of only the "#/route" of the page that is open does not load the page again.
        if let cur = webView.url, cur.scheme == u.scheme, cur.host == u.host, cur.port == u.port, cur.path == u.path, u.fragment != nil, cur.fragment != u.fragment {
            let frag = u.fragment!.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "'", with: "\\'")
            webView.evaluateJavaScript("location.hash='\(frag)'")
        } else {
            webView.load(URLRequest(url: u))
        }
        onStateChange?()
    }

    func showError(_ why: String, kind: String = "net") {
        page = .error
        var c = URLComponents(url: resources.appendingPathComponent("error.html"), resolvingAgainstBaseURL: false)!
        c.queryItems = [URLQueryItem(name: "why", value: why), URLQueryItem(name: "kind", value: kind), URLQueryItem(name: "lang", value: lang)]
        webView.loadFileURL(c.url!, allowingReadAccessTo: resources)
        onStateChange?()
    }

    func retryLoad() { showPanel(lastPanelURL) }

    func show(activate: Bool = true) {
        if activate { window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) } else { window.orderBack(nil) }
    }

    /// The engine changed: draw the setup page again, and go back to it when the user finished a task in the panel.
    func setupChanged() {
        let st = engine.viewJSON()
        if page == .setup { pushSetup(st) }
        if page == .panel, let w = returnWhen {
            let signedIn = (st["signedIn"] as? Bool) == true
            let connectDone = (st["steps"] as? [[String: Any]])?.first { $0["id"] as? String == "connect" }?["status"] as? String
            if (w == "signin" && signedIn) || (w == "approve" && (connectDone == "done" || connectDone == "failed")) { showSetup() }
        }
        onStateChange?()
    }

    /// The regular look at this Mac: the page changes only when the state changed (Claude signed out, the Mac was removed).
    func setupRefreshed() { if page == .setup { pushSetup(engine.viewJSON(), always: false) } }
    private var pushed = ""
    private func pushSetup(_ st: [String: Any], always: Bool = true) {
        var st = st; st["lang"] = lang
        guard let d = try? JSONSerialization.data(withJSONObject: st, options: .sortedKeys), let json = String(data: d, encoding: .utf8), always || json != pushed else { return }
        pushed = json
        webView.evaluateJavaScript("window.cvrSetup&&window.cvrSetup.update(\(json))")
    }

    // ---------------------------------------------------------------- sign-in state

    private var lastAuth: Bool?
    private var authCount = 0
    /// Ticks of 3 seconds between two checks for a new panel build: 5 minutes. A test home can make it shorter.
    private lazy var versionEvery: Int = {
        if env.isTestHome, let s = env.hooks["CVR_APP_VERSION_CHECK_S"], let n = Int(s), n >= 3 { return max(1, n / 3) }
        return 100
    }()
    private func authTick() {
        authCount += 1
        // Fast while the user signs in or the setup page shows. Else one time in 30 seconds.
        if returnWhen == "signin" || page == .setup || authCount % 10 == 0 { probeAuth() }
        if reloadPending { reloadWhenIdle() }
        if page == .panel { readPanelLang() }
        if page == .error, authCount % 4 == 0 { retryLoad() }                    // each 12 seconds, without a click
        if authCount % versionEvery == 0 { checkPanelVersion() }
    }

    /// A request with the sign-in of the window. The cookies never go to a log or a file of the app.
    private func signed(_ path: String, _ done: @escaping (URLRequest, URLSession) -> Void) {
        let host = env.server.host ?? ""
        webView.configuration.websiteDataStore.httpCookieStore.getAllCookies { [weak self] all in
            guard let self else { return }
            let mine = all.filter { c in
                let d = c.domain.hasPrefix(".") ? String(c.domain.dropFirst()) : c.domain
                return host == d || host.hasSuffix("." + d)
            }
            var req = URLRequest(url: self.env.serverURL(path))
            req.timeoutInterval = 10
            req.cachePolicy = .reloadIgnoringLocalCacheData
            for (k, v) in HTTPCookie.requestHeaderFields(with: mine) { req.setValue(v, forHTTPHeaderField: k) }
            let cfg = URLSessionConfiguration.ephemeral
            cfg.httpCookieStorage = nil; cfg.httpShouldSetCookies = false
            done(req, URLSession(configuration: cfg))
        }
    }

    /// The button "Connect this Mac": a one-time code for this Mac, or nil. The code goes only to the installer.
    func makeLink(_ done: @escaping (String?) -> Void) {
        signed("/api/agents/pair-link") { req, session in
            var r = req
            r.httpMethod = "POST"; r.httpBody = Data("{}".utf8); r.timeoutInterval = 15
            r.setValue("application/json", forHTTPHeaderField: "Content-Type"); r.setValue("1", forHTTPHeaderField: "X-CVR")
            r.setValue(self.env.serverOrigin, forHTTPHeaderField: "Origin")
            session.dataTask(with: r) { d, resp, _ in
                let o = (resp as? HTTPURLResponse).flatMap { (200...201).contains($0.statusCode) ? d : nil }.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
                let c = o?["code"] as? String ?? ""
                done(c.range(of: "^rc_ml_[A-Za-z0-9]{32}$", options: .regularExpression) != nil ? c : nil)
            }.resume()
        }
    }

    /// Asks the server "who am I".
    func probeAuth() {
        signed("/api/auth/me") { req, session in
            session.dataTask(with: req) { data, resp, _ in
                var ok: Bool? = nil, email = ""
                if let http = resp as? HTTPURLResponse {
                    if http.statusCode == 200, let data, let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let u = o["user"] as? [String: Any] {
                        ok = true; email = (u["email"] as? String) ?? ""
                    } else if http.statusCode < 500 { ok = false }
                }
                DispatchQueue.main.async {
                    // No answer from the server (no network) says nothing about the sign-in: the last answer stays.
                    if ok == nil, self.lastAuth != nil { return }
                    if ok != nil { self.lastAuth = ok }
                    self.engine.setAuth(ok, email: email)
                    if self.firstAuth { self.firstAuth = false; self.engine.resumeIfInterrupted() }
                }
            }.resume()
        }
    }

    // ---------------------------------------------------------------- messages from a page

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any], let action = body["action"] as? String else { return }
        let origin = message.frameInfo.securityOrigin
        let local = origin.protocol == "file" && (message.frameInfo.request.url?.path.hasPrefix(resources.path) ?? false)
        let panel = origin.protocol == env.server.scheme && origin.host == env.server.host && origin.port == (env.server.port ?? 0)
        if panel {
            // The panel can ask for the setup page, tell its theme and show a file that the app saved. Nothing more.
            switch action {
            case "openSetup": engine.offerUpdate(); showSetup()      // "Needs update": the setup page asks "Update now" or "Later"
            case "theme": if let d = body["dark"] as? Bool { setTheme(d) }
            case "reveal":
                if let i = body["index"] as? Int, savedDownloads.indices.contains(i), !env.isTestHome {
                    NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: savedDownloads[i])])
                }
            default: break
            }
            return
        }
        guard local else { return }
        switch action {
        case "ready": if page == .setup { pushSetup(engine.viewJSON()) }
        case "start": if let s = StepID(rawValue: body["step"] as? String ?? "") { engine.start(s) }
        case "skipVoice": engine.skipVoice()
        case "lang": setLang(body["lang"] as? String == "hi" ? "hi" : "en"); pushSetup(engine.viewJSON())
        case "storage": openExternal(URL(string: "x-apple.systempreferences:com.apple.settings.Storage")!)
        case "update": engine.updateAgent()
        case "updateLater": engine.dismissUpdate(); showPanel()
        case "signin": returnWhen = "signin"; showPanel(env.serverURL("/#/login"))
        case "approve":
            if let p = engine.viewJSON()["pairing"] as? [String: Any], let u = p["url"] as? String, let url = URL(string: u), u.hasPrefix(env.serverOrigin + "/") {
                returnWhen = "approve"; showPanel(url)
            }
        case "openPanel": engine.markFinished(); showPanel()
        case "openSetup": showSetup()
        case "retryLoad": retryLoad()
        default: break
        }
    }

    // ---------------------------------------------------------------- navigation

    /// With the live hook the title always says that a test drives the app.
    var baseTitle: String { env.isLiveHook ? "Create Viral Reels (Test mode)" : "Create Viral Reels" }
    private var policy: NavPolicy { NavPolicy(server: env.server, resourcesPath: resources.path) }
    private func isServer(_ u: URL) -> Bool { policy.isServer(u) }
    /// The window shows the panel now (the page that the web view committed).
    private var pageIsPanel: Bool { webView.url.map(isServer) ?? false }
    private(set) var refused: [String] = []      // what a page asked for and did not get (a test reads it)
    private func refuse(_ what: String, _ u: URL?) {
        let s = what + " " + (u?.scheme ?? "") + "://" + (u?.host ?? "")
        refused.append(s); if refused.count > 50 { refused.removeFirst() }
        log.write("refused: " + s)
        onStateChange?()
    }

    private func openExternal(_ u: URL) {
        externalOpens.append(u.absoluteString)
        if env.isTestHome { onStateChange?(); return }     // a test does not open the browser of the user
        NSWorkspace.shared.open(u)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = action.request.url else { decisionHandler(.cancel); return }
        let r = NavRequest(url: u, sourceIsMainFrame: action.sourceFrame.isMainFrame, targetIsMainFrame: action.targetFrame?.isMainFrame ?? true,
                           userClick: action.navigationType == .linkActivated, wantsDownload: action.shouldPerformDownload)
        switch policy.decide(r, pageIsPanel: pageIsPanel) {
        case .allow: decisionHandler(.allow)
        case .download: decisionHandler(.download)
        case .external: openExternal(u); decisionHandler(.cancel)
        case .cancel: refuse(action.shouldPerformDownload ? "download" : "open", u); decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor resp: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if let http = resp.response as? HTTPURLResponse {
            let disp = (http.value(forHTTPHeaderField: "Content-Disposition") ?? "").lowercased()
            if disp.hasPrefix("attachment") || !resp.canShowMIMEType {
                // a file is saved only when the main frame of the panel asked for it, never for an embedded frame
                if policy.allowsDownload(fromMainFrame: resp.isForMainFrame, pageIsPanel: pageIsPanel) { decisionHandler(.download) }
                else { refuse("download", http.url); decisionHandler(.cancel) }
                return
            }
            if resp.isForMainFrame, http.statusCode >= 500 { decisionHandler(.cancel); showError("HTTP \(http.statusCode)", kind: "server"); return }
        }
        decisionHandler(.allow)
    }

    /// target="_blank" and window.open: a page of the panel opens in this window, all else in the browser of the user.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = action.request.url {
            let r = NavRequest(url: u, sourceIsMainFrame: action.sourceFrame.isMainFrame, targetIsMainFrame: nil,
                               userClick: action.navigationType == .linkActivated, wantsDownload: action.shouldPerformDownload)
            switch policy.decide(r, pageIsPanel: pageIsPanel) {
            case .download: webView.load(action.request)
            case .allow: if u.scheme == "blob" { webView.load(action.request) } else if isServer(u) { showPanel(u) }
            case .external: openExternal(u)
            case .cancel: refuse("window", u)
            }
        }
        return nil
    }

    /// The page that the window shows is the page that the web view committed (not the one that a slow, older load asked for).
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        guard let u = webView.url else { return }
        if isServer(u) { page = .panel; lastPanelURL = u }
        else if u.isFileURL { page = u.lastPathComponent == "error.html" ? .error : .setup }
        if page == .setup { probeAuth() }
        onStateChange?()
    }

    private func loadFailed(_ error: Error) {
        let e = error as NSError
        if e.code == NSURLErrorCancelled || (e.domain == "WebKitErrorDomain" && (e.code == 102 || e.code == 204)) { return }   // a download, or a newer load
        guard page == .panel else { return }
        log.write("panel: load failed (\(e.domain) \(e.code))")
        showError(e.localizedDescription)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { loadFailed(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { loadFailed(error) }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if page == .panel {
            probeAuth(); if panelSignature == nil { checkPanelVersion() }
            tellPanel(force: true)
            if !loggedLoad, let u = webView.url, isServer(u) { loggedLoad = true; log.write("panel: loaded from \(env.serverOrigin)") }
        }
        onStateChange?()
    }

    // The words of the setup and offline pages: English or Hindi. First the language of macOS, then the choice of the user.
    private var langFile: URL { env.appDir.appendingPathComponent("language") }
    private lazy var langNow: String = (try? String(contentsOf: langFile, encoding: .utf8)).map { $0 == "hi" ? "hi" : "en" }
        ?? ((env.hooks["CVR_APP_LANG"] ?? (env.isTestHome ? "en" : Locale.preferredLanguages.first ?? "")).hasPrefix("hi") ? "hi" : "en")
    var lang: String { langNow }
    private func setLang(_ l: String) {
        guard l != langNow else { return }
        langNow = l
        try? FileManager.default.createDirectory(at: env.appDir, withIntermediateDirectories: true)
        try? l.write(to: langFile, atomically: true, encoding: .utf8)
    }
    /// The panel has its own switch. A change there is the choice of the user too. Its first value is only its default.
    private var panelLang: String?
    private func readPanelLang() {
        webView.evaluateJavaScript("window.CVRPanel&&CVRPanel.x&&CVRPanel.x.lang?CVRPanel.x.lang():''") { [weak self] v, _ in
            guard let self, let l = v as? String, ["en", "hi"].contains(l) else { return }
            if l == "hi" || (self.panelLang != nil && self.panelLang != l) { self.setLang(l) }
            self.panelLang = l
        }
    }

    /// The window frame follows the theme of the panel. The setup and offline pages then use the same theme.
    func setTheme(_ dark: Bool) {
        window.appearance = NSAppearance(named: dark ? .darkAqua : .aqua)
        if !env.isTestHome { UserDefaults.standard.set(dark ? "dark" : "light", forKey: "panelTheme") }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { log.write("panel: the web process stopped, load again"); webView.reload() }

    // ---------------------------------------------------------------- downloads

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let fm = FileManager.default
        let dir = env.userDownloads
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        var name = suggestedFilename.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
        if name.isEmpty || name.hasPrefix(".") { name = "download" + name }
        let base = (name as NSString).deletingPathExtension, ext = (name as NSString).pathExtension
        var dest = dir.appendingPathComponent(name), n = 2
        while fm.fileExists(atPath: dest.path) {
            dest = dir.appendingPathComponent(ext.isEmpty ? "\(base) \(n)" : "\(base) \(n).\(ext)"); n += 1
        }
        downloadTargets[ObjectIdentifier(download)] = dest
        completionHandler(dest)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let dest = downloadTargets.removeValue(forKey: ObjectIdentifier(download)) else { return }
        savedDownloads.append(dest.path)
        log.write("download: saved \(dest.lastPathComponent)")
        if !env.isTestHome {
            // The Downloads stack in the Dock moves, as for a download of a browser.
            DistributedNotificationCenter.default().post(name: Notification.Name("com.apple.DownloadFileFinished"), object: dest.path)
        }
        toast("Saved to Downloads: \(dest.lastPathComponent)", reveal: savedDownloads.count - 1)
        onStateChange?()
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloadTargets.removeValue(forKey: ObjectIdentifier(download))
        log.write("download: failed (\((error as NSError).code))")
        toast("The download did not finish. Try again.")
    }

    /// A short message in the page, in the look of the panel (its own toast is not reachable from here).
    private func toast(_ text: String, reveal: Int? = nil) {
        guard page == .panel, let d = try? JSONSerialization.data(withJSONObject: [text]), let arr = String(data: d, encoding: .utf8) else { return }
        let js = "(function(t,i){var e=document.createElement('div');e.id='cvr-toast';e.setAttribute('role','status');e.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;background:var(--toast-bg,#0F0F0F);color:var(--toast-ink,#fff);font:700 13px/1.4 var(--sans,system-ui);padding:10px 14px;border-radius:8px;z-index:2147483647;box-shadow:0 4px 16px rgba(0,0,0,.25)';var s=document.createElement('span');s.textContent=t;e.appendChild(s);if(i>=0){var b=document.createElement('button');b.type='button';b.textContent='Show in Finder';b.style.cssText='border:0;background:transparent;color:var(--toast-link,#3EA6FF);font:inherit;cursor:pointer;padding:0';b.onclick=function(){window.webkit.messageHandlers.cvr.postMessage({action:'reveal',index:i})};e.appendChild(b)}var o=document.getElementById('cvr-toast');if(o)o.remove();document.body.appendChild(e);setTimeout(function(){e.remove()},8000)})(\(arr)[0],\(reveal ?? -1))"
        webView.evaluateJavaScript(js)
    }

    // ---------------------------------------------------------------- file window, dialogs, microphone

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        filePanels += 1
        onStateChange?()
        if env.isTestHome {
            // A test has no person to pick a file: it names the file.
            let pick = env.hooks["CVR_APP_TEST_PICK"].map { [URL(fileURLWithPath: $0)] }
            completionHandler(pick); return
        }
        let p = NSOpenPanel()
        p.canChooseFiles = true
        p.canChooseDirectories = parameters.allowsDirectories
        p.allowsMultipleSelection = parameters.allowsMultipleSelection
        p.beginSheetModal(for: window) { r in completionHandler(r == .OK ? p.urls : nil) }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        if env.isTestHome { completionHandler(); return }
        let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK")
        a.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        if env.isTestHome { completionHandler(true); return }
        let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        a.beginSheetModal(for: window) { r in completionHandler(r == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        if env.isTestHome { completionHandler(defaultText); return }
        let a = NSAlert(); a.messageText = prompt; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        let f = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24)); f.stringValue = defaultText ?? ""
        a.accessoryView = f
        a.beginSheetModal(for: window) { r in completionHandler(r == .alertFirstButtonReturn ? f.stringValue : nil) }
    }

    /// The panel records a voice with the microphone. Only the panel gets it, and macOS still asks the user.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let ok = origin.protocol == env.server.scheme && origin.host == env.server.host && type == .microphone
        decisionHandler(ok ? .grant : .deny)
    }

    // ---------------------------------------------------------------- menu actions

    @objc func reload(_ s: Any?) { if page == .error { retryLoad() } else { webView.reload() } }
    @objc func goBack(_ s: Any?) { webView.goBack() }
    @objc func goForward(_ s: Any?) { webView.goForward() }
    @objc func goHome(_ s: Any?) { showPanel(); show() }
    @objc func openSetup(_ s: Any?) { engine.offerUpdate(); showSetup(); show() }
    func openRoute(_ hash: String) { showPanel(env.serverURL("/#/" + hash)); show() }
    /// "Make a reel": the start page of the panel, with the focus in the topic field of its quick card.
    func makeReel() {
        show()
        let focus = "(function(){var l=document.querySelector('.logo');if(l)l.click();var n=0;(function t(){var f=document.getElementById('qm-topic');if(f){f.focus();f.scrollIntoView({block:'center'})}else if(n++<20)setTimeout(t,150)})()})()"
        if page == .panel, let u = webView.url, isServer(u) { webView.evaluateJavaScript(focus) }
        else { showPanel(); DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in self?.webView.evaluateJavaScript(focus) } }
    }
    @objc func zoomIn(_ s: Any?) { webView.pageZoom = min(2, webView.pageZoom + 0.1) }
    @objc func zoomOut(_ s: Any?) { webView.pageZoom = max(0.6, webView.pageZoom - 0.1) }
    @objc func zoomReset(_ s: Any?) { webView.pageZoom = 1 }
}
