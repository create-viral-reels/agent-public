// Draws the app icon: the mark of the panel (a red rounded shape with a white play triangle).
//   swift scripts/make-icon.swift <out.png>      1024 x 1024
import AppKit

let out = CommandLine.arguments[1]
let size = 1024.0
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(size), pixelsHigh: Int(size), bitsPerSample: 8, samplesPerPixel: 4,
                           hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
// macOS icon grid: the shape is 824 of 1024, with a corner radius of about 185.
let box = NSRect(x: 100, y: 100, width: 824, height: 824)
NSColor(srgbRed: 1, green: 0, blue: 0, alpha: 1).setFill()
NSBezierPath(roundedRect: box, xRadius: 185, yRadius: 185).fill()
// The triangle of the panel logo (viewBox 10: M2 1.2 v7.6 L8.6 5 z), scaled to 44 % of the shape and centred by its mass.
let s = 824 * 0.44 / 7.6
let cx = 512.0 + 0.35 * s, cy = 512.0
func pt(_ x: Double, _ y: Double) -> NSPoint { NSPoint(x: cx + (x - 5.3) * s, y: cy - (y - 5) * s) }
let tri = NSBezierPath()
tri.move(to: pt(2, 1.2)); tri.line(to: pt(2, 8.8)); tri.line(to: pt(8.6, 5)); tri.close()
tri.lineJoinStyle = .round; tri.lineWidth = 28
NSColor.white.setFill(); NSColor.white.setStroke()
tri.fill(); tri.stroke()
NSGraphicsContext.current = nil
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
