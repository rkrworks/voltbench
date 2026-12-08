/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        bench: {
          bg: 'var(--bg)',
          surface: 'var(--surface)',
          panel: 'var(--panel)',
          elevated: 'var(--elevated)',
          border: 'var(--border)',
          'border-strong': 'var(--border-strong)',
          ink: 'var(--ink)',
          muted: 'var(--muted)',
          accent: 'var(--accent)',
          'accent-hover': 'var(--accent-hover)',
          'accent-soft': 'var(--accent-soft)',
          amber: 'var(--amber)',
          danger: 'var(--danger)',
          success: 'var(--success)',
        },
      },
      borderRadius: {
        sharp: '4px',
        panel: '6px',
        frame: '8px',
      },
    },
  },
  plugins: [],
};
