#!/usr/bin/env bash
# Starts a simulated Android phone on the build machine. It draws without a graphics card, so the game is slow there; the test only shows that it works.
set -euxo pipefail
trap 'touch /tmp/phone.gone' EXIT # tells try.sh not to wait for nothing
export ANDROID_AVD_HOME="$HOME/.android/avd" # both tools below must look in the same place
mkdir -p "$ANDROID_AVD_HOME"
T="$ANDROID_HOME/cmdline-tools/latest/bin" IMG="system-images;android-35;google_apis;x86_64"
(yes || true) | "$T/sdkmanager" "$IMG" emulator platform-tools | tr '\r' '\n' | tail -n 1 # `yes` ends with an error of its own when nobody listens any more
echo no | "$T/avdmanager" create avd -n phone -k "$IMG" -d pixel_6 --force
"$ANDROID_HOME/emulator/emulator" -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 -cores 4
