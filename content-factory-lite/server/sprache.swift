// Spracherkennung von macOS 26 (SpeechAnalyzer), rechnet nur auf dem Mac. Braucht kein Whisper und kein Terminal.
//   cf-sprache <ton.wav> <ausgabe.json> <sprache, z. B. de>
// Ausgabe wie transcribe.py: {"language": "de", "words": [{"w": "Hallo", "s": 0.12, "e": 0.48}, …]}
// Beim ersten Mal lädt macOS die Sprache einmalig von Apple. Fortschritt auf stderr: "laden 40%|" und "frames 40%|".
import AVFoundation
import Foundation
import Speech

func say(_ text: String) { FileHandle.standardError.write((text + "\n").data(using: .utf8)!) }
func fail(_ text: String) -> Never { say("FEHLER: \(text)"); exit(1) }

struct Word: Codable { var w: String; var s: Double; var e: Double }
struct Output: Codable { var language: String; var words: [Word] }

// Die Erkennung liefert Stücke mit Zeit; erst ein Leerzeichen trennt zwei Wörter.
struct Collector {
  var words: [Word] = []
  var open = false
  mutating func add(_ text: String, _ start: Double, _ end: Double) {
    let parts = text.split(separator: " ", omittingEmptySubsequences: true).map(String.init)
    if text.first?.isWhitespace == true { open = false }
    let total = max(1, parts.reduce(0) { $0 + $1.count })
    var at = start
    for (i, p) in parts.enumerated() {
      let stop = at + (end - start) * Double(p.count) / Double(total)
      if (open && i == 0 || p.allSatisfy { $0.isPunctuation }) && !words.isEmpty { words[words.count - 1].w += p; words[words.count - 1].e = max(words[words.count - 1].e, stop) }
      else { words.append(Word(w: p, s: (at * 1000).rounded() / 1000, e: (stop * 1000).rounded() / 1000)) }
      at = stop
    }
    open = text.last?.isWhitespace != true && !parts.isEmpty
  }
}

@available(macOS 26.0, *)
func prepare(_ modules: [any SpeechModule]) async throws {
  guard let request = try await AssetInventory.assetInstallationRequest(supporting: modules) else { return }
  say("laden 0%|")
  let watch = Task { while !Task.isCancelled { say("laden \(Int(request.progress.fractionCompleted * 100))%|"); try? await Task.sleep(for: .milliseconds(700)) } }
  defer { watch.cancel() }
  try await request.downloadAndInstall()
}

@available(macOS 26.0, *)
func listen(_ file: AVAudioFile, _ language: String) async throws -> [Word] {
  let wanted = Locale(identifier: language), length = Double(file.length) / file.processingFormat.sampleRate
  let report: @Sendable (Double) -> Void = { say("frames \(min(99, Int($0 / max(0.1, length) * 100)))%|") }
  func run(_ module: any SpeechModule, _ collect: @escaping @Sendable () async throws -> [Word]) async throws -> [Word] {
    try await prepare([module])
    say("frames 0%|")
    let analyzer = SpeechAnalyzer(modules: [module]), task = Task { try await collect() }
    if let last = try await analyzer.analyzeSequence(from: file) { try await analyzer.finalizeAndFinish(through: last) } else { await analyzer.cancelAndFinishNow() }
    return try await task.value
  }
  if SpeechTranscriber.isAvailable, let locale = await SpeechTranscriber.supportedLocale(equivalentTo: wanted) {
    let t = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [], attributeOptions: [.audioTimeRange])
    return try await run(t) {
      var all = Collector()
      for try await result in t.results {
        for r in result.text.runs { if let time = r.audioTimeRange { all.add(String(result.text[r.range].characters), time.start.seconds, time.end.seconds) } else { all.add(String(result.text[r.range].characters), all.words.last?.e ?? 0, all.words.last?.e ?? 0) } }
        all.open = false
        report(result.range.end.seconds)
      }
      return all.words
    }
  }
  if let locale = await DictationTranscriber.supportedLocale(equivalentTo: wanted) {
    let t = DictationTranscriber(locale: locale, contentHints: [], transcriptionOptions: [.punctuation], reportingOptions: [], attributeOptions: [.audioTimeRange])
    return try await run(t) {
      var all = Collector()
      for try await result in t.results {
        for r in result.text.runs { if let time = r.audioTimeRange { all.add(String(result.text[r.range].characters), time.start.seconds, time.end.seconds) } else { all.add(String(result.text[r.range].characters), all.words.last?.e ?? 0, all.words.last?.e ?? 0) } }
        all.open = false
        report(result.range.end.seconds)
      }
      return all.words
    }
  }
  fail("Diese Sprache kann macOS auf deinem Mac nicht erkennen.")
}

let args = CommandLine.arguments
guard args.count == 4 else { fail("Aufruf: cf-sprache <ton.wav> <ausgabe.json> <sprache>") }
if #available(macOS 26.0, *) {
  do {
    let words = try await listen(try AVAudioFile(forReading: URL(fileURLWithPath: args[1])), args[3])
    try JSONEncoder().encode(Output(language: args[3], words: words)).write(to: URL(fileURLWithPath: args[2]))
  } catch { fail(error.localizedDescription) }
} else { fail("Automatische Untertitel ohne Whisper brauchen macOS 26 oder neuer.") }
