"""Windows current-user DPAPI protection for the local SolarEdge login."""
import ctypes
import json
import os
from pathlib import Path
from ctypes import wintypes

PATH = Path(__file__).parent / '.solaredge-credentials'
PATHS = {
    'solar1': PATH,
    'solar2': Path(__file__).parent / '.solaredge-credentials-solar2',
    'wind': Path(__file__).parent / '.renom-credentials',
    'scada': Path(__file__).parent / '.scada-credentials',
}


class Blob(ctypes.Structure):
    _fields_ = [('size', wintypes.DWORD), ('data', ctypes.POINTER(ctypes.c_ubyte))]


def protect(raw, decrypt=False):
    if os.name != 'nt':
        raise RuntimeError('Automatic SolarEdge credentials require Windows DPAPI.')
    buffer = ctypes.create_string_buffer(raw)
    source = Blob(len(raw), ctypes.cast(buffer, ctypes.POINTER(ctypes.c_ubyte)))
    target = Blob()
    crypt = ctypes.windll.crypt32
    function = crypt.CryptUnprotectData if decrypt else crypt.CryptProtectData
    if not function(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(target)):
        raise RuntimeError('Windows could not unlock the SolarEdge credentials for this user.')
    try:
        return ctypes.string_at(target.data, target.size)
    finally:
        ctypes.windll.kernel32.LocalFree.argtypes = [ctypes.c_void_p]
        ctypes.windll.kernel32.LocalFree(target.data)


def store(username, password, account='solar1'):
    PATHS[account].write_bytes(protect(json.dumps(dict(username=username, password=password)).encode()))


def load(account='solar1'):
    path = PATHS[account]
    if not path.exists():
        raise ValueError('Automatic login has not been configured on this machine.')
    return json.loads(protect(path.read_bytes(), decrypt=True))
