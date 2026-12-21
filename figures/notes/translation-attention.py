"""Generate illustrative translation attention (no trained-model measurements).
Run with Python and matplotlib; outputs light/dark SVGs in public/notes.
"""
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/notes/reinforcement-learning'
english = ['We', 'support', 'the', 'European', 'Economic', 'Area']
french = ['Nous', 'soutenons', 'la', 'zone', 'économique', 'européenne']
# Each French output gets its own normalized distribution over English sources.
weights = np.full((6, 6), 0.02)
for row, col in enumerate([0, 1, 2, 5, 4, 3]):
    weights[row, col] = 0.90
assert np.allclose(weights.sum(axis=1), 1)
plt.rcParams.update({'font.family': 'cmr10', 'font.size': 11, 'svg.fonttype': 'none'})
for dark in [False, True]:
    bg, fg, muted = ('#1c1f23', '#e8ebee', '#959ca5') if dark else ('#ffffff', '#000000', '#646a72')
    low, high = ('#242a32', '#86a9e6') if dark else ('#eff3fa', '#4f7cc4')
    fig, ax = plt.subplots(figsize=(7.2, 4.6), facecolor=bg)
    fig.subplots_adjust(left=.21, right=.98, top=.88, bottom=.03)
    ax.set_facecolor(bg)
    cmap = LinearSegmentedColormap.from_list('attention', [low, high])
    im = ax.imshow(weights, vmin=0, vmax=1, cmap=cmap, aspect='auto')
    ax.set_xticks(range(6), english, fontsize=10, fontfamily='DejaVu Serif')
    ax.set_yticks(range(6), french, fontfamily='DejaVu Serif')
    ax.xaxis.tick_top()
    ax.xaxis.set_label_position('top')
    ax.tick_params(axis='both', colors=fg, length=0, pad=9)
    ax.set_xticks(np.arange(-.5, 6, 1), minor=True)
    ax.set_yticks(np.arange(-.5, 6, 1), minor=True)
    ax.grid(which='minor', color=bg, linewidth=2)
    ax.tick_params(which='minor', bottom=False, left=False)
    for spine in ax.spines.values():
        spine.set_visible(False)
    for row in range(6):
        for col in range(6):
            ax.text(col, row, f'{weights[row,col]:.2f}', ha='center', va='center',
                    color=(bg if dark else 'white') if weights[row,col]>.5 else muted, fontsize=10)
    suffix = '.dark' if dark else ''
    fig.savefig(OUT / f'translation-attention{suffix}.svg', transparent=True)
    fig.savefig(f'/tmp/translation-attention{suffix}.png', dpi=140, facecolor=bg)
    plt.close(fig)
