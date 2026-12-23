<?php

declare(strict_types=1);

namespace Padangkita\CalendarPage;

use stdClass;

/*
 * WordPress updates from the public GitHub repository, following the
 * TrayDigita Stack method: latest GitHub release first (zip asset,
 * plugin header read from the release tag), update transient plus
 * plugins_api plugin information, short transient cache, and the
 * update-core force-check bypass. When no release exists yet the
 * main branch is the fallback, so a push to main is still offered
 * as a normal plugin update. The Update URI header keeps
 * wordpress.org out of it.
 */
final class Updater
{
    public const REPO = 'ArrayIterator/padangkita-calendar-page';
    public const REPO_URL = 'https://github.com/' . self::REPO;
    public const LATEST_URL = 'https://api.github.com/repos/' . self::REPO . '/releases/latest';
    public const MAIN_PACKAGE = self::REPO_URL . '/archive/refs/heads/main.zip';
    public const CACHE = 'pkcal_github_update';
    public const CACHE_TTL = 900;

    public static function register(): void
    {
        add_filter('pre_set_site_transient_update_plugins', [self::class, 'checkForUpdates']);
        add_filter('site_transient_update_plugins', [self::class, 'pruneStaleUpdate']);
        add_filter('update_plugins_github.com', [self::class, 'updatePlugins'], 10, 4);
        add_filter('plugins_api', [self::class, 'pluginInfo'], 10, 3);
        add_filter('upgrader_source_selection', [self::class, 'sourceSelection'], 10, 4);
        add_action('upgrader_process_complete', [self::class, 'afterUpgrade'], 10, 2);
    }

    public static function pluginFile(): string
    {
        return plugin_basename(PKCAL_FILE);
    }

    public static function slug(): string
    {
        $file = self::pluginFile();
        return str_contains($file, '/') ? dirname($file) : basename($file, '.php');
    }

    /**
     * @param mixed $transient
     * @return mixed
     */
    public static function checkForUpdates($transient)
    {
        if (!is_object($transient) || empty($transient->checked)) {
            return $transient;
        }
        $file = self::pluginFile();
        if (is_array($transient->response ?? null)) {
            unset($transient->response[$file]);
        }
        if (is_array($transient->no_update ?? null)) {
            unset($transient->no_update[$file]);
        }
        $update = self::updateObject(self::remote(), PKCAL_VERSION);
        if ($update === null) {
            // Keep the no_update entry even when GitHub cannot be
            // reached, so WordPress keeps showing the auto-update
            // toggle instead of dropping the plugin from the list.
            $update = new stdClass();
            $update->id = self::REPO_URL;
            $update->slug = self::slug();
            $update->plugin = $file;
            $update->version = PKCAL_VERSION;
            $update->new_version = PKCAL_VERSION;
            $update->url = self::REPO_URL;
            $update->package = '';
            $update->compatibility = new stdClass();
        }
        if (version_compare($update->new_version, PKCAL_VERSION, '>')) {
            $transient->response = is_array($transient->response ?? null)
                ? $transient->response : [];
            $transient->response[$file] = $update;
        } else {
            $update->new_version = PKCAL_VERSION;
            $update->package = '';
            $transient->no_update = is_array($transient->no_update ?? null)
                ? $transient->no_update : [];
            $transient->no_update[$file] = $update;
        }
        return $transient;
    }

    /*
     * The update transient outlives an upgrade: it still holds the
     * response entry that offered the version just installed, and
     * the pre-set filter above only runs when WordPress writes the
     * transient, not when the plugins page reads it. Prune on read
     * so an installed version is never offered as its own update.
     *
     * @param mixed $transient
     * @return mixed
     */
    public static function pruneStaleUpdate($transient)
    {
        if (!is_object($transient)) {
            return $transient;
        }
        $file = self::pluginFile();
        if (is_array($transient->checked ?? null)
            && isset($transient->checked[$file])) {
            $transient->checked[$file] = PKCAL_VERSION;
        }
        $entry = is_array($transient->response ?? null)
            ? ($transient->response[$file] ?? null) : null;
        $offered = is_object($entry) ? (string) ($entry->new_version ?? '')
            : (is_array($entry) ? (string) ($entry['new_version'] ?? '') : '');
        if ($offered === ''
            || version_compare($offered, PKCAL_VERSION, '>')) {
            return $transient;
        }
        unset($transient->response[$file]);
        $noUpdate = is_object($entry) ? $entry : new stdClass();
        $noUpdate->id = $noUpdate->id ?? self::REPO_URL;
        $noUpdate->slug = self::slug();
        $noUpdate->plugin = $file;
        $noUpdate->version = PKCAL_VERSION;
        $noUpdate->new_version = PKCAL_VERSION;
        $noUpdate->url = $noUpdate->url ?? self::REPO_URL;
        $noUpdate->package = '';
        $noUpdate->compatibility = $noUpdate->compatibility ?? new stdClass();
        $transient->no_update = is_array($transient->no_update ?? null)
            ? $transient->no_update : [];
        $transient->no_update[$file] = $noUpdate;
        return $transient;
    }

    /**
     * Drop both update caches after this plugin upgrades, so the
     * next plugins page check starts from the installed version
     * instead of the entry that offered it.
     *
     * @param mixed $upgrader
     * @param mixed $hookExtra
     */
    public static function afterUpgrade($upgrader = null, $hookExtra = null): void
    {
        if (!is_array($hookExtra)
            || ($hookExtra['type'] ?? '') !== 'plugin') {
            return;
        }
        $file = self::pluginFile();
        $plugins = is_array($hookExtra['plugins'] ?? null)
            ? $hookExtra['plugins'] : [];
        if (($hookExtra['plugin'] ?? '') !== $file
            && !in_array($file, $plugins, true)) {
            return;
        }
        delete_site_transient(self::CACHE);
        delete_site_transient('update_plugins');
    }

    /**
     * Canonical Update URI handler: WordPress asks the hostname in
     * the Update URI header instead of wordpress.org.
     *
     * @param mixed $update
     * @param array<string, mixed> $pluginData
     * @param mixed $locales
     * @return mixed
     */
    public static function updatePlugins($update, array $pluginData, string $pluginFile, $locales = null)
    {
        if ($pluginFile !== self::pluginFile()) {
            return $update;
        }
        $current = (string) ($pluginData['Version'] ?? PKCAL_VERSION);
        $object = self::updateObject(self::remote(), $current);
        if ($object === null
            || version_compare($object->new_version, $current, '<=')) {
            // WordPress trusts a returned object as an available
            // update, so same or older must answer false outright,
            // never pass an earlier handler object through.
            return false;
        }
        return $object;
    }

    /**
     * @param mixed $result
     * @param mixed $action
     * @param mixed $args
     * @return mixed
     */
    public static function pluginInfo($result, $action = null, $args = null)
    {
        if ($action !== 'plugin_information' || !is_object($args)
            || ($args->slug ?? '') !== self::slug()) {
            return $result;
        }
        $remote = self::remote();
        $header = is_array($remote['header'] ?? null) ? $remote['header'] : [];
        $info = new stdClass();
        $info->name = $header['Name'] ?? 'Padangkita Calendar Builder';
        $info->slug = self::slug();
        $info->version = (string) ($remote['version'] ?? PKCAL_VERSION);
        $info->author = $header['Author'] ?? 'Padangkita';
        $info->author_profile = $header['AuthorURI'] ?? 'https://padangkita.com';
        $info->homepage = $header['PluginURI'] ?? self::REPO_URL;
        $info->requires = $header['RequiresWP'] ?? '6.5';
        $info->tested = $header['TestedUpTo'] ?? '';
        $info->requires_php = $header['RequiresPHP'] ?? '8.3';
        $info->download_link = (string) ($remote['package'] ?? '');
        $info->last_updated = (string) ($remote['published'] ?? '');
        $info->external = true;
        $description = $header['Description'] ?? '';
        $info->sections = [
            'description' => $description !== ''
                ? '<p>' . esc_html($description) . '</p>' : '',
        ];
        $notes = trim((string) ($remote['notes'] ?? ''));
        if ($notes !== '') {
            $info->sections['changelog'] = '<p>'
                . nl2br(esc_html($notes)) . '</p>';
        }
        return $info;
    }

    /*
     * The main-branch archive unpacks to <slug>-main; rename it to
     * the installed folder so the upgrader replaces this plugin in
     * place. Release zips already carry the right folder.
     *
     * @param mixed $source
     * @param mixed $remoteSource
     * @param mixed $upgrader
     * @param mixed $hookExtra
     * @return mixed
     */
    public static function sourceSelection($source, $remoteSource, $upgrader = null, $hookExtra = null)
    {
        global $wp_filesystem;
        if (!is_string($source) || !is_string($remoteSource)
            || !is_array($hookExtra)
            || ($hookExtra['plugin'] ?? '') !== self::pluginFile()) {
            return $source;
        }
        $slug = self::slug();
        $base = basename(rtrim($source, '/'));
        if ($base === $slug || !str_starts_with($base, $slug . '-')) {
            return $source;
        }
        $corrected = rtrim($remoteSource, '/') . '/' . $slug . '/';
        if (!is_object($wp_filesystem)
            || !$wp_filesystem->move(rtrim($source, '/'), rtrim($corrected, '/'))) {
            return $source;
        }
        return $corrected;
    }

    /**
     * @param array<string, mixed> $remote
     */
    public static function updateObject(array $remote, string $current): ?stdClass
    {
        $version = (string) ($remote['version'] ?? '');
        $package = (string) ($remote['package'] ?? '');
        if ($version === '' || !self::isAllowedPackage($package)) {
            return null;
        }
        $header = is_array($remote['header'] ?? null) ? $remote['header'] : [];
        $update = new stdClass();
        $update->id = self::REPO_URL;
        $update->slug = self::slug();
        $update->plugin = self::pluginFile();
        $update->version = $current;
        $update->new_version = $version;
        $update->url = (string) ($remote['url'] ?? self::REPO_URL);
        $update->package = $package;
        $update->requires = $header['RequiresWP'] ?? '6.5';
        $update->tested = $header['TestedUpTo'] ?? '';
        $update->requires_php = $header['RequiresPHP'] ?? '8.3';
        $update->compatibility = new stdClass();
        return $update;
    }

    public static function isAllowedPackage(string $url): bool
    {
        $parts = parse_url($url);
        return is_array($parts)
            && ($parts['scheme'] ?? '') === 'https'
            && ($parts['host'] ?? '') === 'github.com'
            && str_starts_with((string) ($parts['path'] ?? ''), '/' . self::REPO . '/')
            && str_ends_with((string) ($parts['path'] ?? ''), '.zip');
    }

    /**
     * Plugin header fields from raw plugin file contents.
     *
     * @return array<string, string>
     */
    public static function parseHeader(string $contents): array
    {
        $fields = [
            'Name' => 'Plugin Name',
            'PluginURI' => 'Plugin URI',
            'Version' => 'Version',
            'Description' => 'Description',
            'Author' => 'Author',
            'AuthorURI' => 'Author URI',
            'RequiresWP' => 'Requires at least',
            'RequiresPHP' => 'Requires PHP',
            'TestedUpTo' => 'Tested up to',
            'UpdateURI' => 'Update URI',
        ];
        $header = [];
        foreach ($fields as $key => $label) {
            $header[$key] = preg_match(
                '/^[ \t\/*#@]*' . preg_quote($label, '/') . ':[ \t]*(.+)$/mi',
                $contents,
                $match
            ) ? trim($match[1]) : '';
        }
        return $header;
    }

    /**
     * Remote update data from a GitHub release payload, or null
     * when the payload has no usable zip asset.
     *
     * @param array<string, mixed> $release
     * @param array<string, string> $header Header read from the tag.
     * @return array<string, mixed>|null
     */
    public static function fromRelease(array $release, array $header): ?array
    {
        $tag = trim((string) ($release['tag_name'] ?? ''));
        $version = ($header['Version'] ?? '') !== ''
            ? $header['Version'] : ltrim($tag, 'vV');
        if ($tag === '' || $version === '' || !is_array($release['assets'] ?? null)) {
            return null;
        }
        foreach ($release['assets'] as $asset) {
            if (!is_array($asset)) {
                continue;
            }
            $package = (string) ($asset['browser_download_url'] ?? '');
            if (self::isAllowedPackage($package)) {
                return [
                    'version' => $version,
                    'package' => $package,
                    'url' => (string) ($release['html_url'] ?? self::REPO_URL),
                    'notes' => (string) ($release['body'] ?? ''),
                    'published' => (string) ($release['published_at'] ?? ''),
                    'header' => $header,
                ];
            }
        }
        return null;
    }

    /**
     * Cached remote data: latest release, else the main branch.
     *
     * @return array<string, mixed>
     */
    public static function remote(): array
    {
        if (!self::forceCheck()) {
            $cached = get_site_transient(self::CACHE);
            if (is_array($cached)) {
                return $cached;
            }
        }
        $remote = self::fetchRelease() ?? self::fetchMain() ?? [];
        if ($remote !== []) {
            // A failed lookup is not cached: the next update check
            // retries at once instead of hiding a new release for
            // the whole cache window.
            set_site_transient(self::CACHE, $remote, self::CACHE_TTL);
        }
        return $remote;
    }

    private static function forceCheck(): bool
    {
        global $pagenow;
        if (($pagenow ?? '') !== 'update-core.php' || !isset($_GET['force-check'])) {
            return false;
        }
        $value = function_exists('wp_unslash') ? wp_unslash($_GET['force-check']) : $_GET['force-check'];
        return (string) $value === '1';
    }

    /** @return array<string, mixed>|null */
    private static function fetchRelease(): ?array
    {
        $release = self::getJson(self::LATEST_URL);
        if ($release === null) {
            return null;
        }
        $tag = trim((string) ($release['tag_name'] ?? ''));
        $header = $tag !== '' ? self::fetchHeader('refs/tags/' . $tag) : [];
        return self::fromRelease($release, $header);
    }

    /** @return array<string, mixed>|null */
    private static function fetchMain(): ?array
    {
        $header = self::fetchHeader('refs/heads/main');
        if (($header['Version'] ?? '') === '') {
            return null;
        }
        return [
            'version' => $header['Version'],
            'package' => self::MAIN_PACKAGE,
            'url' => self::REPO_URL,
            'notes' => '',
            'published' => '',
            'header' => $header,
        ];
    }

    /** @return array<string, string> */
    private static function fetchHeader(string $ref): array
    {
        $url = 'https://raw.githubusercontent.com/' . self::REPO . '/'
            . $ref . '/padangkita-calendar-page.php';
        $body = self::getBody($url);
        return $body === null ? [] : self::parseHeader($body);
    }

    /** @return array<string, mixed>|null */
    private static function getJson(string $url): ?array
    {
        $body = self::getBody($url);
        $data = $body === null ? null : json_decode($body, true);
        return is_array($data) ? $data : null;
    }

    private static function getBody(string $url): ?string
    {
        $response = wp_remote_get($url, [
            'timeout' => 5,
            'headers' => [
                'Accept' => 'application/vnd.github+json',
                'User-Agent' => 'Padangkita-Calendar-Builder/' . PKCAL_VERSION,
            ],
        ]);
        if (is_wp_error($response)
            || wp_remote_retrieve_response_code($response) !== 200) {
            return null;
        }
        $body = wp_remote_retrieve_body($response);
        return is_string($body) && $body !== '' ? $body : null;
    }
}
