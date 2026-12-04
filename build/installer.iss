; =============================================================================
; ScreenShot — Script oficial de instalación para Windows 10/11 (64 bits)
; Herramienta: Inno Setup 6 (https://jrsoftware.org/isinfo.php)
; Licencia del proyecto: MIT
; =============================================================================

#ifndef MyAppName
  #define MyAppName "Klipex"
#endif

#ifndef MyAppVersion
  #define MyAppVersion "1.0.0"
#endif

#define MyAppPublisher "ManriqueRecinos"
#define MyAppURL "https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega."
#define MyAppReleasesURL "https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/latest"
#define MyAppExeName "Klipex.exe"
#define MyUnpackedDir "..\dist\win-unpacked"

[Setup]
AppId={{D8A4E2F1-9C3B-4A7E-8B12-5F6E9A0C1D23}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppReleasesURL}
AppCopyright=Copyright (C) {#MyAppPublisher} (MIT License)

MinVersion=10.0
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog commandline

DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
UsePreviousAppDir=yes
UsePreviousTasks=yes
DisableProgramGroupPage=yes

WizardStyle=modern
DisableWelcomePage=no
DisableDirPage=no
DisableReadyPage=no
LicenseFile=..\LICENSE

SetupIconFile=icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName}

OutputDir=..\dist
OutputBaseFilename=Klipex-Setup
Compression=lzma2/ultra64
SolidCompression=yes

SetupLogging=yes
CloseApplications=yes
CloseApplicationsFilter=*.exe,*.dll
RestartApplications=yes

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Messages]
spanish.WelcomeLabel2=Esto instalará {#MyAppName} | Captura, edita y pega (v{#MyAppVersion}) en su equipo.%n%n{#MyAppName} es una herramienta ligera y open-source para realizar capturas de pantalla rápidas en segundo plano (Alt+S) y añadir anotaciones vectoriales al instante.%n%nSe recomienda cerrar otras aplicaciones antes de continuar.
english.WelcomeLabel2=This will install {#MyAppName} | Capture, edit & paste (v{#MyAppVersion}) on your computer.%n%n{#MyAppName} is a lightweight open-source utility for fast background screenshots (Alt+S) and instant vector annotations.%n%nIt is recommended that you close other applications before continuing.

[CustomMessages]
spanish.TaskStartMenu=Crear acceso directo en el &Menú Inicio
spanish.TaskAutostart=Iniciar {#MyAppName} automáticamente en segundo plano al encender Windows
spanish.GroupShortcuts=Accesos directos e inicio:
spanish.ViewReleaseNotes=Ver las notas de la versión (RELEASE_NOTES.md)
spanish.InsufficientDiskSpace=No hay suficiente espacio libre en la unidad seleccionada. Se requieren al menos %1 MB libres para instalar {#MyAppName} de forma segura.
spanish.UpgradeDetectedNote=Versión previa detectada: se actualizará la instalación existente conservando su configuración.
spanish.AskRemoveUserData=¿Desea conservar su configuración y preferencias personales de {#MyAppName}?%n%n- Haga clic en "Sí" para CONSERVAR su configuración.%n- Haga clic en "No" para ELIMINAR todos los datos de usuario (%%APPDATA%%\screenshot-rec).

english.TaskStartMenu=Create a &Start Menu shortcut
english.TaskAutostart=Launch {#MyAppName} automatically in the background when Windows starts
english.GroupShortcuts=Shortcuts and startup:
english.ViewReleaseNotes=View release notes (RELEASE_NOTES.md)
english.InsufficientDiskSpace=There is not enough free disk space on the selected drive. At least %1 MB of free space is required to safely install {#MyAppName}.
english.UpgradeDetectedNote=Previous installation detected: the existing version will be upgraded while preserving your settings.
english.AskRemoveUserData=Would you like to keep your personal {#MyAppName} settings and preferences?%n%n- Click "Yes" to KEEP your configuration.%n- Click "No" to DELETE all user data (%%APPDATA%%\screenshot-rec).

[Tasks]
Name: "startmenuicon"; Description: "{cm:TaskStartMenu}"; GroupDescription: "{cm:GroupShortcuts}"
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:GroupShortcuts}"
Name: "autostart"; Description: "{cm:TaskAutostart}"; GroupDescription: "{cm:GroupShortcuts}"; Flags: unchecked

[Files]
Source: "{#MyUnpackedDir}\*"; DestDir: "{app}"; Excludes: "locales\*"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#MyUnpackedDir}\locales\en-US.pak"; DestDir: "{app}\locales"; Flags: ignoreversion
Source: "{#MyUnpackedDir}\locales\en-GB.pak"; DestDir: "{app}\locales"; Flags: ignoreversion
Source: "{#MyUnpackedDir}\locales\es.pak"; DestDir: "{app}\locales"; Flags: ignoreversion
Source: "{#MyUnpackedDir}\locales\es-419.pak"; DestDir: "{app}\locales"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion
Source: "..\RELEASE_NOTES.md"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"; Tasks: startmenuicon
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "electron.app.ScreenShot"; ValueData: """{app}\{#MyAppExeName}"" --hidden"; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\RELEASE_NOTES.md"; Description: "{cm:ViewReleaseNotes}"; Flags: postinstall shellexec skipifsilent unchecked
; Relaunch automático tras una actualización silenciosa iniciada desde Klipex (/RELAUNCH=1)
Filename: "{app}\{#MyAppExeName}"; Flags: nowait skipifnotsilent; Check: ShouldRelaunchAfterUpdate

[UninstallDelete]
Type: filesandordirs; Name: "{app}"

[Code]
const
  MIN_REQUIRED_MB = 350;

function ShouldRelaunchAfterUpdate(): Boolean;
begin
  Result := ExpandConstant('{param:RELAUNCH|0}') = '1';
end;

function GetPreviousInstallPath(): String;
var
  UninstallKey: String;
  PrevPath: String;
begin
  Result := '';
  UninstallKey := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{D8A4E2F1-9C3B-4A7E-8B12-5F6E9A0C1D23}_is1';
  if RegQueryStringValue(HKCU, UninstallKey, 'InstallLocation', PrevPath) then
    Result := PrevPath
  else if RegQueryStringValue(HKLM, UninstallKey, 'InstallLocation', PrevPath) then
    Result := PrevPath;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  DriveRoot: String;
  FreeMB, TotalMB: Cardinal;
begin
  Result := True;
  if CurPageID = wpSelectDir then
  begin
    DriveRoot := ExtractFileDrive(WizardDirValue);
    if (DriveRoot <> '') and GetSpaceOnDisk(DriveRoot, True, FreeMB, TotalMB) then
    begin
      if FreeMB < MIN_REQUIRED_MB then
      begin
        MsgBox(FmtMessage(CustomMessage('InsufficientDiskSpace'), [IntToStr(MIN_REQUIRED_MB)]), mbCriticalError, MB_OK);
        Result := False;
      end;
    end;
  end;
end;

function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo,
  MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
var
  PrevInstall: String;
begin
  Result := '';
  PrevInstall := GetPreviousInstallPath();
  if PrevInstall <> '' then
    Result := CustomMessage('UpgradeDetectedNote') + NewLine + NewLine;

  if MemoDirInfo <> '' then
    Result := Result + MemoDirInfo + NewLine + NewLine;

  if MemoTasksInfo <> '' then
    Result := Result + MemoTasksInfo + NewLine;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  UserDataDir: String;
  KeepDataChoice: Integer;
begin
  if CurUninstallStep = usUninstall then
  begin
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'electron.app.ScreenShot');
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'electron.app.screenshot-rec');

    UserDataDir := ExpandConstant('{userappdata}\screenshot-rec');
    if DirExists(UserDataDir) and (not UninstallSilent) then
    begin
      KeepDataChoice := MsgBox(CustomMessage('AskRemoveUserData'), mbConfirmation, MB_YESNO or MB_DEFBUTTON1);
      if KeepDataChoice = IDNO then
      begin
        DelTree(UserDataDir, True, True, True);
      end;
    end;
  end;
end;