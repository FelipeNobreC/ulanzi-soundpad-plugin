; SoundPad Controller para Ulanzi D200 - Instalador Inno Setup
; Compilar com: iscc setup.iss

#define MyAppName "SoundPad Controller for Ulanzi"
#ifndef MyAppVersion
  #define MyAppVersion "1.0.0"
#endif
#define MyAppPublisher "Felipe Nobre"
#define MyAppURL "https://github.com/FelipeNobreC/ulanzi-soundpad-plugin"
#define PluginFolder "com.ulanzi.soundpad.ulanziPlugin"
#define UlanziExe "UlanziDeck.exe"

[Setup]
AppId={{7E1C4B7A-9A2D-4A6B-B3F0-52C1A4E8D9F3}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
DefaultDirName={userappdata}\Ulanzi\UlanziDeck\Plugins\{#PluginFolder}
DisableProgramGroupPage=yes
DisableDirPage=yes
OutputDir=output
OutputBaseFilename=SoundPadController-Setup-{#MyAppVersion}
Compression=lzma
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
UninstallDisplayName={#MyAppName}

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Files]
Source: "..\{#PluginFolder}\manifest.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\{#PluginFolder}\assets\*"; DestDir: "{app}\assets"; Flags: ignoreversion recursesubdirs
Source: "..\{#PluginFolder}\libs\*"; DestDir: "{app}\libs"; Flags: ignoreversion recursesubdirs
Source: "..\{#PluginFolder}\plugin\*"; DestDir: "{app}\plugin"; Flags: ignoreversion recursesubdirs
Source: "..\{#PluginFolder}\node_modules\*"; DestDir: "{app}\node_modules"; Flags: ignoreversion recursesubdirs
Source: "..\{#PluginFolder}\property-inspector\*"; DestDir: "{app}\property-inspector"; Flags: ignoreversion recursesubdirs
Source: "..\{#PluginFolder}\en.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\{#PluginFolder}\pt_BR.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\{#PluginFolder}\pt_PT.json"; DestDir: "{app}"; Flags: ignoreversion

[Code]
var
  RestartCheckBox: TNewCheckBox;

function FindUlanziPath(): String;
var
  Path: String;
begin
  Path := ExpandConstant('{commonpf32}') + '\Ulanzi Studio\UlanziDeck.exe';
  if FileExists(Path) then begin
    Result := Path;
    Exit;
  end;
  Path := ExpandConstant('{localappdata}') + '\Programs\Ulanzi\UlanziDeck.exe';
  if FileExists(Path) then begin
    Result := Path;
    Exit;
  end;
  Path := ExpandConstant('{pf}') + '\Ulanzi\UlanziDeck.exe';
  if FileExists(Path) then begin
    Result := Path;
    Exit;
  end;
  Path := ExpandConstant('{localappdata}') + '\Ulanzi\UlanziDeck.exe';
  if FileExists(Path) then begin
    Result := Path;
    Exit;
  end;
  Result := '';
end;

procedure KillUlanzi();
var
  ResultCode: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'),
    '/F /IM {#UlanziExe}', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Sleep(1500);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Result := '';
  Exec(ExpandConstant('{sys}\cmd.exe'),
    '/C tasklist /FI "IMAGENAME eq {#UlanziExe}" /NH | findstr /I "{#UlanziExe}"',
    '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  if ResultCode = 0 then begin
    if MsgBox('Ulanzi Studio is currently running.' + #13#10 +
              'It must be closed to install the plugin.' + #13#10#13#10 +
              'Close it now?', mbConfirmation, MB_YESNO) = IDYES then
      KillUlanzi()
    else
      Result := 'Please close Ulanzi Studio and try again.';
  end;
end;

procedure InitializeWizard();
begin
  RestartCheckBox := TNewCheckBox.Create(WizardForm);
  RestartCheckBox.Parent := WizardForm.FinishedPage;
  RestartCheckBox.Left := WizardForm.RunList.Left;
  RestartCheckBox.Top := WizardForm.RunList.Top;
  RestartCheckBox.Width := WizardForm.RunList.Width;
  RestartCheckBox.Height := ScaleY(20);
  RestartCheckBox.Caption := 'Launch Ulanzi Studio';
  RestartCheckBox.Checked := True;
  WizardForm.RunList.Visible := False;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  UlanziPath: String;
  ResultCode: Integer;
begin
  if CurStep = ssPostInstall then begin
    if RestartCheckBox.Checked then begin
      UlanziPath := FindUlanziPath();
      if UlanziPath <> '' then
        Exec(UlanziPath, '', '', SW_SHOWNORMAL, ewNoWait, ResultCode);
    end;
  end;
end;

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
