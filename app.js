// ============================================================
// FRAGMENTS — logika aplikacji
// ============================================================

const STORAGE_KEY = 'fragments_state_v1';

// ---- Definicja czynności ----
// day: 0=niedziela ... 6=sobota (JS Date convention)
const ACTIVITIES = [
  { id: 'parler',      label: 'La Prise de Parole',   sub: 'sesja speakingu',              days: [1,2,3,4,5], color: '#E8564A' },
  { id: 'etude',        label: "L'Étude du Texte",      sub: 'analiza tekstu francuskiego',  days: [1,2,3,4,5], color: '#3E7CB1' },
  { id: 'immersion',    label: 'Immersion Vidéo',        sub: 'comprehensible input',         days: [1,3,5,0],   color: '#4F9D69' },
  { id: 'soir',         label: 'La Révision du Soir',    sub: 'powtórka przed snem',          days: [1,2,3,4,5], color: '#8A5FBF' },
  { id: 'rappel',       label: 'Le Grand Rappel',        sub: 'generalna powtórka Anki',      days: [6,0],       color: '#C97A2B' },
  { id: 'calisthenie',  label: 'Callisthénie',           sub: 'trening kalisteniczny',         days: [1,3,5],     color: '#1F8A70', flexible: 'move-to-saturday' },
  { id: 'corde',        label: 'La Corde à Sauter',      sub: 'skakanka',                      days: [1,3,5],     color: '#D4A017', flexible: 'skippable' },
];

const DAY_NAMES = ['Niedziela','Poniedziałek','Wtorek','Środa','Czwartek','Piątek','Sobota'];
const DAY_SHORT = ['Nd','Pn','Wt','Śr','Cz','Pt','So'];

// ---- Motywy obrazków (10-15 na start) ----
// Każdy motyw to funkcja generująca SVG danego "kawałka" na podstawie indeksu kafla i tego czy odkryty
const IMAGE_THEMES = [
  'Lampion nad rzeką', 'Górski szczyt o świcie', 'Stary latarnik', 'Kwitnąca wiśnia',
  'Kompas podróżnika', 'Zorza polarna', 'Winnica w Prowansji', 'Wieża Eiffla nocą',
  'Lawendowe pole', 'Stary most kamienny', 'Sowa w bibliotece', 'Żagiel na horyzoncie',
  'Mozaika marokańska', 'Lisia kryjówka', 'Konstelacja Byka'
];

// ---- Utils daty ----
function pad(n){ return n.toString().padStart(2,'0'); }
function dateKey(d){ return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
function startOfWeek(d){
  // tydzień zaczyna się w poniedziałek
  const date = new Date(d);
  const day = date.getDay(); // 0=nd
  const diff = (day === 0 ? -6 : 1 - day);
  date.setDate(date.getDate() + diff);
  date.setHours(0,0,0,0);
  return date;
}
function weekId(d){ return dateKey(startOfWeek(d)); }
function addDays(d, n){ const x = new Date(d); x.setDate(x.getDate()+n); return x; }

// ---- Stan ----
function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return { weeks: {}, collection: [], seenThemeQueue: [], soundOn: true };
    const parsed = JSON.parse(raw);
    parsed.weeks = parsed.weeks || {};
    parsed.collection = parsed.collection || [];
    parsed.seenThemeQueue = parsed.seenThemeQueue || [];
    if(parsed.soundOn === undefined) parsed.soundOn = true;
    return parsed;
  }catch(e){
    console.error('Błąd odczytu stanu', e);
    return { weeks: {}, collection: [], seenThemeQueue: [], soundOn: true };
  }
}
function saveState(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let state = loadState();

// ---- Przydział motywu dla tygodnia (bez powtórek zanim pula się wyczerpie) ----
function themeForWeek(wId){
  const wk = state.weeks[wId];
  if(wk && wk.themeIndex !== undefined) return wk.themeIndex;
  // wybierz z puli tych, które nie były ostatnio użyte
  let queue = state.seenThemeQueue;
  if(queue.length === 0){
    queue = IMAGE_THEMES.map((_,i)=>i);
    // przetasuj
    for(let i=queue.length-1;i>0;i--){
      const j = Math.floor(Math.random()*(i+1));
      [queue[i],queue[j]]=[queue[j],queue[i]];
    }
  }
  const idx = queue.pop();
  state.seenThemeQueue = queue;
  return idx;
}

// ---- Pobranie / utworzenie danych tygodnia ----
function getWeek(wId){
  if(!state.weeks[wId]){
    state.weeks[wId] = {
      themeIndex: themeForWeek(wId),
      tiles: {}, // key: `${activityId}_${dateKey}` -> 'done' | 'skipped' | 'moved-pending' | 'moved-done'
      completed: false
    };
    saveState();
  }
  return state.weeks[wId];
}

// ---- Wyznacz listę kafli dla danego tygodnia (uwzględniając elastyczność) ----
function tilesForWeek(monday){
  const wId = weekId(monday);
  const wk = getWeek(wId);
  const tiles = [];

  for(let i=0;i<7;i++){
    const date = addDays(monday, i);
    const dow = date.getDay();
    const dKey = dateKey(date);

    ACTIVITIES.forEach(act => {
      if(!act.days.includes(dow)) return;

      const tileKey = `${act.id}_${dKey}`;
      let status = wk.tiles[tileKey] || 'pending';

      // kalistenika w piątek: jeśli przeniesiona (niezależnie czy już zrobiona czy nie),
      // nie pokazuj w piątek — pojawia się wyłącznie jako kafel sobotni
      if(act.id === 'calisthenie' && dow === 5 && (status === 'moved-pending' || status === 'moved-done')){
        return;
      }
      // pominięta skakanka: nie renderuj wcale (znika z układanki)
      if(act.id === 'corde' && status === 'skipped'){
        return;
      }

      tiles.push({
        key: tileKey,
        activity: act,
        date,
        dow,
        status
      });
    });

    // specjalny wirtualny kafel: kalistenika przeniesiona na sobotę
    if(dow === 6){
      const fridayDate = addDays(monday, 4);
      const fridayKey = `calisthenie_${dateKey(fridayDate)}`;
      const fridayStatus = wk.tiles[fridayKey];
      if(fridayStatus === 'moved-pending' || fridayStatus === 'moved-done'){
        tiles.push({
          key: fridayKey, // ten sam klucz — to ten sam obowiązek, tylko przeniesiony
          activity: ACTIVITIES.find(a=>a.id==='calisthenie'),
          date: fridayDate,
          dow: 6,
          status: fridayStatus === 'moved-done' ? 'done' : 'pending',
          movedLabel: true
        });
      }
    }
  }
  return tiles;
}

function totalTilesInWeek(monday){
  return tilesForWeek(monday).length;
}
function doneTilesInWeek(monday){
  return tilesForWeek(monday).filter(t=>t.status==='done'||t.status==='moved-done').length;
}

// ---- Akcje na kaflach ----
function markDone(tile){
  const wId = weekId(tile.date);
  const wk = getWeek(wId);
  if(tile.movedLabel){
    wk.tiles[tile.key] = 'moved-done';
  } else {
    wk.tiles[tile.key] = 'done';
  }
  saveState();
  checkWeekCompletion(tile.date);
  playSound('chip');
}
function unmarkDone(tile){
  const wId = weekId(tile.date);
  const wk = getWeek(wId);
  if(tile.movedLabel){
    wk.tiles[tile.key] = 'moved-pending';
  } else {
    delete wk.tiles[tile.key];
  }
  saveState();
}
function moveToSaturday(tile){
  const wId = weekId(tile.date);
  const wk = getWeek(wId);
  wk.tiles[tile.key] = 'moved-pending';
  saveState();
  playSound('shift');
}
function skipTile(tile){
  const wId = weekId(tile.date);
  const wk = getWeek(wId);
  wk.tiles[tile.key] = 'skipped';
  saveState();
  checkWeekCompletion(tile.date);
  playSound('dust');
}

function checkWeekCompletion(anyDateInWeek){
  const monday = startOfWeek(anyDateInWeek);
  const wId = weekId(monday);
  const wk = getWeek(wId);
  if(wk.completed) return;
  const total = totalTilesInWeek(monday);
  const done = doneTilesInWeek(monday);
  if(total > 0 && done === total){
    wk.completed = true;
    state.collection.push({ weekId: wId, themeIndex: wk.themeIndex, completedAt: Date.now() });
    saveState();
    setTimeout(()=> showCompletionCelebration(wk.themeIndex), 400);
  }
}

// ============================================================
// DŹWIĘKI — Web Audio API, generowane proceduralnie (bez plików)
// ============================================================
let audioCtx = null;
function ensureAudio(){
  if(!audioCtx){
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if(audioCtx.state === 'suspended') audioCtx.resume();
}
function playSound(type){
  if(!state.soundOn) return;
  try{
    ensureAudio();
    const t0 = audioCtx.currentTime;
    if(type === 'chip'){
      // satysfakcjonujący "click-pop" jak odsłonięcie kafla
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(440, t0);
      o.frequency.exponentialRampToValueAtTime(880, t0+0.08);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.35, t0+0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0+0.22);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0+0.25);

      const o2 = audioCtx.createOscillator();
      const g2 = audioCtx.createGain();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(1200, t0+0.02);
      g2.gain.setValueAtTime(0.0001, t0+0.02);
      g2.gain.exponentialRampToValueAtTime(0.15, t0+0.03);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0+0.15);
      o2.connect(g2); g2.connect(audioCtx.destination);
      o2.start(t0+0.02); o2.stop(t0+0.2);
    } else if(type === 'dust'){
      // miękki "whoosh" - ścieranie/pomijanie
      const bufferSize = audioCtx.sampleRate * 0.3;
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for(let i=0;i<bufferSize;i++){
        data[i] = (Math.random()*2-1) * (1 - i/bufferSize) * 0.3;
      }
      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 800;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.4, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0+0.3);
      noise.connect(filter); filter.connect(g); g.connect(audioCtx.destination);
      noise.start(t0);
    } else if(type === 'shift'){
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(300, t0);
      o.frequency.linearRampToValueAtTime(500, t0+0.15);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.25, t0+0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0+0.2);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0+0.22);
    } else if(type === 'fanfare'){
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f,i)=>{
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        const start = t0 + i*0.09;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.3, start+0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, start+0.5);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(start); o.stop(start+0.55);
      });
    }
  }catch(e){ console.warn('Audio error', e); }
}

// ============================================================
// GENEROWANIE OBRAZKÓW — SVG, deterministyczne per themeIndex
// Każdy kafel to fragment większego obrazu (siatka 7 kolumn x rzędy wg liczby unikalnych slotów dnia)
// ============================================================

function hashStr(s){
  let h = 0;
  for(let i=0;i<s.length;i++){ h = (h*31 + s.charCodeAt(i)) | 0; }
  return Math.abs(h);
}

// Paleta na motyw (deterministyczna z indeksu)
const THEME_PALETTES = [
  ['#2E5C8A','#6FA8D8','#F2C572','#1A3A5C','#D8E8F5'], // Lampion nad rzeką
  ['#7A4A9C','#B87FD0','#F5A623','#3A2050','#FFE8B0'], // Górski szczyt o świcie
  ['#1F4E5F','#3E8CA6','#F2E3C6','#0D2B35','#E8965A'], // Stary latarnik
  ['#D67B9C','#F5B8CE','#8FBF6B','#5C2E42','#FFF0F5'], // Kwitnąca wiśnia
  ['#B5651D','#E8A853','#3E6B5C','#2A1A0D','#F5D9A8'], // Kompas podróżnika
  ['#1A5C4A','#3ECFA0','#8A2BE2','#0A2A22','#C9F5E8'], // Zorza polarna
  ['#6B8E3A','#A8C96B','#8B4A2E','#3A4A1A','#F0E6C8'], // Winnica w Prowansji
  ['#2A3550','#5C6B9C','#F2C572','#141A2A','#D8DCF0'], // Wieża Eiffla nocą
  ['#6B5B95','#A599C9','#F5D576','#2E2645','#EDE6F5'], // Lawendowe pole
  ['#6B5745','#A38B6D','#8FA85C','#3A2E20','#E8DCC8'], // Stary most kamienny
  ['#3A2E45','#6B5478','#D4A017','#1A1420','#E8C97A'], // Sowa w bibliotece
  ['#2A6B8A','#5CA8C9','#F2E3B8','#123545','#D8EEF5'], // Żagiel na horyzoncie
  ['#B5473A','#E8956B','#3E8C8A','#4A1F1A','#F5D9A0'], // Mozaika marokańska
  ['#C9622E','#E8A868','#5C3A28','#3A1F10','#F5DCC0'], // Lisia kryjówka
  ['#1A1F45','#3E4A8A','#F5D576','#0A0D2A','#C9CFF0'], // Konstelacja Byka
];

// generuje SVG-fragment: pełny obraz przycięty do konkretnego "kafla" siatki
function generateFragmentSVG(themeIndex, slotIndex, totalSlots, revealed, viewW, viewH){
  const palette = THEME_PALETTES[themeIndex % THEME_PALETTES.length];
  const seed = themeIndex * 1000 + 7;

  // deterministyczny pseudo-random na bazie seeda
  function rnd(n){
    const x = Math.sin(seed + n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  // budujemy pełną scenę SVG (te same kształty niezależnie od slotu — przycinamy przez clipPath)
  const cols = Math.ceil(Math.sqrt(totalSlots));
  const rows = Math.ceil(totalSlots / cols);
  const col = slotIndex % cols;
  const row = Math.floor(slotIndex / cols);
  const cellW = viewW / cols;
  const cellH = viewH / rows;
  const clipX = col * cellW;
  const clipY = row * cellH;

  if(!revealed){
    // szary, "kamienny" niekolorowy kafel z lekką teksturą pęknięć
    const crackSeed = slotIndex;
    let cracks = '';
    for(let i=0;i<3;i++){
      const x1 = rnd(crackSeed+i)*cellW, y1 = rnd(crackSeed+i+10)*cellH;
      const x2 = rnd(crackSeed+i+20)*cellW, y2 = rnd(crackSeed+i+30)*cellH;
      cracks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#00000022" stroke-width="1"/>`;
    }
    return `<svg viewBox="0 0 ${cellW} ${cellH}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">
      <defs>
        <linearGradient id="g${slotIndex}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#8A8378"/>
          <stop offset="100%" stop-color="#6B655C"/>
        </linearGradient>
      </defs>
      <rect width="${cellW}" height="${cellH}" fill="url(#g${slotIndex})"/>
      ${cracks}
      <rect width="${cellW}" height="${cellH}" fill="none" stroke="#4A453E" stroke-width="1.5"/>
    </svg>`;
  }

  // KOLOROWA pełna scena, generowana raz, ale tu renderujemy tylko widoczny fragment przez viewBox offset
  // Budujemy "świat" o rozmiarze viewW x viewH z motywem zależnym od themeIndex (kilka archetypowych scen)
  const [c1,c2,c3,c4,c5] = palette;

  let shapes = '';
  // tło - gradient
  shapes += `<rect x="0" y="0" width="${viewW}" height="${viewH}" fill="url(#bg${themeIndex})"/>`;

  // słońce/księżyc
  const sunX = viewW * (0.2 + rnd(1)*0.6);
  const sunY = viewH * (0.15 + rnd(2)*0.2);
  shapes += `<circle cx="${sunX}" cy="${sunY}" r="${viewW*0.09}" fill="${c3}" opacity="0.9"/>`;
  shapes += `<circle cx="${sunX}" cy="${sunY}" r="${viewW*0.15}" fill="${c3}" opacity="0.25"/>`;

  // góry / fale w tle
  const horizonY = viewH * 0.55;
  shapes += `<path d="M0,${horizonY} `;
  for(let x=0;x<=viewW;x+=viewW/8){
    const y = horizonY - Math.sin((x/viewW)*Math.PI*2 + seed)*viewH*0.08 - rnd(x)*viewH*0.05;
    shapes += `L${x},${y} `;
  }
  shapes += `L${viewW},${viewH} L0,${viewH} Z" fill="${c2}" opacity="0.85"/>`;

  // drugi plan ciemniejszy
  const horizon2Y = viewH * 0.72;
  shapes += `<path d="M0,${horizon2Y} `;
  for(let x=0;x<=viewW;x+=viewW/6){
    const y = horizon2Y - Math.cos((x/viewW)*Math.PI*1.5 + seed*0.5)*viewH*0.06;
    shapes += `L${x},${y} `;
  }
  shapes += `L${viewW},${viewH} L0,${viewH} Z" fill="${c1}"/>`;

  // dekoracyjne elementy - kropki/gwiazdy/liście rozrzucone deterministycznie
  for(let i=0;i<18;i++){
    const x = rnd(i*3+1)*viewW;
    const y = rnd(i*3+2)*viewH*0.5;
    const r = 2 + rnd(i*3+3)*4;
    shapes += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c4}" opacity="${0.3+rnd(i)*0.4}"/>`;
  }

  // centralny motyw - prosty ikoniczny kształt (latarnia/wieża/kwiat w zależności od parzystości)
  const cx = viewW*0.5, cy = viewH*0.6;
  if(themeIndex % 3 === 0){
    // wieża/latarnia
    shapes += `<rect x="${cx-viewW*0.02}" y="${cy-viewH*0.25}" width="${viewW*0.04}" height="${viewH*0.35}" fill="${c4}"/>`;
    shapes += `<circle cx="${cx}" cy="${cy-viewH*0.28}" r="${viewW*0.035}" fill="${c5}"/>`;
  } else if(themeIndex % 3 === 1){
    // kwiat / drzewo
    shapes += `<circle cx="${cx}" cy="${cy-viewH*0.15}" r="${viewW*0.08}" fill="${c5}" opacity="0.9"/>`;
    shapes += `<rect x="${cx-viewW*0.008}" y="${cy-viewH*0.1}" width="${viewW*0.016}" height="${viewH*0.2}" fill="${c4}"/>`;
  } else {
    // most / łuk
    shapes += `<path d="M${cx-viewW*0.2},${cy+viewH*0.1} Q${cx},${cy-viewH*0.15} ${cx+viewW*0.2},${cy+viewH*0.1}" stroke="${c4}" stroke-width="${viewW*0.02}" fill="none"/>`;
  }

  const full = `<svg width="0" height="0"><defs>
    <linearGradient id="bg${themeIndex}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${c5}"/>
      <stop offset="100%" stop-color="${c3}" stop-opacity="0.6"/>
    </linearGradient>
  </defs></svg>`;

  return `<svg viewBox="${clipX} ${clipY} ${cellW} ${cellH}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" style="overflow:visible">
    <svg viewBox="0 0 ${viewW} ${viewH}" x="0" y="0" width="${viewW}" height="${viewH}" style="position:absolute">
      <defs>
        <linearGradient id="bg${themeIndex}-${slotIndex}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${c5}"/>
          <stop offset="100%" stop-color="${c3}" stop-opacity="0.6"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${viewW}" height="${viewH}" fill="url(#bg${themeIndex}-${slotIndex})"/>
      ${shapes.replace(`url(#bg${themeIndex})`, `url(#bg${themeIndex}-${slotIndex})`)}
    </svg>
  </svg>`;
}

// ============================================================
// RENDEROWANIE UI
// ============================================================

const VIEW_W = 400, VIEW_H = 400;

function fmtDate(d){
  return `${DAY_SHORT[d.getDay()]} ${d.getDate()}.${pad(d.getMonth()+1)}`;
}

let currentMonday = startOfWeek(new Date());
let longPressTimer = null;
let longPressTile = null;

function render(){
  renderWeekHeader();
  renderPuzzle();
  renderTileList();
  renderCollectionBadge();
}

function renderWeekHeader(){
  const el = document.getElementById('week-range');
  const sunday = addDays(currentMonday,6);
  el.textContent = `${fmtDate(currentMonday)} — ${fmtDate(sunday)}`;

  const today = startOfWeek(new Date());
  document.getElementById('btn-today').style.display =
    (weekId(currentMonday) === weekId(today)) ? 'none' : 'inline-flex';
}

function renderPuzzle(){
  const tiles = tilesForWeek(currentMonday);
  const wId = weekId(currentMonday);
  const wk = getWeek(wId);
  const themeIndex = wk.themeIndex;

  const total = tiles.length;
  const cols = Math.ceil(Math.sqrt(total));
  const rows = Math.ceil(total / cols);

  const grid = document.getElementById('puzzle-grid');
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  grid.style.aspectRatio = `${cols} / ${rows}`;
  grid.innerHTML = '';

  tiles.forEach((tile, idx) => {
    const revealed = tile.status === 'done' || tile.status === 'moved-done';
    const cell = document.createElement('div');
    cell.className = 'tile' + (revealed ? ' tile--revealed' : '');
    cell.innerHTML = generateFragmentSVG(themeIndex, idx, total, revealed, VIEW_W, VIEW_H);
    grid.appendChild(cell);
  });

  document.getElementById('theme-name').textContent =
    wk.completed ? `✓ ${IMAGE_THEMES[themeIndex]}` : `? ? ?`;

  const done = doneTilesInWeek(currentMonday);
  document.getElementById('progress-text').textContent = `${done} / ${total} fragmentów odkrytych`;
}

function statusLabel(tile){
  if(tile.status === 'done' || tile.status === 'moved-done') return 'zrobione';
  if(tile.movedLabel) return 'przeniesione z piątku';
  return 'do zrobienia';
}

function renderTileList(){
  const tiles = tilesForWeek(currentMonday);
  const container = document.getElementById('tile-list');
  container.innerHTML = '';

  // grupuj wg dnia
  const byDay = {};
  tiles.forEach(t => {
    const k = dateKey(t.date);
    if(!byDay[k]) byDay[k] = [];
    byDay[k].push(t);
  });

  const today = new Date(); today.setHours(0,0,0,0);

  Object.keys(byDay).sort().forEach(k => {
    const dayTiles = byDay[k];
    const d = dayTiles[0].date;
    const isToday = dateKey(d) === dateKey(today);

    const dayBlock = document.createElement('div');
    dayBlock.className = 'day-block' + (isToday ? ' day-block--today' : '');

    const heading = document.createElement('div');
    heading.className = 'day-heading';
    heading.textContent = `${DAY_NAMES[d.getDay()]}${isToday ? ' · dziś' : ''}`;
    dayBlock.appendChild(heading);

    dayTiles.forEach(tile => {
      const row = document.createElement('div');
      const done = tile.status === 'done' || tile.status === 'moved-done';
      row.className = 'activity-row' + (done ? ' activity-row--done' : '');
      row.style.setProperty('--accent', tile.activity.color);

      const checkbox = document.createElement('div');
      checkbox.className = 'checkbox';
      if(done) checkbox.innerHTML = '✓';

      const info = document.createElement('div');
      info.className = 'activity-info';
      const nameLine = document.createElement('div');
      nameLine.className = 'activity-name';
      nameLine.textContent = tile.activity.label;
      if(tile.movedLabel){
        const badge = document.createElement('span');
        badge.className = 'moved-badge';
        badge.textContent = 'z piątku';
        nameLine.appendChild(badge);
      }
      const subLine = document.createElement('div');
      subLine.className = 'activity-sub';
      subLine.textContent = tile.activity.sub;

      info.appendChild(nameLine);
      info.appendChild(subLine);

      row.appendChild(checkbox);
      row.appendChild(info);

      // przycisk "przenieś na sobotę" dla kalisteniki w piątek
      if(tile.activity.id === 'calisthenie' && tile.dow === 5 && !done){
        const moveBtn = document.createElement('button');
        moveBtn.className = 'mini-btn';
        moveBtn.textContent = '→ Sob';
        moveBtn.title = 'Przenieś na sobotę';
        moveBtn.addEventListener('click', (e)=>{
          e.stopPropagation();
          moveToSaturday(tile);
          render();
        });
        row.appendChild(moveBtn);
      }

      row.addEventListener('click', ()=>{
        if(done){
          unmarkDone(tile);
        } else {
          markDone(tile);
        }
        render();
      });

      // long-press dla skakanki -> pomiń
      if(tile.activity.id === 'corde' && !done){
        row.addEventListener('touchstart', (e)=> startLongPress(tile));
        row.addEventListener('touchend', cancelLongPress);
        row.addEventListener('touchmove', cancelLongPress);
        row.addEventListener('mousedown', (e)=> startLongPress(tile));
        row.addEventListener('mouseup', cancelLongPress);
        row.addEventListener('mouseleave', cancelLongPress);
      }

      dayBlock.appendChild(row);
    });

    container.appendChild(dayBlock);
  });
}

function startLongPress(tile){
  longPressTile = tile;
  longPressTimer = setTimeout(()=>{
    if(navigator.vibrate) navigator.vibrate(40);
    skipTile(tile);
    render();
    longPressTimer = null;
  }, 600);
}
function cancelLongPress(){
  if(longPressTimer){ clearTimeout(longPressTimer); longPressTimer = null; }
}

function renderCollectionBadge(){
  document.getElementById('collection-count').textContent = state.collection.length;
}

// ---- Nawigacja tygodni ----
document.getElementById('btn-prev').addEventListener('click', ()=>{
  currentMonday = addDays(currentMonday, -7);
  render();
});
document.getElementById('btn-next').addEventListener('click', ()=>{
  currentMonday = addDays(currentMonday, 7);
  render();
});
document.getElementById('btn-today').addEventListener('click', ()=>{
  currentMonday = startOfWeek(new Date());
  render();
});

// ---- Kolekcja ----
document.getElementById('btn-collection').addEventListener('click', ()=>{
  renderCollectionModal();
  document.getElementById('modal-collection').classList.add('open');
});
document.getElementById('btn-close-collection').addEventListener('click', ()=>{
  document.getElementById('modal-collection').classList.remove('open');
});

function renderCollectionModal(){
  const grid = document.getElementById('collection-grid');
  grid.innerHTML = '';
  if(state.collection.length === 0){
    grid.innerHTML = '<p class="empty-state">Twoja kolekcja jest jeszcze pusta.<br>Ukończ pierwszy tydzień, aby odkryć obraz.</p>';
    return;
  }
  [...state.collection].reverse().forEach(item => {
    const card = document.createElement('div');
    card.className = 'collection-card';
    const svgWrap = document.createElement('div');
    svgWrap.className = 'collection-thumb';
    svgWrap.innerHTML = generateFragmentSVG(item.themeIndex, 0, 1, true, VIEW_W, VIEW_H);
    const label = document.createElement('div');
    label.className = 'collection-label';
    label.textContent = IMAGE_THEMES[item.themeIndex];
    const date = document.createElement('div');
    date.className = 'collection-date';
    date.textContent = new Date(item.completedAt).toLocaleDateString('pl-PL');
    card.appendChild(svgWrap);
    card.appendChild(label);
    card.appendChild(date);
    grid.appendChild(card);
  });
}

// ---- Celebracja ukończenia tygodnia ----
function showCompletionCelebration(themeIndex){
  playSound('fanfare');
  const modal = document.getElementById('modal-celebration');
  const img = document.getElementById('celebration-image');
  img.innerHTML = generateFragmentSVG(themeIndex, 0, 1, true, VIEW_W, VIEW_H);
  document.getElementById('celebration-title').textContent = IMAGE_THEMES[themeIndex];
  modal.classList.add('open');
  confettiBurst();
}
document.getElementById('btn-close-celebration').addEventListener('click', ()=>{
  document.getElementById('modal-celebration').classList.remove('open');
});

function confettiBurst(){
  const container = document.getElementById('confetti-layer');
  container.innerHTML = '';
  const colors = ['#E8B923','#1A1508','#E8564A','#4F9D69','#8A5FBF'];
  for(let i=0;i<40;i++){
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = (45 + Math.random()*10) + '%';
    piece.style.background = colors[Math.floor(Math.random()*colors.length)];
    piece.style.animationDelay = (Math.random()*0.3)+'s';
    piece.style.setProperty('--dx', (Math.random()*300-150)+'px');
    piece.style.setProperty('--rot', (Math.random()*720-360)+'deg');
    container.appendChild(piece);
  }
  setTimeout(()=>{ container.innerHTML=''; }, 2000);
}

// ---- Dźwięk toggle ----
function updateSoundIcon(){
  document.getElementById('btn-sound').textContent = state.soundOn ? '🔊' : '🔇';
}
document.getElementById('btn-sound').addEventListener('click', ()=>{
  state.soundOn = !state.soundOn;
  saveState();
  updateSoundIcon();
  if(state.soundOn) playSound('chip');
});

// ---- Init ----
updateSoundIcon();
render();

// ---- Service worker ----
if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{
    navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('SW registration failed', e));
  });
}
