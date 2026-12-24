import Foundation
import Testing
@testable import CVRCore

// ---------------------------------------------------------------- helpers

func tempHome() -> URL {
    let u = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("cvr-test-\(UUID().uuidString)")
    try! FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
    return u
}

func touch(_ u: URL, _ text: String = "x") {
    try! FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true)
    try! text.write(to: u, atomically: true, encoding: .utf8)
}

func sqlite(_ db: URL, _ sql: String) {
    try! FileManager.default.createDirectory(at: db.deletingLastPathComponent(), withIntermediateDirectories: true)
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/bin/sqlite3")
    p.arguments = [db.path, sql]
    try! p.run(); p.waitUntilExit()
    precondition(p.terminationStatus == 0)
}

let schema = """
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE jobs (id TEXT PRIMARY KEY, type TEXT, status TEXT, data_json TEXT, attempt INT, lease_until INT, work_dir TEXT, pid INT NULL, stage TEXT, pct INT, error_json TEXT NULL, created_at INT, updated_at INT);
"""

/// A home folder that looks like a Mac where the Terminal command installed and paired the agent.
func installedHome(paired: Bool = true, lastPollAgo: TimeInterval = 5) -> AppEnvironment {
    let env = AppEnvironment(home: tempHome(), isTestHome: true, server: URL(string: "http://127.0.0.1:9")!)
    let r = env.agentRoot
    for f in ["runtime/node/bin/node", "bin/cvr-claude", "engine/cli.mjs", "reelcreator/reelcreator.mjs", "bin/reelcreator"] { touch(r.appendingPathComponent(f)) }
    touch(env.launchAgentPlist)
    var sql = schema
    if paired {
        let ms = Int((Date().timeIntervalSince1970 - lastPollAgo) * 1000)
        sql += "INSERT INTO settings VALUES ('agent_id','11111111-2222-3333-4444-555555555555'),('server_url','http://127.0.0.1:9'),('name','Studio Mac'),('last_poll_at','\(ms)');"
    }
    sqlite(env.agentDB, sql)
    return env
}

// ---------------------------------------------------------------- the output of setup.sh

@Suite struct ParserTests {
    @Test func linesOfTheInstaller() {
        #expect(InstallParser.parse("\u{1B}[1mReel engine + Claude skill\u{1B}[0m") == .step("Reel engine + Claude skill"))
        #expect(InstallParser.parse("  \u{1B}[32m✓\u{1B}[0m node v22.24.0 (already installed)") == .ok("node v22.24.0 (already installed)"))
        #expect(InstallParser.parse("  · downloading Node v22.24.0 (arm64)") == .info("downloading Node v22.24.0 (arm64)"))
        #expect(InstallParser.parse("  \u{1B}[33m!\u{1B}[0m whisper-cli: the download failed") == .warn("whisper-cli: the download failed"))
        #expect(InstallParser.parse("  \u{1B}[31m✗\u{1B}[0m download failed: https://x") == .fail("download failed: https://x"))
        #expect(InstallParser.parse("  Pairing code:  WDJB-MJHT") == .pairingCode("WDJB-MJHT"))
        #expect(InstallParser.parse("  Approve it at: https://h.example/#/agents/pair?code=WDJB-MJHT") == .verifyURL("https://h.example/#/agents/pair?code=WDJB-MJHT"))
        #expect(InstallParser.parse("  ✗ The pairing was denied in the web app.") == .fail("The pairing was denied in the web app."))
        #expect(InstallParser.parse("") == .other(""))
        #expect(InstallParser.parse("  Pairing code:  not-a-code") == .other("Pairing code:  not-a-code"))
    }

    @Test func toolsProgressGoesUpAndEndsAtOne() {
        var t = InstallTracker(InstallPlans.tools)
        var last = 0.0
        let lines = [
            "\u{1B}[1mCreateViralReels isolated environment (arm64) -> /x/CreateViralReels\u{1B}[0m",
            "  ✓ folders under /x", "  · downloading Node v22.24.0 (arm64)", "  ✓ node v22.24.0 (sha256 verified, matches nodejs.org SHASUMS256.txt)",
            "  · downloading ffmpeg 9.1 (arm64)", "  · downloading ffprobe 9.1 (arm64)", "  ✓ ffmpeg 9.1 + ffprobe (sha256 + Developer ID verified)",
            "  · npm install -g --prefix <ROOT>/claude @anthropic-ai/claude-code@2.1.349", "  ✓ claude 2.1.349 in /x/claude", "  ✓ claude config dir /x/claude-home",
            "  ✓ wrappers /x/bin/{cvr-claude,cvr-reel,cvr-env}",
            "\u{1B}[1mReel engine + Claude skill\u{1B}[0m", "  ✓ engine v1.0.0 copied from /y/engine", "  · npm ci --omit=dev (engine)",
            "  ✓ engine node_modules installed from package-lock.json", "  · npm ci --omit=dev --ignore-scripts (studio)", "  ✓ studio node_modules installed from package-lock.json",
            "  · playwright-core install chromium-headless-shell (PLAYWRIGHT_BROWSERS_PATH=<ROOT>/runtime/ms-playwright)", "  ✓ Chromium headless shell 1243 in /x",
            "\u{1B}[1mX (second renderer)\u{1B}[0m", "  · npm ci --omit=dev --ignore-scripts (x 0.10.46, lockfile-pinned)", "  ✓ x installed from package-lock.json",
            "  · x browser ensure (chrome-headless-shell -> <ROOT>/runtime/x/cache)", "  ✓ chrome-headless-shell /x/y",
            "\u{1B}[1mwhisper-cli (writes down speech on this Mac)\u{1B}[0m", "  · downloading whisper-cli 1.8.3 (arm64, about 4 MB)", "  ✓ whisper-cli 1.8.3 -> /x (sha256 verified)",
            "\u{1B}[1mVoicebox (free voice on this Mac)\u{1B}[0m", "  · Voicebox skipped (CVR_SKIP_VOICEBOX=1)",
            "\u{1B}[1mNext steps (owner)\u{1B}[0m", "\u{1B}[1mDone. Run the isolated Claude with:  \"/x/bin/cvr-claude\"\u{1B}[0m",
        ]
        for l in lines {
            t.feed(InstallParser.parse(l))
            let f = t.fraction()
            #expect(f >= last)
            last = f
        }
        #expect(last == 1.0)
        #expect(t.lastFail == nil)
    }

    @Test func aPartFileMovesTheBarInsideOneDownload() {
        var t = InstallTracker(InstallPlans.tools)
        t.feed(.info("downloading Node v22.24.0 (arm64)"))
        #expect(t.activity == "Node runtime")
        let a = t.fraction(partBytes: 0), b = t.fraction(partBytes: InstallSizes.node / 2), c = t.fraction(partBytes: InstallSizes.node * 3)
        #expect(a == 0 && b > a && c > b)
        #expect(abs(c - 50.0 / InstallPlans.tools.reduce(0) { $0 + $1.weight }) < 1e-9)   // never more than the whole milestone
    }

    @Test func anInstallThatIsAlreadyThereIsFast() {
        var t = InstallTracker(InstallPlans.tools)
        for l in ["node v22.24.0 (already installed)", "ffmpeg 9.1 (already installed)", "claude 2.1.349 (already installed, npm prefix)"] { t.feed(.ok(l)) }
        #expect(t.activity == "Reel engine")
    }

    @Test func connectPlanWaitsAtThePairing() {
        var t = InstallTracker(InstallPlans.connect)
        t.feed(.step("Connect this Mac -> /x (server https://h.example)"))
        t.feed(.ok("node v22.24.0 (already installed)"))
        t.feed(.ok("reelcreator v0.1.0 copied to /x"))
        t.feed(.step("Pair this Mac (approve the code in the web app)"))
        #expect(t.activity == "Waiting for your approval")
        let before = t.fraction()
        t.feed(.ok("paired (agent 1234)"))
        #expect(before < 1 && t.fraction() == 1)
        var a = InstallTracker(InstallPlans.startAgent)
        for l in ["reelcreator v0.1.0 copied to /x", "whisper-cli 1.8.3 (already installed)", "already paired with https://h.example (agent 1234)"] { a.feed(.ok(l)) }
        #expect(a.activity == "Starting the agent")
        a.feed(.ok("LaunchAgent com.createviralreels.reelcreator running (starts at login, restarts after a crash)"))
        #expect(a.fraction() == 1)
    }

    @Test func aFailureKeepsItsText() {
        var t = InstallTracker(InstallPlans.voice)
        t.feed(.step("Voicebox 0.7.3 -> /x/runtime/voicebox"))
        t.feed(.info("downloading Voicebox 0.7.3 (arm64, about 600 MB)"))
        t.feed(.warn("Voicebox: the download failed (https://x)"))
        #expect(t.fraction() == 0)
        #expect(t.lastWarn == "Voicebox: the download failed (https://x)")
        t.feed(.fail("not enough disk"))
        #expect(t.lastFail == "not enough disk")
    }
}

// ---------------------------------------------------------------- detection of an agent that is already there

@Suite struct DetectorTests {
    @Test func anEmptyMacHasNothing() {
        let env = AppEnvironment(home: tempHome(), isTestHome: true, server: URL(string: "http://127.0.0.1:9")!)
        let s = AgentDetector(env: env).snapshot()
        #expect(!s.toolsInstalled && !s.agentInstalled && !s.connected && s.pairing == .notPaired)
        #expect(AgentDetector.menuState(s, serverBundleVersion: nil) == .notSetUp)
    }

    @Test func aPairedAgentIsFoundAndNothingChanges() throws {
        let env = installedHome()
        touch(env.home.appendingPathComponent("fake-launchd-state"), "running")
        func listing() -> [String] {
            let e = FileManager.default.enumerator(at: env.home, includingPropertiesForKeys: [.contentModificationDateKey, .fileSizeKey])!
            return e.compactMap { $0 as? URL }.map { u in
                let v = try? u.resourceValues(forKeys: [.contentModificationDateKey, .fileSizeKey])
                return "\(u.path) \(v?.fileSize ?? -1) \(v?.contentModificationDate?.timeIntervalSince1970 ?? 0)"
            }.sorted()
        }
        let before = listing()
        let s = AgentDetector(env: env).snapshot()
        #expect(s.connected && s.pairing == .paired && s.agentName == "Studio Mac" && s.launchd == .running)
        #expect(AgentDetector.menuState(s, serverBundleVersion: nil) == .connected)
        #expect(listing() == before)   // no file was written, made or removed
    }

    @Test func theLiveHookIsOnlyTheRealHomeAndNeverStartsTheInstaller() {
        let real = AppEnvironment.accountHome
        let live = AppEnvironment.fromProcess(["CVR_APP_HOME": real + "/"])
        #expect(live.isTestHome && live.isLiveHook && live.home.standardizedFileURL.path == real)
        let other = AppEnvironment.fromProcess(["CVR_APP_HOME": tempHome().path])
        #expect(other.isTestHome && !other.isLiveHook)
        #expect(!AppEnvironment.fromProcess([:]).isTestHome && !AppEnvironment.fromProcess([:]).isLiveHook)
        #expect(!AppEnvironment(home: tempHome(), isTestHome: false, server: URL(string: "http://127.0.0.1:9")!, isLiveHook: true).isLiveHook)
        #expect(live.server.absoluteString == defaultServer && live.hooks.isEmpty)

        // an engine with the live hook, on a temporary home with an agent and a step that was in work at the last quit
        let base = installedHome()
        var p = PersistedSetup(); p.running = .tools; p.save(base.stateFile)
        let env = AppEnvironment(home: base.home, isTestHome: true, server: base.server, isLiveHook: true)
        let engine = SetupEngine(env: env, log: AppLog(env.logFile))
        engine.setAuth(true)
        engine.resumeIfInterrupted(); engine.updateAgent(); engine.start(.tools); engine.start(.connect); engine.start(.voice)
        #expect(!engine.isBusy)
        #expect(engine.view().steps.allSatisfy { $0.status != .running })
        #expect(!FileManager.default.fileExists(atPath: env.setupDir.path) && !FileManager.default.fileExists(atPath: env.downloadsDir.path))
    }

    @Test func aReleaseBuildHasNoTestHomeAndNoOtherServer() {
        let vars = ["CVR_APP_HOME": tempHome().path, "CVR_APP_SERVER": "http://127.0.0.1:9", "CVR_APP_TEST_STORE": "x", "CVR_APP_START": "setup"]
        // a release build (no test hooks): the variables do nothing
        let rel = AppEnvironment.fromProcess(vars, testHooks: false)
        #expect(!rel.isTestHome && !rel.isLiveHook && rel.hooks.isEmpty)
        #expect(rel.server.absoluteString == defaultServer)
        #expect(rel.home.path == FileManager.default.homeDirectoryForCurrentUser.path)
        // its one test switch is the live hook: the real home and the default server, also when a test names a different server
        var liveVars = vars; liveVars["CVR_APP_LIVE_TEST"] = "1"
        let live = AppEnvironment.fromProcess(liveVars, testHooks: false)
        #expect(live.isTestHome && live.isLiveHook && live.hooks.isEmpty)
        #expect(live.server.absoluteString == defaultServer && live.home.standardizedFileURL.path == AppEnvironment.accountHome)
        // a test build: the test home, the stub server and the other variables
        let test = AppEnvironment.fromProcess(vars, testHooks: true)
        #expect(test.isTestHome && !test.isLiveHook && test.home.path == vars["CVR_APP_HOME"])
        #expect(test.server.absoluteString == "http://127.0.0.1:9" && test.hooks["CVR_APP_START"] == "setup")
        #expect(AppEnvironment.fromProcess(["CVR_APP_HOME": tempHome().path, "CVR_APP_SERVER": "http://evil.example"], testHooks: true).server.absoluteString == defaultServer)
    }

    @Test func aFrameCannotOpenAProgramABrowserOrADownload() {
        let p = NavPolicy(server: URL(string: "https://reels.example.com")!, resourcesPath: "/App/ui")
        func u(_ s: String) -> URL { URL(string: s)! }
        func d(_ s: String, src: Bool, target: Bool?, click: Bool = false, dl: Bool = false, panel: Bool = true) -> NavDecision {
            p.decide(NavRequest(url: u(s), sourceIsMainFrame: src, targetIsMainFrame: target, userClick: click, wantsDownload: dl), pageIsPanel: panel)
        }
        // an embedded frame
        #expect(d("https://embed.example/post", src: false, target: false) == .allow)          // it loads in its own frame
        for s in ["smb://host/share", "facetime:123", "mailto:a@b.c", "claude://", "x-apple.systempreferences:x", "javascript:1", "ftp://h/f"] {
            #expect(d(s, src: false, target: false) == .cancel)
            #expect(d(s, src: false, target: false, click: true) == .cancel)
            #expect(d(s, src: false, target: true, click: true) == .cancel)
        }
        #expect(d("https://other.example/top", src: false, target: true) == .cancel)           // top.location from a frame
        #expect(d("https://other.example/w", src: false, target: nil, click: true) == .cancel) // window.open, target=_blank
        #expect(d("blob:https://embed.example/1", src: false, target: nil) == .cancel)
        #expect(d("https://reels.example.com/reel.mp4", src: false, target: false, dl: true) == .cancel)
        #expect(!p.allowsDownload(fromMainFrame: false, pageIsPanel: true))
        // the main frame of the panel
        #expect(d("https://reels.example.com/#/jobs", src: true, target: true) == .allow)
        #expect(d("https://other.example/help", src: true, target: true, click: true) == .external)
        #expect(d("https://other.example/help", src: true, target: nil) == .external)
        #expect(d("https://reels.example.com/#/templates", src: true, target: nil, click: true) == .allow)
        #expect(d("mailto:a@b.c", src: true, target: true, click: true) == .external)
        #expect(d("claude://", src: true, target: true, click: true) == .external)
        #expect(d("mailto:a@b.c", src: true, target: true) == .cancel)                         // a script, no click
        for s in ["smb://host/share", "facetime:123", "tel:1", "ftp://h/f", "x-apple.systempreferences:x"] {
            #expect(d(s, src: true, target: true, click: true) == .cancel)
        }
        #expect(d("https://reels.example.com/reel.mp4", src: true, target: true, dl: true) == .download)
        #expect(d("https://files.example/reel.mp4", src: true, target: true, dl: true, panel: false) == .cancel)   // not the panel
        #expect(p.allowsDownload(fromMainFrame: true, pageIsPanel: true) && !p.allowsDownload(fromMainFrame: true, pageIsPanel: false))
        // the pages of the app itself
        #expect(d("file:///App/ui/setup.html", src: true, target: true) == .allow)
        #expect(d("file:///etc/passwd", src: true, target: true) == .cancel)
        #expect(d("file:///App/ui/../../etc/passwd", src: true, target: true) == .cancel)
        #expect(d("http://reels.example.com/", src: true, target: true) == .external)          // a different scheme is not the server
    }

    @Test func theUpdateQuestionShowsOnlyForNeedsUpdate() {
        let env = installedHome()
        touch(env.home.appendingPathComponent("fake-launchd-state"), "running")
        touch(env.setupDir.appendingPathComponent("VERSION"), "agent old0000, engine old1111\n")
        let engine = SetupEngine(env: env, log: AppLog(env.logFile))
        #expect(engine.viewJSON()["update"] as? Bool == false)                                  // the server version is not known
        let j = SetupEngine.json(engine.view(), env: env, signedIn: true, email: "", busy: false, pairing: nil, update: true)
        #expect(j["update"] as? Bool == true)
    }

    @Test func notPairedIsNotConnected() {
        let env = installedHome(paired: false)
        let s = AgentDetector(env: env).snapshot()
        #expect(s.agentInstalled && !s.connected && s.pairing == .notPaired)
    }

    @Test func aRevokedAgentIsNotConnected() {
        let env = installedHome()
        sqlite(env.agentDB, "INSERT INTO settings VALUES ('revoked_at','2026-01-01')")
        #expect(!AgentDetector(env: env).snapshot().connected)
    }

    @Test func aDatabaseThatCannotBeReadIsLeftAlone() {
        let env = installedHome()
        try! "this is not a database".write(to: env.agentDB, atomically: true, encoding: .utf8)
        let s = AgentDetector(env: env).snapshot()
        #expect(s.pairing == .unknown && s.connected)   // the app does not offer a new setup for it
    }

    @Test func menuStates() {
        let env = installedHome(lastPollAgo: 600)
        var s = AgentDetector(env: env, launchdProbe: { .running }).snapshot()
        #expect(AgentDetector.menuState(s, serverBundleVersion: nil) == .offline)          // no poll for 10 minutes
        s.lastPollAt = Date()
        #expect(AgentDetector.menuState(s, serverBundleVersion: nil) == .connected)
        s.launchd = .notRunning
        #expect(AgentDetector.menuState(s, serverBundleVersion: nil) == .offline)
        s.launchd = .running
        s.jobs = [AgentJob(type: "render", status: "running", stage: "render_final", pct: 42)]
        #expect(AgentDetector.menuState(s, serverBundleVersion: nil) == .working("Working on a reel: render final 42%"))
        s.jobs = [AgentJob(type: "claude_ask", status: "running", stage: "", pct: nil)]
        #expect(AgentDetector.menuState(s, serverBundleVersion: nil) == .working("Working on a job"))
        s.installedBundleVersion = "agent a, engine b"
        #expect(AgentDetector.menuState(s, serverBundleVersion: "agent a, engine b") != .needsUpdate)
        #expect(AgentDetector.menuState(s, serverBundleVersion: "agent c, engine d") == .working("Working on a job"))   // the work first
        s.jobs = []
        #expect(AgentDetector.menuState(s, serverBundleVersion: "agent c, engine d") == .needsUpdate)
        #expect(AgentDetector.menuState(s, serverBundleVersion: nil) != .needsUpdate)
    }

    @Test func jobsComeFromTheDatabase() {
        let env = installedHome()
        sqlite(env.agentDB, "INSERT INTO jobs (id,type,status,stage,pct,created_at) VALUES ('a','render','running','voice',30,1),('b','render','done','x',100,2)")
        let s = AgentDetector(env: env, launchdProbe: { .running }).snapshot()
        #expect(s.jobs == [AgentJob(id: "a", type: "render", status: "running", stage: "voice", pct: 30)])
        #expect(AgentDetector.liveJob(s)?.id == "a" && s.jobs[0].isReel)
        let d = AgentDetector(env: env)
        #expect(d.jobStatus("b") == "done" && d.jobStatus("a") == "running" && d.jobStatus("zz") == nil)
    }
}

// ---------------------------------------------------------------- the setup state machine

@Suite struct SetupModelTests {
    func step(_ v: SetupView, _ id: StepID) -> StepView { v.steps.first { $0.id == id }! }

    @Test func theFiveStepsInTheOrderOfTheGoal() {
        let v = SetupModel.compute(snapshot: AgentSnapshot(), signedIn: false, persisted: PersistedSetup(), runtime: nil, interrupted: nil)
        #expect(v.steps.map { $0.title } == ["Sign in", "Connect this Mac", "Download the render tools", "Add the free voice (optional)", "Ready"])
        #expect(v.next == .signin && !v.complete && v.overallPercent == 0 && !v.existingAgent)
        #expect(!step(v, .connect).enabled && !step(v, .tools).enabled && !step(v, .voice).enabled)
        #expect(step(v, .tools).size!.contains("GB") && step(v, .connect).size!.contains("MB") && step(v, .voice).size!.contains("MB"))
        #expect(step(v, .voice).optional && !step(v, .tools).optional)
    }

    @Test func eachStepOpensTheNext() {
        var s = AgentSnapshot(); var p = PersistedSetup()
        var v = SetupModel.compute(snapshot: s, signedIn: true, persisted: p, runtime: nil, interrupted: nil)
        #expect(v.next == .connect && step(v, .connect).enabled && !step(v, .tools).enabled)
        s.agentInstalled = true; s.pairing = .paired                      // `setup.sh connect` finished: paired, no LaunchAgent yet
        v = SetupModel.compute(snapshot: s, signedIn: true, persisted: p, runtime: nil, interrupted: nil)
        #expect(v.next == .tools && step(v, .connect).status == .done && step(v, .tools).enabled && !v.existingAgent)
        v = SetupModel.compute(snapshot: s, signedIn: false, persisted: p, runtime: nil, interrupted: nil)
        #expect(v.next == .tools)                                           // the tools do not need the sign-in
        s.toolsInstalled = true; s.launchAgentInstalled = true; p.toolsCompleted = true
        v = SetupModel.compute(snapshot: s, signedIn: true, persisted: p, runtime: nil, interrupted: nil)
        #expect(v.next == .voice && !v.complete && step(v, .tools).status == .done)
        p.voiceSkipped = true
        v = SetupModel.compute(snapshot: s, signedIn: true, persisted: p, runtime: nil, interrupted: nil)
        #expect(v.next == nil && v.complete && step(v, .voice).status == .skipped && v.overallPercent == 100)
        p.voiceSkipped = false; s.voiceInstalled = true
        v = SetupModel.compute(snapshot: s, signedIn: true, persisted: p, runtime: nil, interrupted: nil)
        #expect(v.complete && step(v, .voice).status == .done && step(v, .ready).status == .done)
    }

    @Test func toolsThatAreOnlyHalfInstalledAreNotDone() {
        var s = AgentSnapshot(); s.agentInstalled = true; s.pairing = .paired; s.toolsInstalled = true   // no LaunchAgent: the install did not finish
        let v = SetupModel.compute(snapshot: s, signedIn: true, persisted: PersistedSetup(), runtime: nil, interrupted: .tools)
        #expect(step(v, .tools).status == .pending && step(v, .tools).interrupted && v.next == .tools)
    }

    @Test func anExistingAgentIsShownAsConnectedAndCannotBeStartedAgain() {
        var s = AgentSnapshot()
        s.toolsInstalled = true; s.agentInstalled = true; s.launchAgentInstalled = true; s.pairing = .paired; s.agentName = "Studio Mac"; s.voiceInstalled = true
        let v = SetupModel.compute(snapshot: s, signedIn: true, persisted: PersistedSetup(), runtime: nil, interrupted: nil)
        #expect(v.existingAgent && v.complete && v.next == nil && v.overallPercent == 100)
        #expect(step(v, .connect).detail == "This Mac is connected as “Studio Mac”.")
        #expect(v.steps.allSatisfy { !$0.enabled || $0.id == .signin })
    }

    @Test func aStoppedStepKeepsItsPercent() throws {
        var s = AgentSnapshot(); s.agentInstalled = true; s.pairing = .paired
        var p = PersistedSetup(); var g = SavedProgress(); g.fraction = 0.335; g.started = ["ffmpeg"]; p.progress = ["tools": g]; p.errors["tools"] = "x"
        let v = SetupModel.compute(snapshot: s, signedIn: true, persisted: p, runtime: nil, interrupted: nil)
        #expect(step(v, .tools).status == .failed && step(v, .tools).percent == 33 && v.overallPercent == 43)
        let f = tempHome().appendingPathComponent("setup.json"); p.save(f)
        #expect(PersistedSetup.load(f) == p)
        // the file of app 1.0.0 has no "progress": the other values stay
        try #"{"v":1,"running":"tools","errors":{},"toolsCompleted":false,"voiceSkipped":true,"finishedOnce":false}"#.write(to: f, atomically: true, encoding: .utf8)
        let old = PersistedSetup.load(f)
        #expect(old.running == .tools && old.voiceSkipped && old.progress == nil)
        #expect(Milestone.againText("ffmpeg") == "Downloading ffmpeg again" && Milestone.againText("Headless Chromium") == "Downloading headless Chromium again")
    }

    @Test func aStoppedDownloadNamesItsPartAndSaysWhatToDo() {
        #expect(SetupEngine.failText(fail: "download failed: https://x/ffmpeg.zip", warn: nil, activity: "ffmpeg", code: 1) == "The download of “ffmpeg” stopped. Check your internet connection, then try again.")
        #expect(SetupEngine.failText(fail: nil, warn: nil, activity: "Claude Code", code: 126) == "The installation of “Claude Code” stopped (code 126). Check your internet connection, then try again.")
        #expect(SetupEngine.failText(fail: "the pairing code expired", warn: "x", activity: "Agent", code: 1) == "the pairing code expired")
    }

    @Test func aSignedOutUserHasOneOpenStepAndTheSetupIsNotComplete() {
        var s = AgentSnapshot()
        s.toolsInstalled = true; s.agentInstalled = true; s.launchAgentInstalled = true; s.pairing = .paired; s.voiceInstalled = true
        for auth in [false, nil] as [Bool?] {
            let v = SetupModel.compute(snapshot: s, signedIn: auth, persisted: PersistedSetup(), runtime: nil, interrupted: nil)
            #expect(!v.complete && v.next == .signin && v.overallPercent == 95 && step(v, .ready).status == .pending)
            #expect(v.steps.allSatisfy { !$0.enabled || $0.id == .signin })
        }
    }

    @Test func aRunningStepShowsPercentSizeAndTime() {
        var s0 = AgentSnapshot(); s0.agentInstalled = true; s0.pairing = .paired
        var r = StepRuntime(step: .tools); r.fraction = 0.426; r.activity = "Node runtime"; r.bytesDone = 25_000_000; r.bytesTotal = 50_000_000; r.etaSeconds = 200
        var v = SetupModel.compute(snapshot: s0, signedIn: true, persisted: PersistedSetup(), runtime: r, interrupted: nil)
        var t = step(v, .tools)
        #expect(t.status == .running && t.percent == 42 && !t.enabled)
        #expect(t.detail == "Node runtime · 25 MB of about 50 MB · about 3 minutes left")     // a size that the app measured, not the server
        r.totalIsExact = true; r.bytesDone = 80_000_000                                        // more than the total never shows
        v = SetupModel.compute(snapshot: s0, signedIn: true, persisted: PersistedSetup(), runtime: r, interrupted: nil)
        #expect(step(v, .tools).detail == "Node runtime · 50 MB of 50 MB · about 3 minutes left")
        #expect(v.steps.filter { $0.size != nil }.allSatisfy { $0.size!.hasPrefix("About ") })
        r.bytesDone = nil; r.bytesTotal = nil; r.sizeLeft = 310_000_000; r.etaSeconds = nil
        v = SetupModel.compute(snapshot: s0, signedIn: true, persisted: PersistedSetup(), runtime: r, interrupted: nil); t = step(v, .tools)
        #expect(t.detail == "Node runtime · about 310 MB left")
        #expect(v.next == nil && v.overallPercent > 0)
    }

    @Test func aFailedStepShowsItsErrorAndCanBeTriedAgain() {
        var p = PersistedSetup(); p.errors["connect"] = "The download stopped: timeout"
        let v = SetupModel.compute(snapshot: AgentSnapshot(), signedIn: true, persisted: p, runtime: nil, interrupted: nil)
        #expect(step(v, .connect).status == .failed && step(v, .connect).error == "The download stopped: timeout" && step(v, .connect).enabled && v.next == .connect)
    }

    @Test func theStateSurvivesAQuit() {
        let f = tempHome().appendingPathComponent("a/setup.json")
        var p = PersistedSetup(); p.running = .tools; p.voiceSkipped = true; p.errors["voice"] = "x"
        p.save(f)
        #expect(PersistedSetup.load(f) == p)
        try! "{broken".write(to: f, atomically: true, encoding: .utf8)
        #expect(PersistedSetup.load(f) == PersistedSetup())
    }

    @Test func etaText() {
        #expect(SetupModel.etaText(20) == "less than a minute left")
        #expect(SetupModel.etaText(80) == "about 1 minute left")
        #expect(SetupModel.etaText(600) == "about 10 minutes left")
    }
}

// ---------------------------------------------------------------- the manifest and the environment

@Suite struct ManifestTests {
    let sha = String(repeating: "ab", count: 32)

    @Test func json() {
        let d = "{\"v\":1,\"bundle\":{\"sha256\":\"\(sha)\",\"bytes\":123,\"version\":\"agent a, engine b\"},\"app\":{\"version\":\"1.2.0\"}}".data(using: .utf8)!
        #expect(Manifest.parse(json: d) == Manifest(bundleSHA256: sha, bundleBytes: 123, bundleVersion: "agent a, engine b", appVersion: "1.2.0"))
        #expect(Manifest.parse(json: "{\"bundle\":{\"sha256\":\"zz\"}}".data(using: .utf8)!) == nil)
        #expect(Manifest.parse(json: "<html>".data(using: .utf8)!) == nil)
    }

    @Test func theInstallScriptOfAnOlderServer() {
        let t = "main() {\n  set -euo pipefail\n  local server=\"https://h.example\" sha=\"\(sha)\"\n}"
        #expect(Manifest.parse(installScript: t)?.bundleSHA256 == sha)
        #expect(Manifest.parse(installScript: "local sha=\"__BUNDLE_SHA256__\"") == nil)
    }

    @Test func versions() {
        #expect(Manifest.isNewer("1.2.0", than: "1.1.9") && Manifest.isNewer("1.10", than: "1.9.9") && !Manifest.isNewer("1.0.0", than: "1.0"))
    }

    @Test func onlyASafeServerIsAccepted() {
        #expect(AppEnvironment.validServer("https://h.example") != nil)
        #expect(AppEnvironment.validServer("http://127.0.0.1:8080") != nil)
        #expect(AppEnvironment.validServer("http://h.example") == nil)
        #expect(AppEnvironment.validServer("file:///etc") == nil)
        let e = AppEnvironment.fromProcess(["CVR_APP_HOME": "/tmp/x", "CVR_APP_SERVER": "http://evil.example"])
        #expect(e.isTestHome && e.serverOrigin == defaultServer && e.agentRoot.path == "/tmp/x/Library/Application Support/CreateViralReels")
    }

    @Test func sha256OfAFile() {
        let f = tempHome().appendingPathComponent("f"); try! "abc".write(to: f, atomically: true, encoding: .utf8)
        #expect(SHA256File.hex(f) == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }
}

// ---------------------------------------------------------------- running a script

@Suite struct ScriptRunnerTests {
    @Test func linesAndExitCode() async {
        let r = ScriptRunner(executable: "/bin/bash", args: ["-c", "echo one; printf 'two\\rthree\\n' >&2; echo \"$CVR_X\"; exit 7"], env: ["CVR_X": "four", "PATH": "/usr/bin:/bin"])
        var lines: [String] = []
        let code: Int32 = await withCheckedContinuation { c in
            r.onLine = { lines.append($0) }
            r.onExit = { c.resume(returning: $0) }
            try! r.start()
        }
        #expect(code == 7 && lines == ["one", "two", "three", "four"])
    }

    @Test func terminateStopsTheChildrenToo() async {
        let marker = tempHome().appendingPathComponent("alive")
        let r = ScriptRunner(executable: "/bin/bash", args: ["-c", "(sleep 4; touch '\(marker.path)') & echo started; wait"], env: ["PATH": "/usr/bin:/bin"])
        let code: Int32 = await withCheckedContinuation { c in
            r.onLine = { if $0 == "started" { r.terminate() } }
            r.onExit = { c.resume(returning: $0) }
            try! r.start()
        }
        #expect(code == 128 + 15)
        try? await Task.sleep(nanoseconds: 5_000_000_000)
        #expect(!FileManager.default.fileExists(atPath: marker.path))   // the background child did not continue
    }
}
