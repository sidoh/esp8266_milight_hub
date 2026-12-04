import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'C:\\Users\\Paul\\Dev\\smart-spaces-suite\\esp8266_milight_hub';

// Helper: find matching closing brace '}' starting from the opening '{' at openIdx
function findMatchingBrace(str, openIdx) {
  let depth = 0;
  let inStr = '';
  let esc = false;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (inStr) {
      if (ch === inStr) inStr = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// A. Patch remote_studio.js: replace the setInterval(... fetch('/about') ..., 650) block cleanly
const rsPath = path.join(ROOT, 'remote_studio.js');
let rs = fs.readFileSync(rsPath, 'utf8');
const fetchAboutIdx = rs.indexOf("fetch('/about'");
if (fetchAboutIdx === -1) throw new Error("Could not find fetch('/about' in remote_studio.js");

const setIntStart = rs.lastIndexOf('setInterval(', fetchAboutIdx);
const arrowOpenBrace = rs.indexOf('{', setIntStart);
const arrowCloseBrace = findMatchingBrace(rs, arrowOpenBrace);
const semiAfterSetInt = rs.indexOf(';', arrowCloseBrace);

if (setIntStart === -1 || arrowOpenBrace === -1 || arrowCloseBrace === -1 || semiAfterSetInt === -1) {
  throw new Error('Could not find exact brace boundaries for setInterval in remote_studio.js');
}

const origCallbackBody = rs.slice(arrowOpenBrace + 1, arrowCloseBrace);
const safeAboutPoller = `(function mlrsSafeSingleFlightAbout() {
      let busy = false;
      async function tick() {
        if (busy || document.hidden || window.__mlrsWeb2PollerActive || (location.port && location.port !== '80')) {
          setTimeout(tick, 4000);
          return;
        }
        busy = true;
        const ctl = new AbortController();
        const tid = setTimeout(() => ctl.abort(), 1800);
        try {
          ${origCallbackBody.replace("fetch('/about', { cache: 'no-store' })", "fetch('/about', { cache: 'no-store', signal: ctl.signal })")}
        } finally {
          clearTimeout(tid);
          busy = false;
          setTimeout(tick, 4500);
        }
      }
      setTimeout(tick, 2500);
    })();`;

rs = rs.slice(0, setIntStart) + safeAboutPoller + rs.slice(semiAfterSetInt + 1);
fs.writeFileSync(rsPath, rs, 'utf8');
console.log('Cleanly patched remote_studio.js: 650ms setInterval replaced with idle-yielding single-flight poller!');

// B. Patch web2/src/pages/remotes.tsx using exact brace-counting + live WS :81 3-Tap Pairing
const remPath = path.join(ROOT, 'web2', 'src', 'pages', 'remotes.tsx');
let rem = fs.readFileSync(remPath, 'utf8');

const marker = '// Poll /api/remotes/last_seen';
const mIdx = rem.indexOf(marker);
if (mIdx === -1) throw new Error('Could not find Poll /api/remotes/last_seen in remotes.tsx');

const rSetInt = rem.indexOf('const timer = setInterval(', mIdx);
const rOpenBrace = rem.indexOf('{', rSetInt);
const rCloseBrace = findMatchingBrace(rem, rOpenBrace);
const rClearMatch = rem.slice(rCloseBrace).match(/^\}\s*,\s*320\);\s*return\s*\(\)\s*=>\s*clearInterval\(timer\);/);

if (rSetInt === -1 || rOpenBrace === -1 || rCloseBrace === -1 || !rClearMatch) {
  throw new Error('Could not find exact setInterval(..., 320) block in remotes.tsx');
}

let innerPollBody = rem.slice(rOpenBrace + 1, rCloseBrace);
innerPollBody = innerPollBody.replace(
  'fetch("/api/remotes/last_seen")',
  'fetch("/api/remotes/last_seen", { signal: ctl.signal, cache: "no-store" })'
);
innerPollBody = innerPollBody.replace(
  /if\s*\(seenSeqRef\.current\s*===\s*-1\)\s*\{\s*seenSeqRef\.current\s*=\s*Number\(data\.seq\);\s*if\s*\(data\.device_id\)\s*setLastRf\(data\);\s*return;\s*\}/,
  `if (seenSeqRef.current === -1) {
          seenSeqRef.current = Number(data.seq);
          if (data.device_id) setLastRf(data);
          if (!modalOpen || pairStepRef.current !== 0) return;
        }`
);

const hasRefs = rem.includes('modalOpenRef') && rem.includes('listeningRef');
const delayExpr = hasRefs
  ? '(modalOpenRef.current || listeningRef.current ? 420 : 1400)'
  : '(modalOpen ? 420 : 1300)';

const singleFlightRemotes = `(window as any).__mlrsWeb2PollerActive = true;
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;

    const pollOnce = async () => {
      if (cancelled || inFlight) return;
      if (typeof document !== "undefined" && document.hidden) {
        pollTimer = setTimeout(pollOnce, 2000);
        return;
      }
      inFlight = true;
      const ctl = new AbortController();
      const abortId = setTimeout(() => ctl.abort(), 1800);
      try {${innerPollBody}
      } finally {
        clearTimeout(abortId);
        inFlight = false;
        if (!cancelled) {
          pollTimer = setTimeout(pollOnce, ${delayExpr});
        }
      }
    };

    pollOnce();
    return () => {
      cancelled = true;
      (window as any).__mlrsWeb2PollerActive = false;
      if (pollTimer) clearTimeout(pollTimer);
    };`;

rem = rem.slice(0, rSetInt) + singleFlightRemotes + rem.slice(rCloseBrace + rClearMatch[0].length);

// Add instant WebSocket :81 listener for 3-Tap Pairing so Step 1 locks in <20ms!
if (!rem.includes('useWebSocketContext')) {
  rem = `import { useWebSocketContext } from "@/lib/websocket";\n` + rem;
  rem = rem.replace(
    'pairCandidateIdRef.current = pairCandidateId;',
    `pairCandidateIdRef.current = pairCandidateId;
  const wsPairCtx = useWebSocketContext();
  useEffect(() => {
    const msg: any = wsPairCtx?.lastMessage;
    if (!msg || msg.t !== "packet" || !msg.d || !modalOpen) return;
    const devId = Number(msg.d.di || 0);
    const rt = String(msg.d.rt || "fut089");
    const gi = Number(msg.d.gi ?? 0);
    const st = String(msg.u?.state || msg.s?.state || "").toLowerCase();
    if (!devId) return;
    const hexStr = "0x" + devId.toString(16).toUpperCase().padStart(4, "0");
    if (pairStepRef.current === 0) {
      setPairCandidateId(devId);
      setPairStep(1);
      setWHex(hexStr);
      setWProto(rt);
      setWPrefix("milight/actions/rem_" + devId.toString(16).toLowerCase().padStart(4, "0"));
      setModalSniffBanner(\`Step 1/3 Locked onto \${hexStr} (\${rt})! Now press ANY [ON] or Zone button on that same remote.\`);
    } else if (devId === pairCandidateIdRef.current) {
      if (pairStepRef.current === 1 && st === "on") {
        setPairStep(2);
        if (gi >= 5) setWZones(8);
        setModalSniffBanner(\`Step 2/3 Verified [ON] on \${hexStr}! Finally press [OFF] to finish verification.\`);
      } else if (pairStepRef.current === 2 && st === "off") {
        setPairStep(3);
        setModalSniffBanner(\`3/3 Verified \${hexStr} (\${rt})! Ready to Save.\`);
      }
    }
  }, [wsPairCtx?.lastMessage, modalOpen]);`
  );
}

fs.writeFileSync(remPath, rem, 'utf8');
console.log('Cleanly patched web2/src/pages/remotes.tsx (brace-verified + live WS :81 3-Tap Pairing)!');