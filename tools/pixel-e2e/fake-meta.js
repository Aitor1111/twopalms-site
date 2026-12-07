// Fake Graph API: stores every POST body in captured.jsonl and answers like Meta.
const http = require('http'), fs = require('fs');
http.createServer((req, res) => {
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    fs.appendFileSync((process.env.CAPTURE || __dirname + '/captured.jsonl'), JSON.stringify({ url: req.url.replace(/access_token=[^&]*/, 'access_token=<redacted>'), body: b ? JSON.parse(b) : null }) + '\n');
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ events_received: b ? JSON.parse(b).data.length : 0, fbtrace_id: 'fake' }));
  });
}).listen(8799, '127.0.0.1', () => console.log('fake meta on 8799'));
