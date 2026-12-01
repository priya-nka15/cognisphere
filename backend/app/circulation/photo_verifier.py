"""Verification utilities for student online book renewal via GPS photo."""

from __future__ import annotations

import asyncio
import base64
import difflib
import os
import re
import shutil
import struct
import subprocess
import tempfile
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from app.core.config import get_settings
from app.core.exceptions import ValidationError
from app.core.logging import get_logger

logger = get_logger("circulation.photo_verifier")

MAX_TIME_DIFF_MINUTES = 20

STOP_WORDS = {
    "a",
    "an",
    "the",
    "of",
    "to",
    "in",
    "on",
    "for",
    "and",
    "or",
    "with",
    "by",
    "from",
    "edition",
    "ed",
    "vol",
    "volume",
}


@dataclass
class PhotoVerificationResult:
    """Result of verifying a student's uploaded GPS book photo."""

    book_title_matched: bool
    matched_tokens: list[str]
    verified_timestamp: datetime
    timestamp_source: str
    ocr_text_preview: str


def _detect_image_extension(data: bytes) -> str | None:
    """Validate basic image magic bytes and return file extension."""
    if len(data) < 12:
        return None
    if data[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return ".png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    if data[:2] == b"BM":
        return ".bmp"
    return None


def _parse_exif_datetime(raw: str) -> datetime | None:
    """Parse standard EXIF datetime format 'YYYY:MM:DD HH:MM:SS'."""
    cleaned = raw.strip().strip("\x00").strip()
    for fmt in ("%Y:%m:%d %H:%M:%S", "%Y-%m-%d %H:%M:%S", "%Y/%m/%d %H:%M:%S"):
        try:
            return datetime.strptime(cleaned[:19], fmt)
        except ValueError:
            continue
    return None


def extract_exif_timestamps(data: bytes) -> list[datetime]:
    """Extract DateTimeOriginal / DateTimeDigitized / DateTime from JPEG EXIF bytes."""
    if len(data) < 4 or data[:2] != b"\xff\xd8":
        return []

    timestamps: list[datetime] = []
    pos = 2
    length = len(data)

    while pos + 4 <= length:
        if data[pos] != 0xFF:
            break
        marker = data[pos + 1]
        pos += 2
        if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
            continue
        if pos + 2 > length:
            break
        seg_len = struct.unpack(">H", data[pos : pos + 2])[0]
        if seg_len < 2 or pos + seg_len > length:
            break
        seg_data = data[pos + 2 : pos + seg_len]
        pos += seg_len

        if marker == 0xE1 and seg_data.startswith(b"Exif\x00\x00"):
            tiff = seg_data[6:]
            if len(tiff) < 8:
                continue
            endian = "<" if tiff[:2] == b"II" else ">" if tiff[:2] == b"MM" else None
            if not endian:
                continue
            try:
                ifd0_offset = struct.unpack(f"{endian}I", tiff[4:8])[0]
                _read_tiff_ifd(tiff, ifd0_offset, endian, timestamps, follow_exif_subifd=True)
            except struct.error:
                continue
            break

    return timestamps


def _read_tiff_ifd(
    tiff: bytes,
    offset: int,
    endian: str,
    timestamps: list[datetime],
    follow_exif_subifd: bool,
) -> None:
    if offset + 2 > len(tiff):
        return
    num_entries = struct.unpack(f"{endian}H", tiff[offset : offset + 2])[0]
    entry_base = offset + 2
    exif_subifd_offset: int | None = None

    for i in range(num_entries):
        entry_off = entry_base + i * 12
        if entry_off + 12 > len(tiff):
            break
        tag, field_type, count, value_or_offset = struct.unpack(
            f"{endian}HHII", tiff[entry_off : entry_off + 12]
        )
        if tag == 0x8769 and follow_exif_subifd:
            exif_subifd_offset = value_or_offset
        elif tag in (0x0132, 0x9003, 0x9004) and field_type == 2 and count >= 19:
            str_off = value_or_offset
            if str_off + count <= len(tiff):
                raw_val = tiff[str_off : str_off + count].decode("ascii", errors="ignore")
                parsed = _parse_exif_datetime(raw_val)
                if parsed is not None:
                    timestamps.append(parsed)

    if exif_subifd_offset is not None:
        _read_tiff_ifd(tiff, exif_subifd_offset, endian, timestamps, follow_exif_subifd=False)


def _run_subprocess_sync(
    cmd: list[str],
    env: dict[str, str] | None = None,
) -> tuple[int, str, str]:
    """Run subprocess synchronously (safe inside asyncio.to_thread on Windows SelectorEventLoop)."""
    result = subprocess.run(
        cmd,
        env=env,
        capture_output=True,
        timeout=45,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        check=False,
    )
    return (
        result.returncode,
        result.stdout.decode("utf-8", errors="ignore").strip(),
        result.stderr.decode("utf-8", errors="ignore").strip(),
    )


async def _run_windows_ocr(image_path: str) -> str:
    """Extract text from an image using built-in Windows 10/11 WinRT OCR.

    Runs multiple orientations (full image + cropped/deskewed book region)
    so tilted book covers and horizontal GPS overlays are both captured.
    """
    ps_candidates = [
        r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe",
        shutil.which("powershell.exe"),
        shutil.which("powershell"),
    ]
    ps_exe = next((p for p in ps_candidates if p and os.path.exists(p)), None)
    if not ps_exe:
        return ""

    script = r"""
$ErrorActionPreference = 'Stop'
$ImagePath = $env:OLS_OCR_IMAGE_PATH
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Drawing
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Storage.FileAccessMode, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapPixelFormat, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapAlphaMode, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult, Windows.Media.Ocr, ContentType=WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType=WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    $netTask.Result
}

$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $engine) {
    $lang = [Windows.Globalization.Language]::new('en-US')
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
}
if ($null -eq $engine) {
    throw 'Windows OCR engine unavailable'
}

function Invoke-OcrFile([string]$Path) {
    $stream = $null
    $bitmap = $null
    $ocrBitmap = $null
    try {
        $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)) ([Windows.Storage.StorageFile])
        $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
        $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        if ($bitmap.BitmapPixelFormat -ne [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8 -or $bitmap.BitmapAlphaMode -eq [Windows.Graphics.Imaging.BitmapAlphaMode]::Straight) {
            $ocrBitmap = [Windows.Graphics.Imaging.SoftwareBitmap]::Convert(
                $bitmap,
                [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,
                [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied
            )
            $ocrResult = Await ($engine.RecognizeAsync($ocrBitmap)) ([Windows.Media.Ocr.OcrResult])
        } else {
            $ocrResult = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
        }
        return $ocrResult.Text
    } catch {
        return ""
    } finally {
        if ($null -ne $ocrBitmap) { $ocrBitmap.Dispose() }
        if ($null -ne $bitmap) { $bitmap.Dispose() }
        if ($null -ne $stream) { $stream.Dispose() }
    }
}

$texts = New-Object System.Collections.Generic.List[string]
$texts.Add((Invoke-OcrFile $ImagePath))

$orig = $null
$tempFiles = New-Object System.Collections.Generic.List[string]
$invContrastAttr = $null
$highContrastAttr = $null
try {
    $orig = [System.Drawing.Image]::FromFile($ImagePath)
    $iw = $orig.Width
    $ih = $orig.Height

    # High-contrast inverted grayscale: white/light text on blue/dark covers -> black on white
    $invMat = New-Object System.Drawing.Imaging.ColorMatrix
    $invMat.Matrix00 = -0.75; $invMat.Matrix01 = -0.75; $invMat.Matrix02 = -0.75
    $invMat.Matrix10 = -1.48; $invMat.Matrix11 = -1.48; $invMat.Matrix12 = -1.48
    $invMat.Matrix20 = -0.27; $invMat.Matrix21 = -0.27; $invMat.Matrix22 = -0.27
    $invMat.Matrix33 = 1; $invMat.Matrix44 = 1
    $invMat.Matrix40 = 1.85; $invMat.Matrix41 = 1.85; $invMat.Matrix42 = 1.85
    $invContrastAttr = New-Object System.Drawing.Imaging.ImageAttributes
    $invContrastAttr.SetColorMatrix($invMat)

    # High-contrast normal grayscale: dark text on white/light covers -> crisp black on white
    $hcMat = New-Object System.Drawing.Imaging.ColorMatrix
    $hcMat.Matrix00 = 0.66; $hcMat.Matrix01 = 0.66; $hcMat.Matrix02 = 0.66
    $hcMat.Matrix10 = 1.30; $hcMat.Matrix11 = 1.30; $hcMat.Matrix12 = 1.30
    $hcMat.Matrix20 = 0.24; $hcMat.Matrix21 = 0.24; $hcMat.Matrix22 = 0.24
    $hcMat.Matrix33 = 1; $hcMat.Matrix44 = 1
    $hcMat.Matrix40 = -0.55; $hcMat.Matrix41 = -0.55; $hcMat.Matrix42 = -0.55
    $highContrastAttr = New-Object System.Drawing.Imaging.ImageAttributes
    $highContrastAttr.SetColorMatrix($hcMat)

    function Invoke-CropOcr([int]$sx, [int]$sy, [int]$cw, [int]$ch, [float]$angle, [float]$yStretch, [int]$targetMaxDim, $attr) {
        $scale = $targetMaxDim / [Math]::Max($cw, $ch)
        if ($scale -gt 1.5) { $scale = 1.5 }
        $sw = [Math]::Max(1, [int]($cw * $scale))
        $sh = [Math]::Max(1, [int]($ch * $scale * $yStretch))
        # Use diagonal canvas size for 90/180/270 or tilted rotations so corners never clip
        $rad = [Math]::Abs($angle) * [Math]::PI / 180.0
        $outW = [Math]::Max(1, [int]([Math]::Ceiling($sw * [Math]::Abs([Math]::Cos($rad)) + $sh * [Math]::Abs([Math]::Sin($rad)))))
        $outH = [Math]::Max(1, [int]([Math]::Ceiling($sw * [Math]::Abs([Math]::Sin($rad)) + $sh * [Math]::Abs([Math]::Cos($rad)))))

        $tmpPng = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), ("ols_ocr_" + [System.Guid]::NewGuid().ToString("N") + ".png"))
        $tempFiles.Add($tmpPng)
        $bmp = $null
        $g = $null
        try {
            $bmp = New-Object System.Drawing.Bitmap($outW, $outH, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
            $g = [System.Drawing.Graphics]::FromImage($bmp)
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.Clear([System.Drawing.Color]::White)
            $g.TranslateTransform($outW / 2.0, $outH / 2.0)
            if ($angle -ne 0) {
                $g.RotateTransform($angle)
            }
            $g.TranslateTransform(-$sw / 2.0, -$sh / 2.0)
            $destRect = New-Object System.Drawing.Rectangle(0, 0, $sw, $sh)
            if ($null -ne $attr) {
                $g.DrawImage($orig, $destRect, $sx, $sy, $cw, $ch, [System.Drawing.GraphicsUnit]::Pixel, $attr)
            } else {
                $g.DrawImage($orig, $destRect, $sx, $sy, $cw, $ch, [System.Drawing.GraphicsUnit]::Pixel)
            }
            $bmp.Save($tmpPng, [System.Drawing.Imaging.ImageFormat]::Png)
        } finally {
            if ($null -ne $g) { $g.Dispose() }
            if ($null -ne $bmp) { $bmp.Dispose() }
        }
        return (Invoke-OcrFile $tmpPng)
    }

    # 1. Upscaled bottom 28% strip for crisp GPS date/time stamp extraction
    $by = [int]($ih * 0.72)
    $texts.Add((Invoke-CropOcr 0 $by $iw ($ih - $by) 0 1.0 1600 $invContrastAttr))

    # 2. Desk book region (top 85%) across all angles + perspective vertical stretch + both contrast modes
    $bookH = [Math]::Max(1, [int]($ih * 0.85))
    foreach ($angle in @(0, 10, -10, 20, -20)) {
        $texts.Add((Invoke-CropOcr 0 0 $iw $bookH $angle 1.35 1250 $invContrastAttr))
        $texts.Add((Invoke-CropOcr 0 0 $iw $bookH $angle 1.35 1250 $highContrastAttr))
    }
    foreach ($angle in @(90, -90, 180)) {
        $texts.Add((Invoke-CropOcr 0 0 $iw $bookH $angle 1.0 1200 $invContrastAttr))
        $texts.Add((Invoke-CropOcr 0 0 $iw $bookH $angle 1.0 1200 $highContrastAttr))
    }
} catch {
    $texts.Add(("OCR_CROP_ERR: " + $_.Exception.Message))
} finally {
    if ($null -ne $invContrastAttr) { $invContrastAttr.Dispose() }
    if ($null -ne $highContrastAttr) { $highContrastAttr.Dispose() }
    if ($null -ne $orig) { $orig.Dispose() }
    foreach ($tf in $tempFiles) {
        if (Test-Path $tf) { Remove-Item -LiteralPath $tf -Force -ErrorAction SilentlyContinue }
    }
}

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Write-Output ($texts -join "`n")
"""
    encoded_cmd = base64.b64encode(script.encode("utf-16-le")).decode("ascii")
    env = os.environ.copy()
    env["OLS_OCR_IMAGE_PATH"] = image_path

    returncode, stdout, stderr = await asyncio.to_thread(
        _run_subprocess_sync,
        [
            ps_exe,
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-EncodedCommand",
            encoded_cmd,
        ],
        env,
    )
    if returncode != 0:
        logger.warning("Windows OCR failed", extra={"error": stderr})
        return ""
    return stdout


async def _run_tesseract_ocr(image_path: str) -> str:
    """Fallback OCR using tesseract CLI if installed."""
    tesseract_exe = shutil.which("tesseract")
    if not tesseract_exe:
        return ""
    returncode, stdout, _ = await asyncio.to_thread(
        _run_subprocess_sync,
        [tesseract_exe, image_path, "stdout"],
    )
    if returncode != 0:
        return ""
    return stdout


async def extract_text_from_image(data: bytes, ext: str) -> str:
    """Extract visible text from uploaded image bytes using local OCR."""
    tmp_path: str | None = None
    try:
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
            tmp.write(data)
            tmp_path = tmp.name

        text = await _run_windows_ocr(tmp_path)
        if not text:
            text = await _run_tesseract_ocr(tmp_path)
        return text
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass


def _tokenize_title(text: str) -> list[str]:
    """Return meaningful lowercase alphanumeric words from a book title."""
    cleaned = re.sub(r"\([^)]*\)", " ", text)
    tokens = re.findall(r"[a-z0-9]+", cleaned.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOP_WORDS]


def _token_matches_ocr(target: str, ocr_tokens: list[str], ocr_flat: str) -> bool:
    """Check if a title token appears in OCR output (exact or slight OCR typo match)."""
    if target in ocr_tokens or (len(target) >= 4 and target in ocr_flat):
        return True
    threshold = 0.78 if len(target) >= 6 else 0.82
    if len(target) >= 4:
        for candidate in ocr_tokens:
            if abs(len(candidate) - len(target)) <= 2:
                if difflib.SequenceMatcher(None, target, candidate).ratio() >= threshold:
                    return True
    return False


def match_book_title(
    expected_title: str,
    ocr_text: str,
    author_names: list[str] | None = None,
) -> tuple[bool, list[str]]:
    """Verify that the borrowed book's title appears in the uploaded image text."""
    if not ocr_text.strip():
        return False, []

    ocr_tokens = re.findall(r"[a-z0-9]+", ocr_text.lower())
    ocr_flat = "".join(ocr_tokens)

    # Check primary title before ':' or '—' as well as full title
    primary_segment = re.split(r"[:—–]", expected_title, maxsplit=1)[0]
    candidate_token_lists = []
    primary_tokens = _tokenize_title(primary_segment)
    full_tokens = _tokenize_title(expected_title)
    if primary_tokens:
        candidate_token_lists.append(primary_tokens)
    if full_tokens and full_tokens != primary_tokens:
        candidate_token_lists.append(full_tokens)

    best_matched: list[str] = []
    for title_tokens in candidate_token_lists:
        matched = [t for t in title_tokens if _token_matches_ocr(t, ocr_tokens, ocr_flat)]
        if len(matched) > len(best_matched):
            best_matched = matched
        n = len(title_tokens)
        required = n if n <= 2 else (2 if n == 3 and any(len(m) >= 7 for m in matched) else (3 if n == 3 else max(2, (n + 1) // 2)))
        if len(matched) >= required:
            return True, matched

    # Supporting check: at least 1 distinctive title word (>=5 chars) AND a matching author surname
    if author_names and any(len(m) >= 5 for m in best_matched):
        surnames = []
        for author in author_names:
            parts = re.findall(r"[a-z0-9]+", author.lower())
            if parts and len(parts[-1]) >= 4:
                surnames.append(parts[-1])
        matched_authors = [s for s in surnames if _token_matches_ocr(s, ocr_tokens, ocr_flat)]
        if matched_authors:
            return True, best_matched + matched_authors

    return False, best_matched


def extract_ocr_timestamps(ocr_text: str) -> list[tuple[datetime, bool]]:
    """Extract (datetime, has_explicit_time) candidates from GPS watermark OCR text."""
    candidates: list[tuple[datetime, bool]] = []
    # Strip timezone offsets like 'GMT +05:30' or 'UTC-04:00' so '+05:30' isn't parsed as a clock time
    cleaned = re.sub(r"\b(?:GMT|UTC)\s*[+-]?\s*\d{1,2}:?\d{2}\b", " ", ocr_text, flags=re.IGNORECASE)
    text = re.sub(r"\s+", " ", cleaned.replace("|", " ")).strip()

    # Collect standalone times in case date and time appear on separate watermark lines
    standalone_times: list[tuple[str, str, str | None, str | None]] = [
        (m.group(1), m.group(2), m.group(3), m.group(4))
        for m in re.finditer(r"\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\b", text, re.IGNORECASE)
    ]

    def _add_date_candidates(
        year: int,
        month: int,
        day: int,
        hour_s: str | None,
        min_s: str | None,
        sec_s: str | None,
        ampm: str | None,
    ) -> None:
        if hour_s is not None:
            dt = _build_datetime(year, month, day, hour_s, min_s, sec_s, ampm)
            if dt is not None:
                candidates.append((dt, True))
        else:
            dt_date = _build_datetime(year, month, day, None, None, None, None)
            if dt_date is not None:
                candidates.append((dt_date, False))
                for h_s, m_s, s_s, ap in standalone_times:
                    dt_with_time = _build_datetime(year, month, day, h_s, m_s, s_s, ap)
                    if dt_with_time is not None:
                        candidates.append((dt_with_time, True))

    # Pattern 1: YYYY-MM-DD or YYYY/MM/DD with optional time
    for m in re.finditer(
        r"\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?",
        text,
        re.IGNORECASE,
    ):
        _add_date_candidates(
            int(m.group(1)), int(m.group(2)), int(m.group(3)),
            m.group(4), m.group(5), m.group(6), m.group(7),
        )

    # Pattern 2: DD/MM/YYYY (or 2-digit YY) or MM/DD/YYYY with optional time
    for m in re.finditer(
        r"\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:[\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?",
        text,
        re.IGNORECASE,
    ):
        a, b, year_raw = int(m.group(1)), int(m.group(2)), int(m.group(3))
        year = year_raw + 2000 if year_raw < 100 else year_raw
        for month, day in ((b, a), (a, b)):
            _add_date_candidates(year, month, day, m.group(4), m.group(5), m.group(6), m.group(7))

    # Pattern 3: DD Mon YYYY (e.g. 01 Dec 2026 12:05 PM)
    month_map = {
        "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
        "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
    }
    for m in re.finditer(
        r"\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s,]+(\d{2,4})(?:[\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?",
        text,
        re.IGNORECASE,
    ):
        day = int(m.group(1))
        month = month_map[m.group(2).lower()[:3]]
        year_raw = int(m.group(3))
        year = year_raw + 2000 if year_raw < 100 else year_raw
        _add_date_candidates(year, month, day, m.group(4), m.group(5), m.group(6), m.group(7))

    # Pattern 4: Mon DD, YYYY (e.g. Dec 01, 2026 12:05 PM)
    for m in re.finditer(
        r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})[\s,]+(\d{2,4})(?:[\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?",
        text,
        re.IGNORECASE,
    ):
        month = month_map[m.group(1).lower()[:3]]
        day = int(m.group(2))
        year_raw = int(m.group(3))
        year = year_raw + 2000 if year_raw < 100 else year_raw
        _add_date_candidates(year, month, day, m.group(4), m.group(5), m.group(6), m.group(7))

    return candidates


def _build_datetime(
    year: int,
    month: int,
    day: int,
    hour_s: str | None,
    min_s: str | None,
    sec_s: str | None,
    ampm: str | None,
) -> datetime | None:
    try:
        hour = int(hour_s) if hour_s is not None else 0
        minute = int(min_s) if min_s is not None else 0
        second = int(sec_s) if sec_s is not None else 0
        if ampm:
            ampm_u = ampm.upper()
            if ampm_u == "PM" and hour < 12:
                hour += 12
            elif ampm_u == "AM" and hour == 12:
                hour = 0
        return datetime(year, month, day, hour, minute, second)
    except ValueError:
        return None


def verify_photo_timing(
    exif_timestamps: list[datetime],
    ocr_timestamps: list[tuple[datetime, bool]],
) -> tuple[datetime, str]:
    """Verify that the photo's GPS/capture time closely matches the current renewal upload time."""
    now_local = datetime.now()
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    max_diff = timedelta(minutes=MAX_TIME_DIFF_MINUTES)

    all_candidates: list[tuple[datetime, bool, str]] = [
        (ts, True, "exif") for ts in exif_timestamps
    ] + [(ts, has_time, "gps_watermark") for ts, has_time in ocr_timestamps]

    if not all_candidates:
        raise ValidationError(
            "Photo timing check failed: no date/time stamp was found in the GPS photo or EXIF metadata."
        )

    timed_candidates = [(ts, source) for ts, has_time, source in all_candidates if has_time]
    if not timed_candidates:
        raise ValidationError(
            "Photo timing check failed: GPS photo must include both date and time matching the current renewal time."
        )

    best_recent: tuple[datetime, str, float] | None = None
    closest_seen: tuple[datetime, float] | None = None

    for ts, source in timed_candidates:
        for ref_now in (now_local, now_utc):
            diff_secs = abs((ref_now - ts).total_seconds())
            if closest_seen is None or diff_secs < closest_seen[1]:
                closest_seen = (ts, diff_secs)
            if abs(ref_now - ts) <= max_diff:
                if best_recent is None or diff_secs < best_recent[2]:
                    best_recent = (ts, source, diff_secs)

    if best_recent is not None:
        return best_recent[0], best_recent[1]

    sample_ts = closest_seen[0].strftime("%Y-%m-%d %H:%M") if closest_seen else "unknown"
    now_str = now_local.strftime("%Y-%m-%d %H:%M")
    raise ValidationError(
        f"Photo timing mismatch: GPS photo time ({sample_ts}) must match the renewal upload time ({now_str}) within ±{MAX_TIME_DIFF_MINUTES} minutes."
    )


async def verify_gps_book_photo(
    photo_bytes: bytes,
    expected_book_title: str,
    author_names: list[str] | None = None,
) -> PhotoVerificationResult:
    """Verify uploaded GPS book photo matches the book title and has valid recent timing."""
    settings = get_settings()
    if not photo_bytes:
        raise ValidationError("Uploaded GPS book photo is empty.")
    if len(photo_bytes) > settings.max_upload_bytes:
        raise ValidationError(
            f"Photo exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB."
        )

    ext = _detect_image_extension(photo_bytes)
    if not ext:
        raise ValidationError("Invalid image format. Please upload a JPG, PNG, WEBP, or BMP photo.")

    ocr_text = await extract_text_from_image(photo_bytes, ext)
    if not ocr_text:
        raise ValidationError(
            "Could not read text from the uploaded photo. Upload a clear GPS photo showing the book title and timestamp."
        )

    matched, matched_tokens = match_book_title(
        expected_book_title,
        ocr_text,
        author_names=author_names,
    )
    if not matched:
        unique_lines: list[str] = []
        seen_lines: set[str] = set()
        for line in ocr_text.splitlines():
            clean_line = re.sub(r"\s+", " ", line).strip()
            if clean_line and clean_line.lower() not in seen_lines:
                seen_lines.add(clean_line.lower())
                unique_lines.append(clean_line)
        preview = " | ".join(unique_lines)[:280]
        raise ValidationError(
            f"Book name mismatch: could not verify '{expected_book_title}' in the uploaded photo. Detected text: \"{preview}\""
        )

    exif_timestamps = extract_exif_timestamps(photo_bytes)
    ocr_timestamps = extract_ocr_timestamps(ocr_text)
    verified_ts, ts_source = verify_photo_timing(exif_timestamps, ocr_timestamps)

    return PhotoVerificationResult(
        book_title_matched=True,
        matched_tokens=matched_tokens,
        verified_timestamp=verified_ts,
        timestamp_source=ts_source,
        ocr_text_preview=ocr_text[:300],
    )
