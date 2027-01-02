import Foundation
import CryptoKit

public enum DownloadError: Error, Equatable {
    case http(Int)
    case network(String)
    case checksum
    case canceled
    case file(String)

    var kind: StopKind {
        switch self {
        case .network: return .stopped
        case .http(let c): return c >= 500 ? .stopped : .other
        default: return .other
        }
    }

    public var message: String {
        switch self {
        case .http(let c): return c == 404 ? "The server does not have this download now. Try again later." : "The server has a problem now. Wait a minute, then try again."
        case .network(let m): return "The download stopped: \(m)"
        case .checksum: return "The download is damaged. Try again: it starts from zero."
        case .canceled: return "The download was stopped."
        case .file(let m): return "The file could not be written: \(m)"
        }
    }
}

public enum SHA256File {
    public static func hex(_ url: URL) -> String? {
        guard let h = try? FileHandle(forReadingFrom: url) else { return nil }
        defer { try? h.close() }
        var hasher = SHA256()
        while true {
            let d = h.readData(ofLength: 1 << 20)
            if d.isEmpty { break }
            hasher.update(data: d)
        }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }
}

/// Downloads one file to `<name>.part`. A download that stopped continues at the byte where it stopped (HTTP Range).
public final class FileDownloader: NSObject, URLSessionDataDelegate {
    private var session: URLSession!
    private var task: URLSessionDataTask?
    private var handle: FileHandle?
    private var part: URL!
    private var sha: String?
    private var received: Int64 = 0
    private var total: Int64?
    private var httpError: Int?
    private var writeError: String?
    private var progress: ((Int64, Int64?) -> Void)?
    private var completion: ((Result<URL, DownloadError>) -> Void)?
    private var canceled = false

    public override init() {
        super.init()
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 60
        c.httpCookieStorage = nil
        c.urlCache = nil
        session = URLSession(configuration: c, delegate: self, delegateQueue: nil)
    }

    /// `part` is the file that receives the bytes. On success the result is `part` itself, with the checksum checked.
    public func download(_ url: URL, to part: URL, sha256: String?, progress: @escaping (Int64, Int64?) -> Void,
                         completion: @escaping (Result<URL, DownloadError>) -> Void) {
        self.part = part; self.sha = sha256; self.progress = progress; self.completion = completion
        let fm = FileManager.default
        try? fm.createDirectory(at: part.deletingLastPathComponent(), withIntermediateDirectories: true)
        var have: Int64 = 0
        if let a = try? fm.attributesOfItem(atPath: part.path), let n = a[.size] as? NSNumber { have = n.int64Value }
        var req = URLRequest(url: url)
        req.cachePolicy = .reloadIgnoringLocalCacheData
        if have > 0 { req.setValue("bytes=\(have)-", forHTTPHeaderField: "Range") }
        received = have
        task = session.dataTask(with: req)
        task?.resume()
    }

    public func cancel() { canceled = true; task?.cancel() }

    public func urlSession(_ s: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                           completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        let fm = FileManager.default
        guard let http = response as? HTTPURLResponse else { completionHandler(.allow); return }
        switch http.statusCode {
        case 206:
            total = received + max(0, http.expectedContentLength)
        case 200:
            // The server sent the whole file: start the part file again.
            received = 0
            try? fm.removeItem(at: part)
            total = http.expectedContentLength > 0 ? http.expectedContentLength : nil
        case 416:
            // The part file already holds the whole file (or more). The checksum decides.
            total = received
            completionHandler(.cancel); finish(nil); return
        default:
            httpError = http.statusCode
            completionHandler(.cancel); return
        }
        if !fm.fileExists(atPath: part.path) { fm.createFile(atPath: part.path, contents: nil, attributes: [.posixPermissions: 0o600]) }
        handle = try? FileHandle(forWritingTo: part)
        if handle == nil { writeError = "cannot open \(part.lastPathComponent)"; completionHandler(.cancel); return }
        handle?.seekToEndOfFile()
        completionHandler(.allow)
    }

    public func urlSession(_ s: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        do { try handle?.write(contentsOf: data) } catch { writeError = error.localizedDescription; dataTask.cancel(); return }
        received += Int64(data.count)
        progress?(received, total)
    }

    public func urlSession(_ s: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        finish(error)
    }

    private var finished = false
    private func finish(_ error: Error?) {
        if finished { return }
        finished = true
        try? handle?.close(); handle = nil
        session.finishTasksAndInvalidate()
        let done = completion; completion = nil
        if canceled { done?(.failure(.canceled)); return }
        if let c = httpError { done?(.failure(.http(c))); return }
        if let w = writeError { done?(.failure(.file(w))); return }
        if let e = error { done?(.failure(.network(e.localizedDescription))); return }
        if let t = total, received < t { done?(.failure(.network("the connection closed early"))); return }
        if let want = sha {
            guard SHA256File.hex(part) == want else {
                try? FileManager.default.removeItem(at: part)
                done?(.failure(.checksum)); return
            }
        }
        done?(.success(part))
    }
}
