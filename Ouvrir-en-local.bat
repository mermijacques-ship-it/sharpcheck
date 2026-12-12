@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo Demarrage de SharpCheck sur http://127.0.0.1:4173/ ...
echo Laisse cette fenetre ouverte pendant que tu utilises l'app.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:4173/"
npm run preview -- --port 4173 --host 127.0.0.1
pause
