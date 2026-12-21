#!/bin/sh
# Shows what is inside a release APK: package, name, ABI, signer, and which server its code talks to.   sh scripts/check-apk.sh releases/<file>.apk
BT="$ANDROID_HOME/build-tools/36.0.0"; A="$1"
"$BT/aapt2.exe" dump badging "$A" | grep -E "^package|^application-label:|native-code|targetSdk"
java -jar "$BT/lib/apksigner.jar" verify --print-certs "$A" | head -2
unzip -p "$A" assets/index.android.bundle | grep -aoE "(apnazo\.com|aodo\.in|localhost:5000|192\.168\.1\.17:5000)/api/v1" | sort | uniq -c
"$BT/aapt2.exe" dump strings "$A" | grep -oE "1:70158806218:android:[a-f0-9]+|aodo-0011" | sort -u
ls -la "$A"
