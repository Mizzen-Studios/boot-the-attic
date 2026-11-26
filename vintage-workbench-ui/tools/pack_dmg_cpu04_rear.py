"""Pack contrast-only traces visible around Gekkio's fitted CPU-04 rear shield."""
import argparse
import hashlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import grey_closing, label

SHA = 'bb79576b1f60b0edb197fefcfcb757c92fb79cc287671f374503095060beff1e'
BOARD = [(70,58),(888,61),(900,687),(869,691),(870,735),(908,742),(912,891),(40,898),(42,741),(70,737),(72,690),(47,686)]
SHIELD = [(267,238),(322,233),(537,384),(592,386),(624,350),(664,368),(664,414),(624,461),(633,607),(793,618),(799,486),(870,478),(874,653),(805,755),(124,757),(103,737),(104,623),(148,598),(153,443),(320,433),(355,406),(327,392),(268,393)]
EXCLUSIONS = [((370,183),(684,301)),((333,158),(378,240)),((355,367),(415,426)),((46,864),(154,900))]
def generate(source, output):
    if hashlib.sha256(source.read_bytes()).hexdigest() != SHA:
        raise ValueError('Expected the pinned Unit #1 rear face')
    photo = np.asarray(Image.open(source).convert('RGB'), dtype=np.int16)
    r, g, b = photo.transpose(2, 0, 1)
    allowed = Image.new('1', (g.shape[1], g.shape[0]))
    d = ImageDraw.Draw(allowed)
    d.polygon(BOARD, fill=1)
    d.polygon(SHIELD, fill=0)
    for exclusion in EXCLUSIONS:
        d.rectangle(exclusion, fill=0)
    dark = grey_closing(g, size=19) - g
    candidates = np.asarray(allowed) & (g-r > 33) & (g-b > 16) & (dark > 15)
    ids, _ = label(candidates, structure=np.ones((3,3), dtype=bool))
    keep = np.bincount(ids.ravel()) >= 18
    keep[0] = False
    alpha = (keep[ids] * 255).astype(np.uint8)
    result = Image.new('RGBA', allowed.size, (28,75,58,0))
    result.putalpha(Image.fromarray(alpha))
    result.save(output,optimize=True)
if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('output',type=Path)
    a=p.parse_args()
    generate(a.source,a.output)
