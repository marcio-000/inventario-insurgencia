import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import deployment from './vercel.json' with { type: 'json' }

const headers = Object.fromEntries(
  deployment.headers[0].headers.map(({ key, value }) => [key, value]),
)

function checkEnvironment() {
  return {
    name: 'inventory-environment',
    config(_, { mode }) {
      const env = loadEnv(mode, process.cwd(), 'VITE_')
      if (
        env.VITE_SUPABASE_URL !== 'https://ccchmiplbngjoahihpyk.supabase.co'
      ) {
        throw Error('Configure VITE_SUPABASE_URL conforme .env.example.')
      }
      if (
        !/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.VITE_SUPABASE_KEY || '')
      ) {
        throw Error(
          'Use a chave publica sb_publishable_ do Supabase em VITE_SUPABASE_KEY.',
        )
      }
    },
  }
}
export default defineConfig({
  plugins: [checkEnvironment(), react()],
  preview: { port: 3000, strictPort: true, headers },
  server: {
    port: 3000,
    strictPort: true,
    headers: {
      ...headers,
      'Content-Security-Policy':
        headers['Content-Security-Policy'] +
        " ws://localhost:3000; script-src 'self' 'unsafe-inline'",
    },
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,local}',
        '**/.git/**',
        '**/output/**',
      ],
    },
  },
})
