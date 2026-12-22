#!/usr/bin/env bash
# Generate ElevenLabs alternatives for every sound event the site plays.
# One line per event: name | duration | prompt. Output: Sounds/elevenlabs/<name>_1..3.mp3
#   bash tools/sfx-batch.sh            # all events, skip ones already made
#   bash tools/sfx-batch.sh select     # just one event (add --force via FORCE=1)
cd "$(dirname "$0")/.." || exit 1
ONLY="$1"
EXTRA=()
[ "$FORCE" = 1 ] && EXTRA+=(--force)

while IFS='|' read -r name dur prompt; do
    [ -z "$name" ] && continue
    [ -n "$ONLY" ] && [ "$ONLY" != "$name" ] && continue
    if [ -z "$FORCE" ] && [ -f "Sounds/elevenlabs/${name}_1.mp3" ]; then echo "skip $name (exists)"; continue; fi
    echo "== $name"
    node tools/sfx.mjs "$prompt" --name "$name" --duration "$dur" --influence 0.5 \
        --variants 3 --out Sounds/elevenlabs "${EXTRA[@]}" || echo "!! $name failed"
done <<'EOF'
hover|0.5|very short subtle soft UI hover tick, light airy blip, modern game menu, no reverb
select|0.5|short crisp satisfying button press click, modern game menu select, clean and tight
call|0.8|bright clean bingo number call ding, short pleasant bell chime, game show, friendly
first-rekke|3|single deep metal gong hit announcing the start of a new bingo round, warm long ringing tail
switch|0.6|quick soft whoosh swipe transition between menu tabs, modern and smooth
confirm|0.7|positive confirm sound, two rising soft chime notes, success, clean modern UI
cancel|0.5|short soft cancel back sound, gentle descending blip, modern game menu
close|0.5|small soft pop closing a panel, subtle UI deselect, gentle
reset|0.8|board reset sound, quick descending sweep ending in a soft thud, game UI
reset-hard|1.2|heavy full reset, deep descending whoosh into a low boom, dramatic but short
one-away|2|happy bright short fanfare, rising bell arpeggio ending in a ringing ding, game show excitement, someone is one number from bingo
overtime|2|overtime tension sting, rising suspense swell with ticking clock ending in a dramatic hit, game show
EOF
