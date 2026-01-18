/**
 * ClassesCacheService.gs
 * 
 * Caching layer for ManageBac classes (Innovation classes only)
 * Classes define which ManageBac classes to use for attendance reporting
 * 
 * Cache Structure:
 * CLASSES_CACHE = JSON array of selected classes
 * CLASSES_CACHE_TIMESTAMP = Last update time
 * 
 * Class Structure:
 * {
 *   managebacId: 11650165,
 *   name: "IB MYP Innovation Q1",
 *   grade: 8,  // Single grade number extracted from "Grade 8"
 *   quarters: ["Q1", "Q3"],  // Which quarters this class is used for
 *   program: "IB Middle Years"
 * }
 */

const CLASSES_CACHE_KEY = 'CLASSES_CACHE';
const CLASSES_CACHE_TIMESTAMP_KEY = 'CLASSES_CACHE_TIMESTAMP';

/**
 * Get selected classes from cache (fast)
 * Falls back to Firestore if cache is empty
 * @returns {Array} Array of class objects
 */
function getCachedClasses() {
  const props = PropertiesService.getScriptProperties();
  const cached = props.getProperty(CLASSES_CACHE_KEY);
  
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      Logger.log('Error parsing classes cache: ' + e.message);
    }
  }
  
  // Cache miss - rebuild from Firestore
  return updateCachedClasses();
}

/**
 * Update classes cache from Firestore
 * @returns {Array} Updated classes array
 */
function updateCachedClasses() {
  const classes = getInnovationClassesFromFirestore();
  
  const props = PropertiesService.getScriptProperties();
  props.setProperty(CLASSES_CACHE_KEY, JSON.stringify(classes));
  props.setProperty(CLASSES_CACHE_TIMESTAMP_KEY, new Date().getTime().toString());
  
  Logger.log(`✓ Updated classes cache: ${classes.length} classes`);
  return classes;
}

/**
 * Clear classes cache
 */
function clearClassesCache() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty(CLASSES_CACHE_KEY);
  props.deleteProperty(CLASSES_CACHE_TIMESTAMP_KEY);
  Logger.log('✓ Classes cache cleared');
}

/**
 * Get class for a specific grade and quarter
 * @param {number} grade - Grade number (6-10)
 * @param {string} quarter - Quarter (Q1-Q4)
 * @returns {Object|null} Class object or null if not found
 */
function getClassForGradeAndQuarter(grade, quarter) {
  const classes = getCachedClasses();
  
  // Find class that matches this grade and includes this quarter
  return classes.find(c => 
    c.grade === grade && 
    c.quarters && 
    c.quarters.includes(quarter)
  ) || null;
}

/**
 * Get all classes for a specific quarter
 * @param {string} quarter - Quarter (Q1-Q4)
 * @returns {Array} Array of classes for this quarter
 */
function getClassesForQuarter(quarter) {
  const classes = getCachedClasses();
  return classes.filter(c => c.quarters && c.quarters.includes(quarter));
}

/**
 * Get class by ManageBac ID
 * @param {number} managebacId - ManageBac class ID
 * @returns {Object|null} Class object or null
 */
function getClassById(managebacId) {
  const classes = getCachedClasses();
  return classes.find(c => c.managebacId === managebacId) || null;
}

/**
 * Check if cache is fresh (less than 1 hour old)
 * @returns {boolean} True if cache is fresh
 */
function isClassesCacheFresh() {
  const props = PropertiesService.getScriptProperties();
  const timestamp = props.getProperty(CLASSES_CACHE_TIMESTAMP_KEY);
  
  if (!timestamp) return false;
  
  const cacheAge = new Date().getTime() - parseInt(timestamp);
  const oneHour = 60 * 60 * 1000;
  
  return cacheAge < oneHour;
}

/**
 * Get classes cache metadata
 * @returns {Object} Cache info with timestamp and count
 */
function getClassesCacheInfo() {
  const props = PropertiesService.getScriptProperties();
  const timestamp = props.getProperty(CLASSES_CACHE_TIMESTAMP_KEY);
  const cached = props.getProperty(CLASSES_CACHE_KEY);
  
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
    fresh: isClassesCacheFresh()
  };
}

/**
 * Extract grade number from grade string
 * Handles: "Grade 8", "MYP Grade 8", "Grade 10", etc.
 * @param {string} gradeStr - Grade string from ManageBac
 * @returns {number|null} Grade number or null if can't parse
 */
function extractGradeNumber(gradeStr) {
  if (!gradeStr) return null;
  
  const str = gradeStr.toString().trim();
  
  // Look for a number in the string
  const match = str.match(/\d+/);
  if (match) {
    const grade = parseInt(match[0]);
    // Only return if it's a valid grade (6-10 for MYP)
    if (grade >= 6 && grade <= 10) {
      return grade;
    }
  }
  
  return null;
}
