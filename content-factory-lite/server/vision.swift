// Freistellen mit Apple Vision (lokal, ohne Download).
//   cf-vision photo <eingabe> <ausgabe.png>   Vordergrund (Person/Produkt) freistellen, PNG mit Transparenz
//   cf-vision teile <eingabe> <maske.png>    Maske des Vordergrunds, dazu Gesicht, Hände und Körper als JSON nach stdout
//   cf-vision video <breite> <höhe> [accurate|balanced]
//                                             liest BGRA-Frames von stdin, schreibt Personen-Masken (Graustufen) nach stdout
// Wird vom Server bei Bedarf mit swiftc gebaut.
import Foundation
import Vision
import CoreImage
import CoreImage.CIFilterBuiltins
import CoreVideo
import ImageIO
import UniformTypeIdentifiers

func fail(_ msg: String) -> Never {
  FileHandle.standardError.write((msg + "\n").data(using: .utf8)!)
  exit(1)
}

let args = CommandLine.arguments
guard args.count >= 2 else { fail("Aufruf: cf-vision photo|teile|video …") }

if args[1] == "photo" {
  guard args.count == 4 else { fail("Aufruf: cf-vision photo <eingabe> <ausgabe.png>") }
  guard #available(macOS 14.0, *) else { fail("Freistellen von Fotos braucht macOS 14 oder neuer") }
  let url = URL(fileURLWithPath: args[2])
  let handler = VNImageRequestHandler(url: url)
  let request = VNGenerateForegroundInstanceMaskRequest()
  do { try handler.perform([request]) } catch { fail("Vision-Fehler: \(error.localizedDescription)") }
  guard let result = request.results?.first, !result.allInstances.isEmpty else { fail("Kein Vordergrund gefunden") }
  let buffer: CVPixelBuffer
  do { buffer = try result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: true) }
  catch { fail("Maske fehlgeschlagen: \(error.localizedDescription)") }
  let ci = CIImage(cvPixelBuffer: buffer)
  let ctx = CIContext()
  guard let cg = ctx.createCGImage(ci, from: ci.extent),
        let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: args[3]) as CFURL, UTType.png.identifier as CFString, 1, nil)
  else { fail("PNG konnte nicht geschrieben werden") }
  CGImageDestinationAddImage(dest, cg, nil)
  if !CGImageDestinationFinalize(dest) { fail("PNG konnte nicht geschrieben werden") }
  exit(0)
}

if args[1] == "teile" {
  guard args.count == 4 else { fail("Aufruf: cf-vision teile <eingabe> <maske.png>") }
  guard #available(macOS 14.0, *) else { fail("Freistellen von Fotos braucht macOS 14 oder neuer") }
  let handler = VNImageRequestHandler(url: URL(fileURLWithPath: args[2]))
  let mask = VNGenerateForegroundInstanceMaskRequest(), face = VNDetectFaceLandmarksRequest()
  let hand = VNDetectHumanHandPoseRequest(), body = VNDetectHumanBodyPoseRequest()
  hand.maximumHandCount = 4
  do { try handler.perform([mask]) } catch { fail("Vision-Fehler: \(error.localizedDescription)") }
  guard let result = mask.results?.first, !result.allInstances.isEmpty else { fail("Kein Vordergrund gefunden") }
  // Gesicht, Hände und Körper sind nur Hilfen: findet Vision nichts, bleibt die Liste leer
  for r in [face, hand, body] as [VNRequest] { try? handler.perform([r]) }
  guard let buffer = try? result.generateScaledMaskForImage(forInstances: result.allInstances, from: handler) else { fail("Maske fehlgeschlagen") }
  let ci = CIImage(cvPixelBuffer: buffer), ctx = CIContext()
  guard let cg = ctx.createCGImage(ci, from: ci.extent, format: .L8, colorSpace: CGColorSpace(name: CGColorSpace.linearGray)!),
        let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: args[3]) as CFURL, UTType.png.identifier as CFString, 1, nil)
  else { fail("Maske konnte nicht geschrieben werden") }
  CGImageDestinationAddImage(dest, cg, nil)
  if !CGImageDestinationFinalize(dest) { fail("Maske konnte nicht geschrieben werden") }
  func xy(_ p: CGPoint) -> [Double] { [Double(p.x), 1 - Double(p.y)] }
  let faces = (face.results ?? []).map { f -> [String: Any] in
    let b = f.boundingBox
    let contour = f.landmarks?.faceContour?.normalizedPoints.map { xy(CGPoint(x: b.minX + $0.x * b.width, y: b.minY + $0.y * b.height)) } ?? []
    return ["box": [b.minX, 1 - b.maxY, b.width, b.height].map { Double($0) }, "contour": contour]
  }
  let hands = (hand.results ?? []).map { h in
    ((try? h.recognizedPoints(.all)) ?? [:]).filter { $0.value.confidence > 0.3 }.reduce(into: [String: [Double]]()) { $0[$1.key.rawValue.rawValue] = xy($1.value.location) }
  }
  let bodies = (body.results ?? []).map { h in
    ((try? h.recognizedPoints(.all)) ?? [:]).filter { $0.value.confidence > 0.2 }.reduce(into: [String: [Double]]()) { $0[$1.key.rawValue.rawValue] = xy($1.value.location) }
  }
  let json = try! JSONSerialization.data(withJSONObject: ["faces": faces, "hands": hands, "bodies": bodies])
  FileHandle.standardOutput.write(json)
  exit(0)
}

if args[1] == "video" {
  guard args.count >= 4, let w = Int(args[2]), let h = Int(args[3]) else { fail("Aufruf: cf-vision video <breite> <höhe> [accurate|balanced]") }
  let frameBytes = w * h * 4
  let input = FileHandle.standardInput
  let output = FileHandle.standardOutput
  let request = VNGeneratePersonSegmentationRequest()
  request.qualityLevel = args.count > 4 && args[4] == "balanced" ? .balanced : .accurate
  request.outputPixelFormat = kCVPixelFormatType_OneComponent8
  // Sequenz-Handler: Vision glättet die Maske über mehrere Frames (weniger Flackern an den Kanten)
  let sequence = VNSequenceRequestHandler()
  let ctx = CIContext(options: [.workingColorSpace: NSNull()])
  let upsample = CIFilter.edgePreserveUpsample()
  upsample.spatialSigma = 4
  upsample.lumaSigma = 0.12
  var mask = [UInt8](repeating: 0, count: w * h)
  var frame = 0

  func readExactly(_ n: Int) -> Data? {
    var data = Data(capacity: n)
    while data.count < n {
      let chunk = input.readData(ofLength: n - data.count)
      if chunk.isEmpty { return nil }
      data.append(chunk)
    }
    return data
  }

  while let data = readExactly(frameBytes) {
    var pb: CVPixelBuffer?
    CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_32BGRA, nil, &pb)
    guard let pixel = pb else { fail("Speicherfehler") }
    CVPixelBufferLockBaseAddress(pixel, [])
    let dst = CVPixelBufferGetBaseAddress(pixel)!
    let stride = CVPixelBufferGetBytesPerRow(pixel)
    data.withUnsafeBytes { src in
      for y in 0..<h { memcpy(dst + y * stride, src.baseAddress! + y * w * 4, w * 4) }
    }
    CVPixelBufferUnlockBaseAddress(pixel, [])

    do { try sequence.perform([request], on: pixel) } catch { fail("Vision-Fehler bei Frame \(frame): \(error.localizedDescription)") }
    if let m = request.results?.first?.pixelBuffer {
      // Maske ist kleiner als das Bild: entlang der echten Bildkanten hochrechnen statt nur weich skalieren
      upsample.inputImage = CIImage(cvPixelBuffer: pixel)
      upsample.smallImage = CIImage(cvPixelBuffer: m)
      let out = upsample.outputImage!
      mask.withUnsafeMutableBytes { buf in
        ctx.render(out, toBitmap: buf.baseAddress!, rowBytes: w, bounds: CGRect(x: 0, y: 0, width: w, height: h), format: .L8, colorSpace: nil)
      }
    } else {
      for i in 0..<mask.count { mask[i] = 0 }
    }
    output.write(Data(mask))
    frame += 1
    if frame % 15 == 0 { FileHandle.standardError.write("frame \(frame)\n".data(using: .utf8)!) }
  }
  exit(0)
}

fail("Unbekannter Befehl \(args[1])")
