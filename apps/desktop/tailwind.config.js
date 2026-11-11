
/**
 * Surface colors whose tokens may carry their own alpha: glass surfaces
 * re-point them to translucent tints (see `.glass` in tailwindcss.scss).
 * `hsl(var(--x) / <alpha-value>)` would break there, since the token already
 * ends in "/ alpha", so opacity modifiers (`bg-muted/40`) are applied with
 * color-mix instead, on top of whatever alpha the token has.
 */
const surface = (token) => `color-mix(in srgb, hsl(var(--${token})) calc(<alpha-value> * 100%), transparent)`

/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ['class'],
    content: ['./src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
  	extend: {
  		fontFamily: {
  		serif: ['Editorial New', 'serif'],
  		},
  		keyframes: {
  			'artboard-float': {
  				'0%, 100%': { transform: 'translateY(0px)' },
  				'50%': { transform: 'translateY(-6px)' },
  			},
  		},
  		animation: {
  			'artboard-float': 'artboard-float 6s ease-in-out infinite',
  		},
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
  		colors: {
  			background: surface('background'),
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: surface('card'),
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: surface('popover'),
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: surface('secondary'),
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: surface('muted'),
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: surface('accent'),
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: surface('border'),
  			input: surface('input'),
  			ring: 'hsl(var(--ring))',
  			// Property sidebar tones (see --prop-* in tailwindcss.scss)
  			prop: {
  				title: surface('prop-title'),
  				label: surface('prop-label'),
  				value: surface('prop-value'),
  				select: surface('prop-select'),
  				dim: surface('prop-dim'),
  				icon: surface('prop-icon'),
  				hover: surface('prop-hover'),
  				box: surface('prop-box'),
  				'box-hover': surface('prop-box-hover'),
  				active: surface('prop-active'),
  				divider: surface('prop-divider'),
  				border: surface('prop-border'),
  				'border-strong': surface('prop-border-strong'),
  				segment: surface('prop-segment'),
  				panel: surface('prop-panel'),
  				popover: surface('prop-popover'),
  				accent: surface('prop-accent'),
  				'accent-soft': surface('prop-accent-soft')
  			},
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			}
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],

}

