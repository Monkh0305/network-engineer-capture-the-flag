$ErrorActionPreference = 'Stop'

$secure = Read-Host 'Paste the Singapore Transaction pooler URI (input is hidden)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $env:NETWORKCTF_SUPABASE_DATABASE_URL = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  & node --experimental-strip-types (Join-Path $PSScriptRoot 'seed-supabase-content.ts')
  if ($LASTEXITCODE -ne 0) { throw "Seed import failed (exit $LASTEXITCODE). Review the error and keep the current database unchanged until resolved." }
} finally {
  Remove-Item Env:NETWORKCTF_SUPABASE_DATABASE_URL -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
}
