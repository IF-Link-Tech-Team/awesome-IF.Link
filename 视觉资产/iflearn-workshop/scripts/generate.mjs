import {spawn} from 'node:child_process';
import {copyFile, cp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const skillRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configPath = resolve(process.argv[2] || join(skillRoot, 'content.example.json'));
const outputDir = resolve(process.argv[3] || join(process.cwd(), 'iflearn-output'));
const configDir = dirname(configPath);
const config = JSON.parse(await readFile(configPath, 'utf8'));
const sleep = ms => new Promise(resolveSleep => setTimeout(resolveSleep, ms));
const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const resolveInput = path => path && (path.startsWith('/') ? path : resolve(configDir, path));
const fitSize = (value, tiers) => {
  const length = Array.from(String(value || '')).length;
  return (tiers.find(([limit]) => length <= limit) || tiers[tiers.length - 1])[1];
};
const titleEnSize = () => fitSize(config.TITLE_EN, [[10, 86], [16, 82], [22, 72], [Infinity, 62]]);
const titleZhSize = () => Array.from(config.TITLE_ZH || '').length <= 12 ? 41 : 34;
const wechatTitleEnSize = () => fitSize(config.TITLE_EN, [[8, 92], [12, 80], [18, 66], [Infinity, 54]]);
const wechatTitleZhSize = () => fitSize(config.TITLE_ZH, [[14, 64], [20, 56], [Infinity, 46]]);
const coverTitleEnSize = () => fitSize(config.TITLE_EN, [[8, 128], [12, 112], [18, 90], [Infinity, 72]]);
const coverTitleZhSize = () => fitSize(config.TITLE_ZH, [[18, 92], [24, 78], [Infinity, 64]]);

await mkdir(outputDir, {recursive: true});
await cp(join(skillRoot, 'assets'), join(outputDir, 'assets'), {recursive: true});

async function copyInput(input, destinationName) {
  const source = resolveInput(input);
  if (!source) return '';
  const destination = join(outputDir, 'assets', destinationName || `custom${extname(source)}`);
  await copyFile(source, destination);
  return destination;
}

const organizerLogoPath = await copyInput(config.ORGANIZER_LOGO, `organizer-logo${extname(config.ORGANIZER_LOGO || '')}`);
const organizerLogoHtml = organizerLogoPath
  ? `<img class="organizer-logo" src="assets/${organizerLogoPath.split('/').pop()}" alt="${escapeHtml(config.ORGANIZER)} Logo">`
  : '';

const qrPath = await copyInput(config.QR_IMAGE, `course-qr${extname(config.QR_IMAGE || '')}`);
const qrHtml = qrPath
  ? `<img src="assets/${qrPath.split('/').pop()}" alt="课程报名二维码">`
  : '<div class="qr-placeholder">二维码待补充</div>';

const groupQrInput = config.GROUP_QR_IMAGE || config.QR_IMAGE;
const groupQrPath = await copyInput(groupQrInput, `community-qr${extname(groupQrInput || '')}`);
const groupQrHtml = groupQrPath
  ? `<img src="assets/${groupQrPath.split('/').pop()}" alt="活动交流群二维码">`
  : '<div class="qr-placeholder">二维码待补充</div>';
const officialQrHtml = '<img src="assets/social/qr-wechat.png" alt="IF.Link 微信公众号二维码">';

let illustrationHtml = '';
const illustrationSource = config.ILLUSTRATION_FILE
  ? resolveInput(config.ILLUSTRATION_FILE)
  : join(skillRoot, 'assets', 'illustrations', `${config.ILLUSTRATION || 'cube'}.svg`);
if (config.ILLUSTRATION_FILE || config.ILLUSTRATION !== 'cube') {
  if (extname(illustrationSource).toLowerCase() === '.svg') {
    illustrationHtml = await readFile(illustrationSource, 'utf8');
  } else {
    const copied = await copyInput(illustrationSource, `theme-art${extname(illustrationSource)}`);
    illustrationHtml = `<img src="assets/${copied.split('/').pop()}" alt="${escapeHtml(config.TITLE_ZH)}主题插画">`;
  }
} else {
  illustrationHtml = '<img src="assets/illustrations/cube.png" alt="IF.Learn 橙色立体模块">';
}

const schedule = Array.isArray(config.SCHEDULE)
  ? config.SCHEDULE
  : [config.BENEFIT_1, config.BENEFIT_2, config.BENEFIT_3].filter(Boolean).map(title => ({title, description: ''}));
const scheduleHtml = schedule.map((item, index) => `<div class="schedule-row"><h3><span>${String(index + 1).padStart(2, '0')}</span>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description || '')}</p></div>`).join('');
const scheduleLongHtml = schedule.map((item, index) => `<article class="step"><span class="step-number">${String(index).padStart(2, '0')}</span><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description || '')}</p></div></article>`).join('');
const wechatHeight = Number(config.WECHAT_POSTER_HEIGHT) || Math.max(2400, Math.ceil((1780 + schedule.length * 174) / 50) * 50);

const organizationRows = Array.isArray(config.ORGANIZATION_ROWS) && config.ORGANIZATION_ROWS.length
  ? config.ORGANIZATION_ROWS
  : [{label: config.ORGANIZER_LABEL || '主办方', items: [config.ORGANIZER].filter(Boolean)}];
const organizationsHtml = organizationRows.map(row => {
  const items = (Array.isArray(row.items) ? row.items : [row.items]).filter(Boolean);
  return `<div class="org-row"><p class="org-label">${escapeHtml(row.label || '')}</p><p class="org-content">${items.map(escapeHtml).join('<br>')}</p></div>`;
}).join('');

const courseFacts = (Array.isArray(config.COURSE_FACTS)
  ? config.COURSE_FACTS
  : [config.DURATION, config.TOPICS].filter(Boolean)
).filter(Boolean).slice(0, 3);
const courseFactsHtml = courseFacts.map(fact => `<span>${escapeHtml(fact)}</span>`).join('');
const communityCaption = config.GROUP_QR_CAPTION || (config.GROUP_QR_IMAGE ? '活动交流群' : config.QR_CAPTION || '扫码报名');

const derived = {
  TITLE_EN_SIZE: titleEnSize(),
  TITLE_ZH_SIZE: titleZhSize(),
  WECHAT_TITLE_EN_SIZE: wechatTitleEnSize(),
  WECHAT_TITLE_ZH_SIZE: wechatTitleZhSize(),
  COVER_TITLE_EN_SIZE: coverTitleEnSize(),
  COVER_TITLE_ZH_SIZE: coverTitleZhSize(),
  ORGANIZER_LOGO_HTML: organizerLogoHtml,
  QR_HTML: qrHtml,
  GROUP_QR_HTML: groupQrHtml,
  OFFICIAL_QR_HTML: officialQrHtml,
  ILLUSTRATION_HTML: illustrationHtml,
  ROLLUP_SLOGAN: config.ROLLUP_SLOGAN || '用 AI，把想法做成作品',
  SCHEDULE_HTML: scheduleHtml,
  SCHEDULE_LONG_HTML: scheduleLongHtml,
  WECHAT_HEIGHT: String(wechatHeight),
  ORGANIZATIONS_HTML: organizationsHtml,
  COURSE_FACTS_HTML: courseFactsHtml,
  COURSE_TECH: escapeHtml(config.COURSE_TECH || config.TOPICS || 'IF.LEARN WORKSHOP'),
  SERIES_KICKER: escapeHtml(`IF.Learn Workshop · ${config.EDITION || '课程篇'}`),
  GROUP_QR_CAPTION: escapeHtml(communityCaption),
  COMMUNITY_KICKER: escapeHtml(config.COMMUNITY_KICKER || 'JOIN THE COMMUNITY'),
  COMMUNITY_TITLE: escapeHtml(config.COMMUNITY_TITLE || '扫码入群 · 一起创造'),
  COMMUNITY_COPY: escapeHtml(config.COMMUNITY_COPY || config.FOLLOW_UP || '活动交流与现场协作，关注公众号获取后续共创活动信息。'),
  FOOTER_ORGANIZER: escapeHtml(config.ORGANIZER || 'IF.Link AI 创客与科技交流社区')
};
const values = {...config, ...derived};

function fillTemplate(template, html) {
  return template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (token, key) => {
    if (!(key in values)) throw new Error(`Missing content field: ${key}`);
    const value = String(values[key]);
    return html && !Object.keys(derived).includes(key) ? escapeHtml(value) : value;
  });
}

const templates = [
  ['horizontal.html', 'horizontal.html', true],
  ['rollup.html', 'rollup.html', true],
  ['banner.html', 'banner.html', true],
  ['wechat-long.html', 'wechat-long.html', true],
  ['cover-16x9.html', 'cover-16x9.html', true],
  ['wechat-forward.txt', 'wechat-forward.txt', false]
];
for (const [templateName, outputName, html] of templates) {
  const template = await readFile(join(skillRoot, 'templates', templateName), 'utf8');
  const result = fillTemplate(template, html);
  if (/{{[A-Z0-9_]+}}/.test(result)) throw new Error(`Unresolved placeholder in ${outputName}`);
  await writeFile(join(outputDir, outputName), result);
}

const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9400 + process.pid % 400;
const chromeProfile = join(outputDir, '.chrome-render');
const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  '--allow-file-access-from-files',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${chromeProfile}`,
  '--force-device-scale-factor=1',
  '--window-size=1280,720',
  'about:blank'
], {stdio: 'ignore'});

let ws;
try {
  let pages;
  for (let i = 0; i < 80; i++) {
    try {
      pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      break;
    } catch {
      await sleep(100);
    }
  }
  if (!pages) throw new Error('Chrome did not start');
  const page = pages.find(item => item.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolveSocket, rejectSocket) => {
    ws.onopen = resolveSocket;
    ws.onerror = rejectSocket;
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const handlers = pending.get(message.id);
      pending.delete(message.id);
      message.error ? handlers.reject(message.error) : handlers.resolve(message.result);
    }
  };
  const call = (method, params = {}) => new Promise((resolveCall, rejectCall) => {
    const nextId = ++id;
    pending.set(nextId, {resolve: resolveCall, reject: rejectCall});
    ws.send(JSON.stringify({id: nextId, method, params}));
  });
  await call('Page.enable');

  async function capture(htmlName, outputName, width, height, deviceScaleFactor) {
    await call('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor, mobile: false});
    await call('Page.navigate', {url: pathToFileURL(join(outputDir, htmlName)).href});
    let ready = false;
    for (let i = 0; i < 100; i++) {
      const result = await call('Runtime.evaluate', {
        expression: 'window.posterReady && window.posterReady()',
        returnByValue: true
      });
      if (result.result.value) {
        ready = true;
        break;
      }
      await sleep(100);
    }
    if (!ready) throw new Error(`Assets did not finish loading: ${htmlName}`);
    const screenshot = await call('Page.captureScreenshot', {format: 'png', fromSurface: true});
    await writeFile(join(outputDir, outputName), Buffer.from(screenshot.data, 'base64'));
  }

  await capture('horizontal.html', 'horizontal.png', 1280, 720, 1);
  await capture('horizontal.html', 'horizontal@2x.png', 1280, 720, 2);
  await capture('rollup.html', 'rollup.png', 800, 2000, 1);
  await capture('rollup.html', 'rollup@2x.png', 1600, 4000, 1);
  await capture('banner.html', 'banner.png', 1500, 250, 1);
  await capture('banner.html', 'banner@2x.png', 3000, 500, 1);
  await capture('wechat-long.html', 'wechat-long.png', 1080, wechatHeight, 1);
  await capture('wechat-long.html', 'wechat-long@2x.png', 1080, wechatHeight, 2);
  await capture('cover-16x9.html', 'cover-16x9.png', 1920, 1080, 1);
  await capture('cover-16x9.html', 'cover-16x9@2x.png', 1920, 1080, 2);
} finally {
  if (ws) ws.close();
  chrome.kill('SIGTERM');
  await sleep(300);
  await rm(chromeProfile, {recursive: true, force: true});
}

console.log(`IF.Learn workshop package generated: ${outputDir}`);
console.log('horizontal.png / horizontal@2x.png');
console.log('rollup.png / rollup@2x.png');
console.log('banner.png / banner@2x.png');
console.log('wechat-long.png / wechat-long@2x.png');
console.log('cover-16x9.png / cover-16x9@2x.png');
console.log('wechat-forward.txt');
