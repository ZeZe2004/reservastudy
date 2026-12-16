@echo off
cd /d "%~dp0"
chcp 65001 >nul
set "NODE=runtime\node.exe"
if not exist "%NODE%" set "NODE=node"
echo ReservaStudy ^| Testes automaticos: dominio, API com base de dados, administracao, gate de IA e painel
echo.
"%NODE%" --disable-warning=ExperimentalWarning --test --experimental-test-coverage --test-reporter=spec "tests/*.test.js"
pause
