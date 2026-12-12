@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ==================================================
echo   Publication de SharpCheck sur GitHub Pages
echo ==================================================
echo.
echo Etape 1 : Sur https://github.com/new
echo   - Cree un depot PUBLIC nomme "sharpcheck"
echo   - Ne coche rien (ni README, ni .gitignore)
echo   - Copie l'URL du depot (ex: https://github.com/ton-pseudo/sharpcheck)
echo.

set /p REPO_URL=Colle l'URL de ton depot GitHub puis appuie sur Entree : 
if "%REPO_URL%"=="" (
  echo.
  echo [Erreur] Aucune URL saisie. Relance ce script quand ton depot est pret.
  pause
  exit /b 1
)

git remote remove origin 2>nul
git remote add origin "%REPO_URL%"
if errorlevel 1 (
  echo.
  echo [Erreur] Impossible de configurer l'adresse du depot.
  pause
  exit /b 1
)

echo.
echo Envoi des fichiers vers GitHub (une fenetre de connexion peut s'ouvrir)...
git push -u origin main
if errorlevel 1 (
  echo.
  echo [Erreur] L'envoi vers GitHub a echoue. Verifie l'URL ou ta connexion GitHub.
  pause
  exit /b 1
)

echo.
echo ==================================================
echo   Envoye avec succes !
echo ==================================================
echo Derniere etape sur GitHub :
echo   1. Ouvre ton depot ^> Settings ^> Pages
echo   2. Sous "Build and deployment" ^> Source : choisis "GitHub Actions"
echo   3. Si le workflow ne demarre pas tout seul, va dans "Actions" ^> "Re-run all jobs"
echo.
echo Ton lien permanent sera du type :
echo   https://ton-pseudo.github.io/sharpcheck/
echo.
pause
