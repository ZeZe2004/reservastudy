@echo off
cd /d "%~dp0"
chcp 65001 >nul
set "NODE=runtime\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" --disable-warning=ExperimentalWarning scripts\ver-base-dados.js data\demonstracao.sqlite
pause
