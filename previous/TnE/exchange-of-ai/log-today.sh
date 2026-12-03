#!/usr/bin/env bash
# T&E founder log — stamps today's entry at the top of the log and opens the file.
# Usage:  ./log-today.sh
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG="$DIR/founder-log.md"
TODAY="$(date +%Y-%m-%d)"
DAY="$(date +%a)"
IS_FRIDAY=0
[ "$(date +%u)" = "5" ] && IS_FRIDAY=1

if [ ! -f "$LOG" ]; then
  echo "founder-log.md bulunamadı: $LOG" >&2
  exit 1
fi

if grep -q "^### ${TODAY}" "$LOG"; then
  echo "Bugünün girdisi zaten var — açıyorum."
else
  TMP="$(mktemp)"
  awk -v today="$TODAY" -v day="$DAY" -v fri="$IS_FRIDAY" '
    { print }
    /^<!-- NEW ENTRIES BELOW -->$/ && !stamped {
      print ""
      print "### " today " " day
      print ""
      print "**Söylenen —** "
      print "**Şaşırtan —** "
      print "**Yanıldığım —** "
      print "**Sayı —** "
      print "**Kim —** "
      if (fri == 1) {
        print ""
        print "**Hafta · inancım değişti —** "
        print "**Hafta · en iyi cümle —** "
        print "**Hafta · farklı yapardım —** "
      }
      stamped = 1
    }
  ' "$LOG" > "$TMP" && mv "$TMP" "$LOG"
  echo "${TODAY} eklendi."
fi

if [ -n "${EDITOR:-}" ]; then
  "$EDITOR" "$LOG"
else
  open "$LOG"
fi
