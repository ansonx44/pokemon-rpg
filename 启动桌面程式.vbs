Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "E:\pokemonRPG"
Set fso = CreateObject("Scripting.FileSystemObject")
If fso.FileExists("E:\pokemonRPG\release\win-unpacked\宝可梦战斗爽14.5.exe") Then
  WshShell.Run """E:\pokemonRPG\release\win-unpacked\宝可梦战斗爽14.5.exe""", 1, False
Else
  WshShell.Run "cmd /c pnpm desktop", 0, False
End If
