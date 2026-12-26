// Lets a phone on the same Wi-Fi open the game: npm run phone
// Builds the finished version, serves it on this network until you press Ctrl+C, and prints the address.
import { build, preview } from 'vite';
import os from 'node:os';
const port = 5202;
await build({ logLevel: 'warn' });
const server = await preview({ preview: { host: true, port, strictPort: true }, logLevel: 'warn' });
// Virtual network cards of other programs come last; the phone cannot reach them.
const odd = /virtual|vethernet|vmware|vbox|wsl|docker|tailscale|zerotier|hamachi|vpn|loopback/i, all = Object.entries(os.networkInterfaces()).flatMap(([n, L]) => L.filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => ({ n, ip: a.address, odd: odd.test(n) }))).sort((a, b) => a.odd - b.odd || /wi-?fi|wlan/i.test(b.n) - /wi-?fi|wlan/i.test(a.n));
console.log('\n  The game is open to every device on this network until you press Ctrl+C.\n');
if (!all.length) console.log('  This computer is not on a network. Connect it to the same Wi-Fi as the phone and start again.\n');
all.forEach((a, i) => console.log(`  ${i ? 'or, if that does not open:' : 'On the phone open:'}  http://${a.ip}:${port}/   (${a.n})`));
console.log('\n  If Windows asks about the firewall, allow private networks.\n  Over Wi-Fi the phone may dim its screen by itself and the game cannot be installed; both need the https address.\n');
process.on('SIGINT', () => { server.httpServer.close(); process.exit(0); });
