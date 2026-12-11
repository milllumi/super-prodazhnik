import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from PIL import Image

spec = importlib.util.spec_from_file_location('compare', Path(__file__).with_name('design-qa-compare.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
REF = 'a' * 40
CAND = 'b' * 40
ENV = dict(browser='fixture', playwright='1.56.1', platform='linux', arch='x64', node='v22')


def write_fixture(root, sha):
    for role in m.ROLES:
        for scheme in m.SCHEMES:
            job = f'{role}-{scheme}'
            folder = root / ('visual-' + job)
            folder.mkdir(parents=True)
            sessions = []
            for w,h in m.SIZES:
                for pre in m.PRESETS:
                    name = f'{job}-{w}-{h}-{pre}'
                    routes = ['main','point','bonus','vmr','analytics']
                    captures = []
                    for route in ['login', *routes] + (['analytics-risk'] if role != 'seller' else []):
                        file = f'{name}-{route}.png'
                        Image.new('RGBA',(8,6),(10,20,30,255)).save(folder/file)
                        data=(folder/file).read_bytes()
                        captures.append(dict(route=route,file=file,bytes=len(data),sha256=hashlib.sha256(data).hexdigest()))
                    sessions.append(dict(name=name,routes=routes,completed=routes,passed=True,captures=captures))
            (folder/'visual-manifest.json').write_text(json.dumps(dict(schema=1,source=sha,role=role,scheme=scheme,environment=ENV,sessions=sessions,errors=[])))


class EvidenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory()
        cls.root=Path(cls.tmp.name)
        cls.before=cls.root/'before'; cls.after=cls.root/'after'
        write_fixture(cls.before, REF); write_fixture(cls.after, CAND)

    @classmethod
    def tearDownClass(cls): cls.tmp.cleanup()

    def mutate(self, fn):
        p=self.after/'visual-seller-light'/'visual-manifest.json'
        old=p.read_text(); data=json.loads(old)
        fn(data); p.write_text(json.dumps(data)); self.addCleanup(p.write_text, old)
        return p.parent

    def capture(self):
        folder=self.after/'visual-seller-light'; p=folder/'visual-manifest.json'
        old=p.read_text(); manifest=json.loads(old); c=manifest['sessions'][0]['captures'][0]; png=folder/c['file']; bytes_=png.read_bytes()
        self.addCleanup(p.write_text,old); self.addCleanup(png.write_bytes,bytes_)
        def save(im):
            im.save(png); data=png.read_bytes(); c.update(bytes=len(data),sha256=hashlib.sha256(data).hexdigest()); p.write_text(json.dumps(manifest))
        return png, save

    def reject(self):
        with self.assertRaises((ValueError, FileNotFoundError, OSError)): m.load(self.after,CAND)

    def test_01_complete(self): self.assertEqual(len(m.load(self.before,REF)[0]),800)
    def test_02_wrong_sha(self):
        with self.assertRaises(ValueError): m.load(self.after,REF)
    def test_03_missing_session(self): self.mutate(lambda d:d['sessions'].pop()); self.reject()
    def test_04_duplicate_session(self): self.mutate(lambda d:d['sessions'].append(d['sessions'][0])); self.reject()
    def test_05_failed_session(self): self.mutate(lambda d:d['sessions'][0].update(passed=False)); self.reject()
    def test_06_incomplete_route(self): self.mutate(lambda d:d['sessions'][0].update(completed=['main'])); self.reject()
    def test_07_missing_capture(self): self.mutate(lambda d:d['sessions'][0]['captures'].pop()); self.reject()
    def test_08_extra_capture(self): self.mutate(lambda d:d['sessions'][0]['captures'].append(d['sessions'][0]['captures'][0])); self.reject()
    def test_09_corrupt_hash(self): self.mutate(lambda d:d['sessions'][0]['captures'][0].update(sha256='0'*64)); self.reject()
    def test_10_extra_file(self):
        p=self.after/'visual-seller-light'/'extra.png'; p.write_bytes(b'bad'); self.addCleanup(p.unlink); self.reject()
    def test_11_missing_file(self):
        p,_=self.capture(); p.unlink(); self.reject()
    def test_12_identical(self):
        r=m.compare(self.before,self.after,self.root/'same',REF,CAND); self.assertEqual(r['counts']['identical'],800); self.assertEqual(r['status'],'REVIEW_REQUIRED')
    def test_13_one_pixel(self):
        p,save=self.capture(); im=m.rgb(p); im.putpixel((2,3),(100,20,30,255)); save(im)
        r=m.compare(self.before,self.after,self.root/'pixel',REF,CAND); self.assertEqual(r['counts']['changed'],1); row=r['captures'][0]; self.assertEqual(row['changed_pixels'],1); self.assertEqual(row['bbox'],(2,3,3,4)); self.assertTrue((self.root/'pixel'/'review'/row['file']).exists())
    def test_14_alpha_change(self):
        p,save=self.capture(); im=m.rgb(p); im.putpixel((0,0),(10,20,30,0)); save(im)
        r=m.compare(self.before,self.after,self.root/'alpha',REF,CAND); self.assertEqual(r['counts']['changed'],1)
    def test_15_dimensions(self):
        _,save=self.capture(); save(Image.new('RGBA',(9,6)))
        r=m.compare(self.before,self.after,self.root/'size',REF,CAND); self.assertEqual(r['counts']['size-changed'],1)
    def test_16_environment_difference(self):
        self.mutate(lambda d:d['environment'].update(browser='other'))
        r=m.compare(self.before,self.after,self.root/'env',REF,CAND); self.assertFalse(r['environment_matches']); self.assertEqual(r['status'],'REVIEW_REQUIRED')
    def test_17_existing_output(self):
        p=self.root/'exists'; p.mkdir()
        with self.assertRaises(ValueError): m.compare(self.before,self.after,p,REF,CAND)
    def test_18_failed_manifest(self): self.mutate(lambda d:d.update(errors=['fixture failure'])); self.reject()
    def test_19_added_removed_route(self):
        folder=self.after/'visual-seller-light'; p=folder/'visual-manifest.json'; old=p.read_text(); manifest=json.loads(old); session=manifest['sessions'][0]; session['routes'][-1]='details'; session['completed'][-1]='details'; c=session['captures'][-1]; previous=folder/c['file']; new=folder/(session['name']+'-details.png'); previous.rename(new); c.update(route='details',file=new.name); p.write_text(json.dumps(manifest)); self.addCleanup(new.rename,previous); self.addCleanup(p.write_text,old)
        r=m.compare(self.before,self.after,self.root/'route',REF,CAND); self.assertEqual(r['counts']['added'],1); self.assertEqual(r['counts']['missing'],1)
    def test_20_non_png_even_with_valid_hash(self):
        folder=self.after/'visual-seller-light'; p=folder/'visual-manifest.json'; old=p.read_text(); manifest=json.loads(old); c=manifest['sessions'][0]['captures'][0]; png=folder/c['file']; original=png.read_bytes(); Image.new('RGB',(8,6)).save(png,format='JPEG'); data=png.read_bytes(); c.update(bytes=len(data),sha256=hashlib.sha256(data).hexdigest()); p.write_text(json.dumps(manifest)); self.addCleanup(p.write_text,old); self.addCleanup(png.write_bytes,original); self.reject()

if __name__=='__main__': unittest.main(verbosity=2)
