# Converts .docx files to PDF using Microsoft Word (Windows only).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File to-pdf.ps1 a.docx b.docx ...
# Each PDF is written next to its .docx. Prints "OK <pdf>" or "FAIL <docx> <reason>".
$ErrorActionPreference = "Stop"
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  foreach ($docx in $args) {
    $full = (Resolve-Path -LiteralPath $docx).Path
    $pdf = [System.IO.Path]::ChangeExtension($full, ".pdf")
    try {
      $doc = $word.Documents.Open($full, $false, $true)
      $doc.ExportAsFixedFormat($pdf, 17)  # 17 = wdExportFormatPDF
      $doc.Close($false)
      Write-Output "OK $pdf"
    } catch {
      Write-Output "FAIL $full $($_.Exception.Message)"
    }
  }
} finally {
  $word.Quit()
}
