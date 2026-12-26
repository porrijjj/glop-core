; What our installer for Windows does beside what electron-builder's does by itself. That one runs the uninstaller of the glop
; it replaces, which then knows ${isUpdated}.

; Before anything changes. Nothing is ended by force, or somebody could lose what they are writing. electron-builder's own way
; does that, and doesn't see a glop that runs without a window.
!macro customCheckAppRunning
  ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ; An agent in another app made with Electron can have started this one
    System::Call 'kernel32::SetEnvironmentVariable(t "ELECTRON_RUN_AS_NODE", p 0)'
    ${do}
      nsExec::Exec /TIMEOUT=30000 `"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --quit`
      Pop $R0
      StrCpy $R1 0
      ; Windows lets nobody write into a program that runs, also one that an agent has just started as a command
      ${do}
        ClearErrors
        FileOpen $R0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" a
        ${ifNot} ${errors}
          FileClose $R0
          ${break}
        ${endIf}
        IntOp $R1 $R1 + 1
        Sleep 250
      ${loopUntil} $R1 >= 40
      ${if} $R1 < 40
        ${break}
      ${endIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(appCannotBeClosed)" /SD IDCANCEL IDRETRY +2
      Quit
    ${loop}
    ClearErrors
  ${endIf}
!macroend

!macro customInstall
  nsExec::ExecToStack /OEM `"$INSTDIR\resources\on-path.exe" add "$INSTDIR\bin"`
  Pop $0
  Pop $1
  ${if} $0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "glop is installed, but could not be added to PATH. The app works normally. To use the glop command in a terminal, add this folder to PATH: $INSTDIR\bin" /SD IDOK
  ${elseIf} $1 != ""
    MessageBox MB_OK|MB_ICONEXCLAMATION "glop is installed, but another program named glop was found at $1. Running glop in a terminal may start that one instead. Remove it if you want the glop command to use this version." /SD IDOK
  ${endIf}
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    nsExec::Exec `"$INSTDIR\resources\on-path.exe" remove "$INSTDIR\bin"`
    Pop $0
  ${endIf}
!macroend
