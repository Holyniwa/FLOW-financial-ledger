/**
 * Parses a date string (YYYY-MM-DD or ISO) into a Date object
 * that representing midnight in the LOCAL timezone.
 * This avoids the common issue where "YYYY-MM-DD" is parsed as UTC midnight,
 * which results in the "previous day" when displayed in local time.
 */
export const parseLocalDate = (dateVal) => {
  if (!dateVal) return null;
  
  // If already a Date object, just return a copy
  if (dateVal instanceof Date) {
    return new Date(dateVal.getTime());
  }

  // Handle YYYY-MM-DD strings specifically
  if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
    const [year, month, day] = dateVal.split('-').map(Number);
    return new Date(year, month - 1, day); // month is 0-indexed in JS Date
  }

  // Handle strings that might have time components or 'Z'
  const date = new Date(dateVal);
  if (isNaN(date.getTime())) return null;

  // If it was an ISO string with Z, we need to strip the UTCness if we want the "calendar date"
  // But for now, we'll return it as is if it's not a simple YYYY-MM-DD string.
  return date;
};

/**
 * Formats a date string or object into a localized string (e.g., Jan 31, 2024)
 * ensuring it stays on the intended local day.
 */
export const formatLocalDate = (dateVal, options = { month: 'short', day: 'numeric', year: 'numeric' }) => {
  const date = parseLocalDate(dateVal);
  if (!date) return '';
  return date.toLocaleDateString(undefined, options);
};

/**
 * Returns a YYYY-MM-DD string from a Date object using LOCAL components.
 */
export const toLocalDateStr = (dateVal) => {
  const date = parseLocalDate(dateVal);
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Gets the current date as a YYYY-MM-DD string in a specific timezone.
 */
export const getNowInTimeZone = (timeZone) => {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    return formatter.format(new Date());
  } catch (e) {
    // Fallback to local system time if timezone is invalid
    return new Date().toISOString().split('T')[0];
  }
};
