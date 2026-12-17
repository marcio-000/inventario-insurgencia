@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\vite\bin\vite.js" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
call npm.cmd run build
if errorlevel 1 goto failed
call npm.cmd run preview -- --open
if not errorlevel 1 exit /b 0
:failed
echo Verifique se o sistema ja esta aberto em http://localhost:3000 e se o Node.js esta instalado.
pause
exit /b 1
