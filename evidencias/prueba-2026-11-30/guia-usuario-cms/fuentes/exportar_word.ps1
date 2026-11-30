param([Parameter(Mandatory=$true)][string]$Documento)
$ErrorActionPreference = 'Stop'
$cmsGuideWord = $null
$cmsGuideDoc = $null
$cmsGuideStage = 'Preparar copia de exportación'
try {
    $cmsGuideRevision = Join-Path ([System.IO.Path]::GetDirectoryName($Documento)) 'revision'
    [void][System.IO.Directory]::CreateDirectory($cmsGuideRevision)
    $cmsGuideWork = Join-Path $cmsGuideRevision ('word-' + [Guid]::NewGuid().ToString('N') + '.docx')
    Copy-Item -LiteralPath $Documento -Destination $cmsGuideWork
    $cmsGuideStage = 'Abrir Word'
    $cmsGuideWord = New-Object -ComObject Word.Application
    $cmsGuideWord.Visible = $false
    $cmsGuideWord.DisplayAlerts = 0
    $cmsGuideStage = 'Abrir copia del documento'
    $cmsGuideDoc = $cmsGuideWord.Documents.Open($cmsGuideWork, $false, $false, $false)
    $cmsGuideStage = 'Actualizar campos'
    $cmsGuideDoc.Fields.Update() | Out-Null
    $cmsGuideStage = 'Repaginar'
    $cmsGuideDoc.Repaginate()
    # Los campos se actualizan para la exportación. El DOCX fuente conserva
    # sus valores de página iniciales y se mantiene fuera de una escritura COM.
    $cmsGuidePdf = [System.IO.Path]::ChangeExtension($Documento, '.pdf')
    $cmsGuideWorkPdf = [System.IO.Path]::ChangeExtension($cmsGuideWork, '.pdf')
    $cmsGuideStage = 'Exportar PDF nuevo'
    $cmsGuideDoc.ExportAsFixedFormat($cmsGuideWorkPdf, 17, $false, 0, 0, 1, 9999, 0, $true, $true, 1, $true, $true, $false)
    $cmsGuideStage = 'Copiar PDF final'
    Copy-Item -LiteralPath $cmsGuideWorkPdf -Destination $cmsGuidePdf -Force
    [PSCustomObject]@{ Documento=$Documento; PDF=$cmsGuidePdf; Paginas=$cmsGuideDoc.ComputeStatistics(2); SoloLectura=$cmsGuideDoc.ReadOnly; Proteccion=$cmsGuideDoc.ProtectionType } | ConvertTo-Json
} catch {
    throw "Etapa: $cmsGuideStage. $($_.Exception.Message)"
} finally {
    if ($null -ne $cmsGuideDoc) { $cmsGuideDoc.Close($false); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($cmsGuideDoc) }
    if ($null -ne $cmsGuideWord) { $cmsGuideWord.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($cmsGuideWord) }
}
