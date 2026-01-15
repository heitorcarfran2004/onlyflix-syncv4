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

    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method Not Allowed' });
        return;
    }

    try {
        const input = req.body;

        // 1. Auth (Get Token)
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

        const payload = {
            amount: price,
            description: 'OnlyFlix Premium',
            webhook_url: input.webhook_url || ''
        };

        // Add user identifier to description if available
        if (input.email) {
            payload.description = `OnlyFlix - ${input.email}`;
        }

        // Convert cents to float if necessary (SyncPay expects float usually, logic copied from preview_server.js)
        if (payload.amount > 100) payload.amount = payload.amount / 100;

        const pixRes = await makeSyncRequest('/cash-in', 'POST', payload, token);

        if (pixRes.statusCode === 200 || pixRes.statusCode === 201) {
            const r = pixRes.data;

            // Format response for frontend
            const responseData = {
                data: {
                    id: r.identifier || r.id,
                    qr_code: r.pix_code || r.qr_code
                }
            };
            // Ensure compatibility
            responseData.data.pix_code = r.pix_code;

            res.status(200).json(responseData);
        } else {
            res.status(500).json({ error: 'Pix Failed', details: pixRes.data });
        }

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
};
