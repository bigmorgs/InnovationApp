/**
 * ActivitiesCacheService.gs
 * 
 * Caching layer for activities (projects)
 * Uses Properties Service for fast access
 * 
 * Cache Structure:
 * ACTIVITIES_CACHE = JSON array of activity objects
 * ACTIVITIES_CACHE_TIMESTAMP = Last update time
 */

const ACTIVITIES_CACHE_KEY = 'ACTIVITIES_CACHE';
const ACTIVITIES_CACHE_TIMESTAMP_KEY = 'ACTIVITIES_CACHE_TIMESTAMP';

/**
 * Get all activities from cache (fast)
 * Falls back to Firestore if cache is empty
 * @returns {Array} Array of activity objects
 */
function getCachedActivities() {
  const props = PropertiesService.getScriptProperties();
  const cached = props.getProperty(ACTIVITIES_CACHE_KEY);
  
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      Logger.log('Error parsing activities cache: ' + e.message);
    }
  }
  
  // Cache miss - rebuild from Firestore
  return updateCachedActivities();
}

/**
 * Update activities cache from Firestore
 * @returns {Array} Updated activities array
 */
function updateCachedActivities() {
  const activities = getAllActivitiesFromFirestore();
  
  const props = PropertiesService.getScriptProperties();
  props.setProperty(ACTIVITIES_CACHE_KEY, JSON.stringify(activities));
  props.setProperty(ACTIVITIES_CACHE_TIMESTAMP_KEY, new Date().getTime().toString());
  
  Logger.log(`✓ Updated activities cache: ${activities.length} activities`);
  return activities;
}

/**
 * Clear activities cache
 */
function clearActivitiesCache() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty(ACTIVITIES_CACHE_KEY);
  props.deleteProperty(ACTIVITIES_CACHE_TIMESTAMP_KEY);
  Logger.log('✓ Activities cache cleared');
}

/**
 * Get activity by code from cache
 * @param {string} code - Activity code
 * @returns {Object|null} Activity object or null
 */
function getCachedActivityByCode(code) {
  if (!code) return null;
  const activities = getCachedActivities();
  return activities.find(a => a.code === code) || null;
}

/**
 * Get activity by project name from cache
 * @param {string} projectName - Project name
 * @returns {Object|null} Activity object or null
 */
function getCachedActivityByName(projectName) {
  if (!projectName) return null;
  const activities = getCachedActivities();
  return activities.find(a => a.project === projectName) || null;
}

/**
 * Get active (non-archived) activities
 * @returns {Array} Array of active activity objects
 */
function getCachedActiveActivities() {
  const activities = getCachedActivities();
  return activities.filter(a => !a.archived);
}

/**
 * Get activities for specific quarters
 * @param {Array} quarters - Array of quarter strings ["Q1", "Q3"]
 * @returns {Array} Array of activity objects
 */
function getCachedActivitiesByQuarters(quarters) {
  const activities = getCachedActivities();
  return activities.filter(a => {
    // If no quarters specified on activity, show in all quarters
    if (!a.quarters || a.quarters.length === 0) return true;
    // Otherwise, check if any of the requested quarters match
    return quarters.some(q => a.quarters.includes(q));
  });
}

/**
 * Get cache metadata
 * @returns {Object} Cache info
 */
function getActivitiesCacheInfo() {
  const props = PropertiesService.getScriptProperties();
  const timestamp = props.getProperty(ACTIVITIES_CACHE_TIMESTAMP_KEY);
  const cached = props.getProperty(ACTIVITIES_CACHE_KEY);
  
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
