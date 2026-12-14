# Render mọi file .puml trong src/ ra png/ và svg/ (cần Java 8+ và plantuml.jar, không cần Graphviz)
# Tải plantuml.jar: https://github.com/plantuml/plantuml/releases (đã dùng bản 1.2025.4)
# Cách dùng: powershell -ExecutionPolicy Bypass -File render.ps1 [-Jar <đường dẫn plantuml.jar>] [-Filter <mẫu tên file>]
# Không truyền -Jar thì lấy biến môi trường PLANTUML_JAR, rồi tới plantuml.jar đặt cạnh script này.
param(
  [string]$Jar = "",
  [string]$Filter = "*.puml"
)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Jar) { $Jar = if ($env:PLANTUML_JAR) { $env:PLANTUML_JAR } else { Join-Path $root "plantuml.jar" } }
if (-not (Test-Path $Jar)) { Write-Output "Không thấy plantuml.jar ở $Jar. Truyền -Jar hoặc đặt PLANTUML_JAR."; exit 1 }
$src = Join-Path $root "src"
$files = Get-ChildItem $src -Filter $Filter | Where-Object { $_.Name -notlike "_*" } | ForEach-Object { $_.FullName }
if (-not $files) { Write-Output "Không có file nào khớp $Filter"; exit 0 }
New-Item -ItemType Directory -Force (Join-Path $root "png"), (Join-Path $root "svg") | Out-Null
# Locale en-US để số thứ tự message là "1." (locale vi-VN in ra "1,")
& java "-Duser.language=en" "-Duser.country=US" "-DPLANTUML_LIMIT_SIZE=16384" -jar $Jar -charset UTF-8 -tpng -o (Join-Path $root "png") $files
& java "-Duser.language=en" "-Duser.country=US" "-DPLANTUML_LIMIT_SIZE=16384" -jar $Jar -charset UTF-8 -tsvg -o (Join-Path $root "svg") $files
Get-ChildItem (Join-Path $root 'png'),(Join-Path $root 'svg') -Filter *.cmapx | Remove-Item -Force
