// Gespräch im Nachrichten-Sticker. Gespeichert als Text, eine Nachricht pro Zeile; „↩ “ davor = Antwort (links).
// So bleiben ältere Projekte ohne Antworten unverändert.
const MARK = '↩';
export const CHAT_START = 0.35, CHAT_GAP = 0.75; // s
export const parseChat = (text) => String(text ?? '').split('\n').map((l) => (l.trimStart().startsWith(MARK) ? { reply: true, text: l.trimStart().slice(1).replace(/^ /, '') } : { reply: false, text: l }));
export const formatChat = (msgs) => msgs.map((m) => (m.reply ? `${MARK} ${m.text}` : m.text)).join('\n');
export const visibleChat = (text) => parseChat(text).map((m) => ({ ...m, text: m.text.trim() })).filter((m) => m.text);
// So lange muss der Clip mindestens sein, damit auch die letzte Nachricht noch lesbar ist
export const chatDuration = (n) => CHAT_START + n * CHAT_GAP + 1;
