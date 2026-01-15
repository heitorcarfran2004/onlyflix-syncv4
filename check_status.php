<?php
// check_status.php - Integration with SyncPay

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *'); 
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

// --- CONFIG ---
$CLIENT_ID = 'a921fd87-97d8-47f7-a83b-7602038b1cc9';
$CLIENT_SECRET = '811dbfc7-9ff1-48d0-810e-e13e6ecb587b';
$BASE_URL = 'https://api.syncpayments.com.br';

function request($url, $method, $data = null, $token = null) {
    $ch = curl_init($url);
    $headers = ['Content-Type: application/json', 'Accept: application/json'];
    if ($token) $headers[] = "Authorization: Bearer $token";
    
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
    if ($data) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    return ['code' => $httpCode, 'body' => json_decode($response, true)];
}

// --- MAIN ---
$txId = $_GET['id'] ?? null;
if (!$txId) {
    echo json_encode(['error' => 'No ID provided']);
    exit;
}

// 1. Auth
$authRes = request("$BASE_URL/api/partner/v1/auth-token", 'POST', [
    'client_id' => $CLIENT_ID,
    'client_secret' => $CLIENT_SECRET
]);

if ($authRes['code'] !== 200 || !isset($authRes['body']['access_token'])) {
    http_response_code(500);
    echo json_encode(['error' => 'Auth Failed']);
    exit;
}
$token = $authRes['body']['access_token'];

// 2. Check Status
// Trying /api/partner/v1/transaction/{id}
$statusRes = request("$BASE_URL/api/partner/v1/transaction/$txId", 'GET', null, $token);

// Logic to interpret response
// Response Example: { "data": { "status": "completed", ... } }
if ($statusRes['code'] === 200) {
    $data = $statusRes['body']['data'] ?? $statusRes['body'];
    
    // Normalize status for JS
    // SyncPay status: 'completed' (from example)
    // JS expects: 'PAID', 'APPROVED', etc.
    // I'll leave it as is, JS converts to uppercase and checks list.
    // JS list: 'PAID','APPROVED','CONCLUIDA','COMPLETED','SUCCEEDED'
    // 'completed' -> 'COMPLETED'. Matches!
    
    echo json_encode($data);
} else {
    // Fallback: try without 'transaction/' segment if 404? 
    // Or maybe list all? No, that's heavy.
    // Maybe query param?
    http_response_code($statusRes['code']);
    echo json_encode(['error' => 'Status Check Failed', 'details' => $statusRes['body']]);
}
?>
