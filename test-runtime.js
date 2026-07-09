import puppeteer from 'puppeteer';
import { spawn } from 'child_process';

async function run() {
  const server = spawn('npm', ['run', 'preview', '--', '--port', '4173'], { stdio: 'pipe', shell: true });
  
  await new Promise(r => setTimeout(r, 2000));
  
  console.log("Launching puppeteer...");
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('BROWSER LOG:', msg.text()));
  page.on('pageerror', err => console.log('BROWSER ERROR:', err.message));
  
  await page.goto('http://localhost:4173');
  await new Promise(r => setTimeout(r, 2000));
  
  const rootText = await page.evaluate(() => document.getElementById('root')?.innerText || '');
  console.log('--- ROOT CONTENT ---');
  console.log(rootText);
  console.log('--------------------');
  
  await browser.close();
  server.kill();
}

run().catch(console.error);
