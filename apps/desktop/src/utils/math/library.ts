const r = String.raw

export interface MathTemplate {
  id: string
  name: string
  latex: string
  keywords?: string[]
}

export interface MathTemplateGroup {
  id: string
  label: string
  templates: MathTemplate[]
}

/** Ready-made formulas for the editor's library column. */
export const MATH_LIBRARY: MathTemplateGroup[] = [
  {
    id: 'algebra',
    label: 'Algebra',
    templates: [
      { id: 'quadratic', name: 'Quadratic formula', latex: r`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`, keywords: ['roots', 'equation'] },
      { id: 'binomial', name: 'Binomial theorem', latex: r`(a+b)^n = \sum_{k=0}^{n} \binom{n}{k} a^{n-k} b^{k}` },
      { id: 'squares', name: 'Difference of squares', latex: r`a^2 - b^2 = (a+b)(a-b)`, keywords: ['factor'] },
      { id: 'logs', name: 'Product of logarithms', latex: r`\log_b(xy) = \log_b x + \log_b y`, keywords: ['log'] },
      { id: 'geometric', name: 'Geometric series', latex: r`\sum_{k=0}^{n-1} ar^k = a\,\frac{1-r^n}{1-r}`, keywords: ['sum'] },
      { id: 'steps', name: 'Worked steps (multi-line)', latex: r`(a+b)^2 = (a+b)(a+b) \\ = a^2 + ab + ba + b^2 \\ = a^2 + 2ab + b^2`, keywords: ['lines', 'align', 'derivation'] },
    ],
  },
  {
    id: 'calculus',
    label: 'Calculus',
    templates: [
      { id: 'derivative', name: 'Derivative', latex: r`f'(x) = \lim_{h \to 0} \frac{f(x+h) - f(x)}{h}`, keywords: ['limit'] },
      { id: 'ftc', name: 'Fundamental theorem', latex: r`\int_a^b f'(x)\,dx = f(b) - f(a)`, keywords: ['integral'] },
      { id: 'chain', name: 'Chain rule', latex: r`\frac{dy}{dx} = \frac{dy}{du} \cdot \frac{du}{dx}` },
      { id: 'taylor', name: 'Taylor series', latex: r`f(x) = \sum_{n=0}^{\infty} \frac{f^{(n)}(a)}{n!}(x-a)^n` },
      { id: 'gaussian', name: 'Gaussian integral', latex: r`\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}` },
      { id: 'parts', name: 'Integration by parts', latex: r`\int u\,dv = uv - \int v\,du` },
    ],
  },
  {
    id: 'geometry',
    label: 'Geometry & trigonometry',
    templates: [
      { id: 'pythagoras', name: 'Pythagorean theorem', latex: r`a^2 + b^2 = c^2`, keywords: ['triangle'] },
      { id: 'circle', name: 'Area of a circle', latex: r`A = \pi r^2` },
      { id: 'euler', name: 'Euler’s identity', latex: r`e^{i\pi} + 1 = 0` },
      { id: 'cosines', name: 'Law of cosines', latex: r`c^2 = a^2 + b^2 - 2ab\cos\gamma` },
      { id: 'trig', name: 'Pythagorean identity', latex: r`\sin^2\theta + \cos^2\theta = 1` },
      { id: 'distance', name: 'Distance formula', latex: r`d = \sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}` },
    ],
  },
  {
    id: 'linear',
    label: 'Linear algebra',
    templates: [
      { id: 'matrix', name: '2 × 2 matrix', latex: r`A = \begin{pmatrix} a & b \\ c & d \end{pmatrix}` },
      { id: 'det', name: 'Determinant', latex: r`\det A = \begin{vmatrix} a & b \\ c & d \end{vmatrix} = ad - bc` },
      { id: 'eigen', name: 'Eigenvalue equation', latex: r`A\mathbf{v} = \lambda\mathbf{v}` },
      { id: 'dot', name: 'Dot product', latex: r`\mathbf{a} \cdot \mathbf{b} = \sum_{i=1}^{n} a_i b_i` },
      { id: 'system', name: 'System of equations', latex: r`\begin{cases} 2x + y = 5 \\ x - y = 1 \end{cases}`, keywords: ['cases'] },
    ],
  },
  {
    id: 'statistics',
    label: 'Statistics & probability',
    templates: [
      { id: 'mean', name: 'Mean', latex: r`\bar{x} = \frac{1}{n} \sum_{i=1}^{n} x_i`, keywords: ['average'] },
      { id: 'stdev', name: 'Standard deviation', latex: r`\sigma = \sqrt{\frac{1}{N} \sum_{i=1}^{N} (x_i - \mu)^2}` },
      { id: 'normal', name: 'Normal distribution', latex: r`f(x) = \frac{1}{\sigma\sqrt{2\pi}}\, e^{-\frac{1}{2}\left(\frac{x-\mu}{\sigma}\right)^2}`, keywords: ['gaussian', 'bell'] },
      { id: 'bayes', name: 'Bayes’ theorem', latex: r`P(A \mid B) = \frac{P(B \mid A)\,P(A)}{P(B)}` },
      { id: 'binompmf', name: 'Binomial probability', latex: r`P(X = k) = \binom{n}{k} p^k (1-p)^{n-k}` },
    ],
  },
  {
    id: 'physics',
    label: 'Physics',
    templates: [
      { id: 'emc2', name: 'Mass–energy', latex: r`E = mc^2`, keywords: ['einstein'] },
      { id: 'newton', name: 'Newton’s second law', latex: r`\vec{F} = m\vec{a}`, keywords: ['force'] },
      { id: 'gravity', name: 'Universal gravitation', latex: r`F = G\frac{m_1 m_2}{r^2}` },
      { id: 'kinematics', name: 'Kinematics', latex: r`s = ut + \tfrac{1}{2}at^2`, keywords: ['motion'] },
      { id: 'schrodinger', name: 'Schrödinger equation', latex: r`i\hbar\frac{\partial}{\partial t}\Psi = \hat{H}\Psi`, keywords: ['quantum'] },
      { id: 'gauss', name: 'Gauss’s law', latex: r`\nabla \cdot \mathbf{E} = \frac{\rho}{\varepsilon_0}`, keywords: ['maxwell'] },
    ],
  },
]

export interface MathSymbol {
  /** What the button shows (rendered with KaTeX). */
  show: string
  /** What it inserts; `$1` takes the selection, `$2` is where the caret goes next. */
  insert?: string
  title: string
}

export interface MathSymbolGroup {
  id: string
  label: string
  /** Buttons per row. */
  columns: number
  symbols: MathSymbol[]
}

const sym = (latex: string, title: string): MathSymbol => ({ show: latex, title })

export const MATH_SYMBOLS: MathSymbolGroup[] = [
  {
    id: 'structures',
    label: 'Structures',
    columns: 6,
    symbols: [
      { show: r`\frac{a}{b}`, insert: r`\frac{$1}{$2}`, title: 'Fraction' },
      { show: r`\sqrt{x}`, insert: r`\sqrt{$1}`, title: 'Square root' },
      { show: r`\sqrt[n]{x}`, insert: r`\sqrt[$2]{$1}`, title: 'n-th root' },
      { show: r`x^{n}`, insert: r`^{$1}`, title: 'Superscript' },
      { show: r`x_{i}`, insert: r`_{$1}`, title: 'Subscript' },
      { show: r`x_{i}^{n}`, insert: r`_{$1}^{$2}`, title: 'Sub- and superscript' },
      { show: r`\sum_{i}^{n}`, insert: r`\sum_{$1}^{$2}`, title: 'Sum' },
      { show: r`\prod_{i}^{n}`, insert: r`\prod_{$1}^{$2}`, title: 'Product' },
      { show: r`\int_{a}^{b}`, insert: r`\int_{$1}^{$2}`, title: 'Integral' },
      { show: r`\iint`, insert: r`\iint_{$1}`, title: 'Double integral' },
      { show: r`\oint`, insert: r`\oint_{$1}`, title: 'Contour integral' },
      { show: r`\lim_{x\to a}`, insert: r`\lim_{$1 \to $2}`, title: 'Limit' },
      { show: r`\left( x \right)`, insert: r`\left( $1 \right)`, title: 'Parentheses that grow' },
      { show: r`\left[ x \right]`, insert: r`\left[ $1 \right]`, title: 'Brackets that grow' },
      { show: r`\left\{ x \right\}`, insert: r`\left\{ $1 \right\}`, title: 'Braces that grow' },
      { show: r`\left| x \right|`, insert: r`\left| $1 \right|`, title: 'Absolute value' },
      { show: r`\left\| x \right\|`, insert: r`\left\| $1 \right\|`, title: 'Norm' },
      { show: r`\binom{n}{k}`, insert: r`\binom{$1}{$2}`, title: 'Binomial coefficient' },
      { show: r`\begin{pmatrix} a & b \\ c & d \end{pmatrix}`, insert: r`\begin{pmatrix} $1 & $2 \\  &  \end{pmatrix}`, title: 'Matrix (parentheses)' },
      { show: r`\begin{bmatrix} a & b \\ c & d \end{bmatrix}`, insert: r`\begin{bmatrix} $1 & $2 \\  &  \end{bmatrix}`, title: 'Matrix (brackets)' },
      { show: r`\begin{vmatrix} a & b \\ c & d \end{vmatrix}`, insert: r`\begin{vmatrix} $1 & $2 \\  &  \end{vmatrix}`, title: 'Determinant' },
      { show: r`\begin{cases} a \\ b \end{cases}`, insert: r`\begin{cases} $1 \\ $2 \end{cases}`, title: 'Cases' },
      { show: r`\text{abc}`, insert: r`\text{$1}`, title: 'Plain text' },
      { show: r`a \\ b`, insert: r` \\ `, title: 'New line' },
    ],
  },
  {
    id: 'accents',
    label: 'Accents',
    columns: 6,
    symbols: [
      { show: r`\hat{a}`, insert: r`\hat{$1}`, title: 'Hat' },
      { show: r`\bar{a}`, insert: r`\bar{$1}`, title: 'Bar' },
      { show: r`\vec{a}`, insert: r`\vec{$1}`, title: 'Vector' },
      { show: r`\dot{a}`, insert: r`\dot{$1}`, title: 'Dot' },
      { show: r`\ddot{a}`, insert: r`\ddot{$1}`, title: 'Double dot' },
      { show: r`\tilde{a}`, insert: r`\tilde{$1}`, title: 'Tilde' },
      { show: r`\widehat{AB}`, insert: r`\widehat{$1}`, title: 'Wide hat' },
      { show: r`\overline{AB}`, insert: r`\overline{$1}`, title: 'Overline' },
      // TypeScript 4 rejects \u and \x even in raw templates: plain strings for these.
      { show: '\\underline{AB}', insert: '\\underline{$1}', title: 'Underline' },
      { show: r`\overrightarrow{AB}`, insert: r`\overrightarrow{$1}`, title: 'Arrow over' },
      { show: r`\overbrace{abc}^{n}`, insert: r`\overbrace{$1}^{$2}`, title: 'Brace over' },
      { show: '\\underbrace{abc}_{n}', insert: '\\underbrace{$1}_{$2}', title: 'Brace under' },
      { show: r`\boxed{x}`, insert: r`\boxed{$1}`, title: 'Box' },
      { show: r`\cancel{x}`, insert: r`\cancel{$1}`, title: 'Cancel' },
      { show: r`\mathbf{x}`, insert: r`\mathbf{$1}`, title: 'Bold' },
      { show: r`\mathbb{R}`, insert: r`\mathbb{$1}`, title: 'Blackboard bold' },
      { show: r`\mathcal{L}`, insert: r`\mathcal{$1}`, title: 'Calligraphic' },
      // \textcolor colors its argument only; \color would switch the rest of the formula.
      { show: r`\textcolor{#e11d48}{x}`, insert: r`\textcolor{#e11d48}{$1}`, title: 'Colored part' },
    ],
  },
  {
    id: 'greek',
    label: 'Greek',
    columns: 8,
    symbols: [
      ...['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega']
        .map((name) => sym(`\\${name}`, name)),
      ...['Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega']
        .map((name) => sym(`\\${name}`, name)),
    ],
  },
  {
    id: 'operators',
    label: 'Operators',
    columns: 8,
    symbols: [
      sym('+', 'Plus'), sym('-', 'Minus'), sym(r`\times`, 'Times'), sym(r`\div`, 'Divide'),
      sym(r`\pm`, 'Plus or minus'), sym(r`\mp`, 'Minus or plus'), sym(r`\cdot`, 'Dot'), sym(r`\ast`, 'Asterisk'),
      sym(r`\circ`, 'Compose'), sym(r`\bullet`, 'Bullet'), sym(r`\oplus`, 'Direct sum'), sym(r`\otimes`, 'Tensor product'),
      sym(r`\nabla`, 'Nabla'), sym(r`\partial`, 'Partial'), sym(r`\infty`, 'Infinity'), sym(r`\prime`, 'Prime'),
      sym(r`\sum`, 'Sum'), sym(r`\prod`, 'Product'), sym(r`\int`, 'Integral'), sym(r`\oint`, 'Contour integral'),
      sym(r`\hbar`, 'h-bar'), sym(r`\ell`, 'ell'), sym(r`\degree`, 'Degree'), sym(r`\%`, 'Percent'),
      sym(r`\cdots`, 'Centered dots'), sym(r`\ldots`, 'Dots'), sym(r`\vdots`, 'Vertical dots'), sym(r`\ddots`, 'Diagonal dots'),
    ],
  },
  {
    id: 'relations',
    label: 'Relations',
    columns: 8,
    symbols: [
      sym('=', 'Equals'), sym(r`\neq`, 'Not equal'), sym(r`\approx`, 'Approximately'), sym(r`\equiv`, 'Identical'),
      sym(r`\sim`, 'Similar'), sym(r`\simeq`, 'Similar or equal'), sym(r`\cong`, 'Congruent'), sym(r`\propto`, 'Proportional'),
      sym('<', 'Less than'), sym('>', 'Greater than'), sym(r`\leq`, 'Less or equal'), sym(r`\geq`, 'Greater or equal'),
      sym(r`\ll`, 'Much less'), sym(r`\gg`, 'Much greater'), sym(r`\mid`, 'Divides'), sym(r`\parallel`, 'Parallel'),
      sym(r`\perp`, 'Perpendicular'), sym(r`\angle`, 'Angle'), sym(r`\triangle`, 'Triangle'), sym(r`\doteq`, 'Defined as'),
      sym(r`:=`, 'Assignment'), sym(r`\models`, 'Models'), sym(r`\vdash`, 'Proves'), sym(r`\asymp`, 'Asymptotic'),
    ],
  },
  {
    id: 'arrows',
    label: 'Arrows',
    columns: 8,
    symbols: [
      sym(r`\to`, 'To'), sym(r`\gets`, 'From'), sym(r`\leftrightarrow`, 'Both ways'), sym(r`\mapsto`, 'Maps to'),
      sym(r`\Rightarrow`, 'Implies'), sym(r`\Leftarrow`, 'Implied by'), sym(r`\Leftrightarrow`, 'If and only if'), sym(r`\iff`, 'Iff'),
      sym('\\uparrow', 'Up'), sym(r`\downarrow`, 'Down'), sym(r`\nearrow`, 'North-east'), sym(r`\searrow`, 'South-east'),
      sym(r`\longrightarrow`, 'Long right'), sym(r`\Longrightarrow`, 'Long implies'), sym(r`\rightleftharpoons`, 'Equilibrium'), sym(r`\hookrightarrow`, 'Inclusion'),
      { show: '\\xrightarrow{f}', insert: '\\xrightarrow{$1}', title: 'Labelled arrow' },
      { show: '\\xleftarrow{f}', insert: '\\xleftarrow{$1}', title: 'Labelled arrow (left)' },
    ],
  },
  {
    id: 'sets',
    label: 'Sets & logic',
    columns: 8,
    symbols: [
      sym(r`\in`, 'Element of'), sym(r`\notin`, 'Not an element of'), sym(r`\subset`, 'Subset'), sym(r`\supset`, 'Superset'),
      sym(r`\subseteq`, 'Subset or equal'), sym(r`\supseteq`, 'Superset or equal'), sym(r`\cup`, 'Union'), sym(r`\cap`, 'Intersection'),
      sym(r`\setminus`, 'Set minus'), sym(r`\emptyset`, 'Empty set'), sym(r`\forall`, 'For all'), sym(r`\exists`, 'Exists'),
      sym(r`\nexists`, 'Does not exist'), sym(r`\neg`, 'Not'), sym(r`\land`, 'And'), sym(r`\lor`, 'Or'),
      sym(r`\therefore`, 'Therefore'), sym(r`\because`, 'Because'), sym(r`\mathbb{N}`, 'Natural numbers'), sym(r`\mathbb{Z}`, 'Integers'),
      sym(r`\mathbb{Q}`, 'Rationals'), sym(r`\mathbb{R}`, 'Reals'), sym(r`\mathbb{C}`, 'Complex numbers'), sym(r`\aleph_0`, 'Aleph null'),
    ],
  },
  {
    id: 'functions',
    label: 'Functions',
    columns: 6,
    symbols: [
      ...['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'exp', 'max', 'min', 'det', 'gcd', 'deg']
        .map((name) => sym(`\\${name}`, name)),
      { show: r`\log_{b}`, insert: r`\log_{$1}`, title: 'Log base b' },
      { show: r`\operatorname{f}`, insert: r`\operatorname{$1}`, title: 'Custom operator name' },
      { show: r`f(x)`, insert: r`f($1)`, title: 'Function' },
      { show: r`\frac{d}{dx}`, insert: r`\frac{d}{d$1}`, title: 'Derivative' },
      { show: r`\frac{\partial}{\partial x}`, insert: r`\frac{\partial}{\partial $1}`, title: 'Partial derivative' },
      { show: r`\,dx`, insert: r`\,d$1`, title: 'Differential (with thin space)' },
    ],
  },
]
