$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$sourceDir = Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) '검증용 논문과 데이터'
$outputDir = Join-Path $PSScriptRoot 'fixtures'
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
function Read-Entry($zip, $path) {
    $entry = $zip.GetEntry($path)
    if ($null -eq $entry) { return $null }
    $reader = New-Object System.IO.StreamReader($entry.Open())
    try { return $reader.ReadToEnd() } finally { $reader.Dispose() }
}
$manifest = @()
foreach ($file in (Get-ChildItem -LiteralPath $sourceDir -File)) {
    $record = [ordered]@{name=$file.Name; sha256=(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLower(); bytes=$file.Length; kind=$file.Extension.TrimStart('.')}
    if ($file.Extension -eq '.xlsx') {
        $zip = [IO.Compression.ZipFile]::OpenRead($file.FullName)
        try {
            [xml]$workbook = Read-Entry $zip 'xl/workbook.xml'
            [xml]$relationships = Read-Entry $zip 'xl/_rels/workbook.xml.rels'
            $relMap = @{}
            foreach ($rel in $relationships.Relationships.Relationship) { $relMap[$rel.Id] = $rel.Target }
            $shared = @()
            $sharedRaw = Read-Entry $zip 'xl/sharedStrings.xml'
            if ($sharedRaw) {
                [xml]$sharedXml = $sharedRaw
                foreach ($si in $sharedXml.sst.si) { $shared += $si.InnerText }
            }
            $sheets = @()
            foreach ($sheet in $workbook.workbook.sheets.sheet) {
                $target = $relMap[$sheet.GetAttribute('id','http://schemas.openxmlformats.org/officeDocument/2006/relationships')]
                if ($target.StartsWith('/')) { $entryPath = $target.TrimStart('/') } else { $entryPath = 'xl/' + $target }
                [xml]$sheetXml = Read-Entry $zip $entryPath
                $cells = @()
                foreach ($row in $sheetXml.worksheet.sheetData.row) {
                    foreach ($cell in $row.c) {
                        $type = $cell.GetAttribute('t')
                        $value = $cell.v
                        if ($type -eq 's') { $value = $shared[[int]$value] }
                        elseif ($type -eq 'inlineStr') { $value = $cell.is.InnerText }
                        elseif ($null -ne $value) { $value = [string]$value }
                        if ($null -ne $value -and $value -ne '') { $cells += [ordered]@{cell=$cell.r; value=$value; storage_type=$type; formula=[string]$cell.f} }
                    }
                }
                $sheets += [ordered]@{name=$sheet.name; dimension=[string]$sheetXml.worksheet.dimension.ref; populated_cells=$cells.Count; cells=$cells}
            }
            $fixtureName = $file.BaseName + '.json'
            [ordered]@{source=$file.Name; sha256=$record.sha256; extraction='OOXML literal values; numeric values retained as source strings; no fitting or unit conversion'; sheets=$sheets} | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $outputDir $fixtureName) -Encoding UTF8
            $record.sheets = @($sheets | ForEach-Object { [ordered]@{name=$_.name; dimension=$_.dimension; populated_cells=$_.populated_cells} })
            $record.fixture = 'fixtures/' + $fixtureName
        } finally { $zip.Dispose() }
    }
    $manifest += $record
}
[ordered]@{source_directory='검증용 논문과 데이터'; generated_utc=[DateTime]::UtcNow.ToString('o'); sources=$manifest} | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'source_manifest.json') -Encoding UTF8

