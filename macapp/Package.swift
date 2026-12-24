// swift-tools-version:5.9
// Create Viral Reels for Mac: the panel in a native window, the first-run setup and the menu bar item.
// CVRCore holds all logic that has no window (setup state, progress, detection of the agent), so tests need no screen.
import PackageDescription

let package = Package(
    name: "CreateViralReelsMac",
    platforms: [.macOS(.v13)],
    targets: [
        // CVR_TEST_HOOKS: the test home, the stub server and the other CVR_APP_* variables. A debug build has them
        // (the unit tests and the app tests use it). A release build does not: see AppEnvironment.testHooksCompiled.
        .target(name: "CVRCore", path: "Sources/CVRCore", swiftSettings: [.define("CVR_TEST_HOOKS", .when(configuration: .debug))],
                linkerSettings: [.linkedLibrary("sqlite3")]),
        .executableTarget(name: "CreateViralReels", dependencies: ["CVRCore"], path: "Sources/CreateViralReels",
                          swiftSettings: [.define("CVR_TEST_HOOKS", .when(configuration: .debug))]),
        .testTarget(name: "CVRCoreTests", dependencies: ["CVRCore"], path: "Tests/CVRCoreTests"),
    ]
)
