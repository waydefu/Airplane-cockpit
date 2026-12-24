#!/bin/bash
# unit.sh <tree> <part 0-5>
cd $1; ls tests/*.test.mjs | awk -v p=$2 'NR%6==p' | xargs timeout 55 node --test --test-concurrency=2 2>&1 | grep -E "^not ok|^# (tests|pass|fail|cancelled|duration)|error:" 
