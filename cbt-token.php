<?php
// Taruh di SERVER CBT. Secret sesi jangan pernah dikirim ke browser.
function cbt_monitor_token(int $sessionId, string $nomorPeserta, string $secret, int $ttlDetik = 14400): string {
    $body = rtrim(strtr(base64_encode(json_encode(['s' => $sessionId, 'n' => $nomorPeserta, 'exp' => time() + $ttlDetik])), '+/', '-_'), '=');
    return $body . '.' . hash_hmac('sha256', $body, $secret);
}
// Di halaman ujian (nomor peserta dari login CBT, bukan dari input peserta):
// <script src="https://DOMAIN-MONITOR/agent.js" data-auto-start="1"
//   data-token="<?= htmlspecialchars(cbt_monitor_token(1, $_SESSION['nomor_peserta'], getenv('CBT_MONITOR_SECRET'))) ?>"></script>
