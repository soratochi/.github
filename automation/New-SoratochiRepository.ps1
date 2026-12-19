[CmdletBinding()]
param([Parameter(Mandatory,Position=0)][ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9_.-]*$')][string]$Name,[switch]$Npm)
$arguments=@('create',$Name)
if($Npm){$arguments+='--npm'}
node (Join-Path $PSScriptRoot 'manage.mjs') @arguments
if($LASTEXITCODE){throw 'Repository setup failed. Check current state before retrying.'}
