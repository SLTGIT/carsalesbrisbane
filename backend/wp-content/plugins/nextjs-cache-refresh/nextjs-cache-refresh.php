<?php
/**
 * Plugin Name: Next.js Cache Refresh
 * Description: Shows WordPress edits on the Next.js site right away. When a published post, page or SRP page is saved or removed, it tells the site to clear its saved pages. Adds a "Refresh website" button to the admin bar.
 * Version: 1.0.0
 * License: GPL v2 or later
 * Text Domain: nextjs-cache-refresh
 *
 * Setup, in wp-config.php (above "That's all, stop editing!"):
 *
 *   define('CSB_REVALIDATE_SECRET', '...');  // same as REVALIDATION_SECRET on the Next.js server
 *   define('CSB_SITE_URL', 'https://carsalesbrisbane.com.au');  // optional, this is the default
 *
 * Without the secret the plugin sends nothing, so a local copy of WordPress
 * never touches the live site. A failed refresh never blocks saving: the site
 * then shows the edit when its saved copy runs out, within about an hour.
 */

if (!defined('ABSPATH')) {
    exit;
}

final class NextJS_Cache_Refresh
{
    const ACTION = 'nextjs_cache_refresh';
    const RESULT = 'nextjs_cache_refresh_result';
    const CAPABILITY = 'edit_others_posts';

    /** Content the site shows. Other post types never trigger a refresh. */
    const POST_TYPES = ['post', 'page', 'srp_pages'];
    const TAXONOMIES = ['category', 'post_tag'];

    private static $scheduled = false;

    public static function init()
    {
        add_action('transition_post_status', [__CLASS__, 'on_status_change'], 10, 3);
        add_action('before_delete_post', [__CLASS__, 'on_delete'], 10, 1);
        add_action('edited_term', [__CLASS__, 'on_term_change'], 10, 3);
        add_action('delete_term', [__CLASS__, 'on_term_change'], 10, 3);

        add_action('admin_bar_menu', [__CLASS__, 'admin_bar_button'], 90);
        add_action('admin_post_' . self::ACTION, [__CLASS__, 'handle_button']);
        add_action('admin_notices', [__CLASS__, 'notice']);
    }

    /** Runs on every save. Only changes visitors can see matter: to or from "publish". */
    public static function on_status_change($new_status, $old_status, $post)
    {
        if (!in_array($post->post_type, self::POST_TYPES, true)) {
            return;
        }
        if ($new_status === 'publish' || $old_status === 'publish') {
            self::schedule();
        }
    }

    public static function on_delete($post_id)
    {
        $post = get_post($post_id);
        if ($post && $post->post_status === 'publish' && in_array($post->post_type, self::POST_TYPES, true)) {
            self::schedule();
        }
    }

    public static function on_term_change($term_id, $tt_id, $taxonomy)
    {
        if (in_array($taxonomy, self::TAXONOMIES, true)) {
            self::schedule();
        }
    }

    /**
     * Refresh once, at the end of the request. By then ACF and other plugins
     * have saved their fields too, and a bulk edit sends a single refresh.
     */
    private static function schedule()
    {
        if (self::$scheduled || !self::secret()) {
            return;
        }
        self::$scheduled = true;
        add_action('shutdown', [__CLASS__, 'refresh_and_remember'], 100);
    }

    /** Only failures are shown after a save; a refresh that worked stays quiet. */
    public static function refresh_and_remember()
    {
        $error = self::refresh();
        if ($error !== '') {
            self::remember($error);
        }
    }

    private static function secret()
    {
        return defined('CSB_REVALIDATE_SECRET') ? trim((string) CSB_REVALIDATE_SECRET) : '';
    }

    private static function endpoint()
    {
        $site = defined('CSB_SITE_URL') ? (string) CSB_SITE_URL : 'https://carsalesbrisbane.com.au';
        return untrailingslashit($site) . '/api/revalidate';
    }

    /**
     * Two requests, in this order: first the site's own saved pages, then
     * Cloudflare. The other way round, Cloudflare could save the old page again.
     *
     * @return string Empty when it worked, otherwise what went wrong.
     */
    private static function refresh()
    {
        if (!self::secret()) {
            return 'CSB_REVALIDATE_SECRET is not set in wp-config.php.';
        }
        $error = self::send(['tag' => 'wordpress']);
        return $error !== '' ? $error : self::send(['purgeCdn' => true]);
    }

    private static function send(array $body)
    {
        $response = wp_remote_post(self::endpoint(), [
            'timeout' => 10,
            'headers' => ['Content-Type' => 'application/json'],
            'body' => wp_json_encode(array_merge($body, ['secret' => self::secret()])),
        ]);
        if (is_wp_error($response)) {
            return $response->get_error_message();
        }
        $code = (int) wp_remote_retrieve_response_code($response);
        if ($code === 200) {
            return '';
        }
        if ($code === 401) {
            return 'The secret does not match REVALIDATION_SECRET on the website.';
        }
        $data = json_decode(wp_remote_retrieve_body($response), true);
        $detail = is_array($data) && !empty($data['detail']) ? ' ' . $data['detail'] : '';
        return 'The website answered with status ' . $code . '.' . $detail;
    }

    private static function remember($error)
    {
        set_transient(self::RESULT . '_' . get_current_user_id(), $error === '' ? 'ok' : $error, 5 * MINUTE_IN_SECONDS);
    }

    public static function admin_bar_button($bar)
    {
        if (!is_admin() || !current_user_can(self::CAPABILITY)) {
            return;
        }
        $bar->add_node([
            'id' => self::ACTION,
            'title' => 'Refresh website',
            'href' => wp_nonce_url(admin_url('admin-post.php?action=' . self::ACTION), self::ACTION),
            'meta' => ['title' => 'Show the latest WordPress changes on the website now'],
        ]);
    }

    public static function handle_button()
    {
        if (!current_user_can(self::CAPABILITY)) {
            wp_die('You are not allowed to do this.', '', ['response' => 403]);
        }
        check_admin_referer(self::ACTION);
        self::remember(self::refresh());
        wp_safe_redirect(wp_get_referer() ?: admin_url());
        exit;
    }

    public static function notice()
    {
        $key = self::RESULT . '_' . get_current_user_id();
        $result = get_transient($key);
        if ($result === false) {
            return;
        }
        delete_transient($key);
        if ($result === 'ok') {
            echo '<div class="notice notice-success is-dismissible"><p>Website refreshed. Visitors now see the latest changes.</p></div>';
            return;
        }
        printf(
            '<div class="notice notice-warning is-dismissible"><p><strong>Your changes are saved, but the website was not refreshed.</strong> %s They will show on their own within about an hour.</p></div>',
            esc_html($result)
        );
    }
}

NextJS_Cache_Refresh::init();
