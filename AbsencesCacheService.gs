/**
 * AbsencesCacheService.gs
 * 
 * Simple cache for today's absences only.
 * Stores list of absent student emails in Properties Service.
 * No Firestore reads/writes for attendance - just cache and ManageBac.
 * 
 * Cache Structure:
 * ABS_2026-01-15 = ["student1@email.com", "student2@email.com"]
 * 
 * Present students are NOT in the list (absence = not present)
 */

/**
 * Get absences cache key for a date
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @returns {string} Cache key
 */
function _getAbsencesCacheKey(dateISO) {
  return `ABS_${dateISO}`;
}

/**
 * Get list of absent student emails for a date
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @returns {Array} Array of student email addresses (absent students only)
 */
function getAbsencesCache(dateISO) {
  const props = PropertiesService.getScriptProperties();
  const key = _getAbsencesCacheKey(dateISO);
  const cached = props.getProperty(key);
  
  if (!cached) {
    return [];
  }
  
  try {
    return JSON.parse(cached);
  } catch (e) {
    Logger.log(`Error parsing absences cache for ${dateISO}: ${e.message}`);
    return [];
  }
}

/**
 * Set absences cache for a date
 * Overwrites any existing absences for this date
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @param {Array} absentEmails - Array of student email addresses
 */
function setAbsencesCache(dateISO, absentEmails) {
  const props = PropertiesService.getScriptProperties();
  const key = _getAbsencesCacheKey(dateISO);
  
  // Ensure it's an array
  const emails = Array.isArray(absentEmails) ? absentEmails : [];
  
  props.setProperty(key, JSON.stringify(emails));
  Logger.log(`✓ Saved ${emails.length} absences for ${dateISO}`);
}

/**
 * Add a student to absences (mark absent)
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @param {string} email - Student email
 */
function markStudentAbsent(dateISO, email) {
  const absences = getAbsencesCache(dateISO);
  
  // Add if not already present
  if (!absences.includes(email)) {
    absences.push(email);
    setAbsencesCache(dateISO, absences);
  }
}

/**
 * Remove a student from absences (mark present)
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @param {string} email - Student email
 */
function markStudentPresent(dateISO, email) {
  const absences = getAbsencesCache(dateISO);
  
  // Remove if present
  const index = absences.indexOf(email);
  if (index > -1) {
    absences.splice(index, 1);
    setAbsencesCache(dateISO, absences);
  }
}

/**
 * Check if a student is marked absent
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @param {string} email - Student email
 * @returns {boolean} True if absent
 */
function isStudentAbsent(dateISO, email) {
  const absences = getAbsencesCache(dateISO);
  return absences.includes(email);
}

/**
 * Get attendance status for a student
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @param {string} email - Student email
 * @returns {number|null} 1 = present, 0 = absent, null = not marked
 */
function getAttendanceStatus(dateISO, email) {
  const absences = getAbsencesCache(dateISO);
  
  // If in absences list = absent (0)
  if (absences.includes(email)) {
    return 0;
  }
  
  // Otherwise = present (1)
  // Note: We're treating "not marked" as "present" for simplicity
  // Teachers mark absences, everyone else is assumed present
  return 1;
}

/**
 * Batch update attendance for multiple students
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @param {Object} statusMap - Map of email -> status (1=present, 0=absent)
 */
function batchUpdateAttendance(dateISO, statusMap) {
  const absences = getAbsencesCache(dateISO);
  
  Object.keys(statusMap).forEach(email => {
    const status = statusMap[email];
    
    if (status === 0) {
      // Mark absent - add to list if not present
      if (!absences.includes(email)) {
        absences.push(email);
      }
    } else if (status === 1) {
      // Mark present - remove from list if present
      const index = absences.indexOf(email);
      if (index > -1) {
        absences.splice(index, 1);
      }
    }
  });
  
  setAbsencesCache(dateISO, absences);
  Logger.log(`✓ Batch updated attendance for ${Object.keys(statusMap).length} students`);
}

/**
 * Clear absences cache for a specific date
 * @param {string} dateISO - Date in YYYY-MM-DD format
 */
function clearAbsencesCache(dateISO) {
  const props = PropertiesService.getScriptProperties();
  const key = _getAbsencesCacheKey(dateISO);
  props.deleteProperty(key);
  Logger.log(`✓ Cleared absences cache for ${dateISO}`);
}

/**
 * Clean up old absences (older than 7 days)
 * Run this daily via trigger
 */
function cleanupOldAbsences() {
  const props = PropertiesService.getScriptProperties();
  const keys = props.getKeys();
  
  const today = new Date();
  const sevenDaysAgo = new Date(today.getTime() - (7 * 24 * 60 * 60 * 1000));
  const cutoffISO = Utilities.formatDate(sevenDaysAgo, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  
  let cleaned = 0;
  keys.forEach(key => {
    if (key.startsWith('ABS_')) {
      const dateISO = key.replace('ABS_', '');
      if (dateISO < cutoffISO) {
        props.deleteProperty(key);
        cleaned++;
      }
    }
  });
  
  Logger.log(`✓ Cleaned ${cleaned} old absence records`);
  return cleaned;
}

/**
 * Get all absences cache keys (for debugging)
 * @returns {Array} Array of dates that have absences cached
 */
function getAllAbsencesCacheDates() {
  const props = PropertiesService.getScriptProperties();
  const keys = props.getKeys();
  
  const dates = keys
    .filter(key => key.startsWith('ABS_'))
    .map(key => key.replace('ABS_', ''))
    .sort();
  
  return dates;
}

/**
 * Get cache info for debugging
 * @returns {Object} Info about absences cache
 */
function getAbsencesCacheInfo() {
  const dates = getAllAbsencesCacheDates();
  const info = {
    totalDates: dates.length,
    dates: []
  };
  
  dates.forEach(date => {
    const absences = getAbsencesCache(date);
    info.dates.push({
      date: date,
      count: absences.length,
      emails: absences
    });
  });
  
  return info;
}
