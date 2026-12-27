Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
rootDir = fso.GetParentFolderName(WScript.ScriptFullName)
WshShell.CurrentDirectory = rootDir
exeName = ChrW(&H5B9D) & ChrW(&H53EF) & ChrW(&H68A6) & "RPG.exe"
exePath = fso.BuildPath(rootDir, "release\win-unpacked\" & exeName)
If Not fso.FileExists(exePath) Then
  unpackedDir = fso.BuildPath(rootDir, "release\win-unpacked")
  If fso.FolderExists(unpackedDir) Then
    For Each f In fso.GetFolder(unpackedDir).Files
      If LCase(fso.GetExtensionName(f.Name)) = "exe" Then
        exePath = f.Path
        Exit For
      End If
    Next
  End If
End If
If fso.FileExists(exePath) Then
  WshShell.Run """" & exePath & """", 1, False
Else
  WshShell.Run "cmd /c pnpm desktop", 0, False
End If
