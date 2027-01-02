import AppKit
import WebKit
import ServiceManagement
import Network
import UserNotifications
import CVRCore

final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate, UNUserNotificationCenterDelegate {
    let pathMonitor = NWPathMonitor()
    var online = true
    var watched: [String: Bool] = [:]          // id of a job that the agent runs -> it is a reel
    var sentNotifications: [String] = []
    var notificationRoutes: [String] = []      // the page that a click on each notification opens
    var dockPercent: Int?
    let env: AppEnvironment
    let log: AppLog
    let engine: SetupEngine
    var browser: Browser!
    var statusItem: NSStatusItem!
    var status = MacStatus(main: .notSetUp)
    var stateLine: NSMenuItem!
    var secondLine: NSMenuItem!
    var updateItem: NSMenuItem!
    var claudeItem: NSMenuItem!
    var loginItem: NSMenuItem!
    var timers: [Timer] = []
    var testEnv: [String: String] { env.hooks }      // empty in a release build and with the live hook
    var testDriver: TestDriver?

    init(env: AppEnvironment) {
        self.env = env
        log = AppLog(env.logFile)
        engine = SetupEngine(env: env, log: log)
        super.init()
    }

    static func resourcesDir() -> URL? {
        let fm = FileManager.default
        // a test build can use the pages of the source tree
        if AppEnvironment.testHooksCompiled, let e = ProcessInfo.processInfo.environment["CVR_APP_RESOURCES"], fm.fileExists(atPath: e + "/setup.html") { return URL(fileURLWithPath: e, isDirectory: true) }
        // The URL of a bundle is relative to the bundle. The pages need an absolute file URL (for a query, and for the checks of a path).
        if let r = Bundle.main.resourceURL?.appendingPathComponent("ui", isDirectory: true), fm.fileExists(atPath: r.appendingPathComponent("setup.html").path) {
            return URL(fileURLWithPath: r.path, isDirectory: true)
        }
        return nil
    }

    // The rule of this file: the main thread never waits. It copies engine.state, and it never reads a program, the
    // database or a lock that another thread holds during such work. test_freeze.py and long-run.py measure it.

    /// Runs `f` on the main thread, also inside an open menu, a message window or a quit that waits.
    static func onMain(_ f: @escaping () -> Void) {
        RunLoop.main.perform(inModes: [.common, .modalPanel, .eventTracking], block: f)
        CFRunLoopWakeUp(CFRunLoopGetMain())
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        guard let res = AppDelegate.resourcesDir() else { fputs("Create Viral Reels: the pages of the app are missing from the bundle\n", stderr); exit(2) }
        log.write("app: start \(appVersion)\(env.isLiveHook ? " (test mode: the live hook)" : env.isTestHome ? " (test home)" : "")")
        AgentDetector.mainThreadMustNotRead = true
        // The live test of a release measures the main thread too. A usual start has no watchdog.
        if env.isLiveHook { watchdog = MainThreadWatchdog(env.home.appendingPathComponent("app-watchdog.json")) }
        else if let f = testEnv["CVR_APP_WATCHDOG"] { watchdog = MainThreadWatchdog(URL(fileURLWithPath: f)) }
        buildMainMenu()
        browser = Browser(env: env, engine: engine, log: log, resources: res)
        browser.onStateChange = { [weak self] in self?.writeTestState() }
        engine.onChange = { [weak self] in AppDelegate.onMain { self?.browser.setupChanged(); self?.applyState() } }
        engine.onRefresh = { [weak self] in AppDelegate.onMain { self?.browser.setupRefreshed(); self?.applyState() } }
        buildStatusItem()
        engine.makeLink = { [weak self] done in DispatchQueue.main.async { if let b = self?.browser { b.makeLink(done) } else { done(nil) } } }
        engine.refresh { [weak self] in AppDelegate.onMain { self?.firstPage() } }

        // `kill <pid>` is a normal quit: the setup state is saved and the installer stops.
        signal(SIGTERM, SIG_IGN)
        let src = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .global())
        src.setEventHandler { AppDelegate.onMain { NSApp.terminate(nil) } }
        src.resume(); sigSource = src
    }
    var sigSource: DispatchSourceSignal?
    var watchdog: MainThreadWatchdog?

    /// The app starts with the panel, and then the server says that it does not know this Mac: the setup has the button for it.
    /// Only in the first 20 seconds: later the user can be in the middle of something, and the panel shows the button too.
    private var openedAt: Date?
    private func openAgain() {
        guard let t = openedAt, status.main == .connectAgain else { return }
        openedAt = nil
        if browser.page == .panel, Date().timeIntervalSince(t) < 20 { browser.showSetup() }
    }

    /// The state of this Mac is known: show the first page.
    private func firstPage() {

        // A Mac with a connected agent goes to the panel. A Mac without one starts with the setup.
        let snap = engine.state.snapshot
        log.write("app: agent on this Mac: installed=\(snap.agentInstalled) paired=\(snap.pairing.rawValue) launchAgent=\(snap.launchAgentInstalled) launchd=\(snap.launchd.rawValue)")
        let wantSetup = !snap.connected || snap.forgotten || testEnv["CVR_APP_START"] == "setup"
        if wantSetup { browser.showSetup() } else { browser.showPanel() }
        openedAt = Date()
        browser.show(activate: testEnv["CVR_APP_NO_ACTIVATE"] != "1")
        browser.probeAuth()
        engine.takeLink()
        engine.refreshManifest()
        timers.append(Timer.scheduledTimer(withTimeInterval: 3, repeats: true) { [weak self] _ in self?.refreshStatus() })
        // The network came back, or the Mac woke up: the app recovers without a click.
        pathMonitor.pathUpdateHandler = { [weak self] p in let now = p.status == .satisfied; DispatchQueue.main.async { self?.networkChanged(now) } }
        pathMonitor.start(queue: DispatchQueue(label: "cvr.net"))
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { [weak self] _ in
            self?.log.write("app: the Mac woke up"); self?.browser.recover(); self?.engine.networkBack(); self?.refreshStatus()
        }
        if canNotify { UNUserNotificationCenter.current().delegate = self }
        timers.append(Timer.scheduledTimer(withTimeInterval: 6 * 3600, repeats: true) { [weak self] _ in self?.engine.refreshManifest() })
        applyState()
        refreshStatus()
        if env.isTestHome { testDriver = TestDriver(app: self) }
    }

    /// The install line of a link opens an app that runs already: show the setup, which starts by itself.
    func applicationDidBecomeActive(_ n: Notification) { takeLink() }
    private func takeLink() {
        guard FileManager.default.fileExists(atPath: env.linkFile.path) else { return }
        engine.takeLink()
        browser?.showSetup()        // a Mac that is connected says so there
    }

    func networkChanged(_ now: Bool) {
        let was = online
        online = now
        if now && !was { log.write("app: the network is back"); browser.recover(); engine.networkBack() }
        writeTestState()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool { takeLink(); browser.show(); return true }

    /// Quit stops only what the app itself runs (a setup step). The agent is a LaunchAgent of the user: it continues.
    /// The engine stops on its own queue and the main thread does not wait for it. After 5 seconds the app quits in any case.
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if quitting { return .terminateLater }
        quitting = true
        timers.forEach { $0.invalidate() }
        browser?.saveFrame()
        var replied = false
        let reply = { if !replied { replied = true; NSApp.reply(toApplicationShouldTerminate: true) } }
        let log = self.log
        engine.stop {
            log.write("app: quit (the agent is not stopped)")
            log.flush()
            AppDelegate.onMain(reply)
        }
        DispatchQueue.global().asyncAfter(deadline: .now() + 5) { AppDelegate.onMain(reply) }
        return .terminateLater
    }
    private var quitting = false

    // ---------------------------------------------------------------- menu bar item

    func buildStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let b = statusItem.button {
            let img = NSImage(systemSymbolName: "play.rectangle.fill", accessibilityDescription: "Create Viral Reels")
            img?.isTemplate = true
            b.image = img
            if img == nil { b.title = "CVR" }
        }
        let m = NSMenu(); m.delegate = self; m.autoenablesItems = false
        stateLine = NSMenuItem(title: "…", action: nil, keyEquivalent: ""); stateLine.isEnabled = false
        m.addItem(stateLine)
        secondLine = NSMenuItem(title: "", action: nil, keyEquivalent: ""); secondLine.isEnabled = false; secondLine.isHidden = true
        m.addItem(secondLine)
        if env.isLiveHook {
            // the user sees that a test drives this copy of the app
            let t = NSMenuItem(title: "Test mode: a test drives this app", action: nil, keyEquivalent: ""); t.isEnabled = false
            m.addItem(t)
        }
        m.addItem(.separator())
        m.addItem(item("Open Create Viral Reels", #selector(openMain)))
        m.addItem(item("Setup of this Mac…", #selector(openSetup)))
        claudeItem = item("Sign in to Claude…", #selector(openSetup)); claudeItem.isHidden = true
        m.addItem(claudeItem)
        updateItem = item("Update this Mac…", #selector(updateAgent)); updateItem.isHidden = true
        m.addItem(updateItem)
        m.addItem(.separator())
        loginItem = item("Start at login", #selector(toggleLogin))
        m.addItem(loginItem)
        m.addItem(.separator())
        m.addItem(item("Quit Create Viral Reels", #selector(quit)))
        statusItem.menu = m
    }

    func item(_ title: String, _ sel: Selector) -> NSMenuItem { let i = NSMenuItem(title: title, action: sel, keyEquivalent: ""); i.target = self; return i }

    func menuWillOpen(_ menu: NSMenu) { refreshStatus() }

    /// Reads this Mac again in the background. The menu, the Dock and the page change when the new state is ready.
    func refreshStatus(then: (() -> Void)? = nil) {
        readLogin()
        if let then { engine.refresh { [weak self] in AppDelegate.onMain { self?.applyState(); then() } } } else { engine.refresh() }
    }

    /// Shows the state that is ready now. It only copies values.
    func applyState() {
        guard !quitting else { return }
        let s = engine.state, snap = s.snapshot, st = s.status
        let changed = st != status
        status = st
        browser?.macInfo = (st.panelState, snap.agentId, st.updateWaits)
        browser?.tellPanel()
        watchJobs(snap)        // the Dock changes in the same step as the menu, before a page or a test reads the state
        stateLine?.title = st.title
        statusItem?.button?.toolTip = "Create Viral Reels: \(st.title)" + (st.secondLine.map { ". \($0)" } ?? "")
        secondLine?.title = st.secondLine ?? ""
        secondLine?.isHidden = st.secondLine == nil
        updateItem?.isHidden = !st.offersUpdate
        claudeItem?.isHidden = !s.view.claudeOut
        loginItem?.state = loginOn ? .on : .off
        openAgain()
        if changed { browser?.setupChanged() }      // the setup page shows the same state
        writeTestState()
    }

    // ---------------------------------------------------------------- Dock progress and "Your reel is ready"

    /// A notification needs a real app bundle. A test home only writes down what it would send.
    var canNotify: Bool { !env.isTestHome && Bundle.main.bundleIdentifier != nil && Bundle.main.bundlePath.hasSuffix(".app") }

    func watchJobs(_ snap: AgentSnapshot) {
        // The Dock icon shows the percent of the reel that renders now.
        let pct = status.dockPercent
        if pct != dockPercent {
            dockPercent = pct
            if !env.isTestHome {
                let tile = NSApp.dockTile
                tile.contentView = pct.map { DockProgressView(percent: $0) }
                tile.display()
            }
        }
        // A reel job that the agent no longer runs, with the status "done": tell the user.
        let now = Dictionary(uniqueKeysWithValues: snap.jobs.filter { !$0.id.isEmpty }.map { ($0.id, $0.isReel) })
        for (id, reel) in watched where now[id] == nil && reel {
            engine.jobStatus(id) { [weak self] st in
                if st == "done" { AppDelegate.onMain { self?.notifyReelReady(job: id); self?.writeTestState() } }
            }
        }
        watched = now
    }

    /// The page of one job in the panel: its reel, with Open and Download. Only safe characters go into the address.
    static func jobRoute(_ id: String) -> String {
        id.range(of: "^[A-Za-z0-9_:.-]{1,80}$", options: .regularExpression) != nil ? "jobs/" + id : "jobs"
    }

    func notifyReelReady(job: String) {
        sentNotifications.append("Your reel is ready")
        notificationRoutes.append(AppDelegate.jobRoute(job))
        guard canNotify else { return }
        let c = UNUserNotificationCenter.current()
        c.requestAuthorization(options: [.alert, .sound]) { ok, _ in
            guard ok else { return }
            let n = UNMutableNotificationContent()
            n.title = "Your reel is ready"; n.body = "Click to open it in Create Viral Reels."; n.sound = .default
            n.userInfo = ["route": AppDelegate.jobRoute(job)]
            c.add(UNNotificationRequest(identifier: UUID().uuidString, content: n, trigger: nil))
        }
    }

    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        openNotification(r.notification.request.content.userInfo["route"] as? String ?? "jobs")
        done()
    }
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .sound])
    }

    /// A click on "Your reel is ready": the window comes to the front on the page of that reel.
    func openNotification(_ route: String) {
        if env.isTestHome { browser.showPanel(env.serverURL("/#/" + route)) } else { browser.openRoute(route) }
    }

    @objc func openMain() { browser.show() }
    @objc func openSetup() { browser.openSetup(nil) }
    @objc func quit() { NSApp.terminate(nil) }

    @objc func updateAgent() {
        let a = NSAlert()
        a.messageText = "Update this Mac?"
        a.informativeText = "The app gets the new tools. The Mac stays connected. A reel in work starts again after the update."
        a.addButton(withTitle: "Update now"); a.addButton(withTitle: "Later")
        if a.runModal() == .alertFirstButtonReturn { engine.updateAgent(); browser.openSetup(nil) }
    }

    // "Start at login" is the login item of macOS for this app (System Settings > General > Login Items).
    var loginMarker: URL { env.appDir.appendingPathComponent("login-item") }
    // macOS answers through another program, so the app asks away from the main thread and keeps the last answer.
    var loginOn = false
    private let loginQueue = DispatchQueue(label: "cvr.login")
    private var loginAsks = false
    func readLogin() {
        if env.isTestHome { loginOn = FileManager.default.fileExists(atPath: loginMarker.path); return }
        if loginAsks { return }
        loginAsks = true
        loginQueue.async { [weak self] in
            let on = SMAppService.mainApp.status == .enabled
            AppDelegate.onMain { self?.loginAsks = false; self?.loginOn = on; self?.loginItem?.state = on ? .on : .off }
        }
    }
    @objc func toggleLogin() {
        let on = !loginOn
        if env.isTestHome {
            // A test does not change the login items of the user.
            if on { try? FileManager.default.createDirectory(at: env.appDir, withIntermediateDirectories: true); FileManager.default.createFile(atPath: loginMarker.path, contents: nil) }
            else { try? FileManager.default.removeItem(at: loginMarker) }
        } else {
            loginQueue.async { [weak self] in
                do { if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() } }
                catch {
                    let why = error.localizedDescription
                    AppDelegate.onMain {
                        self?.log.write("login item: \(why)")
                        let a = NSAlert(); a.messageText = "macOS did not change the login item"
                        a.informativeText = "Open System Settings > General > Login Items, then add Create Viral Reels there."
                        a.runModal()
                    }
                }
            }
        }
        refreshStatus()
    }

    // ---------------------------------------------------------------- main menu

    func buildMainMenu() {
        let main = NSMenu()
        func sub(_ title: String, _ items: [NSMenuItem]) { let m = NSMenu(title: title); items.forEach { m.addItem($0) }; let i = NSMenuItem(); i.submenu = m; main.addItem(i) }
        func mi(_ t: String, _ a: Selector?, _ k: String = "", _ mods: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
            let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.keyEquivalentModifierMask = mods; i.target = target; return i
        }
        let b = BrowserProxy(self)
        proxy = b
        sub("Create Viral Reels", [
            mi("About Create Viral Reels", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(),
            mi("Settings…", #selector(BrowserProxy.settings), ",", target: b),
            mi("Setup of this Mac…", #selector(BrowserProxy.openSetup), "s", [.command, .shift], target: b), .separator(),
            mi("Hide Create Viral Reels", #selector(NSApplication.hide(_:)), "h"),
            mi("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            mi("Show All", #selector(NSApplication.unhideAllApplications(_:))), .separator(),
            mi("Quit Create Viral Reels", #selector(NSApplication.terminate(_:)), "q"),
        ])
        sub("File", [
            mi("Make a Reel", #selector(BrowserProxy.makeReel), "n", target: b),
            mi("Your Macs", #selector(BrowserProxy.macs), "", target: b), .separator(),
            mi("Close Window", #selector(NSWindow.performClose(_:)), "w"),
        ])
        sub("Edit", [
            mi("Undo", Selector(("undo:")), "z"), mi("Redo", Selector(("redo:")), "z", [.command, .shift]), .separator(),
            mi("Cut", #selector(NSText.cut(_:)), "x"), mi("Copy", #selector(NSText.copy(_:)), "c"), mi("Paste", #selector(NSText.paste(_:)), "v"),
            mi("Paste and Match Style", #selector(NSTextView.pasteAsPlainText(_:)), "v", [.command, .option, .shift]),
            mi("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])
        sub("View", [
            mi("Reload", #selector(BrowserProxy.reload), "r", target: b),
            mi("Back", #selector(BrowserProxy.back), "[", target: b), mi("Forward", #selector(BrowserProxy.forward), "]", target: b),
            mi("Home", #selector(BrowserProxy.home), "h", [.command, .shift], target: b), .separator(),
            mi("Actual Size", #selector(BrowserProxy.zoomReset), "0", target: b), mi("Zoom In", #selector(BrowserProxy.zoomIn), "+", target: b), mi("Zoom Out", #selector(BrowserProxy.zoomOut), "-", target: b), .separator(),
            mi("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        sub("Window", [
            mi("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), mi("Zoom", #selector(NSWindow.performZoom(_:))),
            .separator(),
            mi("Create Viral Reels", #selector(BrowserProxy.front), "1", target: b),
        ])
        NSApp.mainMenu = main
    }
    var proxy: BrowserProxy?

    // ---------------------------------------------------------------- state file of a test home

    /// A test home gets "app-state.json": what the window and the menu bar item show now. A real home never gets it.
    func writeTestState() {
        guard env.isTestHome, let browser else { return }
        let st: [String: Any] = [
            "pid": ProcessInfo.processInfo.processIdentifier, "version": appVersion, "page": browser.page.rawValue,
            "url": browser.webView.url?.absoluteString ?? "", "title": browser.window.title,
            "menu": status.title, "menuItems": statusItem?.menu?.items.filter { !$0.isSeparatorItem && !$0.isHidden }.map { $0.title } ?? [],
            "startAtLogin": loginOn, "downloads": browser.savedDownloads, "filePanels": browser.filePanels,
            "externalOpens": browser.externalOpens, "refused": browser.refused, "userAgent": browser.webView.value(forKey: "userAgent") as? String ?? "",
            "mac": ["state": browser.macInfo.state, "agentId": browser.macInfo.agentId, "update": browser.macInfo.update] as [String: Any],
            "setup": engine.viewJSON(), "at": Date().timeIntervalSince1970,
            "notificationRoutes": notificationRoutes,
            "frame": [browser.window.frame.origin.x, browser.window.frame.origin.y, browser.window.frame.size.width, browser.window.frame.size.height],
            "dock": dockPercent.map { ["percent": $0] as Any } ?? NSNull(), "notifications": sentNotifications,
            "reloads": browser.reloads, "online": online, "agentJobs": watched.count,
            "mainMenu": (NSApp.mainMenu?.items ?? []).flatMap { top in (top.submenu?.items ?? []).filter { !$0.isSeparatorItem }.map { "\(top.submenu?.title ?? "")>\($0.title)|\($0.keyEquivalentModifierMask.contains(.shift) ? "shift+" : "")\($0.keyEquivalent)" } },
        ]
        guard let d = try? JSONSerialization.data(withJSONObject: st, options: [.prettyPrinted, .sortedKeys]) else { return }
        try? d.write(to: env.home.appendingPathComponent("app-state.json"), options: .atomic)
    }
}

/// Menu items call the browser through this object (the browser is made after the menu).
final class BrowserProxy: NSObject {
    unowned let app: AppDelegate
    init(_ a: AppDelegate) { app = a }
    @objc func openSetup() { app.browser.openSetup(nil) }
    @objc func reload() { app.browser.reload(nil) }
    @objc func back() { app.browser.goBack(nil) }
    @objc func forward() { app.browser.goForward(nil) }
    @objc func home() { app.browser.goHome(nil) }
    @objc func zoomIn() { app.browser.zoomIn(nil) }
    @objc func zoomOut() { app.browser.zoomOut(nil) }
    @objc func zoomReset() { app.browser.zoomReset(nil) }
    @objc func front() { app.browser.show() }
    @objc func makeReel() { app.browser.makeReel() }
    @objc func settings() { app.browser.openRoute("settings") }
    @objc func macs() { app.browser.openRoute("agents") }
}

/// For automatic tests only, and only in a test home (CVR_APP_HOME). A test writes "<home>/test-cmd.js".
/// The app runs it in the page and writes the answer to "<home>/test-result.json".
/// A line that starts with "#native:" is a command for the app: setup | home | reload | menu | login | snapshot <path> | quit.
final class TestDriver {
    unowned let app: AppDelegate
    var timer: Timer?
    init(app: AppDelegate) {
        self.app = app
        timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in self?.poll() }
    }

    func answer(_ o: [String: Any]) {
        let d = (try? JSONSerialization.data(withJSONObject: o, options: [.fragmentsAllowed])) ?? Data("{}".utf8)
        try? d.write(to: app.env.home.appendingPathComponent("test-result.json"), options: .atomic)
    }

    func poll() {
        let f = app.env.home.appendingPathComponent("test-cmd.js")
        guard let cmd = try? String(contentsOf: f, encoding: .utf8) else { return }
        try? FileManager.default.removeItem(at: f)
        if cmd.hasPrefix("#native:") {
            let parts = cmd.dropFirst(8).trimmingCharacters(in: .whitespacesAndNewlines).split(separator: " ", maxSplits: 1).map(String.init)
            switch parts.first ?? "" {
            case "setup": app.browser.showSetup()
            case "home": app.browser.showPanel()
            case "reload": app.browser.reload(nil)
            case "menu": app.refreshStatus { self.answer(["ok": true]) }; return
            case "network":
                // For 15 seconds: the network path changes one time in each run of launchctl (the file "launchctl-runs").
                let mark = app.env.home.appendingPathComponent("launchctl-runs").path
                Thread.detachNewThread {
                    let end = Date().addingTimeInterval(15); var was = false
                    while Date() < end {
                        let runs = FileManager.default.fileExists(atPath: mark)
                        if runs && !was { DispatchQueue.main.async { [weak self] in self?.app.networkChanged(true) } }
                        was = runs; Thread.sleep(forTimeInterval: 0.01)
                    }
                }
            case "openmenu":
                // "real": the menu is on the screen for 0.4 seconds. Else only the main loop of an open menu runs, for 1.5 seconds.
                if let m = app.statusItem.menu {
                    let real = parts.count > 1
                    AppDelegate.onMain {
                        if real {
                            let t = Timer(timeInterval: 0.4, repeats: false) { _ in m.cancelTracking() }
                            RunLoop.main.add(t, forMode: .common)
                            m.popUp(positioning: nil, at: NSPoint(x: 200, y: 200), in: nil)
                        } else {
                            self.app.menuWillOpen(m)
                            let end = Date().addingTimeInterval(1.5)
                            while Date() < end { RunLoop.main.run(mode: .eventTracking, before: Date().addingTimeInterval(0.05)) }
                        }
                    }
                }
            case "closewindow": app.browser.window.performClose(nil)
            case "openwindow": app.browser.show(activate: false)
            case "wake": NSWorkspace.shared.notificationCenter.post(name: NSWorkspace.didWakeNotification, object: nil)
            case "makereel": app.browser.makeReel()
            case "settings": app.browser.openRoute("settings")
            case "recover": app.browser.recover()
            case "back": app.browser.goBack(nil)
            case "forward": app.browser.goForward(nil)
            case "clicknotification": if let r = app.notificationRoutes.last { app.openNotification(r) }
            case "frame":
                let n = (parts.count > 1 ? parts[1] : "").split(separator: " ").compactMap { Double($0) }
                if n.count == 4 { app.browser.window.setFrame(NSRect(x: n[0], y: n[1], width: n[2], height: n[3]), display: true); app.browser.saveFrame() }
            case "checkversion": app.browser.checkPanelVersion()
            case "login": app.toggleLogin()
            case "quit": answer(["ok": true]); NSApp.terminate(nil); return
            case "snapshot":
                app.browser.webView.takeSnapshot(with: nil) { img, _ in
                    if let img, let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff), let png = rep.representation(using: .png, properties: [:]), parts.count > 1 {
                        try? png.write(to: URL(fileURLWithPath: parts[1])); self.answer(["ok": true])
                    } else { self.answer(["ok": false]) }
                }
                return
            default: answer(["ok": false, "error": "unknown native command"]); return
            }
            app.writeTestState()
            answer(["ok": true])
            return
        }
        // evaluateJavaScript runs with a user gesture, so a click on a file input or a download link works as for a person.
        app.browser.webView.evaluateJavaScript("(function(){\(cmd)\n})()") { v, e in
            if let e { self.answer(["ok": false, "error": "\(e)"]) }
            else { self.answer(["ok": true, "value": v ?? NSNull()]) }
        }
    }
}

/// The app icon with a progress bar, for the Dock, while a reel renders.
final class DockProgressView: NSView {
    let percent: Int
    init(percent: Int) { self.percent = percent; super.init(frame: NSRect(x: 0, y: 0, width: 128, height: 128)) }
    required init?(coder: NSCoder) { fatalError() }
    override func draw(_ r: NSRect) {
        NSApp.applicationIconImage.draw(in: bounds)
        let track = NSRect(x: 14, y: 10, width: bounds.width - 28, height: 12)
        NSColor(white: 0, alpha: 0.55).setFill(); NSBezierPath(roundedRect: track, xRadius: 6, yRadius: 6).fill()
        var fill = track.insetBy(dx: 2, dy: 2); fill.size.width *= CGFloat(percent) / 100
        NSColor.white.setFill(); NSBezierPath(roundedRect: fill, xRadius: 4, yRadius: 4).fill()
    }
}
