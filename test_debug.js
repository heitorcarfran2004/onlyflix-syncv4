const https = require('https');

const CONFIG = {
    BASE_URL: 'api.syncpayments.com.br',
    CLIENT_ID: 'a921fd87-97d8-47f7-a83b-7602038b1cc9',
    CLIENT_SECRET: '811dbfc7-9ff1-48d0-810e-e13e6ecb587b'
};

function req(path, method, data, token) {
    return new Promise((resolve, reject) => {
        const opts = {
            hostname: CONFIG.BASE_URL,
            path: '/api/partner/v1' + path,
            method: method,
            headers: { 'Content-Type': 'application/json' }
        };
        if (token) opts.headers['Authorization'] = 'Bearer ' + token;

        const r = https.request(opts, res => {
            let body = '';
            res.on('data', c => body += c);
            res.on('end', () => resolve({ s: res.statusCode, b: body }));
        });
        if (data) r.write(JSON.stringify(data));
        r.end();
    });
}

async function run() {
    // 1. Auth
    console.log('Authenticating...');
    const auth = await req('/auth-token', 'POST', {
        client_id: CONFIG.CLIENT_ID,
        client_secret: CONFIG.CLIENT_SECRET
    });
    const token = JSON.parse(auth.b).access_token;
    console.log('Token:', token ? 'OK' : 'FAIL');

    // 2. Test Cash-in WITHOUT client
    console.log('Testing Cash-in WITHOUT client...');
    const res1 = await req('/cash-in', 'POST', {
        amount: 11.90,
        description: 'Test No Client',
        webhook_url: 'https://example.com'
    }, token);
    console.log('Response 1:', res1.b);

    // 3. Test Cash-in WITH client but NO CPF (just email/name)
    console.log('Testing Cash-in WITH client (No CPF)...');
    const res2 = await req('/cash-in', 'POST', {
        amount: 11.90,
        description: 'Test No CPF',
        webhook_url: 'https://example.com',
        client: {
            name: 'Test User',
            email: 'test@example.com'
        }
    }, token);
    console.log('Response 2:', res2.b);
}

run();
