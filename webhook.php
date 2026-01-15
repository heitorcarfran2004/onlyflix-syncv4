<?php
// webhook.php - Versão com SMTP Autenticado (V2)
// Assegura entrega real do email usando servidor da Hostinger

// --- CONFIGURAÇÕES ---
$config = [
    'smtp_host' => 'smtp.hostinger.com',
    'smtp_port' => 465,
    'smtp_user' => 'contato@onlyflix.sitoficial.shop',
    'smtp_pass' => 'Tor020704.', // Senha informada
    'from_name' => 'OnlyFlix Premium',
    'product_link' => 'https://mbmsonlyflixv1.vercel.app/'
];

// --- LOGGING ---
function writeLog($msg) {
    file_put_contents('webhook_log.txt', date('Y-m-d H:i:s') . " - " . $msg . "\n", FILE_APPEND);
}

// --- CLASSE SMTP SIMPLES (Para não precisar de Composer/PHPMailer) ---
class SimpleSMTP {
    private $sock;
    private $host;
    private $port;
    private $user;
    private $pass;

    public function __construct($host, $port, $user, $pass) {
        $this->host = $host;
        $this->port = $port;
        $this->user = $user;
        $this->pass = $pass;
    }

    private function serverCmd($cmd, $expected_code) {
        fwrite($this->sock, $cmd . "\r\n");
        $response = '';
        while ((($line = fgets($this->sock, 515)) !== false)) {
            $response .= $line;
            if (substr($line, 3, 1) == ' ') break;
        }
        return substr($response, 0, 3) == $expected_code;
    }

    public function send($to, $subject, $htmlBody, $fromName) {
        $this->sock = fsockopen("ssl://{$this->host}", $this->port, $errno, $errstr, 10);
        if (!$this->sock) { writeLog("SMTP Error: $errstr"); return false; }

        fgets($this->sock, 515); // Banner
        if (!$this->serverCmd("EHLO " . $_SERVER['SERVER_NAME'], '250')) return false;
        if (!$this->serverCmd("AUTH LOGIN", '334')) return false;
        if (!$this->serverCmd(base64_encode($this->user), '334')) return false;
        if (!$this->serverCmd(base64_encode($this->pass), '235')) return false;

        if (!$this->serverCmd("MAIL FROM: <{$this->user}>", '250')) return false;
        if (!$this->serverCmd("RCPT TO: <$to>", '250')) return false;
        if (!$this->serverCmd("DATA", '354')) return false;

        $headers  = "MIME-Version: 1.0\r\n";
        $headers .= "Content-type: text/html; charset=UTF-8\r\n";
        $headers .= "From: $fromName <{$this->user}>\r\n";
        $headers .= "To: $to\r\n";
        $headers .= "Subject: $subject\r\n";

        fwrite($this->sock, "$headers\r\n$htmlBody\r\n.\r\n");
        
        $result = $this->serverCmd("QUIT", '221');
        fclose($this->sock);
        return true;
    }
}

// --- PROCESSAMENTO ---

// 1. Teste Manual via Navegador (se acessar webhook.php?test=1&email=seu@email.com)
if (isset($_GET['test']) && isset($_GET['email'])) {
    $mail = new SimpleSMTP($config['smtp_host'], $config['smtp_port'], $config['smtp_user'], $config['smtp_pass']);
    $enviou = $mail->send($_GET['email'], "[TESTE] Seu Acesso OnlyFlix", "<h1>Funciona!</h1><p>Teste de envio SMTP autenticado.</p>", $config['from_name']);
    echo $enviou ? "Email de teste enviado com sucesso para " . $_GET['email'] : "Falha ao enviar email. Verifique webhook_log.txt";
    exit;
}

// 2. Receber Webhook Real
$json = file_get_contents('php://input');
$data = json_decode($json, true);
writeLog("Recebido: " . $json);

// Verifica status (aceita 'paid', 'approved' ou se 'value' existe e não é cancelado)
// Tenta encontrar o status em vários lugares possíveis da estrutura JSON
$status = '';
if (isset($data['status'])) $status = $data['status'];
elseif (isset($data['data']['status'])) $status = $data['data']['status']; 

$status = strtolower($status);
$emailCliente = isset($_GET['email']) ? $_GET['email'] : '';

writeLog("Processando Status: [$status] | Email: [$emailCliente]");

if (($status === 'paid' || $status === 'approved' || $status === 'concluida') && !empty($emailCliente)) {
    
    $mensagem = "
    <html>
    <body style='font-family: Arial, sans-serif; color: #333; line-height: 1.6;'>
      <div style='max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px; background-color: #f9f9f9;'>
        <p style='font-size: 16px;'>ℹ️ <strong>Olá Cliente!</strong> Obrigado por confiar em nosso produto.</p>
        
        <p style='font-size: 16px;'>✅ Acesse o link abaixo para se cadastrar em nossa Plataforma ⬇️</p>
        
        <p style='margin-top: 20px;'>
            <a href='{$config['product_link']}' style='color: #E50914; font-weight: bold; font-size: 18px; text-decoration: underline;'>
                {$config['product_link']}
            </a>
        </p>
        
        <br>
        <p style='font-size: 12px; color: #777;'>Caso o link não abra, copie e cole no seu navegador.</p>
      </div>
    </body>
    </html>
    ";

    $smtp = new SimpleSMTP($config['smtp_host'], $config['smtp_port'], $config['smtp_user'], $config['smtp_pass']);
    $enviou = $smtp->send($emailCliente, "Seu Acesso Liberado - OnlyFlix", $mensagem, $config['from_name']);

    if ($enviou) {
        writeLog("SUCESSO: Email enviado para $emailCliente");
        echo json_encode(["status" => "success"]);
    } else {
        writeLog("ERRO: Falha no envio SMTP para $emailCliente");
        http_response_code(500);
        echo json_encode(["status" => "error", "message" => "SMTP Failed"]);
    }

} else {
    writeLog("IGNORADO: Status não é pago ou email vazio.");
    echo json_encode(["status" => "ignored"]);
}
?>
