#!/bin/bash
# بوابة تكامل 2.12 التسلسلية (20): كل جناح بسجل ورمز خروج، متابعة بعد الفشل.
cd ~/workspace/projects/alaab || exit 2
EV=docs/v212/raw/20-evidence
export JSDOM_PATH=$HOME/workspace/.v21107/jsdom-env/node_modules/jsdom
export NODE_PATH=$PWD/.pw/node_modules
export JROOT=$PWD
mkdir -p $EV/logs ~/workspace/.v21220/tmp
export TMPDIR=$HOME/workspace/.v21220/tmp
SUM=$EV/gate-summary.tsv
: > $SUM
run() { # name timeout cmd...
  local name=$1 tmo=$2; shift 2
  echo "=== $name $(date +%T) :: $*"
  local t0=$(date +%s)
  timeout "$tmo" "$@" > $EV/logs/$name.log 2>&1
  local ec=$? dt=$(( $(date +%s) - t0 ))
  echo "$name exit=$ec secs=$dt"
  printf "%s\t%s\t%s\t%s\n" "$name" "$ec" "$dt" "$*" >> $SUM
}
# 1) بوابة حاسمة: util + tier A (تسلسلي داخل run-suites نفسه)
run tier-util 600 node tools/run-suites.js --tier util --json-out $EV/tier-util.json
run tier-A 1800 node tools/run-suites.js --tier A --json-out $EV/tier-A.json
# 2) أجنحة 2.12 الخاصة + couplies content المصلح + خادم الغرف
run v212-couples-content 300 node jerboa/suites/v208-couples-content.js
run v212-09-couples 900 node docs/v212/09-couples.test.js
run v212-14-tech 900 node docs/v212/14-tech.test.js
run v212-08-audit 300 node docs/v212/08-audit.js
run v212-08-blind 900 node docs/v212/08-blind.js
run v212-08-engine-blind 900 node docs/v212/08-engine-blind.js
run v212-10-audit 300 node docs/v212/10-audit.js
run v212-16b-fixes 600 node docs/v212/raw/16b-fixes.mjs
run backend-rooms-test 300 node --test backend/cloudflare/test/room-core.test.mjs backend/cloudflare/test/worker.test.mjs
run v212-extract 300 node docs/v212/tools/extract.js
# 3) كل لعبة حتى نهاية قدر ممكن: سائق flow + شاشات/ريموت/غرف/متصفحات
run flow 2400 node jerboa/suites/v211-07-full.js --phase=flow --steps=170 --json=$EV/flow.json
run screens 1800 node jerboa/suites/v211-07-full.js --phase=screens --json=$EV/screens.json
run remote 1200 node jerboa/suites/v211-07-full.js --phase=remote --json=$EV/remote.json
run rooms-phase 900 node jerboa/suites/v211-07-full.js --phase=rooms --json=$EV/rooms.json
run browsers 300 node jerboa/suites/v211-07-full.js --phase=browsers --json=$EV/browsers.json
# 4) أجنحة مصفوفة متخصصة (مؤقت/تعادل/صفر/إعادة/مزدوج/غرف/ريموت)
for s in v208-matrix-correct-tie v208-matrix-gaps v208-timer-skip-single v208-timer-skip-host v208-timer-skip-makrak v208-doubleclick-general rooms-disconnect rooms-adversarial rooms-qr-fixes nav-remote remote-focus remote-traps; do
  run $s 900 node jerboa/suites/$s.js
done
run diversity 900 node docs/v210/06-diversity.test.js
# 5) لعب كامل متخصص حتى نهاية
for s in monopoly-ui mafia-5 makrak-match seenjeem-e2e suwar-e2e shafra-game newgames-aql newgames-hint1 newgames-drawchain newgames-wave v208-bara-19 v208-wsh-61 v208-mafia-63 rooms-sim; do
  run full-$s 900 node jerboa/suites/$s.js
done
echo ALLDONE
cat $SUM
