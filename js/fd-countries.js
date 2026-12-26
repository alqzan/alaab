/* «سفرة حول العالم» — الدول: رمز ISO · الاسم العربي · الإحداثيات التقريبية لوسط الدولة (للمسافة والاتجاه) · القارة · المنطقة · أسماء بديلة للبحث.
   الإحداثيات تقريبية بالقصد (مركز جغرافي/سكاني)، والمسافة تنحسب بالدائرة الكبرى. */
(function () {
  "use strict";
  var A = "آسيا", E = "أوروبا", F = "أفريقيا", N = "أمريكا الشمالية", S = "أمريكا الجنوبية", O = "أوقيانوسيا";
  var AP = "شبه الجزيرة العربية", LV = "بلاد الشام والعراق", NA = "شمال أفريقيا", WA = "غرب آسيا", CA = "القوقاز", CE = "آسيا الوسطى", SA = "جنوب آسيا", EA = "شرق آسيا", SE = "جنوب شرق آسيا",
    WE = "غرب أوروبا", SO = "جنوب أوروبا", EE = "شرق أوروبا", NE = "شمال أوروبا", AF = "أفريقيا جنوب الصحراء", NM = "أمريكا الشمالية", CM = "أمريكا الوسطى والكاريبي", SM = "أمريكا الجنوبية", OC = "أوقيانوسيا";
  var L = [
    ["SA", "السعودية", 24.0, 45.0, A, AP, "المملكة العربية السعودية|saudi|ksa|سعودية"], ["AE", "الإمارات", 24.0, 54.0, A, AP, "الامارات|uae|emirates|دبي|ابوظبي"], ["KW", "الكويت", 29.3, 47.6, A, AP, "kuwait"],
    ["BH", "البحرين", 26.0, 50.55, A, AP, "bahrain"], ["QA", "قطر", 25.3, 51.2, A, AP, "qatar"], ["OM", "عُمان", 21.0, 57.0, A, AP, "oman|سلطنة عمان"], ["YE", "اليمن", 15.5, 47.5, A, AP, "yemen|يمني"],
    ["IQ", "العراق", 33.0, 44.0, A, LV, "iraq"], ["SY", "سوريا", 35.0, 38.5, A, LV, "syria|سورية"], ["LB", "لبنان", 33.9, 35.9, A, LV, "lebanon"], ["JO", "الأردن", 31.0, 36.5, A, LV, "jordan|الاردن|عمان"], ["PS", "فلسطين", 31.9, 35.2, A, LV, "palestine"],
    ["EG", "مصر", 26.5, 30.0, F, NA, "egypt"], ["MA", "المغرب", 31.8, -7.1, F, NA, "morocco"], ["DZ", "الجزائر", 28.0, 2.6, F, NA, "algeria"], ["TN", "تونس", 34.0, 9.5, F, NA, "tunisia"], ["LY", "ليبيا", 27.0, 17.0, F, NA, "libya"], ["SD", "السودان", 15.5, 30.0, F, NA, "sudan"],
    ["TR", "تركيا", 39.0, 35.0, A, WA, "turkey|turkiye|تركية"], ["IR", "إيران", 32.0, 53.0, A, WA, "ايران|iran|persia|فارس"], ["GE", "جورجيا", 42.0, 43.5, A, CA, "georgia"], ["AM", "أرمينيا", 40.2, 45.0, A, CA, "ارمينيا|armenia"], ["AZ", "أذربيجان", 40.3, 47.7, A, CA, "اذربيجان|azerbaijan"],
    ["KZ", "كازاخستان", 48.0, 67.0, A, CE, "kazakhstan"], ["UZ", "أوزبكستان", 41.4, 64.6, A, CE, "uzbekistan|اوزبكستان"], ["AF", "أفغانستان", 33.9, 67.7, A, SA, "افغانستان|afghanistan"],
    ["IN", "الهند", 22.0, 79.0, A, SA, "india"], ["PK", "باكستان", 30.0, 70.0, A, SA, "pakistan"], ["BD", "بنغلاديش", 23.7, 90.3, A, SA, "bangladesh"], ["LK", "سريلانكا", 7.8, 80.7, A, SA, "sri lanka|srilanka"], ["NP", "نيبال", 28.4, 84.1, A, SA, "nepal"],
    ["CN", "الصين", 35.0, 103.0, A, EA, "china"], ["JP", "اليابان", 36.5, 138.0, A, EA, "japan"], ["KR", "كوريا الجنوبية", 36.5, 127.8, A, EA, "كوريا|korea|south korea"], ["TW", "تايوان", 23.7, 121.0, A, EA, "taiwan"], ["MN", "منغوليا", 46.8, 103.0, A, EA, "mongolia"],
    ["TH", "تايلاند", 15.0, 101.0, A, SE, "thailand|تايلند"], ["VN", "فيتنام", 16.0, 107.0, A, SE, "vietnam"], ["ID", "إندونيسيا", -2.5, 118.0, A, SE, "اندونيسيا|indonesia"], ["MY", "ماليزيا", 4.2, 102.0, A, SE, "malaysia"], ["SG", "سنغافورة", 1.35, 103.8, A, SE, "singapore"],
    ["PH", "الفلبين", 12.9, 122.0, A, SE, "philippines"], ["MM", "ميانمار", 21.0, 96.0, A, SE, "myanmar|burma|بورما"], ["KH", "كمبوديا", 12.6, 104.9, A, SE, "cambodia"], ["LA", "لاوس", 18.2, 103.9, A, SE, "laos"],
    ["IT", "إيطاليا", 42.8, 12.5, E, SO, "ايطاليا|italy"], ["FR", "فرنسا", 46.6, 2.4, E, WE, "france"], ["ES", "إسبانيا", 40.2, -3.7, E, SO, "اسبانيا|spain"], ["PT", "البرتغال", 39.6, -8.0, E, SO, "portugal"], ["GR", "اليونان", 39.0, 22.0, E, SO, "greece"],
    ["DE", "ألمانيا", 51.0, 10.3, E, WE, "المانيا|germany"], ["AT", "النمسا", 47.6, 14.1, E, WE, "austria"], ["CH", "سويسرا", 46.8, 8.2, E, WE, "switzerland"], ["BE", "بلجيكا", 50.6, 4.7, E, WE, "belgium"], ["NL", "هولندا", 52.2, 5.5, E, WE, "netherlands|holland"],
    ["GB", "بريطانيا", 54.0, -2.5, E, WE, "المملكة المتحدة|انجلترا|إنجلترا|uk|england|britain"], ["IE", "أيرلندا", 53.2, -8.0, E, WE, "ايرلندا|ireland"], ["PL", "بولندا", 52.0, 19.4, E, EE, "poland"], ["CZ", "التشيك", 49.8, 15.5, E, EE, "czech|تشيكيا"],
    ["HU", "المجر", 47.2, 19.5, E, EE, "hungary|هنغاريا"], ["RO", "رومانيا", 45.9, 25.0, E, EE, "romania"], ["BG", "بلغاريا", 42.7, 25.5, E, EE, "bulgaria"], ["UA", "أوكرانيا", 49.0, 32.0, E, EE, "اوكرانيا|ukraine"], ["RU", "روسيا", 56.0, 40.0, E, EE, "russia"],
    ["RS", "صربيا", 44.0, 21.0, E, SO, "serbia"], ["HR", "كرواتيا", 45.1, 15.2, E, SO, "croatia"], ["BA", "البوسنة والهرسك", 44.0, 17.8, E, SO, "البوسنة|bosnia"], ["SE", "السويد", 62.0, 15.0, E, NE, "sweden"], ["NO", "النرويج", 61.0, 9.0, E, NE, "norway"],
    ["DK", "الدنمارك", 56.0, 10.0, E, NE, "denmark"], ["FI", "فنلندا", 64.0, 26.0, E, NE, "finland"], ["EE", "إستونيا", 58.7, 25.5, E, NE, "estonia|استونيا"], ["IS", "آيسلندا", 64.8, -18.5, E, NE, "ايسلندا|iceland"],
    ["ET", "إثيوبيا", 9.0, 39.5, F, AF, "اثيوبيا|ethiopia"], ["ER", "إريتريا", 15.2, 39.8, F, AF, "اريتريا|eritrea"], ["KE", "كينيا", -0.0, 37.9, F, AF, "kenya"], ["TZ", "تنزانيا", -6.4, 34.9, F, AF, "tanzania"], ["UG", "أوغندا", 1.4, 32.3, F, AF, "اوغندا|uganda"],
    ["SO", "الصومال", 5.0, 46.0, F, AF, "somalia"], ["NG", "نيجيريا", 9.1, 8.7, F, AF, "nigeria"], ["GH", "غانا", 7.9, -1.0, F, AF, "ghana"], ["SN", "السنغال", 14.5, -14.5, F, AF, "senegal"], ["CI", "ساحل العاج", 7.5, -5.5, F, AF, "ivory coast|كوت ديفوار"],
    ["ZA", "جنوب أفريقيا", -29.0, 24.0, F, AF, "جنوب افريقيا|south africa"], ["MG", "مدغشقر", -19.0, 46.8, F, AF, "madagascar"], ["MZ", "موزمبيق", -18.7, 35.5, F, AF, "mozambique"],
    ["US", "الولايات المتحدة", 39.8, -98.6, N, NM, "امريكا|أمريكا|usa|america|us"], ["CA", "كندا", 56.0, -106.0, N, NM, "canada"], ["MX", "المكسيك", 23.6, -102.5, N, NM, "mexico"],
    ["CU", "كوبا", 21.5, -79.5, N, CM, "cuba"], ["JM", "جامايكا", 18.1, -77.3, N, CM, "jamaica"], ["DO", "الدومينيكان", 18.9, -70.2, N, CM, "dominican|جمهورية الدومينيكان"], ["HT", "هايتي", 19.0, -72.4, N, CM, "haiti"], ["GT", "غواتيمالا", 15.5, -90.3, N, CM, "guatemala"], ["PA", "بنما", 8.5, -80.0, N, CM, "panama"], ["CR", "كوستاريكا", 9.9, -84.2, N, CM, "costa rica"],
    ["BR", "البرازيل", -10.0, -52.0, S, SM, "brazil"], ["AR", "الأرجنتين", -34.0, -64.0, S, SM, "الارجنتين|argentina"], ["PE", "بيرو", -9.2, -75.0, S, SM, "peru"], ["CO", "كولومبيا", 4.6, -74.1, S, SM, "colombia"], ["VE", "فنزويلا", 7.0, -66.0, S, SM, "venezuela"],
    ["CL", "تشيلي", -30.0, -71.0, S, SM, "chile"], ["BO", "بوليفيا", -16.7, -64.7, S, SM, "bolivia"], ["EC", "الإكوادور", -1.4, -78.4, S, SM, "الاكوادور|ecuador"], ["UY", "الأوروغواي", -32.8, -56.0, S, SM, "اوروغواي|uruguay"], ["PY", "باراغواي", -23.4, -58.4, S, SM, "paraguay"],
    ["AU", "أستراليا", -25.0, 134.0, O, OC, "استراليا|australia"], ["NZ", "نيوزيلندا", -41.0, 172.5, O, OC, "نيوزلندا|new zealand"], ["FJ", "فيجي", -17.7, 178.0, O, OC, "fiji"], ["PG", "بابوا غينيا الجديدة", -6.3, 143.9, O, OC, "papua"]
  ];
  /* إضافة 1.26: ٧٣ دولة (لـ«وين حنا؟» — تكمّل ١٨٣). المراكز تقريبية بالقصد */
  L = L.concat([
    ["AL", "ألبانيا", 41.1, 20.0, E, SO, "albania"], ["AD", "أندورا", 42.5, 1.6, E, SO, "andorra"], ["BY", "بيلاروسيا", 53.7, 28.0, E, EE, "belarus|روسيا البيضاء"], ["CY", "قبرص", 35.0, 33.2, E, SO, "cyprus"],
    ["LV", "لاتفيا", 56.9, 24.6, E, NE, "latvia"], ["LT", "ليتوانيا", 55.3, 23.9, E, NE, "lithuania"], ["LU", "لوكسمبورغ", 49.8, 6.1, E, WE, "luxembourg|لوكسمبرغ"], ["MT", "مالطا", 35.9, 14.4, E, SO, "malta"],
    ["MD", "مولدوفا", 47.2, 28.5, E, EE, "moldova"], ["ME", "الجبل الأسود", 42.8, 19.2, E, SO, "montenegro"], ["MK", "مقدونيا الشمالية", 41.6, 21.7, E, SO, "north macedonia|macedonia|مقدونيا"], ["SK", "سلوفاكيا", 48.7, 19.5, E, EE, "slovakia"],
    ["SI", "سلوفينيا", 46.1, 14.8, E, SO, "slovenia"], ["MC", "موناكو", 43.74, 7.42, E, WE, "monaco"],
    ["BT", "بوتان", 27.4, 90.4, A, SA, "bhutan"], ["BN", "بروناي", 4.5, 114.7, A, SE, "brunei"], ["TL", "تيمور الشرقية", -8.8, 125.9, A, SE, "timor-leste|east timor"], ["KG", "قيرغيزستان", 41.5, 74.6, A, CE, "kyrgyzstan|قرغيزستان"],
    ["TJ", "طاجيكستان", 38.9, 71.0, A, CE, "tajikistan"], ["TM", "تركمانستان", 39.0, 59.6, A, CE, "turkmenistan"], ["KP", "كوريا الشمالية", 40.3, 127.2, A, EA, "north korea|dem. rep. korea"], ["MV", "المالديف", 3.2, 73.2, A, SA, "maldives|جزر المالديف"],
    ["AO", "أنغولا", -12.3, 17.5, F, AF, "angola"], ["BJ", "بنين", 9.3, 2.3, F, AF, "benin"], ["BW", "بوتسوانا", -22.3, 24.7, F, AF, "botswana"], ["BF", "بوركينا فاسو", 12.3, -1.6, F, AF, "burkina faso"],
    ["BI", "بوروندي", -3.4, 29.9, F, AF, "burundi"], ["CM", "الكاميرون", 5.7, 12.7, F, AF, "cameroon"], ["CV", "الرأس الأخضر", 16.0, -24.0, F, AF, "cabo verde|cape verde"], ["CF", "أفريقيا الوسطى", 6.6, 20.9, F, AF, "central african rep.|central african republic"],
    ["TD", "تشاد", 15.5, 18.7, F, AF, "chad"], ["KM", "جزر القمر", -11.9, 43.3, F, AF, "comoros"], ["CG", "الكونغو", -0.7, 15.2, F, AF, "congo|brazzaville"], ["CD", "الكونغو الديمقراطية", -2.9, 23.7, F, AF, "dem. rep. congo|drc|kinshasa"],
    ["DJ", "جيبوتي", 11.8, 42.6, F, AF, "djibouti"], ["GQ", "غينيا الاستوائية", 1.7, 10.5, F, AF, "eq. guinea|equatorial guinea"], ["SZ", "إسواتيني", -26.5, 31.5, F, AF, "eswatini|swaziland|سوازيلاند"], ["GA", "الغابون", -0.8, 11.6, F, AF, "gabon"],
    ["GM", "غامبيا", 13.4, -15.4, F, AF, "gambia"], ["GN", "غينيا", 10.9, -10.9, F, AF, "guinea"], ["GW", "غينيا بيساو", 12.0, -15.0, F, AF, "guinea-bissau"], ["LS", "ليسوتو", -29.6, 28.2, F, AF, "lesotho"],
    ["LR", "ليبيريا", 6.4, -9.4, F, AF, "liberia"], ["MW", "مالاوي", -13.3, 34.3, F, AF, "malawi"], ["ML", "مالي", 17.6, -4.0, F, AF, "mali"], ["MR", "موريتانيا", 20.3, -10.3, F, NA, "mauritania"],
    ["MU", "موريشيوس", -20.3, 57.6, F, AF, "mauritius"], ["NA", "ناميبيا", -22.6, 17.1, F, AF, "namibia"], ["NE", "النيجر", 17.6, 8.1, F, AF, "niger"], ["RW", "رواندا", -1.9, 29.9, F, AF, "rwanda"],
    ["ST", "ساو تومي وبرينسيبي", 0.2, 6.6, F, AF, "sao tome and principe|são tomé and principe"], ["SC", "سيشل", -4.7, 55.5, F, AF, "seychelles"], ["SL", "سيراليون", 8.5, -11.8, F, AF, "sierra leone"], ["SS", "جنوب السودان", 7.3, 30.0, F, AF, "s. sudan|south sudan"],
    ["TG", "توغو", 8.6, 0.8, F, AF, "togo"], ["ZM", "زامبيا", -13.1, 27.8, F, AF, "zambia"], ["ZW", "زيمبابوي", -19.0, 29.2, F, AF, "zimbabwe"],
    ["BS", "الباهاماس", 25.0, -77.4, N, CM, "bahamas"], ["BB", "بربادوس", 13.2, -59.5, N, CM, "barbados"], ["BZ", "بليز", 17.2, -88.7, N, CM, "belize"], ["HN", "هندوراس", 14.8, -86.6, N, CM, "honduras"],
    ["NI", "نيكاراغوا", 12.9, -85.2, N, CM, "nicaragua"], ["SV", "السلفادور", 13.8, -88.9, N, CM, "el salvador"], ["TT", "ترينيداد وتوباغو", 10.7, -61.2, N, CM, "trinidad and tobago|trinidad"], ["LC", "سانت لوسيا", 13.9, -61.0, N, CM, "saint lucia|st lucia"],
    ["GY", "غيانا", 4.9, -58.9, S, SM, "guyana"], ["SR", "سورينام", 4.0, -56.0, S, SM, "suriname"],
    ["SB", "جزر سليمان", -9.6, 160.2, O, OC, "solomon islands|solomon is."], ["VU", "فانواتو", -16.0, 167.0, O, OC, "vanuatu"], ["WS", "ساموا", -13.6, -172.4, O, OC, "samoa"], ["TO", "تونغا", -21.2, -175.2, O, OC, "tonga"]
  ]);
  var M = {}, ORD = [];
  L.forEach(function (c) { M[c[0]] = { c: c[0], n: c[1], lat: c[2], lon: c[3], cont: c[4], reg: c[5], al: c[6] ? c[6].toLowerCase().split("|") : [] }; ORD.push(c[0]); });
  window.FD_COUNTRIES = M; window.FD_CORDER = ORD;
  function flag(c) { return String.fromCodePoint(0x1F1E6 + c.charCodeAt(0) - 65, 0x1F1E6 + c.charCodeAt(1) - 65); }
  function norm(s) { return String(s || "").toLowerCase().replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/\s+/g, " ").trim(); }
  /* مسافة الدائرة الكبرى (كم) واتجاه البوصلة من أ إلى ب (درجات، 0 = شمال) */
  function dist(a, b) {
    var R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r, h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
  }
  function bearing(a, b) {
    var r = Math.PI / 180, y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r), x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
    return (Math.atan2(y, x) / r + 360) % 360;
  }
  var DIRS = [["شمال", "⬆️"], ["شمال شرق", "↗️"], ["شرق", "➡️"], ["جنوب شرق", "↘️"], ["جنوب", "⬇️"], ["جنوب غرب", "↙️"], ["غرب", "⬅️"], ["شمال غرب", "↖️"]];
  function dir(deg) { return DIRS[Math.round(deg / 45) % 8]; }
  /* بحث: يرجّع رموز الدول المطابقة (يبدأ بالاسم ثم يحتوي، ثم الأسماء البديلة) */
  function search(q) {
    var s = norm(q); if (!s) return ORD.slice();
    var a = [], b = [];
    ORD.forEach(function (k) { var c = M[k], n = norm(c.n); if (n.indexOf(s) === 0) a.push(k); else if (n.indexOf(s) >= 0 || c.al.some(function (x) { return norm(x).indexOf(s) >= 0; })) b.push(k); });
    return a.concat(b);
  }
  window.FD_GEO = { flag: flag, norm: norm, dist: dist, bearing: bearing, dir: dir, search: search };
})();
