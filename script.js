import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getDatabase,
  ref,
  onValue,
  set,
  runTransaction
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

const MAX_LINES = 20;
const COOLDOWN_MS = 1000;
const ROOM_PATH = "rooms/live-story-chain-80/state";

const firebaseConfig = {
  apiKey: "AIzaSyAtCQLbk2f14U3KwUaiWRryGTBoQ8DKJi4",
  authDomain: "fruit-8e925.firebaseapp.com",
  databaseURL: "https://fruit-8e925-default-rtdb.firebaseio.com",
  projectId: "fruit-8e925",
  storageBucket: "fruit-8e925.firebasestorage.app",
  messagingSenderId: "530490375770",
  appId: "1:530490375770:web:da0805db6b08b7b14c2263",
  measurementId: "G-TNMET0NN23"
};

const SEED_TEXT =
  "玉米坐在沙發上，桌上擺滿大餐，微笑看著水蜜桃：「老婆！今天我特別幫妳準備了大餐，妳哪裡都不准去！」";

const FALLBACK_EASTER_EGG_SCENES = [
  { act: "保底彩蛋・起", color: "#ffd43b", accent: "#ff7597", label: "🌽 健身房突襲", text: "全班都在亂打？保底彩蛋啟動！玉米舉著 200 公斤啞鈴衝進客廳，卻發現水蜜桃早已把餐桌換成蛋白粉。" },
  { act: "保底彩蛋・承", color: "#40c057", accent: "#ffd43b", label: "🥒 青瓜神救援", text: "青瓜教練吹響哨子大喊：「深蹲救婚姻！」一把扛起水蜜桃翻出窗外。" },
  { act: "保底彩蛋・轉", color: "#fa5252", accent: "#ff7597", label: "🍓 草莓反轉陷阱", text: "草莓拿著放大鏡卻踩進玉米的滷肉飯陷阱，全場瞬間笑翻。" },
  { act: "保底彩蛋・合", color: "#b197fc", accent: "#ffd43b", label: "😈 監獄伏筆", text: "警笛聲響起後，玉米在監獄裡默默做伏地挺身，低語：「下次我會準備宵夜。」" }
];

const RANDOM_LINE_POOL = [
  "水蜜桃把啞鈴藏進滷肉飯",
  "玉米逼吃十碗水煮蛋！",
  "青瓜教練破窗救妻",
  "草莓拿湯匙衝進陷阱",
  "超市主管說只缺水蜜桃",
  "玉米被關小黑屋狂吃",
  "兒子秒撥 110 報警",
  "監獄裡玉米偷練二頭肌",
  "大餐突然變成蛋白粉",
  "青瓜吹哨喊深蹲反擊",
  "門鎖喀擦一聲關上了",
  "黑屏前玉米眨了眨眼",
  "玉米大喊：不吃就罰深蹲！",
  "青瓜教練從天花板垂降",
  "水蜜桃帥氣關上小黑屋門",
  "兩年後健身房改名青瓜館",
  "玉米開門笑：歡迎光臨陷阱",
  "警車包圍玉米家客廳！",
  "玉米戴手銬還在練二頭肌",
  "導演喊卡：加拍番外篇"
];

const CAST_DATA = [
  { name: "🌽 健美達人玉米", role: "控制狂丈夫", desc: "水蜜桃的丈夫，外表健壯、熱愛健身，實際上是控制狂。為了把老婆留在身邊，不斷逼水蜜桃吃東西。" },
  { name: "🍑 水蜜桃", role: "覺醒逃亡者", desc: "玉米的老婆，長期受到控制，暗中計畫逃離玉米，重新找回自由。" },
  { name: "🥒 青瓜教練", role: "健身房教練／現任丈夫", desc: "協助水蜜桃訓練，後來成為水蜜桃的丈夫。" },
  { name: "🍓 草莓", role: "求助者／意外捲入者", desc: "後來遇到水蜜桃的求助者，意外捲入玉米的陷阱。" }
];

const OFFICIAL_SCRIPT = [
  { title: "第一集：控制狂丈夫（場景一：玉米家中／客廳）", body: "玉米：「老婆！來！今天我特別幫妳準備了大餐！」\n水蜜桃：「老公，我真的吃不下了……」\n玉米：「吃不下？不行！妳是我老婆，我當然要把妳照顧得好好的！」\n水蜜桃：「可是我想出去工作……」\n玉米：「工作？妳出去工作幹嘛？待在家裡陪我就好了！」\n水蜜桃內心：「我一定要想辦法離開這個地方！」" },
  { title: "第二集：超市求職失敗（場景二：超市）", body: "水蜜桃：「你好，請問你們還有在徵店員嗎？」\n超市店員：「不好意思，我們目前沒有適合妳的職缺。」\n水蜜桃：「連工作都找不到，我到底該怎麼辦……」" },
  { title: "第三集：神祕的青瓜教練（場景三：健身房）", body: "水蜜桃：「教練！我一定要在一個月內變得足夠強壯，賺夠錢，把玉米關進小黑屋！」\n青瓜：「什麼？！妳老公是玉米？！放心！我會幫助妳！」" },
  { title: "第四集：玉米發現秘密（場景四：玉米家中）", body: "玉米：「原來妳一直在騙我！從今天開始，妳哪裡都不准去！」" },
  { title: "第五集：青瓜的營救計畫（場景五～六：健身房／玉米家中）", body: "青瓜潛入制服玉米，水蜜桃與青瓜將玉米關進小黑屋，被迫接受大量食物。" },
  { title: "第六集：一個月後的復仇（場景七：小黑屋）", body: "玉米臃腫求饒：「我真的知道錯了！」\n水蜜桃：「從今天之後，我們再無瓜葛。」頭也不回離開。" },
  { title: "第七集：兩年後的幸福生活（場景八：健身房）", body: "兩年後，水蜜桃與青瓜結婚並育有一子，在健身房幸福生活。" },
  { title: "第八集：草莓的求救（場景九：健身房）", body: "草莓求助想三個月後把玉米關進小黑屋，眾人決定再出手。" },
  { title: "第九集：玉米的陷阱（場景十：玉米家中）", body: "玉米設局關門，成功囚禁水蜜桃、青瓜與草莓。" },
  { title: "第十集：最後的救援（場景十一～十二：家中／玉米家中）", body: "兒子報警，警方衝入救出三人並逮捕玉米。" },
  { title: "最終幕：邪惡的微笑（場景十三：監獄）", body: "玉米在監獄默默鍛鍊，抬頭露出邪惡笑容：「等著吧……我一定會回來的。」（畫面黑屏）" }
];

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const stateRef = ref(db, ROOM_PATH);
const localChannel = "BroadcastChannel" in window ? new BroadcastChannel("live-story-chain-sync") : null;

function createInitialState() {
  return {
    chapters: [{ id: 1, lines: [], status: "open", summary: "", scenes: null, isFallback: false }],
    activeChapterIdx: 0,
    readyChapterId: null,
    updatedAt: Date.now(),
    lastEvent: "已連線至同步接力板"
  };
}

let state = createInitialState();
let lastSubmitTime = 0;
let soundEnabled = true;
let ttsEnabled = true;
let theaterScenes = [];
let currentScene = 0;
let autoPlayTimer = null;
let isPlaying = true;
let simTimer = null;

function playTone(type = "pop") {
  if (!soundEnabled) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const ctx = new AudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  if (type === "pop") { osc.frequency.value = 520; gain.gain.value = 0.05; osc.start(); osc.stop(ctx.currentTime + 0.08); }
  else if (type === "error") { osc.type = "sawtooth"; osc.frequency.value = 190; gain.gain.value = 0.06; osc.start(); osc.stop(ctx.currentTime + 0.16); }
  else if (type === "ready") { osc.type = "triangle"; osc.frequency.setValueAtTime(587, ctx.currentTime); osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12); gain.gain.value = 0.08; osc.start(); osc.stop(ctx.currentTime + 0.28); }
}

function validateLine(raw) {
  const text = raw.trim();
  if (!text) return { ok: false, msg: "不能送出空白句子！" };
  if (text.length > 20) return { ok: false, msg: "超過 20 字上限！" };
  if (/^[\s\p{P}\p{S}]+$/u.test(text)) return { ok: false, msg: "純標點符號已攔截，不計入 20 句額度！" };
  if (/^\d+$/.test(text)) return { ok: false, msg: "純數字刷屏已攔截，不計入 20 句額度！" };
  if (/(.)\1{3,}/.test(text)) return { ok: false, msg: "偵測到重複字元刷屏，已退回！" };
  return { ok: true, value: text };
}

function isLowPlotQuality(lines) {
  const joined = lines.join("");
  return joined.length < 25 || /^[\w\s]+$/.test(joined);
}

function buildAIScenes(ch) {
  if (ch.isFallback || isLowPlotQuality(ch.lines)) return FALLBACK_EASTER_EGG_SCENES;
  const l = ch.lines;
  const pick = (i, fallback) => l[i] || fallback;
  return [
    { act: "起・控制狂風暴", color: "#ffd43b", accent: "#ff7597", label: "🌽 玉米大餐突襲", text: `玉米端出滿桌大餐，全班接力「${pick(0, "吃飯")}」與「${pick(3, "反抗")}」，客廳瞬間炸鍋！` },
    { act: "承・健身房覺醒", color: "#40c057", accent: "#ffd43b", label: "🥒 青瓜特訓登場", text: `水蜜桃衝進健身房，「${pick(7, "練深蹲")}」後竟演變成「${pick(10, "神逆轉")}」。` },
    { act: "轉・草莓陷阱混戰", color: "#fa5252", accent: "#ff7597", label: "🍓 警報大響", text: `草莓求助卻捲入風暴，「${pick(14, "設陷阱")}」搭配「${pick(16, "報警")}」讓全場笑翻。` },
    { act: "合・監獄伏筆", color: "#b197fc", accent: "#ffd43b", label: "😈 黑屏前最後一眼", text: `最終收尾「${pick(l.length - 1, "未完待續")}」——玉米在監獄裡露出邪惡微笑。` }
  ];
}

function renderSVG(scene) {
  return `
    <svg viewBox="0 0 800 330" xmlns="http://www.w3.org/2000/svg">
      <defs><radialGradient id="glow" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="${scene.color}" stop-opacity="0.35"/><stop offset="100%" stop-color="#0a0610" stop-opacity="0.95"/></radialGradient></defs>
      <rect width="800" height="330" fill="url(#glow)"/>
      <circle cx="170" cy="165" r="78" fill="${scene.color}" opacity="0.22"/>
      <circle cx="630" cy="165" r="78" fill="${scene.accent}" opacity="0.22"/>
      <text x="400" y="155" text-anchor="middle" fill="#ffffff" font-size="44" font-weight="800">${scene.label}</text>
      <text x="400" y="205" text-anchor="middle" fill="${scene.color}" font-size="22">${scene.act}</text>
    </svg>
  `;
}

const chapterTitle = document.getElementById("chapterTitle");
const progressText = document.getElementById("progressText");
const progressFill = document.getElementById("progressFill");
const aiStatusText = document.getElementById("aiStatusText");
const cooldownStatus = document.getElementById("cooldownStatus");
const chapterTabs = document.getElementById("chapterTabs");
const storyFeed = document.getElementById("storyFeed");
const lineInput = document.getElementById("lineInput");
const charCount = document.getElementById("charCount");
const toast = document.getElementById("toast");
const chapterBannerEl = document.getElementById("chapterBanner");

function showToast(msg, type = "info") {
  if (toast) toast.textContent = msg;
  if (aiStatusText) aiStatusText.textContent = `狀態：${msg}`;
  if (type === "error") playTone("error");
  else if (type === "ready") playTone("ready");
}

function renderChapterBanner() {
  if (!chapterBannerEl) return;
  const readyCh = state.chapters.find((c) => c.id === state.readyChapterId && c.status === "ready");
  if (!readyCh) {
    chapterBannerEl.classList.add("hidden");
    chapterBannerEl.innerHTML = "";
    return;
  }
  chapterBannerEl.classList.remove("hidden");
  chapterBannerEl.innerHTML = `
    <span>🎬 提示：第 ${readyCh.id} 章已滿 20 句並完成 AI 順稿，現場可直接播放！</span>
    <button type="button" id="bannerPlayBtn" class="btn btn-accent btn-sm">▶ 立即播放第 ${readyCh.id} 章</button>
  `;
  const playBtn = document.getElementById("bannerPlayBtn");
  if (playBtn) playBtn.onclick = () => openTheater(readyCh);
}

function render() {
  const ch = state.chapters[state.activeChapterIdx] || state.chapters[0];
  const statusLabel = ch.status === "open" ? "接力中" : ch.status === "generating" ? "AI 順稿生成中" : "已完成可播放";
  if (chapterTitle) chapterTitle.textContent = `第 ${ch.id} 章：${statusLabel}`;
  if (progressText) progressText.textContent = `${ch.lines.length} / ${MAX_LINES} 句`;
  if (progressFill) progressFill.style.width = `${(ch.lines.length / MAX_LINES) * 100}%`;

  if (chapterTabs) {
    chapterTabs.innerHTML = "";
    state.chapters.forEach((c, idx) => {
      const btn = document.createElement("button");
      btn.className = `tab ${idx === state.activeChapterIdx ? "active" : ""} ${c.status}`;
      if (c.status === "ready") btn.textContent = `▶ 第 ${c.id} 章（播放劇場）`;
      else if (c.status === "generating") btn.textContent = `⚙️ 第 ${c.id} 章（AI 生成中）`;
      else btn.textContent = `第 ${c.id} 章 (${c.lines.length}/20)`;
      btn.onclick = () => {
        state.activeChapterIdx = idx;
        if (c.status === "ready") openTheater(c);
        render();
      };
      chapterTabs.appendChild(btn);
    });
  }

  const prevSummary = state.activeChapterIdx > 0 ? state.chapters[state.activeChapterIdx - 1].summary : "";
  const seedHtml = `
    <div class="seed"><strong>【故事開頭】</strong>${SEED_TEXT}</div>
    ${prevSummary ? `<div class="summary-box"><strong>【前情提要】</strong>${prevSummary}</div>` : ""}
  `;
  const linesHtml = (ch.lines || [])
    .map((line, i) => `<div class="msg"><div><span class="idx">#${i + 1}</span>${line}</div><span class="author">同學 #${((i * 7 + 13) % 80) + 1}</span></div>`)
    .join("");
  if (storyFeed) {
    storyFeed.innerHTML = seedHtml + linesHtml;
    storyFeed.scrollTop = storyFeed.scrollHeight;
  }
  renderChapterBanner();
}

function applyRemoteState(remote) {
  if (!remote || !Array.isArray(remote.chapters) || remote.chapters.length === 0) return;
  const prevReady = state.readyChapterId;
  state = {
    chapters: remote.chapters.map((c) => ({ ...c, lines: Array.isArray(c.lines) ? c.lines : [] })),
    activeChapterIdx: Math.min(remote.activeChapterIdx ?? remote.chapters.length - 1, remote.chapters.length - 1),
    readyChapterId: remote.readyChapterId ?? null,
    updatedAt: remote.updatedAt || Date.now(),
    lastEvent: remote.lastEvent || ""
  };
  if (state.readyChapterId && state.readyChapterId !== prevReady) {
    showToast(`🎬 第 ${state.readyChapterId} 章劇場生成完畢！點擊上方提示橫幅或發光標籤即可播放。`, "ready");
  } else if (state.lastEvent && aiStatusText) {
    aiStatusText.textContent = `狀態：${state.lastEvent}`;
  }
  render();
}

async function mutateState(mutator) {
  await runTransaction(stateRef, (current) => {
    const base = current && Array.isArray(current.chapters) ? current : createInitialState();
    const copy = JSON.parse(JSON.stringify(base));
    copy.chapters = copy.chapters.map((c) => ({ ...c, lines: Array.isArray(c.lines) ? c.lines : [] }));
    const result = mutator(copy);
    if (result === false) return;
    copy.updatedAt = Date.now();
    return copy;
  });
}

function scheduleChapterFinalize(chapterId) {
  setTimeout(async () => {
    await mutateState((draft) => {
      const target = draft.chapters.find((c) => c.id === chapterId);
      if (!target || target.status !== "generating") return false;
      target.status = "ready";
      target.scenes = buildAIScenes(target);
      target.summary = target.isFallback
        ? "上一章觸發保底彩蛋劇本，玉米在監獄中默默練起肌肉。"
        : `共 20 句接力完成，以「${target.lines[target.lines.length - 1]}」留下懸念。`;
      draft.readyChapterId = chapterId;
      draft.lastEvent = `第 ${chapterId} 章 AI 劇場已就緒！`;
    });
  }, 1400);
}

async function submitLine(raw, { bypassCooldown = false, forceFallback = false } = {}) {
  const now = Date.now();
  if (!bypassCooldown && now - lastSubmitTime < COOLDOWN_MS) {
    showToast("⏳ 1 秒防連點生效中，請稍候再搶接！", "error");
    return;
  }
  const check = validateLine(raw);
  if (!check.ok) {
    showToast(`🚫 ${check.msg}`, "error");
    return;
  }
  lastSubmitTime = now;
  if (cooldownStatus) cooldownStatus.textContent = "冷卻：1 秒保護中";
  setTimeout(() => { if (cooldownStatus) cooldownStatus.textContent = "冷卻：就緒"; }, COOLDOWN_MS);

  let triggeredChapterId = null;

  await mutateState((draft) => {
    const openCh = draft.chapters[draft.chapters.length - 1];
    if (openCh.lines.length >= MAX_LINES) return false;
    openCh.lines.push(check.value);
    if (forceFallback) openCh.isFallback = true;
    draft.lastEvent = `最新接力：「${check.value}」`;

    if (openCh.lines.length >= MAX_LINES) {
      openCh.status = "generating";
      triggeredChapterId = openCh.id;
      const nextId = openCh.id + 1;
      draft.chapters.push({ id: nextId, lines: [], status: "open", summary: "", scenes: null, isFallback: false });
      draft.activeChapterIdx = draft.chapters.length - 1;
      draft.lastEvent = `第 ${openCh.id} 章已滿 20 句，背景 AI 順稿中，已開啟第 ${nextId} 章！`;
    }
  });

  localChannel?.postMessage(state);
  playTone("pop");
  if (triggeredChapterId !== null) {
    showToast(`✨ 第 ${triggeredChapterId} 章已滿 20 句，鎖定並觸發 AI 腦補，開啟第 ${triggeredChapterId + 1} 章！`);
    scheduleChapterFinalize(triggeredChapterId);
  }
}

function startSync() {
  const onlineBadge = document.getElementById("onlineBadge");
  if (onlineBadge) onlineBadge.textContent = "🌐 雲端即時同步中";
  onValue(
    stateRef,
    (snap) => {
      const val = snap.val();
      if (val) {
        applyRemoteState(val);
      } else {
        const init = createInitialState();
        set(stateRef, init);
        applyRemoteState(init);
      }
    },
    (err) => {
      showToast(`⚠️ Firebase 同步失敗：${err.message}`, "error");
      render();
    }
  );
  localChannel?.addEventListener("message", (ev) => applyRemoteState(ev.data));
}

lineInput?.addEventListener("input", () => {
  if (charCount) charCount.textContent = `${lineInput.value.length}/20`;
});

document.getElementById("storyForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  submitLine(lineInput.value);
  lineInput.value = "";
  if (charCount) charCount.textContent = "0/20";
});

document.getElementById("btnRandomLine")?.addEventListener("click", () => {
  if (!lineInput) return;
  const current = lineInput.value.trim();
  const candidates = RANDOM_LINE_POOL.filter((item) => item !== current);
  const picked = candidates[Math.floor(Math.random() * candidates.length)] || RANDOM_LINE_POOL[0];
  lineInput.value = picked.slice(0, 20);
  if (charCount) charCount.textContent = `${lineInput.value.length}/20`;
  lineInput.focus();
  showToast(`🎲 已隨機出一句：「${lineInput.value}」，按「送出接力」即可搶接！`);
});

document.getElementById("btnSim")?.addEventListener("click", () => {
  if (simTimer) clearInterval(simTimer);
  let sent = 0;
  simTimer = setInterval(() => {
    const line = RANDOM_LINE_POOL[Math.floor(Math.random() * RANDOM_LINE_POOL.length)];
    submitLine(line, { bypassCooldown: true });
    sent++;
    if (sent >= 20) { clearInterval(simTimer); simTimer = null; }
  }, 140);
});

document.getElementById("btnFallbackDemo")?.addEventListener("click", async () => {
  for (let i = 0; i < MAX_LINES; i++) {
    await submitLine("aa", { bypassCooldown: true, forceFallback: true });
  }
});

document.getElementById("btnReset")?.addEventListener("click", async () => {
  if (simTimer) clearInterval(simTimer);
  const fresh = createInitialState();
  fresh.lastEvent = "已重置所有章節與接力紀錄。";
  await set(stateRef, fresh);
  localChannel?.postMessage(fresh);
  applyRemoteState(fresh);
  showToast("已重置所有章節與接力紀錄。");
});

const theaterModal = document.getElementById("theaterModal");
const theaterVisual = document.getElementById("theaterVisual");
const theaterActTitle = document.getElementById("theaterActTitle");
const theaterSubtitle = document.getElementById("theaterSubtitle");
const sceneIndicator = document.getElementById("sceneIndicator");
const playPauseBtn = document.getElementById("playPauseTheater");

function openTheater(ch) {
  theaterScenes = ch.scenes || buildAIScenes(ch);
  currentScene = 0;
  isPlaying = true;
  if (playPauseBtn) playPauseBtn.textContent = "⏸ 暫停";
  const labelEl = document.getElementById("theaterChapterLabel");
  if (labelEl) labelEl.textContent = `第 ${ch.id} 章 AI 故事劇場`;
  theaterModal?.classList.remove("hidden");
  showScene(true);
  startAutoPlay();
}

function showScene(speak = false) {
  const sc = theaterScenes[currentScene];
  if (theaterVisual) theaterVisual.innerHTML = renderSVG(sc);
  if (theaterActTitle) theaterActTitle.textContent = sc.act;
  if (theaterSubtitle) theaterSubtitle.textContent = sc.text;
  if (sceneIndicator) sceneIndicator.textContent = `${currentScene + 1} / ${theaterScenes.length}`;
  if (speak && ttsEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(sc.text);
    u.lang = "zh-TW";
    window.speechSynthesis.speak(u);
  }
}

function startAutoPlay() {
  clearInterval(autoPlayTimer);
  autoPlayTimer = setInterval(() => {
    if (!isPlaying) return;
    if (currentScene < theaterScenes.length - 1) { currentScene++; showScene(true); }
    else { isPlaying = false; if (playPauseBtn) playPauseBtn.textContent = "▶ 重播"; }
  }, 4500);
}

if (playPauseBtn) {
  playPauseBtn.onclick = () => {
    if (currentScene >= theaterScenes.length - 1 && !isPlaying) { currentScene = 0; showScene(true); }
    isPlaying = !isPlaying;
    playPauseBtn.textContent = isPlaying ? "⏸ 暫停" : "▶ 播放";
  };
}
document.getElementById("prevScene")?.addEventListener("click", () => { if (currentScene > 0) { currentScene--; showScene(true); } });
document.getElementById("nextScene")?.addEventListener("click", () => { if (currentScene < theaterScenes.length - 1) { currentScene++; showScene(true); } });
document.getElementById("toggleTTS")?.addEventListener("click", (e) => {
  ttsEnabled = !ttsEnabled;
  e.target.textContent = ttsEnabled ? "🔊 旁白：開" : "🔇 旁白：關";
  if (!ttsEnabled && "speechSynthesis" in window) window.speechSynthesis.cancel();
});
document.getElementById("closeTheater")?.addEventListener("click", () => {
  clearInterval(autoPlayTimer);
  theaterModal?.classList.add("hidden");
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
});
document.getElementById("soundBadge")?.addEventListener("click", (e) => {
  soundEnabled = !soundEnabled;
  e.target.textContent = soundEnabled ? "🎵 音效：開" : "🔇 音效：關";
});

const infoModal = document.getElementById("infoModal");
const infoTitle = document.getElementById("infoTitle");
const infoBody = document.getElementById("infoBody");
function openInfo(title, html) { if (infoTitle) infoTitle.textContent = title; if (infoBody) infoBody.innerHTML = html; infoModal?.classList.remove("hidden"); }
document.getElementById("closeInfo")?.addEventListener("click", () => infoModal?.classList.add("hidden"));
document.getElementById("btnCast")?.addEventListener("click", () => {
  openInfo("角色設定集", `<div class="cast-grid">${CAST_DATA.map((c) => `<div class="cast-card"><h3>${c.name}</h3><div><strong>${c.role}</strong></div><p>${c.desc}</p></div>`).join("")}</div>`);
});
document.getElementById("btnScript")?.addEventListener("click", () => {
  openInfo("完整官方劇本（第一集 ～ 最終幕）", OFFICIAL_SCRIPT.map((ep) => `<div class="ep-item"><h3>${ep.title}</h3><pre>${ep.body}</pre></div>`).join(""));
});
document.getElementById("btnQR")?.addEventListener("click", () => {
  const url = encodeURIComponent(window.location.href);
  openInfo("手機掃描 QR Code 連線", `<div style="text-align:center"><img src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${url}" alt="QR Code" style="border-radius:14px;background:#fff;padding:10px"/><p style="color:#b9a8d6;margin-top:12px">部署至 GitHub Pages 後，全班手機掃碼即可加入接力。</p></div>`);
});

startSync();