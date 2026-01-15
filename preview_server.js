const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8096;

const MIME_TYPES = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.wav': 'audio/wav',
    '.mp4': 'video/mp4',
    '.woff': 'application/font-woff',
    '.ttf': 'application/font-ttf',
    '.eot': 'application/vnd.ms-fontobject',
    '.otf': 'application/font-otf',
    '.wasm': 'application/wasm',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
};

const https = require('https');
const querystring = require('querystring');

// --- SYNC PAY CONFIG ---
const SYNC_CONFIG = {
    BASE_URL: 'api.syncpayments.com.br', // Hostname only for https module
    CLIENT_ID: 'a921fd87-97d8-47f7-a83b-7602038b1cc9',
    CLIENT_SECRET: '811dbfc7-9ff1-48d0-810e-e13e6ecb587b'
};

// --- HELPER: HTTPS REQUEST ---
function makeSyncRequest(path, method, data, token = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: SYNC_CONFIG.BASE_URL,
            port: 443,
            path: '/api/partner/v1' + path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            }
        };

        if (token) {
            options.headers['Authorization'] = `Bearer ${token}`;
        }

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                try {
                    const json = JSON.parse(body);
                    resolve({ statusCode: res.statusCode, data: json });
                } catch (e) {
                    console.error("SyncPay Parse Error:", body);
                    resolve({ statusCode: res.statusCode, data: { error: 'Invalid JSON from SyncPay', raw: body } });
                }
            });
        });

        req.on('error', (e) => reject(e));

        if (data) req.write(JSON.stringify(data));
        req.end();
    });
}

// --- HELPER: CPF GENERATOR ---
// --- HELPER: CPF GENERATOR ---
function generateCPF() {
    const rnd = (n) => Math.round(Math.random() * n);
    const mod = (dividend, divisor) => Math.round(dividend - (Math.floor(dividend / divisor) * divisor));

    const n = Array(9).fill(0).map(() => rnd(9));

    let d1 = n.reduce((total, number, index) => total + (number * (10 - index)), 0);
    d1 = 11 - mod(d1, 11);
    if (d1 >= 10) d1 = 0;

    let d2 = d1 * 2 + n.reduce((total, number, index) => total + (number * (11 - index)), 0);
    d2 = 11 - mod(d2, 11);
    if (d2 >= 10) d2 = 0;

    return [...n, d1, d2].join('');
}

http.createServer(async (req, res) => {
    console.log(`request ${req.url}`);

    // --- CORS HEADERS ---
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    // --- ENDPOINT: CREATE PIX ---
    if (req.url === '/create_pix' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', async () => {
            try {
                const input = JSON.parse(body);
                // 1. Auth
                const authRes = await makeSyncRequest('/auth-token', 'POST', {
                    client_id: SYNC_CONFIG.CLIENT_ID,
                    client_secret: SYNC_CONFIG.CLIENT_SECRET
                });

                if (authRes.statusCode !== 200 || !authRes.data.access_token) {
                    throw new Error('Auth Failed: ' + JSON.stringify(authRes.data));
                }
                const token = authRes.data.access_token;

                // 2. Create Pix
                let price = input.amount || 0;
                // Normalize price if needed (assuming input is float or check JS)
                // JS sends float now usually. SyncPay expects float.

                const payload = {
                    amount: price,
                    description: 'OnlyFlix Premium',
                    webhook_url: input.webhook_url || ''
                };

                // Only add client email if strict about tracking, but API accepts without client.
                // User requested removing fake data.
                // If we want to track who paid, maybe description?
                payload.description = `OnlyFlix - ${input.email}`;

                // To avoid sending cents as integer if SyncPay wants float?
                // SyncPay doc example: 14.67. 
                // If we receive 1990 (cents), divide by 100
                if (payload.amount > 100) payload.amount = payload.amount / 100;


                const pixRes = await makeSyncRequest('/cash-in', 'POST', payload, token);

                if (pixRes.statusCode === 200 || pixRes.statusCode === 201) {
                    const r = pixRes.data;
                    // Format response for frontend
                    const responseData = {
                        data: {
                            id: r.identifier || r.id,
                            qr_code: r.pix_code || r.qr_code,
                            // SyncPay might return 'pix_code' as the copy-paste string
                            // Frontend expects 'qr_code' to be the copy-paste string in fallback logic
                            // Or 'qr_code_text'? Let's look at previous PHP...
                            // PHP: 'qr_code' => $data['pix_code']
                            // JS: pixCode = root.qr_code_text || root.emv || root.payload || root.pix_code;
                        }
                    };
                    // Ensure compatibility
                    responseData.data.pix_code = r.pix_code;

                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify(responseData));
                } else {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: 'Pix Failed', details: pixRes.data }));
                }

            } catch (err) {
                console.error(err);
                res.writeHead(500);
                res.end(JSON.stringify({ error: err.message }));
            }
        });
        return;
    }

    // --- ENDPOINT: CHECK STATUS ---
    if (req.url.startsWith('/check_status')) {
        const query = querystring.parse(req.url.split('?')[1]);
        const txId = query.id;

        if (!txId) {
            res.writeHead(400);
            res.end(JSON.stringify({ error: 'Missing ID' }));
            return;
        }

        try {
            // 1. Auth
            const authRes = await makeSyncRequest('/auth-token', 'POST', {
                client_id: SYNC_CONFIG.CLIENT_ID,
                client_secret: SYNC_CONFIG.CLIENT_SECRET
            });
            const token = authRes.data.access_token;

            // 2. Check
            const statusRes = await makeSyncRequest('/transaction/' + txId, 'GET', null, token);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(statusRes.data.data || statusRes.data)); // Handle {data: {...}} wrapper

        } catch (err) {
            console.error(err);
            res.writeHead(500);
            res.end(JSON.stringify({ error: err.message }));
        }
        return;
    }


    console.log(`serving file ${req.url}`);

    // Handle standard URL and query parameters
    let filePath = '.' + req.url.split('?')[0];
    if (filePath === './') {
        filePath = './index.html';
    }

    const extname = String(path.extname(filePath)).toLowerCase();
    const contentType = MIME_TYPES[extname] || 'application/octet-stream';

    fs.readFile(filePath, (error, content) => {
        if (error) {
            if (error.code == 'ENOENT') {
                fs.readFile('./404.html', (error, content) => {
                    if (error) {
                        res.writeHead(404, { 'Content-Type': 'text/html' });
                        res.end('404 Not Found', 'utf-8');
                    } else {
                        res.writeHead(404, { 'Content-Type': 'text/html' });
                        res.end(content, 'utf-8');
                    }
                });
            } else {
                res.writeHead(500);
                res.end('Sorry, check with the site admin for error: ' + error.code + ' ..\n');
            }
        } else {
            const headers = { 'Content-Type': contentType };
            if (['.jpg', '.png', '.gif', '.svg', '.css', '.js', '.woff', '.woff2', '.ico'].includes(extname)) {
                headers['Cache-Control'] = 'public, max-age=31536000';
            } else {
                headers['Cache-Control'] = 'no-cache';
            }
            res.writeHead(200, headers);
            res.end(content, 'utf-8');
        }
    });

}).listen(PORT);

console.log(`Server running at http://localhost:${PORT}/`);
