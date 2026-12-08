@echo off
rem Serves the course site locally and opens the home page.
rem (Every page also works by double-clicking its index.html; this is just the "server" route.)
cd /d "%~dp0"
start "" "http://localhost:8770/"
python -m http.server 8770 --bind 127.0.0.1
