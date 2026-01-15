<?php
// create_pix.php - SyncPay Cash-in Integration

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method Not Allowed']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);

if (!$input) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid JSON']);
    exit;
}

$amount_cents = isset($input['amount']) ? $input['amount'] : 0;
$email = isset($input['email']) ? $input['email'] : '';
$webhook_url = isset($input['webhook_url']) ? $input['webhook_url'] : '';

// SyncPay Config
$base_url = 'https://api.syncpayments.com.br/api/partner/v1';
$client_id = 'a921fd87-97d8-47f7-a83b-7602038b1cc9';
$client_secret = '811dbfc7-9ff1-48d0-810e-e13e6ecb587b';

// 1. Auth
$ch = curl_init("$base_url/auth-token");
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
    'client_id' => $client_id,
    'client_secret' => $client_secret
]));
curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);

$response = curl_exec($ch);
$http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$auth_data = json_decode($response, true);
if ($http_code !== 200 || !isset($auth_data['access_token'])) {
    http_response_code(500);
    echo json_encode(['error' => 'Auth Failed', 'details' => $auth_data]);
    exit;
}

$token = $auth_data['access_token'];

// 2. Create Cash-in (Deposit)
// Convert cents to float (e.g. 1190 -> 11.90) if needed.
// OnlyFlix sends cents (1190). SyncPay needs float usually.
// Let's ensure it's float.
$amount_float = $amount_cents;
if ($amount_float > 100) {
    $amount_float = $amount_float / 100; // rough check, but safe for 1190
}

$payload = [
    'amount' => $amount_float,
    'description' => "OnlyFlix - $email",
    'webhook_url' => $webhook_url
    // NO CLIENT DATA - Cash-in flow
];

$ch = curl_init("$base_url/cash-in");
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'Content-Type: application/json',
    'Accept: application/json',
    "Authorization: Bearer $token"
]);

$response = curl_exec($ch);
$http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$pix_data = json_decode($response, true);

if ($http_code === 200 || $http_code === 201) {
    // Map response to standard format ensuring qr_code/pix_code availability
    $result = [
        'data' => [
            'id' => isset($pix_data['identifier']) ? $pix_data['identifier'] : (isset($pix_data['id']) ? $pix_data['id'] : null),
            'pix_code' => isset($pix_data['pix_code']) ? $pix_data['pix_code'] : null,
            'qr_code_url' => isset($pix_data['qr_code_url']) ? $pix_data['qr_code_url'] : null
        ],
        'raw' => $pix_data
    ];
    echo json_encode($result);
} else {
    http_response_code(500);
    echo json_encode(['error' => 'Pix Creation Failed', 'details' => $pix_data, 'payload_sent' => $payload]);
}
?>
