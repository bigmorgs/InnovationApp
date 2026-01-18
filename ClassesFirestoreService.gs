/**
 * ClassesFirestoreService.gs
 * 
 * Firestore operations for Innovation classes configuration
 * Stores selected ManageBac classes for attendance sync
 * 
 * Document: config/innovation_classes
 * Structure:
 * {
 *   classes: [
 *     {
 *       managebacId: 11650165,
 *       name: "IB MYP Innovation Q1",
 *       grades: [8, 9],
 *       quarters: ["Q1", "Q3"]
 *     }
 *   ],
 *   lastUpdated: "2026-01-17T10:30:00Z"
 * }
 */

/**
 * Get innovation classes from Firestore
 * @returns {Array} Array of class objects
 */
function getInnovationClassesFromFirestore() {
  try {
    const db = getFirestore();
    const doc = db.getDocument('config/innovation_classes');
    
    if (!doc || !doc.obj || !doc.obj.classes) {
      return [];
    }
    
    return doc.obj.classes || [];
  } catch (e) {
    Logger.log('Error getting classes from Firestore: ' + e.message);
    return [];
  }
}

/**
 * Save innovation classes to Firestore
 * @param {Array} classes - Array of class objects
 * @returns {boolean} Success status
 */
function saveSelectedClassesToFirestore(classes) {
  try {
    const db = getFirestore();
    
    const data = {
      classes: classes || [],
      lastUpdated: new Date().toISOString()
    };
    
    db.updateDocument('config/innovation_classes', data);
    
    // Update cache
    updateCachedClasses();
    
    Logger.log(`✓ Saved ${classes.length} classes to Firestore`);
    return true;
  } catch (e) {
    Logger.log('Error saving classes: ' + e.message);
    throw new Error(`Failed to save classes: ${e.message}`);
  }
}

/**
 * Clear all selected classes
 * @returns {boolean} Success status
 */
function clearAllClassesFromFirestore() {
  try {
    saveSelectedClassesToFirestore([]);
    clearClassesCache();
    Logger.log('✓ Cleared all classes');
    return true;
  } catch (e) {
    Logger.log('Error clearing classes: ' + e.message);
    throw new Error(`Failed to clear classes: ${e.message}`);
  }
}
