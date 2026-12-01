$ErrorActionPreference = 'Stop'
$base = 'D:/devvv/MLO-content/mlo-teachers/evidencias/prueba-2026-11-30/guia-usuario-cms'
$qa = Join-Path $base 'revision/indice-guiaCMS'
$work = Join-Path $qa ('revision-' + [Guid]::NewGuid().ToString('N') + '.docx')
Copy-Item -LiteralPath (Join-Path $base 'guiaCMS.docx') -Destination $work
$app = $null
$doc = $null
try {
    $app = New-Object -ComObject Word.Application
    $app.Visible = $false
    $app.DisplayAlerts = 0
    $doc = $app.Documents.Open($work, $false, $true, $false)
    $doc.Repaginate()
    $map = [ordered]@{}
    $meta = Get-Content -LiteralPath (Join-Path $qa 'original.json') -Raw | ConvertFrom-Json
    foreach ($entry in $meta.capitulos) {
        $map[$entry.marcador] = $doc.Bookmarks.Item($entry.marcador).Range.Information(1)
    }
    $map | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $qa 'paginas.json') -Encoding utf8
    $doc.Fields.Update() | Out-Null
    $doc.Repaginate()
    $pdf = [System.IO.Path]::ChangeExtension($work, '.pdf')
    $doc.ExportAsFixedFormat($pdf,17,$false,0,0,1,9999,0,$true,$true,1,$true,$true,$false)
    Copy-Item -LiteralPath $pdf -Destination (Join-Path $qa 'guiaCMS.pdf') -Force
    [PSCustomObject]@{Paginas=$doc.ComputeStatistics(2); Entradas=$meta.capitulos.Count; PDF=(Join-Path $qa 'guiaCMS.pdf')} | ConvertTo-Json
} finally {
    if ($null -ne $doc) { $doc.Close($false); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($doc) }
    if ($null -ne $app) { $app.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) }
}
