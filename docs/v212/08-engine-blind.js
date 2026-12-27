/* 2.12/08 — اختبار أعمى لمحرك المباراة: لاعبون لا يعرفون الإجابات،
   أفعال صالحة الشكل فقط + انتهاء مؤقتات بساعة وهمية. كل مصغرة منفردة
   (٣ جولات) والمباراة الكاملة ١١ يجب أن تصل لنهاية معلنة بلا تعليق/انهيار،
   وعرض كل لاعب لا يحمل أسرارًا صريحة (فحص مفاتيح معروفة).
   التشغيل: node docs/v212/08-engine-blind.js */
"use strict";
global.window = global;
const path = require("path"), R = path.resolve(__dirname, "..", "..");
["js/bara-data.js", "js/makrak-data.js", "js/makrak-match-data.js", "js/makrak-match.js"]
  .forEach(f => require(path.join(R, f)));
const DATA = Object.assign({}, MK_MATCH);
DATA.prefs = MK_PERSONAL.concat(DATA.prefs);
DATA.codeWords = MakrakMatch.dedupeWords(
  DATA.codeWords.concat(BR_BANK.map(x => x.w).filter(w => !w.includes(" "))));
const H = { role: "host" };
const P = pid => ({ role: "player", pid });
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", m); };

function playOnly(only, seed) {
  let now = 1000000;
  const e = MakrakMatch.create(DATA, { only, rounds: 3, seed, now: () => now });
  const S = e.state;
  [["a1", 0], ["a2", 0], ["b1", 1], ["b2", 1]].forEach(([pid, team]) =>
    e.act(P(pid), { t: "join", name: pid, team }));
  e.act(H, { t: "startMatch" });
  const words = ["أول", "ثاني", "ثالث", "رابع", "خامس", "سادس", "سابع", "ثامن"];
  let wi = 0, steps = 0, lastSig = "", same = 0;
  while (S.phase !== "end" && steps++ < 3000) {
    now += 4000; e.tick();
    if (S.phase === "result") { e.act(H, { t: "nextGame" }); continue; }
    if (S.phase !== "play" && S.phase !== "sudden") continue;
    const g = S.g; if (!g) continue;
    const sig = S.phase + "/" + g.id + "/" + g.step + "/" + g.round + "/" +
      JSON.stringify(g.sub || []) + "/" + (g.items ? g.items.length : "");
    if (sig === lastSig) { if (++same > 160) break; } else { same = 0; lastSig = sig; }
    /* أفعال أعمى صالحة الشكل من كل لاعب + حكم يقبل/ينهي */
    for (const pid of ["a1", "a2", "b1", "b2"]) {
      e.act(P(pid), { t: "buzz" });
      e.act(P(pid), { t: "guess", text: "تخمين أعمى" });
      e.act(P(pid), { t: "bid", value: 3 });
      e.act(P(pid), { t: "answer", text: "إجابة عمياء" });
      e.act(P(pid), { t: "raise", value: 3 });
      e.act(P(pid), { t: "pass" });
      e.act(P(pid), { t: "item", text: words[wi++ % words.length] + wi });
      e.act(P(pid), { t: "clue", word: 0, text: "بحر" });
      e.act(P(pid), { t: "guessWord", word: 0 });
      e.act(P(pid), { t: "write", text: "شاي" });
      e.act(P(pid), { t: "distribute", v: [4, 3, 3] });
      e.act(P(pid), { t: "predict", v: [4, 3, 3] });
      e.act(P(pid), { t: "choose", v: "coop" });
      e.act(P(pid), { t: "self", v: 0 });
      e.act(P(pid), { t: "predict", v: 0 });
    }
    e.act(H, { t: "judge", accept: steps % 2 === 0 });
    e.act(H, { t: "judgeTeam", team: 0, accept: true });
    now += 1000; e.act(H, { t: "judgeTeam", team: 1, accept: false });
    e.act(H, { t: "clueJudge", team: 0, accept: true });
    e.act(H, { t: "clueJudge", team: 1, accept: true });
    e.act(H, { t: "acceptGuess", team: 0 });
    e.act(H, { t: "acceptGuess", team: 1 });
    e.act(H, { t: "confirmTele" });
    e.act(H, { t: "endDiscuss" });
    e.act(H, { t: "endNaming" });
    e.act(H, { t: "nextRound" });
    /* سرية: عرض اللاعب لا يحمل مفاتيح إجابة صريحة */
    if (steps % 25 === 0) {
      const v = JSON.stringify(e.viewFor(P("a1")));
      if (/"answer"|"current":\{[^}]*"a":/.test(v) && g.id === "who")
        ok(false, only + " تسريب إجابة مين ذا في عرض لاعب");
    }
  }
  const res = S.results.filter(Boolean);
  ok(S.phase === "end", (only || "مباراة كاملة") + " وصلت نهاية (phase=" + S.phase +
    "، خطوات " + steps + "، نتائج " + res.length + "/" + S.results.length +
    "، نقاط " + S.teams.map(t => t.pts).join("-") + ")");
  return S;
}
for (const id of ["who", "reveal", "warret", "shafra", "oskari", "impossible",
                  "telepathy", "distribute", "trust", "izhalni", "silent"])
  playOnly(id, 812);
playOnly(null, 813);
console.log(fails ? "FAIL " + fails : "ALL OK");
process.exit(fails ? 1 : 0);
