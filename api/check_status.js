const https = require('https');

// --- SYNC PAY CONFIG ---
const SYNC_CONFIG = {
    BASE_URL: 'api.syncpayments.com.br',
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

// --- VERCEL SERVERLESS FUNCTION HANDLER ---
module.exports = async (req, res) => {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader(
        'Access-Control-Allow-Headers',
        'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    const { id } = req.query;

    if (!id) {
        res.status(400).json({ error: 'Missing ID' });
        return;
    }

    try {
        // 1. Auth (Get Token)
        const authRes = await makeSyncRequest('/auth-token', 'POST', {
            client_id: SYNC_CONFIG.CLIENT_ID,
            client_secret: SYNC_CONFIG.CLIENT_SECRET
        });

        if (authRes.statusCode !== 200 || !authRes.data.access_token) {
            throw new Error('Auth Failed: ' + JSON.stringify(authRes.data));
        }
        const token = authRes.data.access_token;

        // 2. Check Transaction Status
        const statusRes = await makeSyncRequest('/transaction/' + id, 'GET', null, token);

        res.status(200).json(statusRes.data.data || statusRes.data);

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
};
