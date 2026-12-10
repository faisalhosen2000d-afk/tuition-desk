!macro NSIS_HOOK_POSTINSTALL
  IfSilent done_${__LINE__} 0
  MessageBox MB_YESNO|MB_ICONQUESTION "Allow TuitionDesk to run in the System Tray and send background tuition alarm notifications even when the window is closed?$\r$\n$\r$\n(You can change this anytime inside TuitionDesk Settings.)" IDYES allow_${__LINE__} IDNO disallow_${__LINE__}
  allow_${__LINE__}:
    WriteRegDWORD HKCU "Software\TuitionDesk" "BackgroundTrayEnabled" 1
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "TuitionDesk" '"$INSTDIR\tuition-desk.exe" --background'
    Goto done_${__LINE__}
  disallow_${__LINE__}:
    WriteRegDWORD HKCU "Software\TuitionDesk" "BackgroundTrayEnabled" 0
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "TuitionDesk"
  done_${__LINE__}:
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\TuitionDesk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "TuitionDesk"
!macroend