<?php

/**
 * The Event Schedule side of the end-to-end test. Run from the root of an Event Schedule checkout:
 *   php app.php key            makes an account and prints its API key
 *   php app.php deliver <id>   prints the request Event Schedule itself makes for a paid sale,
 *                              signed with the secret of the account's webhook, without sending it
 */

use App\Models\Sale;
use App\Models\User;
use App\Services\Outbound\WebhookService;
use App\Utils\UrlUtils;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;

require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

if ($argv[1] === 'key') {
    $key = bin2hex(random_bytes(20));
    (new User)->forceFill([
        'name' => 'Test Owner',
        'email' => 'owner@example.com',
        'password' => Hash::make('not-used-here'),
        'email_verified_at' => now(),
        'timezone' => 'UTC',
        'language_code' => 'en',
        'api_key' => substr(hash('sha256', $key), 0, 8),
        'api_key_hash' => Hash::make($key),
    ])->save();
    echo $key;
    exit;
}

$seen = null;
Http::fake(function ($request) use (&$seen) {
    $seen = [
        'url' => $request->url(),
        'headers' => array_map(fn ($values) => $values[0], $request->headers()),
        'body' => $request->body(),
    ];

    return Http::response('ok');
});
WebhookService::dispatch('sale.paid', Sale::findOrFail(UrlUtils::decodeId($argv[2])));
$app->terminate();
echo json_encode($seen);
