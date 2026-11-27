#!/bin/sh
# Rebuilds every painting in public/art/ from source. Run from the project root:  sh art/render.sh
# You only need this to change the artwork; the finished images are already in public/art/.
# Needs a C++ compiler (g++ or clang++) and Python 3 with numpy, Pillow and opencv-python.
# Used on Linux; not tried on macOS or Windows.
set -e
PY=${PYTHON:-python3}
CXX=${CXX:-g++}
OUT=art/.renders
mkdir -p "$OUT"

echo "Compiling the sculptor..."
"$CXX" -O3 -march=native -ffast-math -pthread art/sculpt.cpp -o "$OUT/sculpt"

# the Athena panel, flattened to raw pixels, is painted onto the amphora
"$PY" -c "from PIL import Image; im=Image.open('art/source/pantheon/athena.webp').convert('RGB'); w,h=im.size; m=int(w*0.09); open('$OUT/vase.rgb','wb').write(im.crop((m,m,w-m,h-m)).resize((512,512),Image.LANCZOS).tobytes())"

# scene width height
for job in "head 1200 1500" "helmet 900 900" "column 700 900" "drum 600 520" "wreath 800 800" \
           "temple 1200 620" "ship 1100 720" "apples 1300 950" "hydra 1000 1000"; do
  set -- $job
  echo "Rendering $1..."
  "$OUT/sculpt" "$1" "$2" "$3" 2 "$OUT/$1.raw"
done
echo "Rendering amphora..."
"$OUT/sculpt" amphora 800 1000 2 "$OUT/amphora.raw" "$OUT/vase.rgb" 512

echo "Painting..."
"$PY" art/paint.py "$OUT" art/source/profile.png art/source/pantheon
echo "Done. Artwork written to public/art/."
