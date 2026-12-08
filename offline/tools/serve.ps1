# serve.ps1 — 슈퍼앱 오프라인 시연용 정적 서버 (Windows PowerShell 5.1 이상, 설치·인터넷 불필요)
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\serve.ps1 [-Root 사이트폴더] [-Port 8765]
#
# - Node.js 가 없는 PC 용. Windows 에 기본으로 있는 .NET HttpListener 로 이 PC 안(localhost)에서만 연다.
# - 포트가 쓰이고 있으면 다음 번호를 쓴다(8765 → 8766 …). 창을 닫으면 종료.
# - 이 파일은 UTF-8(BOM) 이다. 메모장에서 고쳐 저장할 때도 인코딩을 바꾸지 말 것.
param(
  [string]$Root = '',
  [int]$Port = 8765
)
$ErrorActionPreference = 'Stop'
if (-not $Root) { $Root = Join-Path $PSScriptRoot '..\site' }
$Root = [IO.Path]::GetFullPath((Resolve-Path -LiteralPath $Root).Path).TrimEnd('\', '/')
if (-not (Test-Path -LiteralPath (Join-Path $Root 'index.html') -PathType Leaf)) {
  Write-Host "[시연 서버] 사이트 폴더를 찾지 못했습니다: $Root"
  exit 1
}

$types = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.wasm' = 'application/wasm'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.whl' = 'application/zip'; '.zip' = 'application/zip'
  '.gz' = 'application/gzip'; '.txt' = 'text/plain; charset=utf-8'; '.webmanifest' = 'application/manifest+json'
}

$listener = $null
for ($p = $Port; $p -lt $Port + 20; $p++) {
  $candidate = New-Object System.Net.HttpListener
  $candidate.Prefixes.Add("http://localhost:$p/")
  try {
    $candidate.Start()
    $listener = $candidate
    $Port = $p
    break
  } catch {
    $candidate.Close()
  }
}
if ($null -eq $listener) {
  Write-Host '[시연 서버] 포트를 열지 못했습니다. Node.js 를 설치하거나, PowerShell 을 관리자 권한으로 실행해 다시 시도하세요.'
  exit 1
}

$url = "http://localhost:$Port/"
Write-Host ''
Write-Host '  국가기술표준원 슈퍼앱 — 오프라인 시연 서버 (PowerShell)'
Write-Host "  주소: $url"
Write-Host '  인터넷 없이 동작합니다. 이 창을 닫으면 종료됩니다.'
Write-Host ''
Start-Process $url

$rootWithSep = $Root + [IO.Path]::DirectorySeparatorChar
$notFound = [Text.Encoding]::UTF8.GetBytes('not found')
try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response
    try {
      $rel = [Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')
      $path = [IO.Path]::GetFullPath([IO.Path]::Combine($Root, $rel))
      if (Test-Path -LiteralPath $path -PathType Container) { $path = Join-Path $path 'index.html' }
      $inside = $path.StartsWith($rootWithSep, [StringComparison]::OrdinalIgnoreCase)
      if (-not $inside -or -not (Test-Path -LiteralPath $path -PathType Leaf)) {
        $res.StatusCode = 404
        $res.ContentType = 'text/plain; charset=utf-8'
        $res.ContentLength64 = $notFound.Length
        $res.OutputStream.Write($notFound, 0, $notFound.Length)
      } else {
        $ext = [IO.Path]::GetExtension($path).ToLowerInvariant()
        if ($types.ContainsKey($ext)) { $res.ContentType = $types[$ext] } else { $res.ContentType = 'application/octet-stream' }
        $res.AddHeader('Cache-Control', 'no-cache')
        $fs = [IO.File]::OpenRead($path)
        try {
          $res.ContentLength64 = $fs.Length
          if ($req.HttpMethod -ne 'HEAD') { $fs.CopyTo($res.OutputStream) }
        } finally {
          $fs.Dispose()
        }
      }
    } catch {
      try { $res.StatusCode = 500 } catch { }
    } finally {
      try { $res.OutputStream.Close() } catch { }
    }
  }
} finally {
  $listener.Stop()
}
