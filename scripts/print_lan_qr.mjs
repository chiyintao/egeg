import os from 'node:os';
import QRCode from 'qrcode';

const port = Number(process.argv[2] || 4173);

function pickLanIps() {
  const interfaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      let score = 0;
      if (/wi-fi|wlan|wireless|无线/i.test(name)) score += 30;
      if (/ethernet|以太网/i.test(name)) score += 20;
      if (/virtual|vmware|vbox|hyper-v|wsl|docker|vEthernet/i.test(name)) score -= 50;
      if (addr.address.startsWith('192.168.')) score += 15;
      else if (addr.address.startsWith('10.')) score += 10;
      candidates.push({ name, address: addr.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

const ips = pickLanIps();
if (ips.length === 0) {
  console.log('\n未检测到局域网 Wi-Fi IP，请确认电脑已连接路由器。\n');
  console.log(`本机访问地址: http://127.0.0.1:${port}\n`);
  process.exit(0);
}

const primary = ips[0];
const url = `http://${primary.address}:${port}`;

console.log('\n====================================================');
console.log('  研词破晓 · KaoYanLex 手机 / 平板局域网扫码直连');
console.log('====================================================');
console.log(`  推荐地址 (${primary.name}): ${url}`);
if (ips.length > 1) {
  console.log('  其他备用地址:');
  for (const alt of ips.slice(1, 3)) {
    console.log(`    - http://${alt.address}:${port} (${alt.name})`);
  }
}
console.log('  提示: 手机/平板与电脑连同一 Wi-Fi 后直接扫码打开');
console.log('        支持 8 位真人播音员语音 + 局域网三端进度同步');
console.log('====================================================\n');

const qrText = await QRCode.toString(url, { type: 'terminal', small: true });
console.log(qrText);
