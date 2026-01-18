/**
 * ActivitiesFirestoreService.gs
 * 
 * Firestore operations for activities (projects)
 * Activities are stored in: activities/{code}
 * 
 * Structure:
 * {
 *   code: "EViE",
 *   project: "EViE",
 *   teacher: "Mr Justin",
 *   location: "EViE Room (3-37a)",
 *   max: 20,
 *   teacherTotal: 14,
 *   projectTotal: 14,
 *   archived: false,
 *   quarters: ["Q1", "Q3"],
 *   createdDate: "2024-01-15T10:00:00Z",
 *   lastModified: "2025-01-17T14:30:00Z",
 *   archivedDate: null
 * }
 */

/**
 * Get all activities from Firestore (no cache)
 * Used internally by cache service
 * @returns {Array} Array of activity objects
 */
function getAllActivitiesFromFirestore() {
  const firestore = getFirestore();
  try {
    const docs = firestore.getDocuments('activities');
    return docs.map(doc => doc.obj);
  } catch (e) {
    Logger.log('Error getting activities from Firestore: ' + e.message);
    return [];
  }
}

/**
 * Get single activity by code from Firestore
 * @param {string} code - Activity code
 * @returns {Object|null} Activity object or null
 */
function getActivityFromFirestore(code) {
  if (!code) return null;
  const firestore = getFirestore();
  try {
    const doc = firestore.getDocument(`activities/${code}`);
    return doc && doc.obj ? doc.obj : null;
  } catch (e) {
    Logger.log(`Error getting activity ${code}: ` + e.message);
    return null;
  }
}

/**
 * Save activity to Firestore
 * @param {string} code - Activity code (document ID)
 * @param {Object} data - Activity data
 * @returns {boolean} Success status
 */
function setActivityToFirestore(code, data) {
  if (!code) throw new Error('Activity code is required');
  
  const firestore = getFirestore();
  
  // Ensure code is in the data
  data.code = code;
  
  // Set timestamps
  const now = new Date().toISOString();
  if (!data.createdDate) {
    data.createdDate = now;
  }
  data.lastModified = now;
  
  firestore.updateDocument(`activities/${code}`, data, true);
  
  Logger.log(`✓ Saved activity: ${code} - ${data.project}`);
  return true;
}

/**
 * Delete activity from Firestore
 * @param {string} code - Activity code
 * @returns {boolean} Success status
 */
function deleteActivityFromFirestore(code) {
  if (!code) return false;
  const firestore = getFirestore();
  firestore.deleteDocument(`activities/${code}`);
  Logger.log(`✓ Deleted activity: ${code}`);
  return true;
}

/**
 * Check if activity code exists
 * @param {string} code - Activity code
 * @returns {boolean} True if exists
 */
function activityCodeExists(code) {
  const activity = getActivityFromFirestore(code);
  return activity !== null;
}
