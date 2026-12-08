; VidTSX Studio: NSIS additions to electron-builder's installer (T120).
;
; Start with Windows (T25) writes the value "VidTSX Studio" under
; HKCU\Software\Microsoft\Windows\CurrentVersion\Run (app.setLoginItemSettings,
; name = LOGIN_ITEM_NAME in src/main/services/background/start-rules.ts).
; Uninstalling removes it so no start-up entry points at a missing program.
; An update runs the old uninstaller with --updated: the value is kept then
; (the app also re-registers it at every start while the setting is on).
; DeleteRegValue on a missing value only sets the error flag: harmless.

!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VidTSX Studio"
  ${endIf}
!macroend
