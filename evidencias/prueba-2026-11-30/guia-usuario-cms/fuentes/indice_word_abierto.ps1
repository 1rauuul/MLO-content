$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName Microsoft.VisualBasic
$path = 'D:/devvv/MLO-content/mlo-teachers/evidencias/prueba-2026-11-30/guia-usuario-cms/guiaCMS.docx'
$qa = 'D:/devvv/MLO-content/mlo-teachers/evidencias/prueba-2026-11-30/guia-usuario-cms/revision/indice-guiaCMS'
$doc = [Microsoft.VisualBasic.Interaction]::GetObject($path)
if ($doc.FullName -ine [System.IO.Path]::GetFullPath($path)) { throw 'Documento distinto al solicitado.' }
if ($doc.ReadOnly) { throw 'El documento está abierto como solo lectura.' }
if ($doc.TablesOfContents.Count -gt 0) { throw 'El documento ya contiene un índice nativo.' }
$app = $doc.Application
$before = $doc.Content.Text
$beforeTables = $doc.Tables.Count
$beforeImages = $doc.InlineShapes.Count
$first = $doc.Bookmarks.Item('cap_1').Range.Paragraphs.Item(1).Range
$start = $first.Start
$record = $false
try {
    $app.UndoRecord.StartCustomRecord('Añadir solo el índice')
    $record = $true
    $r = $doc.Range($start, $start)
    $r.InsertBefore("Índice`r")
    $title = $doc.Range($start, $start + 7)
    $title.Style = $doc.Styles.Item(-1)
    $title.Font.Name = 'Arial'
    $title.Font.Size = 19
    $title.Font.Bold = -1
    $title.Font.Color = 0
    $title.ParagraphFormat.OutlineLevel = 10
    $title.ParagraphFormat.SpaceAfter = 10
    $r = $doc.Range($start + 7, $start + 7)
    $toc = $doc.TablesOfContents.Add($r, $true, 1, 1, $false, '', $true, $true, '', $true, $true, $false)
    $toc.Range.Font.Name = 'Arial'
    $toc.Range.Font.Size = 11
    $toc.Range.Font.Color = 0
    $toc.Range.ParagraphFormat.SpaceAfter = 6
    $end = $toc.Range.Duplicate
    $end.Collapse(0)
    $end.InsertBreak(7)
    $doc.Repaginate()
    $toc.Update()
    $doc.Repaginate()
    $toc.UpdatePageNumbers()
    $after = $doc.Content.Text
    $addedLength = $after.Length - $before.Length
    $unchanged = $addedLength -gt 0 -and $after.Remove($start, $addedLength) -ceq $before
    if (-not $unchanged) { throw 'La comparación detectó un cambio fuera del índice.' }
    if ($doc.Tables.Count -ne $beforeTables -or $doc.InlineShapes.Count -ne $beforeImages) { throw 'Cambió el número de tablas o imágenes.' }
    $app.UndoRecord.EndCustomRecord()
    $record = $false
    $doc.Save()
    Copy-Item -LiteralPath $path -Destination (Join-Path $qa 'guiaCMS.docx') -Force
    $doc.ExportAsFixedFormat((Join-Path $qa 'guiaCMS.pdf'),17,$false,0,0,1,9999,0,$true,$true,1,$true,$true,$false)
    $result = [ordered]@{Archivo=$path; Indices=$doc.TablesOfContents.Count; Paginas=$doc.ComputeStatistics(2); ContenidoOriginalIntacto=$unchanged; Tablas=$beforeTables; Imagenes=$beforeImages; Indice=$toc.Range.Text}
    $result | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $qa 'verificacion_word.json') -Encoding utf8
    $result | ConvertTo-Json -Depth 4
} catch {
    if ($record) {
        $app.UndoRecord.EndCustomRecord()
        $doc.Undo(1) | Out-Null
    }
    throw
}
# Se conserva abierta la instancia de Word del usuario.
