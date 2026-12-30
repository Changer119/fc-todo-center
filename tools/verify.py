"""Static checks only. These do not replace Apple Gatekeeper or on-device tests."""
import hashlib
import plistlib
import struct
import zipfile
from pathlib import Path

def verify_main(binary, cpu, info, resources):
    magic, machine = struct.unpack_from('<II', binary)
    assert magic == 0xfeedfacf and machine == cpu
    offset = 32
    for _ in range(struct.unpack_from('<I', binary, 16)[0]):
        cmd, size = struct.unpack_from('<II', binary, offset)
        if cmd == 0x1d:
            start, length = struct.unpack_from('<II', binary, offset+8)
            signature = binary[start:start+length]
            break
        offset += size
    else:
        raise AssertionError('missing LC_CODE_SIGNATURE')
    magic, _, count = struct.unpack_from('>III', signature)
    assert magic == 0xfade0cc0
    slots = dict(struct.unpack_from('>II', signature, 12+8*i) for i in range(count))
    cd = signature[slots[0]:]
    magic, _, _, flags, hashes, _, specials, pages, limit = struct.unpack_from('>9I', cd)
    assert magic == 0xfade0c02 and flags & 2 and specials >= 3 and limit == start
    assert cd[36:38] == bytes([32,2])
    page = 1 << cd[39]
    assert pages == (limit+page-1)//page
    def check(index, data):
        pos = hashes+32*index
        assert hashlib.sha256(data).digest() == cd[pos:pos+32]
    for i in range(pages):
        check(i, binary[i*page:min(limit,(i+1)*page)])
    check(-1,info)
    check(-3,resources)

def verify(arch,cpu):
    archive = Path('dist/Qingji-Mac-'+arch+'.zip')
    with zipfile.ZipFile(archive, metadata_encoding='utf-8') as z:
        assert z.testzip() is None
        root = '轻记.app/Contents/'
        read = lambda name: z.read(root+name)
        info = read('Info.plist')
        assert plistlib.loads(info)['CFBundleIdentifier'] == 'app.fc.qingji'
        assert (z.getinfo(root+'MacOS/Electron').external_attr >> 16) & 0o111
        resources = read('_CodeSignature/CodeResources')
        verify_main(read('MacOS/Electron'),cpu,info,resources)
        files = plistlib.loads(resources)['files2']
        for name in ['package.json','src/main.cjs','src/preload.cjs','src/share.cjs','src/core.js',
                     'src/mac.js','src/notes.js','dist/Qingji.html','dist/Qingji.js','dist/Qingji.scriptable']:
            path = 'Resources/app/'+name
            data = read(path)
            assert data == Path(name).read_bytes()
            assert files[path]['hash2'] == hashlib.sha256(data).digest()
        print(arch, 'ZIP, main binary page hashes, Info.plist, resources and application files OK')

if __name__ == '__main__':
    verify('arm64',0x100000c)
    verify('x64',0x1000007)
