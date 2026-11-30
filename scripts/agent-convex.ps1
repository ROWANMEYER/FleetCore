param([Parameter(Mandatory=$true,Position=0,ValueFromRemainingArguments=$true)][string[]]$Command)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
foreach($argument in $Command){if($argument -match '^--(prod|deployment|deployment-name|url|admin-key|env-file|configure|team|project)(=|$)'){throw 'Backend overrides are forbidden in this synthetic development wrapper.'}}
if($Command[0] -notin @('dev','env','run','codegen','function-spec')){throw 'Command is outside the local development allowlist.'}
$names=@('CONVEX_DEPLOYMENT','CONVEX_DEPLOY_KEY','CONVEX_DEPLOYMENT_TOKEN','CONVEX_SELF_HOSTED_URL','CONVEX_SELF_HOSTED_ADMIN_KEY','CONVEX_AGENT_MODE')
$saved=@{}
foreach($name in $names){$saved[$name]=[Environment]::GetEnvironmentVariable($name,'Process');[Environment]::SetEnvironmentVariable($name,$null,'Process')}
try {
  $key=(& wsl.exe -d AVATECH-Convex -u root --exec docker exec fleetcore-agent-foundation-backend ./generate_admin_key.sh | Out-String).Trim()
  if($LASTEXITCODE -ne 0 -or $key -notmatch '^[a-zA-Z0-9_-]+\|[a-zA-Z0-9+/=_-]+$'){throw 'Could not obtain the local administrator credential.'}
  $env:CONVEX_SELF_HOSTED_URL='http://127.0.0.1:3520'
  $env:CONVEX_SELF_HOSTED_ADMIN_KEY=$key
  $env:CONVEX_AGENT_MODE='anonymous'
  Push-Location $root
  try { & node.exe (Join-Path $root 'node_modules/convex/bin/main.js') @Command; if($LASTEXITCODE -ne 0){throw 'Local backend command failed.'} } finally {Pop-Location}
} finally {foreach($name in $names){[Environment]::SetEnvironmentVariable($name,$saved[$name],'Process')};$key=$null}
