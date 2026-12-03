"""Stab Monsters' sounds (vendor/stab/: Kemonarch's Unity game, extracted there) for the scenes' passion
minigame (scripts/jenny/passion.js): its soft thrusts, hard plaps, pounding, wet throbs, its suction
pull-out and its finishing sounds and fluids, read from the game's Unity assets with UnityPy and turned
into small mono .ogg files with ffmpeg, under git-ignored stab_port folders. Nothing of the game is
committed. Run: python3 tools/import-stab.py (part of npm run import; needs UnityPy and ffmpeg)."""
import json, os, random, re, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'vendor', 'stab', 'raw', 'Stab Monsters', 'Stab Monsters_Data')
OUT = os.path.join(ROOT, 'packs', 'resource', 'sounds', 'stab_port')
# each sound of ours: the game's clips it takes (by name), how many at most
EVENTS = {
    'minepreggo.passion.soft': (r'^SIOS - \(\d+\)$', 24),
    'minepreggo.passion.hard': (r'^(plap|Squish - Thick plap)', 24),
    'minepreggo.passion.pound': (r'^SIOFS[IO] - \(\d+\)$', 24),
    'minepreggo.passion.throb': (r'^JuicyCockThrob', 8),
    'minepreggo.passion.pullout': (r'^SuctionPullout', 5),
    'minepreggo.passion.finish': (r'^(pixelcarnagee - Bloated Cum|Squish - Hentai Style Cum)', 7),
    'minepreggo.passion.stream': (r'^Stream Like Fluids LOOP', 1),
}

shutil.rmtree(OUT, ignore_errors=True)
if not os.path.isdir(DATA):
    print('warning: no Stab Monsters in vendor/stab/raw/; the passion minigame plays without its sounds')
    sys.exit(0)
try:
    import UnityPy
except ImportError:
    print('warning: UnityPy is not installed (pip install UnityPy); the passion minigame plays without its sounds')
    sys.exit(0)
if not shutil.which('ffmpeg'):
    print('warning: no ffmpeg; the passion minigame plays without its sounds')
    sys.exit(0)

clips = {}
for obj in UnityPy.load(DATA).objects:
    if obj.type.name == 'AudioClip':
        clip = obj.read()
        clips[clip.m_Name] = clip
os.makedirs(OUT)
random.seed(7)
definitions = {}
with tempfile.TemporaryDirectory() as tmp:
    for event, (pattern, most) in EVENTS.items():
        names = sorted(n for n in clips if re.search(pattern, n))
        if len(names) > most:
            names = sorted(random.sample(names, most))
        sounds = []
        for i, name in enumerate(names):
            samples = clips[name].samples
            if not samples:
                continue
            wav = os.path.join(tmp, 'clip.wav')
            with open(wav, 'wb') as f:
                f.write(next(iter(samples.values())))
            base = f"{event.split('.')[-1]}_{i}"
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '22050', '-q:a', '3', os.path.join(OUT, base + '.ogg')], check=True)
            sounds.append({'name': f'sounds/stab_port/{base}', 'volume': 0.9})
        if sounds:
            definitions[event] = {'category': 'neutral', 'max_distance': 16, 'sounds': sounds}
with open(os.path.join(OUT, 'sound_definitions.json'), 'w') as f:
    json.dump({'format_version': '1.14.0', 'sound_definitions': definitions}, f, indent=2)
print(f"Stab Monsters: {sum(len(d['sounds']) for d in definitions.values())} sounds in {len(definitions)} events")
