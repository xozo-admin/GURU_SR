# -*- mode: python ; coding: utf-8 -*-

import os
import subprocess
import sys
from pathlib import Path

# Stage the browser revision required by this build's Playwright driver.
browser_cache = Path(SPECPATH) / 'playwright-browsers'
subprocess.run(
    [sys.executable, '-m', 'playwright', 'install', 'chromium'],
    env={**os.environ, 'PLAYWRIGHT_BROWSERS_PATH': str(browser_cache)},
    check=True,
)
browser_datas = [
    (str(directory), f'playwright/driver/package/.local-browsers/{directory.name}')
    for directory in browser_cache.iterdir()
    if directory.is_dir() and directory.name.startswith(('chromium-', 'ffmpeg-'))
]

a = Analysis(
    ['run.py'],
    pathex=[],
    binaries=[],
    datas=browser_datas + [
        ('app/services/ultimo_assets', 'app/services/ultimo_assets'),
        ('test3.py', '.'),
    ],
    hiddenimports=[],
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
    a.binaries,
    a.datas,
    [],
    name='gurutex-api',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
