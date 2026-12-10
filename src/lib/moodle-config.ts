export const requiredMoodleFunctions = [
  'core_webservice_get_site_info', 'core_course_get_courses',
  'core_user_get_users_by_field', 'core_user_create_users',
  'enrol_manual_enrol_users', 'enrol_manual_unenrol_users',
  'core_enrol_get_users_courses', 'gradereport_user_get_grade_items',
  'core_completion_get_activities_completion_status',
] as const;

export function moodleBaseUrl(value: string | undefined): string | null {
  try {
    const url = new URL(value ?? '');
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    return url.href.replace(/\/$/, '');
  } catch { return null; }
}

export function positiveRoleId(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// Real Moodle courses never use the site course, and example links or links to
// another Moodle installation cannot be used to infer a course identifier.
export function resolveMoodleCourseId(base: string, url: string | null, metadata: Record<string,unknown>): number | null {
  const explicit = positiveRoleId(metadata?.moodle_course_id);
  let linked: number | null = null;
  if (url) {
    try {
      const expected = new URL(base + '/course/view.php');
      const actual = new URL(url);
      if (actual.origin !== expected.origin || actual.username || actual.password) return null;
      if (actual.pathname === expected.pathname) {
        linked = positiveRoleId(actual.searchParams.get('id'));
        if (!linked) return null;
      }
      else if (actual.href.replace(/\/$/, '') !== base) return null;
    } catch { return null; }
  }
  if (metadata?.moodle_course_id != null && !explicit) return null;
  if (linked && explicit && linked !== explicit) return null;
  const id = explicit ?? linked;
  return id && id > 1 ? id : null;
}

export function moodleCourseLink(base: string, id: number): string {
  return `${base}/course/view.php?id=${id}`;
}

export type MoodleConnectionStatus = {
  baseUrl: string | null;
  tokenConfigured: boolean;
  roleId: number | null;
  status: 'not_configured' | 'incomplete' | 'connected' | 'error';
  missingFunctions: string[];
  message: string;
  courses: {id: number; name: string; url: string; visible: boolean}[];
};
