// 小狐狸：原創像素角色，六種表情。未來可在此加入讀書、聽歌、慶祝、睡覺等場景動作。
const BODY_O = '<g fill="#D98B57"><rect x="1" y="0" width="1" height="1"/><rect x="10" y="0" width="1" height="1"/><rect x="1" y="1" width="2" height="1"/><rect x="9" y="1" width="2" height="1"/><rect x="1" y="2" width="10" height="3"/><rect x="4" y="5" width="4" height="1"/><rect x="12" y="7" width="1" height="1"/><rect x="3" y="8" width="6" height="1"/><rect x="11" y="8" width="3" height="2"/><rect x="2" y="9" width="2" height="2"/><rect x="8" y="9" width="2" height="2"/><rect x="10" y="10" width="4" height="1"/><rect x="2" y="11" width="8" height="1"/></g>';
const BODY_W = '<g fill="#FFF8EE"><rect x="1" y="5" width="3" height="1"/><rect x="8" y="5" width="3" height="1"/><rect x="2" y="6" width="3" height="1"/><rect x="7" y="6" width="3" height="1"/><rect x="3" y="7" width="6" height="1"/><rect x="4" y="9" width="4" height="2"/><rect x="12" y="11" width="2" height="1"/></g>';
const BASE_D = '<rect x="5" y="6" width="2" height="1"/><rect x="2" y="12" width="2" height="1"/><rect x="8" y="12" width="2" height="1"/>';

const FACES = {
  normal: { d: '<rect x="3" y="4" width="1" height="1"/><rect x="8" y="4" width="1" height="1"/>', extra: '' },
  happy: { d: '<rect x="2" y="4" width="1" height="1"/><rect x="3" y="3" width="1" height="1"/><rect x="4" y="4" width="1" height="1"/><rect x="7" y="4" width="1" height="1"/><rect x="8" y="3" width="1" height="1"/><rect x="9" y="4" width="1" height="1"/>', extra: '<g fill="#E8A5A0"><rect x="1" y="5" width="1" height="1"/><rect x="10" y="5" width="1" height="1"/></g>' },
  wink: { d: '<rect x="3" y="4" width="1" height="1"/><rect x="7" y="4" width="3" height="1"/>', extra: '<rect x="12" y="1" width="1" height="1" fill="#F2E3B0" stroke="#4A3F35" stroke-width="0.2"/>' },
  surprised: { d: '<rect x="3" y="3" width="1" height="2"/><rect x="8" y="3" width="1" height="2"/><rect x="5.5" y="7" width="1" height="1"/>', extra: '' },
  cheer: { d: '<rect x="3" y="4" width="1" height="1"/><rect x="8" y="4" width="1" height="1"/><rect x="2" y="2.5" width="2" height="0.5"/><rect x="8" y="2.5" width="2" height="0.5"/>', extra: '<g fill="#F2E3B0" stroke="#4A3F35" stroke-width="0.2"><rect x="12" y="2" width="1" height="1"/><rect x="13" y="1" width="0.8" height="0.8"/></g>' },
  sleepy: { d: '<rect x="2" y="4" width="3" height="0.6"/><rect x="7" y="4" width="3" height="0.6"/>', extra: '<g fill="#5B5470"><rect x="12" y="0" width="2" height="0.5"/><rect x="12.8" y="0.5" width="0.5" height="0.6"/><rect x="12" y="1.1" width="2" height="0.5"/></g>' }
};

export const MOOD_LABEL = { normal: '平常', happy: '開心', wink: '眨眼', surprised: '驚訝', cheer: '加油', sleepy: '想睡' };

export function foxSvg(mood = 'normal', width = 56) {
  const f = FACES[mood] || FACES.normal;
  const h = Math.round(width * 13 / 14);
  return `<svg class="fox fox-${mood}" width="${width}" height="${h}" viewBox="0 0 14 13" shape-rendering="crispEdges" role="img" aria-label="小狐狸（${MOOD_LABEL[mood] || '平常'}）">${BODY_O}${BODY_W}<g fill="#3A2E26">${BASE_D}${f.d}</g>${f.extra}</svg>`;
}
