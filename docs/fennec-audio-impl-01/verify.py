from datetime import datetime
from hashlib import sha256
from pathlib import Path
from subprocess import check_output
from sys import argv
from zipfile import ZipFile
import json, os, re, csv
# Separate the extraction directory from previous deliveries and evidence.
work = Path(argv[3]).resolve()
(work/'proofs').mkdir(parents=True, exist_ok=True)
here = Path('docs/fennec-audio-impl-01')
with Path('docs/fennec-audio-audit-01/preuves/MP3.csv').open(encoding="utf-8-sig") as f:
    old_audio = {r["fichier"]:r["sha"] for r in csv.DictReader(f,delimiter=";")}
new_audio = {r["asset"]:r["sha256"] for r in json.loads((here/'proofs/new.json').read_text(encoding="utf8"))}
commit = check_output(['git','log','-1','--format=%H','--','.',':!docs']).decode().strip()
check_output(['git','diff','--exit-code','HEAD','--','.',':!docs'])
assert len(old_audio)==467 and len(new_audio)==14 and not old_audio.keys() & new_audio.keys()
expected = old_audio | new_audio

bt = Path(os.environ['ANDROID_HOME'])/'build-tools/36.0.0'
info = {}
def digest(data):
    return sha256(data).hexdigest()
for variant, folder, prefix in [('Redmi','dist','assets/public/'),('FireOS5','android-fireos5/build/web/alif','assets/alif/')]:
    filename = argv[4] if len(argv) > 4 else 'Alif-FENNEC-AUDIO-IMPL-01'
    apk = Path(argv[1])/f'{filename}-{variant}.apk'
    old = Path(argv[2])/f'Alif-UX-NAVIGATION-IMPL-01-FIX-02-{variant}.apk'
    aapt = check_output([bt/'aapt.exe','dump','badging',apk]).decode('utf-8',errors='replace').splitlines()
    def verify(path):
        return check_output([str(bt/'apksigner.bat'),'verify','--verbose','--print-certs',str(path)]).decode().splitlines()
    cert = verify(apk)
    prior = verify(old)
    fingerprint = lambda lines: next(l.split()[-1] for l in lines if 'certificate SHA-256 digest' in l)
    assert fingerprint(cert)==fingerprint(prior)=='1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968'
    assert "versionCode='1'" in aapt[0] and "versionName='1.0'" in aapt[0]
    sdk = 22 if variant=='FireOS5' else 24
    assert f"sdkVersion:'{sdk}'" in aapt and "targetSdkVersion:'36'" in aapt
    assert any('v2 scheme' in l and 'true' in l for l in cert)
    if sdk==22: assert any('v1 scheme' in l and 'true' in l for l in cert)
    check_output([str(bt/'zipalign.exe'),'-c','4',str(apk)])
    check_output([str(bt/'apksigner.bat'),'verify','--min-sdk-version',str(sdk),'--max-sdk-version',str(sdk),str(apk)])
    assert "name='com.alif.compagnie"+('.fireos5' if variant=='FireOS5' else '')+"'" in aapt[0]
    proof = work/'proofs'/variant
    proof.with_suffix('.txt').write_text('\n'.join([l for l in aapt if re.match('^(package:|sdkVersion|targetSdkVersion|application-label:)',l)]+cert+['verify exit 0','IMPL-01-FIX-02']+prior)+'\n',encoding='utf8')
    files = {p.relative_to(folder).as_posix():digest(p.read_bytes()) for p in Path(folder).rglob('*') if p.is_file()}
    assert 'index.html' in files
    assert {k:v for k,v in files.items() if k.endswith('.mp3')}==expected
    with ZipFile(apk) as z:
        assert len(z.namelist())==len(set(z.namelist()))
        assert {k[len(prefix):]:digest(z.read(k)) for k in z.namelist() if k.endswith('.mp3')}==expected
        for k in files:
            target=work/variant/k
            target.parent.mkdir(parents=True,exist_ok=True)
            data=z.read(prefix+k)
            if target.exists():
                assert target.read_bytes()==data, target
            else:
                target.write_bytes(data)
        assert z.testzip() is None
        for k,h in files.items():
            assert h==digest(z.read(prefix+k)),k
        extra=sorted({k[len(prefix):] for k in z.namelist() if k.startswith(prefix) and not k.endswith('/')}-set(files))
    assert sorted(extra)==(['cordova.js','cordova_plugins.js'] if variant=='Redmi' else [])
    info[variant]=dict(commit=commit,minSdk=sdk,alignment=True,originals=467,new=14,file=str(apk),sha=digest(apk.read_bytes()),size=apk.stat().st_size,date=datetime.fromtimestamp(apk.stat().st_mtime).astimezone().isoformat(timespec='seconds'),files=len(files),prefix=prefix,extra=extra,certificate=fingerprint(cert))
    (work/'proofs'/(variant+'-web.sha256')).write_text(''.join(h+'  '+k+'\n' for k,h in sorted(files.items())),encoding='utf8')
(work/'proofs/packages.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf8')
current={p.relative_to('public').as_posix():digest(p.read_bytes()) for p in Path('public').rglob('*.mp3')}
assert current==expected
with (work/'proofs/after.csv').open('w',encoding='utf8',newline='') as f:
    w=csv.writer(f,delimiter=';',quoting=csv.QUOTE_ALL)
    w.writerow(['fichier','sha256'])
    for name in old_audio: w.writerow([name,current[name]])
print(info)
