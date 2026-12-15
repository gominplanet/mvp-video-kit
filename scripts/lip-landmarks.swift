// Lip landmarks for an A/V sync check (Apple Vision, on this Mac). Build once: swiftc -O scripts/lip-landmarks.swift -o scripts/.bin/lip-landmarks
// Then: scripts/.bin/lip-landmarks <video> > lips.txt   (then python3 scripts/lip-offset.py lips.txt <video>)
// Mouth opening per frame with Apple Vision face landmarks. Prints "pts innerGap outerGap faceH" per frame.
// lips <video> [start s] [end s]
import Foundation
import AVFoundation
import Vision
import CoreImage

let args = CommandLine.arguments
let url = URL(fileURLWithPath: args[1])
let t0 = args.count > 2 ? Double(args[2])! : 0
let t1 = args.count > 3 ? Double(args[3])! : 1e9
let asset = AVURLAsset(url: url)
let sem = DispatchSemaphore(value: 0)
var track: AVAssetTrack!
Task { track = try! await asset.loadTracks(withMediaType: .video).first!; sem.signal() }
sem.wait()
var transform = CGAffineTransform.identity
Task { transform = try! await track.load(.preferredTransform); sem.signal() }
sem.wait()
// orientation from the track's rotation
let angle = atan2(transform.b, transform.a) * 180 / .pi
var orient: CGImagePropertyOrientation = .up
if abs(angle - 90) < 1 { orient = .right } else if abs(angle + 90) < 1 { orient = .left } else if abs(abs(angle) - 180) < 1 { orient = .down }
let reader = try! AVAssetReader(asset: asset)
reader.timeRange = CMTimeRange(start: CMTime(seconds: t0, preferredTimescale: 60000), end: CMTime(seconds: min(t1, 1e6), preferredTimescale: 60000))
let out = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange])
out.alwaysCopiesSampleData = false
reader.add(out); reader.startReading()
func gap(_ pts: [CGPoint]) -> CGFloat {   // vertical extent of a lip contour
    guard let mn = pts.map({ $0.y }).min(), let mx = pts.map({ $0.y }).max() else { return -1 }
    return mx - mn
}
while let sb = out.copyNextSampleBuffer() {
    guard let pb = CMSampleBufferGetImageBuffer(sb) else { continue }
    let t = CMSampleBufferGetPresentationTimeStamp(sb).seconds
    let req = VNDetectFaceLandmarksRequest()
    let h = VNImageRequestHandler(cvPixelBuffer: pb, orientation: orient, options: [:])
    try? h.perform([req])
    if let f = (req.results ?? []).max(by: { $0.boundingBox.height < $1.boundingBox.height }), let lm = f.landmarks,
       let inner = lm.innerLips, let outer = lm.outerLips {
        print(String(format: "%.6f %.5f %.5f %.5f", t, gap(inner.normalizedPoints), gap(outer.normalizedPoints), f.boundingBox.height))
    } else {
        print(String(format: "%.6f -1 -1 -1", t))
    }
}
