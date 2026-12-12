@echo off
cd /d "%~dp0"
if not exist ".env" (
  echo ATENCAO: falta o arquivo .env com a senha do PostgreSQL.
  echo Copie .env.example para .env e preencha PGPASSWORD.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao foi encontrado. Instale em https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo Instalando dependencias do projeto...
  call npm install
  if errorlevel 1 (
    echo Falha na instalacao. Confira a conexao com a internet.
    pause
    exit /b 1
  )
)
echo.
echo O site ficara disponivel em http://localhost:3000
start "" cmd /C "timeout /t 3 /nobreak >nul && start http://localhost:3000"
echo Para encerrar, pressione Ctrl+C nesta janela.
call npm start
pause
