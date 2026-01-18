/**
 * DatesCacheService.gs
 * 
 * Caching layer for attendance dates to improve performance.
 * Dates define when attendance can be taken: date, quarter, grades, period
 * 
 * Cache Structure:
 * DATES_CACHE = JSON array of all dates
 * DATES_CACHE_TIMESTAMP = Last update time
 */

const DATES_CACHE_KEY = 'DATES_CACHE';
const DATES_CACHE_TIMESTAMP_KEY = 'DATES_CACHE_TIMESTAMP';

/**
 * Get all dates from cache (fast)
 * Falls back to Firestore if cache is empty
 * @returns {Array} Array of date objects
 */
function getCachedDates() {
  const props = PropertiesService.getScriptProperties();
  const cached = props.getProperty(DATES_CACHE_KEY);
  
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      Logger.log('Error parsing dates cache: ' + e.message);
    }
  }
  
  // Cache miss - rebuild from Firestore
  return updateCachedDates();
}

/**
 * Update dates cache from Firestore
 * @returns {Array} Updated dates array
 */
function updateCachedDates() {
  const dates = getAllDatesFromFirestore();
  
  const props = PropertiesService.getScriptProperties();
  props.setProperty(DATES_CACHE_KEY, JSON.stringify(dates));
  props.setProperty(DATES_CACHE_TIMESTAMP_KEY, new Date().getTime().toString());
  
  Logger.log(`✓ Updated dates cache: ${dates.length} dates`);
  return dates;
}

/**
 * Clear dates cache
 */
function clearDatesCache() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty(DATES_CACHE_KEY);
  props.deleteProperty(DATES_CACHE_TIMESTAMP_KEY);
  Logger.log('✓ Dates cache cleared');
}

/**
 * Get date record for a specific date (ISO format)
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @returns {Object|null} Date record or null if not found
 */
function getDateRecord(dateISO) {
  const dates = getCachedDates();
  return dates.find(d => d.date === dateISO) || null;
}

/**
 * Get today's attendance date record
 * If today is not in the table, returns the next future date
 * @returns {Object|null} Date record with date, quarter, grades, period
 */
function getTodayAttendanceDate() {
  const today = new Date();
  const todayISO = Utilities.formatDate(today, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  
  // Try to find today's date
  let dateRecord = getDateRecord(todayISO);
  if (dateRecord) {
    return dateRecord;
  }
  
  // Find next future date
  const dates = getCachedDates();
  const futureDates = dates
    .filter(d => d.date >= todayISO)
    .sort((a, b) => a.date.localeCompare(b.date));
  
  if (futureDates.length > 0) {
    return futureDates[0];
  }
  
  // No future dates found
  return null;
}

/**
 * Get all dates for a specific quarter
 * @param {string} quarter - Quarter identifier (e.g., "Q1", "Q2")
 * @returns {Array} Array of date records for that quarter
 */
function getDatesByQuarter(quarter) {
  const dates = getCachedDates();
  return dates.filter(d => d.quarter === quarter);
}

/**
 * Get all dates for specific grades
 * @param {Array} grades - Array of grade numbers (e.g., [6, 7, 10])
 * @returns {Array} Array of date records that include those grades
 */
function getDatesByGrades(grades) {
  const dates = getCachedDates();
  return dates.filter(d => {
    // Check if any of the requested grades are in this date's grades
    return grades.some(g => d.grades.includes(g));
  });
}

/**
 * Check if cache is fresh (less than 1 hour old)
 * @returns {boolean} True if cache is fresh
 */
function isDatesChacheFresh() {
  const props = PropertiesService.getScriptProperties();
  const timestamp = props.getProperty(DATES_CACHE_TIMESTAMP_KEY);
  
  if (!timestamp) return false;
  
  const cacheAge = new Date().getTime() - parseInt(timestamp);
  const oneHour = 60 * 60 * 1000;
  
  return cacheAge < oneHour;
}

/**
 * Get dates cache metadata
 * @returns {Object} Cache info with timestamp and count
 */
function getDatesCacheInfo() {
  const props = PropertiesService.getScriptProperties();
  const timestamp = props.getProperty(DATES_CACHE_TIMESTAMP_KEY);
  const cached = props.getProperty(DATES_CACHE_KEY);
  
  let count = 0;
  if (cached) {
    try {
      count = JSON.parse(cached).length;
    } catch (e) {
      // Invalid cache
    }
  }
  
  return {
    timestamp: timestamp ? new Date(parseInt(timestamp)) : null,
    count: count,
    fresh: isDatesChacheFresh()
  };
}

/**
 * Format date for display (DD MMM YY)
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @returns {string} Formatted date
 */
function formatDatePretty(dateISO) {
  if (!dateISO) return '';
  
  const parts = dateISO.split('-');
  if (parts.length !== 3) return dateISO;
  
  const year = parts[0];
  const month = parseInt(parts[1]);
  const day = parts[2];
  
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 
                      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  
  return `${day} ${monthNames[month - 1]} ${year.slice(-2)}`;
}
