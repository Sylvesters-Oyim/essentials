#!/bin/bash
# Builds "Amino Acids.saver" and installs it for the current user.
# Needs Apple's command line tools: xcode-select --install
# Usage: ./install.sh            build and install
#        ./install.sh DIR        only build, into DIR
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
dest=${1:-"$HOME/Library/Screen Savers"}
saver="$dest/Amino Acids.saver"

build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
new="$build/Amino Acids.saver"
mkdir -p "$new/Contents/MacOS" "$new/Contents/Resources" "$dest"
cp "$here/Info.plist" "$new/Contents/"
cp -R "$here/../app" "$new/Contents/Resources/app"
clang -bundle -fobjc-arc -O2 -Wall -arch arm64 -arch x86_64 -mmacosx-version-min=13.0 \
  -framework Cocoa -framework ScreenSaver -framework WebKit \
  -o "$new/Contents/MacOS/AminoAcids" "$here/AminoAcidsView.m"
codesign --force --sign - "$new"

rm -rf "$saver"
mv "$new" "$saver"
echo "Built $saver"
if [ $# -eq 0 ]; then
  killall legacyScreenSaver 2>/dev/null || true

# Ask for the password as soon as it closes.
defaults -currentHost write com.apple.screensaver askForPassword -int 1
defaults -currentHost write com.apple.screensaver askForPasswordDelay -int 0
  echo 'Choose "Amino Acids" in System Settings > Screen Saver (under Other).'
fi
