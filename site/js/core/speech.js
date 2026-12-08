// 韓語朗讀：使用瀏覽器內建語音（機器語音，非真人錄音）。
let voice = null;

function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => v.lang === 'ko-KR') || vs.find((v) => v.lang && v.lang.startsWith('ko')) || null;
  return voice;
}

if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

export function ttsAvailable() { return 'speechSynthesis' in window; }

export function stopSpeak() { if (ttsAvailable()) speechSynthesis.cancel(); }

export function speak(text, rate = 0.9, onend) {
  if (!ttsAvailable()) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (onend) { u.onend = () => onend(true); u.onerror = () => onend(false); }
  u.lang = 'ko-KR';
  u.rate = rate;
  if (voice || pickVoice()) u.voice = voice;
  speechSynthesis.speak(u);
  return true;
}
