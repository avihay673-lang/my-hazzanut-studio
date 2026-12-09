// אולפן החזנות שלי — הקוד הראשי.
// מבנה: 1) שמירת נתונים  2) ניווט  3) קונסולה ושיעורים  4) בודק רמות  5) מעבדת אפקטים  6) מקאמים  7) מחברת
(() => {
const S = window.STUDIO;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toLocaleDateString("he-IL");

/* ===== 1) שמירת נתונים: בענן של claude.ai (אם זמין) + עותק בדפדפן ===== */
const LS = "mhs.v1";
let state = { progress: {}, specs: {}, songs: {} };
try { const raw = localStorage.getItem(LS); if (raw) state = Object.assign(state, JSON.parse(raw)); } catch (e) {}
let col = null;
const queue = {};
function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {} }
function setSync(txt, live) { const el = $("#sync"); el.textContent = txt; el.classList.toggle("live", !!live); }
function writeDoc(key, data) {
  saveLocal();
  if (!col) return;
  queue[key] = (queue[key] || Promise.resolve()).then(() => data === null ? col.doc(key).delete() : col.doc(key).set(data))
    .catch(() => setSync("שגיאת שמירה בענן — נשמר מקומית"));
}
function docsToState(docs) {
  const s = { progress: {}, specs: {}, songs: {} };
  for (const d of docs) {
    const v = d.data ? d.data() : {};
    if (d.id === "progress") s.progress = { ...v };
    else if (d.id === "specs") s.specs = { ...v };
    else if (d.id.startsWith("song_") && v.id) s.songs[v.id] = { ...v };
  }
  return s;
}
async function initDb() {
  if (!window.claude || !window.claude.use) return;
  try {
    const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
    if (!db || !user) return;
    const uid = await user.id();
    if (!uid) return;
    const c = db.collection("data/users/" + uid);
    const timer = setTimeout(() => setSync("שמירה מקומית בלבד"), 10000);
    let first = true;
    c.onSnapshot(snap => {
      clearTimeout(timer);
      const fromCache = snap.metadata && snap.metadata.fromCache;
      if (!snap.docs.length && fromCache) return;
      col = c;
      if (first && !snap.docs.length) {
        // הענן ריק: מעלים את מה שכבר נשמר בדפדפן הזה (הנתונים שלך, לא דוגמאות)
        first = false;
        writeDoc("progress", state.progress); writeDoc("specs", state.specs);
        Object.values(state.songs).forEach(s => writeDoc("song_" + s.id, s));
      } else {
        first = false;
        state = docsToState(snap.docs); saveLocal(); renderAll();
      }
      setSync("נשמר בענן", true);
    }, () => setSync("שמירה מקומית בלבד"));
  } catch (e) { setSync("שמירה מקומית בלבד"); }
}

/* ===== 2) ניווט בין המסכים ===== */
const VIEWS = ["home", "record", "mixer", "fx", "maqam", "notebook"];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";
  VIEWS.forEach(n => $("#v-" + n).classList.toggle("on", n === v));
  $$("#nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + v));
  if (v === "home") renderHome();
  if (v === "maqam") drawLadder();
  window.scrollTo(0, 0);
}
addEventListener("hashchange", route);

/* ===== 3) קונסולה ושיעורים ===== */
function secPct(id) {
  if (id === "notebook") return Math.min(Object.keys(state.songs).length / 10, 1);
  const ls = S.lessons[id] || [];
  return ls.length ? ls.filter(l => state.progress[l.id]).length / ls.length : 0;
}
function renderHome() {
  $("#console").innerHTML = S.sections.map(sec => {
    const p = secPct(sec.id), lit = Math.round(p * 12);
    const led = Array.from({ length: 12 }, (_, i) => `<i class="${i < lit ? "lit" : ""} ${i >= 10 ? "y" : ""}"></i>`).join("");
    const sub = sec.id === "notebook" ? `${Object.keys(state.songs).length} שירים` : `${Math.round(p * 100)}%`;
    return `<a class="strip" href="#${sec.id}"><span class="knob"></span><div class="track"><div class="led">${led}</div>
      <div class="rail"><span class="cap" style="bottom:${8 + p * 84}%"></span></div><div class="led">${led}</div></div>
      <b>${sec.short}</b><small>${sub}</small></a>`;
  }).join("");
  const cards = S.sections.filter(s => s.id !== "notebook").map(sec => {
    const next = S.lessons[sec.id].find(l => !state.progress[l.id]);
    return next ? `<div class="card"><div class="small">${sec.title}</div><a href="#${sec.id}" data-open="${next.id}">${esc(next.title)}</a></div>`
      : `<div class="card"><div class="small">${sec.title}</div>כל השיעורים הושלמו ✓</div>`;
  });
  const n = Object.keys(state.songs).length;
  cards.push(`<div class="card"><div class="small">מחברת</div><a href="#notebook">${n ? `${n} שירים במחברת — המשך לעבוד` : "הוסף את השיר הראשון שלך"}</a></div>`);
  $("#nextSteps").innerHTML = cards.join("");
}
document.addEventListener("click", e => {
  const a = e.target.closest("[data-open]");
  if (a) setTimeout(() => { const d = $(`details[data-id="${a.dataset.open}"]`); if (d) { d.open = true; d.scrollIntoView({ block: "start" }); } }, 30);
});
function renderLessons() {
  $$(".lessons").forEach(box => {
    const openIds = $$("details[open]", box).map(d => d.dataset.id);
    box.innerHTML = S.lessons[box.dataset.sec].map(l => `
      <details class="ls ${state.progress[l.id] ? "done" : ""}" data-id="${l.id}" ${openIds.includes(l.id) ? "open" : ""}>
        <summary><span class="dot"></span>${esc(l.title)}</summary>
        <div class="lsb">${l.body}<button class="btn ${state.progress[l.id] ? "" : "pri"}" data-done="${l.id}">${state.progress[l.id] ? "סומן כהושלם ✓ (לחץ לביטול)" : "סיימתי את השיעור"}</button></div>
      </details>`).join("");
  });
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-done]");
  if (!b) return;
  const id = b.dataset.done;
  if (state.progress[id]) delete state.progress[id]; else state.progress[id] = today();
  writeDoc("progress", state.progress);
  renderLessons();
});
$("#facts").innerHTML = S.facts.map(([k, v, pg]) => `<tr><td data-l="נושא">${k}</td><td data-l="מה יש">${v}</td><td data-l="עמוד">${pg}</td></tr>`).join("");
$("#gear").innerHTML = S.gear.map(([role, model, txt]) => `<div class="card"><div class="small">${role}</div><div class="gm">${S.EN(model)}</div><p>${txt}</p></div>`).join("");
$("#wiring").innerHTML = S.wiring.map(r => `<tr>${r.map((c, i) => `<td data-l="${["מה", "מאיפה", "לאן", "כבל", "הגדרה"][i]}">${c}</td>`).join("")}</tr>`).join("");
function renderSpecs() {
  const f = $("#specForm");
  if (f.contains(document.activeElement)) return;
  f.innerHTML = S.specFields.map(([k, label]) => `<label>${label}<input name="${k}" value="${esc(state.specs[k])}"></label>`).join("");
}
let specTimer;
$("#specForm").addEventListener("input", e => {
  state.specs[e.target.name] = e.target.value;
  clearTimeout(specTimer); specTimer = setTimeout(() => writeDoc("specs", state.specs), 700);
});
$("#specForm").addEventListener("submit", e => e.preventDefault());

/* ===== אודיו: מנוע שמע משותף ===== */
let ctx = null;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
async function readAudioFile(file) {
  const buf = await file.arrayBuffer();
  return await new Promise((ok, bad) => ac().decodeAudioData(buf, ok, bad));
}

/* ===== 4) בודק רמות ===== */
const db = x => 20 * Math.log10(Math.max(x, 1e-9));
function drawWave(canvas, ab) {
  const W = canvas.clientWidth, H = canvas.clientHeight, r = devicePixelRatio || 1;
  canvas.width = W * r; canvas.height = H * r;
  const g = canvas.getContext("2d"); g.scale(r, r);
  const d = ab.getChannelData(0), step = Math.max(1, Math.floor(d.length / W));
  const acc = getComputedStyle(document.body).getPropertyValue("color");
  const y6 = H / 2 * (1 - Math.pow(10, -6 / 20));
  g.strokeStyle = "rgba(194,65,12,.6)"; g.setLineDash([4, 4]);
  [y6, H - y6].forEach(y => { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); });
  g.setLineDash([]); g.strokeStyle = "#0a8f8f"; g.beginPath();
  for (let x = 0; x < W; x++) {
    let mn = 1, mx = -1;
    for (let i = x * step, e = Math.min(d.length, i + step); i < e; i++) { const v = d[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    g.moveTo(x + .5, H / 2 * (1 - mx)); g.lineTo(x + .5, H / 2 * (1 - mn));
  }
  g.stroke();
  g.fillStyle = acc; g.font = "13px Heebo,sans-serif"; g.fillText("קו אזהרה", 6, y6 - 4);
}
let lvBuf = null;
$("#lvFile").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  const rep = $("#lvReport"); rep.textContent = "מנתח את הקובץ…";
  try { lvBuf = await readAudioFile(f); } catch (err) { rep.textContent = "לא הצלחתי לקרוא את הקובץ. נסה קובץ אחר."; return; }
  let peak = 0, sum = 0, n = 0, clips = 0;
  for (let c = 0; c < lvBuf.numberOfChannels; c++) {
    const d = lvBuf.getChannelData(c);
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a >= 0.999) clips++; sum += d[i] * d[i]; n++; }
  }
  const pk = db(peak), rms = db(Math.sqrt(sum / n));
  let verdict, cls;
  if (clips > 0 || pk > -0.1) { verdict = "יש קליפינג (חיתוך) — הקול נחתך בשיאים. הורד את עוצמת הכניסה והקלט שוב."; cls = "bad"; }
  else if (pk > -3) { verdict = "גבוה מאוד, כמעט נחתך. בפעם הבאה הורד מעט את עוצמת הכניסה."; cls = "bad"; }
  else if (pk >= -24) { verdict = "רמות תקינות. אפשר להמשיך לעיבוד."; cls = "ok"; }
  else if (pk >= -36) { verdict = "קצת שקט, אבל בהקלטה של 24 ביט זה עדיין בסדר. בפעם הבאה אפשר להגביר מעט."; cls = "ok"; }
  else { verdict = "חלש מדי. בהקלטה הבאה הגבר את עוצמת הכניסה."; cls = "bad"; }
  rep.innerHTML = `
    <div class="row"><span>שם הקובץ</span><b>${esc(f.name)}</b></div>
    <div class="row"><span>אורך</span><b>${lvBuf.duration.toFixed(1)} שניות</b></div>
    <div class="row"><span>ערוצים</span><b>${lvBuf.numberOfChannels}</b></div>
    <div class="row"><span>השיא החזק ביותר (0 = הקצה, אסור להגיע אליו)</span><b>${pk.toFixed(1)} דציבל</b></div>
    <div class="row"><span>עוצמה ממוצעת</span><b>${rms.toFixed(1)} דציבל</b></div>
    <div class="row"><span>מקומות שבהם הקול נחתך</span><b>${clips}</b></div>
    <p class="chip ${cls}">${verdict}</p>`;
  drawWave($("#lvWave"), lvBuf);
});
const roWave = new ResizeObserver(() => { if (lvBuf) drawWave($("#lvWave"), lvBuf); });
roWave.observe($("#lvWave"));

/* ===== 5) מעבדת אפקטים ===== */
const UNITS = [
  { id: "eq", name: "אקולייזר", p: [
    ["hpf", "חיתוך נמוכים", 20, 300, 5, 90, "הרץ"], ["mud", "בוציות", -12, 6, .5, -2, "דציבל"],
    ["pres", "נוכחות", -6, 9, .5, 2, "דציבל"], ["air", "אוויר", -6, 9, .5, 1.5, "דציבל"]] },
  { id: "comp", name: "קומפרסור", p: [
    ["thr", "סף", -50, 0, 1, -20, "דציבל"], ["ratio", "יחס", 1, 12, .5, 3, ""],
    ["att", "זמן תגובה", 1, 100, 1, 15, "אלפיות"], ["rel", "זמן שחרור", 20, 600, 10, 120, "אלפיות"], ["mk", "השלמת עוצמה", 0, 18, .5, 4, "דציבל"]] },
  { id: "rev", name: "ריוורב (הדהוד)", p: [
    ["rmix", "כמות", 0, 100, 1, 25, "%"], ["dec", "אורך ההדהוד", .3, 5, .1, 2.2, "שניות"], ["pd", "השהיה מקדימה", 0, 120, 1, 30, "אלפיות"]] },
  { id: "dly", name: "דיליי (הד חוזר)", p: [
    ["dmix", "כמות", 0, 100, 1, 10, "%"], ["dt", "זמן בין חזרות", 40, 1000, 5, 330, "אלפיות"], ["fb", "מספר חזרות", 0, 85, 1, 20, "%"]] }
];
const PRESETS = {
  dry: { rmix: 5, dec: .8, pd: 10, dmix: 0 },
  shul: { rmix: 30, dec: 2.4, pd: 30, dmix: 8, dt: 320, fb: 20 },
  hall: { rmix: 40, dec: 3.4, pd: 40, dmix: 6, dt: 420, fb: 15 },
  pop: { rmix: 18, dec: 1.2, pd: 20, dmix: 22, dt: 333, fb: 28 }
};
const P = {};
UNITS.forEach(u => u.p.forEach(([k, , , , , v]) => P[k] = v));
$("#rack").innerHTML = UNITS.map(u => `<div class="unit"><h3>${u.name}</h3>${u.p.map(([k, l, mn, mx, st, v, un]) =>
  `<label>${l}<input type="range" id="p-${k}" min="${mn}" max="${mx}" step="${st}" value="${v}"><output id="o-${k}">${v} ${un}</output></label>`).join("")}
  ${u.id === "comp" ? `<div class="small">כמה הקומפרסור מנמיך עכשיו</div><div class="gr"><i id="grBar"></i></div>` : ""}</div>`).join("");
const UNIT_OF = {}; UNITS.forEach(u => u.p.forEach(p => UNIT_OF[p[0]] = p[6]));

let G = null, fxBuf = null, fxNode = null, revTimer;
function impulse(sec) {
  const c = ac(), len = Math.floor(c.sampleRate * sec), ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  return ir;
}
function buildGraph() {
  const c = ac(), n = {};
  n.inp = c.createGain(); n.byp = c.createGain(); n.master = c.createGain();
  n.hpf = c.createBiquadFilter(); n.hpf.type = "highpass"; n.hpf.Q.value = .7;
  n.mud = c.createBiquadFilter(); n.mud.type = "peaking"; n.mud.frequency.value = 300; n.mud.Q.value = 1;
  n.comp = c.createDynamicsCompressor(); n.comp.knee.value = 6;
  n.pres = c.createBiquadFilter(); n.pres.type = "peaking"; n.pres.frequency.value = 4000; n.pres.Q.value = .9;
  n.air = c.createBiquadFilter(); n.air.type = "highshelf"; n.air.frequency.value = 11000;
  n.mk = c.createGain();
  n.rSend = c.createGain(); n.pre = c.createDelay(1); n.conv = c.createConvolver(); n.conv.buffer = impulse(P.dec);
  n.dSend = c.createGain(); n.dl = c.createDelay(2); n.fb = c.createGain();
  n.inp.connect(n.hpf).connect(n.mud).connect(n.comp).connect(n.pres).connect(n.air).connect(n.mk).connect(n.master);
  n.mk.connect(n.rSend).connect(n.pre).connect(n.conv).connect(n.master);
  n.mk.connect(n.dSend).connect(n.dl).connect(n.master); n.dl.connect(n.fb).connect(n.dl);
  n.byp.connect(n.master); n.master.connect(c.destination);
  return n;
}
const dB2g = d => Math.pow(10, d / 20);
function applyFx() {
  if (!G) return;
  const t = ac().currentTime, s = (prm, v) => prm.setTargetAtTime(v, t, .02);
  s(G.hpf.frequency, P.hpf); s(G.mud.gain, P.mud); s(G.pres.gain, P.pres); s(G.air.gain, P.air);
  s(G.comp.threshold, P.thr); s(G.comp.ratio, P.ratio); s(G.comp.attack, P.att / 1000); s(G.comp.release, P.rel / 1000);
  s(G.mk.gain, dB2g(P.mk)); s(G.rSend.gain, P.rmix / 100 * 1.6); s(G.pre.delayTime, P.pd / 1000);
  s(G.dSend.gain, P.dmix / 100); s(G.dl.delayTime, P.dt / 1000); s(G.fb.gain, P.fb / 100);
  const by = $("#fxBypass").checked; s(G.inp.gain, by ? 0 : 1); s(G.byp.gain, by ? 1 : 0);
}
function setParam(k, v) {
  P[k] = +v; $("#p-" + k).value = v; $("#o-" + k).textContent = `${v} ${UNIT_OF[k]}`;
  if (k === "dec" && G) { clearTimeout(revTimer); revTimer = setTimeout(() => { G.conv.buffer = impulse(P.dec); }, 250); }
  applyFx();
}
$("#rack").addEventListener("input", e => { if (e.target.id.startsWith("p-")) setParam(e.target.id.slice(2), e.target.value); });
$("#fxBypass").addEventListener("change", applyFx);
$$(".presets .chip").forEach(b => b.addEventListener("click", () => Object.entries(PRESETS[b.dataset.p]).forEach(([k, v]) => setParam(k, v))));
function stopFx() { if (fxNode) { try { fxNode.stop(); } catch (e) {} fxNode = null; } }
$("#fxStop").addEventListener("click", stopFx);
$("#fxPlay").addEventListener("click", async () => {
  if (!fxBuf) { await makeDemo(); }
  if (!G) G = buildGraph();
  applyFx(); stopFx();
  fxNode = ac().createBufferSource(); fxNode.buffer = fxBuf; fxNode.loop = true;
  fxNode.connect(G.inp); fxNode.connect(G.byp); fxNode.start();
});
$("#fxFile").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  $("#fxSrc").textContent = "טוען…";
  try { fxBuf = await readAudioFile(f); $("#fxSrc").textContent = "הקול שנבחר: " + f.name; }
  catch (err) { $("#fxSrc").textContent = "לא הצלחתי לקרוא את הקובץ"; }
});
$("#fxDemo").addEventListener("click", async () => { await makeDemo(); $("#fxPlay").click(); });
// קול הדגמה: "זמר" מסונתז ששר משפט קצר במקאם ביאת, עם עליות עוצמה — כדי לשמוע את הקומפרסור
async function makeDemo() {
  const sr = 44100, dur = 8, oc = new OfflineAudioContext(1, sr * dur, sr);
  const o = oc.createOscillator(); o.type = "sawtooth";
  const vib = oc.createOscillator(), vg = oc.createGain(); vib.frequency.value = 5.3; vg.gain.value = 3.5; vib.connect(vg).connect(o.frequency);
  const amp = oc.createGain(), out = oc.createGain(); out.gain.value = .9;
  o.connect(amp);
  [[700, 6, 1], [1150, 7, .6], [2600, 8, .35], [3300, 9, .18]].forEach(([f, q, g]) => {
    const bp = oc.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q;
    const gg = oc.createGain(); gg.gain.value = g * 2.2; amp.connect(bp).connect(gg).connect(out);
  });
  out.connect(oc.destination);
  const base = 146.83, phrase = [[0, .6], [150, .4], [300, .5], [500, .9], [300, .4], [150, .4], [0, .8], [500, .5], [700, 1.1], [800, .4], [700, .5], [500, .4], [300, .4], [150, .4], [0, 1.2]];
  let t = .1; amp.gain.setValueAtTime(0, 0);
  phrase.forEach(([c, d], i) => {
    o.frequency.setTargetAtTime(base * Math.pow(2, c / 1200), t, .03);
    const loud = i >= 7 && i <= 10 ? .9 : .25 + .1 * Math.sin(i);
    amp.gain.setTargetAtTime(loud, t, .06); t += d;
  });
  amp.gain.setTargetAtTime(0, t, .15);
  o.start(0); vib.start(0);
  fxBuf = await oc.startRendering();
  $("#fxSrc").textContent = "הקול שנבחר: קול הדגמה ממוחשב (משפט במקאם ביאת)";
}
(function grLoop() { if (G) $("#grBar").style.width = Math.min(100, -G.comp.reduction / 20 * 100) + "%"; requestAnimationFrame(grLoop); })();

/* ===== 6) מקאמים ===== */
let mq = S.maqamat[0], drone = null, playing = -1;
const tr = () => +$("#mqTr").value;
const fOf = c => mq.tonic * Math.pow(2, (c + tr() * 100) / 1200);
function tone(freq, when, dur, vol = .18) {
  const c = ac(), o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
  o.type = "sawtooth"; o2.type = "sine"; o.frequency.value = freq; o2.frequency.value = freq;
  lp.type = "lowpass"; lp.frequency.value = 1800;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol, when + .03); g.gain.setTargetAtTime(0, when + dur - .08, .05);
  o.connect(lp); o2.connect(lp); lp.connect(g).connect(c.destination);
  o.start(when); o2.start(when); o.stop(when + dur + .3); o2.stop(when + dur + .3);
}
$("#mqList").innerHTML = S.maqamat.map((m, i) => `<button class="chip ${i ? "" : "on"}" data-mq="${m.id}">${m.name}</button>`).join("");
$("#mqList").addEventListener("click", e => {
  const b = e.target.closest("[data-mq]"); if (!b) return;
  mq = S.maqamat.find(m => m.id === b.dataset.mq);
  $$("#mqList button").forEach(x => x.classList.toggle("on", x === b));
  renderMqInfo(); drawLadder(); if (drone) startDrone();
});
function renderMqInfo() {
  const iv = mq.notes.slice(1).map((n, i) => n[1] - mq.notes[i][1]);
  $("#mqInfo").innerHTML = `<h2>מקאם ${mq.name}</h2><p><b>אופי:</b> ${mq.mood}</p><p><b>מבנה:</b> ${mq.ajnas}</p>
    <p><b>גודל הצעדים בין הצלילים:</b> <span dir="ltr">${iv.join(" · ")}</span></p>
    <p class="small">100 = חצי טון, 150 = ¾ טון (בקירוב), 200 = טון שלם, 300 = טון וחצי. שמות הצלילים לפי הגובה המסורתי; כפתור ההגבהה/הנמכה מזיז את הצליל לגובה שנוח לקול שלך.</p>`;
}
function drawLadder() {
  const s = $("#ladder"), W = s.clientWidth, H = s.clientHeight; if (!W) return;
  const top = mq.notes[mq.notes.length - 1][1], pad = 26, y = c => H - pad - c / top * (H - pad * 2);
  const narrow = W < 420, xL = narrow ? 56 : 90, xR = W - (narrow ? 86 : 120);
  let h = "";
  for (let c = 0; c <= top; c += 100) h += `<line x1="${xL}" x2="${xR}" y1="${y(c)}" y2="${y(c)}" stroke="currentColor" opacity=".08"/>`;
  mq.notes.forEach((n, i) => {
    if (i) {
      const d = n[1] - mq.notes[i - 1][1], ym = (y(n[1]) + y(mq.notes[i - 1][1])) / 2, q = d % 100 !== 0;
      h += `<text x="${xL - 10}" y="${ym + 5}" text-anchor="end" font-size="13" fill="${q ? "var(--acc)" : "currentColor"}" font-weight="${q ? 700 : 400}">${d}</text>`;
    }
    const on = i === playing, col = n[2] ? "var(--acc)" : "currentColor";
    h += `<g class="note" data-i="${i}"><rect x="${xL}" y="${y(n[1]) - 13}" width="${xR - xL}" height="26" fill="transparent"/>
      <line x1="${xL}" x2="${xR}" y1="${y(n[1])}" y2="${y(n[1])}" stroke="${col}" stroke-width="${on ? 6 : 3}" stroke-linecap="round"/>
      <text x="${xR + 10}" y="${y(n[1]) + 6}" font-size="${narrow ? 15 : 17}" font-weight="700" fill="${col}" text-anchor="start" direction="ltr">${n[0]}</text></g>`;
  });
  s.innerHTML = h;
}
const roLadder = new ResizeObserver(drawLadder); roLadder.observe($("#ladder"));
$("#ladder").addEventListener("click", e => {
  const g = e.target.closest(".note"); if (!g) return;
  const i = +g.dataset.i; tone(fOf(mq.notes[i][1]), ac().currentTime, .9); flash(i, 0, .9);
});
function flash(i, delay, dur) { setTimeout(() => { playing = i; drawLadder(); }, delay * 1000); setTimeout(() => { if (playing === i) { playing = -1; drawLadder(); } }, (delay + dur) * 1000); }
function playScale(dir) {
  const c = ac(), list = mq.notes.map((n, i) => i); if (dir < 0) list.reverse();
  list.forEach((i, k) => { tone(fOf(mq.notes[i][1]), c.currentTime + k * .55, .5); flash(i, k * .55, .5); });
}
$("#mqUp").addEventListener("click", () => playScale(1));
$("#mqDown").addEventListener("click", () => playScale(-1));
function stopDrone() { if (drone) { drone.g.gain.setTargetAtTime(0, ac().currentTime, .1); drone.o.forEach(o => o.stop(ac().currentTime + .5)); drone = null; } }
function startDrone() {
  stopDrone();
  const c = ac(), g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
  g.gain.value = 0; g.gain.setTargetAtTime(.07, c.currentTime, .3);
  const f = fOf(0) / 2, o = [f, f * 1.002, f / 2].map(fr => { const x = c.createOscillator(); x.type = "sawtooth"; x.frequency.value = fr; x.connect(lp); x.start(); return x; });
  lp.connect(g).connect(c.destination); drone = { g, o };
}
$("#mqDrone").addEventListener("click", () => { if (drone) stopDrone(); else startDrone(); $("#mqDrone").textContent = drone ? "צליל בסיס: פועל" : "צליל בסיס: כבוי"; });
$("#mqTr").addEventListener("input", () => { $("#mqTrO").textContent = tr(); if (drone) startDrone(); });

// אימון שמיעה
let et = null, score = [0, 0];
function etPlay() { if (!et) return; const t = ac().currentTime; tone(et.f, t, .9); tone(et.f * Math.pow(2, et.a / 1200), t + 1, .9); }
$("#etNew").addEventListener("click", () => {
  et = { f: 196 + Math.random() * 110, a: [100, 150, 200][Math.floor(Math.random() * 3)] };
  $$("[data-a]").forEach(b => b.classList.remove("ok", "bad"));
  $("#etMsg").textContent = "הקשב… ובחר תשובה."; etPlay();
});
$("#etAgain").addEventListener("click", etPlay);
$$("[data-a]").forEach(b => b.addEventListener("click", () => {
  if (!et) { $("#etMsg").textContent = "לחץ קודם על \"שאלה חדשה\"."; return; }
  const ok = +b.dataset.a === et.a; score[1]++; if (ok) score[0]++;
  b.classList.add(ok ? "ok" : "bad");
  $("#etMsg").textContent = (ok ? "נכון! " : `לא בדיוק — זה היה ${({100: "חצי טון", 150: "¾ טון", 200: "טון שלם"})[et.a]}. `) + `ציון: ${score[0]} מתוך ${score[1]}`;
  et = ok ? null : et;
}));

/* ===== 7) מחברת שירים והקלטות ===== */
const STATUS = ["רעיון", "לימוד", "חזרות", "הוקלט", "מוכן"];
const KINDS = ["תפילה", "פיוט", "שיר", "ניגון", "בקשות"];
let sel = null, delArm = false;
$("#nbFilter").innerHTML = `<option value="">כל הסטטוסים</option>` + STATUS.map((s, i) => `<option value="${i}">${s}</option>`).join("");
function renderList() {
  const q = $("#nbSearch").value.trim(), fs = $("#nbFilter").value;
  const songs = Object.values(state.songs).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .filter(s => (fs === "" || String(s.status) === fs) && (!q || [s.title, s.maqam, s.notes, s.takes, s.kind].join(" ").includes(q)));
  $("#nbList").innerHTML = songs.length ? songs.map(s => `<button class="song ${s.id === sel ? "sel" : ""}" data-song="${esc(s.id)}">
      <div class="t">${esc(s.title || "ללא שם")} <span class="st s${+s.status || 0}">${STATUS[+s.status || 0]}</span></div>
      <div class="m">${esc(s.kind)}${s.maqam ? " · מקאם " + esc(s.maqam) : ""}${s.key ? " · " + esc(s.key) : ""} · עודכן ${esc(s.updated)}</div></button>`).join("")
    : `<div class="empty">${Object.keys(state.songs).length ? "לא נמצאו שירים בחיפוש הזה." : "המחברת ריקה. לחץ על \"שיר חדש\" כדי להוסיף את השיר הראשון."}</div>`;
  $(".nbgrid").classList.toggle("single", !sel);
}
function renderForm() {
  const f = $("#nbForm"), s = state.songs[sel];
  if (!s) { f.hidden = true; return; }
  f.hidden = false; delArm = false;
  const opt = (arr, v) => arr.map((x, i) => `<option value="${typeof x === "string" && arr === STATUS ? i : esc(x)}" ${String(arr === STATUS ? i : x) === String(v) ? "selected" : ""}>${esc(x)}</option>`).join("");
  f.innerHTML = `<h3>עריכת שיר</h3>
    <label>שם השיר / הפיוט<input name="title" value="${esc(s.title)}" required></label>
    <div class="two"><label>סוג<select name="kind">${opt(KINDS, s.kind)}</select></label>
    <label>סטטוס<select name="status">${opt(STATUS, s.status)}</select></label></div>
    <div class="two"><label>מקאם<select name="maqam"><option value="">—</option>${opt(S.maqamat.map(m => m.name).concat(["אחר"]), s.maqam)}</select></label>
    <label>טון / טוניקה<input name="key" value="${esc(s.key)}" placeholder="למשל: רה"></label></div>
    <div class="two"><label>קצב (פעימות לדקה)<input name="bpm" inputmode="numeric" value="${esc(s.bpm)}"></label>
    <label>מקור / לחן<input name="source" value="${esc(s.source)}"></label></div>
    <label>הקלטות (טייקים)<textarea name="takes" rows="3" placeholder="למשל: הקלטה מספר 3 — הכי טובה">${esc(s.takes)}</textarea></label>
    <label>מילים והערות<textarea name="notes" rows="6">${esc(s.notes)}</textarea></label>
    <div class="labtop"><button type="button" class="btn" id="nbClose">סגור</button><button type="button" class="btn" id="nbDel">מחק שיר</button><span class="small">נשמר אוטומטית</span></div>`;
}
function renderNotebook() { renderList(); if (!$("#nbForm").contains(document.activeElement)) renderForm(); }
$("#nbAdd").addEventListener("click", () => {
  const s = { id: newId(), title: "", kind: "פיוט", status: 0, maqam: "", key: "", bpm: "", source: "", takes: "", notes: "", created: today(), updated: today(), updatedAt: Date.now() };
  state.songs[s.id] = s; sel = s.id; writeDoc("song_" + s.id, s); renderList(); renderForm();
  $("#nbForm [name=title]").focus(); $("#nbForm").scrollIntoView({ block: "nearest" });
});
$("#nbList").addEventListener("click", e => { const b = e.target.closest("[data-song]"); if (!b) return; sel = b.dataset.song; renderList(); renderForm(); $("#nbForm").scrollIntoView({ block: "nearest" }); });
let nbTimer;
$("#nbForm").addEventListener("input", e => {
  const s = state.songs[sel]; if (!s || !e.target.name) return;
  s[e.target.name] = e.target.name === "status" ? +e.target.value : e.target.value;
  s.updated = today(); s.updatedAt = Date.now();
  clearTimeout(nbTimer); nbTimer = setTimeout(() => { writeDoc("song_" + s.id, { ...s }); renderList(); }, 600);
});
$("#nbForm").addEventListener("submit", e => e.preventDefault());
$("#nbForm").addEventListener("click", e => {
  if (e.target.id === "nbClose") { sel = null; renderList(); renderForm(); }
  if (e.target.id === "nbDel") {
    if (!delArm) { delArm = true; e.target.textContent = "לחץ שוב לאישור המחיקה"; e.target.classList.add("bad"); return; }
    delete state.songs[sel]; writeDoc("song_" + sel, null); sel = null; renderList(); renderForm();
  }
});
$("#nbSearch").addEventListener("input", renderList);
$("#nbFilter").addEventListener("change", renderList);
const backup = () => JSON.stringify({ app: "אולפן החזנות שלי", exported: today(), songs: Object.values(state.songs), specs: state.specs, progress: state.progress }, null, 2);
$("#nbExport").addEventListener("click", async () => {
  const msg = $("#nbMsg");
  try {
    const d = window.claude && window.claude.use ? await window.claude.use("downloads") : null;
    if (!d) { msg.textContent = "הורדה לא זמינה כאן — השתמש ב\"העתק גיבוי\"."; return; }
    await d.save({ filename: "גיבוי-אולפן-החזנות.json", data: backup() }); msg.textContent = "הגיבוי נשמר.";
  } catch (e) { msg.textContent = "ההורדה בוטלה או נחסמה — נסה \"העתק גיבוי\"."; }
});
$("#nbCopy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(backup()); $("#nbMsg").textContent = "הגיבוי הועתק. הדבק אותו בקובץ או בהודעה לעצמך."; }
  catch (e) { $("#nbMsg").textContent = "ההעתקה נחסמה בדפדפן הזה."; }
});

/* ===== הפעלה ===== */
function renderAll() { renderLessons(); renderSpecs(); renderNotebook(); renderHome(); }
renderMqInfo(); renderAll(); route(); initDb();
})();
