#!/usr/bin/env bash
# Installs the app on the simulated phone and plays it: `try.sh offline` or `try.sh online`. Pictures and the phone's own notes go to android/out/tried.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
BT="$ANDROID_HOME/build-tools/35.0.0" APP=io.github.dstepanian.rasputitsa; mkdir -p out/tried
[ -f out/test.p12 ] || keytool -genkeypair -keystore out/test.p12 -storetype PKCS12 -storepass android -alias test -keyalg RSA -keysize 2048 -validity 30 -dname CN=test # for this test only
"$BT/apksigner" sign --ks out/test.p12 --ks-pass pass:android --out out/test.apk out/test-unsigned.apk
"$BT/aapt2" dump badging out/Rasputitsa-unsigned.apk | head -8
timeout 300 bash -c 'until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do [ ! -e /tmp/phone.gone ] || { echo "The simulated phone did not start"; exit 1; }; sleep 2; done'
adb shell dumpsys package com.google.android.webview | grep -m1 versionName || true
adb shell settings put secure immersive_mode_confirmations confirmed # Android's own "Viewing full screen" note, shown once on every phone
adb shell wm size 540x1200 && adb shell wm density 210 # fewer dots to draw without a graphics card
adb install -r out/test.apk
node try.mjs "$1"
