#!/usr/bin/env python3
"""Compare evidence, never approve design. Input: six visual artifact directories per run."""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

ROLES = ('seller', 'manager', 'tm')
SCHEMES = ('light', 'dark')
SIZES = ((320, 900), (390, 900), (568, 320), (900, 900), (1440, 900))
PRESETS = ('classic', 'pixel', 'style', 'comic')


def load(root, sha):
    if len(sha) != 40 or any(c not in '0123456789abcdef' for c in sha):
        raise ValueError('full source SHA required')
    items, environments = {}, {}
    for role in ROLES:
        for scheme in SCHEMES:
            job = f'{role}-{scheme}'
            dirs = [root / f'{prefix}visual-{job}' for prefix in ('design-', '')]
            matches = [p for p in dirs if p.is_dir()]
            if len(matches) != 1:
                raise ValueError(f'{job}: missing or ambiguous artifact directory')
            folder = matches[0]
            manifest = json.loads((folder / 'visual-manifest.json').read_text())
            if (manifest['schema'], manifest['source'], manifest['role'], manifest['scheme'], manifest['errors']) != (1, sha, role, scheme, []):
                raise ValueError(f'{job}: invalid provenance or failed evidence')
            env = manifest['environment']
            if not all(isinstance(env.get(k), str) and env[k] for k in ('browser', 'playwright', 'node', 'arch', 'platform')):
                raise ValueError(f'{job}: incomplete environment')
            environments[job] = env
            sessions = manifest['sessions']
            expected = sorted(f'{job}-{w}-{h}-{pre}' for w, h in SIZES for pre in PRESETS)
            if sorted(s['name'] for s in sessions) != expected:
                raise ValueError(f'{job}: incomplete session matrix')
            actual_files = []
            for s in sessions:
                routes = s['routes']
                if not s['passed'] or len(routes) < 5 or len(routes) != len(set(routes)) or sorted(routes) != sorted(s['completed']):
                    raise ValueError(f'{s["name"]}: incomplete route checks')
                required = sorted(['login', *routes] + (['analytics-risk'] if role != 'seller' and 'analytics' in routes else []))
                if sorted(c['route'] for c in s['captures']) != required:
                    raise ValueError(f'{s["name"]}: incomplete capture inventory')
                for c in s['captures']:
                    name = c['file']
                    if name != s['name'] + '-' + c['route'] + '.png' or Path(name).name != name or name in items:
                        raise ValueError(f'invalid or duplicate filename: {name}')
                    p = folder / name
                    if p.is_symlink():
                        raise ValueError(f'symlink capture: {name}')
                    data = p.read_bytes()
                    if len(data) != c['bytes'] or hashlib.sha256(data).hexdigest() != c['sha256']:
                        raise ValueError(f'capture hash mismatch: {name}')
                    with Image.open(p) as im:
                        if im.format != 'PNG':
                            raise ValueError(f'not PNG: {name}')
                        im.load()
                    items[name] = p
                    actual_files.append(name)
            if sorted(p.name for p in folder.glob('*.png')) != sorted(actual_files):
                raise ValueError(f'{job}: unlisted screenshots')
    return items, environments


def rgb(path):
    with Image.open(path) as im:
        im.load()
        return im.convert('RGBA')


def compare(reference, candidate, out, ref_sha, candidate_sha):
    before, env_before = load(reference, ref_sha)
    after, env_after = load(candidate, candidate_sha)
    if out.exists():
        raise ValueError('output must be a new directory')
    out.mkdir(parents=True)
    review = out / 'review'
    review.mkdir()
    records = []
    for name in sorted(before.keys() | after.keys()):
        row = {'file': name}
        if name not in before or name not in after:
            row['status'] = 'added' if name in after else 'missing'
        else:
            a, b = rgb(before[name]), rgb(after[name])
            if a.size != b.size:
                row.update(status='size-changed', before_size=a.size, after_size=b.size)
            else:
                diff = ImageChops.difference(a, b)
                channels = diff.split()
                mask = channels[0]
                for ch in channels[1:]:
                    mask = ImageChops.lighter(mask, ch)
                changed = a.width * a.height - mask.histogram()[0]
                row.update(status='changed' if changed else 'identical', changed_pixels=changed, total_pixels=a.width * a.height, changed_ratio=changed / (a.width * a.height), bbox=mask.getbbox())
                if changed:
                    heat = Image.new('RGB', a.size, 'black')
                    heat.paste((255, 60, 60), mask=mask.point(lambda x: 255 if x else 0))
                    board = Image.new('RGB', (a.width * 3, a.height + 24), 'white')
                    draw = ImageDraw.Draw(board)
                    for i, (title, im) in enumerate((('REFERENCE', a), ('CANDIDATE', b), ('CHANGED PIXELS', heat))):
                        draw.text((i * a.width + 4, 4), title, fill='black')
                        board.paste(im.convert('RGB'), (i * a.width, 24))
                    board.save(review / name)
        records.append(row)
    records.sort(key=lambda r: (r['status'] == 'identical', -r.get('changed_ratio', 1), r['file']))
    result = {'reference': ref_sha, 'candidate': candidate_sha, 'environment_matches': env_before == env_after, 'reference_environment': env_before, 'candidate_environment': env_after, 'status': 'REVIEW_REQUIRED', 'counts': {s: sum(r['status'] == s for r in records) for s in ('identical', 'changed', 'added', 'missing', 'size-changed')}, 'captures': records}
    (out / 'comparison.json').write_text(json.dumps(result, indent=2))
    lines = ['# Visual comparison — manual review required', '', f'Reference: `{ref_sha}`', f'Candidate: `{candidate_sha}`', f'Environment matches: {result["environment_matches"]}', '', '| Capture | Status | Changed pixels |', '|---|---|---:|']
    for r in records:
        name = r['file']
        label = f'[{name}](review/{name})' if r['status'] == 'changed' else name
        lines.append(f'| {label} | {r["status"]} | {r.get("changed_pixels", "—")} |')
    (out / 'review.md').write_text('\n'.join(lines) + '\n')
    return result


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('reference', type=Path)
    p.add_argument('candidate', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--reference-sha', required=True)
    p.add_argument('--candidate-sha', required=True)
    a = p.parse_args()
    print(json.dumps(compare(a.reference, a.candidate, a.output, a.reference_sha, a.candidate_sha)['counts']))
