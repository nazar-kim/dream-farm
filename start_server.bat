@echo off
chcp 65001 >nul
setlocal EnableExtensions

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "SRC_DIR=%ROOT_DIR%\farm-3d"
set "LIVE_DIR=%LOCALAPPDATA%\Temp\farm-3d-live"
set "GLB_DOWNLOAD_DIR=%ROOT_DIR%\GLB_DOWNLOAD"

echo ==================================================
echo   꿈꾸던 농막이 되었나요 - 로컬 서버 실행기
echo ==================================================
echo [1/4] 원본 경로: %SRC_DIR%
echo [2/4] 실행 경로: %LIVE_DIR% (Google Drive 잠금 회피)

if not exist "%LIVE_DIR%" mkdir "%LIVE_DIR%"

echo [3/4] 최신 소스 파일 동기화 중...
robocopy "%SRC_DIR%" "%LIVE_DIR%" /E /XD node_modules dist .git /NFL /NDL /NJH /NJS /NC /NS /NP >nul
if errorlevel 8 (
    echo [오류] 파일 동기화에 실패했습니다.
    pause
    exit /b 1
)

pushd "%LIVE_DIR%"
if not exist "node_modules\firebase" (
    echo [설치] 의존성 패키지를 설치합니다 ^(npm install^)...
    call npm install
    if errorlevel 1 (
        echo [오류] npm install에 실패했습니다.
        popd
        pause
        exit /b 1
    )
)

echo.
echo 열 페이지를 선택하세요:
echo   1^) 3D 에셋 미리보기 ^(http://localhost:5173/preview.html^) [기본]
echo   2^) 농막 게임 메인   ^(http://localhost:5173/^)
echo.
set "TARGET_URL=http://localhost:5173/preview.html"
choice /C 12 /N /T 5 /D 1 /M "번호를 선택하세요 (5초 후 1번 자동 실행): "
if errorlevel 2 set "TARGET_URL=http://localhost:5173/"

echo.
echo [4/4] Vite 개발 서버 시작 중... ^(%TARGET_URL%^)
echo       서버를 종료하려면 창을 닫거나 Ctrl+C를 누르세요.
echo.
start "" cmd /c "timeout /t 2 /nobreak >nul & start "" "%TARGET_URL%""
call npx vite --port 5173 --strictPort
if errorlevel 1 (
    echo.
    echo [안내] 5173 포트가 이미 실행 중이거나 시작하지 못했습니다. 브라우저에서 열어봅니다...
    start "" "%TARGET_URL%"
    pause
)
popd
endlocal
