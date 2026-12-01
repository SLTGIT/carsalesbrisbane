<?php
/**
 * Plugin Name: SRP Pages – Extra Filters & Content
 * Description: Adds Drive Type, multi-select Body Types, SEO Content and an FAQ repeater to SRP Pages, and sends them in the /custom/v1/srp-pages API for the Next.js site.
 * Version: 1.0.0
 * License: GPL v2 or later
 * Text Domain: srp-pages-extra
 *
 * Works next to the existing SRP Pages code (Code Snippets) without changing
 * it: the fields are stored in their own post meta and merged into the API
 * response with the `rest_post_dispatch` filter.
 *
 * API output (per page):
 *   filters.drive_type  "4WD" | "RWD" | "FWD"            (only when set)
 *   filters.body_type   ["Utility", "Dual Cab", ...]     (only when any is ticked;
 *                                                         replaces the single Body Type)
 *   seo_content         HTML                              (always present, may be "")
 *   faqs                [{ question, answer(HTML) }]      (always present, may be [])
 */

if (!defined('ABSPATH')) {
    exit;
}

final class SRP_Pages_Extra
{
    const POST_TYPE = 'srp_pages';
    const NONCE = 'srp_pages_extra_nonce';

    const META_DRIVE = '_srp_extra_drive_type';
    const META_BODIES = '_srp_extra_body_types';
    const META_SEO = '_srp_extra_seo_content';
    const META_FAQS = '_srp_extra_faqs';

    /** Values the Next.js search uses for `driveType=` (feed DriveType). */
    const DRIVE_TYPES = ['4WD', 'RWD', 'FWD'];

    public static function init()
    {
        add_action('add_meta_boxes', [__CLASS__, 'add_meta_boxes']);
        add_action('save_post_' . self::POST_TYPE, [__CLASS__, 'save'], 10, 2);
        add_filter('rest_post_dispatch', [__CLASS__, 'extend_api'], 10, 3);
    }

    /** Body types offered in the multi-select. Spelling must match the stock feed. */
    public static function body_types()
    {
        $types = [
            'Wagon',
            'Hatchback',
            'Sedan',
            'Utility',
            'Dual Cab',
            'Cab Chassis',
            'Single Cab Chassis',
            'Coupe',
            'Convertible',
            'Softtop',
            'Van',
            'People Mover',
            'Tray Truck',
        ];
        return apply_filters('srp_pages_extra_body_types', $types);
    }

    public static function add_meta_boxes()
    {
        add_meta_box(
            'srp-pages-extra-filters',
            'Extra filters',
            [__CLASS__, 'render_filters_box'],
            self::POST_TYPE,
            'normal',
            'high'
        );
        add_meta_box(
            'srp-pages-extra-content',
            'SEO Content & FAQs (shown below the car listing)',
            [__CLASS__, 'render_content_box'],
            self::POST_TYPE,
            'normal',
            'default'
        );
    }

    public static function render_filters_box($post)
    {
        wp_nonce_field(self::NONCE, self::NONCE);
        $drive = (string) get_post_meta($post->ID, self::META_DRIVE, true);
        $bodies = (array) get_post_meta($post->ID, self::META_BODIES, true);
        ?>
        <p>
            <label for="srp_extra_drive_type"><strong>Drive Type</strong></label><br>
            <select name="srp_extra_drive_type" id="srp_extra_drive_type">
                <option value="">— Any —</option>
                <?php foreach (self::DRIVE_TYPES as $d) : ?>
                    <option value="<?php echo esc_attr($d); ?>" <?php selected($drive, $d); ?>><?php echo esc_html($d); ?></option>
                <?php endforeach; ?>
            </select>
        </p>
        <p><strong>Body Types</strong> (tick one or more)<br>
            <span class="description">When any box is ticked, these replace the single “Body Type” filter above.
                Example “4x4 utes”: tick Utility, Dual Cab and Cab Chassis, and set Drive Type to 4WD.</span>
        </p>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:4px 12px;">
            <?php foreach (self::body_types() as $b) : ?>
                <label>
                    <input type="checkbox" name="srp_extra_body_types[]" value="<?php echo esc_attr($b); ?>" <?php checked(in_array($b, $bodies, true)); ?>>
                    <?php echo esc_html($b); ?>
                </label>
            <?php endforeach; ?>
        </div>
        <?php
    }

    public static function render_content_box($post)
    {
        $seo = (string) get_post_meta($post->ID, self::META_SEO, true);
        $faqs = get_post_meta($post->ID, self::META_FAQS, true);
        $faqs = is_array($faqs) ? $faqs : [];
        ?>
        <p><strong>SEO Content</strong></p>
        <?php
        wp_editor($seo, 'srp_extra_seo_content', [
            'textarea_name' => 'srp_extra_seo_content',
            'textarea_rows' => 10,
            'media_buttons' => false,
        ]);
        ?>
        <p style="margin-top:20px;"><strong>FAQs</strong>
            <span class="description">— also sent to Google as FAQPage structured data. Empty rows are ignored.</span>
        </p>
        <div id="srp-extra-faqs">
            <?php
            if (!$faqs) {
                $faqs = [['question' => '', 'answer' => '']];
            }
            foreach (array_values($faqs) as $i => $faq) {
                self::render_faq_row($i, $faq['question'] ?? '', $faq['answer'] ?? '');
            }
            ?>
        </div>
        <p><button type="button" class="button" id="srp-extra-add-faq">+ Add FAQ</button></p>
        <script type="text/html" id="tmpl-srp-extra-faq">
            <?php self::render_faq_row('__i__', '', ''); ?>
        </script>
        <script>
            (function () {
                var list = document.getElementById('srp-extra-faqs');
                var tmpl = document.getElementById('tmpl-srp-extra-faq').innerHTML;
                var next = list.children.length;
                document.getElementById('srp-extra-add-faq').addEventListener('click', function () {
                    list.insertAdjacentHTML('beforeend', tmpl.replace(/__i__/g, String(next++)));
                });
                list.addEventListener('click', function (e) {
                    if (e.target.classList.contains('srp-extra-remove-faq')) {
                        e.target.closest('.srp-extra-faq').remove();
                    }
                });
            })();
        </script>
        <?php
    }

    private static function render_faq_row($i, $question, $answer)
    {
        $i = esc_attr((string) $i);
        ?>
        <div class="srp-extra-faq" style="border:1px solid #dcdcde;padding:10px;margin-bottom:10px;background:#fff;">
            <p style="margin-top:0;">
                <label>Question<br>
                    <input type="text" class="widefat" name="srp_extra_faqs[<?php echo $i; ?>][question]" value="<?php echo esc_attr($question); ?>">
                </label>
            </p>
            <p>
                <label>Answer (basic HTML allowed: links, bold, lists)<br>
                    <textarea class="widefat" rows="3" name="srp_extra_faqs[<?php echo $i; ?>][answer]"><?php echo esc_textarea($answer); ?></textarea>
                </label>
            </p>
            <button type="button" class="button-link button-link-delete srp-extra-remove-faq">Remove</button>
        </div>
        <?php
    }

    public static function save($post_id, $post)
    {
        if (!isset($_POST[self::NONCE]) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST[self::NONCE])), self::NONCE)) {
            return;
        }
        if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) {
            return;
        }
        if (!current_user_can('edit_post', $post_id)) {
            return;
        }

        $drive = isset($_POST['srp_extra_drive_type']) ? sanitize_text_field(wp_unslash($_POST['srp_extra_drive_type'])) : '';
        if (in_array($drive, self::DRIVE_TYPES, true)) {
            update_post_meta($post_id, self::META_DRIVE, $drive);
        } else {
            delete_post_meta($post_id, self::META_DRIVE);
        }

        $allowed = self::body_types();
        $bodies = isset($_POST['srp_extra_body_types']) ? (array) wp_unslash($_POST['srp_extra_body_types']) : [];
        $bodies = array_values(array_intersect($allowed, array_map('sanitize_text_field', $bodies)));
        if ($bodies) {
            update_post_meta($post_id, self::META_BODIES, $bodies);
        } else {
            delete_post_meta($post_id, self::META_BODIES);
        }

        $seo = isset($_POST['srp_extra_seo_content']) ? wp_kses_post(wp_unslash($_POST['srp_extra_seo_content'])) : '';
        update_post_meta($post_id, self::META_SEO, $seo);

        $faqs = [];
        $rows = isset($_POST['srp_extra_faqs']) ? (array) wp_unslash($_POST['srp_extra_faqs']) : [];
        foreach ($rows as $row) {
            $q = isset($row['question']) ? sanitize_text_field($row['question']) : '';
            $a = isset($row['answer']) ? wp_kses_post($row['answer']) : '';
            if ($q !== '' && trim(wp_strip_all_tags($a)) !== '') {
                $faqs[] = ['question' => $q, 'answer' => $a];
            }
        }
        update_post_meta($post_id, self::META_FAQS, $faqs);
    }

    /** Add the extra fields to one SRP page item from the custom API. */
    private static function extend_item($item)
    {
        if (!is_array($item) || empty($item['id'])) {
            return $item;
        }
        $id = (int) $item['id'];
        $filters = isset($item['filters']) && is_array($item['filters']) ? $item['filters'] : [];

        $drive = (string) get_post_meta($id, self::META_DRIVE, true);
        if ($drive !== '') {
            $filters['drive_type'] = $drive;
        }
        $bodies = get_post_meta($id, self::META_BODIES, true);
        if (is_array($bodies) && $bodies) {
            $filters['body_type'] = array_values($bodies);
        }
        $item['filters'] = $filters;

        $seo = (string) get_post_meta($id, self::META_SEO, true);
        $item['seo_content'] = $seo !== '' ? wpautop($seo) : '';

        $faqs = get_post_meta($id, self::META_FAQS, true);
        $item['faqs'] = [];
        if (is_array($faqs)) {
            foreach ($faqs as $faq) {
                $item['faqs'][] = [
                    'question' => (string) ($faq['question'] ?? ''),
                    'answer' => wpautop((string) ($faq['answer'] ?? '')),
                ];
            }
        }
        return $item;
    }

    /** Merge the fields into `/custom/v1/srp-pages` and `/custom/v1/srp-pages/{slug}` responses. */
    public static function extend_api($response, $server, $request)
    {
        if (!($response instanceof WP_REST_Response) || $response->is_error()) {
            return $response;
        }
        if (strpos($request->get_route(), '/custom/v1/srp-pages') !== 0) {
            return $response;
        }
        $data = $response->get_data();
        if (is_array($data) && array_key_exists('id', $data)) {
            $data = self::extend_item($data);
        } elseif (is_array($data)) {
            $data = array_map([__CLASS__, 'extend_item'], $data);
        }
        $response->set_data($data);
        return $response;
    }
}

SRP_Pages_Extra::init();
