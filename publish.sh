#!/bin/sh
# قبل كل نشر: شغّل ./publish.sh — بيحدّث رقم نسخة الكاش بالتاريخ والوقت (القاهرة)
# على style.css وconfig.js وdata.js وapp.js في index.html، فالموبايلات تجيب النسخة الجديدة.
set -e
cd "$(dirname "$0")"
V=$(TZ=Africa/Cairo date +%Y%m%d%H%M)
# لو النشر في نفس الدقيقة، زوّد ثواني عشان الرقم يختلف دايماً
OLD=$(grep -o 'app\.js?v=[^"]*' index.html | head -1 | sed 's/.*v=//')
if [ "$OLD" = "$V" ]; then V="${V}$(TZ=Africa/Cairo date +%S)"; fi
sed -i -E "s/(style\.css|config\.js|data\.js|app\.js)\?v=[^\"]*/\1?v=$V/g" index.html
echo "cache version: $V"
grep -oE '(style\.css|config\.js|data\.js|app\.js)\?v=[^"]*' index.html
# فحص: الأربعة بنفس الرقم
N=$(grep -oE '\?v=[^"]*' index.html | sort -u | wc -l)
[ "$N" = "1" ] || { echo "ERROR: version mismatch"; exit 1; }
echo "OK: كل الملفات برقم نسخة واحد جديد. انشر دلوقتي (push) واتأكد لايف."
