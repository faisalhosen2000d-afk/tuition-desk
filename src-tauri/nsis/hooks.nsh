!macro NSIS_HOOK_POSTINSTALL
  IfSilent td_postinstall_done 0
  MessageBox MB_YESNO|MB_ICONQUESTION "Allow TuitionDesk to run in the System Tray and send background tuition alarm notifications even when the window is closed?$\r$\n$\r$\n(You can change this anytime inside TuitionDesk Settings.)" IDYES td_postinstall_allow IDNO td_postinstall_disallow
  td_postinstall_allow:
    WriteRegDWORD HKCU "Software\TuitionDesk" "BackgroundTrayEnabled" 1
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "TuitionDesk" '"$INSTDIR\tuition-desk.exe" --background'
    Goto td_postinstall_done
  td_postinstall_disallow:
    WriteRegDWORD HKCU "Software\TuitionDesk" "BackgroundTrayEnabled" 0
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "TuitionDesk"
  td_postinstall_done:
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\TuitionDesk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "TuitionDesk"
!macroend