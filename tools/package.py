"""Package the checked Electron release with an ad hoc signature. Run from repo root."""
from pathlib import Path
import hashlib, json, plistlib, shutil, struct, subprocess, tempfile

root = Path.cwd()
dist = root / 'dist'
cache = root / '.cache'
cache.mkdir(exist_ok=True)
rcodesign = shutil.which('rcodesign') or str(cache / 'rcodesign')
manifest = json.loads(Path('package.json').read_text())
version = manifest['devDependencies']['electron']
checksums = json.loads(Path('node_modules/electron/checksums.json').read_text())

def run(*cmd, cwd=None):
    subprocess.run(cmd, check=True, cwd=cwd)

def chunk(name, data):
    return struct.pack('>4sI', name.encode(), len(data)+8) + data

def package(arch):
    name = f'electron-v{version}-darwin-{arch}.zip'
    archive = cache / name
    if not archive.exists():
        run('curl','-fsSL','--retry','2',f'https://github.com/electron/electron/releases/download/v{version}/{name}','-o',archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != checksums[name]:
        raise ValueError('Invalid Electron checksum')
    with tempfile.TemporaryDirectory(dir=cache) as folder:
        folder = Path(folder)
        run('unzip','-q',archive,'-d',folder)
        app = folder/'轻记.app'
        (folder/'Electron.app').rename(app)
        resources = app/'Contents/Resources'
        (resources/'default_app.asar').unlink()
        target = resources/'app'
        for sub in ['src','dist']:
            (target/sub).mkdir(parents=True,exist_ok=True)
        for file in ['package.json','src/main.cjs','src/share.cjs','dist/Qingji.scriptable','src/preload.cjs','src/mac.js','src/notes.js','src/core.js','dist/Qingji.html','dist/Qingji.js']:
            shutil.copyfile(root/file, target/file)
        for dep, files in [('qrcode',['lib','license']),('dijkstrajs',['dijkstra.js','LICENSE.md']),('qrcode/node_modules/pngjs',['lib','LICENSE'])]:
            src = root/'node_modules'/dep
            dest = target/'node_modules'/dep
            dest.mkdir(parents=True,exist_ok=True)
            for name in [*files,'package.json']:
                (shutil.copytree if (src/name).is_dir() else shutil.copyfile)(src/name,dest/name)
        for license in ['LICENSE','LICENSES.chromium.html']:
            shutil.copyfile(folder/license,resources/license)
        sizes = {'icp4':16,'icp5':32,'icp6':64,'ic07':128,'ic08':256,'ic09':512,'ic10':1024}
        (resources/'electron.icns').write_bytes(chunk('icns', b''.join(chunk(k,(dist/f'{size}.png').read_bytes()) for k,size in sizes.items())))
        info = app/'Contents/Info.plist'
        p = plistlib.loads(info.read_bytes())
        p.pop('ElectronAsarIntegrity', None)
        p.update(CFBundleName='轻记', CFBundleDisplayName='轻记', CFBundleIdentifier='app.fc.qingji',
                 CFBundleShortVersionString=manifest['version'], CFBundleVersion='1',
                 LSApplicationCategoryType='public.app-category.productivity',
                 NSLocalNetworkUsageDescription='只在你选择生成下载码时，为同一网络的 iPhone 提供轻记脚本。',
                 NSAppleEventsUsageDescription='轻记需要在系统提醒事项的「轻记」清单中读取和保存你的待办。',
                 NSRemindersFullAccessUsageDescription='读写轻记待办并设置提醒时间。')
        info.write_bytes(plistlib.dumps(p))
        run(rcodesign,'sign',app)
        result = f'Qingji-Mac-{arch}.zip'
        run('zip','-3qry',result,app.name,cwd=folder)
        (folder/result).replace(dist/result)

if __name__ == '__main__':
    for arch in ['arm64','x64']:
        package(arch)
