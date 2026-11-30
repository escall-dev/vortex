!macro NSIS_HOOK_POSTINSTALL
  ; Register VORTEX in Windows Startup Apps on fresh installs.
  ; On upgrades where settings.json already exists, preserve the user's saved preference
  ; and let the app reconcile/heal the executable path on next launch.
  IfFileExists "$APPDATA\com.vortex.dynamic-island\settings.json" +3 0
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VORTEXDynamicIsland" '"$INSTDIR\${MAINBINARYNAME}.exe"'
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "VORTEXDynamicIsland"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Clean up Windows Startup Apps entries on full uninstall (preserve across silent updates).
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VORTEXDynamicIsland"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "VORTEXDynamicIsland"
  ${EndIf}
!macroend
