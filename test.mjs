// Έλεγχοι λογικής: node test.mjs  (φορτώνει το <script id="logic"> από το index.html)
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const m = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
assert.ok(m, 'λείπει το <script id="logic">');
const mod = { exports: {} };
new Function('module', 'exports', m[1])(mod, mod.exports);
const L = mod.exports;

let n = 0;
const ok = (c, msg) => { n++; assert.ok(c, msg); };
const eq = (a, b, msg) => { n++; assert.deepEqual(a, b, msg); };
const uniq = (arr, msg) => ok(new Set(arr).size === arr.length, msg + ' — διπλότυπα: ' + arr.join(' | '));
const BAD = /undefined|NaN|\[object|null/;
function clean(v, where) {
  if (v === undefined || v === null) throw new Error('undefined/null στο ' + where);
  if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('NaN στο ' + where);
  if (typeof v === 'string') { if (!v.trim()) throw new Error('κενό string στο ' + where); if (BAD.test(v)) throw new Error('κακό κείμενο στο ' + where + ': ' + v); }
  if (Array.isArray(v)) v.forEach((x, i) => clean(x, where + '[' + i + ']'));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) { if (k === 'amb' && v[k] === null) continue; clean(v[k], where + '.' + k); }
}
for (const k of ['SCENES', 'KEY_POINTS', 'GLOSSARY', 'PEOPLE', 'QUIZ_BANK', 'VOICES']) clean(L[k], k);

// --- αρχεία ήχου / εικόνων ---
const audioFiles = fs.readdirSync(path.join(dir, 'audio')).filter(f => f.endsWith('.mp3')).map(f => f.replace(/\.mp3$/, '')).sort();
const imgFiles = fs.readdirSync(path.join(dir, 'img')).filter(f => f.endsWith('.jpg')).map(f => f.replace(/\.jpg$/, '')).sort();
eq(audioFiles.length, 26, '26 αρχεία ήχου');
eq(imgFiles.length, 8, '8 εικόνες');
const referenced = new Set();
for (const id of L.audioIds()) referenced.add(id);
for (const sc of L.SCENES) for (const id of sc.lines) referenced.add(id);
for (const sc of L.SCENES) if (sc.amb) referenced.add(sc.amb);
for (const f of audioFiles) ok(referenced.has(f), 'αρχείο ήχου χωρίς αναφορά: ' + f);
for (const r of referenced) ok(audioFiles.includes(r), 'αναφορά σε ήχο που δεν υπάρχει: ' + r);
const usedImgs = new Set(L.SCENES.map(s => s.img));
for (const f of imgFiles) ok(usedImgs.has(f) && L.IMAGES.includes(f), 'εικόνα χωρίς αναφορά: ' + f);
for (const i of L.IMAGES) ok(imgFiles.includes(i), 'λείπει εικόνα ' + i);
for (const sc of L.SCENES) ok(imgFiles.includes(sc.img), 'σκηνή ' + sc.id + ' χωρίς εικόνα');

// --- σκηνές ---
eq(L.SCENES.length, 11, '11 σκηνές (0–10)');
L.SCENES.forEach((sc, i) => {
  eq(sc.id, i, 'id σκηνής');
  ok(sc.title && sc.lines.length >= 1, 'σκηνή ' + i);
  for (const id of sc.lines) { ok(L.VOICES[id], 'φωνή ' + id); ok(L.VOICES[id].text.length > 5, 'κείμενο ' + id); ok(audioFiles.includes(id), 'ήχος ' + id); }
  if (i >= 1) eq(sc.kp, i, 'κάθε σκηνή 1–10 δίνει τη δική της ψηφίδα');
  if (i >= 1) ok(sc.steps.length >= 1, 'σκηνή ' + i + ' χωρίς αλληλεπίδραση');
  for (const st of sc.steps) {
    ok(st.q && st.type, 'step ' + i);
    if (st.type === 'choice') {
      ok(Number.isInteger(st.a) && st.a >= 0 && st.a < st.opts.length, 'choice: ακριβώς μία σωστή, σκηνή ' + i);
      uniq(st.opts, 'choice opts σκηνή ' + i); ok(st.opts.length >= 3, 'choice ≥3 επιλογές');
    } else if (st.type === 'multi') {
      ok(st.a.length >= 1 && st.a.length < st.opts.length, 'multi ≥1 σωστή');
      uniq(st.opts, 'multi opts'); ok(st.a.every(x => x >= 0 && x < st.opts.length), 'multi ευρετήρια');
      eq(new Set(st.a).size, st.a.length, 'multi a μοναδικά');
    } else if (st.type === 'order') {
      ok(st.items.length >= 3, 'order'); uniq(st.items, 'order items');
      ok(L.checkOrder(st, st.items.map((_, k) => k)), 'order: η σωστή σειρά είναι η δηλωμένη');
      ok(!L.checkOrder(st, st.items.map((_, k) => k).reverse()), 'order: η ανάποδη σειρά δεν περνά');
    } else if (st.type === 'match') {
      eq(st.a.length, st.chips.length, 'match a/chips'); uniq(st.chips, 'match chips'); uniq(st.boxes, 'match boxes');
      ok(st.a.every(b => b >= 0 && b < st.boxes.length), 'match box ευρετήρια');
      ok(st.boxes.every((_, b) => st.a.includes(b)), 'match: κάθε κουτί έχει σωστό chip');
    } else if (st.type === 'build') {
      ok(st.parts.filter(p => p.ok).length === 2, 'build: δύο σωστά μέρη'); ok(st.parts.some(p => !p.ok), 'build: ένα παραπλανητικό');
      ok(st.hint, 'build hint');
    } else if (st.type === 'flip') {
      ok(st.cards.length === 3, 'flip 3 κάρτες');
    } else if (st.type === 'adventure') {
      // επιλογή περιπέτειας: δεν έχει σωστό/λάθος· και οι δύο επιλογές εξηγούν
      ok(st.opts.length === 2 && st.opts.every(o => o.t && o.say), 'adventure');
    } else throw new Error('άγνωστος τύπος ' + st.type);
    // κάθε λάθος πρέπει να οδηγεί σε επανάληψη της αφήγησης ή σε υπόδειξη
    if (['choice', 'multi', 'match'].includes(st.type)) ok(Array.isArray(st.rel) && st.rel.length, 'rel λείπει σκηνή ' + i);
    if (st.type === 'order') ok(st.hint, 'order hint');
    for (const r of st.rel || []) ok(L.lineWith(sc, r), 'η φράση rel «' + r + '» δεν υπάρχει στην αφήγηση της σκηνής ' + i);
  }
});
// ο διάλογος της Θεοδώρας φέρει ένδειξη πηγής
ok(/Προκόπιο/.test(L.VOICES.theodora.label) && /Υπέρ των πολέμων/.test(L.VOICES.theodora.label), 'ένδειξη πηγής Θεοδώρας');
// σκηνή 5: ακριβώς μία πρόταση-ερώτηση με σωστή απάντηση το βιβλίο (υποσημείωση 2)
const s5 = L.SCENES[5].steps[1]; eq(s5.opts[s5.a], 'Είναι καλό να πεθαίνει κανείς βασιλιάς', 'εντάφιον');
// σκηνή 6: το σωστό είναι η σειρά του βιβλίου
eq(L.SCENES[6].steps[0].items[0], 'ταραχές στον ιππόδρομο', 'σειρά 1');
eq(L.SCENES[6].steps[0].items[3], 'η φρουρά περικυκλώνει τον ιππόδρομο', 'σειρά 4');
// σκηνή 8: η αλληλεπίδραση πριν από την αφήγηση
ok(L.SCENES[8].payoff, 'σκηνή 8 payoff');
// σκηνή 9 αριθμοί
eq(L.SCENES[9].steps[0].opts[L.SCENES[9].steps[0].a], '10.000', '10.000'); eq(L.SCENES[9].steps[1].opts[L.SCENES[9].steps[1].a], '5', '5 χρόνια');
eq(L.SCENES[9].steps[2].opts[L.SCENES[9].steps[2].a], '537', '537'); ok(532 + 5 === 537, 'αριθμητική');
// ψηφίδες/γραμμές
eq(L.KEY_POINTS.length, 10, '10 βασικά σημεία');
uniq(L.KEY_POINTS, 'key points');
for (const g of L.GLOSSARY.concat(L.PEOPLE)) ok(g.kp >= 1 && g.kp <= 10 && (g.d), 'λεξιλόγιο/πρόσωπα kp');
for (const w of ['στάση', 'στασιαστές', 'πορφύρα', 'εντάφιον', 'ρυθμός', 'περίκεντρος', 'τρούλος', 'εγκαίνια']) ok(L.GLOSSARY.some(g => g.w.includes(w)), 'γλωσσάρι: ' + w);
for (const p of ['Ιουστινιανός', 'Θεοδώρα', 'Υπάτιος', 'Βελισάριος', 'Ναρσής', 'Ιωάννης Καππαδόκης', 'Τριβωνιανός', 'Ανθέμιος', 'Ισίδωρος']) ok(L.PEOPLE.some(g => g.n === p), 'πρόσωπο: ' + p);
for (const sc of L.SCENES) for (const g of sc.glossary || []) ok(L.GLOSSARY.some(x => x.w === g), 'glossary chip ' + g);

// --- τράπεζα κουίζ ---
ok(L.QUIZ_BANK.length >= 20, 'τράπεζα ≥ 20: ' + L.QUIZ_BANK.length);
const fmts = new Set(L.QUIZ_BANK.map(q => q.fmt));
for (const f of ['choice', 'tf', 'order', 'match', 'year']) ok(fmts.has(f), 'λείπει μορφή ' + f);
const kps = new Set();
for (const q of L.QUIZ_BANK) {
  ok(Number.isInteger(q.kp) && q.kp >= 1 && q.kp <= 10, 'kp ' + q.q); kps.add(q.kp);
  ok(q.why && q.why.length > 8, 'why ' + q.q);
  ok(q.q && q.q.length > 5, 'q');
  if (q.type === 'choice') { ok(Number.isInteger(q.a) && q.a >= 0 && q.a < q.opts.length, 'ακριβώς μία σωστή: ' + q.q); uniq(q.opts, 'opts ' + q.q); ok(q.opts.length >= 2, 'opts'); }
  else if (q.type === 'order') { uniq(q.items, 'items'); ok(q.items.length >= 3, 'order'); ok(L.checkOrder(q, q.items.map((_, k) => k)), 'order'); }
  else if (q.type === 'match') { uniq(q.chips, 'chips'); uniq(q.boxes, 'boxes'); eq(q.a.length, q.chips.length, 'match'); ok(q.boxes.every((_, b) => q.a.includes(b)), 'match box'); }
  else throw new Error('τύπος ' + q.type);
}
eq(kps.size, 10, 'όλα τα 10 σημεία καλύπτονται');
uniq(L.QUIZ_BANK.map(q => q.q), 'ερωτήσεις');
// year: μόνο 532/537 (+527 ως αντιπερισπασμός)
for (const q of L.QUIZ_BANK.filter(q => q.fmt === 'year')) ok(['532 μ.Χ.', '537 μ.Χ.'].includes(q.opts[q.a]), 'year σωστή 532/537');

// --- pickQuiz ---
let minCov = 99;
for (let seed = 1; seed <= 500; seed++) {
  const r = L.pickQuiz(L.mulberry32(seed));
  eq(r.length, 8, 'pickQuiz 8'); eq(new Set(r).size, 8, 'pickQuiz διακριτά');
  const cov = new Set(r.map(x => x.kp)).size; minCov = Math.min(minCov, cov);
}
ok(minCov >= 6, 'pickQuiz καλύπτει ≥6 σημεία (ελάχιστο ' + minCov + ')');
// αστέρια
eq([0, 4, 5, 6, 7, 8].map(L.starsFor), [0, 0, 1, 1, 2, 3], 'starsFor');
// έλεγχοι απάντησης
const c = L.SCENES[4].steps[0]; ok(L.checkChoice(c, 0) && !L.checkChoice(c, 1), 'checkChoice');
const mu = L.SCENES[3].steps[0];
ok(L.checkMulti(mu, new Set([0, 1, 2])).ok, 'multi σωστό'); ok(!L.checkMulti(mu, new Set([0, 1])).ok, 'multi ελλιπές');
eq(L.checkMulti(mu, new Set([0, 3])).wrong, [3], 'multi λάθος'); ok(!L.checkMulti(mu, new Set([0, 1, 2, 3])).ok, 'multi περίσσιο');
const mt = L.SCENES[7].steps[0]; ok(L.checkMatch(mt, 0, 0) && !L.checkMatch(mt, 2, 0), 'checkMatch');
ok(L.checkBuild(L.SCENES[8].steps[0], 0) && !L.checkBuild(L.SCENES[8].steps[0], 2), 'checkBuild');

// --- ακρίβεια κειμένων ήχου έναντι του σχεδίου (αν υπάρχει) ---
const plan = path.join(dir, '..', 'plans', '22-hagia-sophia-story.md');
if (fs.existsSync(plan)) {
  const pt = fs.readFileSync(plan, 'utf8').replace(/\s+/g, ' ');
  for (const [id, v] of Object.entries(L.VOICES)) ok(pt.includes(v.text), 'το κείμενο ' + id + ' δεν ταιριάζει με το σχέδιο');
}

// --- αρχεία PWA ---
const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
ok(sw.includes("const CACHE = 'hagia-sophia-story-v1'"), 'CACHE');
for (const f of audioFiles) ok(sw.includes('./audio/' + f + '.mp3'), 'sw audio ' + f);
for (const f of imgFiles) ok(sw.includes('./img/' + f + '.jpg'), 'sw img ' + f);
for (const f of ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png']) ok(sw.includes("'" + f + "'"), 'sw ' + f);
for (const f of ['icon.svg', 'maskable.svg', 'icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png']) ok(fs.existsSync(path.join(dir, 'icons', f)), 'icon ' + f);
const mf = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.webmanifest'), 'utf8'));
for (const ic of mf.icons) ok(fs.existsSync(path.join(dir, ic.src)), 'manifest icon ' + ic.src);
// όλα τα src/url του index.html είναι τοπικά
ok(!/https?:\/\//.test(html.replace(/xmlns="[^"]*"/g, '')), 'καμία εξωτερική διεύθυνση στο index.html');
ok(html.includes('<script src="../feedback.js"></script>'), 'feedback.js');
ok(html.includes("'sophia.'"), 'namespace sophia.');
ok(html.includes('prefers-reduced-motion'), 'reduced motion');
ok(html.includes('safe-area-inset'), 'safe-area');

console.log('OK — ' + n + ' έλεγχοι πέρασαν, 0 αποτυχίες');
