# -*- mode: python ; coding: utf-8 -*-

import sys
from pathlib import Path

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

ROOT = Path(SPECPATH).resolve()
IS_WINDOWS = sys.platform == "win32"

hiddenimports = collect_submodules("uvicorn")
hiddenimports += collect_submodules("passlib.handlers")
hiddenimports += collect_submodules("rapidocr_onnxruntime")
hiddenimports += ["windows_printing"]  # imported only when running on Windows
if IS_WINDOWS:
    hiddenimports += ["webview.platforms.winforms", "webview.platforms.edgechromium"]
elif sys.platform == "darwin":
    hiddenimports += ["webview.platforms.cocoa"]
else:
    hiddenimports += ["webview.platforms.gtk"]

a = Analysis(
    [str(ROOT / "backend" / "app.py")],
    pathex=[str(ROOT / "backend")],
    binaries=[],
    datas=[
        (str(ROOT / "frontend" / "dist"), "frontend/dist"),
        *collect_data_files("rapidocr_onnxruntime"),  # OCR models
        *collect_data_files("escpos"),
    ],
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    exclude_binaries=True,
    name="Venda",
    icon=str(ROOT / "venda.ico") if IS_WINDOWS else None,
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=not IS_WINDOWS,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)

# A folder, not a single file: a single file unpacks itself into the temporary
# folder at each start, and both systems delete old files from there, which
# would break an app left running for days. It also starts faster.
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name="Venda")
