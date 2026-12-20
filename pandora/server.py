#!/usr/bin/env python3
"""Kleine server voor Smakelijk op Pandora: bewaart het weekmenu en toont het aan Nils.
Alleen standaardbibliotheek van Python. Luistert op 127.0.0.1:8090 (Tailscale zet er HTTPS voor)."""
import json, os, html
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'menu.json')
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

def read():
    try:
        return json.load(open(DATA))
    except Exception:
        return {'days': {}}

PAGE = """<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Wat eten we?</title><style>
body{font:18px -apple-system,sans-serif;margin:0;background:#f4f6f4;color:#111}
h1{margin:0;padding:18px;background:#2e7d32;color:#fff;font-size:26px}
.d{display:flex;gap:14px;padding:14px 18px;background:#fff;border-bottom:1px solid #ddd}
.d b{width:92px;flex:none}.t{background:#fff8e1}.m{color:#777;font-size:15px}
@media(prefers-color-scheme:dark){body{background:#111;color:#eee}.d{background:#1b1b1b;border-color:#333}.t{background:#3a3000}}
</style></head><body><h1>Wat eten we?</h1><div id="l"></div><script>
fetch('/api/menu').then(r=>r.json()).then(function(m){
 var o='',n=new Date(),k=n.toISOString().slice(0,10);
 for(var i=0;i<14;i++){var d=new Date(n.getFullYear(),n.getMonth(),n.getDate()+i);
  var s=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
  var e=m.days[s];var t=e?e.title.replace(/[&<>]/g,'?'):'';
  o+='<div class="d'+(i==0?' t':'')+'"><b>'+d.toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'})+'</b><span>'+(t||'<span class=m>nog niets gepland</span>')+(e&&e.time?' <span class=m>'+e.time+' min</span>':'')+'</span></div>';}
 document.getElementById('l').innerHTML=o;});
</script></body></html>"""

SYNC = """<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Menu versturen</title>
<style>body{font:20px -apple-system,sans-serif;padding:30px;text-align:center}</style></head><body><p id="m">Bezig...</p><script>
try{var d=JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(1)))));
fetch('/api/menu',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){if(!r.ok)throw 0;
document.getElementById('m').textContent='Klaar! Het menu staat voor Nils klaar. Je kunt dit venster sluiten.';history.replaceState(null,'','/sync');}).catch(function(){document.getElementById('m').textContent='Versturen mislukt.';});}
catch(e){document.getElementById('m').textContent='Geen menu ontvangen. Open deze pagina via de knop in Smakelijk.';}
</script></body></html>"""

class H(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype='application/json'):
        b = body if isinstance(body, bytes) else body.encode()
        self.send_response(code); self.send_header('Content-Type', ctype + ('; charset=utf-8' if ctype.startswith(('text','application/json')) else ''))
        self.send_header('Cache-Control', 'no-cache'); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self): self._send(204, '')
    def do_GET(self):
        p = self.path.split('?')[0]
        if p == '/api/menu': return self._send(200, json.dumps(read()))
        if p == '/menu': return self._send(200, PAGE, 'text/html')
        if p == '/sync': return self._send(200, SYNC, 'text/html')
        # de app zelf (alleen deze bestanden)
        files = {'/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css', '/sw.js': 'sw.js',
                 '/manifest.webmanifest': 'manifest.webmanifest', '/icons/icon-180.png': 'icons/icon-180.png', '/apple-touch-icon.png': 'icons/icon-180.png', '/apple-touch-icon-precomposed.png': 'icons/icon-180.png',
                 '/icons/icon-192.png': 'icons/icon-192.png', '/icons/icon-512.png': 'icons/icon-512.png'}
        if p in files:
            f = os.path.join(APP, files[p]); ct = {'html': 'text/html', 'js': 'text/javascript', 'css': 'text/css', 'png': 'image/png', 'webmanifest': 'application/manifest+json'}[f.rsplit('.', 1)[1]]
            return self._send(200, open(f, 'rb').read(), ct)
        self._send(404, '{}')
    def do_PUT(self):
        if self.path != '/api/menu': return self._send(404, '{}')
        try:
            d = json.loads(self.rfile.read(min(int(self.headers.get('Content-Length', 0)), 200000)))
            days = {str(k)[:10]: {'title': str(v.get('title', ''))[:200], 'time': str(v.get('time', ''))[:10]} for k, v in d['days'].items()}
        except Exception:
            return self._send(400, '{}')
        json.dump({'days': days}, open(DATA, 'w')); self._send(200, '{"ok":true}')

def run(addr):
    import time
    while True:
        try:
            ThreadingHTTPServer((addr, 8090), H).serve_forever()
        except OSError:
            time.sleep(10)  # Tailscale-adres nog niet klaar? Straks opnieuw proberen.

if __name__ == '__main__':
    import threading
    # Alleen 127.0.0.1 (voor tailscale serve) en het Tailscale-adres. Niet het thuisnetwerk.
    ts = os.environ.get('TAILSCALE_IP', '')
    if ts:
        threading.Thread(target=run, args=(ts,), daemon=True).start()
    run('127.0.0.1')
