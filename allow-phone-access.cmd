@echo off
:: AttentionAI Pro - let phones on your Wi-Fi reach the backend on this PC.
:: Opens TCP ports 8000 (mobile app / API) and 8443 (web app with camera) in Windows Firewall.
:: Double-click this file and press "Yes" when Windows asks for permission.

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Asking Windows for administrator permission...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

netsh advfirewall firewall delete rule name="AttentionAI Pro 8000" >nul 2>&1
netsh advfirewall firewall delete rule name="AttentionAI Pro 8443" >nul 2>&1
netsh advfirewall firewall add rule name="AttentionAI Pro 8000" dir=in action=allow protocol=TCP localport=8000 profile=any
netsh advfirewall firewall add rule name="AttentionAI Pro 8443" dir=in action=allow protocol=TCP localport=8443 profile=any

echo.
echo Done. Phones on the same Wi-Fi can now reach this PC on ports 8000 and 8443.
echo To undo later:  netsh advfirewall firewall delete rule name="AttentionAI Pro 8000"
echo                 netsh advfirewall firewall delete rule name="AttentionAI Pro 8443"
echo.
pause
