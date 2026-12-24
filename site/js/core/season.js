// 季節與節日（地圖 V3）：依月份自動切換，也可以手動選。設定存在 settings.mapSeason／settings.mapHoliday，只影響外觀。
export const SEASONS = [['spring', '春', '봄'], ['summer', '夏', '여름'], ['autumn', '秋', '가을'], ['winter', '冬', '겨울']];
export const SEASON_IDS = SEASONS.map(([id]) => id);

// 節日限定：when(月, 日, 農曆月日) 為真的日子自動出現
export const HOLIDAYS = [
  { id: 'christmas', zh: '聖誕節', name: '크리스마스', ko: '메리 크리스마스! 따뜻한 하루 보내세요.', line: '聖誕快樂！祝你有溫暖的一天。', when: (m, d) => m === 12 && d >= 18 && d <= 26 },
  { id: 'newyear', zh: '新年', name: '새해', ko: '새해에도 차곡차곡 함께해요!', line: '新的一年也一起一點一滴累積吧！', when: (m, d) => (m === 12 && d >= 30) || (m === 1 && d <= 3) },
  { id: 'hangul', zh: '韓文日', name: '한글날', ko: '한글날이에요! 한글을 같이 써 볼까요?', line: '今天是韓文日！要不要一起寫寫韓文？', when: (m, d) => m === 10 && d >= 7 && d <= 9 },
  { id: 'seollal', zh: '春節', name: '설날', ko: '새해 복 많이 받으세요!', line: '新年快樂，福氣滿滿！', lunar: '1/1' },
  { id: 'chuseok', zh: '中秋', name: '추석', ko: '풍성한 한가위 보내세요!', line: '祝你有個豐盛的中秋！', lunar: '8/15' }
];
export const holidayInfo = (id) => HOLIDAYS.find((x) => x.id === id) || null;

export function seasonOf(date = new Date()) {
  const m = date.getMonth() + 1;
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
}

// 韓國農曆（단기）由瀏覽器換算，不用每年更新日期表；瀏覽器不支援時，農曆節日只能手動選
let fmt;
function lunar(date) {
  try {
    fmt = fmt || new Intl.DateTimeFormat('en-u-ca-dangi', { month: 'numeric', day: 'numeric' });
    return /dangi/.test(fmt.resolvedOptions().calendar) ? fmt.format(date) : '';
  } catch { return ''; }
}
// 春節、中秋是三天連假：前一天到後一天都算
export function holidayOf(date = new Date()) {
  const m = date.getMonth() + 1, d = date.getDate();
  const near = [-1, 0, 1].map((n) => lunar(new Date(date.getFullYear(), date.getMonth(), d + n, 12)));
  const x = HOLIDAYS.find((k) => (k.lunar ? near.includes(k.lunar) : k.when(m, d)));
  return x ? x.id : null;
}

// 設定 → 現在要顯示的季節與節日。mapSeason：auto 或季節 id；mapHoliday：auto、off 或節日 id
export function currentLook(settings, date = new Date()) {
  const s = settings.mapSeason, hd = settings.mapHoliday;
  return {
    season: SEASON_IDS.includes(s) ? s : seasonOf(date),
    holiday: hd === 'off' ? null : holidayInfo(hd) ? hd : holidayOf(date)
  };
}
