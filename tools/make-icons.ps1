# Gera os icones do plugin (PNG) usando System.Drawing (GDI+).
# Uso: powershell -ExecutionPolicy Bypass -File make-icons.ps1

Add-Type -AssemblyName System.Drawing

$pluginRoot = Join-Path $PSScriptRoot "..\com.ulanzi.soundpad.ulanziPlugin"
$iconsDir   = Join-Path $pluginRoot "assets\icons"
$actionsDir = Join-Path $pluginRoot "assets\actions"
New-Item -ItemType Directory -Force $iconsDir | Out-Null
New-Item -ItemType Directory -Force $actionsDir | Out-Null

$bgColor     = [System.Drawing.Color]::FromArgb(255, 30, 31, 34)    # #1E1F22
$accent      = [System.Drawing.Color]::FromArgb(255, 255, 138, 0)   # #FF8A00
$grayGlyph   = [System.Drawing.Color]::FromArgb(255, 110, 112, 118)
$red         = [System.Drawing.Color]::FromArgb(255, 231, 76, 60)
$white       = [System.Drawing.Color]::White

function New-Canvas([int]$s) {
    $bmp = New-Object System.Drawing.Bitmap($s, $s)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    return @($bmp, $g)
}

function RoundedRect([System.Drawing.Graphics]$g, [System.Drawing.Color]$color, [float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $path.AddArc($x, $y, $d, $d, 180, 90)
    $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    $brush = New-Object System.Drawing.SolidBrush($color)
    $g.FillPath($brush, $path)
    $brush.Dispose(); $path.Dispose()
}

function P([float]$x, [float]$y, [int]$s) {
    return New-Object System.Drawing.PointF(($x * $s), ($y * $s))
}

function DrawGlyph([System.Drawing.Graphics]$g, [string]$kind, [int]$s, [System.Drawing.Color]$color) {
    $brush = New-Object System.Drawing.SolidBrush($color)
    $pen = New-Object System.Drawing.Pen($color, ([Math]::Max(2, 0.055 * $s)))
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

    switch ($kind) {
        'play' {
            $g.FillPolygon($brush, @((P 0.38 0.28 $s), (P 0.38 0.72 $s), (P 0.74 0.50 $s)))
        }
        'stop' {
            RoundedRect $g $color (0.34 * $s) (0.34 * $s) (0.32 * $s) (0.32 * $s) (0.04 * $s)
        }
        'pause' {
            RoundedRect $g $color (0.36 * $s) (0.30 * $s) (0.10 * $s) (0.40 * $s) (0.03 * $s)
            RoundedRect $g $color (0.54 * $s) (0.30 * $s) (0.10 * $s) (0.40 * $s) (0.03 * $s)
        }
        'next' {
            $g.FillPolygon($brush, @((P 0.30 0.30 $s), (P 0.30 0.70 $s), (P 0.62 0.50 $s)))
            RoundedRect $g $color (0.64 * $s) (0.30 * $s) (0.08 * $s) (0.40 * $s) (0.03 * $s)
        }
        'prev' {
            $g.FillPolygon($brush, @((P 0.70 0.30 $s), (P 0.70 0.70 $s), (P 0.38 0.50 $s)))
            RoundedRect $g $color (0.28 * $s) (0.30 * $s) (0.08 * $s) (0.40 * $s) (0.03 * $s)
        }
        'random' {
            $g.DrawLine($pen, (P 0.28 0.36 $s), (P 0.66 0.64 $s))
            $g.DrawLine($pen, (P 0.28 0.64 $s), (P 0.66 0.36 $s))
            # setas
            $g.FillPolygon($brush, @((P 0.62 0.28 $s), (P 0.76 0.36 $s), (P 0.62 0.44 $s)))
            $g.FillPolygon($brush, @((P 0.62 0.56 $s), (P 0.76 0.64 $s), (P 0.62 0.72 $s)))
        }
    }
    $brush.Dispose(); $pen.Dispose()
}

function Save-Png($bmp, $g, [string]$path) {
    $g.Dispose()
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "gerado: $path"
}

# ---- Imagens das teclas (196x196) + icones da lista de actions (72x72) ----
foreach ($size in @(196, 72)) {
    $dir = if ($size -eq 196) { $actionsDir } else { $iconsDir }
    foreach ($kind in @('play', 'stop', 'pause', 'next', 'prev', 'random')) {
        $bmp, $g = New-Canvas $size
        RoundedRect $g $bgColor 0 0 $size $size (0.12 * $size)
        DrawGlyph $g $kind $size $accent
        Save-Png $bmp $g (Join-Path $dir "$kind.png")
    }
}

# ---- Tecla desconectada (196x196): glifo cinza + circulo vermelho cortado ----
$bmp, $g = New-Canvas 196
RoundedRect $g $bgColor 0 0 196 196 24
DrawGlyph $g 'play' 196 $grayGlyph
$penR = New-Object System.Drawing.Pen($red, 10)
$g.DrawEllipse($penR, 49, 49, 98, 98)
$g.DrawLine($penR, 66, 132, 132, 66)
$penR.Dispose()
Save-Png $bmp $g (Join-Path $actionsDir "disconnected.png")

# ---- Icone do plugin e da categoria (72x72): fundo laranja, glifo branco ----
foreach ($name in @('pluginIcon', 'categoryIcon')) {
    $bmp, $g = New-Canvas 72
    RoundedRect $g $accent 0 0 72 72 12
    $brushW = New-Object System.Drawing.SolidBrush($white)
    $g.FillPolygon($brushW, @((P 0.28 0.28 72), (P 0.28 0.72 72), (P 0.58 0.50 72)))
    $penW = New-Object System.Drawing.Pen($white, 5)
    $penW.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $penW.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawArc($penW, (0.52 * 72), (0.30 * 72), (0.28 * 72), (0.40 * 72), -60, 120)
    $g.DrawArc($penW, (0.42 * 72), (0.36 * 72), (0.22 * 72), (0.28 * 72), -60, 120)
    $brushW.Dispose(); $penW.Dispose()
    Save-Png $bmp $g (Join-Path $iconsDir "$name.png")
}

Write-Host "OK - todos os icones gerados."
