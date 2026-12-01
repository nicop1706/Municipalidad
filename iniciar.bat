@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist .env (
  powershell -NoProfile -Command "$r={-join((48..57)+(97..102)|Get-Random -Count $args[0]|%%{[char]$_})}; function A($n){-join(1..$n|%%{'{0:x}' -f (Get-Random -Max 16)})}; (Get-Content .env.example) -replace '^BD_CONTRASENA=.*',('BD_CONTRASENA='+(A 24)) -replace '^BD_CONTRASENA_ROOT=.*',('BD_CONTRASENA_ROOT='+(A 24)) -replace '^JWT_SECRETO=.*',('JWT_SECRETO='+(A 64)) -replace '^ML_CLAVE_INTERNA=.*',('ML_CLAVE_INTERNA='+(A 32)) | Set-Content -Encoding ascii .env"
  echo Se genero .env con contrasenas aleatorias.
)
docker compose up --build -d
echo.
echo Listo. Abra http://localhost:8080  (usuario: admin.general@demo.local  contrasena: Demo2026!)
echo Seguimiento: docker compose logs -f backend
pause
