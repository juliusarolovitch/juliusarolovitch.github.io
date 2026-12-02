export type ResNode = {
  x: number;
  y: number;
  w: number;
  h?: number;
  label: string;
  detailTex: string;
  color: 'stream' | 'branch' | 'bottleneck' | 'shortcut' | 'output';
  stage: number;
};

export type ResEdge = {
  path: string;
  stage: number;
  dashed?: boolean;
  labelTex?: string;
  lx?: number;
  ly?: number;
};

export type ResStep = {
  title: string;
  text: string;
  math: string;
};

export type ResDiagram = {
  title: string;
  description: string;
  width: number;
  height: number;
  nodes: ResNode[];
  edges: ResEdge[];
  steps: ResStep[];
};

// All coordinates live in an explicit (width x height) grid shared between the SVG wire layer
// and percentage-positioned HTML node cards (avoiding WebKit/Safari SVG <foreignObject> KaTeX bugs).
export const resnetDiagrams: Record<'basic' | 'bottleneck' | 'preact', ResDiagram> = {
  basic: {
    title: 'Basic Residual Block',
    description:
      'Input x splits into a two-layer 3x3 convolutional residual branch F(x) and a direct parameter-free skip connection x, then adds them before ReLU.',
    width: 860,
    height: 300,
    nodes: [
      {
        x: 14,
        y: 115,
        w: 138,
        h: 70,
        label: 'Input',
        detailTex: String.raw`x_\ell \in \mathbb{R}^{C \times H \times W}`,
        color: 'stream',
        stage: 0,
      },
      {
        x: 196,
        y: 22,
        w: 204,
        h: 70,
        label: '3×3 Conv + BN + ReLU',
        detailTex: String.raw`h = \operatorname{ReLU}(\operatorname{BN}(W_1 \star x_\ell))`,
        color: 'branch',
        stage: 1,
      },
      {
        x: 428,
        y: 22,
        w: 196,
        h: 70,
        label: '3×3 Conv + BN',
        detailTex: String.raw`\mathcal{F}(x_\ell) = \operatorname{BN}(W_2 \star h)`,
        color: 'branch',
        stage: 1,
      },
      {
        x: 288,
        y: 208,
        w: 244,
        h: 70,
        label: 'Identity Shortcut',
        detailTex: String.raw`x_\ell \;\text{}`,
        color: 'shortcut',
        stage: 2,
      },
      {
        x: 670,
        y: 115,
        w: 176,
        h: 70,
        label: 'Add + ReLU',
        detailTex: String.raw`\operatorname{ReLU}\bigl(\mathcal{F}(x_\ell) + x_\ell\bigr)`,
        color: 'output',
        stage: 3,
      },
    ],
    edges: [
      { path: 'M152 136 H174 V57 H192', stage: 1 },
      { path: 'M400 57 H424', stage: 1 },
      { path: 'M152 164 H174 V243 H284', stage: 2 },
      { path: 'M624 57 H646 V136 H666', stage: 3 },
      { path: 'M532 243 H646 V164 H666', stage: 3 },
    ],
    steps: [
      {
        title: 'Incoming Representation',
        text: 'Block $\\ell$ receives the multi-channel feature tensor $x_\\ell$ from the previous block.',
        math: String.raw`x_\ell \in \mathbb{R}^{C \times H \times W}`,
      },
      {
        title: 'Residual Branch',
        text: 'Two $3 \\times 3$ convolutional layers compute a correction $\\mathcal{F}(x_\\ell)$. Leaving $\\operatorname{ReLU}$ off the second layer lets $\\mathcal{F}(x_\\ell)$ take both positive and negative values.',
        math: String.raw`\mathcal{F}(x_\ell) = \operatorname{BN}\!\Bigl(W_2 \star \operatorname{ReLU}\bigl(\operatorname{BN}(W_1 \star x_\ell)\bigr)\Bigr)`,
      },
      {
        title: 'Identity Skip Path',
        text: 'Whenever height, width, and channel count stay the same across the block, $x_\\ell$ travels straight around the weight layers along a parameter-free wire.',
        math: String.raw`\text{skip}(x_\ell) = x_\ell`,
      },
      {
        title: 'Addition and Activation',
        text: 'If an extra block is unnecessary, pushing $W_2 \\to 0$ makes $\\mathcal{F}(x_\\ell) = 0$ and transmits $x_\\ell$ through the sum. In the original 2015 block, a final $\\operatorname{ReLU}$ follows the elementwise addition.',
        math: String.raw`x_{\ell+1} = \operatorname{ReLU}\bigl(\mathcal{F}(x_\ell) + x_\ell\bigr)`,
      },
    ],
  },

  preact: {
    title: 'Pre-Activation Block (ResNet-v2)',
    description:
      'Moving Batch Normalization and ReLU inside the residual branch leaves the skip path completely unobstructed in both forward and backward passes.',
    width: 860,
    height: 310,
    nodes: [
      {
        x: 14,
        y: 122,
        w: 124,
        h: 70,
        label: 'Stream',
        detailTex: String.raw`x_\ell`,
        color: 'stream',
        stage: 0,
      },
      {
        x: 184,
        y: 18,
        w: 214,
        h: 70,
        label: 'BN → ReLU → 3×3 Conv',
        detailTex: String.raw`h = W_1 \star \operatorname{ReLU}(\operatorname{BN}(x_\ell))`,
        color: 'branch',
        stage: 1,
      },
      {
        x: 426,
        y: 18,
        w: 222,
        h: 70,
        label: 'BN → ReLU → 3×3 Conv',
        detailTex: String.raw`\mathcal{F}_\ell(x_\ell) = W_2 \star \operatorname{ReLU}(\operatorname{BN}(h))`,
        color: 'branch',
        stage: 1,
      },
      {
        x: 688,
        y: 122,
        w: 158,
        h: 70,
        label: 'Pure Sum',
        detailTex: String.raw`x_{\ell+1} = x_\ell + \mathcal{F}_\ell(x_\ell)`,
        color: 'output',
        stage: 2,
      },
    ],
    edges: [
      { path: 'M138 142 H160 V53 H180', stage: 1 },
      { path: 'M398 53 H422', stage: 1 },
      { path: 'M648 53 H668 V142 H684', stage: 2 },
      {
        path: 'M138 172 H684',
        stage: 0,
        labelTex: String.raw`\text{unobstructed skip path } x_\ell`,
        lx: 414,
        ly: 132,
      },
      {
        path: 'M767 192 V236 H76 V196',
        stage: 3,
        dashed: true,
        labelTex: String.raw`\text{backward gradient } \partial \mathcal{L} / \partial x_L \text{ flows straight through } +`,
        lx: 414,
        ly: 278,
      },
    ],
    steps: [
      {
        title: 'Unobstructed Residual Stream',
        text: 'In the 2015 post-activation block, applying $\\operatorname{ReLU}$ after the sum zeroes out negative entries on the main stream. Pre-activation ResNet removes all gates from the skip connection itself.',
        math: String.raw`x_{\ell+1} = x_\ell + \mathcal{F}_\ell(x_\ell)`,
      },
      {
        title: 'Normalize and Activate Inside the Branch',
        text: 'Batch Normalization and $\\operatorname{ReLU}$ now run inside the branch before each convolution, and the second convolution adds its raw signed output directly onto the stream.',
        math: String.raw`\mathcal{F}_\ell(x_\ell) = W_2 \star \operatorname{ReLU}\!\Bigl(\operatorname{BN}\bigl(W_1 \star \operatorname{ReLU}(\operatorname{BN}(x_\ell))\bigr)\Bigr)`,
      },
      {
        title: 'Exact Telescoping Sum',
        text: 'Unrolling from any shallow block $\\ell$ to the final block $L$ produces a clean sum—every deeper block directly sees $x_\\ell$ plus all intermediate updates.',
        math: String.raw`x_L = x_\ell + \sum_{k=\ell}^{L-1} \mathcal{F}_k(x_k)`,
      },
      {
        title: 'Direct Backward Gradient Path',
        text: 'Differentiating with respect to $x_\\ell$ yields an identity matrix $I$ alongside the branch derivatives, carrying $\\partial \\mathcal{L}/\\partial x_L$ directly back to early layers regardless of depth.',
        math: String.raw`\frac{\partial \mathcal{L}}{\partial x_\ell} = \frac{\partial \mathcal{L}}{\partial x_L}\!\left(I + \frac{\partial}{\partial x_\ell}\sum_{k=\ell}^{L-1}\mathcal{F}_k(x_k)\right)`,
      },
    ],
  },

  bottleneck: {
    title: 'Bottleneck Block (ResNet-50 / 101 / 152)',
    description:
      'A 1x1 convolution compresses 256 channels to 64, a 3x3 convolution filters spatially in 64 channels, and a 1x1 convolution expands back to 256 channels before joining the skip path.',
    width: 860,
    height: 266,
    nodes: [
      {
        x: 14,
        y: 138,
        w: 134,
        h: 70,
        label: 'Wide Stream',
        detailTex: String.raw`x_\ell \;(256\text{ ch})`,
        color: 'stream',
        stage: 0,
      },
      {
        x: 184,
        y: 22,
        w: 156,
        h: 70,
        label: '1×1 Squeeze',
        detailTex: String.raw`256 \to 64\text{ ch}`,
        color: 'bottleneck',
        stage: 1,
      },
      {
        x: 364,
        y: 22,
        w: 156,
        h: 70,
        label: '3×3 Spatial',
        detailTex: String.raw`64 \to 64\text{ ch}`,
        color: 'branch',
        stage: 2,
      },
      {
        x: 544,
        y: 22,
        w: 156,
        h: 70,
        label: '1×1 Expand',
        detailTex: String.raw`64 \to 256\text{ ch}`,
        color: 'bottleneck',
        stage: 3,
      },
      {
        x: 730,
        y: 138,
        w: 116,
        h: 70,
        label: 'Add + ReLU',
        detailTex: String.raw`256\text{ ch}`,
        color: 'output',
        stage: 3,
      },
    ],
    edges: [
      { path: 'M148 156 H166 V57 H180', stage: 1 },
      { path: 'M340 57 H360', stage: 2 },
      { path: 'M520 57 H540', stage: 3 },
      { path: 'M700 57 H714 V156 H726', stage: 3 },
      {
        path: 'M148 178 H726',
        stage: 0,
        labelTex: String.raw`256\text{-channel skip path}`,
        lx: 438,
        ly: 222,
      },
    ],
    steps: [
      {
        title: 'Wide Feature Stream',
        text: 'Deeper ResNets carry $256$, $512$, or $2048$ channels along the skip path. Running two full $3 \\times 3$ convolutions directly on $256$ channels would require $2 \\times (256 \\times 256 \\times 9) = 1{,}179{,}648$ weights in a single block.',
        math: String.raw`2 \times (256 \times 256 \times 3 \times 3) = 1{,}179{,}648\text{ weights}`,
      },
      {
        title: '1×1 Channel Compression',
        text: 'First, a $1 \\times 1$ convolution compresses the $256$ channels at each pixel down to $64$ channels ($4\\times$ narrower) using only $64 \\times 256 \\times 1 \\times 1 = 16{,}384$ weights.',
        math: String.raw`z_1 = \operatorname{ReLU}\!\bigl(\operatorname{BN}(W_{1\times 1}^{\text{down}} \star x_\ell)\bigr),\qquad 16{,}384\text{ weights}`,
      },
      {
        title: '3×3 Filtering in the Narrow Subspace',
        text: 'Next, the $3 \\times 3$ spatial filter runs on only $64$ input and $64$ output channels. Because parameter count scales with $C^2$, shrinking channel width by $4\\times$ cuts the $3 \\times 3$ cost by $16\\times$.',
        math: String.raw`z_2 = \operatorname{ReLU}\!\bigl(\operatorname{BN}(W_{3\times 3} \star z_1)\bigr),\qquad 64 \times 64 \times 9 = 36{,}864\text{ weights}`,
      },
      {
        title: '1×1 Expansion Back to Stream Width',
        text: 'A second $1 \\times 1$ convolution expands $64$ channels back to $256$ ($16{,}384$ weights) and adds the result onto $x_\\ell$. All three layers together use $69{,}632$ weights—about $17\\times$ fewer than a two-layer $3 \\times 3$ block at width $256$.',
        math: String.raw`x_{\ell+1} = \operatorname{ReLU}\!\bigl(x_\ell + \operatorname{BN}(W_{1\times 1}^{\text{up}} \star z_2)\bigr),\qquad 69{,}632\text{ total weights}`,
      },
    ],
  },
};
