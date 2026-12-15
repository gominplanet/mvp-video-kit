// Cut a person out of a video on this Mac, with Apple Vision's person segmentation: a green-screen-style presenter over
// a website or product shots, with no green screen. Free and local: the face goes to no other service.
//
//   swift scripts/person-cutout.swift <in.mp4> <out.mov> [--quality accurate|balanced|fast] [--smooth 0.35]
//        [--frames N] (only the first N frames, for a test) [--matte out-matte.mp4]
//
// Writes ProRes 4444 with alpha (play it in Remotion with OffthreadVideo `transparent`). The mask is upsampled with
// CIEdgePreserveUpsampleFilter against the full frame, so it follows the real edges of the cap, ears and shirt.
// --smooth blends each low-res mask with the one before it, which calms flicker at the edges (0 = off).
// --matte also writes the mask as a plain greyscale video, for checking.
import Foundation
import AVFoundation
import Vision
import CoreImage
import CoreVideo

var args = Array(CommandLine.arguments.dropFirst())
func opt(_ k: String) -> String? { if let i = args.firstIndex(of: k), i + 1 < args.count { return args[i + 1] }; return nil }
guard args.count >= 2 else { print("usage: person-cutout.swift <in.mp4> <out.mov> [--quality accurate] [--smooth 0.35] [--frames N] [--matte m.mp4]"); exit(1) }
let inURL = URL(fileURLWithPath: args[0]), outURL = URL(fileURLWithPath: args[1])
let quality: VNGeneratePersonSegmentationRequest.QualityLevel = ["fast": .fast, "balanced": .balanced][opt("--quality") ?? ""] ?? .accurate
let smooth = Float(opt("--smooth") ?? "0.35") ?? 0.35
let maxFrames = Int(opt("--frames") ?? "") ?? Int.max
let matteURL = opt("--matte").map { URL(fileURLWithPath: $0) }
try? FileManager.default.removeItem(at: outURL)
if let m = matteURL { try? FileManager.default.removeItem(at: m) }

let asset = AVURLAsset(url: inURL)
guard let track = asset.tracks(withMediaType: .video).first else { print("no video track"); exit(1) }
let size = track.naturalSize
let w = Int(size.width), h = Int(size.height)
let reader = try AVAssetReader(asset: asset)
let rout = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
rout.alwaysCopiesSampleData = false
reader.add(rout)
reader.startReading()

func makeWriter(_ url: URL, _ codec: AVVideoCodecType) throws -> (AVAssetWriter, AVAssetWriterInput, AVAssetWriterInputPixelBufferAdaptor) {
  let wr = try AVAssetWriter(outputURL: url, fileType: url.pathExtension == "mp4" ? .mp4 : .mov)
  let inp = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: codec, AVVideoWidthKey: w, AVVideoHeightKey: h])
  inp.expectsMediaDataInRealTime = false
  let ad = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: inp, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h])
  wr.add(inp); wr.startWriting(); wr.startSession(atSourceTime: .zero)
  return (wr, inp, ad)
}
let (writer, input, adaptor) = try makeWriter(outURL, .proRes4444)
let matte = try matteURL.map { try makeWriter($0, .h264) }

let ctx = CIContext(options: [.workingColorSpace: NSNull(), .outputColorSpace: NSNull()])
let request = VNGeneratePersonSegmentationRequest()
request.qualityLevel = quality
request.outputPixelFormat = kCVPixelFormatType_OneComponent8
var prev: [UInt8]? = nil
var n = 0
let t0 = Date()

func append(_ ad: AVAssetWriterInputPixelBufferAdaptor, _ inp: AVAssetWriterInput, _ img: CIImage, _ pts: CMTime) {
  var pb: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool!, &pb)
  ctx.render(img, to: pb!, bounds: CGRect(x: 0, y: 0, width: w, height: h), colorSpace: nil)
  while !inp.isReadyForMoreMediaData { usleep(2000) }
  ad.append(pb!, withPresentationTime: pts)
}

while n < maxFrames, let sb = rout.copyNextSampleBuffer() {
  guard let pb = CMSampleBufferGetImageBuffer(sb) else { continue }
  let pts = CMSampleBufferGetPresentationTimeStamp(sb)
  try VNImageRequestHandler(cvPixelBuffer: pb, options: [:]).perform([request])
  guard let mpb = request.results?.first?.pixelBuffer else { print("no mask at frame \(n)"); exit(1) }
  // temporal smoothing on the small mask
  CVPixelBufferLockBaseAddress(mpb, [])
  let mw = CVPixelBufferGetWidth(mpb), mh = CVPixelBufferGetHeight(mpb), stride = CVPixelBufferGetBytesPerRow(mpb)
  let base = CVPixelBufferGetBaseAddress(mpb)!.assumingMemoryBound(to: UInt8.self)
  var cur = [UInt8](repeating: 0, count: mw * mh)
  for y in 0..<mh { for x in 0..<mw { cur[y * mw + x] = base[y * stride + x] } }
  CVPixelBufferUnlockBaseAddress(mpb, [])
  if smooth > 0, let p = prev, p.count == cur.count {
    for i in 0..<cur.count { cur[i] = UInt8(min(255, Float(cur[i]) * (1 - smooth) + Float(p[i]) * smooth + 0.5)) }
  }
  prev = cur
  let small = CIImage(bitmapData: Data(cur), bytesPerRow: mw, size: CGSize(width: mw, height: mh), format: .L8, colorSpace: nil)
  let frame = CIImage(cvPixelBuffer: pb)
  let up = CIFilter(name: "CIEdgePreserveUpsampleFilter", parameters: [kCIInputImageKey: frame, "inputSmallImage": small,
    "inputSpatialSigma": 3.0, "inputLumaSigma": 0.15])!.outputImage!.cropped(to: frame.extent)
  // the mask as alpha: frame colours, transparent where the mask is 0
  let maskA = up.applyingFilter("CIMaskToAlpha")
  let out = frame.applyingFilter("CIBlendWithAlphaMask", parameters: [kCIInputBackgroundImageKey: CIImage.clear.cropped(to: frame.extent), kCIInputMaskImageKey: maskA])
  // ProRes 4444 alpha is read as straight (not premultiplied): without this the soft edges turn dark (ratio 0.53 at half alpha)
  append(adaptor, input, out.unpremultiplyingAlpha(), pts)
  if let (_, mi, ma) = matte { append(ma, mi, up, pts) }
  n += 1
  if n % 60 == 0 { print("frame \(n)  \(String(format: "%.1f", Date().timeIntervalSince(t0))) s"); fflush(stdout) }
}
input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }; done.wait()
if let (mw, mi, _) = matte { mi.markAsFinished(); mw.finishWriting { done.signal() }; done.wait() }
print("wrote \(n) frames to \(outURL.path) (\(writer.status == .completed ? "ok" : "FAILED \(String(describing: writer.error))"))")
