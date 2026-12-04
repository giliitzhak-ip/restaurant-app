#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js לא מותקן. נפתח את nodejs.org — יש להתקין גרסת LTS ולהפעיל שוב."
  open https://nodejs.org
  read -n 1 -s -r -p "לחצו על מקש כלשהו לסגירה"
  exit 1
fi
echo "גרסת Node: $(node -v)"
export ADMIN_PASSWORD="${ADMIN_PASSWORD:-1234}"
echo "חנות: http://localhost:3100   ניהול: http://localhost:3100/admin  (סיסמה: $ADMIN_PASSWORD)"
echo "לעצירה: Ctrl+C או סגירת החלון"
(sleep 3 && open http://localhost:3100) &
node --no-warnings=ExperimentalWarning server.js
