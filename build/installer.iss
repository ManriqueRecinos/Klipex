; =============================================================================
; ScreenShot — Script oficial de instalación para Windows 10/11 (64 bits)
; Herramienta: Inno Setup 6 (https://jrsoftware.org/isinfo.php)
; Licencia del proyecto: MIT
;
; Características incluidas:
;  1. Asistente completo bilingüe (Español e Inglés): Bienvenida, Licencia MIT,
;     Carpeta destino, Opciones adicionales limpias, Resumen, Progreso con
;     Cancelar/Rollback transaccional y Finalización con notas de versión.
;  2. Instalación por usuario por defecto (%LOCALAPPDATA%\Programs\ScreenShot)
;     sin exigir Administrador, permitiendo instalar para todos los usuarios
;     (/ALLUSERS o diálogo inicial) solo si se desea.
;  3. Verificación de Windows 10/11 de 64 bits y espacio libre en disco.
;  4. Detección automática de instancia en ejecución (Restart Manager) y
;     actualización limpia sobre instalaciones previas conservando ajustes.
;  5. Soporte completo para modo silencioso (/SILENT, /VERYSILENT, /DIR="...").
;  6. Log automático de instalación en %TEMP% para diagnóstico.
;  7. Desinstalador completo que consulta si conservar datos de usuario.
;  8. Preparado para firma digital con sello de tiempo (SignPath Foundation).
; =============================================================================

#ifndef MyAppName
  #define MyAppName "ScreenShot"
#endif

#ifndef MyAppVersion
  #define MyAppVersion "1.0.0"
#endif

#define MyAppPublisher "ManriqueRecinos"
#define MyAppURL "https://github.com/ManriqueRecinos/ScreenShot"
#define MyAppReleasesURL "https://github.com/ManriqueRecinos/ScreenShot/releases/latest"
#define MyAppExeName "ScreenShot.exe"
#define MyUnpackedDir "..\dist\win-unpacked"

[Setup]
; AppId constante: permite detectar versiones previas y actualizar in-place sin duplicar
AppId={{D8A4E2F1-9C3B-4A7E-8B12-5F6E9A0C1D23}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppReleasesURL}
AppCopyright=Copyright (C) {#MyAppPublisher} (MIT License)

; Arquitectura: exclusivamente Windows 10 / 11 de 64 bits
MinVersion=10.0
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

; Permisos: instalación por usuario por defecto (sin UAC), con opción de elegir modo global
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog commandline

; Rutas de destino y reutilización en actualizaciones
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
UsePreviousAppDir=yes
UsePreviousTasks=yes
DisableProgramGroupPage=yes

; Habilitar explícitamente las vistas clásicas del asistente
WizardStyle=modern
DisableWelcomePage=no
DisableDirPage=no
DisableReadyPage=no
LicenseFile=..\LICENSE

; Iconos y metadatos en "Aplicaciones y características"
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName}

; Salida y compresión óptima en un único ejecutable
OutputDir=..\dist
OutputBaseFilename=ScreenShot-Setup
Compression=lzma2/fast
SolidCompression=yes

; Registro de logs automático y manejo seguro de procesos en ejecución
SetupLogging=yes
CloseApplications=yes
CloseApplicationsFilter=*.exe,*.dll
RestartApplications=yes

; Configuración condicional de firma digital (SignPath Foundation o signtool local)
; Para compilar firmado pasar: ISCC.exe /DSignToolCmd="signtool.exe sign /tr http://timestamp.digicert.com /td sha256 /fd sha256 $f" build\installer.iss
#ifdef SignToolCmd
SignTool=customsign $f
SignedUninstaller=yes
#endif

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
; Español
spanish.WelcomeLabel2=Esto instalará {#MyAppName} v{#MyAppVersion} en su equipo.%n%n{#MyAppName} es una herramienta ligera y open-source para realizar capturas de pantalla rápidas en segundo plano (Alt+S) y añadir anotaciones vectoriales al instante.%n%nSe recomienda cerrar otras aplicaciones antes de continuar.
spanish.TaskStartMenu=Crear acceso directo en el &Menú Inicio
spanish.TaskAutostart=Iniciar {#MyAppName} automáticamente en segundo plano al encender Windows
spanish.GroupShortcuts=Accesos directos e inicio:
spanish.ViewReleaseNotes=Ver las notas de la versión (RELEASE_NOTES.md)
spanish.OpenReleasesWeb=Abrir página de notas de versión en GitHub
spanish.InsufficientDiskSpace=No hay suficiente espacio libre en la unidad seleccionada. Se requieren al menos %1 MB libres para instalar {#MyAppName} de forma segura.
spanish.UpgradeDetectedNote=Versión previa detectada: se actualizará la instalación existente conservando su configuración.
spanish.AskRemoveUserData=¿Desea conservar su configuración y preferencias personales de {#MyAppName}?%n%n• Haga clic en "Sí" para CONSERVAR su configuración.%n• Haga clic en "No" para ELIMINAR todos los datos de usuario (%APPDATA%\screenshot-rec).

; English
english.WelcomeLabel2=This will install {#MyAppName} v{#MyAppVersion} on your computer.%n%n{#MyAppName} is a lightweight open-source utility for fast background screenshots (Alt+S) and instant vector annotations.%n%nIt is recommended that you close other applications before continuing.
english.TaskStartMenu=Create a &Start Menu shortcut
english.TaskAutostart=Launch {#MyAppName} automatically in the background when Windows starts
english.GroupShortcuts=Shortcuts and startup:
english.ViewReleaseNotes=View release notes (RELEASE_NOTES.md)
english.OpenReleasesWeb=Open release notes on GitHub
english.InsufficientDiskSpace=There is not enough free disk space on the selected drive. At least %1 MB of free space is required to safely install {#MyAppName}.
english.UpgradeDetectedNote=Previous installation detected: the existing version will be upgraded while preserving your settings.
english.AskRemoveUserData=Would you like to keep your personal {#MyAppName} settings and preferences?%n%n• Click "Yes" to KEEP your configuration.%n• Click "No" to DELETE all user data (%APPDATA%\screenshot-rec).

[Messages]
spanish.WelcomeLabel2={cm:WelcomeLabel2}
english.WelcomeLabel2={cm:WelcomeLabel2}

[Tasks]
; Ninguna tarea instala software de terceros ni telemetría
Name: "startmenuicon"; Description: "{cm:TaskStartMenu}"; GroupDescription: "{cm:GroupShortcuts}"
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:GroupShortcuts}"
Name: "autostart"; Description: "{cm:TaskAutostart}"; GroupDescription: "{cm:GroupShortcuts}"; Flags: unchecked

[Files]
; Binarios y recursos completos de Electron generados desde el código fuente
Source: "{#MyUnpackedDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
; Licencia y notas de la versión explícitamente accesibles en la carpeta instalada
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion
Source: "..\RELEASE_NOTES.md"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"; Tasks: startmenuicon
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Registry]
; Si el usuario marcó iniciar con Windows en el asistente, se registra con --hidden
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "electron.app.ScreenShot"; ValueData: """{app}\{#MyAppExeName}"" --hidden"; Flags: uninsdeletevalue; Tasks: autostart

[Run]
; Pantalla final: ejecutar ahora y opción de ver notas de la versión
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\RELEASE_NOTES.md"; Description: "{cm:ViewReleaseNotes}"; Flags: postinstall shellexec skipifsilent unchecked

[UninstallDelete]
; Limpiar posibles logs o cachés residuales dentro del directorio del programa
Type: filesandordirs; Name: "{app}"

[Code]
const
  MIN_REQUIRED_MB = 350;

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
    // Eliminar clave de inicio automático si fue activada desde la bandeja del sistema en tiempo de ejecución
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
