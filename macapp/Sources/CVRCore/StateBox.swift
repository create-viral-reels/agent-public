import Foundation

/// What the window, the menu bar item and the Dock show. The engine makes it on its own queue.
public struct EngineState {
    public var snapshot = AgentSnapshot()
    public var status = MacStatus(main: .notSetUp)
    public var view: SetupView
    public var json: [String: Any]
    public var manifest: Manifest?
    public var busy = false
}

/// A value that one thread writes and another thread copies.
/// The rule of the app: the main thread never waits for work. The lock is held only for one copy in memory,
/// never during a read of a file, a program, the database or the network, and never while other code of the app runs.
final class StateBox<T> {
    private let lock = NSLock()
    private var value: T
    init(_ v: T) { value = v }
    func get() -> T { lock.lock(); let v = value; lock.unlock(); return v }
    func set(_ v: T) { lock.lock(); let old = value; value = v; lock.unlock(); withExtendedLifetime(old) {} }
    /// Sets the value and gives the old one.
    func swap(_ v: T) -> T { lock.lock(); let old = value; value = v; lock.unlock(); return old }
}

/// Measures how long the main thread needs to answer (a test build, and the live test of a release). A thread of its own asks each 50 ms and writes
/// the result to a file, so the file also tells about a main thread that never answers again.
/// A pause of the whole process (a test stops it with a signal, or the Mac sleeps) is no answer time: "paused" counts it.
public final class MainThreadWatchdog {
    public init(_ file: URL, limit: Double = 1) {
        Thread.detachNewThread {
            var worst = 0.0, n = 0, paused = 0, over: [[String: Double]] = [], written = Date.distantPast
            func write(_ waiting: Double) {
                let o: [String: Any] = ["max": max(worst, waiting), "waiting": waiting, "n": n, "paused": paused, "over": over, "at": Date().timeIntervalSince1970]
                try? JSONSerialization.data(withJSONObject: o).write(to: file, options: .atomic)
                written = Date()
            }
            while true {
                let answered = DispatchSemaphore(value: 0), t0 = DispatchTime.now().uptimeNanoseconds, at = Date().timeIntervalSince1970
                func waited() -> Double { Double(DispatchTime.now().uptimeNanoseconds - t0) / 1e9 }
                CFRunLoopPerformBlock(CFRunLoopGetMain(), CFRunLoopMode.commonModes.rawValue) { answered.signal() }
                CFRunLoopWakeUp(CFRunLoopGetMain())
                var got = false, stopped = false
                while !got {
                    let before = waited()
                    got = answered.wait(timeout: .now() + 0.25) == .success
                    if waited() - before > 0.75 { stopped = true }      // this thread slept too long: the process did not run
                    if !got && !stopped { write(waited()) }
                }
                if stopped { paused += 1; write(0); continue }
                let w = waited()
                n += 1; worst = max(worst, w)
                if w > limit { over.append(["at": at, "s": w]) }
                if Date().timeIntervalSince(written) > 1 || w > limit { write(0) }
                Thread.sleep(forTimeInterval: 0.05)
            }
        }
    }
}
