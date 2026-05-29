# Build-Workspace.ps1
# Automatically increments the patch version, compiles, and packages the VS Code extension into a .vsix file.

$ErrorActionPreference = "Stop"

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "   VS Code Extension Auto-Builder & Packager     " -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan

# 1. Locate package.json
$packageJsonPath = Join-Path $PSScriptRoot "package.json"
if (-not (Test-Path $packageJsonPath)) {
    Write-Error "Could not find package.json in the current directory."
}

# 2. Read and Increment Version
Write-Host "Step 1: Reading package.json..." -ForegroundColor Gray
$jsonContent = Get-Content -Raw -Path $packageJsonPath
$packageJson = $jsonContent | ConvertFrom-Json

$currentVersion = $packageJson.version
$versionParts = $currentVersion.Split('.')
if ($versionParts.Count -ne 3) {
    Write-Error "Invalid version format in package.json ($currentVersion). Expected major.minor.patch."
}

[int]$major = $versionParts[0]
[int]$minor = $versionParts[1]
[int]$patch = $versionParts[2]

$bumpChoice = Read-Host "Would you like to bump the patch version? ($currentVersion -> $major.$minor.$($patch + 1))? (y/N)"
if ($bumpChoice -eq 'y' -or $bumpChoice -eq 'Y') {
    $patch++
    $newVersion = "$major.$minor.$patch"
    Write-Host ">> Incrementing version: $currentVersion -> $newVersion" -ForegroundColor Green
    
    # Update and save package.json
    $packageJson.version = $newVersion
    $updatedJson = ConvertTo-Json -InputObject $packageJson -Depth 100
    [System.IO.File]::WriteAllText($packageJsonPath, $updatedJson)
    $versionBumped = $true
} else {
    $newVersion = $currentVersion
    Write-Host ">> Keeping current version: $newVersion" -ForegroundColor Green
    $versionBumped = $false
}

# 3. Compile and Bundle
Write-Host "`nStep 2: Compiling extension codebase..." -ForegroundColor Gray
npm run package

# 3.5 Optimize icon.png
$iconPath = Join-Path $PSScriptRoot "icon.png"
if (Test-Path $iconPath) {
    Write-Host "`nStep 2.5: Resizing & optimizing icon.png for Marketplace..." -ForegroundColor Gray
    try {
        Add-Type -AssemblyName System.Drawing
        
        # Load the image
        $img = [System.Drawing.Image]::FromFile($iconPath)
        
        # Only resize if it's not already 128x128 to avoid unnecessary work
        if ($img.Width -ne 128 -or $img.Height -ne 128) {
            Write-Host ">> Current size is $($img.Width)x$($img.Height). Resizing to 128x128 pixels..." -ForegroundColor Yellow
            $newImg = New-Object System.Drawing.Bitmap(128, 128)
            $g = [System.Drawing.Graphics]::FromImage($newImg)
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
            $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $g.DrawImage($img, 0, 0, 128, 128)
            
            # Dispose original handle so we can overwrite the file
            $img.Dispose()
            $g.Dispose()
            
            # Save to temporary file and move to destination
            $tempPath = Join-Path $PSScriptRoot "icon_opt.png"
            $newImg.Save($tempPath, [System.Drawing.Imaging.ImageFormat]::Png)
            $newImg.Dispose()
            
            Move-Item $tempPath $iconPath -Force
            Write-Host ">> Icon successfully resized and highly compressed!" -ForegroundColor Green
        } else {
            $img.Dispose()
            Write-Host ">> Icon is already optimized at 128x128 pixels!" -ForegroundColor Green
        }
    } catch {
        Write-Warning "Failed to optimize icon.png: $_"
    }
}

# 4. Packaging the VSIX using npx @vscode/vsce
Write-Host "`nStep 3: Generating .vsix packaging bundle..." -ForegroundColor Gray
npx -y @vscode/vsce package --allow-missing-repository

# 5. Optional Git Auto-Tagging
if ($versionBumped -and (Test-Path (Join-Path $PSScriptRoot ".git"))) {
    Write-Host "`nGit Repository Detected!" -ForegroundColor Gray
    $tagChoice = Read-Host "Would you like to automatically commit package.json and create Git tag v$newVersion? (y/N)"
    if ($tagChoice -eq 'y' -or $tagChoice -eq 'Y') {
        try {
            Write-Host "Staging and committing package.json..." -ForegroundColor Gray
            git add package.json
            git commit -m "chore: bump version to v$newVersion"
            
            Write-Host "Creating Git tag v$newVersion..." -ForegroundColor Gray
            git tag "v$newVersion"
            
            Write-Host ">> Successfully committed and created tag: v$newVersion" -ForegroundColor Green
            Write-Host ">> To trigger GitHub Releases and publish, run: git push origin main --tags" -ForegroundColor Yellow
        } catch {
            Write-Warning "Git tag creation failed: $_"
        }
    }
}

Write-Host "`n==================================================" -ForegroundColor Green
Write-Host " Build & Packaging completed successfully!" -ForegroundColor Green
Write-Host " New Extension Version: v$newVersion" -ForegroundColor Green
Write-Host " Install using: 'Install from VSIX' in VS Code!" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
