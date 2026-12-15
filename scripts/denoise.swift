// Voice clean-up for a phone recording: high-pass, spectral noise reduction, gentle presence lift.
// The bundled ffmpeg has no afftdn/highpass/equalizer, and there's no numpy here, so this does it with Accelerate.
//
//   swiftc -O scripts/denoise.swift -o scripts/.bin/denoise
//   scripts/.bin/denoise <in.wav> <out.wav> [reduce_db=16] [strength=1.6]
//
// Input: 16-bit PCM WAV, mono (any rate). Output: 16-bit mono at the same rate.
// Noise profile per frequency bin = mean of the 12% quietest frames (the pauses), so no "noise-only" stretch is needed.
// Gain per bin = 1 - strength * noise/|X|, floored at -reduce_db, smoothed across time (fast attack, slow release)
// and across neighbouring bins, which keeps the "musical noise" artefacts down.
import Foundation
import Accelerate

func readWav(_ path: String) -> (samples: [Float], rate: Int) {
    let d = try! Data(contentsOf: URL(fileURLWithPath: path))
    var i = 12, rate = 48000, ch = 1, bits = 16
    var out: [Float] = []
    while i + 8 <= d.count {
        let id = String(bytes: d[i..<i+4], encoding: .ascii) ?? ""
        let size = Int(d[i+4]) | Int(d[i+5]) << 8 | Int(d[i+6]) << 16 | Int(d[i+7]) << 24
        let body = i + 8
        if id == "fmt " {
            ch = Int(d[body+2]) | Int(d[body+3]) << 8
            rate = Int(d[body+4]) | Int(d[body+5]) << 8 | Int(d[body+6]) << 16 | Int(d[body+7]) << 24
            bits = Int(d[body+14]) | Int(d[body+15]) << 8
        } else if id == "data" {
            precondition(bits == 16, "16-bit WAV only")
            let n = min(size, d.count - body) / 2 / ch
            out = [Float](repeating: 0, count: n)
            d.withUnsafeBytes { (p: UnsafeRawBufferPointer) in
                let s = p.baseAddress!.advanced(by: body).assumingMemoryBound(to: Int16.self)
                for k in 0..<n { var acc: Float = 0; for c in 0..<ch { acc += Float(s[k*ch + c]) }; out[k] = acc / Float(ch) / 32768 }
            }
            break
        }
        i = body + size + (size & 1)
    }
    return (out, rate)
}

func writeWav(_ path: String, _ x: [Float], _ rate: Int) {
    var d = Data()
    func u32(_ v: Int) { var t = UInt32(v).littleEndian; d.append(Data(bytes: &t, count: 4)) }
    func u16(_ v: Int) { var t = UInt16(v).littleEndian; d.append(Data(bytes: &t, count: 2)) }
    d.append("RIFF".data(using: .ascii)!); u32(36 + x.count * 2); d.append("WAVEfmt ".data(using: .ascii)!)
    u32(16); u16(1); u16(1); u32(rate); u32(rate * 2); u16(2); u16(16)
    d.append("data".data(using: .ascii)!); u32(x.count * 2)
    var pcm = [Int16](repeating: 0, count: x.count)
    for k in 0..<x.count { pcm[k] = Int16(max(-32767, min(32767, (x[k] * 32767).rounded()))) }
    pcm.withUnsafeBytes { d.append(contentsOf: $0) }
    try! d.write(to: URL(fileURLWithPath: path))
}

// RBJ biquad, applied in place.
func biquad(_ x: inout [Float], b0: Float, b1: Float, b2: Float, a1: Float, a2: Float) {
    var x1: Float = 0, x2: Float = 0, y1: Float = 0, y2: Float = 0
    for k in 0..<x.count {
        let v = x[k], y = b0*v + b1*x1 + b2*x2 - a1*y1 - a2*y2
        x2 = x1; x1 = v; y2 = y1; y1 = y; x[k] = y
    }
}
func highpass(_ x: inout [Float], _ f: Float, _ sr: Float) {
    let w = 2 * Float.pi * f / sr, q: Float = 0.707, al = sin(w) / (2*q), c = cos(w), a0 = 1 + al
    biquad(&x, b0: (1+c)/2/a0, b1: -(1+c)/a0, b2: (1+c)/2/a0, a1: -2*c/a0, a2: (1-al)/a0)
}
func peaking(_ x: inout [Float], _ f: Float, _ gainDb: Float, _ q: Float, _ sr: Float) {
    let A = pow(10, gainDb/40), w = 2 * Float.pi * f / sr, al = sin(w) / (2*q), c = cos(w), a0 = 1 + al/A
    biquad(&x, b0: (1+al*A)/a0, b1: -2*c/a0, b2: (1-al*A)/a0, a1: -2*c/a0, a2: (1-al/A)/a0)
}

let args = CommandLine.arguments
guard args.count >= 3 else { print("usage: denoise <in.wav> <out.wav> [reduce_db=16] [strength=1.6]"); exit(1) }
let reduceDb = args.count > 3 ? Float(args[3])! : 16
let strength = args.count > 4 ? Float(args[4])! : 1.6
var (x, rate) = readWav(args[1])
let sr = Float(rate)
highpass(&x, 80, sr); highpass(&x, 80, sr)          // 24 dB/oct under 80 Hz: desk thumps, hum, handling

let N = 2048, H = 512, half = N / 2, log2n = vDSP_Length(11)
let fft = vDSP_create_fftsetup(log2n, FFTRadix(kFFTRadix2))!
var win = [Float](repeating: 0, count: N); vDSP_hann_window(&win, vDSP_Length(N), Int32(vDSP_HANN_NORM))
let pad = [Float](repeating: 0, count: N)
let sig = pad + x + pad
let frames = (sig.count - N) / H + 1
var re = [[Float]](), im = [[Float]](), mag = [[Float]]()
re.reserveCapacity(frames); im.reserveCapacity(frames); mag.reserveCapacity(frames)
var energy = [Float]()
for f in 0..<frames {
    var buf = [Float](sig[f*H ..< f*H + N]); vDSP_vmul(buf, 1, win, 1, &buf, 1, vDSP_Length(N))
    var r = [Float](repeating: 0, count: half), m = [Float](repeating: 0, count: half)
    r.withUnsafeMutableBufferPointer { rp in m.withUnsafeMutableBufferPointer { mp in
        var sc = DSPSplitComplex(realp: rp.baseAddress!, imagp: mp.baseAddress!)
        buf.withUnsafeBufferPointer { bp in bp.baseAddress!.withMemoryRebound(to: DSPComplex.self, capacity: half) { vDSP_ctoz($0, 2, &sc, 1, vDSP_Length(half)) } }
        vDSP_fft_zrip(fft, &sc, 1, log2n, FFTDirection(FFT_FORWARD))
    } }
    var a = [Float](repeating: 0, count: half)
    for k in 1..<half { a[k] = sqrt(r[k]*r[k] + m[k]*m[k]) }
    a[0] = abs(r[0])
    re.append(r); im.append(m); mag.append(a)
    var e: Float = 0; vDSP_svesq(a, 1, &e, vDSP_Length(half)); energy.append(e)
}
// Noise profile: the quietest 12% of frames.
let order = energy.indices.sorted { energy[$0] < energy[$1] }
let quiet = Array(order.prefix(max(20, frames * 12 / 100)))
var noise = [Float](repeating: 0, count: half)
for f in quiet { vDSP_vadd(noise, 1, mag[f], 1, &noise, 1, vDSP_Length(half)) }
var qn = Float(quiet.count); vDSP_vsdiv(noise, 1, &qn, &noise, 1, vDSP_Length(half))

let floorG = pow(10, -reduceDb / 20)
var prev = [Float](repeating: 1, count: half)
let attack: Float = 0.6, release: Float = 0.15   // per hop (~10.7 ms at 48 kHz): opens fast, closes over ~70 ms
var out = [Float](repeating: 0, count: sig.count)
var wsum = [Float](repeating: 0, count: sig.count)
var scale: Float = 1 / Float(4 * N)  // vDSP forward x2, inverse xN; undo both
for f in 0..<frames {
    var g = [Float](repeating: 1, count: half)
    for k in 0..<half {
        let m = mag[f][k]
        g[k] = m > 0 ? max(floorG, 1 - strength * noise[k] / m) : floorG
    }
    // smooth across neighbouring bins (3-tap), then across time
    var gs = g
    for k in 1..<(half-1) { gs[k] = 0.25*g[k-1] + 0.5*g[k] + 0.25*g[k+1] }
    for k in 0..<half {
        let c = gs[k] > prev[k] ? attack : release
        gs[k] = prev[k] + c * (gs[k] - prev[k]); prev[k] = gs[k]
    }
    var r = re[f], m = im[f]
    let dc = r[0] * gs[0], ny = m[0] * gs[half-1]   // packed DC / Nyquist
    vDSP_vmul(r, 1, gs, 1, &r, 1, vDSP_Length(half)); vDSP_vmul(m, 1, gs, 1, &m, 1, vDSP_Length(half))
    r[0] = dc; m[0] = ny
    var buf = [Float](repeating: 0, count: N)
    r.withUnsafeMutableBufferPointer { rp in m.withUnsafeMutableBufferPointer { mp in
        var sc = DSPSplitComplex(realp: rp.baseAddress!, imagp: mp.baseAddress!)
        vDSP_fft_zrip(fft, &sc, 1, log2n, FFTDirection(FFT_INVERSE))
        buf.withUnsafeMutableBufferPointer { bp in bp.baseAddress!.withMemoryRebound(to: DSPComplex.self, capacity: half) { vDSP_ztoc(&sc, 1, $0, 2, vDSP_Length(half)) } }
    } }
    vDSP_vsmul(buf, 1, &scale, &buf, 1, vDSP_Length(N))
    for n in 0..<N { out[f*H + n] += buf[n] * win[n]; wsum[f*H + n] += win[n] * win[n] }
}
var y = [Float](repeating: 0, count: x.count)
for n in 0..<x.count { let w = wsum[n + N]; y[n] = w > 1e-6 ? out[n + N] / w * Float(N) / 1.0 : 0 }
// vDSP_hann_window NORM has peak 1; the round trip above leaves a constant factor: match the input's level in speech.
var inRms: Float = 0, outRms: Float = 0
vDSP_rmsqv(x, 1, &inRms, vDSP_Length(x.count)); vDSP_rmsqv(y, 1, &outRms, vDSP_Length(y.count))
var fix = inRms / max(outRms, 1e-9); vDSP_vsmul(y, 1, &fix, &y, 1, vDSP_Length(y.count))
peaking(&y, 250, -2, 1.0, sr)     // a little less boxiness
peaking(&y, 3500, 2.5, 0.9, sr)   // presence: words read clearer on a phone speaker
writeWav(args[2], y, rate)
print(String(format: "denoise: %d frames, noise profile from %d quiet frames, floor -%.0f dB, strength %.2f", frames, quiet.count, reduceDb, strength))
