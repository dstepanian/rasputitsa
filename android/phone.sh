#!/usr/bin/env bash
# Starts a simulated Android phone on the build machine. It draws without a graphics card, so the game is slow there; the test only shows that it works.
set -euxo pipefail
T="$ANDROID_HOME/cmdline-tools/latest/bin" IMG="system-images;android-35;google_apis;x86_64"
yes | "$T/sdkmanager" "$IMG" emulator platform-tools > /dev/null
echo no | "$T/avdmanager" create avd -n phone -k "$IMG" -d pixel_6 --force
exec "$ANDROID_HOME/emulator/emulator" -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 -cores 4
