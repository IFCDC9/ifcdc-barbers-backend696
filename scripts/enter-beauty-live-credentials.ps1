# Secure local entry for IFCDC Beauty Marketplace Live.
# Run this in a private PowerShell window. Do not paste values into chat.
# Writes only the gitignored file .env.beauty-live. Does not change booking PAYPAL_* or AURA settings.
# Does not enable live checkout.

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$target = Join-Path $repoRoot '.env.beauty-live'

function Read-SecretPlain([string]$Label) {
  $secure = Read-Host -Prompt $Label -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

Write-Host 'IFCDC Beauty Marketplace Live credential entry'
Write-Host 'Values stay on this machine. Live checkout remains disabled.'
Write-Host 'Leave a prompt blank only if you intend to stop.'
Write-Host ''

$clientId = (Read-SecretPlain 'BEAUTY_PAYPAL_CLIENT_ID').Trim()
$clientSecret = (Read-SecretPlain 'BEAUTY_PAYPAL_CLIENT_SECRET').Trim()
$partnerId = (Read-SecretPlain 'BEAUTY_PAYPAL_PARTNER_ID').Trim()
$bnCode = (Read-SecretPlain 'BEAUTY_PAYPAL_BN_CODE').Trim()
$webhookId = (Read-SecretPlain 'BEAUTY_PAYPAL_WEBHOOK_ID').Trim()

if (-not $clientId -or -not $clientSecret -or -not $partnerId -or -not $bnCode -or -not $webhookId) {
  Write-Host 'Entry stopped. One or more required Beauty live fields were empty.'
  exit 2
}

$lines = @(
  'BEAUTY_PAYPAL_ENV=live'
  "BEAUTY_PAYPAL_CLIENT_ID=$clientId"
  "BEAUTY_PAYPAL_CLIENT_SECRET=$clientSecret"
  "BEAUTY_PAYPAL_PARTNER_ID=$partnerId"
  "BEAUTY_PAYPAL_BN_CODE=$bnCode"
  "BEAUTY_PAYPAL_WEBHOOK_ID=$webhookId"
  'BEAUTY_LIVE_CREDENTIAL_CHECK=1'
)
$utf8 = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllLines($target, $lines, $utf8)

$acl = Get-Acl $target
$acl.SetAccessRuleProtection($true, $false)
$rule = New-Object System.Security.AccessControl.FileSystemAccessRule(
  [System.Security.Principal.WindowsIdentity]::GetCurrent().Name,
  'FullControl',
  'Allow'
)
$acl.AddAccessRule($rule)
Set-Acl -Path $target -AclObject $acl

$clientId = $null
$clientSecret = $null
$partnerId = $null
$bnCode = $null
$webhookId = $null

Write-Host ''
Write-Host 'Saved Beauty live fields to a local gitignored file.'
Write-Host 'BEAUTY_PAYPAL_CLIENT_ID present=True'
Write-Host 'BEAUTY_PAYPAL_CLIENT_SECRET present=True'
Write-Host 'BEAUTY_PAYPAL_PARTNER_ID present=True'
Write-Host 'BEAUTY_PAYPAL_BN_CODE present=True'
Write-Host 'BEAUTY_PAYPAL_WEBHOOK_ID present=True'
Write-Host 'BEAUTY_PAYPAL_ENV=live'
Write-Host 'BEAUTY_LIVE_CHECKOUT_ENABLED unset'
Write-Host 'Reply in chat only: credentials entered'
