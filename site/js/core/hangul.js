// 韓文字母組字（標準雙式鍵盤）：把按鍵順序（字母陣列）組成韓文字，以及把韓文字拆回按鍵順序。
// 設計：畫面上的文字永遠由「按鍵紀錄」重新組出來，所以退格只要拿掉最後一個字母（逐字母刪除），
// 複合母音（ㅘ＝ㅗ＋ㅏ）、雙終聲（ㄺ＝ㄹ＋ㄱ）、終聲遇母音移到下一字（각＋ㅏ→가가）都會自然正確。
// 這個檔案沒有畫面，也不讀寫任何資料，可以直接用 Node 測試。

export const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
export const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
export const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

// 複合母音、雙終聲：兩個按鍵合成一個字母
const VOWEL_PAIRS = { 'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ' };
const JONG_PAIRS = { 'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ', 'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ', 'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ', 'ㅂㅅ': 'ㅄ' };
const SPLIT = {};
for (const [k, v] of Object.entries({ ...VOWEL_PAIRS, ...JONG_PAIRS })) SPLIT[v] = [k[0], k[1]];

// 標準雙式排列（KS X 5002）。code 是實體鍵盤的按鍵代碼，en 是英文字母對照，shift 是按 Shift 後的字母。
export const LAYOUT = [
  [['KeyQ', 'q', 'ㅂ', 'ㅃ'], ['KeyW', 'w', 'ㅈ', 'ㅉ'], ['KeyE', 'e', 'ㄷ', 'ㄸ'], ['KeyR', 'r', 'ㄱ', 'ㄲ'], ['KeyT', 't', 'ㅅ', 'ㅆ'],
    ['KeyY', 'y', 'ㅛ'], ['KeyU', 'u', 'ㅕ'], ['KeyI', 'i', 'ㅑ'], ['KeyO', 'o', 'ㅐ', 'ㅒ'], ['KeyP', 'p', 'ㅔ', 'ㅖ']],
  [['KeyA', 'a', 'ㅁ'], ['KeyS', 's', 'ㄴ'], ['KeyD', 'd', 'ㅇ'], ['KeyF', 'f', 'ㄹ'], ['KeyG', 'g', 'ㅎ'],
    ['KeyH', 'h', 'ㅗ'], ['KeyJ', 'j', 'ㅓ'], ['KeyK', 'k', 'ㅏ'], ['KeyL', 'l', 'ㅣ']],
  [['KeyZ', 'z', 'ㅋ'], ['KeyX', 'x', 'ㅌ'], ['KeyC', 'c', 'ㅊ'], ['KeyV', 'v', 'ㅍ'], ['KeyB', 'b', 'ㅠ'], ['KeyN', 'n', 'ㅜ'], ['KeyM', 'm', 'ㅡ']]
].map((row) => row.map(([code, en, base, shift]) => ({ code, en, base, shift: shift || null })));

export const KEYS = LAYOUT.flat();
const BY_CODE = Object.fromEntries(KEYS.map((k) => [k.code, k]));
// 每個字母在鍵盤上的位置：{ key, shift }（雙子音、ㅒ、ㅖ 需要 Shift）
export const KEY_OF = {};
for (const k of KEYS) { KEY_OF[k.base] = { key: k, shift: false }; if (k.shift) KEY_OF[k.shift] = { key: k, shift: true }; }

export const isVowel = (j) => JUNG.includes(j);
export const isConsonant = (j) => CHO.includes(j) || (JONG.includes(j) && j !== '');
export const isJamo = (j) => typeof j === 'string' && j.length === 1 && !!KEY_OF[j];

/** 實體鍵盤：按鍵代碼＋Shift → 字母；不是韓文鍵回傳 null */
export function jamoFromCode(code, shift = false) {
  const k = BY_CODE[code];
  if (!k) return null;
  return shift && k.shift ? k.shift : k.base;
}

function syllableChar(s) {
  if (s.cho && s.jung) return String.fromCharCode(0xAC00 + (CHO.indexOf(s.cho) * 21 + JUNG.indexOf(s.jung)) * 28 + JONG.indexOf(s.jong || ''));
  return s.cho || s.jung || '';
}

/**
 * 把按鍵紀錄組成文字。keys 是字母或其他字元（空白、標點）組成的陣列。
 * 回傳 { text, composing }：composing 是最後一個字還在組字中（可以再加字母）時，它在 text 中的位置，否則為 -1。
 */
export function compose(keys) {
  const out = [];
  let s = null; // 目前組字中的字：{ cho, jung, jong }
  const flush = () => { if (s) out.push(syllableChar(s)); s = null; };
  for (const k of keys) {
    if (!isJamo(k)) { flush(); out.push(k); continue; }
    if (isVowel(k)) {
      if (!s) { s = { cho: '', jung: k, jong: '' }; continue; }
      if (s.cho && !s.jung) { s.jung = k; continue; }
      if (s.jung && !s.jong) {
        const pair = VOWEL_PAIRS[s.jung + k];
        if (pair) { s.jung = pair; continue; }
        flush(); s = { cho: '', jung: k, jong: '' }; continue;
      }
      // 有終聲：終聲（或雙終聲的後一半）移到下一個字當初聲
      let move = s.jong;
      if (SPLIT[s.jong]) { s.jong = SPLIT[move][0]; move = SPLIT[move][1]; } else s.jong = '';
      flush(); s = { cho: move, jung: k, jong: '' }; continue;
    }
    // 子音
    if (!s) { s = { cho: k, jung: '', jong: '' }; continue; }
    if (!s.jung) { flush(); s = { cho: k, jung: '', jong: '' }; continue; }
    if (!s.cho) { flush(); s = { cho: k, jung: '', jong: '' }; continue; }
    if (!s.jong) {
      if (JONG.includes(k)) { s.jong = k; continue; }
      flush(); s = { cho: k, jung: '', jong: '' }; continue;
    }
    const pair = JONG_PAIRS[s.jong + k];
    if (pair) { s.jong = pair; continue; }
    flush(); s = { cho: k, jung: '', jong: '' };
  }
  let composing = -1;
  if (s) { composing = out.length; flush(); }
  return { text: out.join(''), composing };
}

/** 拆解一個韓文字：{ cho, jung, jong }；不是完整韓文字回傳 null */
export function decompose(ch) {
  const c = ch.charCodeAt(0) - 0xAC00;
  if (c < 0 || c > 11171) return null;
  return { cho: CHO[Math.floor(c / 588)], jung: JUNG[Math.floor((c % 588) / 28)], jong: JONG[c % 28] };
}

/** 文字 → 按鍵順序（複合母音、雙終聲拆成兩個按鍵；雙子音維持一個字母，按鍵時要加 Shift） */
export function toKeys(text) {
  const keys = [];
  for (const ch of text) {
    const d = decompose(ch);
    if (!d) { keys.push(ch); continue; }
    keys.push(d.cho, ...(SPLIT[d.jung] || [d.jung]));
    if (d.jong) keys.push(...(SPLIT[d.jong] || [d.jong]));
  }
  return keys;
}

/** 顯示用拆解：한 → 「ㅎ+ㅏ+ㄴ」；닭 → 「ㄷ+ㅏ+ㄺ」 */
export function explain(ch) {
  const d = decompose(ch);
  if (!d) return ch;
  return [d.cho, d.jung, d.jong].filter(Boolean).join('+');
}

/** 和正確答案比較按鍵：回傳第一個不一樣的位置（完全相同時為 keys.length；打太多時為 target.length） */
export function firstMismatch(typedKeys, targetKeys) {
  const n = Math.min(typedKeys.length, targetKeys.length);
  for (let i = 0; i < n; i++) if (typedKeys[i] !== targetKeys[i]) return i;
  return typedKeys.length > targetKeys.length ? targetKeys.length : n;
}
