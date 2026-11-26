module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F7F3EA', card: '#FFFDF7', ink: '#1B1B1F', muted: '#6B6A73', blue: '#2F5BFF',
        hi: '#FFD23F', bad: '#E5484D', good: '#2DA44E', line: 'rgba(27,27,31,0.18)'
      },
      fontFamily: {
        display: ['Fraunces', 'Iowan Old Style', 'Palatino Linotype', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SF Mono', 'Menlo', 'Consolas', 'monospace']
      },
      boxShadow: { note: '4px 4px 0 0 #1B1B1F' }
    }
  },
  plugins: []
};
