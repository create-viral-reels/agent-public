import Foundation

/// Does the setup steps. It uses the same installer as the Terminal command: it downloads the bundle that the server
/// serves for /install.sh, unpacks it to the same folder and runs the same agent/setup.sh commands.
/// It never starts a step by itself for a Mac that already has a connected agent.
///
/// Threads: `q` owns all values below and does the reads of this Mac (files, the database, launchctl). `io` unpacks the
/// bundle. The main thread never waits for one of them: it copies `state`, and it gets a call when a new state is ready.
public final class SetupEngine {
    public let env: AppEnvironment
    public let log: AppLog
    public var detector: AgentDetector
    /// Called after each change, on the queue of the engine.
    public var onChange: (() -> Void)?

    private let q = DispatchQueue(label: "cvr.setup")
    private let io = DispatchQueue(label: "cvr.setup.io")
    private let box: StateBox<EngineState>
    private let refreshWaits = StateBox(false)
    private var tar: Process?            // the unpack that runs now (only on `q`)
    private var persisted: PersistedSetup
    private var interrupted: StepID?
    private var runtime: StepRuntime?
    private var signedIn: Bool?
    private var userEmail = ""
    private var pairing: (code: String, url: String)?
    private var manifest: Manifest?
    private var runner: ScriptRunner?
    private var downloader: FileDownloader?
    private var tracker: InstallTracker?
    private var startedAt = Date()
    private var ticker: DispatchSourceTimer?
    private var bundleShare = 0.0        // the part of the tools step that is the bundle download (0…1)
    private var stopping = false
    // The page shows the highest percent of the step (StepRuntime.fraction). `real` is what this run did or found done.
    private var real = 0.0, realBase = 0.0
    private var before = SavedProgress()       // how far an earlier run of this step came
    private var again = ""                     // the label of the part that loads a second time now

    public init(env: AppEnvironment, log: AppLog) {
        self.env = env; self.log = log
        detector = AgentDetector(env: env)
        persisted = PersistedSetup.load(env.stateFile)
        // Nothing is read here: the first refresh() reads this Mac.
        let v = SetupModel.compute(snapshot: AgentSnapshot(), signedIn: nil, persisted: persisted, runtime: nil, interrupted: persisted.running)
        box = StateBox(EngineState(view: v, json: SetupEngine.json(v, env: env, signedIn: nil, email: "", busy: false, pairing: nil)))
        if let r = persisted.running { interrupted = r; persisted.running = nil; persisted.save(env.stateFile) }
    }

    // ---------------------------------------------------------------- reading

    public func setAuth(_ ok: Bool?, email: String = "") { q.async { if self.signedIn != ok || self.userEmail != email { self.signedIn = ok; self.userEmail = email; self.changed() } } }

    /// The last state that is ready. It is only a copy, so the main thread can ask at any time.
    public var state: EngineState { box.get() }
    public func view() -> SetupView { state.view }
    public var isBusy: Bool { state.busy }

    private func computeView(_ s: AgentSnapshot? = nil) -> SetupView {
        SetupModel.compute(snapshot: s ?? look(), signedIn: signedIn, persisted: persisted, runtime: runtime, interrupted: interrupted)
    }

    /// Reads this Mac again, away from the caller. `done` runs on the queue of the engine when `state` is new.
    /// Without `done`, a refresh that already waits is enough.
    public func refresh(_ done: (() -> Void)? = nil) {
        if done == nil, refreshWaits.swap(true) { return }
        q.async { if done == nil { self.refreshWaits.set(false) }; self.publish(); if let done { done() } else { self.onRefresh?() }; if self.box.get().view.next == .claude { self.goOn() } }
    }
    /// Called after a refresh without `done`, on the queue of the engine.
    public var onRefresh: (() -> Void)?

    /// Makes the new state from ONE read of this Mac, so all its parts agree.
    private func publish() {
        dispatchPrecondition(condition: .onQueue(q))
        let s = look(), v = computeView(s)
        askIfSilent(s)
        let st = AgentDetector.status(s, serverBundleVersion: manifest?.bundleVersion, setupRuns: runtime != nil)
        let offer = runtime == nil && !updateDismissed && !env.isLiveHook && st.offersUpdate
        var o = SetupEngine.json(v, env: env, signedIn: signedIn, email: userEmail, busy: runtime != nil, pairing: pairing, update: offer, linked: persisted.linked == true)
        // An update that stopped: the tools of the Mac still work, so the step is "Done". The update message says why.
        o["updateError"] = persisted.errors[StepID.tools.rawValue] as Any? ?? NSNull()
        o["mac"] = ["state": st.key, "title": st.title, "second": st.secondLine ?? ""]
        o["removed"] = s.revoked
        o["again"] = s.connected && s.forgotten
        if let r = runtime, var list = o["steps"] as? [[String: Any]], let i = list.firstIndex(where: { $0["id"] as? String == r.step.rawValue }) { list[i]["run"] = SetupEngine.runJSON(r); o["steps"] = list }
        if let e = o["steps"] as? [[String: Any]], let f = e.first(where: { $0["kind"] as? String == StopKind.disk.rawValue }), let id = StepID(rawValue: f["id"] as? String ?? "") {
            let need = spaceNeeded(id), free = freeDisk()
            o["disk"] = ["free": Double(free) / 1e9, "need": Double(need) / 1e9]
        }
        // The user removed this Mac, or the server does not know it: the link of that time is over, so the usual way is open.
        if s.revoked || s.forgotten, runtime == nil, persisted.linked == true, LinkCode.read(env.linkFile) == nil { persisted.linked = nil; save(); q.async { self.changed() } }
        box.set(EngineState(snapshot: s, status: st, view: v, json: o, manifest: manifest, busy: runtime != nil))
    }

    /// The status of one job, from the database of the agent. `done` runs on the queue of the engine.
    public func jobStatus(_ id: String, _ done: @escaping (String?) -> Void) { q.async { done(self.detector.jobStatus(id)) } }

    /// For the unit tests: waits until all work that was asked before is done. Not for the main thread of the app.
    func settle() { q.sync { publish() } }

    /// The state that the setup page shows, as JSON-ready values.
    public func viewJSON() -> [String: Any] { state.json }

    /// One read of the version that the server has now (for --self-check, which has no window and no engine).
    public static func serverBundleVersion(_ env: AppEnvironment, timeout: TimeInterval = 6) -> String? {
        let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = timeout
        let done = DispatchSemaphore(value: 0); var v: String?
        URLSession(configuration: c).dataTask(with: env.serverURL("/install/manifest.json")) { d, resp, _ in
            if let d, (resp as? HTTPURLResponse)?.statusCode == 200 { v = Manifest.parse(json: d)?.bundleVersion }
            done.signal()
        }.resume()
        return done.wait(timeout: .now() + timeout + 1) == .success ? v : nil
    }

    // The update question of the setup page: the server has a newer agent than this Mac ("Needs update").
    // "Later" hides it until the user opens the setup again from the panel or from the menu.
    private var updateDismissed = false
    public func offerUpdate() { q.async { if self.updateDismissed { self.updateDismissed = false; self.changed() } } }
    public func dismissUpdate() { q.async { self.updateDismissed = true; self.changed() } }

    public static func json(_ v: SetupView, env: AppEnvironment, signedIn: Bool?, email: String, busy: Bool, pairing: (code: String, url: String)?, update: Bool = false, linked: Bool = false) -> [String: Any] {
        var o: [String: Any] = [
            "update": update,
            "appVersion": appVersion, "server": env.serverOrigin, "overallPercent": v.overallPercent,
            "complete": v.complete, "existingAgent": v.existingAgent, "busy": busy,
            "signedIn": signedIn as Any? ?? NSNull(), "email": email, "linked": linked, "downloadPercent": SetupModel.downloadPercent(v), "claudeOut": v.claudeOut,
            "steps": v.steps.map { s -> [String: Any] in
                ["id": s.id.rawValue, "title": s.title, "status": s.status.rawValue, "percent": s.percent, "detail": s.detail,
                 "error": s.error as Any? ?? NSNull(), "size": s.size as Any? ?? NSNull(), "optional": s.optional,
                 "enabled": s.enabled, "interrupted": s.interrupted, "kind": s.kind as Any? ?? NSNull()]
            },
        ]
        o["next"] = v.next?.rawValue ?? NSNull()
        if let p = pairing { o["pairing"] = ["code": p.code, "url": p.url] } else { o["pairing"] = NSNull() }
        return o
    }

    /// The numbers of the step that runs. The page makes its words from them (English or Hindi).
    public static func runJSON(_ r: StepRuntime) -> [String: Any] {
        ["label": r.label.isEmpty ? r.activity : r.label, "done": r.bytesDone as Any? ?? NSNull(), "total": r.bytesTotal as Any? ?? NSNull(),
         "left": r.sizeLeft as Any? ?? NSNull(), "eta": r.etaSeconds as Any? ?? NSNull()]
    }

    private func changed() { publish(); onChange?() }
    private func save() { persisted.save(env.stateFile) }

    // ---------------------------------------------------------------- actions

    /// Starts a step that the user asked for. Does nothing when another step runs.
    public func start(_ step: StepID) {
        q.async {
            // The user closed the page of Claude: the button opens it again.
            if step == .claude, self.runtime?.step == .claude, !self.stopping, !self.redo { self.redo = true; self.runner?.terminate(); return }
            guard self.runtime == nil, !self.stopping else { return }
            let v = self.computeView()
            guard let s = v.steps.first(where: { $0.id == step }), s.enabled, [.tools, .connect, .voice, .claude].contains(step) else { return }
            self.begin(step)
        }
    }

    private var redo = false

    /// Continues the step that ran when the app closed. Returns immediately.
    public func resumeIfInterrupted() {
        q.async {
            guard self.runtime == nil else { return }
            guard let step = self.interrupted else { self.goOn(atStart: true); return }
            let v = self.computeView()
            // The Claude sign-in opens a browser: only the user starts it.
            if step != .claude, let s = v.steps.first(where: { $0.id == step }), s.enabled { self.log.write("setup: continue \(step.rawValue) after a restart"); self.begin(step) }
            else { self.interrupted = nil; self.changed(); self.goOn(atStart: true) }
        }
    }

    /// The install line of a link left its code (install-app.sh): the setup starts by itself, with no sign-in and no approval.
    /// Called at the start of the app and each time the user opens it.
    public func takeLink() {
        q.async {
            guard self.runtime == nil, !self.stopping, LinkCode.read(self.env.linkFile) != nil else { return }
            let s = self.look()
            guard s.paired else { self.useLink(); return }
            // This Mac has a pairing. Only when the server says now that it does not know it, the link makes a new one.
            self.askServer { unknown in
                guard self.runtime == nil, !self.stopping, LinkCode.read(self.env.linkFile) != nil else { return }
                if unknown == true { self.useLink() }
                else if unknown == false || s.contactAt.map({ Date().timeIntervalSince($0) < 120 }) == true { LinkCode.drop(self.env.linkFile); self.log.write("setup: a link came, but this Mac is connected") }
                else { self.log.write("setup: a link came, but the server gave no clear answer. The connection of this Mac stays") }
            }
        }
    }

    private func useLink() {
        log.write("setup: a link from the phone starts the setup")
        persisted.linked = true; save()
        begin(.connect)
    }

    // ---- does the server know this Mac?

    /// The last clear answer of the server about the agent `id` of this Mac.
    private var answer: (id: String, unknown: Bool, at: Date)?
    private var asks: [(Bool?) -> Void]?
    private var askedServerAt = Date.distantPast
    /// Seconds between two questions while this Mac has no contact with the server. A test makes it shorter.
    var askEvery: TimeInterval = 60

    /// One read of this Mac, with the answer of the server. The newest word counts: the agent or the server.
    private func look() -> AgentSnapshot {
        var s = detector.snapshot()
        if let a = answer, a.id == s.agentId, a.at > s.unknownAt ?? .distantPast { s.forgotten = a.unknown && a.at > s.contactAt ?? .distantPast }
        return s
    }

    /// No contact for 2 minutes: the internet, a stopped agent, or a server that does not know this Mac? Only the server can tell.
    private func askIfSilent(_ s: AgentSnapshot) {
        guard s.connected, !stopping, runtime == nil, asks == nil, Date().timeIntervalSince(s.contactAt ?? .distantPast) > 120,
              Date().timeIntervalSince(askedServerAt) > askEvery else { return }
        askServer { _ in }
    }

    /// true: the server has no Mac with this id. false: it has. nil: no clear answer, which changes nothing. On `q`.
    private func askServer(_ done: @escaping (Bool?) -> Void) {
        if asks != nil { asks!.append(done); return }
        let s = detector.snapshot()
        guard let r = SetupEngine.question(env, s) else { done(nil); return }
        asks = [done]; askedServerAt = Date()
        let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 15
        URLSession(configuration: c).dataTask(with: r) { d, resp, _ in
            let u = SetupEngine.readAnswer(d, resp)
            self.q.async {
                let waiting = self.asks ?? []; self.asks = nil
                if let u {
                    if u, self.answer?.unknown != true || self.answer?.id != s.agentId { self.log.write("setup: the server does not know this Mac") }
                    self.answer = (s.agentId, u, Date())
                }
                waiting.forEach { $0(u) }
                self.changed()
            }
        }.resume()
    }

    /// The question has the id of this Mac and no key: the app does not have the keys of the agent, and the server looks for
    /// the id first. Thus `agent_auth` says that the id is there. setup.sh asks again with the keys before it changes a pairing.
    static func question(_ env: AppEnvironment, _ s: AgentSnapshot) -> URLRequest? {
        var at = s.serverURL ?? ""; while at.hasSuffix("/") { at.removeLast() }
        guard s.paired, UUID(uuidString: s.agentId) != nil, at == env.serverOrigin else { return nil }
        var r = URLRequest(url: env.serverURL("/api/agent/v1/known")); r.cachePolicy = .reloadIgnoringLocalCacheData
        r.setValue("Bearer rc_at_none", forHTTPHeaderField: "Authorization"); r.setValue(s.agentId, forHTTPHeaderField: "X-RC-Agent")
        r.setValue(String(Int(Date().timeIntervalSince1970)), forHTTPHeaderField: "X-RC-Ts")
        r.setValue(String(repeating: "0", count: 32), forHTTPHeaderField: "X-RC-Nonce"); r.setValue("none", forHTTPHeaderField: "X-RC-Sig")
        return r
    }
    static func readAnswer(_ d: Data?, _ resp: URLResponse?) -> Bool? {
        guard (resp as? HTTPURLResponse)?.statusCode == 401, let d, let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let t = (o["error"] as? [String: Any])?["type"] as? String else { return nil }
        return t == "agent_unknown" ? true : t == "agent_auth" ? false : nil
    }
    /// The same question for --self-check, which has no window and no engine. Not for a Mac with a contact in the last 2 minutes.
    public static func addServerAnswer(_ env: AppEnvironment, _ s: inout AgentSnapshot) {
        guard Date().timeIntervalSince(s.contactAt ?? .distantPast) > 120, let r = question(env, s) else { return }
        let done = DispatchSemaphore(value: 0); var u: Bool?
        URLSession(configuration: .ephemeral).dataTask(with: r) { d, resp, _ in u = readAnswer(d, resp); done.signal() }.resume()
        if done.wait(timeout: .now() + 8) == .success, let u { s.forgotten = u }
    }

    // ---- the button "Connect this Mac"

    /// The user is signed in in the window: the app asks the server for a one-time code with that sign-in, so the user types and
    /// approves nothing. nil (an older server, or a user who cannot add a Mac): the way with the code to approve.
    public var makeLink: ((@escaping (String?) -> Void) -> Void)?
    private var buttonCode: String?
    private var askedCode = false
    private var replaces: String?        // the agent id that this connection replaces

    /// After a link the next step starts by itself. The Claude sign-in waits for the user.
    private func goOn(atStart: Bool = false) {
        guard persisted.linked == true, runtime == nil, !stopping, !updating else { return }
        let s = look(), v = computeView(s)
        guard let n = v.next, let st = v.steps.first(where: { $0.id == n }), st.enabled else { return }
        if [.tools, .voice].contains(n), st.status == .pending || (atStart && retries(n)) { begin(n) }
        else if n == .connect, atStart, retries(n) { begin(n) }
        else if n == .claude, st.status == .pending, s.claudeSignedIn == true, s.claudeAt > askedAt { askedAt = s.claudeAt; begin(.claude) }   // signed in on the phone: only the question to Claude is open
    }
    private var askedAt = 0.0

    // ---- after a link, a download that stopped goes on by itself

    private func retries(_ step: StepID) -> Bool { persisted.errors[step.rawValue] != nil && (persisted.kinds?[step.rawValue].flatMap(StopKind.init)?.retries ?? false) }
    /// Seconds until the next try by itself. A test makes it shorter.
    var retryEvery: TimeInterval = 15
    private var tries: [StepID: Int] = [:]
    private var retryTimer: DispatchSourceTimer?
    private func retryLater(_ step: StepID) {
        guard persisted.linked == true, !stopping, retries(step) else { return }
        let t = DispatchSource.makeTimerSource(queue: q)
        t.schedule(deadline: .now() + retryEvery)
        t.setEventHandler { [weak self] in self?.retryNow() }
        retryTimer?.cancel(); retryTimer = t; t.resume()
    }
    private func retryNow() {
        guard persisted.linked == true, runtime == nil, !stopping, let n = computeView().next, retries(n) else { return }
        // Still no space: the page shows the new numbers, and no step starts.
        if persisted.kinds?[n.rawValue] == StopKind.disk.rawValue, freeDisk() < spaceNeeded(n) { changed(); retryLater(n); return }
        begin(n)
    }
    /// The network came back, or the Mac woke up.
    public func networkBack() { q.async { self.retryNow() } }

    // ---- free space

    /// Free bytes of the disk of the home folder. A test home gives its own number (GB) in "fake-free-gb".
    func freeDisk() -> Int64 {
        if env.isTestHome, !env.isLiveHook {
            guard let t = try? String(contentsOf: env.home.appendingPathComponent("fake-free-gb"), encoding: .utf8), let g = Double(t.trimmingCharacters(in: .whitespacesAndNewlines)) else { return 100_000_000_000 }
            return Int64(g * 1e9)
        }
        let a = try? FileManager.default.attributesOfFileSystem(forPath: env.home.path)
        return (a?[.systemFreeSize] as? NSNumber)?.int64Value ?? .max
    }
    /// What a step still needs: the part that is on this Mac already is not counted again.
    func spaceNeeded(_ step: StepID) -> Int64 {
        let f = min(1, persisted.progress?[step.rawValue]?.fraction ?? 0)
        switch step {
        case .tools: return InstallSizes.freeSpace - Int64(Double(InstallSizes.toolsOnDisk) * f)
        case .voice: return InstallSizes.voiceSpace - Int64(Double(InstallSizes.voice) * f)
        default: return 0
        }
    }

    public func skipVoice() { q.async { guard self.runtime?.step != .voice else { return }; self.persisted.voiceSkipped = true; self.persisted.errors[StepID.voice.rawValue] = nil; self.save(); self.changed(); self.goOn() } }
    public func markFinished() { q.async { if !self.persisted.finishedOnce { self.persisted.finishedOnce = true; self.save() } } }

    /// The user asked for an update of an agent that is already on this Mac: the same two commands as the Terminal command.
    public func updateAgent() {
        q.async {
            guard self.runtime == nil, !self.stopping, case let s = self.look(), s.connected, !s.forgotten else { return }
            self.log.write("setup: update of the agent asked by the user")
            self.updating = true
            self.begin(.tools)   // a new bundle when the server has one, then install and reelcreator-install
        }
    }
    private var updating = false

    /// Stops the step that runs (the app quits). The step continues at the next start.
    /// `done` runs on a queue of the engine when the state is on disk and no unpack is in the middle.
    public func stop(_ done: @escaping () -> Void) {
        q.async {
            self.stopping = true
            self.keepProgress(force: true)
            self.ticker?.cancel(); self.ticker = nil
            self.downloader?.cancel()
            self.runner?.terminate()
            if let t = self.tar, t.isRunning { t.terminate() }
            self.io.async { done() }
        }
    }

    public func refreshManifest(_ done: ((Manifest?) -> Void)? = nil) {
        fetchManifest { m in self.q.async { if let m { self.manifest = m }; done?(m); self.changed() } }
    }

    // ---------------------------------------------------------------- one step

    private func begin(_ step: StepID) {
        // The live hook drives the app on the real home of the user: no download and no installer, so the agent stays as it is.
        if env.isLiveHook { updating = false; log.write("setup: the live hook does not start \(step.rawValue)"); return }
        interrupted = nil
        retryTimer?.cancel(); retryTimer = nil
        if !updating, [.tools, .voice].contains(step), freeDisk() < spaceNeeded(step) {
            persisted.errors[step.rawValue] = "This Mac has not enough free space. Remove some files, then try again."
            persisted.kinds = (persisted.kinds ?? [:]).merging([step.rawValue: StopKind.disk.rawValue]) { _, n in n }
            save(); log.write("setup: \(step.rawValue) waits for free space"); changed(); retryLater(step); return
        }
        before = persisted.progress?[step.rawValue] ?? SavedProgress()
        real = 0; realBase = 0; again = ""
        runtime = StepRuntime(step: step)
        runtime?.fraction = min(1, max(0, before.fraction))
        persisted.running = step
        persisted.errors[step.rawValue] = nil
        if step == .voice { persisted.voiceSkipped = false }
        replaces = nil; buttonCode = nil; askedCode = false
        if step == .connect { let s = look(); if s.forgotten { replaces = s.agentId } }
        // A Mac that connects again keeps its Claude sign-in, so it has no new Claude step.
        if (step == .connect && replaces == nil) || (step == .claude && persisted.claude != "ok") { persisted.claude = "needed" }
        save()
        startedAt = Date()
        bundleShare = 0; phaseBase = 0
        tracker = nil
        pairing = nil
        log.write("setup: start \(step.rawValue)")
        startTicker()
        // The Mac does not go to sleep by itself during a download. The lid must stay open.
        if awake == nil { awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleSystemSleepDisabled], reason: "Create Viral Reels gets its tools") }
        changed()
        switch step {
        case .connect:
            if persisted.linked == true, LinkCode.read(env.linkFile) == nil { endLink(); end(step, error: Self.linkText, .link); return }
            phases = [Phase(args: ["connect", "--server", env.serverOrigin], plan: persisted.linked == true ? InstallPlans.connectLink : InstallPlans.connect, share: 1)]
            getManifest(step)
        case .tools:
            phases = [Phase(args: ["install"], plan: InstallPlans.tools, share: 0.97),
                      Phase(args: ["reelcreator-install", "--server", env.serverOrigin], plan: InstallPlans.startAgent, share: 0.03)]
            getManifest(step)
        case .voice:
            phases = [Phase(args: ["voicebox-install"], plan: InstallPlans.voice, share: 1)]
            // A Mac without the installer folder (it was deleted, or an old install): the app gets it first.
            if FileManager.default.fileExists(atPath: env.setupScript.path) { nextPhase() } else { getManifest(step) }
        case .claude:
            phases = [Phase(args: ["claude-ready"], plan: InstallPlans.claude, share: 1)]
            nextPhase()
        default: break
        }
    }

    static let linkText = "The link does not work now. Make a new link on your phone and use its line, or sign in here."
    /// The link is of no use any more: the usual way (sign in, then approve) is open again.
    private func endLink() { persisted.linked = nil; LinkCode.drop(env.linkFile) }

    /// The page never goes back: it shows the highest value.
    private func advance(_ r: inout StepRuntime, to f: Double) { real = max(real, min(1, f)); r.fraction = max(r.fraction, real) }

    /// Writes how far the step is, at each new percent and at each stop. The next run of the step starts there.
    private func keepProgress(force: Bool = false) {
        guard let r = runtime else { return }
        var p = persisted.progress?[r.step.rawValue] ?? SavedProgress()
        let old = p
        p.fraction = max(p.fraction, r.fraction)
        p.bundleShare = max(p.bundleShare, bundleShare)
        if downloader != nil, let n = r.bytesDone { p.bundleBytes = max(p.bundleBytes, n) }
        for l in startedNow where !p.started.contains(l) { p.started.append(l) }
        guard force ? p != old : (Int(p.fraction * 100) != Int(old.fraction * 100) || p.started != old.started) else { return }
        persisted.progress = (persisted.progress ?? [:]).merging([r.step.rawValue: p]) { _, n in n }
        save()
    }
    private var startedNow: Set<String> = []

    private var awake: NSObjectProtocol?

    private func end(_ step: StepID, error: String?, _ kind: StopKind = .other) {
        if let a = awake { ProcessInfo.processInfo.endActivity(a); awake = nil }
        var kind = kind
        // A download that stops again and again needs the user.
        if error != nil, kind == .stopped { tries[step, default: 0] += 1; if tries[step]! > 3 { kind = .other; tries[step] = 0 } }
        keepProgress(force: true)
        startedNow = []
        ticker?.cancel(); ticker = nil
        runner = nil; downloader = nil; tracker = nil
        runtime = nil
        pairing = nil
        if stopping {
            // The app quits: keep `running` in the file, so the next start continues this step.
            log.write("setup: \(step.rawValue) stopped because the app quits")
            log.flush(); return
        }
        persisted.running = nil
        persisted.kinds?[step.rawValue] = nil
        if let error { persisted.errors[step.rawValue] = error; persisted.kinds = (persisted.kinds ?? [:]).merging([step.rawValue: kind.rawValue]) { _, n in n }; log.write("setup: \(step.rawValue) failed: \(error)") }
        else {
            persisted.errors[step.rawValue] = nil
            persisted.progress?[step.rawValue] = nil
            if step == .connect { LinkCode.drop(env.linkFile) }
            tries[step] = nil
            if step == .claude { persisted.claude = "ok"; persisted.claudeAt = Date().timeIntervalSince1970 * 1000 }
            if step == .tools { persisted.toolsCompleted = true; BundleVersion.commit(env.setupDir) }
            log.write("setup: \(step.rawValue) done")
        }
        save()
        changed()
        if step == .tools { updating = false }
        if error == nil || step == .voice { goOn() }
        if error != nil { if kind == .stopped { findNet(step) }; retryLater(step) }
    }

    /// A download stopped: is it the internet of this Mac?
    private func findNet(_ step: StepID) {
        fetchManifest { m in self.q.async {
            guard m == nil, self.runtime == nil, self.persisted.kinds?[step.rawValue] == StopKind.stopped.rawValue else { return }
            self.persisted.kinds?[step.rawValue] = StopKind.net.rawValue; self.tries[step] = 0; self.save(); self.changed()
        } }
    }

    private func startTicker() {
        let t = DispatchSource.makeTimerSource(queue: q)
        t.schedule(deadline: .now() + 1, repeating: 1)
        t.setEventHandler { [weak self] in self?.tick() }
        t.resume(); ticker = t
    }

    /// Each second: the size of the download that setup.sh writes (ROOT/tmp/*.part), and the time left.
    private func tick() {
        guard var r = runtime else { return }
        if let tr = tracker {
            var part: Int64 = 0
            let tmp = env.agentRoot.appendingPathComponent("tmp")
            if let items = try? FileManager.default.contentsOfDirectory(at: tmp, includingPropertiesForKeys: [.fileSizeKey]) {
                // The free voice keeps its part file after a cut. Only its own step counts it.
                for f in items where f.pathExtension == "part" && f.lastPathComponent.hasPrefix("voicebox") == (r.step == .voice) {
                    if let n = (try? f.resourceValues(forKeys: [.fileSizeKey]))?.fileSize { part = max(part, Int64(n)) }
                }
            }
            let cur = tr.current < tr.milestones.count ? tr.milestones[tr.current] : nil
            advance(&r, to: scriptBase + scriptSpan * tr.fraction(partBytes: part))
            r.activity = activityText(tr); r.label = tr.activity
            if let c = cur, c.partBytes > 0, part > 0 { r.bytesDone = min(part, c.partBytes); r.bytesTotal = c.partBytes; r.sizeLeft = nil; r.totalIsExact = false }
            else {
                // No single download now: the weights of the plan are about the MB that each part gets.
                r.bytesDone = nil; r.bytesTotal = nil
                let left = tr.milestones.dropFirst(tr.current).reduce(0) { $0 + $1.weight }
                r.sizeLeft = left >= 1 ? Int64(left * 1_000_000) : nil
            }
        }
        let el = Date().timeIntervalSince(startedAt)
        // The time left comes from the speed of this run only, not from the percent that an earlier run reached.
        if real - realBase > 0.03, real < 1, el > 5 { r.etaSeconds = Int(el * (1 - real) / (real - realBase)) } else { r.etaSeconds = nil }
        if r != runtime { runtime = r; keepProgress(); changed() }
    }

    // ---------------------------------------------------------------- tools: manifest, bundle, unpack, install

    private func fetchManifest(_ done: @escaping (Manifest?) -> Void) {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 20
        let s = URLSession(configuration: c)
        s.dataTask(with: env.serverURL("/install/manifest.json")) { d, resp, _ in
            if let d, (resp as? HTTPURLResponse)?.statusCode == 200, let m = Manifest.parse(json: d) { done(m); return }
            // A server that does not have the manifest yet: the checksum is in /install.sh.
            s.dataTask(with: self.env.serverURL("/install.sh")) { d2, resp2, _ in
                if let d2, (resp2 as? HTTPURLResponse)?.statusCode == 200, let t = String(data: d2, encoding: .utf8) { done(Manifest.parse(installScript: t)) }
                else { done(nil) }
            }.resume()
        }.resume()
    }

    private struct Phase { let args: [String]; let plan: [Milestone]; let share: Double }
    private var phases: [Phase] = []
    private var phaseBase = 0.0

    /// Runs the next setup.sh command of the step, or ends the step with success.
    private func nextPhase() {
        guard let step = runtime?.step else { return }
        guard !phases.isEmpty else { end(step, error: nil); return }
        let ph = phases.removeFirst()
        let span = (1 - bundleShare) * ph.share
        runSetup(ph.args, plan: ph.plan, base: phaseBase, span: span)
        phaseBase += span
    }

    private func getManifest(_ step: StepID) {
        runtime?.activity = "Checking the server"
        changed()
        fetchManifest { m in
            self.q.async {
                guard self.runtime?.step == step, !self.stopping else { return }
                guard let m else { self.end(step, error: "The app cannot reach the server. Check your internet connection, then try again.", .net); return }
                self.manifest = m
                let fm = FileManager.default
                let have = (try? String(contentsOf: self.env.setupDir.appendingPathComponent("SHA256"), encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines)
                if have == m.bundleSHA256, fm.fileExists(atPath: self.env.setupScript.path) {
                    // The bundle that an earlier run of this step got is a finished part of the step.
                    self.bundleShare = self.before.bundleShare; self.phaseBase = self.bundleShare
                    self.realBase = self.bundleShare
                    if var r = self.runtime { self.advance(&r, to: self.bundleShare); self.runtime = r }
                    self.nextPhase()
                } else {
                    let scriptW = self.phases.reduce(0) { $0 + $1.plan.reduce(0) { $0 + $1.weight } * $1.share }
                    let bundleW = Double(m.bundleBytes ?? InstallSizes.bundle) / 1_000_000
                    self.bundleShare = bundleW / (bundleW + scriptW); self.phaseBase = self.bundleShare
                    self.bundleDownload(step, m)
                }
            }
        }
    }

    private func bundleDownload(_ step: StepID, _ m: Manifest) {
        let part = env.downloadsDir.appendingPathComponent("cvr-agent.tar.gz.part")
        // A part file of a different bundle is of no use.
        let tag = env.downloadsDir.appendingPathComponent("cvr-agent.sha256")
        if (try? String(contentsOf: tag, encoding: .utf8)) != m.bundleSHA256 { try? FileManager.default.removeItem(at: part) }
        try? FileManager.default.createDirectory(at: env.downloadsDir, withIntermediateDirectories: true)
        try? m.bundleSHA256.write(to: tag, atomically: true, encoding: .utf8)
        runtime?.activity = "The reel maker"; runtime?.label = "The reel maker"
        let d = FileDownloader(); downloader = d
        d.download(env.serverURL("/install/cvr-agent.tar.gz"), to: part, sha256: m.bundleSHA256, progress: { got, total in
            self.q.async {
                guard var r = self.runtime, r.step == step else { return }
                let t = total ?? m.bundleBytes ?? InstallSizes.bundle
                r.bytesDone = got; r.bytesTotal = t; r.totalIsExact = total != nil || m.bundleBytes != nil
                // Fewer bytes than before: the server has a new bundle, or the part file was damaged.
                if got < self.before.bundleBytes { r.activity = "Downloading the reel maker again" }
                self.advance(&r, to: self.bundleShare * min(1, Double(got) / Double(max(1, t))))
                self.runtime = r
                self.keepProgress()
            }
        }, completion: { res in
            self.q.async {
                guard self.runtime?.step == step else { return }
                self.downloader = nil
                switch res {
                case .failure(let e):
                    self.end(step, error: e.message, e.kind)
                case .success(let file):
                    self.runtime?.bytesDone = nil; self.runtime?.bytesTotal = nil; self.runtime?.totalIsExact = false
                    // The unpack takes some seconds. The state of this Mac continues to change in that time.
                    let p = Process(); self.tar = p
                    self.io.async {
                        let err = self.unpack(file, sha: m.bundleSHA256, with: p)
                        self.q.async {
                            self.tar = nil
                            guard self.runtime?.step == step else { return }
                            if let err { self.end(step, error: err) } else if self.stopping { self.end(step, error: nil) } else { self.nextPhase() }
                        }
                    }
                }
            }
        })
    }

    /// The same as install.sh: unpack to "<dest>.new", check it, then replace the folder.
    private func unpack(_ file: URL, sha: String, with p: Process) -> String? {
        let fm = FileManager.default
        let dest = env.setupDir, new = URL(fileURLWithPath: dest.path + ".new")
        try? fm.removeItem(at: new)
        do { try fm.createDirectory(at: new, withIntermediateDirectories: true) } catch { return "The app could not make its folder. Look at the free space of this Mac." }
        p.executableURL = URL(fileURLWithPath: "/usr/bin/tar")
        p.arguments = ["-xzf", file.path, "-C", new.path]
        p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
        guard let ended = try? p.start() else { return "The download could not be opened. Try again." }
        ended.wait()
        // The app quits: the archive is complete and stays, so the next start only unpacks it.
        if p.terminationReason == .uncaughtSignal { try? fm.removeItem(at: new); return "The unpack stopped." }
        guard p.terminationStatus == 0,
              fm.fileExists(atPath: new.appendingPathComponent("agent/setup.sh").path),
              fm.fileExists(atPath: new.appendingPathComponent("engine/cli.mjs").path) else {
            try? fm.removeItem(at: new); try? fm.removeItem(at: file)
            return "The download is not complete. Try again."
        }
        try? sha.write(to: new.appendingPathComponent("SHA256"), atomically: true, encoding: .utf8)
        // VERSION says what is installed. The version of the new bundle waits in VERSION.next until the tools step ends,
        // so an update that stops in the middle still shows "Needs update".
        let ver = new.appendingPathComponent("VERSION"), next = new.appendingPathComponent("VERSION.next")
        try? fm.moveItem(at: ver, to: next)
        try? fm.copyItem(at: dest.appendingPathComponent("VERSION"), to: ver)
        try? fm.removeItem(at: dest)
        do { try fm.moveItem(at: new, to: dest) } catch { return "The files could not be put in place. Try again." }
        try? fm.removeItem(at: file)
        return nil
    }

    // ---------------------------------------------------------------- agent/setup.sh

    private var scriptBase = 0.0, scriptSpan = 1.0

    private func runSetup(_ args: [String], plan: [Milestone], base: Double, span: Double) {
        guard let step = runtime?.step else { return }
        let script = env.setupScript
        guard FileManager.default.fileExists(atPath: script.path) else {
            end(step, error: "A part of the app is not on this Mac. Try again."); return
        }
        // A test home never runs a script from outside that home.
        if env.isTestHome, env.isLiveHook || !script.path.hasPrefix(env.home.path + "/") { end(step, error: "test home: refused a script outside it"); return }
        if step == .connect, persisted.linked != true, signedIn == true, !askedCode, let makeLink {
            askedCode = true
            makeLink { c in self.q.async {
                guard self.runtime?.step == .connect, !self.stopping else { return }
                self.buttonCode = c
                if c == nil { self.log.write("setup: no code from the server: the Mac shows a code to approve") }
                self.runSetup(args, plan: c == nil ? plan : InstallPlans.connectLink, base: base, span: span)
            } }
            return
        }
        scriptBase = base; scriptSpan = span
        tracker = InstallTracker(plan)
        let pe = ProcessInfo.processInfo.environment
        var e: [String: String] = [
            "HOME": env.home.path, "USER": pe["USER"] ?? NSUserName(), "LOGNAME": pe["LOGNAME"] ?? NSUserName(),
            "PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LANG": "en_US.UTF-8", "TMPDIR": pe["TMPDIR"] ?? "/tmp",
            // The app shows the code and opens the approval page in its own window.
            "CVR_PAIR_NO_OPEN": "1",
        ]
        if step == .connect, persisted.linked == true, let c = LinkCode.read(env.linkFile) { e["CVR_LINK_CODE"] = c }
        else if step == .connect, let c = buttonCode { e["CVR_LINK_CODE"] = c }
        // The free voice is its own, optional step. An installed voice stays as it is (the installer then only checks it).
        if step != .voice, !detector.snapshot().voiceInstalled { e["CVR_SKIP_VOICEBOX"] = "1" }
        let r = ScriptRunner(executable: "/bin/bash", args: [script.path] + args, env: e, cwd: env.home.path)
        r.onLine = { [weak self] raw in self?.q.async { self?.handleLine(raw) } }
        r.onExit = { [weak self] code in self?.q.async { self?.handleExit(step, code) } }
        runner = r
        do { try r.start() } catch { end(step, error: "This part did not start. Try again.") }
    }

    private func activityText(_ tr: InstallTracker) -> String { !again.isEmpty && tr.activity == again ? Milestone.againText(again) : tr.activity }

    private func handleLine(_ raw: String) {
        guard runtime != nil else { return }
        let line = InstallParser.parse(raw)
        switch line {
        case .pairingCode(let c):
            pairing = (c, pairing?.url ?? ""); log.write("setup: the Mac shows a pairing code")   // the code itself is not written
        case .verifyURL(let u):
            // Only a page of this server opens in the window.
            if u.hasPrefix(env.serverOrigin + "/") { pairing = (pairing?.code ?? "", u) }
        default: break
        }
        tracker?.feed(line)
        if let l = tracker?.downloadStarted(line) {
            startedNow.insert(l)
            if before.started.contains(l) || InstallTracker.saysAgain(line) { again = l; log.write("setup: \(Milestone.againText(l))") }
        }
        if case .fail(let m) = line { log.write("setup: ✗ \(Self.scrub(m))") }
        if case .step(let m) = line { log.write("setup: \(Self.scrub(m))") }
        if let tr = tracker, var r = runtime {
            advance(&r, to: scriptBase + scriptSpan * tr.fraction())
            r.activity = activityText(tr); r.label = tr.activity
            runtime = r
            keepProgress()
        }
        changed()
    }

    private func handleExit(_ step: StepID, _ code: Int32) {
        guard runtime?.step == step else { return }
        if redo { redo = false; if code != 0, !stopping { ticker?.cancel(); ticker = nil; runner = nil; runtime = nil; begin(.claude); return } }
        let tr = tracker
        if code == 0 {
            if step == .voice {
                let s = detector.snapshot()
                if !s.voiceInstalled {
                    end(step, error: "The free voice did not install: " + (s.voiceReason ?? tr?.lastWarn ?? "the reason is not known") + ". Reels still work with the other voices.", (s.voiceReason ?? "").contains("download stopped") ? .stopped : (s.voiceReason ?? "").contains("free disk") ? .disk : .other); return
                }
            }
            // The installer kept the old connection: it had no clear answer. Or the server knows this Mac again.
            if step == .connect, let old = replaces, detector.snapshot().agentId == old {
                askServer { unknown in
                    guard self.runtime?.step == .connect, !self.stopping else { return }
                    if unknown == false { self.nextPhase() } else { self.end(.connect, error: "The server did not answer. Try again.") }
                }
                return
            }
            nextPhase()
        } else if step == .connect, persisted.linked == true, tr?.lastFail?.hasPrefix("The link does not work now") == true {
            endLink(); end(step, error: Self.linkText, .link)
        } else {
            // A server with an older bundle has no question to Claude: the setup is then at its end, as before.
            if step == .claude, tr?.lastFail?.hasPrefix("unknown command") == true { end(step, error: nil); persisted.claude = nil; save(); changed(); return }
            end(step, error: Self.scrub(Self.failText(fail: tr?.lastFail, warn: tr?.lastWarn, activity: tr?.activity ?? "", code: code)),
                step == .claude ? StopKind.claude(tr?.lastFail ?? "") : tr?.lastFail.map(Self.isDownload) ?? true ? .stopped : .other)
        }
    }

    static func isDownload(_ f: String) -> Bool {
        f.range(of: "^(download failed|npm ci |hyperframes browser ensure failed|Chromium headless shell .* did not install)", options: .regularExpression) != nil
    }

    /// The message of a step that failed. A download that stopped names its part and says what to do. (The log keeps the
    /// line of the installer.) Without a line of the installer, a network loss is the usual cause: npm gives no text then.
    static func failText(fail: String?, warn: String?, activity: String, code: Int32) -> String {
        let part = activity.isEmpty ? "" : " of “\(activity)”"
        if let f = fail {
            if isDownload(f) { return "The download\(part) stopped. Check your internet connection, then try again." }
            if f.contains("code expired") || f.contains("pairing did not finish") { return "The code is too old now. Try again." }
            if f.hasPrefix("The link does not work now") { return "This Mac did not connect. Try again." }      // the code of the button
            if f.contains("denied") { return "This Mac was not approved. Try again." }
            // The words of the installer are for the log. The page says it in simple words.
            return f.range(of: "[/$<>{]|run:|reelcreator|isolated|checksum", options: .regularExpression) != nil ? "This part stopped. Try again." : f
        }
        return warn ?? "The download\(part) stopped. Check your internet connection, then try again."
    }

    /// Error text for the screen and the log: the home folder becomes "~", and the text stays short.
    static func scrub(_ s: String) -> String {
        var t = s.replacingOccurrences(of: NSHomeDirectory(), with: "~")
        t = t.replacingOccurrences(of: "rc_(at|ml)_[A-Za-z0-9_-]+", with: "rc_$1_…", options: .regularExpression)
        return String(t.prefix(400))
    }
}
