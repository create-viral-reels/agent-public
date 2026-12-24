import Foundation

/// What the window does with a navigation. The rules have no WebKit type, so a unit test can run them.
public enum NavDecision: Equatable { case allow, cancel, external, download }

public struct NavRequest {
    public var url: URL
    /// The frame that asked is the main frame of the window (not an embedded frame).
    public var sourceIsMainFrame: Bool
    /// The frame that gets the page: true = the main frame, false = an embedded frame, nil = a new window.
    public var targetIsMainFrame: Bool?
    /// The user clicked a link (not a script that set the location, and not a redirect).
    public var userClick: Bool
    public var wantsDownload: Bool
    public init(url: URL, sourceIsMainFrame: Bool, targetIsMainFrame: Bool?, userClick: Bool, wantsDownload: Bool = false) {
        self.url = url; self.sourceIsMainFrame = sourceIsMainFrame; self.targetIsMainFrame = targetIsMainFrame
        self.userClick = userClick; self.wantsDownload = wantsDownload
    }
}

/// The panel shows pages of other sites in embedded frames (a social embed, a preview of generated HTML). A script in
/// such a frame must not open a program of the Mac, the browser of the user or a download. Thus:
///  - only the main frame can send a URL to macOS, and only with these schemes: http, https, mailto, claude,
///  - mailto and claude (the "Open Claude Code" link of the panel) need a click of the user,
///  - a download starts only from the main frame while the window shows the panel.
public struct NavPolicy {
    public let server: URL
    public let resourcesPath: String
    public init(server: URL, resourcesPath: String) { self.server = server; self.resourcesPath = resourcesPath }

    public static let clickSchemes: Set<String> = ["mailto", "claude"]

    public func isServer(_ u: URL) -> Bool { u.scheme == server.scheme && u.host == server.host && u.port == server.port }

    /// `pageIsPanel`: the main document of the window is a page of the server.
    public func decide(_ r: NavRequest, pageIsPanel: Bool) -> NavDecision {
        if r.wantsDownload { return allowsDownload(fromMainFrame: r.sourceIsMainFrame, pageIsPanel: pageIsPanel) ? .download : .cancel }
        let scheme = (r.url.scheme ?? "").lowercased()
        switch scheme {
        case "file":
            // only the pages of the app itself, and only as the page of the window
            // (no path clean-up here: it also changes "/private/tmp" to "/tmp". A path with ".." is refused.)
            return r.targetIsMainFrame == true && !r.url.pathComponents.contains("..") && r.url.path.hasPrefix(resourcesPath) ? .allow : .cancel
        case "about", "blob", "data":
            return r.targetIsMainFrame == nil && !r.sourceIsMainFrame ? .cancel : .allow
        case "http", "https":
            if r.targetIsMainFrame == false { return .allow }                 // an embed loads in its own frame
            if isServer(r.url) { return r.sourceIsMainFrame || r.targetIsMainFrame == true ? .allow : .cancel }
            return r.sourceIsMainFrame ? .external : .cancel                   // another site: the browser of the user
        default:
            return NavPolicy.clickSchemes.contains(scheme) && r.sourceIsMainFrame && r.userClick ? .external : .cancel
        }
    }

    public func allowsDownload(fromMainFrame: Bool, pageIsPanel: Bool) -> Bool { fromMainFrame && pageIsPanel }
}
