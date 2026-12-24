import Foundation

/// Runs one command in its own process group and gives its output line by line.
/// `terminate()` stops the command and all that it started (curl, npm, node), so nothing continues after the app quits.
public final class ScriptRunner {
    public var onLine: ((String) -> Void)?
    public var onExit: ((Int32) -> Void)?
    private let executable: String, args: [String], env: [String: String], cwd: String?
    private var pid: pid_t = 0
    private let lock = NSLock()

    public init(executable: String, args: [String], env: [String: String], cwd: String? = nil) {
        self.executable = executable; self.args = args; self.env = env; self.cwd = cwd
    }

    public func start() throws {
        var fds: [Int32] = [0, 0]
        guard pipe(&fds) == 0 else { throw NSError(domain: "ScriptRunner", code: 1, userInfo: [NSLocalizedDescriptionKey: "pipe failed"]) }
        var actions: posix_spawn_file_actions_t?
        posix_spawn_file_actions_init(&actions)
        posix_spawn_file_actions_addopen(&actions, 0, "/dev/null", O_RDONLY, 0)
        posix_spawn_file_actions_adddup2(&actions, fds[1], 1)
        posix_spawn_file_actions_adddup2(&actions, fds[1], 2)
        posix_spawn_file_actions_addclose(&actions, fds[0])
        posix_spawn_file_actions_addclose(&actions, fds[1])
        if let cwd { posix_spawn_file_actions_addchdir_np(&actions, cwd) }
        var attr: posix_spawnattr_t?
        posix_spawnattr_init(&attr)
        posix_spawnattr_setpgroup(&attr, 0)
        // The command gets the default signal actions and an empty signal mask, whatever this process has.
        var defaults = sigset_t(), mask = sigset_t()
        sigfillset(&defaults); sigemptyset(&mask)
        posix_spawnattr_setsigdefault(&attr, &defaults)
        posix_spawnattr_setsigmask(&attr, &mask)
        posix_spawnattr_setflags(&attr, Int16(POSIX_SPAWN_SETPGROUP | POSIX_SPAWN_CLOEXEC_DEFAULT | POSIX_SPAWN_SETSIGDEF | POSIX_SPAWN_SETSIGMASK))
        let argv: [UnsafeMutablePointer<CChar>?] = ([executable] + args).map { strdup($0) } + [nil]
        let envp: [UnsafeMutablePointer<CChar>?] = env.map { strdup("\($0.key)=\($0.value)") } + [nil]
        defer { argv.forEach { free($0) }; envp.forEach { free($0) }; posix_spawn_file_actions_destroy(&actions); posix_spawnattr_destroy(&attr) }
        var child: pid_t = 0
        let rc = posix_spawn(&child, executable, &actions, &attr, argv, envp)
        close(fds[1])
        guard rc == 0 else { close(fds[0]); throw NSError(domain: "ScriptRunner", code: Int(rc), userInfo: [NSLocalizedDescriptionKey: String(cString: strerror(rc))]) }
        lock.lock(); pid = child; lock.unlock()
        let rd = fds[0]
        Thread.detachNewThread { [weak self] in
            var buf = [UInt8](repeating: 0, count: 8192)
            var pending = Data()
            func emit(_ d: Data) { if let s = String(data: d, encoding: .utf8) ?? String(data: d, encoding: .isoLatin1) { self?.onLine?(s) } }
            while true {
                let n = read(rd, &buf, buf.count)
                if n <= 0 { if n < 0 && errno == EINTR { continue }; break }
                pending.append(contentsOf: buf[0..<n])
                while let i = pending.firstIndex(where: { $0 == 10 || $0 == 13 }) {
                    let line = pending.subdata(in: pending.startIndex..<i)
                    pending.removeSubrange(pending.startIndex...i)
                    if !line.isEmpty { emit(line) }
                }
            }
            if !pending.isEmpty { emit(pending) }
            close(rd)
            var status: Int32 = 0
            while waitpid(child, &status, 0) < 0 && errno == EINTR {}
            let code: Int32 = (status & 0x7f) == 0 ? (status >> 8) & 0xff : 128 + (status & 0x7f)
            self?.lock.lock(); self?.pid = 0; self?.lock.unlock()
            self?.onExit?(code)
        }
    }

    public var isRunning: Bool { lock.lock(); defer { lock.unlock() }; return pid != 0 }

    /// SIGTERM to the whole group, then SIGKILL after 3 seconds when something still runs.
    public func terminate() {
        lock.lock(); let p = pid; lock.unlock()
        guard p > 0 else { return }
        kill(-p, SIGTERM)
        DispatchQueue.global().asyncAfter(deadline: .now() + 3) { if kill(-p, 0) == 0 { kill(-p, SIGKILL) } }
    }
}
