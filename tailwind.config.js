'use strict';

module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          dark: '#060911', card: '#0b1120', cyan: '#06b6d4',
          blue: '#3b82f6', purple: '#8b5cf6', emerald: '#10b981', amber: '#f59e0b'
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'sans-serif'],
        heading: ['"Outfit"', 'sans-serif'],
        mono: ['"Fira Code"', 'monospace']
      }
    }
  }
};
