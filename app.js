'use strict';
/* =========================================================
 * 냉장고 지킴이 — 냉장고·펜트리·수납장 식재료 관리
 * 데이터는 이 기기의 브라우저(localStorage)에만 저장됩니다.
 * 카메라 사진은 인식에만 쓰고 저장하지 않습니다.
 * ========================================================= */

/* ---------- 보관 장소 ---------- */
const STORAGES = [
  { id: 'fridge',  name: '냉장실',     icon: '🥛', spots: ['1번칸', '2번칸', '3번칸', '야채칸', '과일칸'], dish: true },
  { id: 'freezer', name: '냉동실',     icon: '🧊', spots: ['얼음칸', '반찬칸', '1번칸', '2번칸'], dish: true },
  { id: 'kimchi',  name: '김치냉장고', icon: '🥬', spots: ['1번칸', '2번칸', '3번칸', '4번칸', '5번칸', '곡식칸'], dish: true },
  { id: 'upper',   name: '상부장',     icon: '🗄️', spots: [], dish: false },
  { id: 'pantry',  name: '펜트리',     icon: '🥫', spots: [], dish: false },
];
const ST = Object.fromEntries(STORAGES.map(s => [s.id, s]));
const DISH_STORAGES = STORAGES.filter(s => s.dish);

/* ---------- 반찬 소비기한 규칙 (일)  [냉장, 냉동, 김치냉장고] ----------
 * '$글자' = 이름이 그 글자로 끝날 때만 매칭 (예: '$국' → 미역국 O, 국수 X)
 * 위에서부터 먼저 걸리는 규칙을 사용합니다. */
const DISH_RULES = [
  { label: '국·찌개·탕류',   kw: ['찌개', '전골', '$국', '$탕', '국밥', '곰국', '사골'], d: [3, 30, 4] },
  { label: '밥·죽류',        kw: ['볶음밥', '$밥', '$죽', '주먹밥', '김밥'], d: [1, 30, 2] },
  { label: '전·튀김류',      kw: ['$전', '부침', '튀김', '동그랑땡', '까스', '너비아니'], d: [2, 30, 3] },
  { label: '찜류',           kw: ['$찜'], d: [3, 30, 4] },
  { label: '겉절이',         kw: ['겉절이'], d: [5, 30, 7] },
  { label: '소박이',         kw: ['소박이'], d: [7, 30, 14] },
  { label: '김치류',         kw: ['$김치', '깍두기', '석박지', '총각', '동치미', '나박'], d: [30, 90, 90] },
  { label: '장아찌·절임류',  kw: ['장아찌', '짱아찌', '절임', '피클', '초절임'], d: [30, 90, 60] },
  { label: '젓갈류',         kw: ['젓갈', '$젓', '명란', '창란', '오징어젓'], d: [30, 90, 60] },
  { label: '장조림',         kw: ['장조림'], d: [7, 30, 10] },
  { label: '계란 요리',      kw: ['계란', '달걀', '메추리알', '스크램블'], d: [2, 30, 3] },
  { label: '고기·해산물 요리', kw: ['불고기', '제육', '갈비', '수육', '보쌈', '닭', '오리', '돼지', '소고기', '쇠고기', '오징어볶음', '낙지', '쭈꾸미', '주꾸미', '생선', '고등어', '갈치', '연어'], d: [3, 30, 4] },
  { label: '조림·자반류',    kw: ['조림', '자반', '콩자반'], d: [7, 30, 10] },
  { label: '볶음류',         kw: ['볶음', '멸치', '진미채', '오징어채', '건새우'], d: [7, 30, 10] },
  { label: '나물·무침류',    kw: ['나물', '무침', '생채', '시금치', '콩나물', '숙주', '고사리', '도라지', '취나물', '비빔'], d: [3, 30, 4] },
  { label: '잡채·면요리',    kw: ['잡채', '국수', '파스타', '스파게티', '떡볶이'], d: [2, 30, 3] },
  { label: '카레·스튜류',    kw: ['카레', '커리', '스튜', '짜장', '수프', '스프'], d: [3, 30, 4] },
  { label: '샐러드',         kw: ['샐러드', '샌드위치'], d: [1, 14, 2] },
  { label: '소스·양념장',    kw: ['양념장', '소스', '드레싱', '잼', '$청', '맛간장'], d: [14, 90, 21] },
];
const DEFAULT_DISH = { label: '일반 반찬', d: [3, 30, 4] };
const SIDX = { fridge: 0, freezer: 1, kimchi: 2 };

const COMMON_DISHES = ['멸치볶음', '진미채볶음', '어묵볶음', '소시지볶음', '감자볶음', '장조림', '메추리알장조림', '콩자반', '연근조림', '감자조림',
  '시금치나물', '콩나물무침', '무생채', '오이무침', '고사리나물', '잡채', '계란말이', '계란찜', '김치찌개', '된장찌개', '미역국', '소고기무국',
  '불고기', '제육볶음', '갈비찜', '배추김치', '깍두기', '오이소박이', '겉절이', '깻잎장아찌', '동그랑땡', '호박전', '카레', '밥'];

/* ---------- 가공식품 기본 소비기한 (제조일 기준, 일) — 제품 정보가 없을 때 추정용 ---------- */
const PRODUCT_RULES = [
  { label: '우유',        kw: ['우유', '밀크'], days: 10 },
  { label: '요거트',      kw: ['요거트', '요구르트', '요플레', '불가리스'], days: 18 },
  { label: '두부',        kw: ['두부', '순두부'], days: 14 },
  { label: '계란',        kw: ['계란', '달걀', '란'], days: 45 },
  { label: '빵',          kw: ['빵', '식빵', '베이글', '케이크'], days: 5 },
  { label: '어묵',        kw: ['어묵', '오뎅'], days: 30 },
  { label: '햄·소시지',   kw: ['햄', '소시지', '베이컨', '스팸'], days: 60 },
  { label: '치즈',        kw: ['치즈'], days: 120 },
  { label: '면류',        kw: ['라면', '면', '우동', '국수', '파스타'], days: 180 },
  { label: '과자',        kw: ['과자', '스낵', '쿠키', '칩', '크래커', '초콜릿'], days: 270 },
  { label: '음료',        kw: ['주스', '음료', '사이다', '콜라', '커피', '차'], days: 270 },
  { label: '통조림',      kw: ['통조림', '참치', '캔', '골뱅이'], days: 1095 },
  { label: '소스·장류',   kw: ['소스', '케찹', '케첩', '마요', '간장', '된장', '고추장', '쌈장', '드레싱', '식초', '굴소스'], days: 365 },
  { label: '곡물·가루',   kw: ['쌀', '현미', '잡곡', '귀리', '밀가루', '부침가루', '튀김가루', '전분'], days: 365 },
  { label: '냉동식품',    kw: ['냉동', '만두', '너겟', '돈까스', '아이스'], days: 270 },
];

/* ---------- 유틸 ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayISO = () => iso(new Date());
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const addMonths = (s, n) => {
  const d = parseISO(s); const day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last)); return iso(addDaysDate(d, -1));
};
const addDaysDate = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dDiff = s => Math.round((parseISO(s) - parseISO(todayISO())) / 864e5);
const shortDate = s => s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : '';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const norm = s => (s || '').replace(/\s/g, '');
const matchKw = (name, kw) => kw.startsWith('$') ? name.endsWith(kw.slice(1)) : name.includes(kw);

function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
function loadScript(src) {
  return new Promise((ok, fail) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => fail(new Error('스크립트 로드 실패: ' + src));
    document.head.appendChild(s);
  });
}

/* ---------- 저장소 ---------- */
const LS = { hist: 'fk_history', items: 'fk_items', codes: 'fk_barcodes', set: 'fk_settings', last: 'fk_last' };
const read = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

let items = read(LS.items, []);
let logs = read(LS.hist, []);              // 다 먹음/버림 기록
let codeBook = read(LS.codes, {});          // 바코드 → {name, shelf}
let settings = Object.assign({ apiKey: '', autoSave: true }, read(LS.set, {}));
let last = Object.assign({ dishStorage: 'fridge', dishSpot: '', prodStorage: 'fridge', prodSpot: '' }, read(LS.last, {}));
const saveItems = () => write(LS.items, items);

/* ---------- 소비기한 계산 ---------- */
function dishRule(name) {
  const n = norm(name);
  if (!n) return null;
  return DISH_RULES.find(r => r.kw.some(k => matchKw(n, k))) || DEFAULT_DISH;
}
function dishShelf(name, storage) {
  const r = dishRule(name); if (!r) return null;
  return { days: r.d[SIDX[storage]], label: r.label };
}
function productRule(name) {
  const n = norm(name);
  return PRODUCT_RULES.find(r => r.kw.some(k => k.length === 1 ? n.endsWith(k) : n.includes(k)));
}
// shelf: {days} | {months}
function applyShelf(from, shelf) {
  if (shelf.months) return addMonths(from, shelf.months);
  return addDays(from, shelf.days);
}
function shelfText(shelf) { return shelf.months ? `${shelf.months}개월` : `${shelf.days}일`; }
function parseShelfText(txt) {                 // "제조일로부터 12개월" 등
  if (!txt) return null;
  const t = txt.replace(/\s/g, ''); let m;
  if ((m = t.match(/(\d+)년/))) return { months: +m[1] * 12 };
  if ((m = t.match(/(\d+)개월/))) return { months: +m[1] };
  if ((m = t.match(/(\d+)일/))) return { days: +m[1] };
  if (/시간/.test(t)) return { days: 1 };
  return null;
}

function level(exp) {
  if (!exp) return 'none';
  const d = dDiff(exp);
  if (d <= 0) return 'bad';
  if (d <= 3) return 'warn';
  if (d <= 7) return 'soon';
  return 'ok';
}
function ddayText(exp) {
  if (!exp) return '기한 없음';
  const d = dDiff(exp);
  if (d === 0) return 'D-DAY';
  return d > 0 ? `D-${d}` : `${-d}일 지남`;
}

/* =========================================================
 * 아이콘 (라인 SVG)
 * ========================================================= */
const svg = (p, w = 24) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICON = {
  fridge:  '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M5 10h14M8.5 5.5v2M8.5 13v3"/>',
  freezer: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M3.6 10.3l3.3-.9-.9-3.3M20.4 13.7l-3.3.9.9 3.3M3.6 13.7l3.3.9-.9 3.3M20.4 10.3l-3.3-.9.9-3.3"/>',
  kimchi:  '<path d="M7 6.5h10"/><path d="M6 4.5c0-.6.4-1 1-1h10c.6 0 1 .4 1 1v2H6z"/><path d="M6.5 8.5C4.5 10 4 12 4 14.5 4 18.5 7 21 12 21s8-2.5 8-6.5c0-2.5-.5-4.5-2.5-6"/><path d="M8 14h8"/>',
  upper:   '<rect x="2.5" y="5" width="19" height="12" rx="1.5"/><path d="M12 5v12M10 10v2M14 10v2"/>',
  pantry:  '<path d="M4 21h16"/><rect x="4.5" y="9" width="6" height="12" rx="1"/><path d="M5.5 9V6.5h4V9M6 4h3"/><rect x="13" y="13" width="6.5" height="8" rx="1.2"/><path d="M14 13v-2h4.5v2"/>',
  cal:     '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  calchk:  '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  camera:  '<path d="M4 8h3l2-2.5h6L17 8h3a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 8z"/><circle cx="12" cy="13.5" r="3.6"/>',
  home:    '<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
  log:     '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.8h6V4M9 13l2 2 4-4"/>',
  gear:    '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5l1.6 2.3 2.7-.7.6 2.7 2.6 1-.9 2.6L20.5 12l-1.9 1.9.9 2.6-2.6 1-.6 2.7-2.7-.7L12 21.5l-1.6-2.3-2.7.7-.6-2.7-2.6-1 .9-2.6L3.5 12l1.9-1.9-.9-2.6 2.6-1 .6-2.7 2.7.7z"/>',
  down:    '<path d="M6 9l6 6 6-6"/>',
  right:   '<path d="M9 6l6 6-6 6"/>',
  plus:    '<path d="M12 5v14M5 12h14"/>',
  search:  '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  shelf:   '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 12h18"/>',
  alert:   '<circle cx="12" cy="12" r="9.5" fill="currentColor" stroke="none"/><path d="M12 7v6" stroke="#fff" stroke-width="2.4"/><circle cx="12" cy="16.6" r="1.3" fill="#fff" stroke="none"/>',
};
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = svg(ICON[el.dataset.icon], +el.dataset.size || 24); });

/* 썸네일 이모지 (사진은 저장하지 않으므로 이름으로 그림 고르기) */
const THUMBS = [
  [['찌개', '국', '탕', '전골'], '🍲'], [['볶음밥', '밥', '죽'], '🍚'], [['김치', '깍두기', '겉절이', '소박이'], '🥬'], [['계란', '달걀', '메추리'], '🥚'],
  [['우유', '밀크'], '🥛'], [['요거트', '요구르트'], '🥛'], [['두부'], '🧈'], [['치즈'], '🧀'], [['대파', '쪽파', '파'], '🌿'], [['양파'], '🧅'], [['마늘'], '🧄'],
  [['당근'], '🥕'], [['감자'], '🥔'], [['고구마'], '🍠'], [['버섯'], '🍄'], [['배추', '상추', '양배추', '시금치', '나물', '깻잎'], '🥬'], [['오이'], '🥒'],
  [['토마토'], '🍅'], [['고추'], '🌶️'], [['브로콜리'], '🥦'], [['옥수수'], '🌽'], [['사과'], '🍎'], [['바나나'], '🍌'], [['딸기'], '🍓'], [['귤', '오렌지', '한라봉'], '🍊'],
  [['포도'], '🍇'], [['수박'], '🍉'], [['복숭아'], '🍑'], [['레몬'], '🍋'], [['닭'], '🍗'], [['고기', '돼지', '소고기', '불고기', '제육', '갈비', '삼겹'], '🥩'],
  [['생선', '고등어', '갈치', '연어', '멸치'], '🐟'], [['새우'], '🦐'], [['오징어', '진미채'], '🦑'], [['햄', '소시지'], '🌭'], [['만두'], '🥟'], [['빵', '식빵'], '🍞'],
  [['라면', '면', '국수', '파스타'], '🍜'], [['아이스', '얼음'], '🧊'], [['주스'], '🧃'], [['커피'], '☕'], [['맥주'], '🍺'], [['쌀', '잡곡', '현미'], '🌾'],
  [['참치', '통조림', '캔'], '🥫'], [['소스', '케첩', '마요', '간장', '고추장', '된장'], '🫙'], [['과자', '스낵', '쿠키'], '🍪'], [['전', '부침'], '🥞'],
];
function thumbOf(i) {
  const n = norm(i.name);
  const hit = THUMBS.find(([kw]) => kw.some(k => n.includes(k)));
  return hit ? hit[1] : (i.type === 'dish' ? '🍱' : '🛒');
}
const korDate = s => s ? `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일` : '-';
function pill(exp) {
  if (!exp) return `<span class="pill none">기한 없음</span>`;
  const d = dDiff(exp);
  if (d < 0) return `<span class="pill bad">${-d}일 지남</span>`;
  if (d === 0) return `<span class="pill today">오늘까지<i class="spark"></i></span>`;
  if (d <= 3) return `<span class="pill warn">${d}일 남음</span>`;
  return `<span class="pill ok">${d}일 남음</span>`;
}

/* =========================================================
 * 홈 화면
 * ========================================================= */
const view = { page: 'home', storage: 'all', spot: 'all', q: '' };

function render() {
  renderHome();
  if (view.page === 'places') renderPlaces();
  if (view.page === 'log') renderLog();
}

function renderHome() {
  // 오늘 확인할 식재료 (3일 이내 + 지난 것)
  const check = items.filter(i => i.exp && dDiff(i.exp) <= 3);
  const over = check.filter(i => dDiff(i.exp) < 0).length;
  const today = check.filter(i => dDiff(i.exp) === 0).length;
  let msg, cls = 'warn';
  if (over) { msg = `기한 지난 식재료가 ${over}개 있어요`; cls = 'bad'; }
  else if (today) msg = '오늘까지인 식재료가 있어요';
  else if (check.length) msg = '3일 안에 먹어야 해요';
  else { msg = items.length ? '모두 여유 있어요 👍' : '식재료를 추가해 보세요'; cls = 'ok'; }
  $('#todayCard').innerHTML = `
    <span class="tc-ic">${svg(ICON.calchk, 40)}</span>
    <div class="tc-body">
      <div class="tc-title">오늘 확인할 식재료</div>
      <div class="tc-row"><b class="tc-num ${check.length ? '' : 'zero'}">${check.length}개</b>
        <span class="tc-badge ${cls}">${cls === 'ok' ? '' : svg(ICON.alert, 18)}${msg}</span></div>
    </div>`;

  // 보관 장소 타일
  $('#storageTabs').innerHTML = STORAGES.map(s => {
    const n = items.filter(i => i.storage === s.id).length;
    return `<button class="tile ${view.storage === s.id ? 'on' : ''}" data-st="${s.id}">
      ${svg(ICON[s.id], 34)}<span>${s.name}</span>${n ? `<em>${n}</em>` : ''}</button>`;
  }).join('');

  // 선반 헤더
  const st = ST[view.storage];
  $('#shelfTitle').textContent = !st ? '전체 식재료' : st.spots.length ? `${st.name} · ${view.spot === 'all' ? '모든 칸' : view.spot}` : st.name;
  $('#shelfChevron').hidden = !(st && st.spots.length);
  $('#shelfIcon').innerHTML = svg(st ? ICON[st.id] : ICON.shelf, 26);
  const pop = $('#spotChips');
  if (st && st.spots.length) {
    pop.innerHTML = [`<button class="chip ${view.spot === 'all' ? 'on' : ''}" data-sp="all">모든 칸</button>`,
      ...st.spots.map(sp => {
        const n = items.filter(i => i.storage === st.id && i.spot === sp).length;
        return `<button class="chip ${view.spot === sp ? 'on' : ''}" data-sp="${esc(sp)}">${esc(sp)}${n ? ` <small>${n}</small>` : ''}</button>`;
      })].join('');
  } else { pop.innerHTML = ''; pop.hidden = true; }

  // 목록
  const list = items.filter(i =>
    (view.storage === 'all' || i.storage === view.storage) &&
    (view.spot === 'all' || i.spot === view.spot))
    .sort((a, b) => (a.exp || '9999').localeCompare(b.exp || '9999'));
  $('#list').innerHTML = list.length ? list.map(rowHTML).join('')
    : `<div class="empty">${items.length ? '이 칸은 비어 있어요.' : '아직 등록된 식재료가 없어요.'}<br>아래 <b>+ 식재료 추가</b>나 <b>카메라</b>로 넣어 보세요.</div>`;
}

function rowHTML(i) {
  const s = ST[i.storage];
  const showWhere = view.page !== 'home' || view.storage === 'all' || view.spot === 'all';
  const where = showWhere ? `<span class="where">${s.name}${i.spot ? ' · ' + esc(i.spot) : ''}</span>` : '';
  const [l1, d1] = i.type === 'dish' ? ['만든 날', i.made] : i.mfg ? ['제조(구매)일', i.mfg] : ['보관일', iso(new Date(i.createdAt))];
  return `<article class="row" data-id="${i.id}">
    <div class="thumb st-${i.storage}">${thumbOf(i)}</div>
    <div class="r-body">
      <div class="r-name">${esc(i.name)}${i.qty ? `<small>${esc(i.qty)}</small>` : ''}</div>
      ${where}
      <div class="r-line">${svg(ICON.cal, 16)}<span class="k">${l1}</span>${korDate(d1)}</div>
      <div class="r-line">${svg(ICON.cal, 16)}<span class="k">소비기한</span>${korDate(i.exp)}</div>
    </div>
    <div class="r-side">${pill(i.exp)}${svg(ICON.right, 20)}</div>
  </article>`;
}

$('#storageTabs').addEventListener('click', e => {
  const b = e.target.closest('[data-st]'); if (!b) return;
  view.storage = view.storage === b.dataset.st ? 'all' : b.dataset.st;   // 다시 누르면 전체
  view.spot = 'all'; $('#spotChips').hidden = true; renderHome();
});
$('#shelfHead').addEventListener('click', () => {
  const st = ST[view.storage]; if (!st || !st.spots.length) return;
  const pop = $('#spotChips'); pop.hidden = !pop.hidden;
  $('#shelfHead').classList.toggle('open', !pop.hidden);
});
$('#spotChips').addEventListener('click', e => {
  const b = e.target.closest('[data-sp]'); if (!b) return;
  view.spot = b.dataset.sp; $('#spotChips').hidden = true; $('#shelfHead').classList.remove('open'); renderHome();
});
document.addEventListener('click', e => {
  const r = e.target.closest('.row'); if (!r) return;
  const it = items.find(i => i.id === r.dataset.id); if (!it) return;
  it.type === 'dish' ? openDish(it) : openProduct(it);
});

/* =========================================================
 * 보관 장소 화면
 * ========================================================= */
function renderPlaces() {
  const q = norm(view.q).toLowerCase();
  if (q) {
    const found = items.filter(i => norm(i.name).toLowerCase().includes(q)).sort((a, b) => (a.exp || '9999').localeCompare(b.exp || '9999'));
    $('#placesBody').innerHTML = `<div class="shelf"><div class="shelf-list">${found.length ? found.map(rowHTML).join('') : '<div class="empty">찾는 식재료가 없어요.</div>'}</div></div>`;
    return;
  }
  $('#placesBody').innerHTML = STORAGES.map(s => {
    const mine = items.filter(i => i.storage === s.id);
    const urgent = mine.filter(i => i.exp && dDiff(i.exp) <= 3).length;
    const spots = s.spots.map(sp => {
      const n = mine.filter(i => i.spot === sp).length;
      return `<button class="chip ${n ? 'has' : ''}" data-go="${s.id}" data-sp="${esc(sp)}">${esc(sp)} <small>${n}</small></button>`;
    }).join('');
    return `<section class="place">
      <button class="place-head" data-go="${s.id}">
        <span class="p-ic">${svg(ICON[s.id], 30)}</span>
        <span class="p-name">${s.name}</span>
        <span class="p-cnt">${mine.length}개${urgent ? ` · <b>임박 ${urgent}</b>` : ''}</span>
        ${svg(ICON.right, 20)}
      </button>
      ${spots ? `<div class="place-spots">${spots}</div>` : ''}
    </section>`;
  }).join('');
}
$('#placesBody').addEventListener('click', e => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  view.storage = b.dataset.go; view.spot = b.dataset.sp || 'all';
  goPage('home');
});
$('#search').addEventListener('input', e => { view.q = e.target.value; renderPlaces(); });

/* =========================================================
 * 기록 화면 (다 먹음 / 버림)
 * ========================================================= */
function renderLog() {
  const ym = todayISO().slice(0, 7);
  const month = logs.filter(h => h.date.startsWith(ym));
  const eaten = month.filter(h => h.how === 'eaten').length, tossed = month.filter(h => h.how === 'tossed').length;
  const rate = eaten + tossed ? Math.round(eaten / (eaten + tossed) * 100) : 0;
  $('#logStats').innerHTML = `
    <div class="ls"><b>${eaten}</b><span>이번 달 다 먹음</span></div>
    <div class="ls bad"><b>${tossed}</b><span>이번 달 버림</span></div>
    <div class="ls ok"><b>${eaten + tossed ? rate + '%' : '-'}</b><span>알뜰 지수</span></div>`;
  $('#logList').innerHTML = logs.length ? logs.slice(0, 100).map((h, idx) => `
    <div class="log-row">
      <span class="thumb sm st-${h.item.storage}">${thumbOf(h.item)}</span>
      <div class="r-body"><div class="r-name">${esc(h.item.name)}</div>
        <span class="where">${korDate(h.date)} · ${ST[h.item.storage].name}${h.item.spot ? ' · ' + esc(h.item.spot) : ''}</span></div>
      <span class="pill ${h.how === 'eaten' ? 'ok' : 'bad'}">${h.how === 'eaten' ? '다 먹음' : '버림'}</span>
      <button class="undo" data-undo="${idx}">되돌리기</button>
    </div>`).join('') : '<div class="empty">다 먹거나 버린 식재료가 여기에 기록돼요.</div>';
}
$('#logList').addEventListener('click', e => {
  const b = e.target.closest('[data-undo]'); if (!b) return;
  const [h] = logs.splice(+b.dataset.undo, 1);
  items.push(h.item); saveItems(); write(LS.hist, logs); render(); toast(`↩ ${h.item.name} 되돌렸어요`);
});

/* ---------- 페이지 전환 ---------- */
function goPage(p) {
  view.page = p;
  ['home', 'places', 'log'].forEach(x => { $('#page-' + x).hidden = x !== p; });
  document.querySelectorAll('.bottom-nav button').forEach(b => b.classList.toggle('on', b.dataset.page === p));
  $('.add-bar').hidden = p === 'log';
  window.scrollTo(0, 0);
  render();
}
document.querySelectorAll('.bottom-nav button').forEach(b => b.addEventListener('click', () => goPage(b.dataset.page)));

/* ---------- 공통: 세그먼트 버튼 ---------- */
function seg(el, options, value, onPick) {
  el.innerHTML = options.map(o => `<button type="button" data-v="${esc(o.v)}" class="${o.v === value ? 'on' : ''}">${o.t}</button>`).join('');
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    onPick(b.dataset.v);
  };
}
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

/* =========================================================
 * 반찬 등록 (냉장실·냉동실·김치냉장고)
 * ========================================================= */
const dish = { id: null, storage: 'fridge', spot: '' };
$('#dishList').innerHTML = COMMON_DISHES.map(n => `<option value="${n}">`).join('');

function openDish(item = null) {
  dish.id = item?.id || null;
  dish.storage = item?.storage || (ST[last.dishStorage]?.dish ? last.dishStorage : 'fridge');
  dish.spot = item ? item.spot : last.dishSpot;
  $('#dishTitle').textContent = item ? '🍲 반찬 수정' : '🍲 직접 만든 반찬';
  $('#dishName').value = item?.name || '';
  $('#dishMade').value = item?.made || todayISO();
  $('#dishQty').value = item?.qty || '';
  $('#dishMemo').value = item?.memo || '';
  $('#dishManual').checked = !!item?.expManual;
  $('#dishExp').value = item?.exp || '';
  $('#dishDone').hidden = !item;
  drawDishStorage();
  updateDishExp();
  $('#dlgDish').showModal();
}
function drawDishStorage() {
  seg($('#dishStorage'), DISH_STORAGES.map(s => ({ v: s.id, t: `${svg(ICON[s.id], 18)}${s.name}` })), dish.storage, v => {
    dish.storage = v; dish.spot = ''; drawDishSpot(); updateDishExp();
  });
  drawDishSpot();
}
function drawDishSpot() {
  const spots = ST[dish.storage].spots;
  if (!spots.includes(dish.spot)) dish.spot = dish.storage === 'freezer' ? '반찬칸' : spots[0];
  seg($('#dishSpot'), spots.map(s => ({ v: s, t: s })), dish.spot, v => { dish.spot = v; });
}
function updateDishExp() {
  const manual = $('#dishManual').checked;
  $('#dishExp').disabled = !manual;
  const name = $('#dishName').value, made = $('#dishMade').value;
  const sh = dishShelf(name, dish.storage);
  if (!sh || !made) { $('#dishHint').textContent = '음식 이름과 만든 일자를 넣으면 자동으로 계산돼요.'; if (!manual) $('#dishExp').value = ''; return; }
  const auto = addDays(made, sh.days);
  if (!manual) $('#dishExp').value = auto;
  const exp = $('#dishExp').value;
  $('#dishHint').innerHTML = `<b>${sh.label}</b> · ${ST[dish.storage].name} 보관 ${sh.days}일 기준 → ${shortDate(auto)}까지` +
    (exp ? ` <b>(${ddayText(exp)})</b>` : '') + (manual ? '<br>직접 수정한 날짜로 저장돼요.' : '');
}
['input', 'change'].forEach(ev => {
  $('#dishName').addEventListener(ev, updateDishExp);
  $('#dishMade').addEventListener(ev, updateDishExp);
  $('#dishExp').addEventListener(ev, updateDishExp);
});
$('#dishManual').addEventListener('change', updateDishExp);

$('#formDish').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#dishName').value.trim();
  if (!name) return toast('음식 이름을 입력해 주세요');
  if (!$('#dishMade').value) return toast('만든 일자를 입력해 주세요');
  const data = {
    type: 'dish', name, storage: dish.storage, spot: dish.spot,
    made: $('#dishMade').value, exp: $('#dishExp').value,
    expManual: $('#dishManual').checked,
    qty: $('#dishQty').value.trim(), memo: $('#dishMemo').value.trim(),
  };
  upsert(dish.id, data);
  last.dishStorage = dish.storage; last.dishSpot = dish.spot; write(LS.last, last);
  $('#dlgDish').close();
  toast(`✅ ${name} 저장 (${ddayText(data.exp)})`);
});
$('#dishEaten').addEventListener('click', () => removeItem(dish.id, '#dlgDish', 'eaten'));
$('#dishTossed').addEventListener('click', () => removeItem(dish.id, '#dlgDish', 'tossed'));

function upsert(id, data) {
  if (id) { const i = items.findIndex(x => x.id === id); items[i] = { ...items[i], ...data }; }
  else items.push({ id: uid(), createdAt: Date.now(), ...data });
  saveItems(); render();
}
function removeItem(id, dlg, how) {
  const it = items.find(i => i.id === id); if (!it) return;
  if (how === 'tossed' && !confirm(`'${it.name}'을(를) 버린 것으로 기록할까요?`)) return;
  items = items.filter(i => i.id !== id);
  logs.unshift({ item: it, how, date: todayISO() });
  if (logs.length > 300) logs.length = 300;
  saveItems(); write(LS.hist, logs); render();
  $(dlg).close(); toast(how === 'eaten' ? `😋 ${it.name} 다 먹었어요` : `🗑 ${it.name} 버림으로 기록했어요`);
}

/* =========================================================
 * 식재료 · 가공식품 (바코드 + 제조일자 촬영)
 * ========================================================= */
const prod = { id: null, storage: 'fridge', spot: '', shelf: null, shelfSrc: '', expAuto: true };

function openProduct(item = null) {
  prod.id = item?.id || null;
  prod.storage = item?.storage || last.prodStorage || 'fridge';
  prod.spot = item ? item.spot : last.prodSpot;
  prod.shelf = null; prod.shelfSrc = '';
  prod.expAuto = !item;
  $('#productTitle').textContent = item ? '📦 식재료 수정' : '📦 식재료 · 가공식품';
  $('#prodBarcode').value = item?.barcode || '';
  $('#prodName').value = item?.name || '';
  $('#prodMfg').value = item?.mfg || '';
  $('#prodExp').value = item?.exp || '';
  $('#prodQty').value = item?.qty || '';
  $('#prodMemo').value = item?.memo || '';
  $('#prodLookupHint').textContent = '';
  $('#prodDone').hidden = !item;
  if (item?.barcode && codeBook[item.barcode]?.shelf) { prod.shelf = codeBook[item.barcode].shelf; prod.shelfSrc = '이전 등록 기록'; }
  drawProdStorage();
  updateProdExp();
  $('#dlgProduct').showModal();
}
function drawProdStorage() {
  seg($('#prodStorage'), STORAGES.map(s => ({ v: s.id, t: `${svg(ICON[s.id], 18)}${s.name}` })), prod.storage, v => {
    prod.storage = v; prod.spot = ''; drawProdSpot(); updateProdExp();
  });
  drawProdSpot();
}
function drawProdSpot() {
  const spots = ST[prod.storage].spots;
  $('#prodSpotWrap').hidden = !spots.length;
  if (!spots.length) { prod.spot = ''; return; }
  if (!spots.includes(prod.spot)) prod.spot = spots[0];
  seg($('#prodSpot'), spots.map(s => ({ v: s, t: s })), prod.spot, v => { prod.spot = v; });
}
function currentProdShelf() {
  if (prod.shelf) return { shelf: prod.shelf, src: prod.shelfSrc };
  const r = productRule($('#prodName').value);
  if (r) return { shelf: { days: prod.storage === 'freezer' ? Math.max(r.days, 180) : r.days }, src: `${r.label} 평균값(추정)` };
  return { shelf: { days: prod.storage === 'freezer' ? 180 : 90 }, src: '일반 식품 평균값(추정)' };
}
function updateProdExp() {
  const mfg = $('#prodMfg').value;
  const hint = $('#prodHint');
  if (prod.expAuto && mfg) {
    const { shelf, src } = currentProdShelf();
    $('#prodExp').value = applyShelf(mfg, shelf);
    hint.className = 'hint';
    hint.innerHTML = `제조(구매)일 + ${shelfText(shelf)} (${esc(src)})로 자동 계산했어요. 포장에 소비기한이 있으면 그 날짜로 고쳐 주세요.`;
  } else if ($('#prodExp').value) {
    hint.className = 'hint good';
    hint.textContent = `소비기한 ${ddayText($('#prodExp').value)}`;
  } else {
    hint.className = 'hint';
    hint.textContent = '제조(구매)일자를 찍거나 입력하면 소비기한을 자동으로 계산해요.';
  }
}
$('#prodMfg').addEventListener('change', updateProdExp);
$('#prodName').addEventListener('change', updateProdExp);
$('#prodExp').addEventListener('change', () => { prod.expAuto = !$('#prodExp').value; updateProdExp(); });

/* ---------- 바코드 → 제품 정보 조회 ---------- */
async function lookupBarcode(code) {
  code = (code || '').trim();
  const hint = $('#prodLookupHint');
  if (!code) return;
  hint.className = 'hint'; hint.textContent = '제품 정보 찾는 중…';

  // 1) 내가 전에 등록한 제품
  if (codeBook[code]) {
    const c = codeBook[code];
    if (!$('#prodName').value) $('#prodName').value = c.name;
    if (c.shelf) { prod.shelf = c.shelf; prod.shelfSrc = '이전 등록 기록'; }
    if (c.storage && !prod.id) { prod.storage = c.storage; prod.spot = c.spot || ''; drawProdStorage(); }
    hint.className = 'hint good'; hint.textContent = `✔ 예전에 등록한 제품이에요: ${c.name}`;
    updateProdExp(); return true;
  }
  // 2) 식품안전나라 (https 지원) — 내 인증키가 없으면 공개 샘플키로 조회
  const key = encodeURIComponent(settings.apiKey || 'sample');
  const fsk = async (svc, field) => {
    const j = await (await fetch(`https://openapi.foodsafetykorea.go.kr/api/${key}/${svc}/json/1/1/${field}=${encodeURIComponent(code)}`)).json();
    return j?.[svc]?.row?.[0] || null;
  };
  try {
    const row = await fsk('C005', 'BAR_CD');           // 바코드연계제품정보 (소비기한 기준 포함)
    if (row?.PRDLST_NM) {
      $('#prodName').value = row.PRDLST_NM;
      const sh = parseShelfText(row.POG_DAYCNT);
      if (sh) { prod.shelf = sh; prod.shelfSrc = `식품안전나라: ${row.POG_DAYCNT}`; }
      hint.className = 'hint good'; hint.textContent = `✔ 식품안전나라: ${row.PRDLST_NM}${row.BSSH_NM ? ' (' + row.BSSH_NM + ')' : ''}`;
      updateProdExp(); return true;
    }
    const r2 = await fsk('I2570', 'BRCD_NO');          // 유통바코드 정보
    if (r2?.PRDT_NM) {
      $('#prodName').value = r2.PRDT_NM;
      hint.className = 'hint good'; hint.textContent = `✔ 식품안전나라: ${r2.PRDT_NM}${r2.CMPNY_NM ? ' (' + r2.CMPNY_NM + ')' : ''}`;
      updateProdExp(); return true;
    }
  } catch (err) { console.warn('식품안전나라 조회 실패', err); }
  // 3) Open Food Facts
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_ko,brands,quantity`);
    const j = await r.json();
    if (j.status === 1 && j.product) {
      const p = j.product;
      const nm = [p.brands?.split(',')[0], p.product_name_ko || p.product_name, p.quantity].filter(Boolean).join(' ');
      if (nm) {
        $('#prodName').value = nm;
        hint.className = 'hint good'; hint.textContent = `✔ Open Food Facts: ${nm}`;
        updateProdExp(); return true;
      }
    }
  } catch (err) { console.warn('OFF 조회 실패', err); }

  hint.className = 'hint err';
  hint.textContent = '국내외 제품 DB에 없는 바코드예요. 제품 이름을 한 번만 입력해 저장하면, 다음부터는 이 바코드로 자동 입력돼요.';
  if (!$('#prodName').value) setTimeout(() => $('#prodName').focus(), 300);
  return false;
}
$('#btnLookup').addEventListener('click', () => lookupBarcode($('#prodBarcode').value));

function saveProduct() {
  const name = $('#prodName').value.trim();
  if (!name) { toast('제품 이름을 입력해 주세요'); $('#prodName').focus(); return false; }
  const data = {
    type: 'product', name, storage: prod.storage, spot: prod.spot,
    barcode: $('#prodBarcode').value.trim(), mfg: $('#prodMfg').value, exp: $('#prodExp').value,
    qty: $('#prodQty').value.trim(), memo: $('#prodMemo').value.trim(),
  };
  upsert(prod.id, data);
  // 바코드 기록 학습 (다음 스캔 때 자동 입력)
  if (data.barcode) {
    let shelf = codeBook[data.barcode]?.shelf || null;
    if (data.mfg && data.exp && !prod.expAuto) shelf = { days: dDiff(data.exp) - dDiff(data.mfg) };
    else if (prod.shelf) shelf = prod.shelf;
    codeBook[data.barcode] = { name, shelf, storage: data.storage, spot: data.spot };
    write(LS.codes, codeBook);
  }
  last.prodStorage = prod.storage; last.prodSpot = prod.spot; write(LS.last, last);
  $('#dlgProduct').close();
  toast(`✅ ${name} 저장 (${ddayText(data.exp)})`);
  return true;
}
$('#formProduct').addEventListener('submit', e => { e.preventDefault(); saveProduct(); });
$('#prodEaten').addEventListener('click', () => removeItem(prod.id, '#dlgProduct', 'eaten'));
$('#prodTossed').addEventListener('click', () => removeItem(prod.id, '#dlgProduct', 'tossed'));

/* =========================================================
 * 카메라 스캔 — 프레임은 메모리에서만 처리하고 즉시 지웁니다
 * ========================================================= */
const scan = { mode: null, stream: null, loop: null, busy: false, detector: undefined, zx: null, ocr: null, found: [], chain: false };
const video = $('#video');

async function startScan(mode, chain = false) {
  scan.chain = chain;
  $('#dlgScan').showModal();
  await setScanMode(mode);
  if (!scan.stream) {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera api');
      scan.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
      });
      video.srcObject = scan.stream;
      await video.play();
      try { // 가능하면 연속 초점
        const tr = scan.stream.getVideoTracks()[0];
        if (tr.getCapabilities?.().focusMode?.includes('continuous')) await tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
      } catch { }
    } catch (err) {
      console.warn(err);
      status(location.protocol === 'https:' || location.hostname === 'localhost'
        ? '카메라를 열 수 없어요. 권한을 허용하거나 [사진 파일로]를 눌러 주세요.'
        : '카메라는 https 또는 localhost에서만 열려요. [사진 파일로]를 눌러 촬영해 주세요.');
      return;
    }
  }
  setScanMode(mode);
}
async function setScanMode(mode) {
  scan.mode = mode; scan.found = [];
  clearInterval(scan.loop);
  $('#scanResults').innerHTML = '';
  $('#guide').className = 'guide ' + mode;
  $('#scanSkip').hidden = !(mode === 'date' && scan.chain);
  if (mode === 'barcode') {
    $('#scanTitle').textContent = '① 바코드 찍기';
    status('바코드를 초록 상자 안에 맞춰 주세요. 자동으로 인식돼요.');
    $('#scanShot').textContent = '📸 촬영';
    scan.loop = setInterval(autoBarcode, 450);
  } else {
    $('#scanTitle').textContent = scan.chain ? '② 제조일자 · 소비기한 찍기' : '제조일자 · 소비기한 찍기';
    status('날짜가 적힌 부분을 노란 상자 안에 맞추고 [촬영]을 눌러 주세요.');
    $('#scanShot').textContent = '📸 촬영 후 읽기';
  }
}
function status(t) { $('#scanStatus').textContent = t; }

function stopScan() {
  clearInterval(scan.loop); scan.loop = null;
  scan.stream?.getTracks().forEach(t => t.stop());
  scan.stream = null; video.srcObject = null;
  if ($('#dlgScan').open) $('#dlgScan').close();
}
$('#scanClose').addEventListener('click', stopScan);
$('#dlgScan').addEventListener('cancel', e => { e.preventDefault(); stopScan(); });

/* 프레임 잡기: 가이드 상자 영역만 잘라서 캔버스로 (저장 X) */
function grabFrame(source, crop) {
  const w = source.videoWidth || source.width, h = source.videoHeight || source.height;
  if (!w || !h) return null;
  const r = crop || { x: 0, y: 0, w: 1, h: 1 };
  const c = document.createElement('canvas');
  c.width = Math.round(w * r.w); c.height = Math.round(h * r.h);
  c.getContext('2d', { willReadFrequently: true }).drawImage(source, w * r.x, h * r.y, w * r.w, h * r.h, 0, 0, c.width, c.height);
  return c;
}
function wipe(c) { if (!c) return; c.getContext('2d').clearRect(0, 0, c.width, c.height); c.width = c.height = 0; }

/* ----- 바코드 ----- */
const BC_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'codabar'];
async function getDetector() {
  if (scan.detector !== undefined) return scan.detector;
  scan.detector = null;
  if ('BarcodeDetector' in window) {
    try {
      const sup = await BarcodeDetector.getSupportedFormats();
      const f = BC_FORMATS.filter(x => sup.includes(x));
      if (f.length) scan.detector = new BarcodeDetector({ formats: f });
    } catch { }
  }
  return scan.detector;
}
async function decodeBarcode(canvas) {
  const det = await getDetector();
  if (det) {
    try { const r = await det.detect(canvas); if (r[0]?.rawValue) return r[0].rawValue; } catch { }
  }
  // 대체: ZXing (BarcodeDetector 미지원 브라우저 — iPhone Safari, PC 등)
  if (!scan.zx) {
    await loadScript('https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js');
    const Z = window.ZXing, hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.ITF]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    scan.zx = new Z.MultiFormatReader(); scan.zx.setHints(hints);
  }
  try {
    const Z = window.ZXing;
    const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)));
    return scan.zx.decode(bmp).getText();
  } catch { return null; } finally { scan.zx?.reset?.(); }
}
async function autoBarcode() {
  if (scan.busy || scan.mode !== 'barcode' || !video.videoWidth) return;
  scan.busy = true;
  const c = grabFrame(video, { x: 0.05, y: 0.2, w: 0.9, h: 0.6 });
  try { const code = await decodeBarcode(c); if (code) await onBarcode(code); }
  catch (err) { console.warn(err); }
  finally { wipe(c); scan.busy = false; }
}
async function onBarcode(code) {
  if (scan.mode !== 'barcode') return;
  clearInterval(scan.loop);
  navigator.vibrate?.(80);
  $('#prodBarcode').value = code;
  status(`바코드 ${code} 인식! 제품 찾는 중…`);
  await lookupBarcode(code);
  if (scan.chain) {
    toast(`🔎 ${$('#prodName').value || code}`);
    setScanMode('date');
  } else stopScan();
}

/* ----- 날짜 OCR ----- */
async function getOCR() {
  if (scan.ocr) return scan.ocr;
  status('글자 인식 엔진 불러오는 중… (처음 한 번만 조금 걸려요)');
  await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
  scan.ocr = await Tesseract.createWorker('kor+eng', 1, {
    logger: m => { if (/loading/.test(m.status)) status(`글자 인식 엔진 준비 중… ${Math.round((m.progress || 0) * 100)}%`); },
  });
  return scan.ocr;
}
/* ---------- 이미지 전처리 (일반 인쇄 + 점 찍힌 도트 인쇄 대응) ---------- */
function toGray(c, maxW = 1400) {             // 흑백 배열 (가로 maxW 기준으로 크기 맞춤)
  const s = Math.min(3, maxW / c.width);
  const w = Math.max(1, Math.round(c.width * s)), h = Math.max(1, Math.round(c.height * s));
  const o = document.createElement('canvas'); o.width = w; o.height = h;
  const ctx = o.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true; ctx.drawImage(c, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;
  wipe(o);
  return { g, w, h };
}
function boxBlur(g, w, h, r) {                // 빠른 상자 흐림 (가로→세로)
  r = Math.round(r); if (r < 1) return g;
  const t = new Float32Array(g.length), o = new Float32Array(g.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w; let acc = 0;
    for (let x = -r; x <= r; x++) acc += g[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { t[row + x] = acc / n; acc += g[row + Math.min(w - 1, x + r + 1)] - g[row + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += t[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { o[y * w + x] = acc / n; acc += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; }
  }
  return o;
}
function adaptiveInk(g, w, h, delta = 18) {   // 주변보다 어두운 곳 = 글자 (그림자·어두운 포장지 무시)
  const bg = boxBlur(g, w, h, Math.max(8, Math.round(Math.min(w, h) / 10)));
  const ink = new Uint8Array(g.length);
  for (let i = 0; i < g.length; i++) ink[i] = bg[i] > 70 && g[i] < bg[i] - Math.max(delta, bg[i] * 0.14) ? 1 : 0;
  return ink;
}
function blobs(ink, w, h) {                    // 이어진 덩어리 찾기
  const lab = new Int32Array(ink.length), list = [], stack = [];
  for (let s = 0; s < ink.length; s++) {
    if (!ink[s] || lab[s]) continue;
    const b = { id: list.length + 1, area: 0, minX: w, maxX: 0, minY: h, maxY: 0 };
    stack.push(s); lab[s] = b.id;
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0; b.area++;
      if (x < b.minX) b.minX = x; if (x > b.maxX) b.maxX = x; if (y < b.minY) b.minY = y; if (y > b.maxY) b.maxY = y;
      if (x > 0 && ink[p - 1] && !lab[p - 1]) { lab[p - 1] = b.id; stack.push(p - 1); }
      if (x < w - 1 && ink[p + 1] && !lab[p + 1]) { lab[p + 1] = b.id; stack.push(p + 1); }
      if (y > 0 && ink[p - w] && !lab[p - w]) { lab[p - w] = b.id; stack.push(p - w); }
      if (y < h - 1 && ink[p + w] && !lab[p + w]) { lab[p + w] = b.id; stack.push(p + w); }
    }
    b.bw = b.maxX - b.minX + 1; b.bh = b.maxY - b.minY + 1; b.size = (b.bw + b.bh) / 2;
    list.push(b);
  }
  return { lab, list };
}
/* 잡티·테두리 지우고, 점 크기와 글자 영역 추정 */
function analyzeInk(ink, w, h) {
  const { lab, list } = blobs(ink, w, h);
  const keep = new Uint8Array(list.length + 1);
  const sizes = [];
  for (const b of list) {
    const edge = b.minX === 0 || b.minY === 0 || b.maxX === w - 1 || b.maxY === h - 1;
    if (edge || b.bw > w * 0.45 || b.bh > h * 0.45 || b.area < 4) continue;
    keep[b.id] = 1;
    if (b.size >= 3 && b.bw / b.bh < 1.6 && b.bh / b.bw < 1.6 && b.area / (b.bw * b.bh) > 0.5) sizes.push(Math.round(b.size));
  }
  // 점 크기 = 가장 흔한 크기(작은 잡티 제외: 상위 크기 쪽 최빈값)
  const hist = {}; sizes.forEach(s => { hist[s] = (hist[s] || 0) + 1; });
  let dot = 0, best = 0;
  for (const s of Object.keys(hist).map(Number)) {
    if (s < 4) continue;
    const score = (hist[s] + (hist[s - 1] || 0) + (hist[s + 1] || 0)) * Math.sqrt(s);
    if (score > best) { best = score; dot = s; }
  }
  if (!dot) dot = Math.max(3, Math.round(w / 160));
  // 점 크기보다 훨씬 작은 잡티 제거 + 글자 영역(잉크 분포의 2~98%) 계산
  const out = new Uint8Array(ink.length), xs = [], ys = [];
  for (const b of list) if (keep[b.id] && b.size < dot * 0.5) keep[b.id] = 0;
  for (let i = 0; i < ink.length; i++) if (ink[i] && keep[lab[i]]) { out[i] = 1; if ((i & 3) === 0) { xs.push(i % w); ys.push((i / w) | 0); } }
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  const q = (a, f) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * f))] : 0;
  const pad = dot * 4;
  const box = xs.length ? {
    x0: Math.max(0, q(xs, .02) - pad), x1: Math.min(w, q(xs, .98) + pad),
    y0: Math.max(0, q(ys, .02) - pad), y1: Math.min(h, q(ys, .98) + pad),
  } : { x0: 0, x1: w, y0: 0, y1: h };
  return { ink: out, dot, box };
}
function cropArr(a, w, box, Ctor = Float32Array) {
  const cw = box.x1 - box.x0, ch = box.y1 - box.y0, o = new Ctor(cw * ch);
  for (let y = 0; y < ch; y++) o.set(a.subarray((y + box.y0) * w + box.x0, (y + box.y0) * w + box.x1), y * cw);
  return { a: o, w: cw, h: ch };
}
function inkCanvas(ink, w, h, scale = 1) {     // 글자=검정, 바탕=흰색 캔버스 (여백 포함)
  const m = 20;
  const c = document.createElement('canvas'); c.width = w + m * 2; c.height = h + m * 2;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const img = ctx.createImageData(w, h), d = img.data;
  for (let i = 0, j = 0; j < ink.length; i += 4, j++) { const v = ink[j] ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  ctx.putImageData(img, m, m);
  if (Math.abs(scale - 1) < 0.1) return c;
  const o = document.createElement('canvas');
  o.width = Math.max(1, Math.round(c.width * scale)); o.height = Math.max(1, Math.round(c.height * scale));
  const octx = o.getContext('2d'); octx.imageSmoothingEnabled = true; octx.drawImage(c, 0, 0, o.width, o.height); wipe(c);
  return o;
}
function grayCanvas(G) {                       // 대비만 높인 흑백 (한글 키워드 읽기용)
  const { g, w, h } = G; let min = 255, max = 0;
  for (const v of g) { if (v < min) min = v; if (v > max) max = v; }
  const k = 255 / Math.max(1, max - min);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); const img = ctx.createImageData(w, h), d = img.data;
  for (let i = 0, j = 0; j < g.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = (g[j] - min) * k; d[i + 3] = 255; }
  ctx.putImageData(img, 0, 0); return c;
}
/* 인식용 이미지 후보들: ① 일반 흑백 ② 점을 이어 붙인 글자(도트 인쇄용) ③ 단순 흑백 */
function ocrVariants(src) {
  const G = toGray(src, 1400);
  const A = analyzeInk(adaptiveInk(G.g, G.w, G.h), G.w, G.h);
  const dot = A.dot, box = A.box;
  const charH = dot * 9;                                      // 도트 글자 높이 ≈ 점 지름 × 9
  const scale = Math.min(1.5, Math.max(0.2, 56 / charH));     // 글자 높이 56px 근처로 맞춤
  const gc = cropArr(G.g, G.w, box);
  const list = [{ name: 'gray', canvas: grayCanvas({ g: gc.a, w: gc.w, h: gc.h }), digits: false }];
  for (const f of [0.6, 0.35, 1.0]) {
    const bl = boxBlur(gc.a, gc.w, gc.h, Math.max(1, dot * f));
    const B = analyzeInk(adaptiveInk(bl, gc.w, gc.h, 8), gc.w, gc.h);
    list.push({ name: 'dot' + f, canvas: inkCanvas(B.ink, gc.w, gc.h, scale), digits: true });
  }
  const ic = cropArr(A.ink, G.w, box, Uint8Array);
  list.push({ name: 'bin', canvas: inkCanvas(ic.a, ic.w, ic.h, scale), digits: true });
  return list;
}

async function runOCR(src, onStep) {
  const ocr = await getOCR();
  const texts = [];
  const vars = ocrVariants(src);
  try {
    for (let i = 0; i < vars.length; i++) {
      const v = vars[i];
      onStep?.(i + 1, vars.length);
      await ocr.setParameters(v.digits
        ? { tessedit_char_whitelist: '0123456789.:/-', tessedit_pageseg_mode: '6' }
        : { tessedit_char_whitelist: '', tessedit_pageseg_mode: '3' });
      const { data } = await ocr.recognize(v.canvas);
      texts.push(data.text || '');
      if (findDates(texts.join('\n')).length) break;          // 날짜를 찾으면 그만
    }
  } finally {
    vars.forEach(v => wipe(v.canvas));
    await ocr.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '3' });
  }
  return texts.join('\n');
}

/* OCR 텍스트에서 날짜 찾기 + 제조/소비기한 추정 */
function findDates(raw) {
  let t = raw.replace(/(?<=\d)[Oo](?=\d)|(?<=\d)[Oo]\b|\b[Oo](?=\d)/g, '0')
             .replace(/(?<=\d)[lI|](?=\d)/g, '1');
  const out = [];
  const push = (y, m, d, idx, len) => {
    y = +y; m = +m; d = +d;
    if (y < 100) y += 2000;
    if (y < 2015 || y > 2040 || m < 1 || m > 12 || d < 1 || d > 31) return;
    const dt = new Date(y, m - 1, d); if (dt.getMonth() !== m - 1) return;
    const v = iso(dt);
    if (out.some(o => o.v === v)) return;
    const before = t.slice(Math.max(0, idx - 18), idx).replace(/\s/g, '');
    const after = t.slice(idx + len, idx + len + 6).replace(/\s/g, '');
    let kind = '';
    if (/제조|생산|포장|MFG|MFD|PROD/i.test(before)) kind = 'mfg';
    if (/소비|유통|품질|기한|EXP|BB|BEST/i.test(before) || /^까지/.test(after)) kind = 'exp';
    out.push({ v, kind, idx });
  };
  let m;
  const r1 = /(20\d{2}|\d{2})\s*[.\-\/년,]\s*(\d{1,2})\s*[.\-\/월,]\s*(\d{1,2})/g;
  while ((m = r1.exec(t))) push(m[1], m[2], m[3], m.index, m[0].length);
  const r2 = /(?<!\d)(20\d{2})(\d{2})(\d{2})(?!\d)/g;
  while ((m = r2.exec(t))) push(m[1], m[2], m[3], m.index, m[0].length);
  const r3 = /(?<!\d)(\d{2})(\d{2})(\d{2})(?!\d)/g;            // 261207 형태 (6자리)
  while ((m = r3.exec(t))) push(m[1], m[2], m[3], m.index, m[0].length);

  out.sort((a, b) => a.idx - b.idx);
  // 키워드가 없으면: 날짜가 두 개 이상이면 빠른 날 = 제조, 늦은 날 = 소비기한
  const noKw = out.filter(o => !o.kind);
  if (noKw.length) {
    const sorted = [...out].sort((a, b) => a.v.localeCompare(b.v));
    if (out.length >= 2) {
      if (!out.some(o => o.kind === 'mfg') && !sorted[0].kind) sorted[0].kind = 'mfg';
      const lastD = sorted[sorted.length - 1];
      if (!out.some(o => o.kind === 'exp') && !lastD.kind) lastD.kind = 'exp';
    } else {
      // 날짜 하나: 오늘 이전이면 제조일, 이후면 소비기한으로 추정
      out[0].kind = dDiff(out[0].v) <= 0 ? 'mfg' : 'exp';
    }
  }
  return out;
}

async function shootDate(sourceCanvas) {
  scan.busy = true;
  $('#scanShot').disabled = true;
  try {
    await getOCR();
    const text = await runOCR(sourceCanvas, (i, n) => status(`날짜 읽는 중… (${i}/${n})`));
    scan.found = findDates(text);
    drawDateResults(text);
  } catch (err) {
    console.error(err); status('인식에 실패했어요. 다시 찍거나 직접 입력해 주세요.');
  } finally {
    wipe(sourceCanvas);
    scan.busy = false; $('#scanShot').disabled = false;
  }
}
function drawDateResults(raw) {
  const box = $('#scanResults');
  if (!scan.found.length) {
    status('날짜를 못 찾았어요 😢 더 가까이, 흔들리지 않게 다시 찍어 주세요.');
    box.innerHTML = raw.trim() ? `<div class="ocr-raw">읽힌 글자: ${esc(raw.trim())}</div>` : '';
    return;
  }
  status('날짜를 찾았어요! 맞는지 확인하고 [적용]을 눌러 주세요.');
  box.innerHTML = scan.found.map((f, i) => `
    <div class="dr" data-i="${i}">
      <b>${f.v.replace(/-/g, '.')}</b>
      <button data-k="mfg" class="${f.kind === 'mfg' ? 'on' : ''}">제조일자</button>
      <button data-k="exp" class="${f.kind === 'exp' ? 'on' : ''}">소비기한</button>
    </div>`).join('') + `<button class="btn primary" id="applyDates">✔ 적용</button>`;
}
$('#scanResults').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'applyDates') return applyDates();
  const row = b.closest('.dr'); const f = scan.found[+row.dataset.i];
  const k = b.dataset.k;
  if (f.kind === k) f.kind = '';
  else { scan.found.forEach(o => { if (o.kind === k) o.kind = ''; }); f.kind = k; }
  drawDateResults('');
});
function applyDates() {
  const mfg = scan.found.find(f => f.kind === 'mfg');
  const exp = scan.found.find(f => f.kind === 'exp');
  if (mfg) $('#prodMfg').value = mfg.v;
  if (exp) { $('#prodExp').value = exp.v; prod.expAuto = false; }
  else prod.expAuto = true;
  updateProdExp();
  finishChain();
}
function finishChain() {
  const wasChain = scan.chain;
  stopScan();
  if (wasChain && settings.autoSave && $('#prodName').value.trim() && $('#prodExp').value) {
    saveProduct();                   // 자동 저장
  } else if (wasChain) {
    toast(!$('#prodName').value.trim() ? '제품 이름만 입력하고 저장해 주세요' : '확인 후 저장을 눌러 주세요');
  }
}

$('#scanShot').addEventListener('click', async () => {
  if (scan.busy && scan.mode === 'date') return;
  if (!video.videoWidth) return $('#fileInput').click();
  if (scan.mode === 'barcode') {
    scan.busy = true;
    const c = grabFrame(video);
    try { const code = await decodeBarcode(c); code ? await onBarcode(code) : status('바코드를 못 찾았어요. 조금 떨어져서 다시 맞춰 주세요.'); }
    finally { wipe(c); scan.busy = false; }
  } else {
    const c = grabFrame(video, { x: 0.06, y: 0.36, w: 0.88, h: 0.28 });
    await shootDate(c);
  }
});
$('#scanSkip').addEventListener('click', () => finishChain());
$('#scanFile').addEventListener('click', () => $('#fileInput').click());
$('#fileInput').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  let bmp;
  try {
    bmp = await createImageBitmap(f);
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    if (scan.mode === 'barcode') {
      status('바코드 읽는 중…');
      const code = await decodeBarcode(c); wipe(c);
      code ? await onBarcode(code) : status('바코드를 못 찾았어요. 바코드가 크게 나오게 다시 찍어 주세요.');
    } else {
      await shootDate(c);
    }
  } catch (err) { console.error(err); status('사진을 읽지 못했어요.'); }
  finally { bmp?.close?.(); }
});

/* 버튼 연결 */
$('#btnAdd').addEventListener('click', () => $('#dlgAdd').showModal());
$('#addDish').addEventListener('click', () => { $('#dlgAdd').close(); openDish(); });
$('#addProd').addEventListener('click', () => { $('#dlgAdd').close(); openProduct(); });
$('#btnCam').addEventListener('click', () => { openProduct(); startScan('barcode', true); });
$('#btnStartScan').addEventListener('click', () => startScan('barcode', true));
$('#btnScanDate').addEventListener('click', () => startScan('date', false));

/* =========================================================
 * 설정
 * ========================================================= */
$('#btnSettings').addEventListener('click', () => {
  $('#setKey').value = settings.apiKey;
  $('#setAutoSave').checked = settings.autoSave;
  $('#dlgSettings').showModal();
});
$('#dlgSettings').addEventListener('close', () => {
  settings.apiKey = $('#setKey').value.trim();
  settings.autoSave = $('#setAutoSave').checked;
  write(LS.set, settings);
});
$('#btnExport').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ items, codeBook, logs }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `냉장고지킴이_${todayISO()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#btnImport').addEventListener('click', () => $('#importFile').click());
$('#importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (!Array.isArray(j.items)) throw 0;
    if (!confirm(`${j.items.length}개 항목을 가져올까요? (현재 목록은 바뀝니다)`)) return;
    items = j.items; codeBook = j.codeBook || {}; logs = j.logs || logs; write(LS.hist, logs);
    saveItems(); write(LS.codes, codeBook); render(); toast('가져오기 완료');
  } catch { toast('올바른 백업 파일이 아니에요'); }
});
$('#btnReset').addEventListener('click', () => {
  if (!confirm('모든 식재료 기록을 지울까요? 되돌릴 수 없어요.')) return;
  items = []; saveItems(); render(); toast('전체 삭제했어요');
});

/* 날짜가 바뀌면 D-day 갱신 */
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

render();
