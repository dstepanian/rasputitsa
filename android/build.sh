#!/usr/bin/env bash
# Makes android/out/Rasputitsa-unsigned.apk from the finished game in dist. Runs on GitHub's build machine (.github/workflows/android.yml),
# with the tools from the Android SDK alone; tools/apk.mjs signs the result on the owner's computer.
set -euo pipefail
cd "$(dirname "$0")"
API=35 BT="$ANDROID_HOME/build-tools/35.0.0" JAR="$ANDROID_HOME/platforms/android-35/android.jar"
[ -f "$JAR" ] && [ -x "$BT/aapt2" ] || (yes || true) | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platforms;android-$API" "build-tools;35.0.0" > /dev/null
CODE=$(git rev-list --count HEAD) NAME=$(node -p "require('../package.json').version")
rm -rf out && mkdir -p out/res/drawable-nodpi out/res/mipmap-xxxhdpi out/assets/game out/classes
cp -r res/. out/res/ && cp ../public/phone/icon-mask.png out/res/drawable-nodpi/route.png && cp ../public/phone/icon-192.png out/res/mipmap-xxxhdpi/icon.png
cp -r ../dist/. out/assets/game/ && rm -rf out/assets/game/shots out/assets/game/sw.js && find out/assets -name '*.woff' -delete
"$BT/aapt2" compile --dir out/res -o out/res.zip
link() { "$BT/aapt2" link -o "$1" -I "$JAR" --manifest AndroidManifest.xml -A out/assets --min-sdk-version 24 --target-sdk-version $API --version-code "$CODE" --version-name "$NAME" "${@:2}" out/res.zip; }
link out/base.apk && link out/test-base.apk --debug-mode # the second one lets android/try.mjs look inside; everything else is the same
javac -Xlint:-options -nowarn --release 11 -cp "$JAR" -d out/classes $(find java -name '*.java')
"$BT/d8" --release --lib "$JAR" --min-api 24 --output out $(find out/classes -name '*.class')
for a in base test-base; do zip -q -j out/$a.apk out/classes.dex; done
"$BT/zipalign" -f 4 out/base.apk out/Rasputitsa-unsigned.apk && "$BT/zipalign" -f 4 out/test-base.apk out/test-unsigned.apk
cp "$BT/lib/apksigner.jar" out/
ls -l out/*.apk
