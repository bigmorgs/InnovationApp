/**
 * DatesFirestoreService.gs
 * 
 * Firestore CRUD operations for attendance dates
 * 
 * Date Structure:
 * {
 *   id: "2026-01-15" (ISO date string - also used as document ID)
 *   date: "2026-01-15"
 *   quarter: "Q2"
 *   grades: [6, 7, 10]
 *   period: 2
 * }
 */

/**
 * Get all dates from Firestore
 * @returns {Array} Array of date objects
 */
function getAllDatesFromFirestore() {
  try {
    const db = getFirestore();
    const datesRef = db.getDocuments('dates');
    
    const dates = datesRef.map(doc => {
      const data = doc.obj;
      return {
        id: doc.name.split('/').pop(),
        date: data.date || '',
        quarter: data.quarter || '',
        grades: data.grades || [],
        period: data.period || 1,
        day: data.day || null
      };
    });
    
    // Sort by date
    dates.sort((a, b) => a.date.localeCompare(b.date));
    
    return dates;
  } catch (e) {
    Logger.log('Error getting dates from Firestore: ' + e.message);
    return [];
  }
}

/**
 * Get a single date record from Firestore
 * @param {string} dateISO - Date in YYYY-MM-DD format (document ID)
 * @returns {Object|null} Date object or null
 */
function getDateFromFirestore(dateISO) {
  try {
    const db = getFirestore();
    const doc = db.getDocument(`dates/${dateISO}`);
    
    if (!doc || !doc.obj) return null;
    
    return {
      id: dateISO,
      date: doc.obj.date || dateISO,
      quarter: doc.obj.quarter || '',
      grades: doc.obj.grades || [],
      period: doc.obj.period || 1,
      day: doc.obj.day || null
    };
  } catch (e) {
    Logger.log(`Error getting date ${dateISO}: ${e.message}`);
    return null;
  }
}

/**
 * Create or update a date record in Firestore
 * Uses date as document ID for easy lookup
 * @param {Object} dateObj - Date object with date, quarter, grades, period, day
 * @returns {boolean} Success status
 */
function setDateInFirestore(dateObj) {
  if (!dateObj || !dateObj.date) {
    throw new Error('Date object must have a date field');
  }
  
  try {
    const db = getFirestore();
    const dateISO = dateObj.date;
    
    const data = {
      date: dateISO,
      quarter: dateObj.quarter || '',
      grades: dateObj.grades || [],
      period: dateObj.period || 1,
      day: dateObj.day || null
    };
    
    db.updateDocument(`dates/${dateISO}`, data);
    
    // Update cache
    updateCachedDates();
    
    Logger.log(`✓ Saved date: ${dateISO}`);
    return true;
  } catch (e) {
    Logger.log('Error saving date: ' + e.message);
    throw new Error(`Failed to save date: ${e.message}`);
  }
}

/**
 * Delete a date record from Firestore
 * @param {string} dateISO - Date in YYYY-MM-DD format
 * @returns {boolean} Success status
 */
function deleteDateFromFirestore(dateISO) {
  try {
    const db = getFirestore();
    db.deleteDocument(`dates/${dateISO}`);
    
    // Update cache
    updateCachedDates();
    
    Logger.log(`✓ Deleted date: ${dateISO}`);
    return true;
  } catch (e) {
    Logger.log('Error deleting date: ' + e.message);
    throw new Error(`Failed to delete date: ${e.message}`);
  }
}

/**
 * Delete all dates from Firestore
 * @returns {number} Number of dates deleted
 */
function deleteAllDatesFromFirestore() {
  try {
    const dates = getAllDatesFromFirestore();
    const db = getFirestore();
    
    let count = 0;
    dates.forEach(dateObj => {
      try {
        db.deleteDocument(`dates/${dateObj.id}`);
        count++;
      } catch (e) {
        Logger.log(`Error deleting date ${dateObj.id}: ${e.message}`);
      }
    });
    
    // Clear cache
    clearDatesCache();
    
    Logger.log(`✓ Deleted ${count} dates`);
    return count;
  } catch (e) {
    Logger.log('Error deleting all dates: ' + e.message);
    throw new Error(`Failed to delete all dates: ${e.message}`);
  }
}

/**
 * Batch import dates from array (used by CSV upload)
 * Overwrites existing dates
 * @param {Array} datesArray - Array of date objects
 * @returns {Object} Result with success count and errors
 */
function batchImportDates(datesArray) {
  const results = {
    success: 0,
    errors: [],
    total: datesArray.length
  };
  
  try {
    const db = getFirestore();
    
    datesArray.forEach((dateObj, index) => {
      try {
        // Validate
        if (!dateObj.date) {
          results.errors.push(`Row ${index + 1}: Missing date`);
          return;
        }
        
        if (!dateObj.quarter) {
          results.errors.push(`Row ${index + 1}: Missing quarter`);
          return;
        }
        
        if (!Array.isArray(dateObj.grades) || dateObj.grades.length === 0) {
          results.errors.push(`Row ${index + 1}: Invalid grades`);
          return;
        }
        
        // Save to Firestore
        const data = {
          date: dateObj.date,
          quarter: dateObj.quarter,
          grades: dateObj.grades,
          period: dateObj.period || 1,
          day: dateObj.day || null
        };
        
        db.updateDocument(`dates/${dateObj.date}`, data);
        results.success++;
        
      } catch (e) {
        results.errors.push(`Row ${index + 1}: ${e.message}`);
      }
    });
    
    // Update cache after all imports
    updateCachedDates();
    
    Logger.log(`✓ Imported ${results.success}/${results.total} dates`);
    return results;
    
  } catch (e) {
    Logger.log('Error in batch import: ' + e.message);
    throw new Error(`Batch import failed: ${e.message}`);
  }
}

/**
 * Validate date format (YYYY-MM-DD)
 * @param {string} dateStr - Date string to validate
 * @returns {boolean} True if valid
 */
function isValidDateFormat(dateStr) {
  if (!dateStr) return false;
  
  // Check format YYYY-MM-DD
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateStr)) return false;
  
  // Check if it's a valid date
  const parts = dateStr.split('-');
  const year = parseInt(parts[0]);
  const month = parseInt(parts[1]);
  const day = parseInt(parts[2]);
  
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  
  // Check if date is valid
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && 
         date.getMonth() === month - 1 && 
         date.getDate() === day;
}
