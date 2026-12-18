set -e
enc(){ ffmpeg -v error -y -i "src/$1.mp3" -t $3 -af "afade=t=in:d=1.5,afade=t=out:st=$(( $3 - 4 )):d=4" -ac 1 -ar 32000 -b:a 56k "$2.mp3"; }
enc "Dreamer" cozy 150
enc "Meditation Impromptu 02" night 150
enc "Funkorama" bar 120
enc "Celtic Impulse" faire 150
enc "Volatile Reaction" storm 120
enc "Canon in D Major" wedding 160
enc "Jingle Bells Calm" xmas 140
