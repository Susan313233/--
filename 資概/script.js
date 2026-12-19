import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getDatabase,
  ref,
  onValue,
  runTransaction
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

// ==================== Firebase 設定區（請填入你的專案金鑰） ====================
const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  databaseURL: 'https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID'
};

const isFirebaseConfigured =
  firebaseConfig.apiKey &&
  !firebaseConfig.apiKey.includes('YOUR_') &&
  firebaseConfig.databaseURL &&
  !firebaseConfig.databaseURL.includes('YOUR_');

const urlParams = new URLSearchParams(window.location.search);
const ROOM_ID = urlParams.get('room') || 'corn-peach';

// ==================== 狀態管理 ====================
const MAX_LINES = 20;
const defaultChapters = () => ([
  {
    id: 1,
    title: '第一章',
    status: 'open', // open | generating | ready
    lines: [],
    aiScenes: null,
    summary: ''
  }
]);

let chapters = defaultChapters();
let selectedChapterIndex = 0;
let cooldownActive = false;
let blockedCount = 0;
let lastRandomLine = '';

// 本地多分頁同步備援（未設定 Firebase 時使用）
const SYNC_CHANNEL_NAME = `live_story_chain_${ROOM_ID}_v1`;
const STORAGE_KEY = `live_story_chain_state_${ROOM_ID}_v1`;
const tabId = 'tab_' + Math.random().toString(36).slice(2, 9);
const syncChannel = ('BroadcastChannel' in window) ? new BroadcastChannel(SYNC_CHANNEL_NAME) : null;
let syncVersion = 0;
let cloudDb = null;
let roomRef = null;
const activeGenerationTimers = new Map();

// 劇場播放器狀態
let theaterSlides = [];
let currentSlideIdx = 0;
let typewriterTimer = null;
let ttsEnabled = true;

// 官方 10 集劇本資料
const OFFICIAL_SCRIPT = [
  { ep: '第一集：控制狂丈夫', text: '玉米家中客廳，桌上擺滿食物。玉米：「老婆！來！今天我特別幫妳準備了大餐！」水蜜桃：「可是我想出去工作……」玉米臉色一變：「待在家裡陪我就好了！」水蜜桃內心：「我一定要想辦法離開這個地方！」' },
  { ep: '第二集：超市求職失敗', text: '水蜜桃偷偷到超市應徵店員，卻被告知沒有適合的職缺。她失落離開：「連工作都找不到，我到底該怎麼辦……」' },
  { ep: '第三集：神祕的青瓜教練', text: '水蜜桃走進健身房遇見青瓜教練，激動喊出：「教練！我一定要在一個月內變得足夠強壯，把玉米關進小黑屋！」青瓜：「放心！我會幫助妳！」' },
  { ep: '第四集：玉米發現秘密', text: '玉米發現水蜜桃每天偷偷出門去健身房，憤怒地將她困在家中：「從今天開始，妳哪裡都不准去！」' },
  { ep: '第五集：青瓜的營救計畫', text: '青瓜潛入玉米家救出水蜜桃，雙方爆發衝突。青瓜制服玉米：「現在換你體會被控制的感覺了！」兩人將玉米關進小黑屋並強迫餵食。' },
  { ep: '第六集：一個月後的復仇', text: '一個月後玉米變得臃腫求饒。水蜜桃冷漠宣告：「從今天之後，我們再無瓜葛。」轉身頭也不回地離開。' },
  { ep: '第七集：兩年後的幸福生活', text: '兩年後，水蜜桃與青瓜結婚並育有一子，在健身房過著自由幸福的日子。' },
  { ep: '第八集：草莓的求救', text: '草莓慌張跑進健身房求救：「我三個月後要把玉米關進小黑屋！」水蜜桃與青瓜震驚：「怎麼又是他？！」' },
  { ep: '第九集：玉米的陷阱', text: '三人來到玉米家算帳，卻中了玉米的圈套，大門反鎖，水蜜桃、青瓜和草莓全部被囚禁。' },
  { ep: '第十集：最後的救援', text: '水蜜桃與青瓜的兒子機警打電話報警，警察破門逮捕玉米，成功救出三人，迎來幸福團聚。' },
  { ep: '最終幕：邪惡的微笑', text: '監獄裡，玉米默默開始鍛鍊，抬起頭露出邪惡笑容：「你們以為……這樣就結束了嗎？等著吧……我一定會回來的。」(全劇終？)' }
];

// 模擬 80 位同學搶接的八點檔幽默台詞池
const RUSH_POOL = [
  ['小華', '玉米端出十碗滷肉飯逼吃！'],
  ['阿強', '水蜜桃趁機躲進衣櫃換運動服'],
  ['美玲', '青瓜教練在樓下吹哨子暗號'],
  ['大明', '水蜜桃從二樓綁床單滑降逃跑'],
  ['小美', '玉米舉起啞鈴追了出來大喊'],
  ['俊傑', '草莓突然騎著電動滑板車救援'],
  ['詩涵', '三人躲進超市倉庫避風頭'],
  ['志豪', '玉米買光整條街的雞胸肉'],
  ['雅婷', '青瓜開始教水蜜桃極限深蹲'],
  ['建宏', '水蜜桃一拳打穿沙包震驚全場'],
  ['欣怡', '一個月後肌肉水蜜桃霸氣回歸'],
  ['宗翰', '玉米嚇得手上的蛋白粉灑滿地'],
  ['佳蓉', '青瓜反鎖大門開啟小黑屋模式'],
  ['承翰', '水蜜桃冷笑：現在換你吃大餐！'],
  ['宜臻', '玉米淚崩：我再也不當控制狂了'],
  ['柏宇', '草莓感動到在旁邊狂拍手'],
  ['宥辰', '警笛聲突然在屋外大作'],
  ['品妤', '原來是兒子機警打電話報警了'],
  ['冠宇', '警察把臃腫的玉米帶走關起來'],
  ['思穎', '玉米在獄中神秘一笑準備復出']
];

// 卡關急救用：隨機生成接力句池（皆 <= 20 字）
const RANDOM_LINE_POOL = [
  '玉米把蛋白粉當調味料撒滿整桌！',
  '水蜜桃偷偷把啞鈴藏進抱枕套裡。',
  '青瓜教練吹哨子呼叫空中支援！',
  '超市店員：抱歉，只徵會深蹲的。',
  '玉米：妳敢出門，我就煮十鍋粥！',
  '水蜜桃用湯匙挖出逃生地道了！',
  '草莓衝進健身房喊：救命啊玉米！',
  '小黑屋裡飄出烤地瓜的香味……',
  '兒子打給警察：我爸又在逼吃飯！',
  '玉米在監獄做伏地挺身冷笑一聲。',
  '青瓜一記過肩摔把玉米定在牆上！',
  '水蜜桃戴上墨鏡：今天換我當老大！'
];

// ==================== 同步層（Firebase 優先，本地多分頁備援） ====================
function setSyncBadge(mode, text) {
  const badge = document.getElementById('syncModeBadge');
  const liveText = document.getElementById('liveStatusText');
  if (!badge) return;
  if (mode === 'cloud') {
    badge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30';
    badge.textContent = text;
    if (liveText) liveText.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span> 跨裝置雲端同步中';
  } else {
    badge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30';
    badge.textContent = text;
    if (liveText) liveText.innerHTML = '<span class="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span> 本地多分頁模式';
  }
}

function normalizeState(raw) {
  if (!raw || !Array.isArray(raw.chapters) || raw.chapters.length === 0) {
    return { chapters: defaultChapters(), blockedCount: 0, updatedAt: Date.now() };
  }
  return {
    chapters: raw.chapters.map((ch, idx) => ({
      id: ch.id || idx + 1,
      title: ch.title || `第${numToChinese(idx + 1)}章`,
      status: ch.status || 'open',
      lines: Array.isArray(ch.lines) ? ch.lines : [],
      aiScenes: Array.isArray(ch.aiScenes) ? ch.aiScenes : null,
      summary: ch.summary || ''
    })),
    blockedCount: Number(raw.blockedCount || 0),
    updatedAt: Number(raw.updatedAt || Date.now())
  };
}

function initSync() {
  if (isFirebaseConfigured) {
    try {
      const app = initializeApp(firebaseConfig);
      cloudDb = getDatabase(app);
      roomRef = ref(cloudDb, `rooms/${ROOM_ID}`);
      setSyncBadge('cloud', `☁️ 雲端房間：${ROOM_ID}`);

      onValue(roomRef, (snapshot) => {
        const val = snapshot.val();
        if (!val) {
          // 初次建立房間
          runTransaction(roomRef, (curr) => curr || {
            chapters: defaultChapters(),
            blockedCount: 0,
            updatedAt: Date.now()
          });
          return;
        }
        const state = normalizeState(val);
        chapters = state.chapters;
        blockedCount = state.blockedCount;
        if (selectedChapterIndex >= chapters.length) {
          selectedChapterIndex = chapters.length - 1;
        }
        chapters.forEach((ch, idx) => {
          if (ch.status === 'generating' && !activeGenerationTimers.has(ch.id)) {
            scheduleAIGeneration(idx, 2800);
          }
        });
        renderAll();
      }, () => {
        setSyncBadge('local', '⚠️ 雲端連線失敗，已改用本地同步');
        initLocalMultiTabSync();
      });
      return;
    } catch (e) {
      console.error('Firebase init error:', e);
    }
  }

  setSyncBadge('local', '💻 本地多分頁（填入 Firebase 可跨裝置）');
  initLocalMultiTabSync();
}

function broadcastLocalState() {
  syncVersion++;
  const snap = {
    tabId,
    version: syncVersion,
    chapters,
    blockedCount,
    updatedAt: Date.now()
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
  } catch (e) {}
  if (syncChannel) syncChannel.postMessage(snap);
}

function applyLocalSnapshot(snap) {
  if (!snap || snap.tabId === tabId) return;
  if (typeof snap.version === 'number' && snap.version <= syncVersion) return;
  syncVersion = snap.version || (syncVersion + 1);
  const state = normalizeState(snap);
  chapters = state.chapters;
  blockedCount = state.blockedCount;
  if (selectedChapterIndex >= chapters.length) {
    selectedChapterIndex = chapters.length - 1;
  }
  chapters.forEach((ch, idx) => {
    if (ch.status === 'generating' && !activeGenerationTimers.has(ch.id)) {
      scheduleAIGeneration(idx, 2800);
    }
  });
  renderAll();
}

function initLocalMultiTabSync() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const state = normalizeState(parsed);
      chapters = state.chapters;
      blockedCount = state.blockedCount;
      syncVersion = parsed.version || 0;
      selectedChapterIndex = Math.max(0, chapters.length - 1);
    }
  } catch (e) {}

  if (syncChannel) syncChannel.onmessage = (e) => applyLocalSnapshot(e.data);
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        applyLocalSnapshot(JSON.parse(e.newValue));
      } catch (err) {}
    }
  });
}

// ==================== Web Audio 音效 ====================
function playTone(freq = 520, duration = 0.14, type = 'triangle') {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (e) {}
}

function playFanfare() {
  playTone(523.25, 0.14);
  setTimeout(() => playTone(659.25, 0.14), 120);
  setTimeout(() => playTone(783.99, 0.28), 240);
}

// ==================== 多層次亂碼過濾 ====================
function validateInput(text) {
  const trimmed = text.trim();
  if (!trimmed) return '內容不能是空白的喔！';
  if (/^[\s\p{P}\p{S}]+$/u.test(trimmed)) return '偵測到純標點／符號，請輸入有意義的劇情！';
  if (/^\d+$/.test(trimmed)) return '偵測到純數字刷屏，已自動退回不計入額度！';
  if (/^(.)\1{2,}$/.test(trimmed)) return '偵測到重複字元刷屏（如：哈哈哈／111），請換句話說！';
  if (trimmed.length > 20) return '每句限 20 字以內喔！';
  return null;
}

// ==================== Toast 通知 ====================
function showToast(msg, type = 'info') {
  const el = document.getElementById('toast');
  const colors = {
    info: 'bg-slate-900/95 border-yellow-400/50 text-yellow-200',
    success: 'bg-emerald-950/95 border-emerald-400/60 text-emerald-200',
    error: 'bg-rose-950/95 border-rose-400/60 text-rose-200'
  };
  el.className = `fixed top-20 right-4 z-50 max-w-sm px-4 py-3 rounded-2xl shadow-2xl border text-sm font-bold animate-pop ${colors[type] || colors.info}`;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

// ==================== 渲染介面 ====================
function renderAll() {
  const tabsEl = document.getElementById('chapterTabs');
  tabsEl.innerHTML = chapters.map((ch, idx) => {
    const isActive = idx === selectedChapterIndex;
    const readyClass = ch.status === 'ready' ? 'chapter-ready' : '';
    const activeClass = isActive ? 'bg-yellow-400 text-slate-950 font-black' : 'bg-white/10 text-slate-200 hover:bg-white/20';
    const icon = ch.status === 'ready' ? '🎬' : (ch.status === 'generating' ? '⏳' : '✍️');
    return `
      <button type="button" onclick="selectChapter(${idx})" class="px-3.5 py-1.5 rounded-xl text-xs border border-white/15 transition flex items-center gap-1.5 ${activeClass} ${readyClass}">
        <span>${icon}</span> ${ch.title} (${ch.lines.length}/${MAX_LINES})
      </button>
    `;
  }).join('');

  const ch = chapters[selectedChapterIndex];
  const pct = Math.min(100, Math.round((ch.lines.length / MAX_LINES) * 100));
  document.getElementById('progressBar').style.width = pct + '%';
  document.getElementById('progressText').textContent = `${ch.title}：${ch.lines.length} / ${MAX_LINES} 句`;

  const statusEl = document.getElementById('statusText');
  const badgeEl = document.getElementById('activeChapterBadge');
  const theaterBanner = document.getElementById('theaterBanner');
  const genBanner = document.getElementById('generatingBanner');

  if (ch.status === 'open') {
    statusEl.textContent = '開放全班搶接中…';
    badgeEl.textContent = '🟢 接收接力中';
    theaterBanner.classList.add('hidden');
    genBanner.classList.add('hidden');
  } else if (ch.status === 'generating') {
    statusEl.textContent = '已鎖定 · AI 背景生成短片中';
    badgeEl.textContent = '⏳ AI 順稿合成中';
    theaterBanner.classList.add('hidden');
    genBanner.classList.remove('hidden');
  } else {
    statusEl.textContent = '已鎖定 · 短片已就緒可播放！';
    badgeEl.textContent = '🎬 成品已就緒';
    document.getElementById('theaterBannerTitle').textContent = `${ch.title} AI 八點檔短片已生成完畢！`;
    theaterBanner.classList.remove('hidden');
    genBanner.classList.add('hidden');
  }

  const feed = document.getElementById('storyFeed');
  if (ch.lines.length === 0) {
    feed.innerHTML = `<div class="h-full flex flex-col items-center justify-center text-slate-400 text-sm py-12">
      <div class="text-4xl mb-2">🍿</div>
      <div>${ch.title} 尚未有句子，快來搶接第一句吧！</div>
    </div>`;
  } else {
    feed.innerHTML = ch.lines.map((item, i) => `
      <div class="animate-pop rounded-2xl bg-white/5 border border-white/10 px-4 py-3 flex items-start gap-3">
        <div class="w-7 h-7 rounded-full bg-gradient-to-br from-yellow-400 to-rose-400 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
          ${i + 1}
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-yellow-300">${escapeHtml(item.author)}</span>
            <span class="text-[10px] text-slate-500">${escapeHtml(item.time)}</span>
          </div>
          <p class="text-sm text-white font-medium mt-0.5 break-words">${escapeHtml(item.text)}</p>
        </div>
      </div>
    `).join('');
    feed.scrollTop = feed.scrollHeight;
  }

  document.getElementById('blockedCount').textContent = blockedCount;
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function selectChapter(idx) {
  selectedChapterIndex = idx;
  renderAll();
}

function fillSample(text) {
  const input = document.getElementById('storyInput');
  input.value = text;
  updateCharCount();
  input.focus();
}

function generateRandomLine() {
  const candidates = RANDOM_LINE_POOL.filter(line => line !== lastRandomLine);
  const pool = candidates.length ? candidates : RANDOM_LINE_POOL;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  lastRandomLine = picked;

  const input = document.getElementById('storyInput');
  const errEl = document.getElementById('filterError');
  input.value = picked;
  errEl.classList.add('hidden');
  updateCharCount();
  input.focus();
  playTone(620, 0.07, 'sine');
  showToast('🎲 已填入隨機句子，可直接送出或微調！', 'info');
}

function updateCharCount() {
  const len = document.getElementById('storyInput').value.length;
  document.getElementById('charCounter').textContent = `${len} / 20`;
}

document.getElementById('storyInput').addEventListener('input', updateCharCount);

// ==================== 送出句子與自動切分 ====================
function submitLine(forcedAuthor = null, forcedText = null) {
  const input = document.getElementById('storyInput');
  const errEl = document.getElementById('filterError');
  const isManual = forcedText === null;
  const author = forcedAuthor || (document.getElementById('nicknameInput').value.trim() || '吃瓜同學');
  const text = isManual ? input.value : forcedText;

  if (isManual && cooldownActive) {
    showToast('⚡ 1 秒防連點保護中，請稍候一下！', 'error');
    return;
  }

  const validationErr = validateInput(text);
  if (validationErr) {
    if (isManual) {
      if (roomRef) {
        runTransaction(roomRef, (curr) => {
          const s = normalizeState(curr);
          s.blockedCount += 1;
          s.updatedAt = Date.now();
          return s;
        });
      } else {
        blockedCount++;
        broadcastLocalState();
        renderAll();
      }
      errEl.textContent = '🛡️ ' + validationErr;
      errEl.classList.remove('hidden');
      input.classList.add('animate-shake');
      setTimeout(() => input.classList.remove('animate-shake'), 380);
      playTone(180, 0.18, 'sawtooth');
    }
    return;
  }

  errEl.classList.add('hidden');
  if (isManual) {
    input.value = '';
    updateCharCount();
    startCooldown();
  }

  const newEntry = {
    author: author.trim(),
    text: text.trim(),
    time: new Date().toTimeString().slice(0, 8)
  };

  if (roomRef) {
    let triggeredChIdx = -1;
    let triggeredChTitle = '';
    let nextTitle = '';

    runTransaction(roomRef, (curr) => {
      const s = normalizeState(curr);
      const openIdx = s.chapters.findIndex(c => c.status === 'open');
      if (openIdx === -1) return s;

      const target = s.chapters[openIdx];
      target.lines.push(newEntry);

      if (target.lines.length >= MAX_LINES) {
        target.status = 'generating';
        const nextId = s.chapters.length + 1;
        nextTitle = `第${numToChinese(nextId)}章`;
        s.chapters.push({
          id: nextId,
          title: nextTitle,
          status: 'open',
          lines: [],
          aiScenes: null,
          summary: ''
        });
        triggeredChIdx = openIdx;
        triggeredChTitle = target.title;
      }

      s.updatedAt = Date.now();
      return s;
    }).then(() => {
      playTone(480 + Math.random() * 160, 0.08);
      if (triggeredChIdx >= 0) {
        showToast(`🎉 ${triggeredChTitle} 已集滿 20 句！AI 正在背景合成短片，並已開啟${nextTitle}！`, 'success');
        scheduleAIGeneration(triggeredChIdx, 2800);
      }
    });
    return;
  }

  // 本地備援模式
  const openIdx = chapters.findIndex(c => c.status === 'open');
  if (openIdx === -1) return;
  const targetChapter = chapters[openIdx];
  targetChapter.lines.push(newEntry);
  playTone(480 + targetChapter.lines.length * 14, 0.08);

  if (targetChapter.lines.length >= MAX_LINES) {
    targetChapter.status = 'generating';
    const nextId = chapters.length + 1;
    chapters.push({
      id: nextId,
      title: `第${numToChinese(nextId)}章`,
      status: 'open',
      lines: [],
      aiScenes: null,
      summary: ''
    });
    showToast(`🎉 ${targetChapter.title} 已集滿 20 句！AI 正在背景合成短片，並已開啟第${numToChinese(nextId)}章！`, 'success');
    scheduleAIGeneration(openIdx, 2800);
  }

  broadcastLocalState();
  renderAll();
}

function startCooldown() {
  cooldownActive = true;
  const label = document.getElementById('cooldownLabel');
  const btn = document.getElementById('submitBtn');
  label.textContent = '冷卻 1s';
  label.classList.replace('text-emerald-300', 'text-yellow-300');
  btn.disabled = true;
  btn.classList.add('opacity-60');
  setTimeout(() => {
    cooldownActive = false;
    label.textContent = '就緒';
    label.classList.replace('text-yellow-300', 'text-emerald-300');
    btn.disabled = false;
    btn.classList.remove('opacity-60');
  }, 1000);
}

function numToChinese(n) {
  const map = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  return map[n] || String(n);
}

// ==================== 模擬 AI 順稿與四幕生成 ====================
function buildAIScenes(lines) {
  const pick = (start, end, fallback) => lines.slice(start, end).join('，') || fallback;
  return [
    {
      act: '【起】控制狂與大餐危機',
      text: `八點檔風雲再起！${pick(0, 5, '健美達人玉米逼水蜜桃吃下十碗大餐，控制慾全面爆發！')}`,
      emoji: '🌽🍑🍽️',
      bg: 'from-yellow-900 via-amber-950 to-slate-950'
    },
    {
      act: '【承】健身房秘密特訓',
      text: `為了奪回自由，情節神展開：${pick(5, 10, '水蜜桃在青瓜教練的特訓下突破極限，誓言反擊！')}`,
      emoji: '🥒💪🏋️',
      bg: 'from-emerald-900 via-teal-950 to-slate-950'
    },
    {
      act: '【轉】小黑屋與陷阱反轉',
      text: `高潮迭起、誰也沒想到：${pick(10, 15, '草莓急忙求救，眾人與玉米展開驚心動魄的小黑屋對決！')}`,
      emoji: '🍓⚡🚪',
      bg: 'from-rose-900 via-red-950 to-slate-950'
    },
    {
      act: '【合】神秘微笑的懸念',
      text: `最終迎來荒誕結局：${pick(15, 20, '警方及時救援，然而玉米在監獄中露出了邪惡的微笑……全劇終？')}`,
      emoji: '🚔😈✨',
      bg: 'from-indigo-900 via-purple-950 to-slate-950'
    }
  ];
}

function scheduleAIGeneration(chIdx, delayMs = 2800) {
  const ch = chapters[chIdx];
  if (!ch || activeGenerationTimers.has(ch.id)) return;

  const timerId = setTimeout(() => {
    activeGenerationTimers.delete(ch.id);

    if (roomRef) {
      runTransaction(roomRef, (curr) => {
        const s = normalizeState(curr);
        const target = s.chapters[chIdx];
        if (!target || target.status === 'ready') return s;
        target.aiScenes = buildAIScenes(target.lines.map(l => l.text));
        target.status = 'ready';
        s.updatedAt = Date.now();
        return s;
      }).then(() => {
        playFanfare();
        showToast(`✨ ${ch.title} AI 故事短片已生成完畢！點擊發光分頁立即播放！`, 'success');
      });
      return;
    }

    const target = chapters[chIdx];
    if (!target || target.status === 'ready') return;
    target.aiScenes = buildAIScenes(target.lines.map(l => l.text));
    target.status = 'ready';
    playFanfare();
    showToast(`✨ ${target.title} AI 故事短片已生成完畢！點擊發光分頁立即播放！`, 'success');
    broadcastLocalState();
    renderAll();
  }, delayMs);

  activeGenerationTimers.set(ch.id, timerId);
}

// ==================== 模擬 80 位同學搶接 ====================
let rushRunning = false;
function simulateClassRush() {
  if (rushRunning) return;
  rushRunning = true;
  const btn = document.getElementById('rushBtn');
  btn.disabled = true;
  btn.classList.add('opacity-60');

  const openIdx = chapters.findIndex(c => c.status === 'open');
  const remaining = Math.max(0, MAX_LINES - chapters[openIdx].lines.length);
  let count = 0;

  const timer = setInterval(() => {
    if (count >= remaining) {
      clearInterval(timer);
      rushRunning = false;
      btn.disabled = false;
      btn.classList.remove('opacity-60');
      return;
    }
    const pair = RUSH_POOL[count % RUSH_POOL.length];
    submitLine(pair[0], pair[1]);
    count++;
  }, 190);
}

// ==================== 沉浸式劇場播放器 ====================
function openTheater(chIdx) {
  const ch = chapters[chIdx];
  if (!ch || ch.status !== 'ready') return;
  theaterSlides = ch.aiScenes;
  currentSlideIdx = 0;
  document.getElementById('theaterTitle').textContent = `《健美達人玉米：老婆逃亡計畫》— ${ch.title}`;
  document.getElementById('theaterModal').classList.remove('hidden');
  renderTheaterSlide();
}

function closeTheater() {
  document.getElementById('theaterModal').classList.add('hidden');
  clearInterval(typewriterTimer);
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

function renderTheaterSlide() {
  const slide = theaterSlides[currentSlideIdx];
  document.getElementById('theaterActLabel').textContent = slide.act;
  document.getElementById('theaterSlideCounter').textContent = `${currentSlideIdx + 1} / ${theaterSlides.length}`;

  document.getElementById('theaterSceneArt').innerHTML = `
    <div class="w-full h-full bg-gradient-to-br ${slide.bg} flex flex-col items-center justify-center ken-burns p-6 text-center">
      <div class="text-7xl sm:text-8xl mb-4 drop-shadow-2xl">${slide.emoji}</div>
      <div class="px-4 py-1.5 rounded-full bg-black/40 border border-yellow-400/30 text-yellow-300 text-xs font-black tracking-widest">
        AI 視覺插畫 · 運鏡轉場中
      </div>
    </div>
  `;

  document.getElementById('theaterDots').innerHTML = theaterSlides.map((_, i) => `
    <button type="button" onclick="window.__goSlide(${i})" class="w-2.5 h-2.5 rounded-full transition ${i === currentSlideIdx ? 'bg-yellow-400 w-6' : 'bg-white/30'}"></button>
  `).join('');

  const subEl = document.getElementById('theaterSubtitle');
  subEl.textContent = '';
  clearInterval(typewriterTimer);
  let i = 0;
  typewriterTimer = setInterval(() => {
    subEl.textContent += slide.text.charAt(i);
    i++;
    if (i >= slide.text.length) clearInterval(typewriterTimer);
  }, 45);

  if (ttsEnabled && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(slide.text);
    utter.lang = 'zh-TW';
    utter.rate = 1.08;
    window.speechSynthesis.speak(utter);
  }
}

function nextSlide() {
  currentSlideIdx = (currentSlideIdx + 1) % theaterSlides.length;
  renderTheaterSlide();
}

function prevSlide() {
  currentSlideIdx = (currentSlideIdx - 1 + theaterSlides.length) % theaterSlides.length;
  renderTheaterSlide();
}

function toggleTTS() {
  ttsEnabled = !ttsEnabled;
  document.getElementById('ttsBtn').textContent = ttsEnabled ? '🔊 旁白：開' : '🔇 旁白：關';
  if (!ttsEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

// ==================== Modal 與 QR Code 初始化 ====================
function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

function initQrCode() {
  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(ROOM_ID)}`;
  document.getElementById('shareUrlText').textContent = shareUrl;
  document.getElementById('qrCodeImage').src =
    `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(shareUrl)}`;
}

// 掛載全域函式供 HTML onclick 使用
Object.assign(window, {
  openModal,
  closeModal,
  simulateClassRush,
  selectChapter,
  fillSample,
  generateRandomLine,
  submitLine,
  openTheater,
  closeTheater,
  nextSlide,
  prevSlide,
  toggleTTS,
  __goSlide: (i) => { currentSlideIdx = i; renderTheaterSlide(); }
});

document.getElementById('officialScriptContent').innerHTML = OFFICIAL_SCRIPT.map(item => `
  <div class="rounded-2xl bg-white/5 border border-white/10 p-4">
    <div class="font-black text-yellow-300 mb-1">${item.ep}</div>
    <p class="text-slate-200 text-xs sm:text-sm">${item.text}</p>
  </div>
`).join('');

initQrCode();
initSync();
renderAll();