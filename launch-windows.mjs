import { execFile } from 'node:child_process'
await import('./server.js')
const url = 'http://127.0.0.1:5173'
for (let attempt = 0; attempt < 40; attempt++) {
  const page = await fetch(url).catch(() => null)
  if (page?.ok && (await page.text()).includes('<title>Simpley Studio</title>')) {
    execFile('explorer.exe', [url])
    break
  }
  await new Promise(resolve => setTimeout(resolve, 250))
}
