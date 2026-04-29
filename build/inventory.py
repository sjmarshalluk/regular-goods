#!/usr/bin/env python3
# Regenerate assets/inventory.js from /logos and /images.
# Usage: python3 build/inventory.py
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

logos = {}
for f in sorted(os.listdir('logos')):
    if f.startswith('.'): continue
    slug, _, _ = f.rpartition('.')
    if slug:
        logos[slug] = f

images = {}
for sub in sorted(os.listdir('images')):
    if sub.startswith('.'): continue
    sp = os.path.join('images', sub)
    if not os.path.isdir(sp): continue
    files = sorted([f for f in os.listdir(sp) if not f.startswith('.')])
    images[sub] = files

out = '// Auto-generated inventory of /logos and /images. Regenerate with `python3 build/inventory.py`.\n'
out += '// Do not edit by hand.\n\n'
out += 'export const LOGO_FILES = ' + json.dumps(logos, indent=2, sort_keys=True) + ';\n\n'
out += 'export const IMAGE_FILES = ' + json.dumps(images, indent=2, sort_keys=True) + ';\n'

with open('assets/inventory.js', 'w') as f:
    f.write(out)

print(f'Wrote assets/inventory.js — {len(logos)} logos, {len(images)} image folders')
