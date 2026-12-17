#!/bin/sh
# Run this before committing a clicker update that changes assets/clicker/clicker-data.js.
# It saves the committed (live) data as clicker-data-prev.js, which tools/clicker-check.html
# compares against to spot runs that started on the previous update and ended on the new one.
# Pass a git ref to snapshot something other than HEAD.
set -e
cd "$(git rev-parse --show-toplevel)"
git show "${1:-HEAD}:assets/clicker/clicker-data.js" > assets/clicker/clicker-data-prev.js
echo "Saved ${1:-HEAD}'s clicker data to assets/clicker/clicker-data-prev.js"
