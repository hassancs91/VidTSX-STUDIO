; VidTSX Studio: NSIS additions to electron-builder's installer (T120, 1.6.2 Item 4).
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

; During an in-app update (--updated, non-silent), skip the install-mode page
; and keep whichever mode the existing installation used, so the progress
; window starts straight away without waiting for a click.
!macro customInstallMode
  !ifndef BUILD_UNINSTALLER
    ${if} ${isUpdated}
      ${if} $hasPerMachineInstallation == "1"
      ${andIf} $hasPerUserInstallation == "0"
        StrCpy $isForceMachineInstall "1"
      ${else}
        StrCpy $isForceCurrentInstall "1"
      ${endIf}
    ${endIf}
  !endif
!macroend

; At the end of a non-silent in-app update, skip the Finish page and relaunch
; the app automatically (matching silent updates' --force-run behavior).
; Note: invoke StdUtils.ExecShellAsUser directly instead of `!insertmacro StartApp`,
; because installSection.nsh already expands StartApp (and its `Var /GLOBAL startAppArgs`)
; later in the same section.
!macro customInstall
  ${if} ${isUpdated}
  ${andIfNot} ${Silent}
    ${if} ${isForceRun}
      HideWindow
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "--updated"
    ${endIf}
    !insertmacro quitSuccess
  ${endIf}
!macroend
