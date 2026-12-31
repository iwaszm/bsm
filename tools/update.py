"""Check official GTFS and rebuild locally only when changed. Publish separately after tests."""
from pathlib import Path
import urllib.request,shutil,hashlib,subprocess,sys,json,zipfile
folder=Path('data')
folder.mkdir(exist_ok=True)
target=folder/'candidate.zip'
req=urllib.request.Request('https://www.vbb.de/gtfs',headers={'User-Agent':'BerlinStationMonitor/1 (+https://github.com/iwaszm/bsm)'})
with urllib.request.urlopen(req,timeout=120) as res,target.open('wb') as f:
    shutil.copyfileobj(res,f)
with zipfile.ZipFile(target) as z:
    if z.testzip():raise ValueError('archive checksum failed')
with target.open('rb') as f:
    digest=hashlib.file_digest(f,'sha256').hexdigest()
manifest=Path('assets/version.json')
if manifest.exists() and digest==json.loads(manifest.read_text())['sha256']:
    print('unchanged',digest)
else:
    subprocess.run([sys.executable,'tools/build.py',str(target)],check=True)
    subprocess.run(['node','--test','tests/board.test.mjs','tests/phone.test.mjs'],check=True)
    print('Verified locally. Check site coverage before publishing.',digest)
