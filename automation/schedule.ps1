# Register only on the designated Windows maintenance machine.
$ErrorActionPreference='Stop'
$taskName='Soratochi-Privacy-Sync'
if(Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue){throw 'Task already exists'}
$node=(Get-Command node.exe).Source
$script=Join-Path $HOME '.soratochi/standard-b/manage.mjs'
if(!(Test-Path -LiteralPath $script)){throw 'Run setup first'}
$action=New-ScheduledTaskAction -Execute $node -Argument ('"'+$script+'" sync') -WorkingDirectory (Split-Path $script)
$trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddHours(6) -RepetitionInterval (New-TimeSpan -Hours 6)
$principal=New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Check soratochi public repositories and propose privacy repairs'|Out-Null
