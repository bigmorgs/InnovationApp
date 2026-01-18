/**
 * StaffCacheService.gs
 * 
 * Caching layer for staff members
 * Uses Properties Service for fast access
 * 
 * Cache Structure:
 * STAFF_CACHE = JSON array of staff objects
 * STAFF_CACHE_TIMESTAMP = Last update time
 */

const STAFF_CACHE_KEY = 'STAFF_CACHE';
const STAFF_CACHE_TIMESTAMP_KEY = 'STAFF_CACHE_TIMESTAMP';

/**
 * Get staff from cache (fast)
 * Falls back to Firestore if cache is empty
 * @returns {Array} Array of staff objects
 */
function getCachedStaff() {
  const props = PropertiesService.getScriptProperties();
  const cached = props.getProperty(STAFF_CACHE_KEY);
  
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      Logger.log('Error parsing staff cache: ' + e.message);
    }
  }
  
  // Cache miss - rebuild from Firestore
  return updateCachedStaff();
}

/**
 * Update staff cache from Firestore
 * @returns {Array} Updated staff array
 */
function updateCachedStaff() {
  const staff = getAllStaffFromFirestore();
  
  const props = PropertiesService.getScriptProperties();
  props.setProperty(STAFF_CACHE_KEY, JSON.stringify(staff));
  props.setProperty(STAFF_CACHE_TIMESTAMP_KEY, new Date().getTime().toString());
  
  Logger.log(`✓ Updated staff cache: ${staff.length} staff members`);
  return staff;
}

/**
 * Clear staff cache
 */
function clearStaffCache() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty(STAFF_CACHE_KEY);
  props.deleteProperty(STAFF_CACHE_TIMESTAMP_KEY);
  Logger.log('✓ Staff cache cleared');
}

/**
 * Get a specific staff member from cache by email
 * @param {string} email - Staff email
 * @returns {Object|null} Staff object or null
 */
function getCachedStaffMember(email) {
  if (!email) return null;
  
  const allStaff = getCachedStaff();
  const emailLower = email.toLowerCase().trim();
  
  return allStaff.find(s => 
    s.email && s.email.toLowerCase().trim() === emailLower
  ) || null;
}

/**
 * Get staff by role from cache
 * @param {string} role - 'Super', 'Admin', or 'Staff'
 * @returns {Array} Array of staff objects
 */
function getCachedStaffByRole(role) {
  const allStaff = getCachedStaff();
  const roleLower = (role || '').toLowerCase();
  
  return allStaff.filter(s => 
    (s.role || '').toLowerCase() === roleLower
  );
}

/**
 * Get cache metadata
 * @returns {Object} Cache info
 */
function getStaffCacheInfo() {
  const props = PropertiesService.getScriptProperties();
  const timestamp = props.getProperty(STAFF_CACHE_TIMESTAMP_KEY);
  const cached = props.getProperty(STAFF_CACHE_KEY);
  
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
    isFresh: timestamp ? (new Date().getTime() - parseInt(timestamp)) < 3600000 : false
  };
}

/**
 * Get all staff from Firestore (no cache)
 * Used internally by updateCachedStaff
 * @returns {Array} Array of staff objects
 */
function getAllStaffFromFirestore() {
  const firestore = getFirestore();
  const docs = firestore.getDocuments('staff');
  return docs.map(doc => doc.obj);
}
