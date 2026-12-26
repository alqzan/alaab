/* «عقارات الرياض» — لعبة عقارات أصلية من الصفر (ليست نسخة من أي لعبة تجارية).
 * الفكرة: مجلس يستثمر في أحياء الرياض عبر دورة سوق متقلبة. تشتري الحي، تطوّره
 * من أرض إلى «معلم الحي»، تقبض إيجارًا ممن يقف عندك وعوائد محفظة كل لفة،
 * تتفاوض وتزايد، وتدير سيولتك وتمويلك حتى نهاية الجولات/الوقت فتفوز بالثروة.
 * اللوحة حلقة ٣٢ خانة: ٢٢ حيًا حقيقيًا أرخصها الرين وأغلاها القيروان،
 * ٣ محطات مترو، ٣ خانات أحداث سوق، و٤ أركان. الأسعار درجات لعب للتوازن
 * لا تقييم سوقي لأي حي، وكل النصوص أصلية. الوحدة: ألف ريال (٦٠٠ = ٦٠٠ ألف).
 * يعمل في المتصفح (window.MONOPOLY_DATA) وفي Node (module.exports). */
(function (root) {
  "use strict";

  /* الجهات الست: امتلاك نصف الجهة يرفع الإيجار، وامتلاكها كاملة يرفعه أكثر
   * ويمنح خصم تطوير — استراتيجية «تجميع الجهة» مقابل التطوير العميق. */
  var ZONES = {
    south: { name: "جنوب الرياض", color: "#b45309", soft: "#fde8d7" },
    west:  { name: "غرب الرياض", color: "#0b6e63", soft: "#d7f0e8" },
    east:  { name: "شرق الرياض", color: "#c2410c", soft: "#ffe3d3" },
    center:{ name: "وسط الرياض", color: "#b83a5c", soft: "#fbe0e9" },
    northw:{ name: "شمال غرب",   color: "#1d4ed8", soft: "#dbe7fd" },
    north: { name: "شمال الرياض", color: "#274690", soft: "#d9e2f5" }
  };

  /* مستويات التطوير الخمسة (٠ أرض … ٤ معلم). كلفة كل مستوى نسبة من سعر الحي،
   * ومضاعف الإيجار نسبة من الإيجار الأساسي، والصيانة نسبة من قيمة المباني/لفة. */
  var LEVELS = [
    { name: "أرض",       rentMult: 1,   costRate: 0 },
    { name: "فيلا",      rentMult: 2.4, costRate: 0.45 },
    { name: "عمارة",     rentMult: 4.6, costRate: 0.55 },
    { name: "برج",       rentMult: 8,   costRate: 0.75 },
    { name: "معلم الحي", rentMult: 13,  costRate: 1.05 }
  ];
  var UPKEEP_RATE = 0.025;        /* صيانة كل لفة من قيمة المباني */
  var YIELD_RATE = 0.035;        /* عائد محفظة كل لفة من قيمة الأصول المطوّرة/المترو */
  var BASE_RENT_RATE = 0.085;     /* الإيجار الأساسي = ٧٪ من السعر قبل المضاعفات */

  function st(name, zone, price, note) {
    return { type: "street", name: name, zone: zone, price: price, note: note || "" };
  }
  function metro(name, note) { return { type: "metro", name: name, price: 230, note: note || "" }; }
  function ev(name) { return { type: "event", name: name || "أحداث السوق" }; }

  /* الترتيب حول الحلقة تصاعدي السعر: الرين أول حي والقيروان آخر حي قبل باب الرياض. */
  var TILES = [
    { type: "start", name: "باب الرياض", note: "الانطلاق: كل لفة راتب + عوائد محفظتك" },        // 0
    st("الرين", "south", 60, "منطقة في نطاق الرياض الأوسع — أرخص خانة في اللوحة"),               // 1
    ev(),                                                                                          // 2
    st("المزاحمية", "west", 75, "محافظة غرب العاصمة في نطاقها الأوسع"),                            // 3
    st("شبرا", "south", 90, "حي جنوب غربي الرياض"),                                                // 4
    metro("محطة مترو قصر الحكم", "قلب الرياض التاريخي"),                                           // 5
    st("السويدي", "west", 105, "حي غربي عريق"),                                                    // 6
    st("الشفا", "south", 120, "حي جنوب الرياض"),                                                   // 7
    { type: "auction", name: "حراج المجلس", note: "مزاد مفتوح على أصل يعرضه السوق" },              // 8
    st("العريجا", "west", 135, "حي غربي على وادي حنيفة"),                                          // 9
    st("لبن", "west", 150, "ظهرة لبن غرب الرياض"),                                                 // 10
    ev(),                                                                                          // 11
    st("النسيم", "east", 165, "حي شرق الرياض"),                                                    // 12
    st("الروضة", "east", 180, "حي شرقي نشط"),                                                      // 13
    metro("محطة مترو المتحف الوطني", "حي المربع ومركز الملك عبدالعزيز التاريخي"),                  // 14
    st("قرطبة", "east", 195, "حي شمال شرقي"),                                                      // 15
    { type: "rest", name: "استراحة وادي حنيفة", note: "قف وارتح: سيولة صغيرة من المجلس" },         // 16
    st("الملز", "center", 215, "حي وسط الرياض العريق"),                                            // 17
    st("السليمانية", "center", 235, "حي وسط شمالي"),                                               // 18
    ev(),                                                                                          // 19
    st("العليا", "center", 260, "قلب الأعمال وأبراجه"),                                            // 20
    st("عرقة", "northw", 280, "حي عند وادي حنيفة شمال غرب"),                                       // 21
    metro("محطة مترو مركز الملك عبدالله المالي", "حي العقيق ومركز المال"),                          // 22
    st("الصحافة", "north", 300, "حي شمال الرياض"),                                                 // 23
    { type: "traffic", name: "ازدحام الدائري", note: "رسوم وقت: ادفع أو انتظر دورك القادم" },      // 24
    st("الياسمين", "north", 320, "حي شمالي حديث"),                                                 // 25
    st("النرجس", "north", 340, "حي شمالي قرب المطار"),                                             // 26
    st("النخيل", "northw", 360, "حي شمال غربي"),                                                   // 27
    st("العقيق", "northw", 380, "حي قرب وادي حنيفة والمركز المالي"),                               // 28
    st("حطين", "northw", 400, "حي شمال غربي راقٍ"),                                                // 29
    st("الملقا", "north", 420, "حي شمال الرياض — ثاني أغلى خانة"),                                 // 30
    st("القيروان", "north", 460, "أغلى خانة في اللوحة")                                            // 31
  ];
  TILES.forEach(function (t, i) { t.i = i; });

  /* دورة السوق: حالة كل جولة تضرب الإيجارات وأسعار الشراء من السوق/المزاد.
   * الانتقالات مرجحة للاستمرار ثم الانعكاس، والتوقّع يظهر للاعبين قبل الجولة. */
  var MARKET = [
    { id: "slump",  name: "ركود",    rentMult: 0.75, priceMult: 0.85, icon: "▼" },
    { id: "calm",   name: "استقرار", rentMult: 1,    priceMult: 1,    icon: "●" },
    { id: "growth", name: "نمو",     rentMult: 1.15, priceMult: 1.1,  icon: "▲" },
    { id: "boom",   name: "ازدهار",  rentMult: 1.35, priceMult: 1.25, icon: "★" }
  ];
  /* مصفوفة انتقال [من][إلى] */
  var MARKET_NEXT = [
    [0.35, 0.45, 0.18, 0.02],
    [0.18, 0.5, 0.27, 0.05],
    [0.08, 0.32, 0.42, 0.18],
    [0.12, 0.33, 0.35, 0.2]
  ];

  /* بطاقات أحداث السوق — أصلية، بعضها خيار بين بديلين (قرار لا حظ فقط).
   * effect.kind: money | perAsset | zoneBoost | moveTo | discount | choice */
  var EVENTS = [
    { id: "ev-season", text: "موسم الرياض ازدحم: إيجاراتك ترتفع هذا الدور.", effect: { kind: "money", amount: 90 } },
    { id: "ev-metro", text: "افتتاح خط مترو جديد رفع قيمة الأحياء القريبة: اقبض ٤٠ عن كل حي تملكه.", effect: { kind: "perAsset", amount: 40 } },
    { id: "ev-maint", text: "صيانة طارئة في مبانيك: ادفع ٣٠ عن كل مستوى تطوير.", effect: { kind: "perLevel", amount: -30 } },
    { id: "ev-grant", text: "منحة تطوير من المجلس: خصم ٣٠٪ على تطويرك القادم.", effect: { kind: "discount", rate: 0.3 } },
    { id: "ev-offer", text: "مستثمر يعرض شراء أغلى أصولك نقدًا فورًا بسعر السوق.", effect: { kind: "choice", a: { label: "بع أغلى أصل بسعر السوق", kind: "sellBest" }, b: { label: "ارفض واقبض ٥٠ تعويض تفاوض", kind: "money", amount: 50 } } },
    { id: "ev-loan", text: "عرض تمويل سريع بلا فائدة هذه الجولة.", effect: { kind: "choice", a: { label: "خذ ٢٥٠ تمويلًا بلا فائدة", kind: "freeLoan", amount: 250 }, b: { label: "لا أحتاجه: اقبض ٤٠", kind: "money", amount: 40 } } },
    { id: "ev-festival", text: "مهرجان في حيّك الأغلى: اقبض إيجارًا مضاعفًا عنه فورًا.", effect: { kind: "bestRent" } },
    { id: "ev-fees", text: "رسوم تسجيل وتوثيق مستحقة: ادفع ٧٠.", effect: { kind: "money", amount: -70 } },
    { id: "ev-partner", text: "شريك يدخل معك في صفقة: اقبض ١٢٠ ألف دفعة شراكة فورية.", effect: { kind: "money", amount: 120 } },
    { id: "ev-move", text: "صفقة تناديك شمالًا: تقدّم إلى الملقا وادفع أو اقبض كالمعتاد.", effect: { kind: "moveTo", tile: 30 } },
    { id: "ev-home", text: "ارجع إلى باب الرياض واقبض راتبك وعوائدك.", effect: { kind: "moveTo", tile: 0 } },
    { id: "ev-inspect", text: "تفتيش سلامة: ادفع ٢٥ عن كل حي مطوّر، أو جمّد تطويرك دورًا.", effect: { kind: "choice", a: { label: "ادفع رسوم التفتيش", kind: "perLevel", amount: -25 }, b: { label: "جمّد التطوير دورًا وادفع ٢٠", kind: "freeze", amount: -20 } } },
    { id: "ev-auction", text: "حراج خاص: السوق يعرض أصلًا غير مملوك للمزاد الآن.", effect: { kind: "auctionRandom" } },
    { id: "ev-refund", text: "استرداد رسوم دفعتها مرتين: اقبض ٨٠.", effect: { kind: "money", amount: 80 } },
    { id: "ev-tenant", text: "مستأجر كبير وقّع عقدًا طويلًا: اقبض ١٥٠.", effect: { kind: "money", amount: 150 } },
    { id: "ev-costs", text: "ارتفعت كلفة مواد البناء: تطويرك القادم أغلى ٢٥٪.", effect: { kind: "discount", rate: -0.25 } }
  ];

  var TOKENS = [
    { id: "dallah", name: "دلة", icon: "🫖" },
    { id: "camel", name: "جمل", icon: "🐪" },
    { id: "falcon", name: "صقر", icon: "🦅" },
    { id: "tower", name: "برج", icon: "🗼" },
    { id: "dhow", name: "سفينة شراعية", icon: "⛵" },
    { id: "car", name: "سيارة", icon: "🚙" },
    { id: "palm", name: "نخلة", icon: "🌴" },
    { id: "mabkhara", name: "مبخرة", icon: "🪔" }
  ];
  var AI_NAMES = ["الكمبيوتر فهد", "الكمبيوتر نورة", "الكمبيوتر سلطان", "الكمبيوتر ريم",
                  "الكمبيوتر خالد", "الكمبيوتر لمى", "الكمبيوتر فيصل", "الكمبيوتر سارة"];
  /* شخصيات/استراتيجيات الذكاء: كل مقعد كمبيوتر يلعب بأسلوب مختلف وقوي. */
  var AI_PROFILES = [
    { id: "developer", name: "المطوّر", desc: "يبني عميقًا ويطارد العائد" },
    { id: "collector", name: "الجامع", desc: "يجمع الجهات ويمنع خصومه" },
    { id: "liquidity", name: "الحذر", desc: "سيولة عالية وصفقات محسوبة" },
    { id: "speculator", name: "المضارب", desc: "يشتري الرخيص في الركود ويزايد بجرأة" },
    { id: "balanced", name: "المتوازن", desc: "يوازن بين النمو والسيولة" }
  ];

  /* أنماط اللعب: سريع ١٥–٢٠د، متوسط ٣٠–٤٥د، طويل آخر باقٍ، جولات/وقت مخصص. */
  var MODES = {
    quick:  { name: "سريع", desc: "٨ جولات · ١٥–٢٠ دقيقة لأربعة (أطول مع العدد)", rounds: 8, cash: 1050, salary: 190 },
    medium: { name: "متوسط", desc: "١٤ جولة · ٣٠–٤٥ دقيقة لأربعة (أطول مع العدد)", rounds: 14, cash: 1250, salary: 200 },
    long:   { name: "طويل", desc: "آخر باقٍ بلا إقصاء مبكر — تعثر وإعادة هيكلة", rounds: 0, cash: 1400, salary: 210 },
    rounds: { name: "جولات", desc: "عدد جولات تختارونه", rounds: 10, cash: 1200, salary: 200 },
    time:   { name: "بالوقت", desc: "ينتهي بعد وقت تختارونه وإكمال الجولة", rounds: 0, cash: 1200, salary: 200 }
  };

  /* تعويض مقعد معلن لمعادلة أفضلية الأول + تدوير بادئ الجولة في المحرك. */
  function startingCash(mode, n, seat) {
    var base = (MODES[mode] || MODES.medium).cash;
    if (n >= 7) base -= 150; else if (n >= 5) base -= 75;
    var step = n === 2 ? 0 : n === 3 ? -12 : n === 4 ? 5 : n === 5 ? 10 : n === 6 ? 18 : 20; /* معايرة محاكاة 25: ندرة الأصول عند ٧–٨ تقلب الأفضلية للأوائل */
    return base + step * (seat || 0);
  }

  var api = {
    ZONES: ZONES, LEVELS: LEVELS, TILES: TILES, MARKET: MARKET, MARKET_NEXT: MARKET_NEXT,
    EVENTS: EVENTS, TOKENS: TOKENS, AI_NAMES: AI_NAMES, AI_PROFILES: AI_PROFILES, MODES: MODES,
    startingCash: startingCash,
    UPKEEP_RATE: UPKEEP_RATE, YIELD_RATE: YIELD_RATE, BASE_RENT_RATE: BASE_RENT_RATE,
    METRO_RENT: [0, 45, 110, 220], /* حسب عدد المحطات المملوكة */
    CURRENCY: "ألف ريال"
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MONOPOLY_DATA = api;
})(typeof window === "object" ? window : globalThis);
