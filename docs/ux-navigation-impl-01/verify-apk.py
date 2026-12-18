from datetime import datetime
from hashlib import sha256
from pathlib import Path
from subprocess import check_output
from sys import argv
from zipfile import ZipFile
import json, os, re
here = Path(__file__).resolve().parent
bt = Path(os.environ['ANDROID_HOME'])/'build-tools/36.0.0'
info = {}
def digest(data):
    return sha256(data).hexdigest()
for variant, folder, prefix in [('Redmi','dist','assets/public/'),('FireOS5','android-fireos5/build/web/alif','assets/alif/')]:
    apk = Path(argv[1])/f'Alif-UX-NAVIGATION-IMPL-01-{variant}.apk'
    old = Path(argv[2])/f'Alif-UX-ARCHITECTURE-01-FIX-02-{variant}.apk'
    aapt = check_output([bt/'aapt.exe','dump','badging',apk]).decode('utf-8',errors='replace').splitlines()
    def verify(path):
        return check_output([str(bt/'apksigner.bat'),'verify','--verbose','--print-certs',str(path)]).decode().splitlines()
    cert = verify(apk)
    prior = verify(old)
    fingerprint = lambda lines: next(l.split()[-1] for l in lines if 'certificate SHA-256 digest' in l)
    assert fingerprint(cert)==fingerprint(prior)
    assert "name='com.alif.compagnie"+('.fireos5' if variant=='FireOS5' else '')+"'" in aapt[0]
    proof = here/'proofs'/variant
    proof.with_suffix('.txt').write_text('\n'.join([l for l in aapt if re.match('^(package:|sdkVersion|targetSdkVersion|application-label:)',l)]+cert+['verify exit 0','FIX-02']+prior)+'\n',encoding='utf8')
    files = {p.relative_to(folder).as_posix():digest(p.read_bytes()) for p in Path(folder).rglob('*') if p.is_file()}
    assert 'index.html' in files
    with ZipFile(apk) as z:
        assert z.testzip() is None
        for k,h in files.items():
            assert h==digest(z.read(prefix+k)),k
        extra=sorted({k[len(prefix):] for k in z.namelist() if k.startswith(prefix) and not k.endswith('/')}-set(files))
    info[variant]=dict(file=str(apk),sha=digest(apk.read_bytes()),size=apk.stat().st_size,date=datetime.fromtimestamp(apk.stat().st_mtime).astimezone().isoformat(timespec='seconds'),files=len(files),prefix=prefix,extra=extra,certificate=fingerprint(cert))
    (proof.parent/(variant+'-web.sha256')).write_text(''.join(h+'  '+k+'\n' for k,h in sorted(files.items())),encoding='utf8')
(here/'proofs/packages.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf8')
print(info)
